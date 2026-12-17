import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRACK_LIST, TRACKS } from '../../data/tracks';
import { VEHICLE_LIST, VEHICLES } from '../../data/vehicles';
import { WEATHER_CONFIGS } from '../../data/weather';
import type {
  ControlInput, PhysicsWorldAPI, TrackSpec, Vec3, VehicleId, VehicleSpec, WeatherId
} from '../../types/game';
import { createPhysicsWorld, SplineTrack } from '..';
import { RaceManager, TrackRecords } from '../raceManager';

const bridge = TRACKS['egret-neon-bridge'];
const gt = VEHICLES['egret-gt'];
const { sunny, storm } = WEATHER_CONFIGS;
const coast = TRACKS['yanwu-coast'];
const full: ControlInput = { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false, reset: false };
const stop = { throttle: 0, brake: 1 };
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function storage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); }
  };
}

beforeEach(() => { vi.stubGlobal('localStorage', storage()); });
afterEach(() => { vi.unstubAllGlobals(); });

function world(track: TrackSpec = bridge, vehicle: VehicleSpec = gt) {
  return createPhysicsWorld({ track, vehicle, weather: sunny, totalLaps: 1 });
}

function drive(w: PhysicsWorldAPI, seconds: number, controls: Partial<ControlInput> = {}, fps = 60) {
  const input = { ...full, ...controls };
  for (let i = 0; i < Math.round(seconds * fps); i++) w.step(1 / fps, input);
  return w.getVehicleState();
}

it('upshifts under load without dropping to idle or hunting between gears', () => {
  const w = world();
  let s = w.getVehicleState();
  for (let i = 0; i < 300 && s.gear === 1; i++) s = drive(w, 1 / 60);
  expect(s.gear).toBe(2);
  const before = s.rpm;
  const after = drive(w, 0.16);
  expect(after.gear).toBe(2);
  expect(after.rpm).toBeLessThan(before);
  expect(after.rpm).toBeGreaterThan(4000);
  expect(drive(w, 0.12, stop).gear).toBe(2);
});

describe.each(TRACK_LIST)('$id closed spline', spec => {
  const road = new SplineTrack(spec);

  it('has a continuous seam and uniformly spaced, finite orthonormal samples', () => {
    const samples = road.getSamples(1024);
    expect(road.sampleAt(1)).toEqual(samples[0]);
    expect(road.sampleAt(-0.25)).toEqual(road.sampleAt(0.75));
    expect(road.lengthMeters).toBeGreaterThan(1000);
    const spacing = road.lengthMeters / samples.length;
    let maxSpacingError = 0, maxFrameError = 0, minContinuity = 1, minHeight = Infinity;
    for (const [i, s] of samples.entries()) {
      const next = samples[(i + 1) % samples.length];
      maxSpacingError = Math.max(maxSpacingError, Math.abs(distance(s.position, next.position) - spacing));
      minContinuity = Math.min(minContinuity, dot(s.tangent, next.tangent), dot(s.normal, next.normal));
      minHeight = Math.min(minHeight, s.position.y);
      const { tangent: f, normal: n, right: r } = s;
      maxFrameError = Math.max(maxFrameError, Math.abs(dot(f, n)), Math.abs(dot(f, r)), Math.abs(dot(n, r)),
        Math.abs(dot(f, f) - 1), Math.abs(dot(n, n) - 1), Math.abs(dot(r, r) - 1), Math.max(0, 0.95 - n.y));
    }
    expect(minHeight).toBeGreaterThan(2);
    expect(maxSpacingError).toBeLessThan(0.003);
    expect(maxFrameError).toBeLessThan(1e-10);
    expect(minContinuity).toBeGreaterThan(0.98);
  });

  it('round trips centerline and banked road edges to within 2 mm', () => {
    for (const cp of spec.controlPoints) {
      const projection = road.project(cp.x, cp.z);
      expect(projection.zone).toBe(cp.zone);
      expect(projection.y).toBeCloseTo(cp.y, 5);
      expect(projection.roadWidth).toBeCloseTo(cp.width, 5);
    }
    let error = 0;
    for (const s of road.getSamples(512)) {
      for (const offset of [-s.width / 2, 0, s.width / 2]) {
        const p = road.project(s.position.x + offset * s.right.x, s.position.z + offset * s.right.z);
        error = Math.max(error, Math.abs(p.y - (s.position.y + offset * s.right.y)),
          Math.abs(p.lateralOffset - offset));
        if (!offset) error = Math.max(error, Math.abs(s.t - p.t) * road.lengthMeters);
      }
    }
    expect(error).toBeLessThan(0.002);
  });
});

describe('powertrain, steering and weather', () => {
  // Extend the approach in a test fixture to measure the limiter without rails or jumps.
  const straight: TrackSpec = {
    ...bridge,
    controlPoints: [[0, 0], [0, -1000], [0, -1200], [350, -1200], [350, 200], [0, 200]]
      .map(([x, z]) => ({ ...bridge.controlPoints[0], x, z }))
  };

  it.each(VEHICLE_LIST)('$id approaches its rated speed, stops and can select reverse', vehicle => {
    const w = world(straight, vehicle);
    const vmax = vehicle.physics.maxSpeedKmh;
    const fast = drive(w, 9);
    expect(fast.wallHitIntensity).toBe(0);
    expect(fast.speedKmh).toBeGreaterThan(vmax * 0.98);
    expect(fast.speedKmh).toBeLessThan(vmax + 0.1);
    const stopped = drive(w, 4, stop);
    expect(stopped.speedMs).toBe(0);
    expect(stopped.velocity).toEqual({ x: 0, y: 0, z: 0 });
    drive(w, 0.1, { throttle: 0 });
    const reverse = drive(w, 3, stop);
    expect(reverse.gear).toBe(-1);
    expect(reverse.velocity.z).toBeGreaterThan(5);
    expect(reverse.speedKmh).toBeLessThanOrEqual(vehicle.physics.reverseMaxSpeedKmh + 0.1);
  });

  it('transfers weight front to rear, then to the front and the outside of a right turn', () => {
    const w = world();
    const accelerating = drive(w, 1.2);
    expect(accelerating.pitch).toBeGreaterThan(0.01);
    expect(accelerating.suspensionCompression[2]).toBeGreaterThan(accelerating.suspensionCompression[0]);
    const braking = drive(w, 0.25, stop);
    expect(braking.pitch).toBeLessThan(-0.01);
    expect(braking.suspensionCompression[1]).toBeGreaterThan(braking.suspensionCompression[3]);
    const corner = drive(w, 0.45, { steer: 0.8 });
    expect(corner.roll).toBeLessThan(-0.005);
    expect(corner.suspensionCompression[0]).toBeGreaterThan(corner.suspensionCompression[1]);
    expect(corner.suspensionCompression[2]).toBeGreaterThan(corner.suspensionCompression[3]);
  });

  it('changes grip live and increases both slip and stopping distance at identical entry speeds', () => {
    function run(weather: typeof sunny) {
      const w = world();
      const before = drive(w, 1.4);
      w.setWeather(weather);
      const grip = w.getVehicleState().effectiveGrip;
      const slip = Math.abs(drive(w, 0.65, { throttle: 0, steer: 1 }).driftAngleDeg);
      w.resetRace();
      w.setWeather(sunny);
      const start = drive(w, 1.4);
      w.setWeather(weather);
      const end = drive(w, 2, stop);
      expect(end.speedMs).toBe(0);
      expect(start.speedMs).toBe(before.speedMs);
      return { speed: start.speedMs, grip, slip, braking: distance(start.position, end.position) };
    }
    const dry = run(sunny), wet = run(storm);
    expect(wet.speed).toBe(dry.speed);
    expect(wet.grip / dry.grip).toBeCloseTo(storm.gripMultiplier);
    expect(wet.slip).toBeGreaterThan(dry.slip * 1.3);
    expect(wet.braking).toBeGreaterThan(dry.braking * 1.25);
  });

  it('applies crosswind along world X and drag independently of grip', () => {
    const w = world(straight);
    const calm = { ...sunny, windLateralForce: 0 };
    w.setWeather(calm);
    const base = drive(w, 3);
    w.resetRace();
    w.setWeather({ ...calm, windLateralForce: storm.windLateralForce });
    expect(drive(w, 3).position.x).toBeGreaterThan(base.position.x + 0.2);
    w.resetRace();
    w.setWeather({ ...calm, dragMultiplier: storm.dragMultiplier });
    expect(drive(w, 3).speedMs).toBeLessThan(base.speedMs);
  });

  it('breaks traction earlier on wet asphalt even without the handbrake', () => {
    const turn = (weather: typeof sunny) => {
      const w = world();
      drive(w, 1.5);
      w.setWeather(weather);
      return drive(w, 0.9, { throttle: 0, steer: 1 });
    };
    expect(turn(sunny).isDrifting).toBe(false);
    expect(turn(storm).isDrifting).toBe(true);
  });

  it('differentiates launch, drift angle and nitro recovery by vehicle', () => {
    const [balanced, drift, electric] = VEHICLE_LIST.map(vehicle => {
      const w = world(bridge, vehicle);
      const start = drive(w, 1.2);
      const slide = drive(w, 0.6, { handbrake: true, steer: 1 });
      expect(slide.isDrifting).toBe(true);
      expect(slide.driftScoreCurrent).toBeGreaterThan(0);
      expect(slide.driftCombo).toBeGreaterThan(1);
      expect(slide.nitroAmount).toBeGreaterThan(start.nitroAmount);
      const settled = drive(w, 2, stop);
      expect(settled.driftScoreTotal).toBeGreaterThanOrEqual(slide.driftScoreCurrent);
      expect(settled.driftScoreCurrent).toBe(0);
      expect(settled.driftCombo).toBe(1);
      return { launch: start.speedMs, angle: Math.abs(slide.driftAngleDeg), nitro: slide.nitroAmount };
    });
    expect(drift.angle).toBeGreaterThan(balanced.angle);
    expect(balanced.angle).toBeGreaterThan(electric.angle);
    expect(drift.nitro).toBeGreaterThan(balanced.nitro);
    expect(electric.launch).toBeGreaterThan(drift.launch);
  });

  it('ramps up nitro thrust progressively on the same straight', () => {
    const a = world(straight), b = world(straight);
    drive(a, 1);
    drive(b, 1);
    const difference = () => drive(a, 0.05, { nitro: true }).speedMs - drive(b, 0.05).speedMs;
    const first = difference();
    expect(first).toBeGreaterThan(0);
    expect(difference() - first).toBeGreaterThan(first);
  });

  it('burns the tank for extra acceleration and top speed, then cuts boost', () => {
    const w = world(straight);
    const normal = drive(w, 1);
    w.resetRace();
    const boost = drive(w, 1, { nitro: true });
    expect(boost.speedMs).toBeGreaterThan(normal.speedMs + 10);
    expect(boost.nitroAmount).toBeCloseTo(normal.nitroAmount - gt.physics.nitroDrainPerSec);
    expect(boost.isNitroActive).toBe(true);
    w.resetRace();
    drive(w, 6);
    expect(drive(w, 1, { nitro: true }).speedKmh).toBeGreaterThan(gt.physics.maxSpeedKmh + 20);
    const empty = drive(w, 1, { nitro: true });
    expect(empty.nitroAmount).toBe(0);
    expect(empty.isNitroActive).toBe(false);
  });
});

describe('world integration', () => {
  it('is deterministic across render rates, bounds pauses and ignores invalid dt', () => {
    const w = world();
    const slow = drive(w, 2, { steer: 0.2 }, 30);
    w.resetRace();
    expect(drive(w, 2, { steer: 0.2 }, 144)).toEqual(slow);
    expect(w.getLapProgress().totalRaceTimeMs).toBe(2000);
    for (const dt of [-1, NaN, Infinity, 0]) w.step(dt, full);
    expect(w.getVehicleState()).toEqual(slow);
    w.step(1e6, { ...full, steer: NaN, throttle: Infinity });
    expect(w.getLapProgress().totalRaceTimeMs).toBe(2250);
    expect(Number.isFinite(w.getVehicleState().speedMs)).toBe(true);
  });

  it('returns independent snapshots and restarts on track/vehicle changes', () => {
    const w = world();
    const s = drive(w, 1);
    s.position.x = 123;
    s.suspensionCompression[0] = -1;
    w.getLapProgress().currentLap = 5;
    w.getTrackSamples(5)[0].position.z = 123;
    expect(w.getVehicleState().position.x).not.toBe(123);
    expect(w.getVehicleState().suspensionCompression[0]).toBeGreaterThanOrEqual(0);
    expect(w.getLapProgress().currentLap).toBe(1);
    expect(w.getTrackSamples(5)[0].position.z).toBe(0);
    const oldLength = w.getTrackLengthMeters();
    w.setTrack(coast, 3);
    expect(w.getTrackLengthMeters()).not.toBe(oldLength);
    expect(w.getVehicleState().currentZone).toBe('beach');
    expect(w.getLapProgress().totalLaps).toBe(3);
    drive(w, 0.5);
    w.setWeather(storm);
    w.setVehicle(VEHICLES['phoenix-drift']);
    expect(w.getVehicleState().effectiveGrip).toBeCloseTo(storm.gripMultiplier * VEHICLES['phoenix-drift'].physics.baseGrip);
    expect(w.getLapProgress().totalRaceTimeMs).toBe(0);
    expect(w.getLapProgress().totalLaps).toBe(3);
    w.setTrack(bridge);
    expect(w.getLapProgress().totalLaps).toBe(bridge.defaultLaps);
  });

  it('smoothly recenters once per key press without rewarding nitro or resetting time', () => {
    const w = world();
    drive(w, 1.5);
    const before = drive(w, 0.75, { steer: 1, nitro: true });
    expect(before.lateralOffset).toBeGreaterThan(1);
    const halfway = drive(w, 0.1, { reset: true });
    expect(halfway.lateralOffset).toBeLessThan(before.lateralOffset);
    expect(halfway.lateralOffset).toBeGreaterThan(0);
    const center = drive(w, 0.15, { reset: true });
    expect(center.lateralOffset).toBeCloseTo(0);
    expect(center.trackProgress).toBe(before.trackProgress);
    expect(center.nitroAmount).toBe(before.nitroAmount);
    expect(w.getLapProgress().totalRaceTimeMs).toBe(2500);
    expect(drive(w, 0.4, { reset: true }).speedMs).toBeGreaterThan(5);
    w.resetVehicleToTrack();
    const reset = w.getVehicleState();
    expect(reset.velocity).toEqual({ x: 0, y: 0, z: 0 });
    const sample = new SplineTrack(bridge).sampleAt(reset.trackProgress);
    expect(distance(reset.position, sample.position)).toBeLessThan(1e-6);
    expect(reset.heading).toBeCloseTo(Math.atan2(sample.tangent.x, sample.tangent.z));
  });

  it.each([-1, 1])('rebounds from wall %i and keeps tangential velocity without penetration', side => {
    const w = world();
    const road = new SplineTrack(bridge);
    let previous = drive(w, 1.5), impacts = 0, penetration = -Infinity;
    for (let frame = 0; frame < 720; frame++) {
      const s = drive(w, 1 / 120, { steer: side }, 120);
      const p = road.project(s.position.x, s.position.z);
      penetration = Math.max(penetration, Math.abs(p.lateralOffset) - (p.width - gt.visuals.width) / 2);
      const numbers = [...Object.values(s), ...Object.values(s.position), ...Object.values(s.velocity),
        ...s.suspensionCompression];
      if (numbers.some(v => typeof v === 'number' && !Number.isFinite(v))) throw new Error('Non-finite telemetry');
      if (s.wallHitIntensity > previous.wallHitIntensity && ++impacts === 1) {
        // An oblique nose contact happens before the centre reaches the side-on limit.
        expect(Math.abs(p.lateralOffset)).toBeLessThan((p.width - gt.visuals.width) / 2 - 0.15);
        const wheel = side === 1 ? 1 : 0;
        expect(s.suspensionCompression[wheel]).toBeGreaterThan(previous.suspensionCompression[wheel]);
        expect(dot(s.velocity, p.right) * side).toBeLessThan(0);
        expect(dot(s.velocity, p.tangent)).toBeGreaterThan(dot(previous.velocity, p.tangent) * 0.8);
        expect(s.speedMs).toBeLessThan(previous.speedMs);
      }
      previous = s;
    }
    expect(impacts).toBeGreaterThan(1);
    expect(penetration).toBeLessThanOrEqual(0.0001);
    expect(previous.speedMs).toBeGreaterThan(10);
    expect(previous.trackProgress).toBeGreaterThan(0.08);
    const escape = drive(w, 0.85, { steer: -side });
    expect(Math.abs(escape.lateralOffset)).toBeLessThan(Math.abs(previous.lateralOffset) - 2);
    expect(escape.speedMs).toBeGreaterThan(previous.speedMs + 5);
  });

  it.each(TRACK_LIST)('drives $id through all gates, including launches and damped landings', spec => {
    const w = world(spec), road = new SplineTrack(spec);
    let launches = 0, landings = 0, peakHeight = 0, peakCompression = 0;
    let previous = w.getVehicleState(), landingFrame = -100;
    const gates = new Set<number>();
    // Pursue a point ahead of the car using only steering/throttle, never teleport.
    for (let frame = 0; frame < 60 * 110 && !w.getLapProgress().isFinished; frame++) {
      const { trackProgress, speedMs, position, heading } = previous;
      const aim = road.sampleAt(trackProgress + (7 + speedMs * 0.6) / road.lengthMeters).position;
      const error = heading - Math.atan2(aim.x - position.x, aim.z - position.z);
      const steer = 3.8 * Math.atan2(Math.sin(error), Math.cos(error));
      const s = drive(w, 1 / 60, { throttle: speedMs < 28 ? 1 : 0, steer });
      gates.add(w.getLapProgress().nextCheckpointIndex);
      if (!s.isGrounded) {
        const ground = road.project(s.position.x, s.position.z);
        peakHeight = Math.max(peakHeight, s.position.y - ground.y);
        if (previous.isGrounded) {
          launches++;
          expect(s.currentZone).toBe('jump');
          expect(s.velocity.y).toBeGreaterThan(0);
        } else {
          expect(s.velocity.y - previous.velocity.y).toBeCloseTo(-9.81 / 60, 6);
          expect(s.airTimeSec).toBeGreaterThan(previous.airTimeSec);
        }
      } else if (!previous.isGrounded) {
        landings++;
        landingFrame = frame;
        expect(s.airTimeSec).toBe(0);
        expect(s.position.y).toBeCloseTo(road.project(s.position.x, s.position.z).y, 4);
      }
      if (frame - landingFrame < 12) peakCompression = Math.max(peakCompression, ...s.suspensionCompression);
      previous = s;
    }
    expect(launches).toBe(spec.controlPoints.filter(cp => cp.zone === 'jump').length);
    expect(landings).toBe(launches);
    if (launches) {
      expect(peakHeight).toBeGreaterThan(0.4);
      expect(peakCompression).toBeGreaterThan(0.6);
      expect(peakCompression).toBeLessThanOrEqual(1);
    }
    const finish = w.getLapProgress();
    expect(gates.size).toBe(finish.checkpointCount);
    expect(finish.isFinished).toBe(true);
    expect(finish.isNewRecord).toBe(true);
    expect(finish.progressRatio).toBe(1);
    expect(finish.lastLapTimeMs).toBe(finish.totalRaceTimeMs);
    expect(world().getTrackRecord(spec.id)?.bestLapTimeMs).toBe(finish.lastLapTimeMs);
    drive(w, 1);
    expect(w.getLapProgress()).toEqual(finish);

    // Full throttle without steering must lose to the conservative 28 m/s
    // driver above. A continuous guardrail used to produce faster records.
    w.resetRace();
    drive(w, finish.totalRaceTimeMs / 1000, {}, 120);
    expect(w.getLapProgress().isFinished).toBe(false);
    expect(w.getVehicleState().trackProgress).toBeLessThan(0.95);
  });
});

function lap(race: RaceManager, seconds: number, vehicle: VehicleId = gt.id, weather: WeatherId = 'sunny', score = 0) {
  for (let i = 1; i <= 120; i++) race.update(seconds / 120, (i % 120) / 120, vehicle, weather, score);
}

describe('lap rules and records', () => {
  it('times each lap separately, persists immediately and freezes results on finish', () => {
    const race = new RaceManager(coast.id, 2);
    lap(race, 60, gt.id, 'night', 300);
    expect(race.getProgress()).toMatchObject({
      currentLap: 2, lastLapTimeMs: 60000, currentLapTimeMs: 0, nextCheckpointIndex: 0, isFinished: false
    });
    expect(world().getTrackRecord(coast.id)?.bestLapTimeMs).toBe(60000);
    lap(race, 55, gt.id, 'storm', 450);
    expect(race.getProgress()).toMatchObject({
      currentLap: 2, totalRaceTimeMs: 115000, lastLapTimeMs: 55000, bestLapTimeMs: 55000,
      isFinished: true, isNewRecord: true
    });
    expect(world().getTrackRecord(coast.id)).toMatchObject({
      bestRaceTimeMs: 115000, bestLapTimeMs: 55000, bestDriftScore: 450, weatherId: 'storm'
    });
  });

  it('does not count reversing, shuttling across the finish or skipping gates', () => {
    const race = new RaceManager(coast.id, 1);
    const tick = (t: number) => race.update(0.5, t, gt.id, 'sunny', 0);
    for (let i = 119; i >= 0; i--) tick(i / 120);
    for (let i = 0; i < 12; i++) { tick(0.99); tick(0.01); }
    expect(race.getProgress().nextCheckpointIndex).toBe(0);
    expect(race.finished).toBe(false);
    expect(race.getProgress().currentLapTimeMs).toBe(72000);
    lap(race, 60);
    expect(race.finished).toBe(true);
    expect(race.getProgress().lastLapTimeMs).toBe(132000);
    const skipped = new RaceManager(bridge.id, 1);
    for (let i = 1; i <= 120; i++) {
      if (i < 30 || i > 60) skipped.update(0.5, (i % 120) / 120, gt.id, 'sunny', 0);
    }
    expect(skipped.finished).toBe(false);
    expect(skipped.getProgress().lastLapTimeMs).toBeNull();
    expect(world().getTrackRecord(bridge.id)).toBeNull();
    lap(skipped, 70);
    expect(skipped.finished).toBe(true);
    expect(skipped.getProgress().bestLapTimeMs).toBe(70000);
  });

  it('keeps personal best attribution across slower races, ties and independent tracks', () => {
    lap(new RaceManager(coast.id, 1), 50, gt.id, 'sunset');
    lap(new RaceManager(bridge.id, 1), 43, 'xmu-volt');
    for (const time of [55, 50]) {
      const slower = new RaceManager(coast.id, 1);
      lap(slower, time, 'phoenix-drift', 'storm', 500);
      expect(slower.getProgress().isNewRecord).toBe(false);
    }
    const all = world().getAllTrackRecords();
    expect(all[coast.id]).toMatchObject({
      bestLapTimeMs: 50000, bestRaceTimeMs: 50000, vehicleId: gt.id, weatherId: 'sunset', bestDriftScore: 500
    });
    expect(all[bridge.id]?.bestLapTimeMs).toBe(43000);
    expect(all['gulang-hairpin']).toBeNull();
    const faster = new RaceManager(coast.id, 1);
    lap(faster, 49, 'xmu-volt', 'night');
    expect(faster.getProgress().isNewRecord).toBe(true);
    expect(world().getTrackRecord(coast.id)).toMatchObject({
      bestLapTimeMs: 49000, vehicleId: 'xmu-volt', weatherId: 'night', bestDriftScore: 500
    });
  });

  it('ignores corrupt records and retains new bests when storage throws or is unavailable', () => {
    for (const value of ['{', 'null', '{"bestLapTimeMs":-1}']) {
      const records = new TrackRecords({ getItem: () => value, setItem: () => {} });
      expect(records.get(coast.id)).toBeNull();
    }
    const blocked = () => { throw new Error('Storage denied'); };
    const denied = { getItem: blocked, setItem: blocked };
    lap(new RaceManager(coast.id, 1, new TrackRecords(denied)), 45);
    expect(new TrackRecords(denied).get(coast.id)?.bestLapTimeMs).toBe(45000);
    vi.stubGlobal('localStorage', undefined);
    lap(new RaceManager(bridge.id, 1), 44);
    expect(world().getTrackRecord(bridge.id)?.bestLapTimeMs).toBe(44000);
  });
});
