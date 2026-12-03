import type { NavAction } from '../input';

export interface Row {
  el: HTMLElement;
  kind: 'button' | 'choice' | 'text' | 'item';
  onActivate?: () => void;
  onLeft?: () => void;
  onRight?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  input?: HTMLInputElement;
}

export class Screen {
  focus = 0;
  onBack: (() => void) | null = null;
  onNavSound: (() => void) | null = null;
  onRowsChanged: (() => void) | null = null;

  constructor(public root: HTMLElement, public rows: Row[] = []) {
    this.bindRows();
  }

  setRows(rows: Row[], focus = 0): void {
    this.rows = rows;
    this.bindRows();
    this.setFocus(focus, false);
    this.onRowsChanged?.();
  }

  private bindRows(): void {
    this.rows.forEach((row, i) => {
      row.el.addEventListener('mouseenter', () => {
        if (this.focus !== i) this.setFocus(i, false);
      });
      if (row.kind === 'button') row.el.addEventListener('click', () => row.onActivate?.());
    });
  }

  setFocus(i: number, announce = true): void {
    if (!this.rows.length) return;
    this.focus = Math.max(0, Math.min(this.rows.length - 1, i));
    this.rows.forEach((r, idx) => r.el.classList.toggle('focused', idx === this.focus));
    const row = this.rows[this.focus];
    if (row.input) row.input.focus();
    else if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    if (announce) this.onNavSound?.();
    row.el.scrollIntoView?.({ block: 'nearest' });
  }

  nav(a: NavAction): void {
    const row = this.rows[this.focus];
    switch (a) {
      case 'up':
        this.setFocus(this.focus - 1 < 0 ? this.rows.length - 1 : this.focus - 1);
        break;
      case 'down':
        this.setFocus(this.focus + 1 >= this.rows.length ? 0 : this.focus + 1);
        break;
      case 'left':
        row?.onLeft?.();
        break;
      case 'right':
        row?.onRight?.();
        break;
      case 'prev':
        row?.onPrev?.();
        break;
      case 'next':
        row?.onNext?.();
        break;
      case 'confirm':
        if (row?.kind === 'text') this.setFocus(this.focus + 1);
        else row?.onActivate?.();
        break;
      case 'back':
      case 'pause':
        this.onBack?.();
        break;
    }
  }
}

export class ScreenHost {
  current: Screen | null = null;

  constructor(private el: HTMLElement) {}

  show(screen: Screen): void {
    this.el.innerHTML = '';
    this.el.appendChild(screen.root);
    this.el.classList.remove('hidden');
    this.current = screen;
    screen.setFocus(screen.focus, false);
  }

  hide(): void {
    this.el.classList.add('hidden');
    this.el.innerHTML = '';
    this.current = null;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  get visible(): boolean {
    return this.current !== null;
  }
}

export function html<T extends HTMLElement = HTMLElement>(s: string): T {
  const t = document.createElement('template');
  t.innerHTML = s.trim();
  return t.content.firstElementChild as T;
}
