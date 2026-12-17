import { RouteGuide } from '../physics/routeGuide';
import { TRACKS, TRACK_LIST } from '../data/tracks';
import { VEHICLES } from '../data/vehicles';
import { WEATHER_CONFIGS } from '../data/weather';
import { createPhysicsWorld, SplineTrack } from '../physics';
import { HorizonRenderEngine } from '../render/renderEngine';
import { HorizonSoundEngine } from '../audio/soundEngine';
import { HorizonUIManager } from '../ui/horizonUI';
import type {
  ControlInput,
  PhysicsWorldAPI,
  TrackId,
  VehicleId,
  WeatherId
} from '../types/game';

type AppMode = 'lobby' | 'racing' | 'paused' | 'finished';

export class HorizonGameApp {
  private trackId: TrackId = 'yanwu-coast';
  private vehicleId: VehicleId = 'egret-gt';
  private weatherId: WeatherId = 'sunset';
  private mode: AppMode = 'lobby';

  private route: RouteGuide;
  private readonly physics: PhysicsWorldAPI;
  private readonly renderer: HorizonRenderEngine;
  private readonly sound: HorizonSoundEngine;
  private readonly ui: HorizonUIManager;

  private readonly trackLengthsKm: Record<TrackId, number>;
  private readonly keys = new Set<string>();

  // Showroom mouse orbit drag
  private isDraggingOrbit = false;
  private lastPointerX = 0;
  private pendingOrbitDelta = 0;

  // Co-driver trigger state trackers
  private lastKnownLap = 1;
  private wasGrounded = true;
  private announcedDrift = false;
  private lastHud = 0;
  private lastFrameTime = performance.now();

  constructor(container: HTMLElement) {
    // Precompute exact spline lengths for all 3 Xiamen circuits
    this.trackLengthsKm = {
      'yanwu-coast': new SplineTrack(TRACKS['yanwu-coast']).lengthMeters / 1000,
      'gulang-hairpin': new SplineTrack(TRACKS['gulang-hairpin']).lengthMeters / 1000,
      'egret-neon-bridge': new SplineTrack(TRACKS['egret-neon-bridge']).lengthMeters / 1000
    };

    this.physics = createPhysicsWorld({
      track: TRACKS[this.trackId],
      vehicle: VEHICLES[this.vehicleId],
      weather: WEATHER_CONFIGS[this.weatherId]
    });

    this.renderer = new HorizonRenderEngine(
      container,
      VEHICLES[this.vehicleId],
      WEATHER_CONFIGS[this.weatherId]
    );

    this.sound = new HorizonSoundEngine();

    this.ui = new HorizonUIManager(container, {
      onSelectTrack: id => this.selectTrack(id),
      onSelectVehicle: id => this.selectVehicle(id),
      onSelectWeather: id => this.selectWeather(id, true),
      onStartRace: () => this.startRace(),
      onRestartRace: () => this.restartRace(),
      onExitToLobby: () => this.exitToLobby(),
      onPauseRace: () => this.pauseRace(),
      onResumeRace: () => {
        if (this.mode === 'paused') this.mode = 'racing';
      },
      onCycleCamera: () => {
        this.sound.playUiClick(740);
        const nextMode = this.renderer.cycleCameraMode();
        this.ui.setCameraModeLabel(nextMode);
      },
      onToggleTelemetry: () => {
        this.sound.playUiClick(620);
        this.ui.toggleTelemetryPanel();
      },
      onQuality: mode => this.renderer.setQuality(mode),
      onToggleMute: () => this.sound.toggleMute(),
      onToggleMusic: () => this.sound.toggleMusic()
    });

    this.sound.setRadioCallback(line => {
      this.ui.showCoDriverToast(line);
    });

    // Load initial track geometry & sync UI
    const samples = this.physics.getTrackSamples(960);
    this.route = new RouteGuide(samples,this.physics.getTrackLengthMeters());
    this.renderer.loadTrack(this.trackId, samples, this.physics.getTrackLengthMeters());
    this.syncLobbyUI(samples);

    this.bindInputEvents(container);
    requestAnimationFrame(this.loop);
  }

  private syncLobbyUI(samples = this.physics.getTrackSamples(960)) {
    this.ui.syncLobbyState({
      trackId: this.trackId,
      vehicleId: this.vehicleId,
      weatherId: this.weatherId,
      records: this.physics.getAllTrackRecords(),
      trackLengthsKm: this.trackLengthsKm,
      trackSamples: samples
    });
  }

  private selectTrack(id: TrackId) {
    this.sound.unlock();
    this.sound.playUiClick(680);
    this.trackId = id;
    const spec = TRACKS[id];
    this.physics.setTrack(spec, spec.defaultLaps);
    const samples = this.physics.getTrackSamples(960);
    this.route = new RouteGuide(samples,this.physics.getTrackLengthMeters());
    this.renderer.loadTrack(id, samples, this.physics.getTrackLengthMeters());

    // Also switch to the circuit's signature weather so the 3D showroom preview pops!
    this.selectWeather(spec.recommendedWeather, false);
    this.syncLobbyUI(samples);
  }

  private selectVehicle(id: VehicleId) {
    this.sound.unlock();
    this.sound.playUiClick(760);
    this.vehicleId = id;
    const spec = VEHICLES[id];
    this.physics.setVehicle(spec);
    this.renderer.setVehicle(spec);
    this.sound.setVehicleProfile(id);
    this.syncLobbyUI();
  }

  private selectWeather(id: WeatherId, speak = true) {
    this.sound.unlock();
    this.sound.playUiClick(580);
    this.weatherId = id;
    const cfg = WEATHER_CONFIGS[id];
    this.physics.setWeather(cfg);
    this.renderer.setWeather(cfg, false);
    this.ui.syncWeatherPills(id);

    if (speak && this.mode === 'racing') {
      const keyMap: Record<WeatherId, 'weather_sunny' | 'weather_sunset' | 'weather_storm' | 'weather_night'> = {
        sunny: 'weather_sunny',
        sunset: 'weather_sunset',
        storm: 'weather_storm',
        night: 'weather_night'
      };
      this.sound.speakCoDriver(keyMap[id], true);
    }
  }

  private startRace() {
    this.sound.unlock();
    this.sound.playUiClick(880);
    this.renderer.clearTrails();
    this.physics.resetRace();
    const state = this.physics.getVehicleState();
    this.renderer.snapCameraToVehicle(state);

    const record = this.physics.getTrackRecord(this.trackId);
    this.ui.showRaceHUD(TRACKS[this.trackId].name, record?.bestLapTimeMs ?? null);

    this.lastKnownLap = 1;
    this.wasGrounded = true;
    this.announcedDrift = false;
    this.mode = 'racing';

    this.lastFrameTime = performance.now();
    this.sound.speakCoDriver('race_start', true);
  }

  private restartRace() {
    this.sound.playUiClick(820);
    this.renderer.clearTrails();
    this.physics.resetRace();
    const state = this.physics.getVehicleState();
    this.renderer.snapCameraToVehicle(state);
    const record = this.physics.getTrackRecord(this.trackId);
    this.ui.showRaceHUD(TRACKS[this.trackId].name, record?.bestLapTimeMs ?? null);
    this.lastKnownLap = 1;
    this.wasGrounded = true;
    this.announcedDrift = false;
    this.mode = 'racing';
    this.sound.speakCoDriver('race_start', true);
  }

  private exitToLobby() {
    this.sound.playUiClick(520);
    this.mode = 'lobby';
    this.syncLobbyUI();
    this.ui.showLobby();
  }

  private pauseRace() {
    if (this.mode !== 'racing') return;
    this.mode = 'paused';
    this.keys.clear();
    this.ui.showPauseModal();
  }

  private bindInputEvents(container: HTMLElement) {
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.isDraggingOrbit = false;
      this.pauseRace();
    });
    window.addEventListener('keydown', e => {
      this.sound.unlock();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);

      if (e.code==='Tab' && this.mode==='racing') e.preventDefault();
      if (e.repeat) return;
      if (this.mode==='racing' && e.code==='Tab') this.ui.navigation.toggleMap();
      if (this.mode==='racing' && e.code==='KeyN') this.ui.navigation.toggleLine();

      if (e.code === 'KeyH' && (this.mode === 'lobby' || this.mode === 'racing')) {
        this.ui.toggleCleanView();
      } else if (e.code === 'Digit1') this.selectWeather('sunny', true);
      else if (e.code === 'Digit2') this.selectWeather('sunset', true);
      else if (e.code === 'Digit3') this.selectWeather('storm', true);
      else if (e.code === 'Digit4') this.selectWeather('night', true);
      else if (e.code === 'KeyC' && this.mode === 'racing') {
        const nextMode = this.renderer.cycleCameraMode();
        this.ui.setCameraModeLabel(nextMode);
      } else if (e.code === 'KeyT' && this.mode === 'racing') {
        this.ui.toggleTelemetryPanel();
      } else if (e.code === 'KeyM') {
        const on = this.sound.toggleMusic();
        const btn = document.querySelector('#btn-music');
        if (btn) btn.textContent = `电台音乐: ${on ? '开' : '关'} [M]`;
      } else if (e.code === 'Escape') {
        if (this.mode === 'racing') {
          this.pauseRace();
        } else if (this.mode === 'paused') {
          this.mode = 'racing';
          this.ui.showRaceHUD(
            TRACKS[this.trackId].name,
            this.physics.getTrackRecord(this.trackId)?.bestLapTimeMs ?? null
          );
        }
      }
    });

    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
    });

    // Showroom 360° turntable orbit drag
    container.addEventListener('pointerdown', e => {
      this.sound.unlock();
      if (this.mode !== 'lobby') return;
      const target = e.target as HTMLElement;
      if (target.closest('button, .track-card, .car-pick-card, .glass-panel, .nav-tabs')) return;
      this.isDraggingOrbit = true;
      this.lastPointerX = e.clientX;
    });

    window.addEventListener('pointermove', e => {
      if (!this.isDraggingOrbit || this.mode !== 'lobby') return;
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.pendingOrbitDelta -= dx * 0.0065;
    });

    window.addEventListener('pointerup', () => {
      this.isDraggingOrbit = false;
    });
  }

  private readControlInput(): ControlInput {
    const throttle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    return {
      throttle,
      brake,
      steer: right - left,
      handbrake: this.keys.has('Space'),
      nitro: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      reset: this.keys.has('KeyR')
    };
  }

  private loop = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    const weatherCfg = WEATHER_CONFIGS[this.weatherId];

    if (this.mode === 'lobby') {
      const orbitDelta = this.pendingOrbitDelta;
      this.pendingOrbitDelta = 0;
      this.renderer.renderShowroomFrame(dt, orbitDelta, intensity => this.sound.playThunder(intensity));
      this.sound.updateDrivingAudio(null, 0, weatherCfg.rainIntensity, false);
      requestAnimationFrame(this.loop);
      return;
    }

    const input = this.mode === 'racing' ? this.readControlInput() : {
      throttle: 0,
      brake: 0,
      steer: 0,
      handbrake: false,
      nitro: false,
      reset: false
    };

    if (this.mode === 'racing') {
      this.physics.step(dt, input);
    }

    const vState = this.physics.getVehicleState();
    const lap = this.physics.getLapProgress();

    // Event-driven AI Co-Driver Egret-07 voice callouts
    if (this.mode === 'racing') {
      if (vState.isDrifting && vState.driftScoreCurrent > 180 && !this.announcedDrift) {
        this.announcedDrift = true;
        this.sound.speakCoDriver('drift_combo');
      } else if (!vState.isDrifting && vState.driftScoreCurrent === 0) {
        this.announcedDrift = false;
      }

      if (this.wasGrounded && !vState.isGrounded && vState.currentZone === 'jump') {
        this.sound.speakCoDriver('airtime_jump');
      }
      this.wasGrounded = vState.isGrounded;

      if (lap.currentLap > this.lastKnownLap && !lap.isFinished) {
        this.lastKnownLap = lap.currentLap;
        if (lap.currentLap === lap.totalLaps) {
          this.sound.speakCoDriver('final_lap', true);
        }
      }

      if (lap.isFinished) {
        this.mode = 'finished';
        this.ui.showFinishModal(lap, vState.driftScoreTotal, TRACKS[this.trackId].name);
        this.sound.speakCoDriver(lap.isNewRecord ? 'new_record' : 'race_finish', true);
      }
    }

    const nav = this.route.read(vState, lap);
    this.renderer.setGuidance(this.route,nav,this.mode==='racing' && !this.ui.cleanView && this.ui.navigation.lineVisible);
    this.renderer.renderRaceFrame(dt, vState, input.brake > 0, intensity => this.sound.playThunder(intensity));
    if (now - this.lastHud >= 32 || lap.isFinished) {
      this.ui.updateRaceHUD(vState,lap,this.route,nav);
      this.lastHud = now;
    }
    this.sound.updateDrivingAudio(vState, input.throttle, weatherCfg.rainIntensity, this.mode === 'racing');

    requestAnimationFrame(this.loop);
  };
}

// Keep TRACK_LIST referenced for dev tools inspection if needed
export { TRACK_LIST };
