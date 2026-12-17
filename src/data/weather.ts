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
      skyTopColor: '#0b4fa8',
      skyHorizonColor: '#6ec6f5',
      fogColor: '#a9bed1',
      fogDensity: 0.00069,
      sunColor: '#fff6e0',
      sunIntensity: 3.45,
      sunElevationDeg: 44,
      sunAzimuthDeg: 135,
      ambientColor: '#8ecae6',
      ambientIntensity: 1.35,
      waterDeepColor: '#00385c',
      waterShallowColor: '#246c78',
      bloomStrength: 0.24,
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
      skyTopColor: '#385986',
      skyHorizonColor: '#ffad76',
      fogColor: '#d9b4a1',
      fogDensity: 0.00059,
      sunColor: '#ffc479',
      sunIntensity: 3.8,
      sunElevationDeg: 6,
      sunAzimuthDeg: 145,
      ambientColor: '#bcd7fa',
      ambientIntensity: 1.12,
      waterDeepColor: '#122e47',
      waterShallowColor: '#336678',
      bloomStrength: 0.32,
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
      skyTopColor: '#0d1420',
      skyHorizonColor: '#7b91a7',
      fogColor: '#718394',
      fogDensity: 0.0011,
      sunColor: '#8faac9',
      sunIntensity: 0.78,
      sunElevationDeg: 25,
      sunAzimuthDeg: 160,
      ambientColor: '#a1b6d0',
      ambientIntensity: 1.65,
      waterDeepColor: '#07111c',
      waterShallowColor: '#163040',
      bloomStrength: 0.38,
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
      skyTopColor: '#030611',
      skyHorizonColor: '#213e69',
      fogColor: '#172d4e',
      fogDensity: 0.00075,
      sunColor: '#7da4f2',
      sunIntensity: 0.85,
      sunElevationDeg: 32,
      sunAzimuthDeg: 300,
      ambientColor: '#668bbe',
      ambientIntensity: 1.22,
      waterDeepColor: '#020712',
      waterShallowColor: '#0a2240',
      bloomStrength: 0.48,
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
