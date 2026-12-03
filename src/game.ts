import * as THREE from 'three';
import { GameAudio } from './audio';
import { CameraRig } from './camera';
import { Effects } from './effects';
import { Input, type NavAction } from './input';
import { Round } from './round';
import { TrayView } from './trayView';
import { refreshGlyphs } from './ui/glyphs';
import { Hud } from './ui/hud';
import { ScreenHost, type Screen } from './ui/screen';
import { controlsScreen } from './ui/controlsScreen';
import {
  disconnectScreen,
  howToScreen,
  kitchenScreen,
  loadSettings,
  pauseScreen,
  resultsScreen,
  saveSettings,
  setupScreen,
  titleScreen,
  wrongDeskScreen,
  type Settings,
} from './ui/screens';
import { World } from './world';

export type GameState = 'title' | 'howto' | 'setup' | 'playing' | 'controls' | 'kitchen' | 'wrongdesk' | 'paused' | 'disconnect' | 'results';

const BEST_KEY = 'julfika.best';

export class Game {
  state: GameState = 'title';
  readonly input = new Input();
  readonly audio = new GameAudio();
  readonly world = new World();
  readonly cam = new CameraRig();
  readonly renderer: THREE.WebGLRenderer;
  readonly hud: Hud;
  readonly round: Round;
  private host: ScreenHost;
  private padChip: HTMLElement;
  private padChipTimer = 0;
  private settings: Settings = loadSettings();
  private last = performance.now();
  private clock = 0;
  private resumeTo: GameState = 'playing';
  private snowLayer: HTMLElement;
  private controlsFrom: 'title' | 'paused' = 'title';

  constructor(private root: HTMLElement) {
    const canvas = document.createElement('canvas');
    canvas.className = 'view';
    root.appendChild(canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;

    this.snowLayer = document.createElement('div');
    this.snowLayer.className = 'menu-snow';
    for (let i = 0; i < 46; i++) {
      const f = document.createElement('i');
      f.style.left = `${Math.random() * 100}%`;
      f.style.animationDuration = `${7 + Math.random() * 9}s`;
      f.style.animationDelay = `${-Math.random() * 14}s`;
      f.style.setProperty('--s', `${3 + Math.random() * 6}px`);
      f.style.setProperty('--dx', `${(Math.random() - 0.5) * 80}px`);
      this.snowLayer.appendChild(f);
    }
    root.appendChild(this.snowLayer);

    this.hud = new Hud(root);
    const screenEl = document.createElement('div');
    screenEl.className = 'screens hidden';
    root.appendChild(screenEl);
    this.host = new ScreenHost(screenEl);
    this.padChip = document.createElement('div');
    this.padChip.className = 'pad-chip';
    root.appendChild(this.padChip);

    const effects = new Effects(this.world.scene, this.world, this.audio);
    const trayView = new TrayView(this.world.scene);
    trayView.pivot.visible = false;
    this.round = new Round({
      scene: this.world.scene,
      world: this.world,
      cam: this.cam,
      input: this.input,
      audio: this.audio,
      hud: this.hud,
      effects,
      trayView,
      host: {
        openKitchen: (pre) => this.openKitchen(pre),
        openWrongDesk: (desk, right) => this.openWrongDesk(desk, right),
        onTimeUp: () => this.finishRound(),
      },
    });
    this.round.player.group.visible = false;

    this.bindEvents();
    this.resize();
    this.showTitle();
    requestAnimationFrame((t) => this.frame(t));
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resize());
    const unlock = () => {
      this.audio.unlock();
      this.audio.startMusic();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('gamepadconnected', unlock);
    this.input.onDeviceChange = (d) => {
      this.hud.refreshDevice(d);
      refreshGlyphs(this.root, d);
    };
    this.input.onPadFound = (name) => {
      this.audio.unlock();
      const short = /xbox/i.test(name) ? 'Xbox-kontroll' : 'Handkontroll';
      this.padChip.textContent = `${short} hittad – tryck A för att välja`;
      this.padChip.classList.add('show');
      window.clearTimeout(this.padChipTimer);
      this.padChipTimer = window.setTimeout(() => this.padChip.classList.remove('show'), 5000);
    };
    this.input.onPadLost = () => {
      if (this.input.device !== 'gamepad') return;
      if (this.state === 'playing' || this.state === 'kitchen' || this.state === 'wrongdesk' || this.state === 'paused') {
        this.openDisconnect();
      }
    };
    window.addEventListener('blur', () => {
      if (this.state === 'playing') this.openPause();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.openPause();
    });
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.cam.resize(w, h);
  }

  private show(screen: Screen, state: GameState): void {
    this.state = state;
    screen.onRowsChanged = () => refreshGlyphs(screen.root, this.input.device);
    this.host.show(screen);
    refreshGlyphs(this.root, this.input.device);
    this.input.clearNav();
    this.snowLayer.classList.toggle('on', state === 'title' || state === 'howto' || state === 'setup' || state === 'results' || (state === 'controls' && this.controlsFrom === 'title'));
  }

  private best(): number {
    try {
      return Number(localStorage.getItem(BEST_KEY) ?? 0) || 0;
    } catch {
      return 0;
    }
  }

  private setBest(v: number): void {
    try {
      localStorage.setItem(BEST_KEY, String(v));
    } catch {
      /* ignore */
    }
  }

  showTitle(): void {
    this.round.stop();
    this.show(
      titleScreen({
        onPlay: () => this.showSetup(),
        onHow: () => this.showHow(),
        onControls: () => this.openControls('title'),
        onMute: () => this.audio.toggleMute(),
        muted: this.audio.muted,
        best: this.best(),
      }),
      'title',
    );
  }

  private openControls(from: 'title' | 'paused'): void {
    this.controlsFrom = from;
    const back = () => {
      this.audio.back();
      if (from === 'title') this.showTitle();
      else this.openPause();
    };
    this.show(controlsScreen(this.input, back), 'controls');
  }

  private showHow(): void {
    this.show(howToScreen(() => this.showTitle()), 'howto');
  }

  private showSetup(): void {
    this.show(
      setupScreen(this.settings, {
        onStart: (s) => this.startRound(s),
        onBack: () => this.showTitle(),
        onChange: () => saveSettings(this.settings),
      }),
      'setup',
    );
  }

  startRound(settings: Settings): void {
    this.settings = settings;
    saveSettings(settings);
    this.audio.unlock();
    this.audio.startMusic();
    this.host.hide();
    this.snowLayer.classList.remove('on');
    this.round.start(settings);
    this.hud.refreshDevice(this.input.device);
    this.state = 'playing';
    this.input.clearNav();
  }

  private closeModal(): void {
    this.host.hide();
    this.state = 'playing';
    this.input.clearNav();
  }

  private openKitchen(preselect?: number): void {
    this.round.kitchenOpened();
    const a = this.audio;
    this.show(
      kitchenScreen(
        {
          orders: () => this.round.orders.orders,
          nameOf: (i) => this.round.names[i],
          onTake: (order, loadout) => {
            this.round.loadFromKitchen(order, loadout);
            this.closeModal();
          },
          onClose: () => {
            a.back();
            this.closeModal();
          },
          sound: { click: () => a.click(), pick: () => a.pick(), back: () => a.back(), bad: () => a.bad() },
        },
        preselect,
      ),
      'kitchen',
    );
  }

  private openWrongDesk(desk: number, right: number): void {
    const names = this.round.names;
    this.show(
      wrongDeskScreen(names[desk], names[right], {
        onContinue: () => this.closeModal(),
        onKitchen: () => {
          this.round.chooseReturnToKitchen();
          this.closeModal();
        },
      }),
      'wrongdesk',
    );
  }

  private openPause(): void {
    this.show(
      pauseScreen({
        onResume: () => this.closeModal(),
        onRestart: () => this.startRound(this.settings),
        onControls: () => this.openControls('paused'),
        onMenu: () => this.showTitle(),
        onMute: () => this.audio.toggleMute(),
        muted: this.audio.muted,
      }),
      'paused',
    );
  }

  private openDisconnect(): void {
    this.show(
      disconnectScreen({
        onContinue: () => {
          this.input.device = 'keyboard';
          this.input.onDeviceChange?.('keyboard');
          this.closeModal();
        },
        onMenu: () => this.showTitle(),
      }),
      'disconnect',
    );
  }

  private finishRound(): void {
    const prevBest = this.best();
    const score = this.round.score;
    const newBest = score > prevBest;
    if (newBest) this.setBest(score);
    const data = this.round.results(Math.max(prevBest, score), newBest);
    this.audio.fanfare();
    this.round.stop();
    this.show(
      resultsScreen(data, {
        onAgain: () => this.startRound(this.settings),
        onMenu: () => this.showTitle(),
      }),
      'results',
    );
  }

  private frame(now: number): void {
    const dt = Math.min(0.05, Math.max(0.0005, (now - this.last) / 1000));
    this.last = now;
    this.clock += dt;
    this.input.update(dt);
    const nav: NavAction[] = this.input.consumeNav();

    if (this.state === 'playing') {
      for (const a of nav) {
        if (this.state !== 'playing') break;
        if (a === 'pause') this.openPause();
        else if (a === 'confirm') this.round.interact();
        else if (a === 'kick') this.round.interactKick();
        else if (a === 'dynamite') this.round.interactDynamite();
      }
      if (this.state === 'playing') this.round.update(dt);
    } else {
      for (const a of nav) this.host.current?.nav(a);
      this.world.update(dt);
      if (this.state === 'title' || this.state === 'howto' || (this.state === 'controls' && this.controlsFrom === 'title') || this.state === 'setup' || this.state === 'results') {
        this.cam.orbit(this.clock);
      }
    }
    this.renderer.render(this.world.scene, this.cam.camera);
    requestAnimationFrame((t) => this.frame(t));
  }
}
