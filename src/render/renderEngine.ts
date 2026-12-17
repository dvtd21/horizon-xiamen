import type { Guidance, RouteGuide } from '../physics/routeGuide';
import { RacingLine } from './racingLine';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {
  CameraMode,
  TrackId,
  TrackSamplePoint,
  VehicleSpec,
  VehicleState,
  WeatherConfig
} from '../types/game';
import { setMaxAnisotropy } from './surfaces';
import { SkyAndOceanSystem } from './skyAndOcean';
import { XiamenWorldBuilder } from './xiamenWorld';
import { SupercarModel } from './supercarBuilder';
import { HorizonCameraRig, WeatherAndDrivingFX } from './effectsAndCamera';

export class HorizonRenderEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly antialias = new ShaderPass({
    ...FXAAShader,
    uniforms: {...FXAAShader.uniforms, boost:{value:0}},
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform vec2 resolution;
      uniform float boost;
      void main() {
        vec3 base = texture2D(tDiffuse,vUv).rgb;
        vec2 d = resolution * 0.66;
        vec3 a = texture2D(tDiffuse,vUv-d).rgb;
        vec3 b = texture2D(tDiffuse,vUv+d).rgb;
        vec3 c = texture2D(tDiffuse,vUv+vec2(d.x,-d.y)).rgb;
        vec3 e = texture2D(tDiffuse,vUv+vec2(-d.x,d.y)).rgb;
        vec3 luma = vec3(0.299,0.587,0.114);
        vec2 grad = vec2(dot(c+b-a-e,luma),dot(e+b-a-c,luma));
        float edge = dot(grad,grad);
        vec2 axis = vec2(-grad.y,grad.x)*inversesqrt(edge+0.001)*resolution*0.79;
        vec3 along = texture2D(tDiffuse,vUv-axis).rgb + texture2D(tDiffuse,vUv+axis).rgb;
        vec3 film = mix(base,0.5*along,0.55*smoothstep(0.008,0.26,edge));
        vec2 uv = vUv * 2.0 - 1.0;
        // Keep the car and the road ahead readable during a boost.
        if(boost>0.01) {
          vec2 delta=vUv-vec2(0.5,0.595);
          float edgeWeight=smoothstep(0.16,0.56,abs(delta.x)+0.25*abs(delta.y));
          vec3 streak=vec3(0.);
          for(int j=1;j<=5;j++) streak+=texture2D(tDiffuse,vUv-delta*float(j)*0.008*boost).rgb;
          film=mix(film,streak*0.2,edgeWeight*boost*0.68);
        }
        gl_FragColor = vec4(film * (1.0 - 0.16*smoothstep(0.25,2.0,dot(uv,uv))),1.0);
      }`
  });
  private readonly bloomPass: UnrealBloomPass;

  private readonly skyOcean: SkyAndOceanSystem;
  private readonly world: XiamenWorldBuilder;
  private readonly carModel: SupercarModel;
  private readonly fx: WeatherAndDrivingFX;
  private readonly racingLine = new RacingLine();
  private readonly cameraRig = new HorizonCameraRig();

  private currentWeather: WeatherConfig;
  private showroomStagePos = new THREE.Vector3(95, 3.8, -430);
  private showroomStageYaw = -2.35;
  private elapsed = 0;
  private tier = 3;
  private sampleTime = 0;
  private sampleFrames = 0;
  private fastWindows = 0;
  private maxTier = 3;
  private quality: 'auto' | 'fast' | 'high' = 'auto';

  setQuality(value: 'auto' | 'fast' | 'high') {
    if (this.quality === value) return;
    this.quality = value;
    this.maxTier = 3;
    this.tier = value === 'fast' ? 0 : value === 'high' ? 3 : 2;
    this.sampleFrames = this.fastWindows = this.sampleTime = 0;
    this.handleResize();
  }

  // Discrete budgets avoid reallocating GPU buffers in response to a single hitch.
  private adapt(dt: number) {
    if (this.quality !== 'auto' || dt <= 0 || dt > 0.08) return;
    this.sampleTime += dt;
    this.sampleFrames++;
    if (this.sampleTime < 1.25) return;
    const fps = this.sampleFrames / this.sampleTime;
    this.sampleTime = this.sampleFrames = 0;
    this.fastWindows = fps > 58 ? this.fastWindows + 1 : 0;
    if (fps < 47 && this.tier > 1) this.maxTier = this.tier-1;
    const next = fps < 47 ? Math.max(0, this.tier - (fps < 32 ? 2 : 1))
      : this.fastWindows >= 5 ? Math.min(this.maxTier,this.tier + 1) : this.tier;
    if (next === this.tier) return;
    this.fastWindows = 0;
    this.tier = next;
    this.handleResize();
  }

  private pixelRatio() {
    const pixels = window.innerWidth * window.innerHeight;
    const budget = [0.92,1.22,1.72,3.2][this.tier] * 1e6;
    return Math.min(this.quality==='high'?Math.max(1.2,window.devicePixelRatio):window.devicePixelRatio,1.5,Math.sqrt(budget / pixels),[0.94,1,1.12,1.5][this.tier]);
  }

  constructor(container: HTMLElement, initialVehicle: VehicleSpec, initialWeather: WeatherConfig) {
    this.currentWeather = initialWeather;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance'
    });
    setMaxAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));

    const ratio = this.pixelRatio();
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.25, 4800);
    this.scene.environmentIntensity = 0.78;

    this.skyOcean = new SkyAndOceanSystem(initialWeather);
    this.scene.add(this.skyOcean.group);

    this.world = new XiamenWorldBuilder();
    this.scene.add(this.world.root);

    this.carModel = new SupercarModel(initialVehicle);
    this.scene.add(this.carModel.root);

    this.fx = new WeatherAndDrivingFX();
    this.scene.add(this.fx.group);
    this.scene.add(this.racingLine.root);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      initialWeather.visuals.bloomStrength,
      0.3,
      1.25
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.composer.addPass(this.antialias);
    this.syncPixelSize();

    window.addEventListener('resize', this.handleResize);
  }

  private syncPixelSize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.antialias.uniforms.resolution.value.set(1 / size.x, 1 / size.y);
  }

  private handleResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const ratio = this.pixelRatio();
    this.renderer.setPixelRatio(ratio);
    this.renderer.domElement.dataset.quality = this.quality;
    this.composer.setPixelRatio(ratio);
    this.skyOcean.reflectionInterval = [1 / 15, 1 / 20, 1 / 25, 1 / 30][this.tier];
    this.bloomPass.enabled = this.tier >= 2;
    // WebGL2 4x MSAA for high quality. Automatic mode uses post-process AA.
    const samples = this.quality === 'high' ? 4 : 0;
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (target.samples !== samples) {
        target.dispose();
        target.samples = samples;
      }
    }
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.syncPixelSize();
  };

  loadTrack(trackId: TrackId, samples: TrackSamplePoint[], trackLengthMeters: number) {
    this.world.buildTrack(trackId, samples, trackLengthMeters);
    this.fx.clearSkidMarks();

    // Place Showroom car right on the open Yanwu sea-bridge curve (tree-free!),
    // framing XMU Jiannan Hall & Shimao Straits Twin Towers across the sunset bay!
    const frac = trackId === 'yanwu-coast' ? 0.175 : 0.08;
    const scenicIdx = Math.min(samples.length - 1, Math.floor(samples.length * frac));
    const scenic = samples[scenicIdx];
    this.showroomStagePos.set(scenic.position.x, scenic.position.y, scenic.position.z);
    this.showroomStageYaw = -2.42;
  }

  setVehicle(spec: VehicleSpec) {
    this.carModel.rebuild(spec);
  }

  setWeather(weather: WeatherConfig, immediate = false) {
    this.currentWeather = weather;
    this.skyOcean.setWeather(weather, immediate);
  }

  clearTrails() {
    this.fx.clearSkidMarks();
    this.racingLine.root.visible = false;
  }

  setGuidance(route: RouteGuide, nav: Guidance, visible: boolean) {
    if (!visible) {
      this.racingLine.root.visible = false;
      return;
    }
    this.racingLine.update(route, nav);
  }

  cycleCameraMode(): CameraMode {
    return this.cameraRig.cycleMode();
  }

  getCameraMode(): CameraMode {
    return this.cameraRig.getMode();
  }

  snapCameraToVehicle(state: VehicleState) {
    this.cameraRig.snapBehindCar(state, this.camera);
  }


  renderRaceFrame(
    dt: number,
    state: VehicleState,
    isBraking: boolean,
    onThunder?: (intensity: number) => void
  ) {
    this.adapt(dt);
    this.elapsed += dt;
    const focus = new THREE.Vector3(state.position.x, state.position.y, state.position.z);

    const inTunnel = state.currentZone === 'tunnel';
    const headlightsOn = this.currentWeather.visuals.headlightsOn || inTunnel;

    this.skyOcean.update(dt, this.elapsed, focus, this.scene, onThunder);
    this.carModel.updateFromPhysics(state, isBraking, headlightsOn, this.elapsed);
    this.world.update(
      this.elapsed,
      this.skyOcean.currentWetness,
      this.skyOcean.lightLevel,
      this.carModel.root,
      state.isGrounded
    );
    this.world.boost.value=this.carModel.boostLevel;
    this.antialias.uniforms.boost.value=this.carModel.boostLevel*Math.min(1,state.speedMs/42);
    this.cameraRig.updateRaceCamera(dt, state, this.camera);
    this.fx.update(
      dt,
      this.camera.position,
      state,
      inTunnel ? 0 : this.currentWeather.rainIntensity,
      this.skyOcean.currentWetness
    );

    const targetBloom = this.currentWeather.visuals.bloomStrength * 0.44 + (state.isNitroActive ? 0.16 : 0);
    this.bloomPass.strength = THREE.MathUtils.lerp(this.bloomPass.strength, targetBloom, 0.08);
    this.skyOcean.captureCoast(this.renderer, this.scene, this.camera, dt, [
      this.world.trackGroup,
      this.carModel.root,
      this.fx.group,
      this.racingLine.root
    ]);
    this.composer.render();
  }

  renderShowroomFrame(dt: number, orbitDelta = 0, onThunder?: (intensity: number) => void) {
    this.adapt(dt);
    this.elapsed += dt;
    const headlightsOn = this.currentWeather.visuals.headlightsOn;

    this.skyOcean.update(dt, this.elapsed, this.showroomStagePos, this.scene, onThunder);
    this.carModel.updateShowroomPose(this.showroomStagePos, this.showroomStageYaw, headlightsOn, this.elapsed);
    this.world.update(this.elapsed, this.skyOcean.currentWetness, this.skyOcean.lightLevel, this.carModel.root);
    this.world.boost.value=0;
    this.antialias.uniforms.boost.value=0;
    this.racingLine.root.visible=false;
    this.cameraRig.updateShowroomCamera(dt, this.showroomStagePos, this.camera, orbitDelta);
    this.fx.update(
      dt,
      this.camera.position,
      null,
      this.currentWeather.rainIntensity,
      this.skyOcean.currentWetness
    );

    this.bloomPass.strength = THREE.MathUtils.lerp(
      this.bloomPass.strength,
      this.currentWeather.visuals.bloomStrength * 0.42,
      0.08
    );
    this.skyOcean.captureCoast(this.renderer, this.scene, this.camera, dt, [
      this.world.trackGroup,
      this.carModel.root,
      this.fx.group,
      this.racingLine.root
    ]);
    this.composer.render();
  }
}
