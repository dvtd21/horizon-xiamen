import { RailSparks } from './contactEffects';
import * as THREE from 'three';
import type { CameraMode, VehicleState } from '../types/game';

interface SmokeParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;

}

export class WeatherAndDrivingFX {
  readonly group = new THREE.Group();

  // Rain streaks
  private readonly sparks = new RailSparks();
  private readonly rainGeo: THREE.BufferGeometry;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly rainLines: THREE.LineSegments;
  private readonly rainCount = 1800;
  private readonly rainSeeds: Float32Array;

  // Drift tire smoke & nitro sparks pool
  private readonly smokePool: SmokeParticle[] = [];
  private smokeCursor = 0;
  private smokeEmitAccum = 0;

  // Persistent asphalt skid marks
  private readonly skidMarks: THREE.InstancedMesh;
  private readonly skidPose = new THREE.Object3D();
  private skidCursor = 0;
  private lastRearLeft: THREE.Vector3 | null = null;
  private lastRearRight: THREE.Vector3 | null = null;
  private readonly skidMat: THREE.MeshBasicMaterial;

  constructor() {
    this.group.add(this.sparks.lines);
    // 1. 3D Rain LineSegments box around camera
    this.rainSeeds = new Float32Array(this.rainCount * 3);
    const positions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainSeeds[i * 3] = (Math.random() - 0.5) * 90;
      this.rainSeeds[i * 3 + 1] = Math.random() * 38;
      this.rainSeeds[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);

    // 2. Drift smoke / water spray puff pool
    const puffGeo = new THREE.SphereGeometry(0.32, 7, 6);
    for (let i = 0; i < 110; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#e2e8f0',
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.smokePool.push({
        mesh,
        velocity: new THREE.Vector3(),
        age: 99,
        maxAge: 1,

      });
    }

    // 3. Skid marks pool on asphalt
    this.skidMat = new THREE.MeshBasicMaterial({
      color: '#090b0e',
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const skidGeo = new THREE.PlaneGeometry(0.28, 1.0);
    skidGeo.rotateX(-Math.PI / 2);
    this.skidMarks = new THREE.InstancedMesh(skidGeo,this.skidMat,240);
    this.skidMarks.count=0;
    this.skidMarks.frustumCulled=false;
    this.skidMarks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.skidMarks);
  }

  clearSkidMarks() {
    this.skidMarks.count=0;
    this.skidCursor=0;
    this.sparks.reset();
    for (const puff of this.smokePool) puff.mesh.visible=false;
    this.lastRearLeft = null;
    this.lastRearRight = null;
  }

  update(
    dt: number,
    cameraPos: THREE.Vector3,
    state: VehicleState | null,
    rainIntensity: number,
    roadWetness: number
  ) {
    this.sparks.update(dt,state);
    // A. Update 3D Rain around active camera
    this.rainMat.opacity = THREE.MathUtils.lerp(this.rainMat.opacity, rainIntensity * 0.48, 1 - Math.exp(-dt * 5));
    this.rainLines.visible = this.rainMat.opacity > 0.015;
    if (this.rainLines.visible) {
      const posAttr = this.rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const fallSpeed = 36 * dt;
      for (let i = 0; i < this.rainCount; i++) {
        let rx = this.rainSeeds[i * 3];
        let ry = this.rainSeeds[i * 3 + 1] - fallSpeed;
        let rz = this.rainSeeds[i * 3 + 2] - 4.5 * dt;
        if (ry < -4) {
          ry += 38;
          rx = (Math.random() - 0.5) * 90;
          rz = (Math.random() - 0.5) * 90;
        }
        this.rainSeeds[i * 3] = rx;
        this.rainSeeds[i * 3 + 1] = ry;
        this.rainSeeds[i * 3 + 2] = rz;

        const wx = cameraPos.x + rx;
        const wy = cameraPos.y + ry - 8;
        const wz = cameraPos.z + rz;

        const idx = i * 6;
        arr[idx] = wx;
        arr[idx + 1] = wy;
        arr[idx + 2] = wz;
        arr[idx + 3] = wx + 0.14;
        arr[idx + 4] = wy + 1.45;
        arr[idx + 5] = wz + 0.22;
      }
      posAttr.needsUpdate = true;
    }

    // B. Drift Smoke / Wet Tire Mist & Skid Marks
    if (state) {
      const sin = Math.sin(state.heading);
      const cos = Math.cos(state.heading);
      // Rear axle offsets: rear = -1.35m along forward (sin, cos), left/right = ±0.86m along (-cos, sin)
      const rearCenterX = state.position.x - sin * 1.35;
      const rearCenterZ = state.position.z - cos * 1.35;
      const rightX = -cos;
      const rightZ = sin;

      const rlPos = new THREE.Vector3(
        rearCenterX - rightX * 0.86,
        state.position.y + 0.06,
        rearCenterZ - rightZ * 0.86
      );
      const rrPos = new THREE.Vector3(
        rearCenterX + rightX * 0.86,
        state.position.y + 0.06,
        rearCenterZ + rightZ * 0.86
      );

      const wetSpray = roadWetness > 0.5 && state.isGrounded && state.speedKmh > 65;
      if (state.isDrifting || wetSpray) {
        this.smokeEmitAccum += dt * (state.isDrifting ? 46 : 24);
        while (this.smokeEmitAccum >= 1) {
          this.smokeEmitAccum -= 1;
          this.spawnPuff(rlPos, state, roadWetness);
          this.spawnPuff(rrPos, state, roadWetness);
        }
      }

      if (state.isDrifting && state.isGrounded) {
        if (this.lastRearLeft && this.lastRearRight) {
          const dist = rlPos.distanceTo(this.lastRearLeft);
          if (dist > 0.45 && dist < 4.5) {
            this.placeSkidSegment(this.lastRearLeft, rlPos);
            this.placeSkidSegment(this.lastRearRight, rrPos);
            this.lastRearLeft.copy(rlPos);
            this.lastRearRight.copy(rrPos);
          } else if (dist >= 4.5) {
            this.lastRearLeft.copy(rlPos);
            this.lastRearRight.copy(rrPos);
          }
        } else {
          this.lastRearLeft = rlPos.clone();
          this.lastRearRight = rrPos.clone();
        }
      } else {
        this.lastRearLeft = null;
        this.lastRearRight = null;
      }
    }

    // Update active puffs
    for (const p of this.smokePool) {
      if (!p.mesh.visible) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.mesh.visible = false;
        continue;
      }
      const u = p.age / p.maxAge;
      p.mesh.position.addScaledVector(p.velocity, dt);
      const s = 0.32 + u * 1.15;
      p.mesh.scale.setScalar(s);
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.16 * (1 - u) * (1 - u);
    }
  }

  private spawnPuff(origin: THREE.Vector3, state: VehicleState, wetness: number) {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;
    p.mesh.visible = true;
    p.mesh.position.set(
      origin.x + (Math.random() - 0.5) * 0.25,
      origin.y + 0.14,
      origin.z + (Math.random() - 0.5) * 0.25
    );
    p.velocity.set(
      state.velocity.x * 0.18 + (Math.random() - 0.5) * 1.4,
      0.85 + Math.random() * 1.1,
      state.velocity.z * 0.18 + (Math.random() - 0.5) * 1.4
    );
    p.age = 0;
    p.maxAge = 0.62;
    const mat = p.mesh.material as THREE.MeshBasicMaterial;
    if (wetness > 0.5) {
      mat.color.set('#cbd5e1');
    } else {
      mat.color.set('#f8fafc');
    }
  }

  private placeSkidSegment(from: THREE.Vector3, to: THREE.Vector3) {
    const mesh = this.skidPose;
    const midX = (from.x + to.x) * 0.5;
    const midY = (from.y + to.y) * 0.5;
    const midZ = (from.z + to.z) * 0.5;
    const len = from.distanceTo(to);
    mesh.position.set(midX, midY, midZ);
    mesh.rotation.set(0, Math.atan2(to.x - from.x, to.z - from.z), 0);
    mesh.scale.set(1, 1, len * 1.08);
    mesh.updateMatrix();
    const marks = this.skidMarks;
    marks.setMatrixAt(this.skidCursor,mesh.matrix);
    marks.instanceMatrix.needsUpdate=true;
    this.skidCursor=(this.skidCursor+1)%marks.instanceMatrix.count;
    marks.count=Math.min(marks.count+1, marks.instanceMatrix.count);
  }
}

export class HorizonCameraRig {
  private readonly currentPos = new THREE.Vector3(0, 6, 10);
  private readonly currentLook = new THREE.Vector3(0, 3, 0);
  private readonly previousCar = new THREE.Vector3();
  private kick = 0;
  private kickRate = 0;
  private previousHit = 0;
  private smoothedYaw = Math.PI;
  private showroomAngle = -0.16;
  private showroomTime = 0;
  private mode: CameraMode = 'chase';

  getMode(): CameraMode {
    return this.mode;
  }

  cycleMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'cinematic', 'hood'];
    this.mode = order[(order.indexOf(this.mode) + 1) % order.length];
    return this.mode;
  }

  snapBehindCar(state: VehicleState, camera: THREE.PerspectiveCamera) {
    this.kick=this.kickRate=this.previousHit=0;
    this.previousCar.copy(state.position);
    this.smoothedYaw = state.heading;
    const sin = Math.sin(state.heading);
    const cos = Math.cos(state.heading);
    this.currentPos.set(state.position.x - sin * 6.5, state.position.y + 2.3, state.position.z - cos * 6.5);
    this.currentLook.set(state.position.x + sin * 6.0, state.position.y + 1.0, state.position.z + cos * 6.0);
    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }

  updateRaceCamera(dt: number, state: VehicleState, camera: THREE.PerspectiveCamera) {
    // Carry the rig along with the car. Smoothing absolute world positions
    // used to add several metres of unintended zoom-out at racing speed.
    const movement = new THREE.Vector3().copy(state.position).sub(this.previousCar);
    this.currentPos.add(movement);
    this.currentLook.add(movement);
    this.previousCar.copy(state.position);
    if (this.mode === 'hood') {
      const sin = Math.sin(state.heading);
      const cos = Math.cos(state.heading);
      camera.position.set(
        state.position.x + sin * 0.42,
        state.position.y + 1.16,
        state.position.z + cos * 0.42
      );
      camera.lookAt(
        state.position.x + sin * 28,
        state.position.y + 1.05 + Math.sin(state.pitch) * 18,
        state.position.z + cos * 28
      );
      const targetFov = 64 + Math.min(14, state.speedKmh * 0.042) + (state.isNitroActive ? 6 : 0);
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-dt * 8));
      camera.updateProjectionMatrix();
      return;
    }

    // Horizon elastic chase yaw: blends car heading with velocity travel angle so drifts showcase side profile!
    const travelYaw =
      state.speedMs > 2.5 ? Math.atan2(state.velocity.x, state.velocity.z) : state.heading;
    const desiredYaw = state.isDrifting
      ? state.heading + Math.atan2(Math.sin(travelYaw - state.heading), Math.cos(travelYaw - state.heading)) * 0.58
      : travelYaw;

    const yawDiff = Math.atan2(Math.sin(desiredYaw - this.smoothedYaw), Math.cos(desiredYaw - this.smoothedYaw));
    this.smoothedYaw += yawDiff * (1 - Math.exp(-dt * (this.mode === 'cinematic' ? 4.8 : 7.2)));

    const sin = Math.sin(this.smoothedYaw);
    const cos = Math.cos(this.smoothedYaw);

    const baseDist = this.mode === 'cinematic' ? 8.6 : 6.15;
    const speedPullback = Math.min(1.05, state.speedKmh * 0.0032) + (state.isNitroActive ? 0.55 : 0);
    const dist = baseDist + speedPullback;
    const height = (this.mode === 'cinematic' ? 2.95 : 2.18) + Math.max(0, -state.pitch) * 2.2;

    // Damped lateral camera response aligned with the struck rail.
    const delta = Math.max(0,state.wallHitIntensity-this.previousHit);
    this.previousHit = state.wallHitIntensity;
    this.kickRate += Math.sign(state.lateralOffset)*delta*7.5;
    this.kickRate -= (this.kick*288+this.kickRate*18)*dt;
    this.kick = THREE.MathUtils.clamp(this.kick+this.kickRate*dt,-0.29,0.29);
    const shake = this.kick;

    const targetPos = new THREE.Vector3(
      state.position.x - sin * dist - cos * shake,
      Math.max(state.position.y + 1.05, state.position.y + height + shake * 0.5),
      state.position.z - cos * dist + sin * shake
    );

    const noseSin = Math.sin(state.heading);
    const noseCos = Math.cos(state.heading);
    const targetLook = new THREE.Vector3(
      state.position.x + noseSin * 4.8,
      state.position.y + 0.98 + Math.sin(state.pitch) * 3.2,
      state.position.z + noseCos * 4.8
    );

    this.currentPos.lerp(targetPos, 1 - Math.exp(-dt * 14));
    this.currentLook.lerp(targetLook, 1 - Math.exp(-dt * 18));

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
    camera.rotateZ(shake*0.16);

    const targetFov =
      (this.mode === 'cinematic' ? 54 : 58) +
      Math.min(12, state.speedKmh * 0.038) +
      (state.isNitroActive ? 6.5 : 0);
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-dt * 6.5));
    camera.updateProjectionMatrix();
  }

  /**
   * Scenic Forza Horizon Garage Showroom turntable camera framing the supercar,
   * Yanwu Ocean Coast, XMU campus and Shimao Twin Towers!
   */
  updateShowroomCamera(dt: number, carPos: THREE.Vector3, camera: THREE.PerspectiveCamera, userOrbitDelta = 0) {
    this.showroomTime += dt;
    this.showroomAngle += userOrbitDelta;
    const orbit = this.showroomAngle + Math.sin(this.showroomTime * 0.16) * 0.06;
    const radius = Math.max(6.4, 11.2 / Math.max(1.2, camera.aspect));
    const camX = carPos.x + Math.sin(orbit) * radius;
    const camZ = carPos.z + Math.cos(orbit) * radius;
    const camY = carPos.y + 1.42 + Math.sin(this.showroomTime * 0.25) * 0.08;
    camera.position.set(camX, camY, camZ);
    camera.lookAt(carPos.x, carPos.y + 1.05, carPos.z);
    camera.fov = 44;
    camera.updateProjectionMatrix();
  }
}
