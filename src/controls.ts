export interface Bindings {
  /** Tangentkod, eller "Shift" för valfri shift-tangent. */
  sprintKey: string;
  /** Gamepad-knapp (standard mapping). 10 = tryck på vänster spak. */
  sprintPad: number;
  kickKey: string;
  kickPad: number;
  dynKey: string;
  dynPad: number;
  /** Byt spakar: vänster spak parerar brickan, höger spak går. */
  swapSticks: boolean;
}

export const DEFAULT_BINDINGS: Bindings = {
  sprintKey: 'Shift',
  sprintPad: 10,
  kickKey: 'KeyF',
  kickPad: 2,
  dynKey: 'KeyG',
  dynPad: 3,
  swapSticks: false,
};

/** Tangenter som redan används till gång, parering, bekräfta och paus. */
export const RESERVED_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyE',
  'KeyP',
  'KeyQ',
  'Space',
  'Enter',
  'Escape',
  'Backspace',
  'Tab',
]);

/** Knappar som redan har fast betydelse på kontrollen: A bekräfta, B tillbaka, Meny paus, styrkors. */
export const RESERVED_PAD = new Set([0, 1, 9, 12, 13, 14, 15]);

const PAD_NAMES: Record<number, string> = {
  0: 'A',
  1: 'B',
  2: 'X',
  3: 'Y',
  4: 'LB',
  5: 'RB',
  6: 'LT',
  7: 'RT',
  8: 'Bakåt',
  9: 'Meny',
  10: 'Vänster spak (tryck)',
  11: 'Höger spak (tryck)',
};

export function padLabel(button: number): string {
  return PAD_NAMES[button] ?? `Knapp ${button}`;
}

export function keyLabel(code: string): string {
  if (code === 'Shift') return 'Shift';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    ShiftLeft: 'Vänster Shift',
    ShiftRight: 'Höger Shift',
    ControlLeft: 'Ctrl',
    ControlRight: 'Ctrl',
    CapsLock: 'Caps Lock',
    Slash: '/',
    Period: '.',
    Comma: ',',
  };
  return map[code] ?? code;
}

const STORE = 'julfika.controls';

export function loadBindings(): Bindings {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const b = JSON.parse(raw) as Partial<Bindings>;
      return {
        sprintKey: typeof b.sprintKey === 'string' && !RESERVED_KEYS.has(b.sprintKey) ? b.sprintKey : DEFAULT_BINDINGS.sprintKey,
        sprintPad: Number.isInteger(b.sprintPad) && !RESERVED_PAD.has(b.sprintPad as number) ? (b.sprintPad as number) : DEFAULT_BINDINGS.sprintPad,
        kickKey: typeof b.kickKey === 'string' && !RESERVED_KEYS.has(b.kickKey) ? b.kickKey : DEFAULT_BINDINGS.kickKey,
        kickPad: Number.isInteger(b.kickPad) && !RESERVED_PAD.has(b.kickPad as number) ? (b.kickPad as number) : DEFAULT_BINDINGS.kickPad,
        dynKey: typeof b.dynKey === 'string' && !RESERVED_KEYS.has(b.dynKey) ? b.dynKey : DEFAULT_BINDINGS.dynKey,
        dynPad: Number.isInteger(b.dynPad) && !RESERVED_PAD.has(b.dynPad as number) ? (b.dynPad as number) : DEFAULT_BINDINGS.dynPad,
        swapSticks: !!b.swapSticks,
      };
    }
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_BINDINGS };
}

export function saveBindings(b: Bindings): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(b));
  } catch {
    /* ignore */
  }
}

/** Delad, levande uppsättning bindningar (muteras när spelaren kopplar om). */
export const bindings: Bindings = loadBindings();

export function resetBindings(): void {
  Object.assign(bindings, DEFAULT_BINDINGS);
  saveBindings(bindings);
}
