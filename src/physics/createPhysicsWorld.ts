import type { PhysicsWorldAPI, PhysicsWorldOptions } from '../types/game';
import { RaceManager, TrackRecords } from './raceManager';
import { SplineTrack } from './splineTrack';
import { VehiclePhysics } from './vehiclePhysics';

const STEP = 1 / 120;
const MAX_FRAME = 0.25;

export function createPhysicsWorld(options: PhysicsWorldOptions): PhysicsWorldAPI {
  let { track, vehicle, weather, totalLaps = track.defaultLaps } = options;
  const records = new TrackRecords();
  let circuit = new SplineTrack(track);
  let car = new VehiclePhysics(circuit, vehicle, weather);
  let race = new RaceManager(track.id, totalLaps, records);
  let remainder = 0;
  let resetHeld = false;

  function resetRace() {
    car = new VehiclePhysics(circuit, vehicle, weather);
    race = new RaceManager(track.id, totalLaps, records);
    remainder = 0;
    resetHeld = false;
  }

  return {
    step(dtSec, input) {
      if (!Number.isFinite(dtSec) || dtSec <= 0 || race.finished) return;
      if (input.reset && !resetHeld) car.reset(true);
      resetHeld = input.reset;
      remainder += Math.min(dtSec, MAX_FRAME);
      while (remainder + 1e-12 >= STEP && !race.finished) {
        car.step(STEP, input);
        race.update(STEP, car.progress, vehicle.id, weather.id, car.score);
        remainder -= STEP;
      }
    },
    setWeather(next) {
      weather = next;
      car.setWeather(next);
    },
    setVehicle(next) {
      vehicle = next;
      resetRace();
    },
    setTrack(next, laps = next.defaultLaps) {
      circuit = new SplineTrack(next);
      track = next;
      totalLaps = laps;
      resetRace();
    },
    resetRace,
    resetVehicleToTrack: () => car.reset(),
    getVehicleState: () => car.getState(),
    getLapProgress: () => race.getProgress(),
    getTrackSamples: count => circuit.getSamples(count),
    getTrackLengthMeters: () => circuit.lengthMeters,
    getTrackRecord: id => records.get(id),
    getAllTrackRecords: () => records.all()
  };
}
