import type { TrackId, TrackSpec } from '../types/game';

/**
 * Three closed-loop 3D coastal tracks inspired by Xiamen University & Huandao Road.
 * Coordinate convention: Y is elevation (sea level = 0), road sits at Y >= 2.2m.
 */
export const TRACKS: Record<TrackId, TrackSpec> = {
  'yanwu-coast': {
    id: 'yanwu-coast',
    name: '演武 · 环岛海滨',
    englishName: 'YANWU COASTAL CIRCUIT',
    location: '厦门大学白城 · 演武大桥 · 环岛路',
    description:
      '从白城沙滩发车，贴海掠过演武低架 S 弯，穿过凤凰木椰林大道与穿山霓虹隧道，最后借观海跳台飞跃冲线。',
    difficulty: '新手友好',
    defaultLaps: 2,
    recommendedWeather: 'sunset',
    estimatedLengthKm: 2.6,
    controlPoints: [
      // 1. Baicheng Beach Start Straight
      { x: 0, y: 3.0, z: 0, width: 18, bankingRad: 0, zone: 'beach' },
      { x: 0, y: 3.0, z: -150, width: 18, bankingRad: 0, zone: 'beach' },
      { x: 18, y: 3.2, z: -310, width: 17, bankingRad: 0.03, zone: 'beach' },
      // 2. Yanwu Sea-Skimming S-Curves (facing Twin Towers)
      { x: 95, y: 3.8, z: -430, width: 16, bankingRad: 0.07, zone: 'bridge' },
      { x: 225, y: 4.2, z: -475, width: 16, bankingRad: 0.06, zone: 'bridge' },
      { x: 355, y: 3.8, z: -415, width: 16, bankingRad: -0.06, zone: 'bridge' },
      { x: 425, y: 4.0, z: -295, width: 16, bankingRad: -0.05, zone: 'bridge' },
      // 3. Huandao Phoenix & Palm Avenue
      { x: 470, y: 5.5, z: -140, width: 17, bankingRad: 0.02, zone: 'avenue' },
      { x: 455, y: 7.5, z: 30, width: 17, bankingRad: 0.04, zone: 'avenue' },
      { x: 375, y: 9.0, z: 175, width: 16, bankingRad: 0.06, zone: 'avenue' },
      // 4. Mountain Neon Tunnel
      { x: 245, y: 8.5, z: 265, width: 15, bankingRad: 0.03, zone: 'tunnel' },
      { x: 105, y: 7.0, z: 295, width: 15, bankingRad: 0, zone: 'tunnel' },
      { x: -35, y: 5.5, z: 270, width: 16, bankingRad: -0.03, zone: 'tunnel' },
      // 5. Sea-View Jump & Final Sprint Sweeper
      { x: -125, y: 8.8, z: 190, width: 17, bankingRad: 0.02, zone: 'jump' },
      { x: -105, y: 3.5, z: 95, width: 18, bankingRad: 0.04, zone: 'beach' },
      { x: -42, y: 3.0, z: 45, width: 18, bankingRad: 0.02, zone: 'beach' }
    ]
  },
  'gulang-hairpin': {
    id: 'gulang-hairpin',
    name: '鼓浪 · 山海发卡弯',
    englishName: 'GULANG MOUNTAIN HAIRPINS',
    location: '云顶环山道 · 望海崖壁',
    description:
      '高落差海滨盘山公路，连续发卡弯与俯瞰海湾的高空折返点，为极致的漂移连击与抓地力掌控而生。',
    difficulty: '进阶漂移',
    defaultLaps: 2,
    recommendedWeather: 'storm',
    estimatedLengthKm: 2.3,
    controlPoints: [
      { x: 0, y: 4.0, z: 0, width: 16, bankingRad: 0, zone: 'avenue' },
      { x: 0, y: 6.0, z: -135, width: 16, bankingRad: 0.02, zone: 'mountain' },
      { x: 85, y: 12.0, z: -235, width: 15, bankingRad: 0.08, zone: 'mountain' },
      { x: 190, y: 17.0, z: -185, width: 14, bankingRad: 0.09, zone: 'mountain' },
      { x: 135, y: 21.0, z: -80, width: 14, bankingRad: -0.09, zone: 'mountain' },
      { x: 255, y: 24.0, z: 10, width: 14, bankingRad: 0.09, zone: 'mountain' },
      { x: 345, y: 20.0, z: 115, width: 15, bankingRad: 0.07, zone: 'mountain' },
      { x: 255, y: 14.0, z: 225, width: 15, bankingRad: 0.06, zone: 'tunnel' },
      { x: 120, y: 9.0, z: 255, width: 16, bankingRad: 0.04, zone: 'tunnel' },
      { x: -20, y: 6.0, z: 195, width: 16, bankingRad: 0.04, zone: 'bridge' },
      { x: -65, y: 4.2, z: 95, width: 16, bankingRad: 0.03, zone: 'beach' }
    ]
  },
  'egret-neon-bridge': {
    id: 'egret-neon-bridge',
    name: '鹭岛 · 霓虹跨海夜环',
    englishName: 'EGRET NEON EXPRESSWAY',
    location: '跨海双层大桥 · 鹭岛夜景环线',
    description:
      '超长高速跨海直道与双段飞跃坡道，专为 300+ km/h 极速冲刺与氮气爆发打造的赛博夜景赛道。',
    difficulty: '极速挑战',
    defaultLaps: 2,
    recommendedWeather: 'night',
    estimatedLengthKm: 3.1,
    controlPoints: [
      { x: 0, y: 5.0, z: 0, width: 20, bankingRad: 0, zone: 'bridge' },
      { x: 0, y: 5.0, z: -220, width: 20, bankingRad: 0, zone: 'bridge' },
      { x: 15, y: 10.5, z: -430, width: 19, bankingRad: 0.02, zone: 'jump' },
      { x: 120, y: 6.0, z: -580, width: 19, bankingRad: 0.08, zone: 'bridge' },
      { x: 310, y: 6.0, z: -610, width: 19, bankingRad: 0.07, zone: 'bridge' },
      { x: 465, y: 7.0, z: -475, width: 18, bankingRad: 0.06, zone: 'tunnel' },
      { x: 515, y: 7.0, z: -240, width: 18, bankingRad: 0.02, zone: 'tunnel' },
      { x: 485, y: 5.5, z: 20, width: 19, bankingRad: 0.04, zone: 'avenue' },
      { x: 360, y: 9.8, z: 225, width: 19, bankingRad: 0.05, zone: 'jump' },
      { x: 175, y: 5.5, z: 300, width: 19, bankingRad: 0.05, zone: 'bridge' },
      { x: 15, y: 5.0, z: 215, width: 20, bankingRad: 0.03, zone: 'bridge' }
    ]
  }
};

export const TRACK_LIST: TrackSpec[] = [
  TRACKS['yanwu-coast'],
  TRACKS['gulang-hairpin'],
  TRACKS['egret-neon-bridge']
];
