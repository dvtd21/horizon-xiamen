import type { ControlInput, VehicleSpec, VehicleState, WeatherConfig } from '../types/game';
import type { SplineTrack, TrackProjection } from './splineTrack';

const G = 9.81;
const SHIFT_SPEED = [64, 106, 151, 198, 245, 292, 360];
const TAU = Math.PI * 2;
const SCRAPE_GRACE = 0.4;
const SCRAPE_RAMP = 1.1;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));
const angle = (rad: number) => Math.atan2(Math.sin(rad), Math.cos(rad));
const approach = (v: number, goal: number, rate: number, dt: number) =>
  v + (goal - v) * (1 - Math.exp(-rate * dt));

export class VehiclePhysics {
  private readonly state: VehicleState;
  private road: TrackProjection;
  private readonly springRates = [0, 0, 0, 0];
  private brakeHeld = false;
  private reversing = false;
  private rearGripReduced = false;
  private driftGrace = 0;
  private scrapeTime = 0;
  private impactYawRate = 0;
  private boostPressure = 0;
  private sustainedContact = 0;
  private recovery?: { time: number; offset: number; height: number; yaw: number; pitch: number; roll: number };

  constructor(private readonly track: SplineTrack, private readonly spec: VehicleSpec, private weather: WeatherConfig) {
    const { position, tangent, bankingRad, zone } = track.sampleAt(0);
    this.road = track.project(position.x, position.z);
    this.state = {
      position, velocity: { x: 0, y: 0, z: 0 }, heading: Math.atan2(tangent.x, tangent.z),
      pitch: Math.asin(tangent.y), roll: bankingRad, speedMs: 0, speedKmh: 0, gear: 1, rpm: 900,
      isGrounded: true, airTimeSec: 0, isDrifting: false, driftAngleDeg: 0,
      driftScoreCurrent: 0, driftScoreTotal: 0, driftCombo: 1, nitroAmount: 50, isNitroActive: false,
      steerAngleRad: 0, wheelSpinRad: 0, suspensionCompression: [0.5, 0.5, 0.5, 0.5],
      lateralG: 0, longitudinalG: 0, effectiveGrip: spec.physics.baseGrip * weather.gripMultiplier,
      trackProgress: 0, lateralOffset: 0, currentZone: zone, wallHitIntensity: 0
    };
  }

  getState(): VehicleState {
    const s = this.state;
    return { ...s, position: { ...s.position }, velocity: { ...s.velocity },
      suspensionCompression: [...s.suspensionCompression] };
  }

  get progress() { return this.state.trackProgress; }
  get score() { return this.state.driftScoreTotal; }

  setWeather(weather: WeatherConfig) {
    this.weather = weather;
    const p = this.spec.physics;
    this.state.effectiveGrip = (this.rearGripReduced ? p.driftGrip : p.baseGrip) * weather.gripMultiplier;
  }

  reset(smooth = false) {
    const s = this.state;
    const { tangent, position, t, bankingRad } = this.road;
    const heading = Math.atan2(tangent.x, tangent.z);
    const pitch = Math.asin(tangent.y);
    this.recovery = smooth ? {
      time: 0.25, offset: s.lateralOffset, height: s.position.y - position.y - this.road.right.y * s.lateralOffset,
      yaw: angle(s.heading - heading), pitch: s.pitch - pitch, roll: s.roll - bankingRad
    } : undefined;
    this.brakeHeld = this.reversing = this.rearGripReduced = false;
    this.driftGrace = 0;
    this.scrapeTime = this.impactYawRate = this.boostPressure = 0;
    this.sustainedContact = 0;
    this.springRates.fill(0);
    s.velocity = { x: 0, y: 0, z: 0 };
    s.speedMs = s.speedKmh = s.airTimeSec = s.steerAngleRad = s.wallHitIntensity = 0;
    s.gear = 1;
    s.rpm = 900;
    s.lateralG = s.longitudinalG = s.driftScoreCurrent = s.driftAngleDeg = 0;
    s.isDrifting = s.isNitroActive = false;
    s.isGrounded = true;
    s.driftCombo = 1;
    s.effectiveGrip = this.spec.physics.baseGrip * this.weather.gripMultiplier;
    s.suspensionCompression.fill(0.5);
    this.road = { ...this.road, lateralOffset: 0, y: position.y };
    s.trackProgress = t;
    if (!smooth) {
      s.heading = heading;
      s.pitch = pitch;
      s.roll = bankingRad;
      s.position = { ...position };
      s.lateralOffset = 0;
    }
  }

  step(dt: number, input: ControlInput) {
    const s = this.state;
    if (this.recovery) {
      const r = this.recovery;
      r.time -= dt;
      const u = r.time < 1e-9 ? 0 : r.time / 0.25;
      const weight = u * u * (3 - 2 * u);
      const { position, right, tangent, bankingRad } = this.road;
      s.heading = angle(Math.atan2(tangent.x, tangent.z) + r.yaw * weight);
      s.pitch = Math.asin(tangent.y) + r.pitch * weight;
      s.roll = bankingRad + r.roll * weight;
      s.lateralOffset = r.offset * weight;
      s.position.x = position.x + right.x * s.lateralOffset;
      s.position.z = position.z + right.z * s.lateralOffset;
      s.position.y = position.y + right.y * s.lateralOffset + r.height * weight;
      s.isGrounded = r.height * weight < 1e-6;
      if (!u) this.recovery = undefined;
      return;
    }
    const beforeX = s.velocity.x, beforeZ = s.velocity.z;
    const lastZone = s.currentZone;
    s.wallHitIntensity = Math.max(0, s.wallHitIntensity - dt * 3);
    this.scrapeTime = Math.max(0, this.scrapeTime - dt);
    // Micro-bounces briefly separate the car from the rail. Build pressure
    // over repeated contacts and release it twice as fast when steering away.
    this.sustainedContact = clamp(
      this.sustainedContact + (this.scrapeTime > 0 ? dt : -2 * dt), 0, SCRAPE_GRACE + SCRAPE_RAMP
    );
    this.drive(dt, input);
    s.heading = angle(s.heading + this.impactYawRate * dt);
    this.impactYawRate *= Math.exp(-dt * 10);
    s.position.x += s.velocity.x * dt;
    s.position.z += s.velocity.z * dt;
    this.road = this.track.project(s.position.x, s.position.z);
    this.resolveWall();
    s.trackProgress = this.road.t;
    s.currentZone = this.road.zone;
    s.lateralOffset = this.road.lateralOffset;
    s.speedMs = Math.hypot(s.velocity.x, s.velocity.z);
    s.speedKmh = s.speedMs * 3.6;

    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    const forward = sin * s.velocity.x + cos * s.velocity.z;
    const lateral = -cos * s.velocity.x + sin * s.velocity.z;
    const ax = (s.velocity.x - beforeX) / (dt * G), az = (s.velocity.z - beforeZ) / (dt * G);
    s.longitudinalG = approach(s.longitudinalG, clamp(ax * sin + az * cos, -5, 5), 14, dt);
    s.lateralG = approach(s.lateralG, clamp(-ax * cos + az * sin, -5, 5), 14, dt);
    const impact = this.verticalMotion(dt, lastZone !== 'jump' && s.currentZone === 'jump');
    this.suspension(dt, sin, cos, impact);
    s.driftAngleDeg = s.speedMs < 0.5 ? 0 : Math.atan2(lateral, Math.abs(forward)) * 180 / Math.PI;
    this.scoreDrift(dt, forward, input.handbrake);
    s.wheelSpinRad = (s.wheelSpinRad + forward * dt / 0.34) % TAU;
    // Ratio changes keep the engine in its power band. A lower downshift
    // threshold prevents rapid gear hunting near the upshift speed.
    const limits = SHIFT_SPEED;
    let gear = Math.max(1, s.gear);
    while (gear < limits.length && s.speedKmh > limits[gear - 1]) gear++;
    while (gear > 1 && s.speedKmh < limits[gear - 2] * 0.83) gear--;
    s.gear = forward < -0.1 ? -1 : gear;
    const target = Math.max(900 + clamp(input.throttle || 0, 0, 1) * 1050, 7800 * s.speedKmh / limits[gear - 1]);
    s.rpm = approach(s.rpm, clamp(target, 900, 8500), 22, dt);
  }

  private drive(dt: number, input: ControlInput) {
    const s = this.state, p = this.spec.physics, weather = this.weather;
    const v = s.velocity;
    const throttle = clamp(input.throttle || 0, 0, 1), brake = clamp(input.brake || 0, 0, 1);
    const steer = clamp(input.steer || 0, -1, 1);
    const massScale = 1420 / p.massKg;
    const grip = p.baseGrip * weather.gripMultiplier;
    const slide = input.handbrake && s.speedMs > 6;
    this.rearGripReduced = slide;
    s.effectiveGrip = (slide ? p.driftGrip : p.baseGrip) * weather.gripMultiplier;
    s.steerAngleRad = approach(s.steerAngleRad, steer * p.maxSteerRad, p.steerResponse, dt);
    s.isNitroActive = false;
    if (!s.isGrounded) {
      this.boostPressure = 0;
      v.x += weather.windLateralForce * dt;
      return;
    }

    // Holding the brake through a stop keeps the car still. A new press
    // from rest selects reverse, without a second input in ControlInput.
    if (brake && !this.brakeHeld) this.reversing = s.speedMs < 0.1;
    this.brakeHeld = brake > 0;
    if (!brake || throttle > 0) this.reversing = false;
    const backwards = v.x * Math.sin(s.heading) + v.z * Math.cos(s.heading) < 0;
    const direction = s.speedMs > 0.01 ? (backwards ? -1 : 1) : (this.reversing ? -1 : 1);
    const braking = direction === 1 ? brake > 0 && !this.reversing : throttle > 0;
    const power = direction === 1 ? throttle : (this.reversing ? brake * 0.45 : 0);
    const boost = input.nitro && direction === 1 && !brake && !input.handbrake && s.nitroAmount > 0;
    s.isNitroActive = boost;
    this.boostPressure = boost ? approach(this.boostPressure, 1, 15, dt) : 0;
    const boostRatio = boost ? Math.min(1, s.nitroAmount / (p.nitroDrainPerSec * dt)) : 0;
    s.nitroAmount = Math.max(0, s.nitroAmount - p.nitroDrainPerSec * dt * boostRatio);

    // Driven acceleration is specified in m/s². Drag and rotational inertia
    // retain mass dependence. Above the normal limit, boost speed bleeds off.
    const limit = (direction < 0 ? p.reverseMaxSpeedKmh :
      p.maxSpeedKmh + (boost ? p.nitroTopSpeedBonusKmh : 0)) / 3.6;
    const ratio = s.speedMs / limit;
    // One glancing hit lasts 0.12 s and stays within the grace period.
    const friction = 0.39 + 1.19 * Math.max(0, this.sustainedContact - SCRAPE_GRACE) / SCRAPE_RAMP;
    const scrape = this.scrapeTime > 0 ? friction * s.speedMs : 0;
    const drag = 0.55 + scrape + 0.00072 * massScale * weather.dragMultiplier * s.speedMs ** 2;
    const force = power * p.engineAccel * Math.min(1, grip) * Math.max(0, 1 - 0.72 * ratio ** 2);
    const incline = this.road.normal;
    const slope = (incline.x * Math.sin(s.heading) + incline.z * Math.cos(s.heading)) * direction;
    const accel = (braking ? -p.brakeDecel * grip * (direction > 0 ? brake : throttle) :
      force + boostRatio * this.boostPressure * p.nitroAccelBonus) - drag + G * slope
      - (input.handbrake ? (Math.abs(steer) > 0.1 ? 5 : 18) : 0);
    const speed = Math.max(0, Math.min(Math.max(limit, s.speedMs - 12 * dt), s.speedMs + accel * dt));
    if (speed < 0.1 && !power && !boost) {
      v.x = v.z = 0;
      return;
    }

    // Speed-sensitive bicycle yaw. Velocity turns towards the nose at a
    // grip-limited rate; reducing rear grip preserves momentum through a slide.
    const travel = s.speedMs > 0.01 ? Math.atan2(v.x * direction, v.z * direction) : s.heading;
    const wheelbase = this.spec.visuals.length * 0.6;
    const yawRate = direction * speed * Math.tan(s.steerAngleRad) / wheelbase
      / (1 + speed ** 2 / 115) * Math.sqrt(massScale) * (slide ? p.driftYawBoost : 1);
    const slip = clamp(angle(s.heading - travel) - yawRate * dt, -1.02, 1.02);
    const response = (slide ? 4 : 8) * s.effectiveGrip ** 2;
    const capacity = (34 * s.effectiveGrip + 0.003 * speed ** 2) * dt / Math.max(speed, 1);
    const turn = clamp(slip * (1 - Math.exp(-response * dt)), -capacity, capacity);
    s.heading = angle(travel + slip);
    const course = travel + turn;
    v.x = Math.sin(course) * speed * direction + weather.windLateralForce * dt * Math.min(1, speed / 10);
    v.z = Math.cos(course) * speed * direction;
  }

  private resolveWall() {
    const s = this.state;
    const { position, tangent, right, lateralOffset, width } = this.road;
    // Project a rounded rectangle onto the rail normal. The nose and rear
    // quarters reach the wall earlier than the centre in an oblique slide.
    const yaw = angle(s.heading - Math.atan2(tangent.x, tangent.z));
    const { width: body, length } = this.spec.visuals;
    const radius = 0.32;
    const extent = radius + (body/2-radius)*Math.abs(Math.cos(yaw))
      + (length/2-radius)*Math.abs(Math.sin(yaw));
    const limit = (width/2 - extent - 0.08);
    if (Math.abs(lateralOffset) <= limit) return;
    const side = Math.sign(lateralOffset);
    const offset = side * (limit - 0.015);
    s.position.x = position.x + right.x * offset;
    s.position.z = position.z + right.z * offset;
    this.road.lateralOffset = offset;
    this.road.y = position.y + right.y * offset;

    const h = Math.hypot(tangent.x, tangent.z);
    const tx = tangent.x / h, tz = tangent.z / h;
    const nx = -tz * side, nz = tx * side;
    const v = s.velocity;
    const outward = nx * v.x + nz * v.z;
    if (outward <= 0) return;
    const severity = Math.min(1, outward / 19);
    const along = tx * v.x + tz * v.z;
    const mass = this.spec.physics.massKg;
    // Normal impulse plus Coulomb-limited tangential drag. Restitution
    // decreases for hard hits to represent energy absorbed by the barrier.
    const restitution = 0.32 - 0.16 * severity;
    const impulse = mass * (1 + restitution) * outward;
    const tangentLoss = Math.min(Math.abs(along)*0.19, 0.165*impulse/mass);
    const retained = along - Math.sign(along)*tangentLoss;
    const rebound = outward - impulse/mass;
    v.x = tx * retained + nx * rebound;
    v.z = tz * retained + nz * rebound;
    this.scrapeTime = 0.12;
    s.wallHitIntensity = Math.max(s.wallHitIntensity, severity);

    const facing = Math.cos(yaw) >= 0 ? 1 : -1;
    const parallel = Math.atan2(tx*facing,tz*facing);
    const error = angle(s.heading-parallel);
    const inertia = mass*(length*length+body*body)/12;
    // A front contact levers the nose away. Reverse and rear-quarter
    // contacts use the opposite arm. Limit the kick so steering recovers.
    const arm = clamp(-Math.sin(error)*length*1.4,-length*0.38,length*0.38);
    this.impactYawRate = clamp(this.impactYawRate + impulse * arm / inertia, -2.25, 2.25);
    s.heading = angle(parallel + clamp(error*(1-0.46*severity), -0.58, 0.58));
    for (let i=0;i<4;i++) {
      const loaded = (i%2 ? 1 : -1) === side*facing;
      const front = (i<2) === (along*facing >= 0);
      this.springRates[i] += (loaded ? 1 : -1) * (front ? 14 : 7) * severity;
    }
  }

  private verticalMotion(dt: number, enterRamp: boolean) {
    const s = this.state, v = s.velocity, { y, tangent } = this.road;
    const along = tangent.x * v.x + tangent.z * v.z;
    // The jump tag marks the crest. Supply a takeoff impulse there once,
    // then integrate gravity independently of the road until contact.
    if (s.isGrounded && enterRamp && along > 14) {
      s.isGrounded = false;
      v.y = Math.max(0, v.y) + 2.1 + along * 0.052;
    }
    if (!s.isGrounded) {
      s.airTimeSec += dt;
      s.position.y += v.y * dt - 0.5 * G * dt ** 2;
      v.y -= G * dt;
      if (s.position.y > y) return 0;
      s.isGrounded = true;
      s.airTimeSec = 0;
      const impact = Math.max(0, -v.y);
      s.position.y = y;
      v.y = 0;
      return impact;
    }
    v.y = (y - s.position.y) / dt;
    s.position.y = y;
    return 0;
  }

  private suspension(dt: number, sin: number, cos: number, impact: number) {
    const s = this.state, n = this.road.normal;
    const travel = this.spec.physics.suspensionTravel;
    const halfBase = this.spec.visuals.length * 0.3;
    const halfTrack = this.spec.visuals.width * 0.42;
    const springs = s.suspensionCompression;
    // FL, FR, RL, RR. Remove the local ground plane before applying the
    // individual wheel heights, so grade and bank aren't counted twice.
    for (let i = 0; i < 4; i++) {
      const front = i < 2 ? 1 : -1, right = i % 2 ? 1 : -1;
      let target = 0;
      if (s.isGrounded) {
        const dx = sin * front * halfBase - cos * right * halfTrack;
        const dz = cos * front * halfBase + sin * right * halfTrack;
        const height = this.track.project(s.position.x + dx, s.position.z + dz).y;
        const plane = this.road.y - (n.x * dx + n.z * dz) / n.y;
        target = clamp(0.5 + (height - plane) / travel
          - front * s.longitudinalG * 0.105 - right * s.lateralG * 0.09, 0, 1);
      }
      let rate = this.springRates[i] + Math.min(45, impact / travel);
      rate += (625 * (target - springs[i]) - 32 * rate) * dt;
      springs[i] = clamp(springs[i] + rate * dt, 0, 1);
      this.springRates[i] = springs[i] === 0 || springs[i] === 1 ? 0 : rate;
    }
    const [fl, fr, rl, rr] = springs;
    const slope = -Math.atan2(n.x * sin + n.z * cos, n.y);
    const bank = Math.atan2(-n.x * cos + n.z * sin, n.y);
    const pitch = s.isGrounded ? slope + (rl + rr - fl - fr) * travel / (4 * halfBase)
      : Math.atan2(s.velocity.y, Math.max(10, s.speedMs));
    const roll = s.isGrounded ? bank + (fr + rr - fl - rl) * travel / (4 * halfTrack) : 0;
    s.pitch = approach(s.pitch, pitch, 15, dt);
    s.roll = approach(s.roll, roll, 15, dt);
  }

  private scoreDrift(dt: number, forward: number, handbrake: boolean) {
    const s = this.state;
    const slip = Math.abs(s.driftAngleDeg);
    const threshold = handbrake || s.isDrifting ? 6 : 10 * this.weather.gripMultiplier;
    s.isDrifting = s.isGrounded && forward > 7 && slip > threshold && s.wallHitIntensity < 0.15;
    if (s.isDrifting) {
      this.driftGrace = 0.55;
      s.driftCombo = Math.min(5, s.driftCombo + dt * 0.65);
      const points = dt * slip * s.speedMs * s.driftCombo * 0.1;
      s.driftScoreCurrent += points;
      s.driftScoreTotal += points;
      if (!s.isNitroActive) {
        s.nitroAmount = Math.min(100, s.nitroAmount + this.spec.physics.nitroDriftGainPerSec * dt);
      }
    } else {
      this.driftGrace -= dt;
      if (this.driftGrace <= 0 || s.wallHitIntensity >= 0.15) {
        s.driftCombo = 1;
        s.driftScoreCurrent = 0;
      }
    }
  }
}
