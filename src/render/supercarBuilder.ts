import { exhaustJet } from './contactEffects';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleId, VehicleSpec, VehicleState } from '../types/game';

// Local metres, nose along +Z. Wheel centres fitted to the three distinct shells.
const fit = {
  'egret-gt': { front: 1.26, rear: -1.39, radius: 0.367, track: 0.783, tail: 0.824, nose: 0.545 },
  'phoenix-drift': { front: 1.23, rear: -1.24, radius: 0.337, track: 0.757, tail: 0.66, nose: 0.49 },
  'xmu-volt': { front: 1.31, rear: -1.52, radius: 0.394, track: 0.846, tail: 0.771, nose: 0.40 }
};

function wheel(radius: number, side: number, color: string, count: number) {
  const pivot = new THREE.Group(),
    spin = new THREE.Group();
  pivot.add(spin);
  const rubber = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.78 });
  const alloy = new THREE.MeshStandardMaterial({ color: 0xd4dae3, metalness: 0.9, roughness: 0.18 });
  const discRotorMat = new THREE.MeshStandardMaterial({ color: 0x7c8490, metalness: 0.82, roughness: 0.32 });

  const ring = (r: number, thickness: number, x: number) =>
    new THREE.TorusGeometry(r, thickness, 8, 48).rotateY(Math.PI / 2).translate(side * x, 0, 0);
  const disc = (r: number, depth: number, x: number) =>
    new THREE.CylinderGeometry(r, r, depth, 48).rotateZ(Math.PI / 2).translate(side * x, 0, 0);

  const tire = new THREE.Mesh(
    mergeGeometries([
      disc(radius - 0.012, 0.245, 0),
      ring(radius - 0.048, 0.048, 0.102),
      ring(radius - 0.048, 0.048, -0.102)
    ]),
    rubber
  );
  tire.castShadow = true;
  spin.add(tire);

  // Ventilated brake rotor inside wheel
  const rotor = new THREE.Mesh(disc(radius * 0.56, 0.024, 0.07), discRotorMat);
  spin.add(rotor);

  const rim = radius * 0.735;
  const pieces: THREE.BufferGeometry[] = [ring(rim, 0.015, 0.148), disc(0.046, 0.042, 0.147)];
  for (let i = 0; i < count; i++) {
    for (const slope of [-1, 1]) {
      pieces.push(
        new THREE.BoxGeometry(0.023, 0.014, rim * 0.92)
          .rotateX(slope * 0.17)
          .translate(side * 0.151, 0, rim * 0.51)
          .rotateX((i * Math.PI * 2) / count + slope * 0.115)
      );
    }
  }
  spin.add(new THREE.Mesh(mergeGeometries(pieces), alloy));

  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.16, 0.085),
    new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.35 })
  );
  caliper.position.set(side * 0.132, 0.02, -rim * 0.62);
  pivot.add(caliper);
  return { pivot, spin };
}

function buildCar(spec: VehicleSpec, source: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) {
  const { length, width, height } = spec.visuals;
  const cfg = fit[spec.id];
  const drift = spec.id === 'phoenix-drift',
    volt = spec.id === 'xmu-volt';
  const root = new THREE.Group(),
    sprung = new THREE.Group();
  root.add(sprung);

  const geo = source.geometry;
  geo.center();
  geo.computeBoundingBox();
  const size = geo.boundingBox!.getSize(new THREE.Vector3());
  geo.scale(width / size.x, height / size.y, length / size.z);
  geo.translate(0, height / 2, 0);

  const original = source.material;
  if (original.map) original.map.anisotropy = 16;
  if (original.normalMap) original.normalMap.anisotropy = 16;
  if (original.roughnessMap) original.roughnessMap.anisotropy = 16;

  // Use the GLB's baked ORM map (R=AO, G=Roughness, B=Metallic) to cleanly separate
  // mirror-smooth dark tinted cabin glass, deep carbon grilles/seals, and glossy metallic clearcoat paint!
  const ormTex = original.roughnessMap ?? original.metalnessMap ?? original.map;
  const paint = new THREE.MeshPhysicalMaterial({
    map: original.map,
    normalMap: original.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    metalness: 0.58,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.045,
    envMapIntensity: 1.38
  });

  paint.onBeforeCompile = shader => {
    shader.uniforms.uAxles = { value: new THREE.Vector3(cfg.front, cfg.rear, cfg.radius) };
    shader.uniforms.uStyle = { value: drift ? 1 : volt ? 2 : 0 };
    shader.uniforms.uOrm = { value: ormTex };

    shader.vertexShader =
      'varying vec3 vLocal;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLocal = position;');

    shader.fragmentShader =
      'varying vec3 vLocal; uniform vec3 uAxles; uniform float uStyle; uniform sampler2D uOrm;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
          vec2 delta = vec2(vLocal.z - (vLocal.z > 0.0 ? uAxles.x : uAxles.y), vLocal.y - uAxles.z);
          if (abs(vLocal.x) > 0.49 && length(delta) < uAxles.z + 0.014) discard;
          #include <map_fragment>
          vec3 base = diffuseColor.rgb;
          vec3 orm = texture2D(uOrm, vMapUv).rgb;
          float luma = dot(base, vec3(0.299, 0.587, 0.114));

          // All 3 GLBs bake windshield, side & rear windows with lowest ORM.g (<0.26) in upper cabin!
          float cabinZone = smoothstep(0.48, 0.60, vLocal.y);
          float lowRoughGlass = 1.0 - smoothstep(0.18, 0.30, orm.g);
          float nonMetalGlass = uStyle == 0.0 ? (1.0 - smoothstep(0.15, 0.32, orm.b)) : 1.0;
          float glassMask = cabinZone * lowRoughGlass * nonMetalGlass;
          // On the pearl coupe the baked rear glass and paint share a
          // roughness band. Fit a taper to the sloped hatch in local metres.
          if (uStyle == 0.0 && vLocal.y > 0.86) {
            float w = 0.60 + (vLocal.z + 1.12) * 0.10;
            vec2 q = abs(vec2(vLocal.x, vLocal.z + 1.105)) - vec2(w - .085, .39);
            float edge = length(max(q,0.0)) + min(max(q.x,q.y),0.0);
            glassMask = max(glassMask, 1. - smoothstep(.078,.088,edge));
          }

          // Dark rubber / underbody / carbon grilles have high ORM.g (>0.70) or very dark diffuse
          float trimMask = max(smoothstep(0.68, 0.80, orm.g), 1.0 - smoothstep(0.06, 0.14, luma));
          trimMask = clamp(trimMask * (1.0 - glassMask), 0.0, 1.0);

          // Automotive body paint per supercar
          vec3 bodyCol = base;
          if (uStyle == 1.0) {
            // Phoenix Apex: Deep Metallic Candy Crimson Red over lavender body panels
            float isLavenderBody = smoothstep(0.01, 0.045, base.b - base.g);
            vec3 crimson = vec3(0.72, 0.032, 0.062) * (0.45 + 0.95 * luma);
            bodyCol = mix(base * 0.25, crimson, isLavenderBody);
          } else if (uStyle == 2.0) {
            // Volt-X: Obsidian Sapphire Metallic Hypercar
            bodyCol = vec3(0.048, 0.105, 0.195) * (0.35 + 1.05 * luma);
          } else {
            // Egret GT-R: Carrara Pearl Metallic White with crisp AO panel seams
            bodyCol = vec3(0.86, 0.89, 0.93) * (0.28 + 0.78 * luma);
            if (vLocal.z < -1.92 && vLocal.y > 0.72 && vLocal.y < 0.91) {
              float tailSlot = smoothstep(0.038, 0.12, base.r - base.g);
              bodyCol = mix(bodyCol, vec3(0.015, 0.006, 0.009), tailSlot);
            }
          }

          // Apply baked Ambient Occlusion (orm.r) so door seams, hood vents & intakes have sharp depth!
          float ao = mix(0.28, 1.0, orm.r);
          bodyCol *= ao;

          vec3 smokedGlassCol = vec3(0.010, 0.016, 0.026);
          vec3 carbonTrimCol = vec3(0.024, 0.027, 0.033) * ao;

          diffuseColor.rgb = mix(bodyCol, carbonTrimCol, trimMask);
          diffuseColor.rgb = mix(diffuseColor.rgb, smokedGlassCol, glassMask);
        `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
          float roughnessFactor = roughness;
          roughnessFactor = mix(0.14, 0.48, trimMask);
          roughnessFactor = mix(roughnessFactor, 0.055, glassMask);
        `
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
          float metalnessFactor = metalness;
          float paintMetal = uStyle == 2.0 ? 0.78 : (uStyle == 1.0 ? 0.64 : 0.52);
          metalnessFactor = mix(paintMetal, 0.20, trimMask);
          metalnessFactor = mix(metalnessFactor, 0.10, glassMask);
        `
        );
  };

  const shell = new THREE.Mesh(geo, paint);
  shell.castShadow = shell.receiveShadow = true;
  sprung.add(shell);

  const black = new THREE.MeshStandardMaterial({ color: 0x080b13, metalness: 0.33, roughness: 0.31 });
  const brake = new THREE.MeshStandardMaterial({ color: 0xb4080e, emissive: 0xff0818, emissiveIntensity: 1.65 });
  const head = new THREE.MeshStandardMaterial({ color: 0xd8f3ff, emissive: 0xc8eeff, emissiveIntensity: 2.1 });

  const wheels = [cfg.front, cfg.rear].flatMap(z =>
    [1, -1].map(side => {
      const w = wheel(cfg.radius, side, spec.visuals.caliperColor, volt ? 9 : drift ? 5 : 7);
      w.pivot.position.set(side * cfg.track, cfg.radius, z);
      root.add(w.pivot);
      const well = new THREE.Mesh(
        new THREE.CylinderGeometry(cfg.radius + 0.05, cfg.radius + 0.05, 0.14, 32),
        black
      );
      well.rotation.z = Math.PI / 2;
      well.position.set(side * 0.55, cfg.radius, z);
      sprung.add(well);
      return w;
    })
  );

  // Fit trim to the shell once on load
  const ray = new THREE.Raycaster();
  function panel(x: number, y: number, sign: number) {
    ray.set(new THREE.Vector3(x, y, sign * 3), new THREE.Vector3(0, 0, -sign));
    return ray.intersectObject(shell, false)[0]?.point.z ?? sign * length * 0.47;
  }
  const lamp = (sign: number, points: number[][], thickness: number, light: THREE.Material) => {
    const path = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, panel(x, y, sign))));
    for (const [mat, r, d] of [
      [black, thickness * 2, 0.001],
      [light, thickness, thickness * 1.83]
    ] as const) {
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, 32, r, 7), mat);
      mesh.position.z = sign * d;
      sprung.add(mesh);
    }
  };
  const y = cfg.tail;
  if (!drift) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.052, 0.014), black);
    lens.rotation.z = Math.PI / 4;
    lens.position.set(0, y - 0.108, panel(0, y - 0.108, -1) - 0.012);
    sprung.add(lens);
  }
  if (!drift)
    lamp(
      -1,
      [-0.82, -0.71, -0.55, -0.36, 0, 0.36, 0.55, 0.71, 0.82].map(x => [
        x,
        y + Math.pow(x, 4) * (volt ? 0.16 : 0.074)
      ]),
      volt ? 0.012 : 0.016,
      brake
    );

  const flames: ReturnType<typeof exhaustJet>[] = [];
  const lights: THREE.SpotLight[] = [];
  for (const side of [-1, 1]) {
    if (drift) {
      for (const x of [0.48, 0.716]) {
        const z = panel(x * side, y, -1);
        const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.09, 36), black);
        socket.rotation.x = Math.PI / 2;
        socket.position.set(x * side, y, z - 0.004);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.079, 0.018, 8, 40), brake);
        ring.position.set(x * side, y, z - 0.051);
        sprung.add(ring, socket);
      }
    } else {
      lamp(
        -1,
        [
          [0.42 * side, y - 0.064],
          [0.58 * side, y - 0.058],
          [0.73 * side, y - 0.046],
          [0.82 * side, y + 0.004]
        ],
        0.014,
        brake
      );
    }
    const h = cfg.nose;
    lamp(
      1,
      [
        [0.49 * side, h],
        [0.63 * side, h + 0.012],
        [0.75 * side, h + 0.035],
        [0.813 * side, h + 0.078]
      ],
      0.019,
      head
    );
    const beam = new THREE.SpotLight(0xe0f2fe, 0, 75, Math.PI / 5.5, 0.55, 1.4);
    beam.position.set(side * 0.65, 0.64, length * 0.51);
    beam.target.position.set(side * 0.65, 0.1, 22);
    lights.push(beam);
    sprung.add(beam, beam.target);

    const ex = side * (drift ? 0.6 : 0.59);
    const z = panel(ex, 0.256, -1) - 0.04;
    if (!volt) {
      const tip = new THREE.Mesh(
        new THREE.TorusGeometry(0.074, 0.009, 8, 32),
        new THREE.MeshStandardMaterial({ color: 0xd4d7df, metalness: 0.94, roughness: 0.24 })
      );
      tip.position.set(ex, 0.256, z);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.076, 32), black);
      hole.rotation.y = Math.PI;
      hole.position.set(ex, 0.256, z + 0.003);
      sprung.add(tip, hole);
    }
    const flame = exhaustJet(volt);
    flame.position.set(ex, 0.256, z);
    flame.visible = false;
    flames.push(flame);
    sprung.add(flame);
  }

  // Authentic Chinese blue/green Xiamen license plate ("闽D · XMU")
  const plate = document.createElement('canvas');
  plate.width = 512;
  plate.height = 144;
  const ctx = plate.getContext('2d')!;
  ctx.fillStyle = volt ? '#15803d' : '#1d4ed8';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 7;
  ctx.strokeRect(7, 7, 498, 130);
  ctx.font = 'bold 70px "Microsoft YaHei", Arial';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`闽D·${spec.codename.replace('-', '')}`, 256, 98);
  const texture = new THREE.CanvasTexture(plate);
  texture.colorSpace = THREE.SRGBColorSpace;
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.13), new THREE.MeshBasicMaterial({ map: texture }));
  badge.rotation.y = Math.PI;
  badge.position.set(0, 0.508, Math.min(...[0.45, 0.508, 0.57].map(h => panel(0, h, -1))) - 0.018);
  sprung.add(badge);

  return { root, sprung, wheels, brake, head, flames, lights, cfg, spec };
}

type Car = ReturnType<typeof buildCar>;

export class SupercarModel {
  readonly root = new THREE.Group();
  private readonly cars = new Map<VehicleId, Promise<Car>>();
  private car?: Car;
  private requested?: VehicleId;
  ready!: Promise<void>;

  constructor(spec: VehicleSpec) {
    this.rebuild(spec);
  }

  rebuild(spec: VehicleSpec) {
    this.requested = spec.id;
    let pending = this.cars.get(spec.id);
    if (!pending) {
      pending = new GLTFLoader()
        .loadAsync('/coast/' + spec.id + '.glb')
        .then(asset => buildCar(spec, asset.scene.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>));
      this.cars.set(spec.id, pending);
    }
    this.ready = pending
      .then(car => {
        if (this.requested !== spec.id) return;
        this.root.clear();
        this.car = car;
        this.root.add(car.root);
      })
      .catch(error => {
        this.cars.delete(spec.id);
        console.error('Vehicle asset unavailable', spec.id, error);
      });
  }

  private boost = 0;
  private lastTime = 0;

  get boostLevel() { return this.boost; }

  private illuminate(headlights: boolean, braking: boolean, nitro: boolean, time: number) {
    const car = this.car;
    if (!car) return;
    car.brake.emissiveIntensity = braking ? 5.2 : headlights ? 2.2 : 1.45;
    car.head.emissiveIntensity = headlights ? 3.5 : 1.35;
    for (const lamp of car.lights) lamp.intensity = headlights ? 112 : 0;
    const dt=Math.min(0.1,Math.max(0,time-this.lastTime));
    this.lastTime=time;
    this.boost=THREE.MathUtils.damp(this.boost,nitro?1:0,nitro?19:13,dt);
    const electric=car.spec.id==='xmu-volt';
    for(const f of car.flames) {
      f.visible=this.boost>0.03;
      f.material.uniforms.uTime.value=time+f.position.x;
      f.material.uniforms.uPower.value=this.boost;
      f.scale.z=(electric?0.24:1.22)*this.boost*(1+0.17*Math.sin(time*54+f.position.x));
    }
  }

  updateFromPhysics(s: VehicleState, brake: boolean, headlights: boolean, time: number) {
    this.root.position.copy(s.position);
    this.root.rotation.set(-s.pitch, s.heading, s.roll, 'YXZ');
    const car = this.car;
    if (!car) return;
    const travel = car.spec.physics.suspensionTravel;
    const compression = s.suspensionCompression.reduce((a, b) => a + b, 0) / 4;
    car.sprung.position.y = (0.5 - compression) * travel * 0.64;
    car.wheels.forEach(({ pivot, spin }, i) => {
      pivot.position.y = car.cfg.radius + (s.suspensionCompression[i] - 0.5) * travel * 0.5;
      pivot.rotation.y = i < 2 ? -s.steerAngleRad : 0;
      spin.rotation.x = s.wheelSpinRad;
    });
    this.illuminate(headlights, brake, s.isNitroActive, time);
  }

  updateShowroomPose(pos: THREE.Vector3, yaw: number, headlights: boolean, time: number) {
    this.root.position.copy(pos);
    this.root.rotation.set(0, yaw, 0, 'YXZ');
    const car = this.car;
    if (!car) return;
    car.sprung.position.y = 0;
    for (const { pivot, spin } of car.wheels) {
      pivot.position.y = car.cfg.radius;
      pivot.rotation.y = pivot.position.z > 0 ? 0.22 : 0;
      spin.rotation.x = 0;
    }
    this.illuminate(headlights, false, false, time);
  }
}
