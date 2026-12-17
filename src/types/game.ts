export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type WeatherId = 'sunny' | 'sunset' | 'storm' | 'night';

export type VehicleId = 'egret-gt' | 'phoenix-drift' | 'xmu-volt';

export type TrackId = 'yanwu-coast' | 'gulang-hairpin' | 'egret-neon-bridge';

export type TrackZone = 'beach' | 'bridge' | 'avenue' | 'tunnel' | 'jump' | 'mountain';

export type CameraMode = 'chase' | 'cinematic' | 'hood';

export interface WeatherConfig {
  id: WeatherId;
  name: string;
  subtitle: string;
  /** Physical tire grip multiplier (1.0 = dry asphalt, 0.72 = tropical storm wet road) */
  gripMultiplier: number;
  /** Aerodynamic drag multiplier */
  dragMultiplier: number;
  /** Subtle crosswind force along world X (m/s^2) */
  windLateralForce: number;
  /** Road visual wetness [0..1] for specular reflections */
  roadWetness: number;
  /** Rain particle density [0..1] */
  rainIntensity: number;
  /** Lightning flash probability [0..1] */
  lightningIntensity: number;
  /** Visual palette & lighting hints for renderer */
  visuals: {
    skyTopColor: string;
    skyHorizonColor: string;
    fogColor: string;
    fogDensity: number;
    sunColor: string;
    sunIntensity: number;
    sunElevationDeg: number;
    sunAzimuthDeg: number;
    ambientColor: string;
    ambientIntensity: number;
    waterDeepColor: string;
    waterShallowColor: string;
    bloomStrength: number;
    headlightsOn: boolean;
  };
}

export interface VehicleProfile {
  /** Real-world supercar inspiration prototype */
  inspiration: string;
  drivetrain: 'AWD 四驱' | 'RWD 后驱' | 'Quad-Motor 四电机';
  powertrain: string;
  horsepower: number;
  zeroToHundredSec: number;
  originStory: string;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  codename: string;
  tagline: string;
  profile: VehicleProfile;
  /** Display ratings [0..100] for garage UI */
  ratings: {
    topSpeed: number;
    acceleration: number;
    handling: number;
    drift: number;
  };
  /** Visual colors */
  visuals: {
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
    caliperColor: string;
    length: number;
    width: number;
    height: number;
  };
  /** Real physics tuning parameters */
  physics: {
    massKg: number;
    maxSpeedKmh: number;
    engineAccel: number;
    brakeDecel: number;
    reverseMaxSpeedKmh: number;
    maxSteerRad: number;
    steerResponse: number;
    baseGrip: number;
    driftGrip: number;
    driftYawBoost: number;
    nitroAccelBonus: number;
    nitroTopSpeedBonusKmh: number;
    nitroDrainPerSec: number;
    nitroDriftGainPerSec: number;
    suspensionTravel: number;
  };
}

export interface TrackControlPoint {
  x: number;
  y: number;
  z: number;
  /** Full road width in meters */
  width: number;
  /** Road banking angle in radians */
  bankingRad: number;
  /** Visual & environmental zone tag */
  zone: TrackZone;
}

export interface TrackSpec {
  id: TrackId;
  name: string;
  englishName: string;
  location: string;
  description: string;
  difficulty: '新手友好' | '进阶漂移' | '极速挑战';
  defaultLaps: number;
  recommendedWeather: WeatherId;
  /** Estimated length in km for UI display */
  estimatedLengthKm: number;
  /** Closed-loop 3D spline control points */
  controlPoints: TrackControlPoint[];
}

export interface TrackSamplePoint {
  t: number;
  position: Vec3;
  tangent: Vec3;
  right: Vec3;
  normal: Vec3;
  width: number;
  bankingRad: number;
  zone: TrackZone;
}

export interface ControlInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. 1 (right)
  handbrake: boolean;
  nitro: boolean;
  reset: boolean;
}

export interface VehicleState {
  position: Vec3;
  velocity: Vec3;
  /** World-space yaw angle in radians (0 = +Z, or tangent-aligned) */
  heading: number;
  /** Nose pitch in radians (+ = nose up) */
  pitch: number;
  /** Body roll in radians (+ = lean right) */
  roll: number;
  speedMs: number;
  speedKmh: number;
  rpm: number;
  gear: number;
  isGrounded: boolean;
  airTimeSec: number;
  isDrifting: boolean;
  driftAngleDeg: number;
  driftScoreCurrent: number;
  driftScoreTotal: number;
  driftCombo: number;
  nitroAmount: number; // 0..100
  isNitroActive: boolean;
  steerAngleRad: number;
  wheelSpinRad: number;
  /** FL, FR, RL, RR suspension compression [0..1] */
  suspensionCompression: [number, number, number, number];
  /** Telemetry for STEM HUD */
  lateralG: number;
  longitudinalG: number;
  effectiveGrip: number;
  /** Current track projection info */
  trackProgress: number; // 0..1
  lateralOffset: number;
  currentZone: TrackZone;
  wallHitIntensity: number; // 0..1 pulse on guardrail collision
}

export interface LapProgress {
  currentLap: number;
  totalLaps: number;
  currentLapTimeMs: number;
  totalRaceTimeMs: number;
  lastLapTimeMs: number | null;
  bestLapTimeMs: number | null;
  nextCheckpointIndex: number;
  checkpointCount: number;
  progressRatio: number;
  isFinished: boolean;
  isNewRecord: boolean;
}

export interface TrackRecord {
  trackId: TrackId;
  bestLapTimeMs: number;
  bestRaceTimeMs: number;
  bestDriftScore: number;
  vehicleId: VehicleId;
  weatherId: WeatherId;
  recordedAtIso: string;
}

export interface PhysicsWorldOptions {
  track: TrackSpec;
  vehicle: VehicleSpec;
  weather: WeatherConfig;
  totalLaps?: number;
}

export interface PhysicsWorldAPI {
  step(dtSec: number, input: ControlInput): void;
  setWeather(weather: WeatherConfig): void;
  setVehicle(vehicle: VehicleSpec): void;
  setTrack(track: TrackSpec, totalLaps?: number): void;
  resetRace(): void;
  resetVehicleToTrack(): void;
  getVehicleState(): VehicleState;
  getLapProgress(): LapProgress;
  getTrackSamples(count?: number): TrackSamplePoint[];
  getTrackLengthMeters(): number;
  getTrackRecord(trackId: TrackId): TrackRecord | null;
  getAllTrackRecords(): Record<TrackId, TrackRecord | null>;
}
