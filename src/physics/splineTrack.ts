import type { TrackSamplePoint, TrackSpec, Vec3 } from '../types/game';

export interface TrackProjection extends TrackSamplePoint {
  /** position is the centerline. y includes the cross-slope at the queried XZ. */
  y: number;
  roadWidth: number;
  lateralOffset: number;
}

interface Knot {
  position: Vec3;
  tangent: Vec3;
  distance: number;
  width: number;
  bankingRad: number;
  zone: TrackSamplePoint['zone'];
}

function catmull(a: number, b: number, c: number, d: number, u: number) {
  const v = (c - a) / 2;
  const w = (d - b) / 2;
  return b + u * (v + u * (3 * (c - b) - 2 * v - w + u * (2 * (b - c) + v + w)));
}

function mix(a: number, b: number, u: number) {
  return a + (b - a) * u;
}

function unit(x: number, y: number, z: number): Vec3 {
  const length = Math.hypot(x, y, z);
  if (length < 1e-9) throw new Error('Degenerate track tangent');
  return { x: x / length, y: y / length, z: z / length };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

// Contiguous ranges of chords. Prune whole stretches even when the query
// jumps across the map, without relying on the previous frame's progress.
function bounds(knots: Knot[], start: number, end: number): Bounds {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = start; i <= end; ++i) {
    const { x, z } = knots[i].position;
    minX = Math.min(minX, x);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxZ = Math.max(maxZ, z);
  }
  const mid = (start + end) >> 1;
  const children = end - start > 16 ? [bounds(knots, start, mid), bounds(knots, mid, end)] : null;
  return { minX, minZ, maxX, maxZ, start, end, children };
}

interface Bounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  start: number;
  end: number;
  children: Bounds[] | null;
}

function distanceSq(box: Bounds, x: number, z: number) {
  const dx = Math.max(0, box.minX - x, x - box.maxX);
  const dz = Math.max(0, box.minZ - z, z - box.maxZ);
  return dx * dx + dz * dz;
}

export class SplineTrack {
  readonly lengthMeters: number;
  private readonly knots: Knot[] = [];
  private readonly root: Bounds;

  constructor(spec: TrackSpec) {
    const points = spec.controlPoints;
    const n = points.length;
    if (n < 3) throw new Error('A circuit requires at least three control points');
    let distance = 0;
    for (let i = 0; i < n; i++) {
      const a = points[(i + n - 1) % n], b = points[i];
      const c = points[(i + 1) % n], d = points[(i + 2) % n];
      const steps = Math.max(64, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) * 3));
      for (let j = 0; j < steps; j++) {
        const u = j / steps;
        const position = {
          x: catmull(a.x, b.x, c.x, d.x, u),
          y: catmull(a.y, b.y, c.y, d.y, u),
          z: catmull(a.z, b.z, c.z, d.z, u)
        };
        const prev = this.knots.at(-1)?.position;
        if (prev) distance += Math.hypot(position.x - prev.x, position.y - prev.y, position.z - prev.z);
        this.knots.push({
          position, distance, tangent: { x: 0, y: 0, z: 0 },
          width: mix(b.width, c.width, u), bankingRad: mix(b.bankingRad, c.bankingRad, u), zone: b.zone
        });
      }
    }
    const first = this.knots[0], last = this.knots.at(-1)!;
    const p = first.position, q = last.position;
    this.lengthMeters = distance + Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    const size = this.knots.length;
    for (let i = 0; i < size; i++) {
      const prev = this.knots[(i + size - 1) % size].position;
      const next = this.knots[(i + 1) % size].position;
      this.knots[i].tangent = unit(next.x - prev.x, next.y - prev.y, next.z - prev.z);
    }
    this.knots.push({ ...first, distance: this.lengthMeters });
    this.root = bounds(this.knots, 0, size);
  }

  sampleAt(t: number): TrackSamplePoint {
    const wrapped = t - Math.floor(t);
    const distance = wrapped === 1 ? 0 : wrapped * this.lengthMeters;
    let lo = 0, hi = this.knots.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.knots[mid].distance <= distance) lo = mid;
      else hi = mid;
    }
    const a = this.knots[lo], b = this.knots[hi];
    const u = (distance - a.distance) / (b.distance - a.distance);
    const position = {
      x: mix(a.position.x, b.position.x, u),
      y: mix(a.position.y, b.position.y, u),
      z: mix(a.position.z, b.position.z, u)
    };
    const tangent = unit(mix(a.tangent.x, b.tangent.x, u), mix(a.tangent.y, b.tangent.y, u),
      mix(a.tangent.z, b.tangent.z, u));
    // Right-handed, Y up. Looking down -Z, driver's right is +X.
    const flatRight = unit(-tangent.z, 0, tangent.x);
    const up = cross(flatRight, tangent);
    const bankingRad = mix(a.bankingRad, b.bankingRad, u);
    const cos = Math.cos(bankingRad), sin = Math.sin(bankingRad);
    const right = {
      x: flatRight.x * cos - up.x * sin,
      y: -up.y * sin,
      z: flatRight.z * cos - up.z * sin
    };
    return {
      t: distance / this.lengthMeters, position, tangent, right, normal: cross(right, tangent),
      width: mix(a.width, b.width, u), bankingRad,
      // Distance -> progress -> distance can round just below a control point.
      zone: u > 1 - 1e-9 ? b.zone : a.zone
    };
  }

  getSamples(count = 1024): TrackSamplePoint[] {
    if (!Number.isInteger(count) || count < 1) throw new RangeError('Expected a positive sample count');
    return Array.from({ length: count }, (_, i) => this.sampleAt(i / count));
  }

  project(x: number, z: number): TrackProjection {
    let best = Infinity, distance = 0;
    const visit = (box: Bounds, lowerBound: number) => {
      if (lowerBound >= best) return;
      if (box.children) {
        const [a, b] = box.children;
        const da = distanceSq(a, x, z), db = distanceSq(b, x, z);
        if (da < db) { visit(a, da); visit(b, db); }
        else { visit(b, db); visit(a, da); }
        return;
      }
      for (let i = box.start; i < box.end; i++) {
        const a = this.knots[i], b = this.knots[i + 1];
        const dx = b.position.x - a.position.x, dz = b.position.z - a.position.z;
        const px = x - a.position.x, pz = z - a.position.z;
        const u = Math.min(1, Math.max(0, (px * dx + pz * dz) / (dx * dx + dz * dz)));
        const error = (px - u * dx) ** 2 + (pz - u * dz) ** 2;
        if (error < best) {
          best = error;
          distance = mix(a.distance, b.distance, u);
        }
      }
    };
    visit(this.root, 0);
    // Refine the closest chord to the actual banked cross-section. A bank
    // on a gradient gives the right vector a small longitudinal XZ component.
    let sample = this.sampleAt(distance / this.lengthMeters);
    for (let i = 0; i < 3; i++) {
      const { position: p, tangent: f, right: r } = sample;
      const along = ((x - p.x) * r.z - (z - p.z) * r.x) / (f.x * r.z - f.z * r.x);
      if (Math.abs(along) < 1e-7 || Math.abs(along) > 1) break;
      sample = this.sampleAt(sample.t + along / this.lengthMeters);
    }
    const { position: p, right: r } = sample;
    const lateralOffset = ((x - p.x) * r.x + (z - p.z) * r.z) / (r.x * r.x + r.z * r.z);
    return { ...sample, y: p.y + r.y * lateralOffset, roadWidth: sample.width, lateralOffset };
  }
}
