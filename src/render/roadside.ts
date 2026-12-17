import { woodland } from './photoDistrict';
import { surface } from './surfaces';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TrackSamplePoint } from '../types/game';

export function batchScenery(root: THREE.Group, cellSize: number) {
  root.updateMatrixWorld(true);
  const buckets = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]>();
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || Array.isArray(o.material)) return;
    const e = o.matrixWorld.elements;
    const key = [
      o.material.id,
      o.castShadow,
      o.receiveShadow,
      !!o.geometry.index,
      Math.floor(e[12] / cellSize),
      Math.floor(e[14] / cellSize)
    ].join('/');
    const list = buckets.get(key) ?? [];
    list.push(o);
    buckets.set(key, list);
  });
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map(o => o.geometry.clone().applyMatrix4(o.matrixWorld));
    const merged = mergeGeometries(parts);
    if (!merged) continue;
    const batch = new THREE.Mesh(merged, meshes[0].material);
    batch.castShadow = meshes[0].castShadow;
    batch.receiveShadow = meshes[0].receiveShadow;
    for (const o of meshes) o.removeFromParent();
    root.add(batch);
  }
}

/**
 * Builds natural granite & subtropical hillside terrain under Gulang Mountain Hairpins
 * with airy, fine-leaved coastal shrubs set well back from the roadway (no blocky green blobs!).
 */
export function buildHeadland(samples: TrackSamplePoint[]) {
  const geo = new THREE.PlaneGeometry(670, 770, 168, 192);
  geo.rotateX(-Math.PI / 2);
  geo.translate(140, 0, 0);
  const vertices = geo.attributes.position;
  const colors: number[] = [];
  const canopy: THREE.Vector3[] = [];

  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      z = vertices.getZ(i);
    let best = Infinity,
      nearest = samples[0];
    for (let j = 0; j < samples.length; j += 3) {
      const s = samples[j];
      const d = (s.position.x - x) ** 2 + (s.position.z - z) ** 2;
      if (d < best) {
        best = d;
        nearest = s;
      }
    }
    const r = nearest.right;
    const lateral = (x - nearest.position.x) * r.x + (z - nearest.position.z) * r.z;
    const margin = Math.sqrt(best) - nearest.width / 2;
    const ripple = Math.sin(x * 0.08 + z * 0.13) * 0.22 + Math.sin(x * 0.25 - z * 0.14) * 0.11;
    const base = nearest.position.y - 2.05 + r.y * THREE.MathUtils.clamp(lateral, -10, 10);
    const rise = Math.max(0, margin - 7.5);
    const ridge = 0.85 + 0.24 * Math.sin(x * 0.033) + 0.28 * Math.cos(z * 0.028);
    const hill = lateral > 0 ? Math.min(rise * 0.62, 26) * ridge : -rise * 0.85;
    const coastal = THREE.MathUtils.smoothstep(Math.max(x * 0.8 - 50, -z - 28), 0, 98);
    const h = THREE.MathUtils.lerp(-5, base + hill + Math.min(11, rise) * ripple, coastal);
    const land = coastal > 0.18;
    vertices.setY(i, h);

    const color = new THREE.Color(h < 1.8 ? '#9e896c' : margin < 14 ? '#6e665c' : '#355238');
    color.multiplyScalar(0.8 + 0.2 * Math.sin(i * 127.25) + ripple * 0.26);
    colors.push(color.r, color.g, color.b);

    // Keep trees set back naturally on the hillside (margin > 18m, sparser distribution!)
    if (land && h > 3.2 && margin > 18 && i % 5 === 1) {
      canopy.push(new THREE.Vector3(x, h, z));
    }
  }

  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: surface('hill', 14, 16),
      color: new THREE.Color(2.7, 2.7, 2.7),
      vertexColors: true,
      roughness: 0.94
    })
  );
  woodland()(land.material);
  land.receiveShadow = true;

  // Fine airy botanical leaf spray texture (no giant dark green circles!)
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  let seed = 4733;
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  for (let i = 0; i < 420; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.65) * 98;
    const x = 128 + Math.cos(a) * rad;
    const y = 134 + Math.sin(a) * rad * 0.82;
    const hue = 96 + rand() * 38;
    const shade = 20 + rand() * 16 + 15 * (1 - y / 256);
    ctx.fillStyle = `hsla(${hue}, 30%, ${shade}%, 0.86)`;
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + rand() * 6, 3 + rand() * 4.5, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const leaves = new THREE.CanvasTexture(canvas);
  leaves.colorSpace = THREE.SRGBColorSpace;

  const foliage = mergeGeometries(
    [0, 1, 2].map(i => new THREE.PlaneGeometry(2, 1.8).rotateX(0.12).rotateY((i * Math.PI) / 3))
  )!;
  const shrubs = new THREE.InstancedMesh(
    foliage,
    new THREE.MeshStandardMaterial({
      map: leaves,
      roughness: 0.92,
      alphaTest: 0.42,
      side: THREE.DoubleSide
    }),
    canopy.length
  );
  const dummy = new THREE.Object3D();
  canopy.forEach((p, i) => {
    dummy.position.copy(p);
    dummy.position.y += 0.95;
    const size = 2.1 + 0.85 * Math.sin(i * 276.2);
    dummy.scale.set(size * 1.15, size * 0.88, size * 1.15);
    dummy.rotation.y = i * 0.47;
    dummy.updateMatrix();
    shrubs.setMatrixAt(i, dummy.matrix);
    shrubs.setColorAt(i, new THREE.Color('#d9ead6').multiplyScalar(0.82 + 0.24 * Math.sin(i * 17)));
  });

  const group = new THREE.Group();
  group.add(land, shrubs);
  return group;
}

/**
 * High-resolution feather-leaflet Xiamen Royal Palm / Coconut frond alpha texture (256×1024)
 */
export function frondTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Central golden-olive rachis stem tapering toward tip
  const stemGrad = ctx.createLinearGradient(0, 1024, 0, 0);
  stemGrad.addColorStop(0, '#5f7a34');
  stemGrad.addColorStop(1, '#84a348');
  ctx.fillStyle = stemGrad;
  ctx.beginPath();
  ctx.moveTo(123, 1024);
  ctx.lineTo(133, 1024);
  ctx.lineTo(129, 14);
  ctx.lineTo(127, 14);
  ctx.closePath();
  ctx.fill();

  // Crisp individual tapered pinnate leaflets
  const pairs = 86;
  for (let k = 2; k < pairs; k++) {
    const t = k / pairs; // 0 near tip .. 1 near base
    const y = t * 990 + 18;
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const leafSpan = 18 + env * 98;

    for (const side of [-1, 1]) {
      const tipX = 128 + side * leafSpan;
      const tipY = y - 34 - env * 36;
      const hue = 96 + (k % 5) * 3;
      const light = 27 + (1 - t) * 11 + (side > 0 ? 3 : 0);
      ctx.fillStyle = `hsl(${hue}, 42%, ${light}%)`;
      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(128 + side * leafSpan * 0.58, y - 16, tipX, tipY);
      ctx.quadraticCurveTo(128 + side * leafSpan * 0.52, y - 7, 128, y + 6.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/**
 * High-resolution alpha-cutout Xiamen Bougainvillea ("厦门市花三角梅") floral spray texture
 */
export function bougainvilleaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  let seed = 8191;
  const rand = () => (seed = Math.imul(seed, 48271) >>> 0) / 4294967296;

  // Deep subtropical green leaves base
  for (let i = 0; i < 180; i++) {
    const x = 26 + rand() * 204;
    const y = 52 + rand() * 184;
    ctx.fillStyle = `hsl(${118 + rand() * 22}, 38%, ${18 + rand() * 14}%)`;
    ctx.beginPath();
    ctx.ellipse(x, y, 7 + rand() * 7, 4 + rand() * 5, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vibrant magenta-crimson 3-bract papery Bougainvillea flower clusters!
  for (let i = 0; i < 210; i++) {
    const x = 28 + rand() * 200;
    const y = 28 + rand() * 176;
    const hue = 326 + rand() * 20;
    const light = 46 + rand() * 18;
    ctx.fillStyle = `hsl(${hue}, 82%, ${light}%)`;
    for (let p = 0; p < 3; p++) {
      const ang = (p * Math.PI * 2) / 3 + rand() * 0.5;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(ang) * 3.5, y + Math.sin(ang) * 3.5, 4.8, 3.2, ang, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Adds sleek Yanwu Bridge brushed-aluminum top rail + vertical stanchions + warm amber reflectors
 * over the sculpted white concrete parapet wall.
 */
export function addSafetyRails(root: THREE.Group, samples: TrackSamplePoint[], neon: boolean) {
  const metalRailMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.68,
    roughness: 0.26
  });
  const markers = new THREE.MeshStandardMaterial({
    color: '#fde68a',
    emissive: neon ? '#38bdf8' : '#f59e0b',
    emissiveIntensity: 1.85
  });

  for (const side of [-1, 1]) {
    const topPoints: THREE.Vector3[] = [];
    samples.forEach((s, i) => {
      const normal = new THREE.Vector3().copy(s.normal);
      const edge = new THREE.Vector3()
        .copy(s.position)
        .addScaledVector(new THREE.Vector3().copy(s.right), (side * s.width) / 2);
      const top = edge.clone().addScaledVector(normal, 0.86);
      topPoints.push(top);

      if (i % 3 !== 0) return;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.11), metalRailMat);
      post.position.copy(edge).addScaledVector(normal, 0.64);
      root.add(post);

      if (i % 9 === 0) {
        const marker = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.065, 0.22), markers);
        marker.position.copy(edge).addScaledVector(normal, 0.46);
        marker.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
        root.add(marker);
      }
    });

    const rail = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(topPoints, true),
      topPoints.length,
      0.055,
      6,
      true
    );
    const midRail = rail.clone().translate(0, -0.23, 0);
    root.add(new THREE.Mesh(rail, metalRailMat), new THREE.Mesh(midRail, metalRailMat));
  }
}
