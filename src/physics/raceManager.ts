import type { LapProgress, TrackId, TrackRecord, VehicleId, WeatherId } from '../types/game';
import { TRACKS } from '../data/tracks';
import { VEHICLES } from '../data/vehicles';
import { WEATHER_CONFIGS } from '../data/weather';

interface RecordStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const memory = new Map<string, string>();
const unavailable = new WeakMap<RecordStorage, Map<string, string>>();

function browserStorage(): RecordStorage | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    // Browsers can deny even property access in private/sandboxed contexts.
    return undefined;
  }
}

function validRecord(r: TrackRecord, id: TrackId) {
  return r?.trackId === id && Number.isSafeInteger(r.bestLapTimeMs) && r.bestLapTimeMs > 0
    && Number.isSafeInteger(r.bestRaceTimeMs) && r.bestRaceTimeMs >= 0
    && Number.isFinite(r.bestDriftScore) && r.bestDriftScore >= 0
    && Object.hasOwn(VEHICLES, r.vehicleId) && Object.hasOwn(WEATHER_CONFIGS, r.weatherId)
    && typeof r.recordedAtIso === 'string' && Number.isFinite(Date.parse(r.recordedAtIso));
}

export class TrackRecords {
  private readonly fallback: Map<string, string>;

  constructor(private readonly storage = browserStorage()) {
    this.fallback = storage ? unavailable.get(storage) ?? new Map() : memory;
    if (storage) unavailable.set(storage, this.fallback);
  }

  get(id: TrackId): TrackRecord | null {
    const key = 'horizon-xiamen:v1:' + id;
    let raw = this.fallback.get(key);
    try {
      raw ??= this.storage?.getItem(key) ?? undefined;
      if (!raw) return null;
      const record: TrackRecord = JSON.parse(raw);
      return validRecord(record, id) ? record : null;
    } catch {
      return null;
    }
  }

  all(): Record<TrackId, TrackRecord | null> {
    return Object.fromEntries(Object.values(TRACKS).map(({ id }) => [id, this.get(id)])) as
      Record<TrackId, TrackRecord | null>;
  }

  save(record: TrackRecord) {
    const key = 'horizon-xiamen:v1:' + record.trackId;
    const value = JSON.stringify(record);
    if (this.storage) {
      try {
        this.storage.setItem(key, value);
        this.fallback.delete(key);
        return;
      } catch {
        // Retain the new PB for this session if storage is full or disabled.
      }
    }
    this.fallback.set(key, value);
  }
}

const GATES = 12;

export class RaceManager {
  private readonly progress: LapProgress;
  private previous = 0;
  private behindStart = false;
  private invalid = false;
  private elapsedMs = 0;
  private lapStartMs = 0;

  constructor(
    private readonly trackId: TrackId,
    totalLaps: number,
    readonly records = new TrackRecords()
  ) {
    this.progress = {
      totalLaps: Number.isFinite(totalLaps) ? Math.max(1, Math.floor(totalLaps)) : 1,
      currentLap: 1, currentLapTimeMs: 0, totalRaceTimeMs: 0,
      lastLapTimeMs: null, bestLapTimeMs: null, nextCheckpointIndex: 0, checkpointCount: GATES,
      progressRatio: 0, isFinished: false, isNewRecord: false
    };
  }

  getProgress(): LapProgress {
    return { ...this.progress };
  }

  get finished() {
    return this.progress.isFinished;
  }

  update(dtSec: number, t: number, vehicle: VehicleId, weather: WeatherId, driftScore: number) {
    const p = this.progress;
    if (p.isFinished || !Number.isFinite(dtSec) || dtSec <= 0 || !Number.isFinite(t)) return;
    this.elapsedMs += dtSec * 1000;
    p.totalRaceTimeMs = Math.round(this.elapsedMs);
    p.currentLapTimeMs = p.totalRaceTimeMs - this.lapStartMs;

    // Crossing backwards discards the splits. A U-turn across the line
    // cannot finish a lap or zero the clock. Returning all the way to the
    // start in reverse also leaves the next forward lap eligible.
    const raw = t - this.previous;
    this.previous = t;
    const wrap = raw < -0.5 ? 1 : raw > 0.5 ? -1 : 0;
    const delta = raw + wrap;
    const returning = this.behindStart;
    if (wrap === -1) {
      this.behindStart = true;
      p.nextCheckpointIndex = 0;
    }
    if (t < 1 / GATES) this.behindStart = false;
    p.progressRatio = this.behindStart ? 0 : t;
    if (Math.abs(delta) > 1 / GATES + 1e-9) this.invalid = true;
    if (delta <= 0 || this.behindStart) return;

    // Gates 0..10 at 1/12..11/12. Gate 11 is the start/finish line.
    if (wrap !== 1) {
      const gate = (p.nextCheckpointIndex + 1) / GATES;
      if (!this.invalid && t >= gate && t - delta < gate + 1e-9) p.nextCheckpointIndex++;
      return;
    }
    if (returning && !this.invalid) return;
    if (!this.invalid && p.nextCheckpointIndex === GATES - 1 && p.currentLapTimeMs > 0) {
      p.lastLapTimeMs = p.currentLapTimeMs;
      p.bestLapTimeMs = Math.min(p.bestLapTimeMs ?? Infinity, p.lastLapTimeMs);
      p.isFinished = p.currentLap === p.totalLaps;
      this.recordLap(vehicle, weather, driftScore);
      if (p.isFinished) {
        p.progressRatio = 1;
        return;
      }
      p.currentLap++;
    }
    // An invalid lap must start again at the line, never halfway round.
    this.invalid = false;
    this.lapStartMs = p.totalRaceTimeMs;
    p.currentLapTimeMs = 0;
    p.nextCheckpointIndex = 0;
    p.progressRatio = t;
  }

  private recordLap(vehicleId: VehicleId, weatherId: WeatherId, driftScore: number) {
    const p = this.progress;
    const old = this.records.get(this.trackId);
    const lap = p.lastLapTimeMs!;
    const faster = !old || lap < old.bestLapTimeMs;
    p.isNewRecord ||= faster;
    // TrackRecord has one attribution: keep it attached to the best lap.
    // Zero represents a saved lap with no completed race yet.
    const bestRace = old?.bestRaceTimeMs || Infinity;
    const race = p.isFinished ? Math.min(bestRace, p.totalRaceTimeMs) : old?.bestRaceTimeMs ?? 0;
    this.records.save({
      trackId: this.trackId,
      bestLapTimeMs: faster ? lap : old.bestLapTimeMs,
      bestRaceTimeMs: race,
      bestDriftScore: Math.max(old?.bestDriftScore ?? 0, driftScore),
      vehicleId: faster ? vehicleId : old.vehicleId,
      weatherId: faster ? weatherId : old.weatherId,
      recordedAtIso: faster ? new Date().toISOString() : old.recordedAtIso
    });
  }
}
