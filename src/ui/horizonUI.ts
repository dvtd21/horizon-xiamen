import { Navigation } from './navigation';
import type { Guidance, RouteGuide } from '../physics/routeGuide';
import { TRACK_LIST } from '../data/tracks';
import { VEHICLE_LIST } from '../data/vehicles';
import { WEATHER_CONFIGS, WEATHER_LIST } from '../data/weather';
import type { CoDriverLine } from '../audio/soundEngine';
import type {
  CameraMode,
  LapProgress,
  TrackId,
  TrackRecord,
  TrackSamplePoint,
  VehicleId,
  VehicleState,
  WeatherId
} from '../types/game';

export type LobbyTab = 'circuits' | 'vista' | 'guide';

const TRACK_ARTWORK: Record<TrackId, string> = {
  'yanwu-coast': './assets/poster_yanwu_v3.jpg',
  'gulang-hairpin': './assets/track_storm_coast_v3.jpg',
  'egret-neon-bridge': './assets/track_haicang_night_v3.jpg'
};

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: '追尾视角',
  cinematic: '电影远景',
  hood: '引擎盖视角'
};

export function formatTimeMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || ms <= 0 || !Number.isFinite(ms)) return '--:--.---';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const millis = Math.floor(ms % 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export interface UIHandlers {
  onSelectTrack: (id: TrackId) => void;
  onSelectVehicle: (id: VehicleId) => void;
  onSelectWeather: (id: WeatherId) => void;
  onStartRace: () => void;
  onRestartRace: () => void;
  onExitToLobby: () => void;
  onPauseRace: () => void;
  onResumeRace: () => void;
  onCycleCamera: () => void;
  onToggleTelemetry: () => void;
  onToggleMute: () => boolean;
  onToggleMusic: () => boolean;
  onQuality: (mode:'auto'|'fast'|'high') => void;
}

export class HorizonUIManager {
  private quality: 'auto'|'fast'|'high' = 'auto';
  private readonly root: HTMLElement;
  private lobbyEl!: HTMLElement;
  private lobbyBodyEl!: HTMLElement;
  private hudEl!: HTMLElement;
  private modalEl!: HTMLElement;

  // Live HUD elements
  private lapTextEl!: HTMLElement;
  private timerMainEl!: HTMLElement;
  private bestLapEl!: HTMLElement;
  private trackTitleHudEl!: HTMLElement;
  private speedDigitsEl!: HTMLElement;
  private gearBadgeEl!: HTMLElement;
  private rpmFillEl!: HTMLElement;
  private nitroFillEl!: HTMLElement;
  private driftBannerEl!: HTMLElement;
  private codriverToastEl!: HTMLElement;
  private codriverTextEl!: HTMLElement;
  private telemetryEl!: HTMLElement;
  private teleContentEl!: HTMLElement;
  navigation!: Navigation;

  private activeTab: LobbyTab = 'circuits';
  private selectedTrack: TrackId = 'yanwu-coast';
  private selectedVehicle: VehicleId = 'egret-gt';
  private selectedWeather: WeatherId = 'sunset';
  private trackLengthsKm: Record<TrackId, number> = {
    'yanwu-coast': 2.2,
    'gulang-hairpin': 1.48,
    'egret-neon-bridge': 2.38
  };
  private records: Record<TrackId, TrackRecord | null> = {
    'yanwu-coast': null,
    'gulang-hairpin': null,
    'egret-neon-bridge': null
  };

  private telemetryVisible = false;
  private toastTimer: number | null = null;

  constructor(container: HTMLElement, private readonly handlers: UIHandlers) {
    this.root = document.createElement('div');
    this.root.className = 'ui-layer';
    container.appendChild(this.root);

    this.buildDOM();
    this.renderLobbyBody();
  }

  private buildDOM() {
    this.root.innerHTML = `
      <!-- 3D Showroom Entrance Lobby -->
      <section class="lobby-root" id="fh-lobby">
        <header class="lobby-topbar">
          <div class="brand-block">
            <span class="brand-badge">HORIZON XMU</span>
            <div class="brand-title">
              <h1>地平线：鹭岛极速</h1>
              <p>XIAMEN COASTAL MOTORSPORT FESTIVAL · 厦门大学环岛海岸嘉年华</p>
            </div>
          </div>

          <nav class="nav-tabs" id="fh-tabs">
            <button class="nav-tab active" data-tab="circuits">01 赛事选图 · CIRCUITS</button>
            <button class="nav-tab" data-tab="vista">02 超跑与原型图鉴 · CAR VISTA</button>
            <button class="nav-tab" data-tab="guide">03 键位与物理指南 · GUIDE</button>
          </nav>

          <div class="top-actions">
            <button class="icon-btn" id="btn-music">电台音乐: 关 [M]</button>
            <button class="icon-btn" id="btn-mute">音效: 开</button>
          </div>
        </header>

        <main class="lobby-body" id="fh-lobby-body"></main>

        <footer class="lobby-footer">
          <span>鼠标拖动环视车辆　·　H 隐藏或恢复界面　·　比赛中按 C 切换镜头</span>
          <span>多模态 AI 协同工程 · Gemini 4 (3D 渲染/光影/美术) × GPT-6.3 Astra (3D 车辆物理引擎)</span>
        </footer>
      </section>

      <!-- In-Race Horizon HUD -->
      <section class="hud-root hidden" id="fh-hud">
        <div class="hud-top-left">
          <div class="section-tag" id="hud-track-name">演武 · 环岛海滨</div>
          <div class="lap-row">
            <span class="lap-main" id="hud-lap">LAP 1 / 2</span>
          </div>
          <div class="timer-main" id="hud-timer">00:00.000</div>
          <div class="timer-sub">
            <span>最快单圈 BEST</span>
            <span class="best-badge" id="hud-best">--:--.---</span>
          </div>
        </div>

        <div class="codriver-toast hidden" id="hud-codriver">
          <img class="codriver-avatar" src="./assets/codriver_egret07.jpg" alt="白鹭-07" />
          <div class="codriver-text">
            <div class="cd-tag">AI 领航员 · 白鹭-07 (EGRET-07)</div>
            <p id="hud-codriver-msg">欢迎来到鹭岛地平线嘉年华！</p>
          </div>
        </div>

        <div class="drift-banner hidden" id="hud-drift">DRIFT ×1.0 · +0 PTS</div>

        <div class="hud-top-right">
          <div class="quick-pills" id="hud-weather-pills">
            <button class="q-pill" data-w="sunny">[1] 晴空</button>
            <button class="q-pill active" data-w="sunset">[2] 橘子海</button>
            <button class="q-pill" data-w="storm">[3] 骤雨</button>
            <button class="q-pill" data-w="night">[4] 星夜</button>
          </div>
          <div class="quick-pills">
            <button class="q-pill" id="hud-cam-btn">[C] 追尾视角</button>
            <button class="q-pill" id="hud-tele-btn">[T] 物理遥测</button>
            <button class="q-pill" id="hud-pause-btn">[ESC] 菜单</button>
          </div>
        </div>

        <div class="telemetry-panel hidden" id="hud-telemetry">
          <div class="tele-title">
            <span>3D PHYSICS TELEMETRY</span>
            <span>120 Hz</span>
          </div>
          <div id="hud-tele-content"></div>
        </div>

        <div class="minimap-box">
          <canvas id="hud-minimap" width="504" height="496" aria-label="赛道导航与检查点"></canvas>
        </div>

        <div class="speedo-box">
          <div class="speed-main-row">
            <div class="gear-badge" id="hud-gear">1</div>
            <div>
              <span class="speed-digits" id="hud-speed">0</span>
              <span class="speed-unit">KM/H</span>
            </div>
          </div>
          <div class="rpm-bar-track">
            <div class="rpm-bar-fill" id="hud-rpm-bar"></div>
          </div>
          <div class="nitro-row">
            <span>NITRO [SHIFT]</span>
            <div class="nitro-bar-track">
              <div class="nitro-bar-fill" id="hud-nitro-bar"></div>
            </div>
          </div>
        </div>
      </section>

      <!-- Pause / Race Finish Modal -->
      <section class="modal-backdrop hidden" id="fh-modal"></section>
    `;

    this.lobbyEl = this.root.querySelector('#fh-lobby')!;
    this.lobbyBodyEl = this.root.querySelector('#fh-lobby-body')!;
    this.hudEl = this.root.querySelector('#fh-hud')!;
    this.modalEl = this.root.querySelector('#fh-modal')!;

    this.lapTextEl = this.root.querySelector('#hud-lap')!;
    this.timerMainEl = this.root.querySelector('#hud-timer')!;
    this.bestLapEl = this.root.querySelector('#hud-best')!;
    this.trackTitleHudEl = this.root.querySelector('#hud-track-name')!;
    this.speedDigitsEl = this.root.querySelector('#hud-speed')!;
    this.gearBadgeEl = this.root.querySelector('#hud-gear')!;
    this.rpmFillEl = this.root.querySelector('#hud-rpm-bar')!;
    this.nitroFillEl = this.root.querySelector('#hud-nitro-bar')!;
    this.driftBannerEl = this.root.querySelector('#hud-drift')!;
    this.codriverToastEl = this.root.querySelector('#hud-codriver')!;
    this.codriverTextEl = this.root.querySelector('#hud-codriver-msg')!;
    this.telemetryEl = this.root.querySelector('#hud-telemetry')!;
    this.teleContentEl = this.root.querySelector('#hud-tele-content')!;
    this.navigation = new Navigation(this.root.querySelector<HTMLCanvasElement>('#hud-minimap')!);

    // Tab navigation events
    this.root.querySelectorAll<HTMLButtonElement>('.nav-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab as LobbyTab;
        this.root.querySelectorAll('.nav-tab').forEach(b => b.classList.toggle('active', b === btn));
        this.renderLobbyBody();
      });
    });

    const musicBtn = this.root.querySelector<HTMLButtonElement>('#btn-music')!;
    musicBtn.addEventListener('click', () => {
      const on = this.handlers.onToggleMusic();
      musicBtn.textContent = `电台音乐: ${on ? '开' : '关'} [M]`;
    });

    const muteBtn = this.root.querySelector<HTMLButtonElement>('#btn-mute')!;
    muteBtn.addEventListener('click', () => {
      const muted = this.handlers.onToggleMute();
      muteBtn.textContent = `音效: ${muted ? '静音' : '开'}`;
    });

    // HUD top-right quick buttons
    this.root.querySelectorAll<HTMLButtonElement>('#hud-weather-pills .q-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const w = btn.dataset.w as WeatherId;
        this.handlers.onSelectWeather(w);
      });
    });

    this.root.querySelector('#hud-cam-btn')!.addEventListener('click', () => {
      this.handlers.onCycleCamera();
    });

    this.root.querySelector('#hud-tele-btn')!.addEventListener('click', () => {
      this.handlers.onToggleTelemetry();
    });

    this.root.querySelector('#hud-pause-btn')!.addEventListener('click', () => {
      this.handlers.onPauseRace();
    });
  }

  syncLobbyState(state: {
    trackId: TrackId;
    vehicleId: VehicleId;
    weatherId: WeatherId;
    records: Record<TrackId, TrackRecord | null>;
    trackLengthsKm?: Partial<Record<TrackId, number>>;
    trackSamples?: TrackSamplePoint[];
  }) {
    this.selectedTrack = state.trackId;
    this.selectedVehicle = state.vehicleId;
    this.selectedWeather = state.weatherId;
    this.records = state.records;
    if (state.trackLengthsKm) {
      this.trackLengthsKm = { ...this.trackLengthsKm, ...state.trackLengthsKm };
    }

    this.renderLobbyBody();
    this.syncWeatherPills(state.weatherId);
  }

  syncWeatherPills(weatherId: WeatherId) {
    this.selectedWeather = weatherId;
    this.root.querySelectorAll<HTMLButtonElement>('#hud-weather-pills .q-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.w === weatherId);
    });
    if (!this.lobbyEl.classList.contains('hidden') && this.activeTab === 'circuits') {
      this.renderLobbyBody();
    }
  }

  setCameraModeLabel(mode: CameraMode) {
    const btn = this.root.querySelector('#hud-cam-btn');
    if (btn) btn.textContent = `[C] ${CAMERA_LABELS[mode]}`;
  }

  toggleTelemetryPanel(force?: boolean): boolean {
    this.telemetryVisible = force !== undefined ? force : !this.telemetryVisible;
    this.telemetryEl.classList.toggle('hidden', !this.telemetryVisible);
    this.root.querySelector('#hud-tele-btn')?.classList.toggle('active', this.telemetryVisible);
    return this.telemetryVisible;
  }

  showLobby() {
    this.toggleCleanView(false);
    this.lobbyEl.classList.remove('hidden');
    this.hudEl.classList.add('hidden');
    this.modalEl.classList.add('hidden');
    this.renderLobbyBody();
  }

  showRaceHUD(trackName: string, bestLapMs: number | null) {
    this.lobbyEl.classList.add('hidden');
    this.hudEl.classList.remove('hidden');
    this.modalEl.classList.add('hidden');
    this.trackTitleHudEl.textContent = trackName;
    this.bestLapEl.textContent = formatTimeMs(bestLapMs);
  }

  showCoDriverToast(line: CoDriverLine) {
    this.codriverTextEl.textContent = line.text;
    this.codriverToastEl.classList.remove('hidden');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.codriverToastEl.classList.add('hidden');
    }, 4600);
  }

  private renderLobbyBody() {
    if (this.activeTab === 'circuits') {
      const currentTrack = TRACK_LIST.find(t => t.id === this.selectedTrack)!;
      const currentVeh = VEHICLE_LIST.find(v => v.id === this.selectedVehicle)!;

      this.lobbyBodyEl.innerHTML = `
        <div class="circuits-layout">
          <div class="track-cards-col">
            <div class="section-tag">SELECT XIAMEN CIRCUIT · 选择厦门海滨赛道</div>
            ${TRACK_LIST.map(t => {
              const rec = this.records[t.id];
              const km = (this.trackLengthsKm[t.id] ?? t.estimatedLengthKm).toFixed(2);
              return `
                <div class="track-card ${t.id === this.selectedTrack ? 'selected' : ''}" data-track="${t.id}">
                  <img class="track-thumb" src="${TRACK_ARTWORK[t.id]}" alt="${t.name}" />
                  <div class="track-info">
                    <div>
                      <div class="track-title-row">
                        <h3>${t.name}</h3>
                        <span class="diff-pill">${t.difficulty}</span>
                      </div>
                      <div class="track-loc">${t.location}</div>
                    </div>
                    <div class="track-meta-row">
                      <span>全长 ${km} km · ${t.defaultLaps} 圈</span>
                      <span class="best-badge">最快 ${formatTimeMs(rec?.bestLapTimeMs)}</span>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="glass-panel launch-col">
            <div>
              <div class="section-tag">CURRENT SETUP · 赛事发车配置</div>
              <h2 style="font-size:21px;font-weight:900;font-style:italic;margin-top:2px;">${currentTrack.name}</h2>
              <p class="selected-track-desc" style="margin-top:6px;">${currentTrack.description}</p>
            </div>

            <div style="font-size:12px;color:#e2e8f0;background:rgba(255,255,255,0.05);padding:9px 12px;border-radius:9px;display:flex;justify-content:space-between;align-items:center;">
              <span>当前出战超跑：<strong>${currentVeh.name}</strong></span>
              <button class="icon-btn" id="goto-vista-btn" style="padding:4px 10px;">换车 →</button>
            </div>

            <div>
              <div class="section-tag" style="margin-bottom:6px;">DYNAMIC WEATHER ENGINE · 物理天气引擎</div>
              <div class="weather-grid">
                ${WEATHER_LIST.map(w => `
                  <button class="weather-btn ${w.id === this.selectedWeather ? 'selected' : ''}" data-weather="${w.id}">
                    <div class="w-name">
                      <span>${w.name}</span>
                      <span>${Math.round(w.gripMultiplier * 100)}%</span>
                    </div>
                    <div class="w-grip">轮胎抓地力系数 μ×${w.gripMultiplier.toFixed(2)}</div>
                  </button>
                `).join('')}
              </div>
            </div>

            <button class="start-race-btn" id="btn-start-race">立即发车 · START ENGINE</button>
          </div>
        </div>
      `;

      this.lobbyBodyEl.querySelectorAll<HTMLElement>('.track-card').forEach(card => {
        card.addEventListener('click', () => {
          this.handlers.onSelectTrack(card.dataset.track as TrackId);
        });
      });

      this.lobbyBodyEl.querySelectorAll<HTMLButtonElement>('.weather-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.handlers.onSelectWeather(btn.dataset.weather as WeatherId);
        });
      });

      this.lobbyBodyEl.querySelector('#goto-vista-btn')?.addEventListener('click', () => {
        this.activeTab = 'vista';
        this.root.querySelectorAll<HTMLElement>('.nav-tab').forEach(b => {
          b.classList.toggle('active', b.dataset.tab === 'vista');
        });
        this.renderLobbyBody();
      });

      this.lobbyBodyEl.querySelector('#btn-start-race')?.addEventListener('click', () => {
        this.handlers.onStartRace();
      });
      return;
    }

    if (this.activeTab === 'vista') {
      const v = VEHICLE_LIST.find(item => item.id === this.selectedVehicle)!;
      this.lobbyBodyEl.innerHTML = `
        <div class="vista-layout">
          <div class="car-selector-col">
            <div class="section-tag">HORIZON GARAGE · 选择出战超跑</div>
            ${VEHICLE_LIST.map(car => `
              <div class="car-pick-card ${car.id === this.selectedVehicle ? 'selected' : ''}" data-car="${car.id}">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <h3>${car.name}</h3>
                  <span class="diff-pill">${car.profile.drivetrain}</span>
                </div>
                <p>${car.tagline}</p>
              </div>
            `).join('')}
          </div>

          <div class="glass-panel vista-dossier">
            <div>
              <div class="section-tag">${v.codename} · FORZAVISTA 原型车档案</div>
              <h2 style="font-size:24px;font-weight:900;font-style:italic;">${v.name}</h2>
            </div>

            <div class="proto-banner">
              <span>REAL-WORLD PROTOTYPE INSPIRATION · 现实传奇超跑原型灵感</span>
              <strong>${v.profile.inspiration}</strong>
            </div>

            <div class="spec-kpi-grid">
              <div class="kpi-box">
                <div class="k-val">${v.profile.horsepower} HP</div>
                <div class="k-lbl">最大马力</div>
              </div>
              <div class="kpi-box">
                <div class="k-val">${v.profile.zeroToHundredSec}s</div>
                <div class="k-lbl">0-100 km/h</div>
              </div>
              <div class="kpi-box">
                <div class="k-val">${v.physics.maxSpeedKmh}</div>
                <div class="k-lbl">极速 km/h</div>
              </div>
              <div class="kpi-box">
                <div class="k-val">${v.physics.massKg}kg</div>
                <div class="k-lbl">整备质量</div>
              </div>
            </div>

            <div style="font-size:12px;color:#cbd5e1;line-height:1.55;">
              <strong>动力总成：</strong>${v.profile.powertrain}<br/>
              ${v.profile.originStory}
            </div>

            <div class="stat-bars">
              ${[
                ['极速', v.ratings.topSpeed],
                ['加速', v.ratings.acceleration],
                ['操控', v.ratings.handling],
                ['漂移', v.ratings.drift]
              ]
                .map(
                  ([label, val]) => `
                <div class="stat-row">
                  <span>${label}</span>
                  <div class="bar-track"><div class="bar-fill" style="width:${val}%"></div></div>
                  <span style="width:28px;text-align:right;font-weight:800;">${val}</span>
                </div>
              `
                )
                .join('')}
            </div>

            <button class="start-race-btn" id="vista-start-btn">驾驶此车出战 · DRIVE NOW</button>
          </div>
        </div>
      `;

      this.lobbyBodyEl.querySelectorAll<HTMLElement>('.car-pick-card').forEach(card => {
        card.addEventListener('click', () => {
          this.handlers.onSelectVehicle(card.dataset.car as VehicleId);
        });
      });

      this.lobbyBodyEl.querySelector('#vista-start-btn')?.addEventListener('click', () => {
        this.handlers.onStartRace();
      });
      return;
    }

    // Tab 3: Controls & Weather Physics Guide
    this.lobbyBodyEl.innerHTML = `
      <div class="glass-panel guide-panel">
        <div>
          <div class="section-tag">CONTROLS & KEYBINDINGS · 驾驶键位操控指南</div>
          <h2 style="font-size:20px;font-weight:900;font-style:italic;margin-top:2px;">赛道驾驶与导航</h2>
          <div class="key-list">
            <div class="key-item"><span class="kbd">TAB / N</span><span class="key-desc">全程地图 / 引导线（黄收油，红刹车）</span></div>
            <div class="key-item"><span class="kbd">W / ↑</span><span class="key-desc">油门加速</span></div>
            <div class="key-item"><span class="kbd">S / ↓</span><span class="key-desc">线性刹车 / 停车后倒车</span></div>
            <div class="key-item"><span class="kbd">A D / ← →</span><span class="key-desc">精准前轮转向</span></div>
            <div class="key-item"><span class="kbd">SPACE</span><span class="key-desc">手刹起漂（攒氮气与漂移分）</span></div>
            <div class="key-item"><span class="kbd">SHIFT</span><span class="key-desc">按住使用氮气，漂移补充</span></div>
            <div class="key-item"><span class="kbd">C</span><span class="key-desc">切换视角（追尾/电影/车头）</span></div>
            <div class="key-item"><span class="kbd">1 2 3 4</span><span class="key-desc">驾驶中实时无缝切换四种天气</span></div>
            <div class="key-item"><span class="kbd">T</span><span class="key-desc">开关 120Hz 理工科物理遥测</span></div>
            <div class="key-item"><span class="kbd">R</span><span class="key-desc">紧急复位回当前赛道中心</span></div>
            <div class="key-item"><span class="kbd">ESC</span><span class="key-desc">暂停比赛 / 返回车库大厅</span></div>
          </div>
        </div>

        <div>
          <a href="./coast/CREDITS.txt" target="_blank" rel="noopener" style="float:right;color:#8ce9f5;font-size:12px">实景素材署名 ↗</a>
          <div class="section-tag">WEATHER-PHYSICS COUPLING · 动态物理天气引擎</div>
          <h2 style="font-size:20px;font-weight:900;font-style:italic;margin-top:2px;">视觉光影 × 轮胎动力学实时联动</h2>
          <p style="font-size:12px;color:#cbd5e1;margin-top:6px;line-height:1.5;">
            本作并非简单切换天空背景，而是将柏油路面镜面湿度、3D 雨滴粒子、海浪振幅与 120Hz 车辆物理引擎中的轮胎抓地力、风阻及侧风实时绑定：
          </p>
          <table class="physics-table">
            <thead>
              <tr>
                <th>天气模式</th>
                <th>抓地力系数</th>
                <th>路面镜面湿度</th>
                <th>操控与物理实测影响</th>
              </tr>
            </thead>
            <tbody>
              ${(['sunny', 'sunset', 'night', 'storm'] as WeatherId[])
                .map(id => {
                  const w = WEATHER_CONFIGS[id];
                  return `
                    <tr>
                      <td><strong>${w.name}</strong></td>
                      <td style="color:var(--fh-cyan);font-weight:800;">${Math.round(w.gripMultiplier * 100)}%</td>
                      <td>${Math.round(w.roadWetness * 100)}%</td>
                      <td style="color:#cbd5e1;">${w.subtitle}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  updateRaceHUD(state: VehicleState, lap: LapProgress, route:RouteGuide, nav:Guidance) {
    this.lapTextEl.textContent = `LAP ${Math.min(lap.currentLap, lap.totalLaps)} / ${lap.totalLaps}`;
    this.timerMainEl.textContent = formatTimeMs(lap.currentLapTimeMs);
    if (lap.bestLapTimeMs) {
      this.bestLapEl.textContent = formatTimeMs(lap.bestLapTimeMs);
    }

    this.speedDigitsEl.textContent = String(Math.round(state.speedKmh));
    this.gearBadgeEl.textContent = state.gear < 0 ? 'R' : String(state.gear);

    const rpmPct = Math.min(100, Math.max(8, ((state.rpm - 900) / 7600) * 100));
    this.rpmFillEl.style.width = `${rpmPct.toFixed(1)}%`;
    this.nitroFillEl.style.width = `${state.nitroAmount.toFixed(1)}%`;

    if (state.isDrifting || state.driftScoreCurrent > 25) {
      this.driftBannerEl.classList.remove('hidden');
      this.driftBannerEl.textContent = `甩尾漂移 DRIFT ×${state.driftCombo.toFixed(1)} · +${Math.round(
        state.driftScoreCurrent
      )} PTS`;
    } else {
      this.driftBannerEl.classList.add('hidden');
    }

    if (this.telemetryVisible) {
      const [fl, fr, rl, rr] = state.suspensionCompression;
      this.teleContentEl.innerHTML = `
        <div class="tele-row"><span>有效轮胎抓地力 μ</span><strong>${state.effectiveGrip.toFixed(2)}</strong></div>
        <div class="tele-row"><span>纵向 / 横向加速度</span><strong>${state.longitudinalG.toFixed(2)}G / ${state.lateralG.toFixed(2)}G</strong></div>
        <div class="tele-row"><span>漂移侧滑角 Slip</span><strong>${state.driftAngleDeg.toFixed(1)}°</strong></div>
        <div class="tele-row"><span>车身俯仰 / 侧倾</span><strong>${((state.pitch * 180) / Math.PI).toFixed(1)}° / ${((state.roll * 180) / Math.PI).toFixed(1)}°</strong></div>
        <div class="tele-row"><span>累计漂移总分</span><strong>${Math.round(state.driftScoreTotal)} PTS</strong></div>
        <div class="susp-grid">
          ${[
            ['左前 FL', fl],
            ['右前 FR', fr],
            ['左后 RL', rl],
            ['右后 RR', rr]
          ]
            .map(
              ([lbl, val]) => `
            <div class="susp-col">
              <div class="susp-bar"><div class="susp-fill" style="height:${Math.round(Number(val) * 100)}%"></div></div>
              <span>${lbl}</span>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    }

    this.navigation.draw(route,nav,state,lap);
  }

  get cleanView() { return this.root.style.display==='none'; }

  toggleCleanView(force?: boolean) {
    const hide = force ?? this.root.style.display !== 'none';
    this.root.style.display = hide ? 'none' : '';
  }

  showPauseModal() {
    this.toggleCleanView(false);
    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="modal-card">
        <div class="section-tag">RACE PAUSED · 比赛已暂停</div>
        <h2>鹭岛嘉年华暂停菜单</h2>
        <div class="result-stats" style="text-align:left;font-size:12.5px;color:#cbd5e1;">
          <div><strong>W/A/S/D 或 方向键</strong>：油门、刹车与转向</div>
          <div><strong>SPACE 手刹</strong>：甩尾漂移并快速充能氮气</div>
          <div><strong>SHIFT 氮气</strong>：开启双蓝焰极速推进</div>
          <div><strong>1 / 2 / 3 / 4</strong>：实时切换晴空 / 橘子海 / 骤雨 / 星夜</div>
          <div><strong>Tab / N</strong>：切换全程地图 / 路面引导线（青色循线、黄收油、红刹车）</div>
          <div><strong>C / T / R</strong>：切换视角 / 120Hz 物理遥测 / 赛道复位</div>
        </div>
        <div class="race-quality" role="group" aria-label="画质">
          <span>画质</span>
          <button data-quality="auto">自动</button>
          <button data-quality="fast">流畅优先</button>
          <button data-quality="high">画质优先</button>
        </div>
        <div class="modal-btns">
          <button class="btn-primary" id="modal-resume">继续飞驰</button>
          <button class="btn-secondary" id="modal-restart">重新发车</button>
          <button class="btn-secondary" id="modal-lobby">返回 3D 车库</button>
        </div>
      </div>
    `;
    const options = this.modalEl.querySelectorAll<HTMLButtonElement>('.race-quality button');
    const refresh = () => options.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.quality===this.quality)));
    options.forEach(btn=>btn.addEventListener('click',()=>{
      const mode=btn.dataset.quality;
      if(mode!=='auto' && mode!=='fast' && mode!=='high') return;
      this.quality=mode;
      this.handlers.onQuality(mode);
      refresh();
    }));
    refresh();
    this.modalEl.querySelector('#modal-resume')?.addEventListener('click', () => {
      this.modalEl.classList.add('hidden');
      this.handlers.onResumeRace();
    });
    this.modalEl.querySelector('#modal-restart')?.addEventListener('click', () => {
      this.modalEl.classList.add('hidden');
      this.handlers.onRestartRace();
    });
    this.modalEl.querySelector('#modal-lobby')?.addEventListener('click', () => {
      this.modalEl.classList.add('hidden');
      this.handlers.onExitToLobby();
    });
  }

  showFinishModal(lap: LapProgress, driftScoreTotal: number, trackName: string) {
    this.toggleCleanView(false);
    this.modalEl.classList.remove('hidden');
    this.modalEl.innerHTML = `
      <div class="modal-card">
        <div class="section-tag">${trackName} · 完赛结算</div>
        <h2>CHECKERED FLAG · 冲线完赛！</h2>
        ${lap.isNewRecord ? `<div class="record-banner">★ NEW TRACK RECORD · 刷新赛道历史最快纪录 ★</div>` : ''}
        <div class="result-stats">
          <div class="res-row"><span>总完赛用时</span><strong>${formatTimeMs(lap.totalRaceTimeMs)}</strong></div>
          <div class="res-row"><span>本场最快单圈</span><strong style="color:var(--fh-cyan)">${formatTimeMs(lap.bestLapTimeMs)}</strong></div>
          <div class="res-row"><span>漂移技术总分</span><strong style="color:var(--fh-gold)">${Math.round(driftScoreTotal)} PTS</strong></div>
        </div>
        <div class="modal-btns">
          <button class="btn-primary" id="finish-retry">再次挑战此赛道</button>
          <button class="btn-secondary" id="finish-lobby">返回嘉年华车库</button>
        </div>
      </div>
    `;
    this.modalEl.querySelector('#finish-retry')?.addEventListener('click', () => {
      this.modalEl.classList.add('hidden');
      this.handlers.onRestartRace();
    });
    this.modalEl.querySelector('#finish-lobby')?.addEventListener('click', () => {
      this.modalEl.classList.add('hidden');
      this.handlers.onExitToLobby();
    });
  }

  isModalOpen(): boolean {
    return !this.modalEl.classList.contains('hidden');
  }
}
