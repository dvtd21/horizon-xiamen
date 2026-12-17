import { DrivetrainAudio } from './drivetrainAudio';
import type { VehicleId, VehicleState } from '../types/game';

export type CoDriverMood = 'calm' | 'hype' | 'warning';

export interface CoDriverLine {
  event: string;
  mood: CoDriverMood;
  text: string;
}

export const CODRIVER_LINES: Record<string, CoDriverLine> = {
  welcome: {
    event: 'welcome',
    mood: 'hype',
    text: '欢迎来到鹭岛地平线嘉年华！选好你的战车，随时发车征服环岛海岸！'
  },
  race_start: {
    event: 'race_start',
    mood: 'hype',
    text: '白城发车绿灯亮起！全油门冲上演武大桥！'
  },
  weather_sunny: {
    event: 'weather_sunny',
    mood: 'calm',
    text: '切换晴空碧海，路面干燥，轮胎抓地力百分之百！'
  },
  weather_sunset: {
    event: 'weather_sunset',
    mood: 'calm',
    text: '厦大橘子海晚霞已上线，享受黄金海岸极速巡航！'
  },
  weather_storm: {
    event: 'weather_storm',
    mood: 'warning',
    text: '热带雷暴来袭！湿滑路面抓地力下降百分之二十八，入弯提前刹车！'
  },
  weather_night: {
    event: 'weather_night',
    mood: 'hype',
    text: '夜幕降临，双子塔与跨海大桥灯光点亮，开启氮气撕裂夜空！'
  },
  drift_combo: {
    event: 'drift_combo',
    mood: 'hype',
    text: '超帅的长距离甩尾漂移！氮气储罐正在高速充能！'
  },
  airtime_jump: {
    event: 'airtime_jump',
    mood: 'hype',
    text: '观海跳台完美飞跃！稳住方向准备落地减震！'
  },
  final_lap: {
    event: 'final_lap',
    mood: 'hype',
    text: '进入最后一圈！全力冲刺刷新最快圈速！'
  },
  new_record: {
    event: 'new_record',
    mood: 'hype',
    text: '太震撼了！你刚刚打破了这条赛道的最快单圈纪录！'
  },
  race_finish: {
    event: 'race_finish',
    mood: 'calm',
    text: '漂亮冲线！你的鹭岛海岸驾驶数据已归档车库。'
  }
};

export class HorizonSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private motor?: DrivetrainAudio;
  private contactNoise?: AudioBuffer;
  private previousHit = 0;
  private nextHitTime = 0;
  private boosting = false;

  // Drift tire screech & rain noise nodes
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  // Nitro whoosh
  private nitroGain: GainNode | null = null;

  // Horizon Festival synthwave radio pulse
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  public musicEnabled = false;
  public muted = false;

  private currentVehicleId: VehicleId = 'egret-gt';
  private lastSpokenAt = 0;

  private onRadioToast?: (line: CoDriverLine) => void;

  setRadioCallback(cb: (line: CoDriverLine) => void) {
    this.onRadioToast = cb;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.42;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.006;
    limiter.release.value = 0.16;
    this.masterGain.connect(limiter).connect(ctx.destination);
    this.motor = new DrivetrainAudio(ctx,this.masterGain);

    // 2. Shared white-noise buffer for tire screech, rain ambience & nitro whoosh
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    this.contactNoise = noiseBuffer;
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const createNoiseLoop = () => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      src.start();
      return src;
    };

    // Tire screech bandpass
    const tireSrc = createNoiseLoop();
    this.tireFilter = ctx.createBiquadFilter();
    this.tireFilter.type = 'bandpass';
    this.tireFilter.frequency.value = 1350;
    this.tireFilter.Q.value = 2.8;
    this.tireGain = ctx.createGain();
    this.tireGain.gain.value = 0;
    tireSrc.connect(this.tireFilter);
    this.tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.masterGain);

    // Rain ambience lowpass
    const rainSrc = createNoiseLoop();
    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.frequency.value = 950;
    this.rainFilter.Q.value = 0.7;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);

    // Nitro turbine whoosh
    const nitroSrc = createNoiseLoop();
    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 520;
    nitroFilter.Q.value = 2.0;
    this.nitroGain = ctx.createGain();
    this.nitroGain.gain.value = 0;
    nitroSrc.connect(nitroFilter);
    nitroFilter.connect(this.nitroGain);
    this.nitroGain.connect(this.masterGain);

    this.setVehicleProfile(this.currentVehicleId);
    this.startFestivalRadioLoop();
  }

  setVehicleProfile(id: VehicleId) {
    this.currentVehicleId = id;
    this.motor?.reset();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
    if (this.muted && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    return this.muted;
  }

  toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    return this.musicEnabled;
  }

  private transient(power:number,side:number,boost:boolean) {
    if(!this.ctx || !this.masterGain || !this.contactNoise || this.muted)return;
    const ctx=this.ctx, t=ctx.currentTime;
    const pan=ctx.createStereoPanner();
    pan.pan.value=side*0.78;
    pan.connect(this.masterGain);
    for(const low of [true,false]) {
      const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      src.buffer=this.contactNoise;
      filter.type=low?'lowpass':'bandpass';
      filter.Q.value=low?3:0.7;
      const tail=boost?0.42:low?0.22:0.14;
      filter.frequency.setValueAtTime(boost?(low?98:465):(low?380:3200),t);
      filter.frequency.exponentialRampToValueAtTime(boost?(low?225:1750):(low?72:720),t+tail);
      gain.gain.setValueAtTime(0.001,t);
      gain.gain.exponentialRampToValueAtTime(power*(low?2.4:0.63),t+(boost?0.047:0.004));
      gain.gain.exponentialRampToValueAtTime(0.001,t+tail);
      src.connect(filter).connect(gain).connect(pan);
      src.start(t,Math.random());
      src.stop(t+tail);
    }
  }

  updateDrivingAudio(
    state: VehicleState | null,
    throttle: number,
    rainIntensity: number,
    inRace: boolean
  ) {
    if (!this.ctx) return;
    this.motor?.update(inRace ? state : null,this.currentVehicleId,throttle);
    const now = this.ctx.currentTime;

    // Rain ambient sound works in both showroom & race!
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(rainIntensity * 0.075, now, 0.12);
    }

    if (!inRace || !state) {
      this.previousHit = 0;
      this.boosting = false;
      this.tireGain?.gain.setTargetAtTime(0, now, 0.08);
      this.nitroGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const impact=state.wallHitIntensity;
    if(impact>0.055 && impact>this.previousHit && now>=this.nextHitTime) {
      this.transient(Math.sqrt(impact),Math.sign(state.lateralOffset),false);
      this.nextHitTime=now+0.16;
    }
    this.previousHit=impact;
    if(state.isNitroActive&&!this.boosting)this.transient(0.38,0,true);
    this.boosting=state.isNitroActive;

    // Drift tire screech + wall scrape
    if (this.tireGain && this.tireFilter) {
      const slipIntensity = state.isDrifting
        ? Math.min(1, Math.abs(state.driftAngleDeg) / 34) * 0.115
        : 0;
      const wallIntensity = state.wallHitIntensity * 0.105;
      this.tireGain.gain.setTargetAtTime(Math.max(slipIntensity, wallIntensity), now, 0.04);
      this.tireFilter.frequency.setTargetAtTime(780 + Math.min(440, state.speedKmh * 1.8), now, 0.05);
    }

    // Nitro boost roar
    if (this.nitroGain) {
      this.nitroGain.gain.setTargetAtTime(state.isNitroActive ? 0.115 : 0, now, 0.05);
    }
  }

  playThunder(intensity = 0.8) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 1.4);
    gain.gain.setValueAtTime(0.24 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 145;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.55);
  }

  playUiClick(pitch = 660) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.35, now + 0.065);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /**
   * Triggers AI Co-Driver Egret-07 holographic HUD toast + real Chinese TTS voice!
   */
  speakCoDriver(key: keyof typeof CODRIVER_LINES, force = false) {
    const line = CODRIVER_LINES[key];
    if (!line) return;

    const nowMs = performance.now();
    if (!force && nowMs - this.lastSpokenAt < 3800) return;
    this.lastSpokenAt = nowMs;

    this.onRadioToast?.(line);

    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(line.text);
      utter.lang = 'zh-CN';
      utter.rate = line.mood === 'warning' ? 1.12 : line.mood === 'hype' ? 1.08 : 1.02;
      utter.pitch = line.mood === 'hype' ? 1.08 : 1.0;
      utter.volume = 0.54;

      const voices = window.speechSynthesis.getVoices();
      const zhVoice =
        voices.find(v => v.lang.includes('zh-CN') && (v.name.includes('Xiaoxiao') || v.name.includes('Yunxi') || v.name.includes('Microsoft'))) ||
        voices.find(v => v.lang.startsWith('zh'));
      if (zhVoice) utter.voice = zhVoice;

      window.speechSynthesis.speak(utter);
    } catch {
      // Gracefully ignore if browser blocks speechSynthesis without gesture
    }
  }

  private startFestivalRadioLoop() {
    if (this.bgmTimer !== null) return;
    // Upbeat coastal sunset synthwave bass & pluck arpeggio (120 BPM 16th-note pulse)
    const progression = [
      [110, 220, 261.63, 329.63], // Am
      [87.31, 174.61, 220, 261.63], // F
      [130.81, 261.63, 329.63, 392.0], // C
      [98.0, 196.0, 246.94, 293.66] // G
    ];

    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.muted || !this.musicEnabled || this.ctx.state !== 'running') {
        return;
      }
      const chord = progression[Math.floor(this.bgmStep / 16) % progression.length];
      const beatInBar = this.bgmStep % 16;
      const now = this.ctx.currentTime;

      // Warm coastal sub-bass pulse
      if (beatInBar % 2 === 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(chord[0], now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(290, now);
        gain.gain.setValueAtTime(0.065, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.22);
      }

      // Shimmering Horizon synth arpeggio
      const arpNote = chord[1 + (beatInBar % 3)];
      const pluck = this.ctx.createOscillator();
      const pGain = this.ctx.createGain();
      pluck.type = 'triangle';
      pluck.frequency.setValueAtTime(arpNote * (beatInBar === 14 ? 2 : 1), now);
      pGain.gain.setValueAtTime(0.028, now);
      pGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
      pluck.connect(pGain);
      pGain.connect(this.masterGain);
      pluck.start(now);
      pluck.stop(now + 0.18);

      this.bgmStep++;
    }, 125);
  }
}
