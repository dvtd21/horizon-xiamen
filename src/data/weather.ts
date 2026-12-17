import type { WeatherConfig, WeatherId } from '../types/game';

export const WEATHER_CONFIGS: Record<WeatherId, WeatherConfig> = {
  sunny: {
    id: 'sunny',
    name: '晴空碧海',
    subtitle: '高饱和鹭岛盛夏 · 干地满抓地力',
    gripMultiplier: 1.0,
    dragMultiplier: 1.0,
    windLateralForce: 0.15,
    roadWetness: 0.05,
    rainIntensity: 0,
    lightningIntensity: 0,
    visuals: {
      skyTopColor: '#0e63c7',
      skyHorizonColor: '#8ad8ff',
      fogColor: '#9adbf8',
      fogDensity: 0.00055,
      sunColor: '#fff5dc',
      sunIntensity: 3.0,
      sunElevationDeg: 44,
      sunAzimuthDeg: 135,
      ambientColor: '#a6d8ff',
      ambientIntensity: 0.9,
      waterDeepColor: '#004c7a',
      waterShallowColor: '#14b8a6',
      bloomStrength: 0.35,
      headlightsOn: false
    }
  },
  sunset: {
    id: 'sunset',
    name: '橘子海日落',
    subtitle: '厦大白城粉橘晚霞 · 碎金海面反光',
    gripMultiplier: 0.97,
    dragMultiplier: 1.0,
    windLateralForce: 0.3,
    roadWetness: 0.15,
    rainIntensity: 0,
    lightningIntensity: 0,
    visuals: {
      skyTopColor: '#2c1e58',
      skyHorizonColor: '#ff7b47',
      fogColor: '#f58b60',
      fogDensity: 0.0008,
      sunColor: '#ffae52',
      sunIntensity: 3.4,
      sunElevationDeg: 9,
      sunAzimuthDeg: 220,
      ambientColor: '#ff9a76',
      ambientIntensity: 0.78,
      waterDeepColor: '#1a274c',
      waterShallowColor: '#e97451',
      bloomStrength: 0.65,
      headlightsOn: true
    }
  },
  storm: {
    id: 'storm',
    name: '热带骤雨',
    subtitle: '台风外围雷暴 · 湿滑镜面 · 抓地力 -28%',
    gripMultiplier: 0.72,
    dragMultiplier: 1.08,
    windLateralForce: 1.15,
    roadWetness: 0.92,
    rainIntensity: 1.0,
    lightningIntensity: 0.85,
    visuals: {
      skyTopColor: '#111927',
      skyHorizonColor: '#314259',
      fogColor: '#27364a',
      fogDensity: 0.0016,
      sunColor: '#9ab7d9',
      sunIntensity: 1.1,
      sunElevationDeg: 25,
      sunAzimuthDeg: 160,
      ambientColor: '#56708f',
      ambientIntensity: 0.62,
      waterDeepColor: '#091521',
      waterShallowColor: '#1c3b4d',
      bloomStrength: 0.85,
      headlightsOn: true
    }
  },
  night: {
    id: 'night',
    name: '霓虹星夜',
    subtitle: '演武大桥夜景灯光 · 双子塔霓虹辉光',
    gripMultiplier: 0.92,
    dragMultiplier: 1.0,
    windLateralForce: 0.25,
    roadWetness: 0.35,
    rainIntensity: 0,
    lightningIntensity: 0,
    visuals: {
      skyTopColor: '#040814',
      skyHorizonColor: '#122244',
      fogColor: '#0c1833',
      fogDensity: 0.0011,
      sunColor: '#8cb4ff',
      sunIntensity: 0.75,
      sunElevationDeg: 32,
      sunAzimuthDeg: 300,
      ambientColor: '#28427a',
      ambientIntensity: 0.45,
      waterDeepColor: '#030a18',
      waterShallowColor: '#0d2b4f',
      bloomStrength: 1.05,
      headlightsOn: true
    }
  }
};

export const WEATHER_LIST: WeatherConfig[] = [
  WEATHER_CONFIGS.sunset,
  WEATHER_CONFIGS.sunny,
  WEATHER_CONFIGS.storm,
  WEATHER_CONFIGS.night
];
