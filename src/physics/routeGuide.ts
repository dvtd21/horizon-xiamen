import type { LapProgress, TrackSamplePoint, VehicleState } from '../types/game';

const wrap = (v: number, n: number) => (v % n + n) % n;
const cornerG = 13.2;
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

export interface Guidance {
  index: number;
  gate: number;
  gateMeters: number;
  wrongWay: boolean;
  turn: number;
  meters: number;
  speedKmh: number;
  brakeIn: number;
  grip: number;
}

// Shared by the HUD and road markings. Samples are evenly spaced by arc length.
export class RouteGuide {
  readonly stride: number;
  readonly curvature: number[];
  readonly offset: number[];
  readonly recommended: number[];
  readonly bounds: { x: number; z: number; span: number };

  constructor(readonly samples: TrackSamplePoint[], readonly length: number) {
    this.stride = length / samples.length;
    const xs = samples.map(s => s.position.x), zs = samples.map(s => s.position.z);
    const left = Math.min(...xs), top = Math.min(...zs);
    const width = Math.max(...xs) - left, depth = Math.max(...zs) - top;
    this.bounds = { x: left + width/2, z: top + depth/2, span: Math.max(width,depth) };
    const radius = Math.max(1, Math.round(18 / this.stride));
    // Positive curvature means right, even when a heading wraps at +/- pi.
    this.curvature = samples.map((_,i) => {
      const a = this.at(i-radius).tangent, b = this.at(i+radius).tangent;
      return Math.atan2(a.x*b.z-a.z*b.x,a.x*b.x+a.z*b.z) / (2*radius*this.stride);
    });
    this.recommended = this.curvature.map(k => Math.sqrt(cornerG/Math.max(0.001,Math.abs(k))));
    this.offset = samples.map((s,i) => {
      const k = this.curvature[i];
      const entry = this.curvature[wrap(i+radius*3,samples.length)];
      const exit = this.curvature[wrap(i-radius*3,samples.length)];
      return (s.width/2-2.5)*clamp((k-0.42*(entry+exit))*48,-0.65,0.65);
    });
  }

  at(i: number) { return this.samples[wrap(Math.round(i),this.samples.length)]; }

  read(s: VehicleState, lap: LapProgress): Guidance {
    const n = this.samples.length;
    const index = wrap(Math.round(s.trackProgress*n),n);
    const tangent = this.samples[index].tangent;
    const along = tangent.x*s.velocity.x + tangent.z*s.velocity.z;
    const wrongWay = along < -1.5 && along < -0.38*s.speedMs;
    const gate = (lap.nextCheckpointIndex+1)/lap.checkpointCount;
    const grip = clamp(s.effectiveGrip,0.42,1.22);
    let start = -1, peak = 0, brakeIn = Infinity;
    const horizon = Math.min(575,this.length * 0.4);
    for (let step=0;step*this.stride<horizon;step+=2) {
      const i = (index+step)%n;
      const m = step*this.stride;
      const k = this.curvature[i];
      // Allow time for the player to react before a grip-limited braking zone.
      const slow = this.recommended[i]**2 * grip;
      if (s.speedMs**2 > slow) {
        brakeIn = Math.min(brakeIn,m-(s.speedMs**2-slow)/(2*26*grip)-s.speedMs*0.38);
      }
      if (start < 0 && Math.abs(k)>0.0034) {
        // Ignore the last few metres of the previous corner on exit.
        const future = this.curvature[(i+Math.round(20/this.stride))%n];
        if (k*future>0 && Math.abs(future)>0.0025) start=m;
      }
      if (start >= 0 && m-start<94 && peak*k>=0 && Math.abs(k)>Math.abs(peak)) peak=k;
    }
    return {
      index,gate,gateMeters: lap.isFinished ? 0 : wrap(gate-s.trackProgress,1)*this.length,
      wrongWay, turn:peak, meters:Math.max(0,start),
      speedKmh: peak ? Math.round(Math.sqrt(cornerG*grip/Math.abs(peak))*0.72)*5 : 0,
      brakeIn,grip
    };
  }
}
