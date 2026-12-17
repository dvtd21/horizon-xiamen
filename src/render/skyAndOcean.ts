import * as THREE from 'three';
import type { WeatherConfig } from '../types/game';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDirection;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDirection = worldPos.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uDay, uDusk, uClouds;
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDirection;
  uniform float uSunIntensity;
  uniform float uNightFactor;
  uniform float uStormFactor;
  uniform float uTime;
  uniform float uLightningFlash;

  varying vec3 vWorldDirection;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = mat2(1.61,1.23,-1.23,1.61)*p;
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDirection);
    float h = max(0.0, dir.y);
    vec3 sun = normalize(uSunDirection);
    float cosine = max(0.0, dot(dir, sun));
    float dusk = (1.0 - smoothstep(0.14, 0.48, sun.y)) * (1.0 - uStormFactor);
    float daylight = 1.0 - uNightFactor;
    float visibility = 1.0 - uStormFactor * 0.97;
    vec3 haze = mix(uHorizonColor, uSunColor * 1.35, dusk * pow(cosine, 6.0));
    vec3 col = mix(uTopColor, haze, exp(-h * 4.2));
    col += uSunColor * (0.25 * pow(cosine, 7.0) + 0.45 * pow(cosine, 60.0)) * visibility * daylight;

    // Align the photographic skies with the simulated sun.
    vec2 bearing = normalize(dir.xz + vec2(1e-6));
    vec2 key = normalize(sun.xz);
    float angle = atan(bearing.x*key.y-bearing.y*key.x, dot(bearing,key)) / 6.283185;
    float lat = asin(h) * 0.63662;
    vec3 blue = texture2D(uDay,vec2(angle+0.594,lat)).rgb;
    vec3 gold = texture2D(uDusk,vec2(angle+0.593,lat*1.14)).rgb;
    vec3 grey = texture2D(uClouds,vec2(angle+0.583+uTime*0.00035,lat)).rgb;
    vec3 sky = mix(blue*1.28, gold*vec3(1.45,0.96,0.75),dusk);
    sky = mix(sky,grey*vec3(0.22,0.26,0.34),uStormFactor);
    sky = mix(sky,blue*vec3(0.034,0.051,0.104),uNightFactor);
    col = mix(col,sky,(0.52+0.44*smoothstep(0.0,0.15,h))*smoothstep(0.0,0.025,h));
    float clouds = smoothstep(0.15,0.9,blue.r)*0.48 + uStormFactor*0.45;

    float radial = length(dir - sun);
    float disc = 1.0 - smoothstep(0.012,0.014,radial);
    col += uSunColor * visibility * (1.0 - clouds * 0.88)
         * (disc * mix(18.0,1.5,uNightFactor) + daylight * (3.1 * exp(-radial * 22.0) + 0.52 * exp(-radial*4.0)));
    if (uNightFactor > 0.01 && dir.y > 0.04) {
      vec2 stars = dir.xz / (0.5 + h) * 240.0;
      float seed = hash21(floor(stars));
      float point = 1.0 - smoothstep(0.0,0.32,length(fract(stars) - 0.5));
      col += vec3(point * step(0.992,seed) * uNightFactor * (1.0-clouds) * (0.64+0.3*sin(seed*253.0+uTime)));
    }
    // Distant islands recede into the marine layer, continuous across azimuth zero.
    if (h < 0.13) {
      float farRidge = 0.084 * fbm(dir.xz * 6.0) - 0.02;
      float nearRidge = 0.063 * fbm(dir.xz * 12.0 + 18.0) - 0.028;
      vec3 ridge = mix(vec3(0.085,0.145,0.21),vec3(0.005,0.009,0.02),uNightFactor);
      col = mix(col, ridge, (1.0-smoothstep(farRidge-0.0015,farRidge+0.0015,h))*0.38);
      col = mix(col, ridge, (1.0-smoothstep(nearRidge-0.001,nearRidge+0.001,h))*0.48);
    }
    col += vec3(0.75,0.86,1.0) * uLightningFlash * (0.5+clouds);
    col = mix(col, vec3(0.036,0.047,0.058) * (daylight+0.12), smoothstep(0.0,0.17,-dir.y));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uStormFactor;

  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vWaveHeight;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    float amp = mix(0.17, 0.77, uStormFactor);
    float w1 = sin(worldPos.x * 0.045 + uTime * 1.45) * cos(worldPos.z * 0.038 + uTime * 1.15);
    float w2 = sin((worldPos.x * 0.09 - worldPos.z * 0.07) + uTime * 2.2) * 0.5;
    float w3 = cos(worldPos.z * 0.16 + uTime * 2.9) * 0.25;
    float h = (w1 + w2 + w3) * amp;
    worldPos.y += h;
    vWaveHeight = h;
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

// A mip-filtered pair of wind ripples keeps the reflected skyline stable
// at grazing angles without adding another high-frequency wave loop.
function windRipples() {
  const data = new Uint8Array(256 * 256 * 2);
  let seed = 4813;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const map = new THREE.DataTexture(data, 256, 256, THREE.RGFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDirection;
  uniform float uSunIntensity;
  uniform float uStormFactor;
  uniform float uLightningFlash;

  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vWaveHeight;

  uniform mat4 uReflectionMatrix;
  uniform sampler2D uReflection;
  uniform sampler2D uRipples;

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float dist = length(cameraPosition - vWorldPos);
    // Directional wave packets with distance filtering to avoid sparkling at the horizon.
    vec2 p = vWorldPos.xz;
    float t = uTime;
    vec2 slopes = vec2(0.0);
    for(int i=0;i<5;i++) {
      float k = float(i);
      vec2 dir = vec2(cos(k * 2.43), sin(k * 2.43));
      float f = 0.56 * exp2(k*0.84);
      float phase = dot(p,dir)*f + t*sqrt(9.81*f);
      float weight = 1.0 - smoothstep(0.8, 3.0, fwidth(phase));
      slopes += dir * cos(phase) * weight / (1.0 + k*0.23);
      p += dir * (0.16 / f) * sin(phase);
    }
    slopes *= mix(0.037,0.105,uStormFactor);
    vec2 wind = texture2D(uRipples,p * vec2(.009,.023)+vec2(.005,.008)*t).rg - .5;
    vec2 chop = texture2D(uRipples,p.yx * vec2(.048,.026)-vec2(.013,.006)*t).rg - .5;
    slopes += (wind + chop * .65) * mix(.13,.22,uStormFactor);
    vec3 N = normalize(vec3(slopes.x,1.0,slopes.y));
    vec4 reflected = uReflectionMatrix * vec4(vWorldPos.x,0.0,vWorldPos.z,1.0);
    vec2 uv = 0.5 + 0.5 * reflected.xy / max(reflected.w,0.001);
    uv += slopes * vec2(0.095,0.24) * (1.0 - 0.86*smoothstep(40.,230.,dist));
    vec2 edge = smoothstep(vec2(.0),vec2(.033),min(uv,1.-uv));
    vec3 reflection = mix(uSkyHorizonColor,texture2D(uReflection,uv).rgb,edge.x*edge.y);
    float fresnel = 0.10 + 0.74 * pow(1.0-max(dot(N,V),0.0),3.6);
    float shoal = 1.0-smoothstep(15.0,340.0,dist);
    vec3 base = mix(uDeepColor, uShallowColor, shoal * (0.75+0.20*vWaveHeight));
    vec3 water = mix(base, reflection * vec3(0.79,0.89,0.97), fresnel);
    vec3 halfway = normalize(normalize(uSunDirection)+V);
    float shine = max(dot(N,halfway),0.0);
    water += uSunColor * uSunIntensity * (1.0-uStormFactor*0.92)
           * (0.12*pow(shine,110.0) + 2.9*pow(shine,1750.0));
    water += vec3(0.48,0.57,0.67) * smoothstep(0.58,1.1,vWaveHeight) * uStormFactor;
    water += uLightningFlash * vec3(0.2,0.24,0.3);
    gl_FragColor = vec4(mix(water, uSkyHorizonColor, 0.63*smoothstep(260.0,1900.0,dist)),1.0);
  }
`;

export class SkyAndOceanSystem {
  readonly group = new THREE.Group();
  readonly sunLight: THREE.DirectionalLight;
  readonly ambientLight: THREE.HemisphereLight;
  readonly fillLight: THREE.DirectionalLight;

  private readonly skyUniforms: {
    uDay: { value: THREE.Texture };
    uDusk: { value: THREE.Texture };
    uClouds: { value: THREE.Texture };
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunDirection: { value: THREE.Vector3 };
    uSunIntensity: { value: number };
    uNightFactor: { value: number };
    uStormFactor: { value: number };
    uTime: { value: number };
    uLightningFlash: { value: number };
  };

  private readonly mirror = new THREE.PerspectiveCamera();
  private readonly reflection = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType });
  private readonly probe = new THREE.CubeCamera(0.5, 4500,
    new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }));
  private captureDelay = 0;
  private reflectionTime = 0;
  reflectionInterval = 1 / 30;

  private readonly oceanUniforms: {
    uReflectionMatrix: { value: THREE.Matrix4 };
    uReflection: { value: THREE.Texture };
    uRipples: { value: THREE.Texture };
    uTime: { value: number };
    uDeepColor: { value: THREE.Color };
    uShallowColor: { value: THREE.Color };
    uSkyHorizonColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunDirection: { value: THREE.Vector3 };
    uSunIntensity: { value: number };
    uStormFactor: { value: number };
    uLightningFlash: { value: number };
  };

  private readonly skyMesh: THREE.Mesh;
  private readonly oceanMesh: THREE.Mesh;

  private targetWeather: WeatherConfig;
  private currentTop = new THREE.Color();
  private currentHorizon = new THREE.Color();
  private currentSun = new THREE.Color();
  private currentAmbient = new THREE.Color();
  private currentDeep = new THREE.Color();
  private currentShallow = new THREE.Color();
  private currentFog = new THREE.Color();

  private currentSunIntensity = 3.0;
  private currentAmbientIntensity = 0.8;
  private currentFogDensity = 0.0007;
  private currentElevation = 12;
  private currentAzimuth = 220;
  private currentNightFactor = 0;
  private currentStormFactor = 0;

  get lightLevel() {
    const twilight = 1 - THREE.MathUtils.smoothstep(this.currentElevation, 4, 12);
    return Math.max(this.currentNightFactor, 0.38*this.currentStormFactor, 0.34*twilight);
  }

  private lightningTimer = 4.5;
  public lightningFlash = 0;
  public currentWetness = 0.15;

  constructor(initialWeather: WeatherConfig) {
    this.targetWeather = initialWeather;
    this.snapToWeather(initialWeather);

    const sunDir = this.computeSunDirection(this.currentElevation, this.currentAzimuth);

    const sky = (file: string) => {
      const texture = new THREE.TextureLoader().load(`/coast/${file}.jpg`, () => {
        if (this.captureDelay < 0) this.captureDelay = 0.15;
      });
      texture.wrapS = THREE.RepeatWrapping;
      texture.colorSpace = THREE.SRGBColorSpace;
      return { value: texture };
    };
    this.skyUniforms = {
      uDay: sky('day'), uDusk: sky('sunset'), uClouds: sky('overcast'),
      uTopColor: { value: this.currentTop.clone() },
      uHorizonColor: { value: this.currentHorizon.clone() },
      uSunColor: { value: this.currentSun.clone() },
      uSunDirection: { value: sunDir.clone() },
      uSunIntensity: { value: this.currentSunIntensity },
      uNightFactor: { value: this.currentNightFactor },
      uStormFactor: { value: this.currentStormFactor },
      uTime: { value: 0 },
      uLightningFlash: { value: 0 }
    };

    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(3200, 40, 24), skyMat);
    this.skyMesh.renderOrder = 20;
    this.group.add(this.skyMesh);

    this.oceanUniforms = {
      uReflectionMatrix: { value: new THREE.Matrix4() },
      uReflection: { value: this.reflection.texture },
      uRipples: { value: windRipples() },
      uTime: { value: 0 },
      uDeepColor: { value: this.currentDeep.clone() },
      uShallowColor: { value: this.currentShallow.clone() },
      uSkyHorizonColor: { value: this.currentHorizon.clone() },
      uSunColor: { value: this.currentSun.clone() },
      uSunDirection: { value: sunDir.clone() },
      uSunIntensity: { value: this.currentSunIntensity },
      uStormFactor: { value: this.currentStormFactor },
      uLightningFlash: { value: 0 }
    };

    const oceanGeo = new THREE.PlaneGeometry(3200, 3200, 108, 108);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
      uniforms: this.oceanUniforms
    });
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.position.set(150, 0, -100);
    this.oceanMesh.renderOrder = 19;
    this.group.add(this.oceanMesh);

    this.sunLight = new THREE.DirectionalLight(this.currentSun, this.currentSunIntensity);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00012;
    this.sunLight.shadow.normalBias = 0.025;
    this.group.add(this.sunLight);
    this.group.add(this.sunLight.target);

    this.ambientLight = new THREE.HemisphereLight(this.currentAmbient, new THREE.Color('#1e293b'), this.currentAmbientIntensity);
    this.group.add(this.ambientLight);

    this.fillLight = new THREE.DirectionalLight(new THREE.Color('#7dd3fc'), 0.45);
    this.fillLight.position.set(-120, 90, 140);
    this.group.add(this.fillLight, this.fillLight.target);
  }

  private snapToWeather(w: WeatherConfig) {
    this.currentTop.set(w.visuals.skyTopColor);
    this.currentHorizon.set(w.visuals.skyHorizonColor);
    this.currentSun.set(w.visuals.sunColor);
    this.currentAmbient.set(w.visuals.ambientColor);
    this.currentDeep.set(w.visuals.waterDeepColor);
    this.currentShallow.set(w.visuals.waterShallowColor);
    this.currentFog.set(w.visuals.fogColor);
    this.currentSunIntensity = w.visuals.sunIntensity;
    this.currentAmbientIntensity = w.visuals.ambientIntensity;
    this.currentFogDensity = w.visuals.fogDensity;
    this.currentElevation = w.visuals.sunElevationDeg;
    this.currentAzimuth = w.visuals.sunAzimuthDeg;
    this.currentNightFactor = w.id === 'night' ? 1 : 0;
    this.currentStormFactor = w.id === 'storm' ? 1 : 0;
    this.currentWetness = w.roadWetness;
  }

  setWeather(weather: WeatherConfig, immediate = false) {
    if (immediate || weather.id !== this.targetWeather.id) this.captureDelay = immediate ? 0 : 1.25;
    this.targetWeather = weather;
    if (immediate) {
      this.snapToWeather(weather);
    }
  }

  // Render the sky and coastline from below sea level. Separate the distant
  // scenery from the race objects so their draw cost is paid only once.
  captureCoast(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera,
    dt: number, foreground: THREE.Object3D[]) {
    this.reflectionTime += dt;
    if (this.captureDelay < 0 && this.reflectionTime < this.reflectionInterval) return;
    this.reflectionTime = 0;
    const mirror = this.mirror;
    mirror.position.copy(camera.position);
    mirror.position.y *= -1;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    direction.y *= -1;
    mirror.lookAt(direction.add(mirror.position));
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.updateMatrixWorld();
    this.oceanUniforms.uReflectionMatrix.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);

    const target = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    const visibility = foreground.map(o => o.visible);
    foreground.forEach(o => { o.visible = false; });
    renderer.shadowMap.autoUpdate = false;
    this.oceanMesh.visible = false;
    try {
      if (this.captureDelay >= 0) {
        this.captureDelay -= dt;
        if (this.captureDelay <= 0) {
          // Refresh the car's IBL only once per weather transition.
          this.captureDelay = -1;
          this.probe.position.copy(camera.position);
          scene.environment = null;
          this.probe.update(renderer, scene);
          scene.environment = this.probe.renderTarget.texture;
        }
      }
      renderer.setRenderTarget(this.reflection);
      renderer.render(scene, mirror);
    } finally {
      renderer.setRenderTarget(target);
      renderer.shadowMap.autoUpdate = shadows;
      this.oceanMesh.visible = true;
      foreground.forEach((o,i) => { o.visible = visibility[i]; });
    }
  }

  private computeSunDirection(elevationDeg: number, azimuthDeg: number): THREE.Vector3 {
    const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
    const theta = THREE.MathUtils.degToRad(azimuthDeg);
    return new THREE.Vector3().setFromSphericalCoords(1, phi, theta).normalize();
  }

  update(
    dt: number,
    elapsed: number,
    focusPosition: THREE.Vector3,
    scene: THREE.Scene,
    onThunder?: (intensity: number) => void
  ) {
    const w = this.targetWeather;
    const blend = 1 - Math.exp(-dt * 2.4);

    this.currentTop.lerp(new THREE.Color(w.visuals.skyTopColor), blend);
    this.currentHorizon.lerp(new THREE.Color(w.visuals.skyHorizonColor), blend);
    this.currentSun.lerp(new THREE.Color(w.visuals.sunColor), blend);
    this.currentAmbient.lerp(new THREE.Color(w.visuals.ambientColor), blend);
    this.currentDeep.lerp(new THREE.Color(w.visuals.waterDeepColor), blend);
    this.currentShallow.lerp(new THREE.Color(w.visuals.waterShallowColor), blend);
    this.currentFog.lerp(new THREE.Color(w.visuals.fogColor), blend);

    this.currentSunIntensity = THREE.MathUtils.lerp(this.currentSunIntensity, w.visuals.sunIntensity, blend);
    this.currentAmbientIntensity = THREE.MathUtils.lerp(this.currentAmbientIntensity, w.visuals.ambientIntensity, blend);
    this.currentFogDensity = THREE.MathUtils.lerp(this.currentFogDensity, w.visuals.fogDensity, blend);
    this.currentElevation = THREE.MathUtils.lerp(this.currentElevation, w.visuals.sunElevationDeg, blend);
    this.currentAzimuth += (THREE.MathUtils.euclideanModulo(w.visuals.sunAzimuthDeg - this.currentAzimuth + 180, 360) - 180) * blend;
    this.currentNightFactor = THREE.MathUtils.lerp(this.currentNightFactor, w.id === 'night' ? 1 : 0, blend);
    this.currentStormFactor = THREE.MathUtils.lerp(this.currentStormFactor, w.id === 'storm' ? 1 : 0, blend);
    this.currentWetness = THREE.MathUtils.lerp(this.currentWetness, w.roadWetness, blend);

    // Storm lightning simulation
    if (w.lightningIntensity > 0.1) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 3.2 + Math.random() * 5.2;
        onThunder?.(0.75 + Math.random() * 0.25);
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.2);

    const sunDir = this.computeSunDirection(this.currentElevation, this.currentAzimuth);

    this.skyUniforms.uTime.value = elapsed;
    this.skyUniforms.uTopColor.value.copy(this.currentTop);
    this.skyUniforms.uHorizonColor.value.copy(this.currentHorizon);
    this.skyUniforms.uSunColor.value.copy(this.currentSun);
    this.skyUniforms.uSunDirection.value.copy(sunDir);
    this.skyUniforms.uSunIntensity.value = this.currentSunIntensity;
    this.skyUniforms.uNightFactor.value = this.currentNightFactor;
    this.skyUniforms.uStormFactor.value = this.currentStormFactor;
    this.skyUniforms.uLightningFlash.value = this.lightningFlash;

    this.oceanUniforms.uTime.value = elapsed;
    this.oceanUniforms.uDeepColor.value.copy(this.currentDeep);
    this.oceanUniforms.uShallowColor.value.copy(this.currentShallow);
    this.oceanUniforms.uSkyHorizonColor.value.copy(this.currentHorizon);
    this.oceanUniforms.uSunColor.value.copy(this.currentSun);
    this.oceanUniforms.uSunDirection.value.copy(sunDir);
    this.oceanUniforms.uSunIntensity.value = this.currentSunIntensity;
    this.oceanUniforms.uStormFactor.value = this.currentStormFactor;
    this.oceanUniforms.uLightningFlash.value = this.lightningFlash;

    this.skyMesh.position.set(focusPosition.x, 0, focusPosition.z);

    // Follow player for crisp shadow cascade
    this.sunLight.color.copy(this.currentSun);
    this.sunLight.intensity = this.currentSunIntensity + this.lightningFlash * 3.5;
    this.sunLight.position.copy(focusPosition).addScaledVector(sunDir, 180);
    this.sunLight.target.position.copy(focusPosition);
    this.sunLight.target.updateMatrixWorld();

    this.fillLight.intensity = 0.48 * this.currentAmbientIntensity + 1.5 * this.currentNightFactor;
    this.fillLight.position.copy(focusPosition).add(new THREE.Vector3(-12,11,-7));
    this.fillLight.target.position.copy(focusPosition);
    this.fillLight.target.updateMatrixWorld();
    this.ambientLight.color.copy(this.currentAmbient);
    this.ambientLight.intensity = this.currentAmbientIntensity + this.lightningFlash * 0.9;

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(this.currentFog);
      scene.fog.density = this.currentFogDensity;
    } else {
      scene.fog = new THREE.FogExp2(this.currentFog.getHex(), this.currentFogDensity);
    }
  }
}
