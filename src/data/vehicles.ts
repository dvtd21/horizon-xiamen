import type { VehicleId, VehicleSpec } from '../types/game';

export const VEHICLES: Record<VehicleId, VehicleSpec> = {
  'egret-gt': {
    id: 'egret-gt',
    name: '鹭影 GT-R',
    codename: 'EGRET-01',
    tagline: '全能海岸超跑 · 精准转向与高速稳健的黄金平衡',
    profile: {
      inspiration: 'Porsche 911 GT3 RS × Nissan GT-R 海岸定制灵感',
      drivetrain: 'AWD 四驱',
      powertrain: '4.0L 双涡轮水平对置六缸',
      horsepower: 640,
      zeroToHundredSec: 2.9,
      originStory:
        '专为鹭岛海滨多变气候打造的均衡旗舰。全时四驱与主动空气动力学套件让它在演武大桥高速 S 弯与雨夜湿滑路面都能保持教科书般的循迹性。'
    },
    ratings: {
      topSpeed: 88,
      acceleration: 86,
      handling: 90,
      drift: 82
    },
    visuals: {
      primaryColor: '#f4f7fb',
      secondaryColor: '#0f172a',
      accentColor: '#00d4ff',
      caliperColor: '#ff3b30',
      length: 4.55,
      width: 2.02,
      height: 1.24
    },
    physics: {
      massKg: 1420,
      maxSpeedKmh: 285,
      engineAccel: 26,
      brakeDecel: 42,
      reverseMaxSpeedKmh: 65,
      maxSteerRad: 0.56,
      steerResponse: 7.5,
      baseGrip: 1.05,
      driftGrip: 0.56,
      driftYawBoost: 1.45,
      nitroAccelBonus: 18,
      nitroTopSpeedBonusKmh: 45,
      nitroDrainPerSec: 26,
      nitroDriftGainPerSec: 18,
      suspensionTravel: 0.16
    }
  },
  'phoenix-drift': {
    id: 'phoenix-drift',
    name: '凤凰 Apex',
    codename: 'PHOENIX-S',
    tagline: '轻量漂移街霸 · 演武 S 弯与盘山发卡弯的甩尾之王',
    profile: {
      inspiration: 'Mazda RX-7 FD × Toyota GR Supra 宽体街霸灵感',
      drivetrain: 'RWD 后驱',
      powertrain: '3.0L 高转直列六缸涡轮增压',
      horsepower: 560,
      zeroToHundredSec: 3.3,
      originStory:
        '以厦门市树“凤凰木”烈焰红为涂装灵感。极致轻量化后驱底盘配合超大前轮转向角，轻轻一点手刹即可拉出丝滑长漂移，是刷漂移连击与氮气回复的绝对王者。'
    },
    ratings: {
      topSpeed: 82,
      acceleration: 90,
      handling: 86,
      drift: 98
    },
    visuals: {
      primaryColor: '#e62e3d',
      secondaryColor: '#18181b',
      accentColor: '#ffb703',
      caliperColor: '#ffd166',
      length: 4.42,
      width: 1.98,
      height: 1.22
    },
    physics: {
      massKg: 1280,
      maxSpeedKmh: 270,
      engineAccel: 28.5,
      brakeDecel: 44,
      reverseMaxSpeedKmh: 65,
      maxSteerRad: 0.64,
      steerResponse: 8.8,
      baseGrip: 0.96,
      driftGrip: 0.44,
      driftYawBoost: 1.78,
      nitroAccelBonus: 20,
      nitroTopSpeedBonusKmh: 48,
      nitroDrainPerSec: 24,
      nitroDriftGainPerSec: 26,
      suspensionTravel: 0.18
    }
  },
  'xmu-volt': {
    id: 'xmu-volt',
    name: '嘉庚 Volt-X',
    codename: 'VOLT-X9',
    tagline: '赛博纯电概念猛兽 · 恐怖瞬时扭矩与极致直线尾速',
    profile: {
      inspiration: 'Rimac Nevera × 仰望 U9 纯电超跑灵感',
      drivetrain: 'Quad-Motor 四电机',
      powertrain: '四轮独立矢量纯电总成',
      horsepower: 1380,
      zeroToHundredSec: 1.95,
      originStory:
        '代表未来理工极客精神的纯电概念猛兽。四电机瞬时满扭矩爆发配合主动低风阻尾翼，在霓虹跨海长直道与飞跃坡道上能轻松轰出 315+ km/h 的窒息尾速。'
    },
    ratings: {
      topSpeed: 98,
      acceleration: 97,
      handling: 82,
      drift: 78
    },
    visuals: {
      primaryColor: '#111827',
      secondaryColor: '#1f2937',
      accentColor: '#38bdf8',
      caliperColor: '#22d3ee',
      length: 4.68,
      width: 2.08,
      height: 1.18
    },
    physics: {
      massKg: 1580,
      maxSpeedKmh: 315,
      engineAccel: 32,
      brakeDecel: 40,
      reverseMaxSpeedKmh: 75,
      maxSteerRad: 0.52,
      steerResponse: 6.8,
      baseGrip: 1.1,
      driftGrip: 0.6,
      driftYawBoost: 1.32,
      nitroAccelBonus: 24,
      nitroTopSpeedBonusKmh: 55,
      nitroDrainPerSec: 30,
      nitroDriftGainPerSec: 16,
      suspensionTravel: 0.14
    }
  }
};

export const VEHICLE_LIST: VehicleSpec[] = [
  VEHICLES['egret-gt'],
  VEHICLES['phoenix-drift'],
  VEHICLES['xmu-volt']
];
