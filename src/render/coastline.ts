import { dressDistrict, woodland } from './photoDistrict';
import { surface as loadSurface } from './surfaces';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const applyXiamenWoodland = woodland();

function randomSource(seed = 57239) {
  let s = seed;
  return () => (s = Math.imul(48271, s) >>> 0) / 4294967296;
}

/**
 * High-resolution architectural curtain-wall glass texture for Shimao Straits Twin Towers:
 * Crisp silver-blue vertical mullions, horizontal spandrel lines, dark mechanical refuge bands,
 * and subtle realistic evening office lighting clusters (no oversized polka-dot squares).
 */
function createShimaoCurtainWall(random: () => number): THREE.MeshPhysicalMaterial {
  const W = 1024;
  const H = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = W;
  glowCanvas.height = H;
  const glow = glowCanvas.getContext('2d')!;
  glow.fillStyle = '#000000';
  glow.fillRect(0, 0, W, H);

  // Sky-reflective silver-cyan architectural glass base gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, '#6a9ec0');
  baseGrad.addColorStop(0.45, '#5282a4');
  baseGrad.addColorStop(0.85, '#3b6482');
  baseGrad.addColorStop(1, '#2b4a63');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  const floors = 64;
  const cols = 48;
  const floorH = H / floors;
  const colW = W / cols;

  for (let f = 0; f < floors; f++) {
    const y = f * floorH;
    const isRefugeFloor = f === 14 || f === 28 || f === 42 || f === 55;

    if (isRefugeFloor) {
      // Dark recessed mechanical refuge belt (避难层深色腰线)
      ctx.fillStyle = '#1d2f3f';
      ctx.fillRect(0, y, W, floorH * 0.92);
      ctx.fillStyle = '#9cc2dc';
      ctx.fillRect(0, y, W, 2.5);
      continue;
    }

    const floorLitBias = random() < 0.36 ? 0.28 : 0.07;
    for (let c = 0; c < cols; c++) {
      const x = c * colW;
      const tint = (random() - 0.5) * 14;
      ctx.fillStyle = `rgba(${115 + tint}, ${165 + tint}, ${202 + tint}, 0.26)`;
      ctx.fillRect(x + 1.5, y + 2, colW - 3, floorH - 3.5);

      // Night interior light bands (horizontal office strips, natural warm/cool white)
      if (random() < floorLitBias) {
        const warm = random() > 0.28;
        glow.fillStyle = warm ? '#ffe2b0' : '#bce3ff';
        glow.globalAlpha = 0.35 + random() * 0.55;
        glow.fillRect(x + 2, y + 4, colW - 4, floorH - 7);
      }
    }

    // Horizontal aluminum spandrel line
    ctx.fillStyle = 'rgba(30, 52, 72, 0.72)';
    ctx.fillRect(0, y, W, 2.2);
  }

  // Fine vertical silver-grey curtain-wall mullions
  ctx.fillStyle = 'rgba(216, 232, 244, 0.42)';
  for (let c = 0; c <= cols; c++) {
    ctx.fillRect(c * colW - 0.8, 0, 1.6, H);
  }

  // Subtle vertical architectural LED accent ribs along tower spines
  glow.globalAlpha = 0.85;
  glow.fillStyle = '#dff4ff';
  glow.fillRect(4, 0, 6, H);
  glow.fillRect(W * 0.5 - 3, 0, 6, H);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;

  const emissiveMap = new THREE.CanvasTexture(glowCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 16;

  return new THREE.MeshPhysicalMaterial({
    map,
    emissiveMap,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.04,
    metalness: 0.78,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35
  });
}

/**
 * Builds an architecturally accurate Xiamen Shimao Straits Tower ("世茂双子塔 / 双子帆"):
 * - RAZOR-STRAIGHT plumb-vertical structural back spine (zero horizontal banana wobble!)
 * - Sleek airfoil/pointed-lens horizontal cross-section
 * - Smooth wind-sail front curve sweeping cleanly inward to meet the vertical spine at a sharp blade tip + spire
 */
function buildAuthenticShimaoSailTower(
  height: number,
  chordBase: number,
  thicknessBase: number,
  glassMat: THREE.Material,
  frameMat: THREE.Material,
  sailDir: 1 | -1
): THREE.Group {
  const tower = new THREE.Group();
  const rings = 56;
  const segs = 40;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const spineEdge: THREE.Vector3[] = [];
  const sailCurveEdge: THREE.Vector3[] = [];

  // Fixed plumb-vertical spine X coordinate
  const spineX = -sailDir * (chordBase * 0.48);

  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    // True Shimao profile: nearly full width through lower half, then taut convex wind-sail arc tapering to a sharp tip!
    const sailTaper = Math.pow(Math.max(0.035, 1 - 0.965 * Math.pow(t, 2.35)), 0.78);
    const chord = chordBase * sailTaper;
    const thickness = thicknessBase * Math.pow(Math.max(0.08, 1 - 0.9 * Math.pow(t, 2.0)), 0.68);
    const y = 14 + height * t;

    const tipX = spineX + sailDir * chord;
    spineEdge.push(new THREE.Vector3(spineX, y, 0));
    sailCurveEdge.push(new THREE.Vector3(tipX, y, 0));

    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      // u goes 0 at spine (cos = -1) to 1 at leading sail edge (cos = +1)
      const u = 0.5 * (1 + Math.cos(a));
      const x = spineX + sailDir * (u * chord);
      // Pointed airfoil lens cross-section: sin(a) pinched near tips for crisp architectural crease!
      const pinch = 0.72 + 0.28 * Math.sin(u * Math.PI);
      const z = Math.sin(a) * (thickness * 0.5) * pinch;

      positions.push(x, y, z);
      uvs.push(j / segs, t);

      if (i < rings && j < segs) {
        const v = i * (segs + 1) + j;
        const next = v + segs + 1;
        indices.push(v, next, v + 1, v + 1, next, next + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, glassMat);
  mesh.castShadow = true;
  tower.add(mesh);

  // Crisp silver-white architectural structural ribs along both the plumb spine and the sweeping sail edge
  const spineRib = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spineEdge), 40, 0.95, 6),
    frameMat
  );
  const sailRib = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sailCurveEdge), 48, 0.85, 6),
    frameMat
  );
  tower.add(spineRib, sailRib);

  // Iconic vertical pinnacle mast extending cleanly above the pointed vertical spine apex
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.95, 24, 8), frameMat);
  mast.position.set(spineX + sailDir * 1.2, 14 + height + 11, 0);
  tower.add(mast);

  return tower;
}

/**
 * Generates an authentic Xiamen urban apartment / commercial building facade texture
 */
function facade(random: () => number, style = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const lights = document.createElement('canvas');
  lights.width = 512;
  lights.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const glow = lights.getContext('2d')!;

  const bays = style === 1 ? 10 : 7;
  const stride = 512 / bays;
  // Realistic Xiamen coastal residential/office tones (warm ivory granite, modern blue-grey glass, sandy beige)
  ctx.fillStyle = ['#dcd6cd', '#5c748a', '#cfc5b7'][style];
  ctx.fillRect(0, 0, 512, 1024);

  for (let j = 0; j < 32; j++) {
    const y = j * 32;
    for (let i = 0; i < bays; i++) {
      const x = i * stride;
      if (style === 2 && i === 3) continue;
      const gap = style === 1 ? 2 : 5;
      const w = stride - gap * 2;
      const l = 20 + random() * 14 + j * 0.4;
      ctx.fillStyle = `hsl(208 20% ${l}%)`;
      ctx.fillRect(x + gap, y + 3, w, 23);

      if (random() < 0.19) {
        glow.fillStyle = random() > 0.28 ? '#ffe0a8' : '#b8dcff';
        glow.globalAlpha = 0.25 + random() * 0.58;
        glow.fillRect(x + gap + 1, y + 4, w - 2, 18);
      }

      if (style !== 1) {
        // Recessed balcony slab
        ctx.fillStyle = '#ece7df';
        ctx.fillRect(x + gap - 1, y + 23, w + 2, 4);
      }
    }
  }

  const makeTex = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.repeat.set(1, 0.5);
    t.anisotropy = 8;
    return t;
  };

  return new THREE.MeshStandardMaterial({
    map: makeTex(canvas),
    metalness: style === 1 ? 0.52 : 0.12,
    roughness: style === 1 ? 0.24 : 0.65,
    emissiveMap: makeTex(lights),
    emissive: 0xffffff,
    emissiveIntensity: 0.02
  });
}

/**
 * Authentic Xiamen University Tan Kah Kee ("嘉庚建筑 — 建南楼群") elevation texture + curved Chinese double-eave roof!
 */
function createTanKahKeeFacadeTexture(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const glow = document.createElement('canvas');
  glow.width = W;
  glow.height = H;
  const gCtx = glow.getContext('2d')!;
  gCtx.fillStyle = '#000';
  gCtx.fillRect(0, 0, W, H);

  // Upper 68%: Warm Minnan terracotta red-brick masonry (嘉庚红砖墙)
  ctx.fillStyle = '#9b3d2e';
  ctx.fillRect(0, 0, W, H * 0.68);

  // Lower 32%: White Minnan granite stone arcade base (花岗岩白石基座拱廊)
  ctx.fillStyle = '#e8e2d7';
  ctx.fillRect(0, H * 0.68, W, H * 0.32);

  // Horizontal white granite cornice belts
  ctx.fillStyle = '#efeae0';
  ctx.fillRect(0, 0, W, 18);
  ctx.fillRect(0, H * 0.34, W, 10);
  ctx.fillRect(0, H * 0.66, W, 14);

  const bays = 13;
  const bayW = W / bays;
  for (let b = 0; b < bays; b++) {
    const cx = (b + 0.5) * bayW;
    // White stone pilaster between bays (subtle, refined!)
    ctx.fillStyle = '#e5dfd3';
    ctx.fillRect(b * bayW - 3, 18, 6, H * 0.65);

    // 2nd & 3rd story white-framed casement windows
    for (const wy of [H * 0.10, H * 0.41]) {
      ctx.fillStyle = '#f2ede4';
      ctx.fillRect(cx - 18, wy, 36, 86);
      ctx.fillStyle = '#1e2c36';
      ctx.fillRect(cx - 14, wy + 5, 28, 76);
      // Warm evening classroom/library glow
      if ((b + Math.round(wy)) % 3 !== 0) {
        gCtx.fillStyle = '#ffd996';
        gCtx.globalAlpha = 0.55;
        gCtx.fillRect(cx - 13, wy + 7, 26, 72);
      }
    }

    // Ground floor granite arch opening
    ctx.fillStyle = '#26292e';
    ctx.beginPath();
    ctx.arc(cx, H * 0.80, 20, Math.PI, 0);
    ctx.lineTo(cx + 20, H);
    ctx.lineTo(cx - 20, H);
    ctx.closePath();
    ctx.fill();
  }

  // Central Western classical white granite portico entrance (中西合璧山花门廊)
  ctx.fillStyle = '#efeae0';
  ctx.fillRect(W * 0.41, 14, W * 0.18, H * 0.98);
  for (let p = 0; p < 4; p++) {
    const px = W * 0.43 + p * (W * 0.046);
    ctx.fillStyle = '#23313d';
    ctx.fillRect(px - 7, H * 0.16, 14, H * 0.72);
    gCtx.fillStyle = '#ffe3aa';
    gCtx.globalAlpha = 0.75;
    gCtx.fillRect(px - 6, H * 0.18, 12, H * 0.64);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(glow);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

/**
 * Builds a true curved Southern-Fujian Chinese Hip-and-Gable Glazed Roof ("重檐歇山飞檐翘角绿琉璃屋顶")
 * with concave roof slope and upturned corner eaves (NOT a flat pyramid!).
 */
function buildChineseCurvedHipRoof(
  width: number,
  depth: number,
  roofHeight: number,
  roofMat: THREE.Material,
  ridgeMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const segX = 20;
  const segZ = 12;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const hw = width * 0.5;
  const hd = depth * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = Math.abs(x) / hw; // 0 at center .. 1 at gable ends
    const nz = Math.abs(z) / hd; // 0 at ridge .. 1 at front/back eaves

    // Hip-and-gable profile: main central ridge extends across inner 56% of width, then hips down toward ends
    const hipDist = Math.max(nz, Math.max(0, (nx - 0.56) / 0.44));
    // Concave traditional Chinese roof curve + upturned flying corner eaves (飞檐翘角)!
    const concaveSlope = Math.pow(1 - Math.min(1, hipDist), 1.48);
    const cornerUpturn = Math.pow(nx * nz, 3.0) * (roofHeight * 0.34);
    const y = concaveSlope * roofHeight + cornerUpturn;

    pos.setY(i, y);
  }
  geo.computeVertexNormals();

  const mainRoof = new THREE.Mesh(geo, roofMat);
  mainRoof.castShadow = true;
  group.add(mainRoof);

  // White Minnan swallowtail main ridge beam (燕尾正脊)
  const ridgeLen = width * 0.6;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(ridgeLen, 0.65, 0.55), ridgeMat);
  ridge.position.y = roofHeight + 0.25;
  group.add(ridge);

  // Upturned swallowtail ridge tips (燕尾脊角)
  for (const side of [-1, 1]) {
    consthorn: {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.2, 4), ridgeMat);
      tip.position.set(side * (ridgeLen * 0.5 + 0.4), roofHeight + 0.95, 0);
      tip.rotation.z = -side * 0.48;
      group.add(tip);
    }
  }

  return group;
}

export function buildXMUJiannanCampus(emissives: THREE.MeshStandardMaterial[]): THREE.Group {
  const campus = new THREE.Group();
  const { map, emissiveMap } = createTanKahKeeFacadeTexture();

  const wallMat = new THREE.MeshStandardMaterial({
    map,
    emissiveMap,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.04,
    roughness: 0.68
  });
  emissives.push(wallMat);

  const whiteGraniteMat = new THREE.MeshStandardMaterial({ color: '#ece6dc', roughness: 0.6 });
  const greenGlazeRoofMat = new THREE.MeshStandardMaterial({
    color: '#195e49',
    roughness: 0.28,
    metalness: 0.22
  });

  const buildHall = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rotY: number,
    doubleEave = false
  ) => {
    const hall = new THREE.Group();
    hall.position.set(x, y, z);
    hall.rotation.y = rotY;

    // Stepped granite podium terrace
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(w + 5, y + 3.2, d + 5), whiteGraniteMat);
    terrace.position.y = 1.6 - y * 0.5;
    hall.add(terrace);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = 3.2 + h * 0.5;
    body.castShadow = true;
    hall.add(body);

    if (doubleEave) {
      // Lower skirt eave + raised central clerestory + grand upper curved hip roof (建南大会堂重檐歇山顶)
      const lowerRoof = buildChineseCurvedHipRoof(w + 6.5, d + 6.5, h * 0.22, greenGlazeRoofMat, whiteGraniteMat);
      lowerRoof.position.y = 3.2 + h * 0.78;
      hall.add(lowerRoof);

      const upperTier = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, h * 0.34, d * 0.76), wallMat);
      upperTier.position.y = 3.2 + h * 1.02;
      hall.add(upperTier);

      const topRoof = buildChineseCurvedHipRoof(
        w * 0.76 + 5.8,
        d * 0.76 + 5.8,
        h * 0.38,
        greenGlazeRoofMat,
        whiteGraniteMat
      );
      topRoof.position.y = 3.2 + h * 1.18;
      hall.add(topRoof);
    } else {
      const roof = buildChineseCurvedHipRoof(w + 5.2, d + 5.2, h * 0.36, greenGlazeRoofMat, whiteGraniteMat);
      roof.position.y = 3.2 + h;
      hall.add(roof);
    }

    return hall;
  };

  // Symmetrical 5-hall XMU Jiannan crescent overlooking Baicheng Beach & Yanwu Bridge!
  campus.add(buildHall(-45, 11, -838, 62, 20, 22, 0.06, true));  // Central Jiannan Grand Auditorium
  campus.add(buildHall(-114, 9, -826, 42, 15, 18, 0.20, false)); // West Wing Hall 1
  campus.add(buildHall(24, 9, -842, 42, 15, 18, -0.08, false));  // East Wing Hall 1
  campus.add(buildHall(-168, 7, -806, 36, 13, 16, 0.32, false)); // Far West Wing
  campus.add(buildHall(78, 7, -848, 36, 13, 16, -0.16, false));  // Far East Wing

  return campus;
}

function createCoastalFoliageTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = randomSource(9913);

  // Soft airy subtropical banyan/casuarina leaf clusters (not solid circles!)
  for (let i = 0; i < 360; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.pow(rand(), 0.62) * 102;
    const x = 128 + Math.cos(a) * r;
    const y = 136 + Math.sin(a) * r * 0.78;
    const hue = 104 + rand() * 34;
    const light = 18 + (1 - y / 256) * 20 + rand() * 10;
    ctx.fillStyle = `hsla(${hue}, 34%, ${light}%, 0.88)`;
    ctx.beginPath();
    ctx.ellipse(x, y, 5 + rand() * 7, 3.5 + rand() * 5, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function island(x: number, z: number, width: number, depth: number, height: number, random: () => number) {
  const geo = new THREE.PlaneGeometry(2, 2, 78, 36);
  geo.rotateX(-Math.PI / 2);
  const vertices = geo.attributes.position;
  const colors: number[] = [];
  for (let i = 0; i < vertices.count; i++) {
    const u = vertices.getX(i),
      v = vertices.getZ(i);
    const ridge =
      0.78 +
      0.13 * Math.cos(11 * u + 3 * v) +
      0.055 * Math.sin(24 * u - 7 * v) +
      0.048 * Math.sin(40 * u + 21 * v) +
      0.025 * random();
    const h = height * Math.max(0, 1 - u * u - v * v) * ridge - 4;
    vertices.setXYZ(i, u * width, h, v * depth);
    const shade = 0.72 + 0.28 * random();
    const c = new THREE.Color(h < 1.5 ? '#c2ad88' : h < 16 ? '#2d4c32' : '#2a4a3f');
    colors.push(c.r * shade, c.g * shade, c.b * shade);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const hillMat = new THREE.MeshStandardMaterial({
    map: loadSurface('hill', 14, 9),
    color: new THREE.Color(2.25, 2.25, 2.25),
    vertexColors: true,
    roughness: 0.93
  });
  applyXiamenWoodland(hillMat);
  const mesh = new THREE.Mesh(geo, hillMat);
  mesh.position.set(x, 0, z);
  return mesh;
}

export function addCoastline(root: THREE.Group, emissives: THREE.MeshStandardMaterial[]) {
  const rand = randomSource();
  const shimaoGlass = createShimaoCurtainWall(rand);
  const bays = [facade(rand, 0), facade(rand, 1), facade(rand, 2)];
  const trim = new THREE.MeshStandardMaterial({
    color: '#e8eff5',
    emissive: '#93d5ff',
    emissiveIntensity: 0.08,
    metalness: 0.72,
    roughness: 0.22
  });
  emissives.push(shimaoGlass, bays[0], bays[1], bays[2], trim);

  // 1. Authentic Shimao Straits Twin Towers ("世茂海峡大厦双子塔" — Razor-straight vertical spines + sweeping wind-sails!)
  const towerA = buildAuthenticShimaoSailTower(246, 54, 29, shimaoGlass, trim, 1);
  towerA.position.set(174, 0, -912);
  towerA.rotation.y = 0.16;

  const towerB = buildAuthenticShimaoSailTower(236, 52, 28, shimaoGlass, trim, 1);
  towerB.position.set(258, 0, -895);
  towerB.rotation.y = -0.12;

  root.add(towerA, towerB);

  // Sleek Shimao Emall coastal podium connecting the Twin Towers
  const podium = new THREE.Mesh(new THREE.BoxGeometry(165, 18, 62), shimaoGlass);
  podium.position.set(216, 9, -903);
  root.add(podium);

  // 2. Lush Xiamen Island Wulaofeng Hills & Distant Gulangyu / Haicang Mountain Ranges
  const ranges = [
    [-90, -1120, 620, 290, 128], // Wulaofeng lush backdrop directly behind XMU Jiannan Hall!
    [472, -1420, 760, 340, 98],
    [-730, -390, 330, 520, 82],  // Gulangyu Island across the southwest strait
    [1030, 215, 350, 616, 124],
    [-360, 1040, 885, 352, 146],
    [650, 1350, 800, 490, 142]
  ];
  for (const [x, z, w, d, h] of ranges) {
    const land=island(x,z,w,d,h,rand);
    root.add(land);
  }

  // Gulangyu Sunlight Rock (鼓浪屿日光岩顶峰地标)
  const sunlightRock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(22, 1),
    new THREE.MeshStandardMaterial({ color: '#8c7f70', roughness: 0.88 })
  );
  sunlightRock.position.set(-680, 63, -385);
  root.add(sunlightRock);

  // 3. Continuous Golden Baicheng Sandy Shoreline & Granite Seawall along Xiamen Island
  const seawallMat = new THREE.MeshStandardMaterial({ color: '#cfc8be', roughness: 0.78 });
  const quay = new THREE.Mesh(new THREE.BoxGeometry(1380, 7, 320), seawallMat);
  quay.position.set(20, 0.2, -985);
  root.add(quay);

  const baichengBeach = new THREE.Mesh(
    new THREE.BoxGeometry(560, 2.4, 72),
    new THREE.MeshStandardMaterial({ map: loadSurface('sand', 10, 2), roughness: 0.92 })
  );
  baichengBeach.position.set(-40, 0.35, -812);
  baichengBeach.rotation.x = 0.032;
  root.add(baichengBeach);

  // 4. Authentic Xiamen University Tan Kah Kee Campus Ensemble nestled on the hillside behind Baicheng Beach
  root.add(buildXMUJiannanCampus(emissives));

  // 5. Realistic Xiamen Siming Coastal Skyline Blocks (kept clear of XMU & Twin Towers foreground)
  const blocks = bays.map(mat => new THREE.InstancedMesh(new THREE.BoxGeometry(), mat, 360));
  const matrix = new THREE.Object3D();
  for (const group of blocks) group.count = 0;

  function block(x: number, z: number, w: number, h: number, d: number, y = 3) {
    const style = h < 12 ? 0 : Math.floor(rand() * 3);
    const batch = blocks[style];
    if (batch.count >= 358) return;
    matrix.position.set(x, h / 2 + y, z);
    matrix.rotation.y = 0.1 * Math.sin(x / 110);
    matrix.scale.set(w, h, d);
    matrix.updateMatrix();
    batch.setMatrixAt(batch.count, matrix.matrix);
    batch.setColorAt(batch.count++, new THREE.Color().setHSL(0.08 + rand() * 0.06, 0.08, 0.66 + rand() * 0.3));
  }

  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 42; i++) {
      const x = -620 + i * 31 + rand() * 7;
      // Leave XMU heritage zone (-210..115) & Shimao foreground open in front rows!
      if (x > -215 && x < 330 && row < 2) continue;
      // Keep the skyline off the steep shoulder behind the campus.
      if (row >= 2 && x > -400 && x < 105) continue;
      const z = -885 - row * 46 - rand() * 9;
      const h = 14 + Math.pow(rand(), 1.55) * (26 + row * 28) * (0.82 + 0.32 * Math.cos(x / 85));
      block(x, z, 20 + rand() * 11, h, 20 + rand() * 12);
    }
  }
  const southQuay = new THREE.Mesh(new THREE.BoxGeometry(982, 5, 112), seawallMat);
  southQuay.position.set(24, -0.8, 811);
  root.add(southQuay);
  for (let i = 0; i < 48; i++) {
    const a = i * 2.39996;
    block(-420 + i * 19, 790 + 15 * Math.cos(a), 17 + rand() * 9, 10 + Math.pow(rand(), 2) * 28, 20, 1.6);
  }
  dressDistrict(blocks,root);
  root.add(...blocks);
  matrix.rotation.y = 0;

  addHarbour(root);

  // 6. Airy Crossed Alpha-Cutout Subtropical Shoreline Tree Line (REPLACES ugly solid Icosahedron green balls!)
  const foliageTex = createCoastalFoliageTexture();
  const crossedPlanes = mergeGeometries(
    [0, 1, 2].map(k => new THREE.PlaneGeometry(2.2, 1.9).rotateY((k * Math.PI) / 3))
  )!;
  const shorelineTrees = new THREE.InstancedMesh(
    crossedPlanes,
    new THREE.MeshStandardMaterial({
      map: foliageTex,
      alphaTest: 0.35,
      roughness: 0.9,
      side: THREE.DoubleSide
    }),
    630
  );

  for (let i = 0; i < shorelineTrees.count; i++) {
    const foreground = i >= 360;
    const s = 4.5 + rand() * (foreground ? 8.8 : 13);
    const x = foreground ? -295 + rand() * 450 : -620 + rand() * 1240;
    const z = foreground ? -798 - rand() * 24 : -835 - rand() * 45;
    matrix.position.set(x, (foreground ? 1.35 : 3.6) + s * 0.54, z);
    matrix.scale.set(s * 1.25, s, s * 1.25);
    matrix.rotation.set(0, rand() * Math.PI, 0);
    matrix.updateMatrix();
    shorelineTrees.setMatrixAt(i, matrix.matrix);
    shorelineTrees.setColorAt(i, new THREE.Color().setHSL(0.31 + rand() * 0.05, 0.25, 0.42 + rand() * 0.2));
  }
  root.add(shorelineTrees);
}

function addHarbour(root: THREE.Group) {
  const canvas = new THREE.MeshStandardMaterial({ color: 0xfff7dc, side: THREE.DoubleSide, roughness: 0.82 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x295878, side: THREE.DoubleSide });
  const hull = new THREE.MeshStandardMaterial({ color: 0xf0f1ef, roughness: 0.46 });
  for (const [x, z, yaw, s] of [
    [-132, -535, 0.4, 1.15],
    [65, -704, 0.8, 1],
    [365, -712, -0.6, 1.35],
    [565, -352, 0.94, 1.2],
    [637, -198, 1.2, 0.8],
    [-255, 11, 1.15, 1.25]
  ]) {
    const boat = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), hull);
    body.scale.set(1.75, 1.45, 6.8);
    body.position.y = 0.15;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.1, 16, 5), hull);
    mast.position.y = 8;
    boat.add(mast, body);
    for (const side of [-1, 1]) {
      const cloth = new THREE.PlaneGeometry(1, 1, 5, 8);
      const p = cloth.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + 0.5,
          v = p.getY(i) + 0.5;
        p.setXYZ(
          i,
          Math.sin(u * 3.14) * (1 - v) * 0.96,
          1.55 + v * (side > 0 ? 12 : 14),
          side * (0.14 + u * (1 - v) * (side > 0 ? 5.9 : 4.6))
        );
      }
      cloth.computeVertexNormals();
      boat.add(new THREE.Mesh(cloth, side < 0 && s > 1.1 ? blue : canvas));
    }
    boat.position.set(x, 0, z);
    boat.rotation.y = yaw;
    boat.scale.setScalar(s);
    root.add(boat);
  }
}
