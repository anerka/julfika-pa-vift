export type NavAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'pause' | 'prev' | 'next';
export type Device = 'keyboard' | 'gamepad';

const DEADZONE = 0.22;
const REPEAT_FIRST = 0.38;
const REPEAT_NEXT = 0.12;

function radial(x: number, y: number): { x: number; y: number } {
  const m = Math.hypot(x, y);
  if (m < DEADZONE) return { x: 0, y: 0 };
  const s = Math.min(1, (m - DEADZONE) / (1 - DEADZONE)) / m;
  return { x: x * s, y: y * s };
}

export class Input {
  device: Device = 'keyboard';
  padFound = false;
  padName = '';
  /** Gå: x = höger, y = framåt (upp). */
  move = { x: 0, y: 0 };
  /** Tippa bricka/överkropp (svår nivå): x = höger, y = framåt. */
  tilt = { x: 0, y: 0 };
  onDeviceChange: ((d: Device) => void) | null = null;
  onPadFound: ((name: string) => void) | null = null;
  onPadLost: (() => void) | null = null;

  private keys = new Set<string>();
  private queue: NavAction[] = [];
  private padButtons: boolean[] = [];
  private navHeld: Partial<Record<NavAction, { t: number; started: boolean }>> = {};
  private padIndex = -1;

  constructor() {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('gamepadconnected', (e) => {
      this.padIndex = e.gamepad.index;
      this.padFound = true;
      this.padName = e.gamepad.id;
      this.onPadFound?.(e.gamepad.id);
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      if (e.gamepad.index === this.padIndex) {
        this.padIndex = -1;
        this.padFound = false;
        this.onPadLost?.();
      }
    });
  }

  private setDevice(d: Device): void {
    if (this.device !== d) {
      this.device = d;
      this.onDeviceChange?.(d);
    }
  }

  private typing(): boolean {
    const el = document.activeElement;
    return !!el && el.tagName === 'INPUT';
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (down) this.setDevice('keyboard');
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const code = e.code;
    const typing = this.typing();
    if (down) {
      if (code === 'ArrowUp') this.push('up');
      else if (code === 'ArrowDown') this.push('down');
      else if (!typing) {
        if (code === 'ArrowLeft') this.push('left');
        else if (code === 'ArrowRight') this.push('right');
      }
      if (code === 'Enter' || (!typing && (code === 'KeyE' || code === 'Space'))) this.push('confirm');
      else if (code === 'Escape') this.push('pause');
      else if (!typing && code === 'Backspace') this.push('back');
      else if (!typing && code === 'KeyP') this.push('pause');
      else if (!typing && code === 'KeyQ') this.push('prev');
      else if (!typing && code === 'KeyW' && !e.repeat) this.push('next');
    }
    if (!typing && (code.startsWith('Arrow') || code === 'Space' || code === 'Tab')) e.preventDefault();
    if (typing && (code === 'ArrowUp' || code === 'ArrowDown')) e.preventDefault();
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  private push(a: NavAction): void {
    this.queue.push(a);
  }

  consumeNav(): NavAction[] {
    const q = this.queue;
    this.queue = [];
    return q;
  }

  clearNav(): void {
    this.queue = [];
  }

  private pad(): Gamepad | null {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    if (this.padIndex >= 0 && pads[this.padIndex]) return pads[this.padIndex];
    for (const p of pads) {
      if (p && p.connected) {
        this.padIndex = p.index;
        if (!this.padFound) {
          this.padFound = true;
          this.padName = p.id;
          this.onPadFound?.(p.id);
        }
        return p;
      }
    }
    return null;
  }

  update(dt: number): void {
    const typing = this.typing();
    const k = this.keys;
    let mx = 0;
    let my = 0;
    let tx = 0;
    let ty = 0;
    if (!typing) {
      if (k.has('ArrowLeft')) mx -= 1;
      if (k.has('ArrowRight')) mx += 1;
      if (k.has('ArrowUp')) my += 1;
      if (k.has('ArrowDown')) my -= 1;
      if (k.has('KeyA')) tx -= 1;
      if (k.has('KeyD')) tx += 1;
      if (k.has('KeyW')) ty += 1;
      if (k.has('KeyS')) ty -= 1;
    }
    const kl = Math.hypot(mx, my) || 1;
    mx /= kl;
    my /= kl;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;

    const pad = this.pad();
    let padMove = { x: 0, y: 0 };
    let padTilt = { x: 0, y: 0 };
    if (pad) {
      const b = (i: number) => !!pad.buttons[i] && pad.buttons[i].pressed;
      const ax = pad.axes;
      const left = radial(ax[0] ?? 0, -(ax[1] ?? 0));
      padTilt = radial(ax[2] ?? 0, -(ax[3] ?? 0));
      const dpad = { x: (b(15) ? 1 : 0) - (b(14) ? 1 : 0), y: (b(12) ? 1 : 0) - (b(13) ? 1 : 0) };
      padMove = Math.hypot(dpad.x, dpad.y) > 0 ? dpad : left;

      const now = pad.buttons.map((x) => !!x && x.pressed);
      const anyNew = now.some((p, i) => p && !this.padButtons[i]);
      const stickActive = Math.hypot(left.x, left.y) > 0.5 || Math.hypot(padTilt.x, padTilt.y) > 0.5;
      if (anyNew || stickActive) this.setDevice('gamepad');
      const edge = (i: number, a: NavAction) => {
        if (now[i] && !this.padButtons[i]) this.push(a);
      };
      edge(0, 'confirm');
      edge(1, 'back');
      edge(9, 'pause');
      edge(4, 'prev');
      edge(5, 'next');
      this.padButtons = now;

      const dirs: [NavAction, boolean][] = [
        ['up', b(12) || left.y > 0.6],
        ['down', b(13) || left.y < -0.6],
        ['left', b(14) || left.x < -0.6],
        ['right', b(15) || left.x > 0.6],
      ];
      for (const [a, held] of dirs) this.repeat(a, held, dt);
    }

    const useKeyboard = Math.hypot(mx, my) > 0 || (this.device === 'keyboard' && !pad);
    const mv = useKeyboard ? { x: mx, y: my } : padMove;
    this.move = Math.hypot(padMove.x, padMove.y) > Math.hypot(mv.x, mv.y) ? padMove : mv;
    this.tilt = Math.hypot(padTilt.x, padTilt.y) > Math.hypot(tx, ty) ? padTilt : { x: tx, y: ty };
  }

  private repeat(a: NavAction, held: boolean, dt: number): void {
    const s = this.navHeld[a];
    if (!held) {
      delete this.navHeld[a];
      return;
    }
    if (!s) {
      this.navHeld[a] = { t: 0, started: false };
      this.push(a);
      return;
    }
    s.t += dt;
    const need = s.started ? REPEAT_NEXT : REPEAT_FIRST;
    if (s.t >= need) {
      s.t = 0;
      s.started = true;
      this.push(a);
    }
  }
}
