import { surface } from './surfaces';
import {
  addSafetyRails,
  batchScenery,
  bougainvilleaTexture,
  buildHeadland,
  frondTexture
} from './roadside';
import { addCoastline } from './coastline';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TrackId, TrackSamplePoint } from '../types/game';

/**
 * Generates an authentic 4-lane Chinese municipal coastal highway asphalt texture (1024×2048):
 * - Realistic concrete drainage gutters & raised curb shoulders
 * - Crisp warm-yellow solid outer road lines + double-yellow central median divider
 * - Weathered white dashed lane dividers (2+2 lanes, true Yanwu Bridge & Huandao Road scale!)
 * - Subtle tire rubber racing grooves & bridge expansion joint seams
 */
function createAsphaltTextures(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const W = 1024;
  const H = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Rich charcoal municipal asphalt base
  ctx.fillStyle = '#22262e';
  ctx.fillRect(0, 0, W, H);

  // Fine mineral aggregate speckle
  const img = ctx.getImageData(0, 0, W, H);
  const data = img.data;
  let seed = 1337;
  for (let i = 0; i < data.length; i += 4) {
    seed = Math.imul(seed, 1664525) + 1013904223;
    const grain = (((seed >>> 16) & 0xff) / 255 - 0.5) * 24;
    data[i] = Math.min(255, Math.max(0, data[i] + grain));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + grain));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + grain));
  }
  ctx.putImageData(img, 0, 0);

  // Concrete side drainage gutter strips along curbs
  ctx.fillStyle = '#474e59';
  ctx.fillRect(0, 0, 30, H);
  ctx.fillRect(W - 30, 0, 30, H);

  // Subtle darker tire-rubber tracks across the 4 lanes
  for (const laneCenter of [165, 390, 634, 859]) {
    const g = ctx.createLinearGradient(laneCenter - 72, 0, laneCenter + 72, 0);
    g.addColorStop(0, 'rgba(10,12,16,0)');
    g.addColorStop(0.28, 'rgba(10,12,16,0.26)');
    g.addColorStop(0.5, 'rgba(10,12,16,0.08)');
    g.addColorStop(0.72, 'rgba(10,12,16,0.26)');
    g.addColorStop(1, 'rgba(10,12,16,0)');
    ctx.fillStyle = g;
    ctx.fillRect(laneCenter - 72, 0, 144, H);
  }

  // Subtle bridge/highway transverse expansion joint seam
  ctx.fillStyle = 'rgba(12, 14, 18, 0.55)';
  ctx.fillRect(30, 1020, W - 60, 5);

  // Solid white outer emergency shoulder edge lines
  ctx.fillStyle = 'rgba(238, 242, 248, 0.88)';
  ctx.fillRect(42, 0, 9, H);
  ctx.fillRect(W - 51, 0, 9, H);

  // Authentic Chinese municipal double-amber center divider lines (双黄中心线)
  ctx.fillStyle = 'rgba(234, 179, 8, 0.9)';
  ctx.fillRect(W * 0.5 - 11, 0, 7, H);
  ctx.fillRect(W * 0.5 + 4, 0, 7, H);

  // Crisp white dashed lane dividers for left & right carriageways
  ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
  for (let y = 40; y < H; y += 256) {
    ctx.fillRect(274, y, 8, 124);
    ctx.fillRect(W - 282, y, 8, 124);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 16;
  map.colorSpace = THREE.SRGBColorSpace;

  // Wetness puddle variation roughness map
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, 256, 512);
  for (let k = 0; k < 44; k++) {
    const px = 28 + Math.random() * 200;
    const py = Math.random() * 512;
    const rx = 18 + Math.random() * 44;
    const ry = 35 + Math.random() * 92;
    const g = rCtx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(30,30,30,0.88)');
    g.addColorStop(1, 'rgba(200,200,200,0)');
    rCtx.fillStyle = g;
    rCtx.beginPath();
    rCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rCtx.fill();
  }
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;

  return { map, roughnessMap };
}

export class XiamenWorldBuilder {
  readonly root = new THREE.Group();
  readonly trackGroup = new THREE.Group();
  private landmarksGroup = new THREE.Group();

  private readonly carPose = { value: new THREE.Vector4() };
  readonly boost = { value: 0 };
  private readonly contact = { value: 1 };
  private readonly lampCount = { value: 48 };
  private readonly lampStrength = { value: 0 };
  private readonly puddles = { value: 0 };
  private readonly roadMaterial: THREE.MeshStandardMaterial;
  private readonly nightEmissives: THREE.MeshStandardMaterial[] = [];
  private readonly animatedBoostChevrons: THREE.MeshStandardMaterial[] = [];

  constructor() {
    const { map, roughnessMap } = createAsphaltTextures();
    const asphalt = surface('road', 1, 1);
    this.roadMaterial = new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      normalMap: surface('normal', 3, 1, true),
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughness: 0.9,
      metalness: 0.04
    });

    this.roadMaterial.onBeforeCompile = shader => {
      shader.uniforms.uAsphalt = { value: asphalt };
      shader.uniforms.uCar = this.carPose;
      shader.uniforms.uContact = this.contact;
      shader.uniforms.uBoost = this.boost;
      shader.uniforms.uWet = this.puddles;
      shader.uniforms.uLampCount = this.lampCount;
      shader.uniforms.uLamps = this.lampStrength;
      shader.fragmentShader =
        'uniform sampler2D uAsphalt; uniform float uLampCount, uLamps, uWet;\n' +
        shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `float aggregate = texture2D(uAsphalt,vNormalMapUv).r;
           diffuseColor.rgb *= mix(0.54+aggregate*6.8,1.0,smoothstep(0.18,0.52,max(diffuseColor.r,diffuseColor.g)));
           float roughnessFactor = mix(0.82,0.09 + 0.34 * texture2D(roughnessMap,vRoughnessMapUv).g,uWet)
                                 + 0.09*(smoothstep(0.002,0.035,aggregate)-0.5);`
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        vec2 roadUV = vec2(vMapUv.x, vMapUv.y / mapTransform[1][1]);
        float along = abs(fract(roadUV.y * uLampCount + 0.5) - 0.5);
        vec2 axis = vec2((roadUV.x-0.19)*2.4,along * 6.4);
        float puddle = texture2D(roughnessMap,vRoughnessMapUv).g;
        float pool = exp(-dot(axis,axis)) * (1.0-0.7*puddle);
        totalEmissiveRadiance += uLamps * pool * vec3(0.18,0.126,0.076);
      `
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 world = cameraPosition + (vec4(-vViewPosition,0.0)*viewMatrix).xyz;
        vec2 delta = world.xz - uCar.xy;
        vec2 local = vec2(dot(delta, vec2(uCar.w,-uCar.z)),dot(delta,uCar.zw));
        float ao = 1.0 - smoothstep(0.76,1.34,length(local / vec2(1.05,2.44)));
        outgoingLight *= 1.0 - 0.85 * ao * uContact;
        vec2 trail = vec2((abs(local.x)-0.67)*3.0, (local.y+2.8)*0.72);
        outgoingLight += vec3(0.32,0.012,0.006)*uContact*uWet*uWet*exp(-dot(trail,trail))*(0.45+0.72*puddle);
        vec2 jet = vec2((abs(local.x)-0.72)*2.15, (local.y+2.96)*1.18);
        outgoingLight += vec3(.014,.165,.64)*uBoost*uContact*exp(-dot(jet,jet))*(0.65+puddle*.36);
        #include <opaque_fragment>
      `
      );
      shader.fragmentShader =
        'uniform vec4 uCar; uniform float uContact, uBoost; uniform mat3 mapTransform;\n' + shader.fragmentShader;
    };

    this.root.add(this.landmarksGroup);
    this.root.add(this.trackGroup);
    this.buildXiamenPermanentLandmarks();
    batchScenery(this.landmarksGroup, 800);
  }

  private buildXiamenPermanentLandmarks() {
    this.landmarksGroup.clear();
    // Builds Shimao Twin Towers, XMU Jiannan Grand Auditorium ensemble, Baicheng Beach, Gulangyu & Siming skyline
    addCoastline(this.landmarksGroup, this.nightEmissives);
    // Haicang Suspension Bridge across the harbor
    this.buildHaicangSuspensionBridge();
  }

  private buildHaicangSuspensionBridge() {
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(885, 0, -490);
    bridgeGroup.rotation.y = -0.22;

    const towerMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.35,
      metalness: 0.3,
      emissive: new THREE.Color('#e2e8f0'),
      emissiveIntensity: 0.12
    });
    this.nightEmissives.push(towerMat);

    const cableLightMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: new THREE.Color('#fbbf24'),
      emissiveIntensity: 0.55
    });
    this.nightEmissives.push(cableLightMat);

    const buildPortalTower = (zPos: number) => {
      const tGroup = new THREE.Group();
      tGroup.position.z = zPos;
      const legL = new THREE.Mesh(new THREE.BoxGeometry(5.5, 135, 6.5), towerMat);
      legL.position.set(-22, 67.5, 0);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(5.5, 135, 6.5), towerMat);
      legR.position.set(22, 67.5, 0);
      const crossTop = new THREE.Mesh(new THREE.BoxGeometry(50, 7, 7), towerMat);
      crossTop.position.set(0, 122, 0);
      const crossMid = new THREE.Mesh(new THREE.BoxGeometry(48, 5.5, 6.5), towerMat);
      crossMid.position.set(0, 56, 0);
      tGroup.add(legL, legR, crossTop, crossMid);
      return tGroup;
    };

    bridgeGroup.add(buildPortalTower(-160));
    bridgeGroup.add(buildPortalTower(160));

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(36, 3.2, 680),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.5 })
    );
    deck.position.set(0, 24, 0);
    bridgeGroup.add(deck);

    const wires = new THREE.BufferGeometry();
    const lines: number[] = [];
    for (const side of [-21, 21]) {
      const points: THREE.Vector3[] = [];
      for (let i = -32; i <= 32; i++) {
        const z = i * 10;
        const y = Math.abs(z) <= 160 ? 32 + (z / 160) ** 2 * 94 : 126 - ((Math.abs(z) - 160) * 96) / 180;
        points.push(new THREE.Vector3(side, y, z));
        lines.push(side, 25, z, side, y, z);
      }
      const cable = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 80, 0.85, 5);
      bridgeGroup.add(new THREE.Mesh(cable, cableLightMat));
    }
    wires.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    bridgeGroup.add(new THREE.LineSegments(wires, new THREE.LineBasicMaterial({ color: '#a5a6af' })));

    for (const sign of [-1, 1]) {
      const approach = new THREE.Mesh(new THREE.BoxGeometry(36, 3.2, 750), deck.material);
      approach.position.set(0, 24, sign * 715);
      bridgeGroup.add(approach);
      for (let z = 332; z < 1080; z += 55) {
        const column = new THREE.Mesh(new THREE.BoxGeometry(18, 27, 4), towerMat);
        column.position.set(0, 10, sign * z);
        bridgeGroup.add(column);
      }
    }
    this.landmarksGroup.add(bridgeGroup);
  }

  buildTrack(trackId: TrackId, samples: TrackSamplePoint[], trackLengthMeters: number) {
    const materials = new Set<THREE.Material>();
    const geometry = new Set<THREE.BufferGeometry>();
    this.trackGroup.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      if (object instanceof THREE.InstancedMesh) object.dispose();
      geometry.add(object.geometry);
      if (object.material !== this.roadMaterial) materials.add(object.material);
    });
    geometry.forEach(g => g.dispose());
    materials.forEach(m => {
      if (m instanceof THREE.MeshStandardMaterial) m.map?.dispose();
      m.dispose();
    });
    for (let i = this.nightEmissives.length - 1; i >= 0; i--) {
      if (materials.has(this.nightEmissives[i])) this.nightEmissives.splice(i, 1);
    }
    this.trackGroup.clear();
    this.animatedBoostChevrons.length = 0;

    const n = samples.length;
    if (n < 8) return;

    const repeatY = Math.max(24, Math.round(trackLengthMeters / 32));
    this.roadMaterial.map!.repeat.set(1, repeatY);
    this.roadMaterial.normalMap!.repeat.set(3, trackLengthMeters / 5);
    this.roadMaterial.roughnessMap!.repeat.set(1, repeatY * 0.5);

    const roadPositions: number[] = [];
    const roadNormals: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    const girderPositions: number[] = [];
    const girderIndices: number[] = [];

    // 3D Sculpted Yanwu Concrete Jersey Parapet Wall (sloped inner face + flat top + outer overhang)
    const parapetLeftPos: number[] = [];
    const parapetRightPos: number[] = [];
    const parapetIndices: number[] = [];

    let cumulativeDist = 0;

    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      if (i > 0) {
        const prev = samples[(i - 1) % n];
        cumulativeDist += Math.hypot(
          s.position.x - prev.position.x,
          s.position.y - prev.position.y,
          s.position.z - prev.position.z
        );
      }
      const halfW = s.width * 0.5;
      const lx = s.position.x - s.right.x * halfW;
      const ly = s.position.y - s.right.y * halfW;
      const lz = s.position.z - s.right.z * halfW;

      const rx = s.position.x + s.right.x * halfW;
      const ry = s.position.y + s.right.y * halfW;
      const rz = s.position.z + s.right.z * halfW;

      roadPositions.push(lx, ly, lz, rx, ry, rz);
      roadNormals.push(s.normal.x, s.normal.y, s.normal.z, s.normal.x, s.normal.y, s.normal.z);
      const vCoord = cumulativeDist / trackLengthMeters;
      roadUvs.push(0, vCoord, 1, vCoord);

      const bellyDepth = s.zone === 'bridge' ? 1.95 : 1.35;
      const bxL = s.position.x - s.right.x * (halfW * 0.64);
      const bzL = s.position.z - s.right.z * (halfW * 0.64);
      const byL = s.position.y - s.right.y * (halfW * 0.64) - bellyDepth;

      const bxR = s.position.x + s.right.x * (halfW * 0.64);
      const bzR = s.position.z + s.right.z * (halfW * 0.64);
      const byR = s.position.y + s.right.y * (halfW * 0.64) - bellyDepth;

      girderPositions.push(
        lx - s.right.x * 0.35, ly - 0.1, lz - s.right.z * 0.35,
        bxL, byL, bzL,
        bxR, byR, bzR,
        rx + s.right.x * 0.35, ry - 0.1, rz + s.right.z * 0.35
      );

      // 3-vertex cross-section per parapet side (inner curb base -> top inner bevel -> top outer edge)
      const pH = 0.44;
      const pW = 0.36;
      parapetLeftPos.push(
        lx, ly, lz,
        lx - s.right.x * 0.08 + s.normal.x * pH,
        ly - s.right.y * 0.08 + s.normal.y * pH,
        lz - s.right.z * 0.08 + s.normal.z * pH,
        lx - s.right.x * pW + s.normal.x * pH,
        ly - s.right.y * pW + s.normal.y * pH,
        lz - s.right.z * pW + s.normal.z * pH
      );
      parapetRightPos.push(
        rx, ry, rz,
        rx + s.right.x * 0.08 + s.normal.x * pH,
        ry + s.right.y * 0.08 + s.normal.y * pH,
        rz + s.right.z * 0.08 + s.normal.z * pH,
        rx + s.right.x * pW + s.normal.x * pH,
        ry + s.right.y * pW + s.normal.y * pH,
        rz + s.right.z * pW + s.normal.z * pH
      );

      if (i < n) {
        const base = i * 2;
        roadIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);

        const pBase = i * 3;
        for (let seg = 0; seg < 2; seg++) {
          const a = pBase + seg;
          const b = pBase + seg + 1;
          const c = pBase + 3 + seg;
          const d = pBase + 3 + seg + 1;
          parapetIndices.push(a, c, b, b, c, d);
        }

        const gBase = i * 4;
        for (let seg = 0; seg < 3; seg++) {
          const a = gBase + seg;
          const b = gBase + seg + 1;
          const c = gBase + 4 + seg;
          const d = gBase + 4 + seg + 1;
          girderIndices.push(a, b, c, b, d, c);
        }
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    const roadMesh = new THREE.Mesh(roadGeo, this.roadMaterial);
    roadMesh.receiveShadow = true;
    this.trackGroup.add(roadMesh);

    const whiteConcreteMat = new THREE.MeshStandardMaterial({
      color: '#ebeef2',
      roughness: 0.48,
      metalness: 0.06,
      side: THREE.DoubleSide
    });

    const girderGeo = new THREE.BufferGeometry();
    girderGeo.setAttribute('position', new THREE.Float32BufferAttribute(girderPositions, 3));
    girderGeo.setIndex(girderIndices);
    girderGeo.computeVertexNormals();
    const girderMesh = new THREE.Mesh(girderGeo, whiteConcreteMat);
    girderMesh.castShadow = true;
    girderMesh.receiveShadow = true;
    this.trackGroup.add(girderMesh);

    const parapetMat = new THREE.MeshStandardMaterial({
      color: '#f4f6f9',
      roughness: 0.38,
      metalness: 0.12,
      side: THREE.DoubleSide
    });
    for (const posArr of [parapetLeftPos, parapetRightPos]) {
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      pGeo.setIndex(parapetIndices);
      pGeo.computeVertexNormals();
      const pMesh = new THREE.Mesh(pGeo, parapetMat);
      pMesh.receiveShadow = true;
      pMesh.castShadow = true;
      this.trackGroup.add(pMesh);
    }

    this.buildStartFestivalArch(samples[0], trackId);

    this.lampCount.value = samples.length / 22;
    this.populateZoneScenery(samples, trackId, trackLengthMeters);
    addSafetyRails(this.trackGroup, samples, trackId === 'egret-neon-bridge');
    if (trackId === 'gulang-hairpin') this.trackGroup.add(buildHeadland(samples));
    batchScenery(this.trackGroup, 185);
  }

  private buildStartFestivalArch(start: TrackSamplePoint, trackId: TrackId) {
    const arch = new THREE.Group();
    arch.position.set(start.position.x, start.position.y, start.position.z);
    arch.rotation.y = Math.atan2(start.tangent.x, start.tangent.z);

    const halfW = start.width * 0.5 + 1.25;
    const trussMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.72, roughness: 0.24 });
    const neonAccent = trackId === 'egret-neon-bridge' ? '#38bdf8' : '#fb7185';
    const bannerMat = new THREE.MeshStandardMaterial({
      color: neonAccent,
      emissive: new THREE.Color(neonAccent),
      emissiveIntensity: 0.65,
      roughness: 0.25
    });

    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 7.6, 0.85), trussMat);
    pL.position.set(halfW, 3.8, 0);
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.85, 7.6, 0.85), trussMat);
    pR.position.set(-halfW, 3.8, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 1.4, 1.35, 1.1), bannerMat);
    beam.position.set(0, 7.3, 0);

    // Subtle realistic painted motorsport start grid line
    const lineCanvas = document.createElement('canvas');
    lineCanvas.width = 256;
    lineCanvas.height = 32;
    const ctx = lineCanvas.getContext('2d')!;
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 2; y++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#f1f5f9' : '#1e242d';
        ctx.fillRect(x * 16, y * 16, 16, 16);
      }
    }
    const checkTex = new THREE.CanvasTexture(lineCanvas);
    checkTex.colorSpace = THREE.SRGBColorSpace;
    const startStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(start.width - 1.2, 1.5),
      new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.65 })
    );
    startStrip.rotation.x = -Math.PI / 2;
    startStrip.position.y = 0.03;

    arch.add(pL, pR, beam, startStrip);
    this.trackGroup.add(arch);
  }

  private populateZoneScenery(samples: TrackSamplePoint[], trackId: TrackId, length: number) {
    const n = samples.length;

    const pierMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 });
    const sandMat = new THREE.MeshStandardMaterial({ map: surface('sand', 6, 3), roughness: 0.92 });
    const lawnMat = new THREE.MeshStandardMaterial({ map: surface('grass', 3, 4), roughness: 0.88 });
    const redCyclePathMat = new THREE.MeshStandardMaterial({
      map: surface('road', 1, 4),
      color: '#b8503d',
      roughness: 0.74
    });

    // Authentic Xiamen Bougainvillea alpha-cutout flower bushes (replaces pink icosahedron blocks!)
    const bougainvilleaPlaneGeo = mergeGeometries([
      new THREE.PlaneGeometry(1.45, 0.85).rotateY(0.2),
      new THREE.PlaneGeometry(1.45, 0.85).rotateY(-0.85),
      new THREE.PlaneGeometry(1.35, 0.75).rotateX(-0.45).translate(0, 0.12, 0)
    ])!;
    const bougainvilleaSprayMat = new THREE.MeshStandardMaterial({
      map: bougainvilleaTexture(),
      alphaTest: 0.36,
      roughness: 0.78,
      side: THREE.DoubleSide
    });
    const hedgeBaseMat = new THREE.MeshStandardMaterial({
      map: surface('grass', 2, 1),
      color: '#3f6236',
      roughness: 0.88
    });

    // Authentic Xiamen Royal Palm (大王椰): smooth ringed silver-grey trunk + green crownshaft + feather fronds!
    const royalTrunkMat = new THREE.MeshStandardMaterial({ color: '#9c988e', roughness: 0.78 });
    const crownShaftMat = new THREE.MeshStandardMaterial({ color: '#4d7c38', roughness: 0.55 });
    const woodBraceMat = new THREE.MeshStandardMaterial({ color: '#735840', roughness: 0.88 });
    const palmFrondMat = new THREE.MeshStandardMaterial({
      map: frondTexture(),
      alphaTest: 0.28,
      roughness: 0.62,
      side: THREE.DoubleSide
    });

    const tunnelWallMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.55,
      side: THREE.DoubleSide
    });
    const tunnelRibLightMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: new THREE.Color(trackId === 'egret-neon-bridge' ? '#22d3ee' : '#f59e0b'),
      emissiveIntensity: 1.3
    });
    const lampPoleMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.72, roughness: 0.28 });
    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: new THREE.Color('#fbbf24'),
      emissiveIntensity: 0.45
    });
    this.nightEmissives.push(lampBulbMat);

    const createXiamenRoyalPalm = (height: number, leanRad: number) => {
      const palm = new THREE.Group();
      palm.rotation.z = leanRad;

      const shaftH = 1.45;
      const trunkH = height - shaftH;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.30, trunkH, 10), royalTrunkMat);
      trunk.position.y = trunkH * 0.5;
      trunk.castShadow = true;
      palm.add(trunk);

      // Green smooth royal palm crownshaft (大王椰标志性翠绿叶鞘)
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, shaftH, 10), crownShaftMat);
      shaft.position.y = trunkH + shaftH * 0.5;
      palm.add(shaft);

      // Authentic Xiamen municipal anti-typhoon wooden tripod support braces
      for (let b = 0; b < 3; b++) {
        const ang = (b * Math.PI * 2) / 3;
        const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.0, 5), woodBraceMat);
        brace.position.set(Math.cos(ang) * 0.46, 0.86, Math.sin(ang) * 0.46);
        brace.rotation.z = Math.cos(ang) * 0.42;
        brace.rotation.x = -Math.sin(ang) * 0.42;
        palm.add(brace);
      }

      const crown = new THREE.Group();
      crown.rotation.y = height * 3.1;
      crown.position.y = height - 0.12;

      const frondGeo = new THREE.PlaneGeometry(1.05, 1, 2, 12);
      const pos = frondGeo.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const u = pos.getY(k) + 0.5;
        const x = pos.getX(k);
        pos.setXYZ(
          k,
          x * (0.28 + 1.42 * Math.sin(Math.PI * u)),
          1.45 * Math.sin(u * 3.05) - u * 1.1 - 0.28 * Math.abs(x),
          3.95 * u
        );
      }
      frondGeo.computeVertexNormals();

      for (let f = 0; f < 17; f++) {
        const frond = new THREE.Mesh(frondGeo, palmFrondMat);
        frond.castShadow = true;
        frond.rotation.order = 'YXZ';
        frond.rotation.y = f * 2.39996;
        frond.rotation.x = 0.56 - f * 0.058;
        frond.scale.setScalar(0.82 + (f % 4) * 0.1);
        crown.add(frond);
      }
      palm.add(crown);
      return palm;
    };

    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      const halfW = s.width * 0.5;

      // A. Elliptical white concrete sea piers under Yanwu Bridge & elevated spans (跨海段零树木！)
      if ((s.zone === 'bridge' || s.position.y > 4.2) && i % 14 === 0) {
        const pierH = s.position.y + 3.8;
        // Twin streamlined elliptical columns under the wide box girder
        for (const offsetSide of [-0.36, 0.36]) {
          const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, pierH, 14), pierMat);
          pier.scale.set(1.45, 1, 0.72);
          pier.position.set(
            s.position.x + s.right.x * (halfW * offsetSide),
            s.position.y - 1.45 - pierH * 0.5,
            s.position.z + s.right.z * (halfW * offsetSide)
          );
          pier.rotation.y = yaw;
          this.trackGroup.add(pier);
        }
      }

      // B. Grounded Huandao Road Yefengzhai / Baicheng Promenade (ONLY on beach & avenue zones — NEVER on Yanwu Bridge!)
      if ((s.zone === 'beach' || s.zone === 'avenue') && i % 5 === 0) {
        const toOutX = s.position.x - 180;
        const toOutZ = s.position.z + 80;
        const rightDot = toOutX * s.right.x + toOutZ * s.right.z;
        const seaSign = rightDot >= 0 ? 1 : -1;

        const segLen = (length / n) * 5.65;
        const promenade = new THREE.Group();
        promenade.position.set(s.position.x, s.position.y, s.position.z);
        promenade.rotation.set(-Math.asin(s.tangent.y), yaw, s.bankingRad, 'YXZ');

        const sideX = -seaSign;

        // 1. Trimmed green coastal hedge + alpha-cutout magenta Xiamen Bougainvillea floral sprays
        const hedge = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, segLen), hedgeBaseMat);
        hedge.position.set(sideX * (halfW + 1.15), 0.21, 0);
        promenade.add(hedge);

        for (let k = 0; k < 5; k++) {
          const spray = new THREE.Mesh(bougainvilleaPlaneGeo, bougainvilleaSprayMat);
          spray.position.set(
            sideX * (halfW + 1.15 + ((k % 2) - 0.5) * 0.16),
            0.55,
            ((k + 0.5) / 5 - 0.5) * segLen
          );
          spray.rotation.y = k * 1.1;
          promenade.add(spray);
        }

        // 2. Signature terracotta-red Huandao Road cycling greenway (环岛路红色骑行绿道)
        const cyclePath = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.26, segLen * 1.04), redCyclePathMat);
        cyclePath.position.set(sideX * (halfW + 3.5), -0.03, 0);
        cyclePath.receiveShadow = true;
        promenade.add(cyclePath);

        // 3. Wide manicured emerald coastal park lawn grounded smoothly into an embankment
        const lawn = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.8, segLen * 1.05), lawnMat);
        lawn.position.set(sideX * (halfW + 8.6), -0.82, 0);
        lawn.receiveShadow = true;
        promenade.add(lawn);

        // 4. Wide golden Baicheng / Yefengzhai sandy beach sloping gently beneath sea level (zero floating gap!)
        if (s.zone === 'beach' || s.position.y < 6.8) {
          const beach = new THREE.Mesh(new THREE.BoxGeometry(34, 2.2, segLen * 1.08), sandMat);
          beach.position.set(sideX * (halfW + 27), -s.position.y * 0.58 - 0.65, 0);
          beach.rotation.z = -sideX * 0.115;
          beach.receiveShadow = true;
          promenade.add(beach);
        }

        // 5. Sparse, widely spaced Xiamen Royal Palms set cleanly back on the coastal lawn (every ~45m!)
        if (i % 20 === 0) {
          const palm = createXiamenRoyalPalm(8.8 + (i % 5) * 0.85, sideX * 0.045);
          palm.position.set(sideX * (halfW + 7.4), -0.05, 0);
          promenade.add(palm);
        }

        this.trackGroup.add(promenade);
      }

      // C. Mountain Neon Tunnel Arch Vaults
      if (s.zone === 'tunnel' && i % 4 === 0) {
        const segGroup = new THREE.Group();
        segGroup.position.set(s.position.x, s.position.y, s.position.z);
        segGroup.rotation.set(-Math.asin(s.tangent.y), yaw, s.bankingRad, 'YXZ');

        const archRadius = halfW + 0.65;
        const vault = new THREE.Mesh(
          new THREE.CylinderGeometry(archRadius, archRadius, 12.5, 18, 1, true, 0, Math.PI),
          tunnelWallMat
        );
        vault.rotation.z = Math.PI / 2;
        vault.rotation.y = Math.PI / 2;
        vault.position.y = 0.2;
        segGroup.add(vault);

        if (i % 8 === 0) {
          const rib = new THREE.Mesh(
            new THREE.TorusGeometry(archRadius - 0.18, 0.13, 8, 22, Math.PI),
            tunnelRibLightMat
          );
          rib.position.y = 0.2;
          segGroup.add(rib);
        }

        this.trackGroup.add(segGroup);
      }

      // D. Sea-View Jump Ramp Boost Chevrons
      if (s.zone === 'jump' && i % 5 === 0) {
        const boostMat = new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: new THREE.Color('#00f0ff'),
          emissiveIntensity: 1.4,
          roughness: 0.2
        });
        this.animatedBoostChevrons.push(boostMat);
        const pad = new THREE.Mesh(new THREE.PlaneGeometry(s.width * 0.52, 2.0), boostMat);
        pad.position.set(s.position.x, s.position.y + 0.06, s.position.z);
        pad.rotation.set(-Math.asin(s.tangent.y), yaw, s.bankingRad, 'YXZ');
        pad.rotateX(-Math.PI / 2);
        this.trackGroup.add(pad);
      }

      // E. Modern Xiamen Coastal Curved Streetlamps (spaced cleanly every ~55m)
      if (s.zone !== 'tunnel' && i % 24 === 0) {
        const lamp = new THREE.Group();
        lamp.position.set(
          s.position.x - s.right.x * (halfW + 0.36),
          s.position.y,
          s.position.z - s.right.z * (halfW + 0.36)
        );
        lamp.rotation.y = yaw;

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.135, 7.6, 8), lampPoleMat);
        pole.position.y = 3.8;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.12), lampPoleMat);
        arm.position.set(-1.02, 7.55, 0);
        arm.rotation.z = -0.12;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.3), lampBulbMat);
        head.position.set(-1.95, 7.58, 0);

        lamp.add(pole, arm, head);
        this.trackGroup.add(lamp);
      }
    }
  }

  update(elapsed: number, roadWetness: number, lightLevel: number, car: THREE.Object3D, grounded = true) {
    this.carPose.value.set(car.position.x, car.position.z, Math.sin(car.rotation.y), Math.cos(car.rotation.y));
    this.contact.value = grounded ? 1 : 0;
    this.puddles.value = roadWetness;
    this.roadMaterial.metalness = THREE.MathUtils.lerp(0.03, 0.24, roadWetness);

    this.lampStrength.value = lightLevel;
    for (const mat of this.nightEmissives) {
      mat.emissiveIntensity = 0.02 + lightLevel * (mat.emissiveMap ? 1.2 : 1.45);
    }

    for (let i = 0; i < this.animatedBoostChevrons.length; i++) {
      const pulse = 0.85 + 0.65 * Math.sin(elapsed * 7.5 - i * 0.9);
      this.animatedBoostChevrons[i].emissiveIntensity = pulse;
    }
  }
}
