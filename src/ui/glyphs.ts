import { bindings, keyLabel, padLabel } from '../controls';
import type { Device } from '../input';

export type GlyphName = 'confirm' | 'back' | 'pause' | 'move' | 'tilt' | 'prev' | 'next' | 'nav' | 'adjust' | 'sprint' | 'kick' | 'dynamite';

const key = (t: string) => `<kbd class="key">${t}</kbd>`;
const btn = (t: string, cls: string) => `<span class="pad ${cls}">${t}</span>`;

export function glyph(name: GlyphName, device: Device): string {
  if (device === 'gamepad') {
    switch (name) {
      case 'confirm':
        return btn('A', 'a');
      case 'back':
        return btn('B', 'b');
      case 'pause':
        return btn('☰', 'menu');
      case 'move':
        return bindings.swapSticks ? btn('R', 'stick') + '<span class="gl-text">höger spak</span>' : btn('L', 'stick') + '<span class="gl-text">vänster spak</span>';
      case 'tilt':
        return bindings.swapSticks ? btn('L', 'stick') + '<span class="gl-text">vänster spak</span>' : btn('R', 'stick') + '<span class="gl-text">höger spak</span>';
      case 'sprint':
        return bindings.sprintPad >= 10 ? btn(bindings.sprintPad === 10 ? 'L3' : 'R3', 'stick') : btn(padLabel(bindings.sprintPad), 'a');
      case 'kick':
        return btn(padLabel(bindings.kickPad), 'b');
      case 'dynamite':
        return btn(padLabel(bindings.dynPad), 'y');
      case 'prev':
        return btn('LB', 'bumper');
      case 'next':
        return btn('RB', 'bumper');
      case 'nav':
        return btn('✚', 'dpad');
      case 'adjust':
        return btn('◀', 'dpad') + btn('▶', 'dpad');
    }
  }
  switch (name) {
    case 'confirm':
      return key('E');
    case 'back':
      return key('Esc');
    case 'pause':
      return key('Esc');
    case 'move':
      return key('←') + key('↑') + key('↓') + key('→');
    case 'tilt':
      return key('W') + key('A') + key('S') + key('D');
    case 'prev':
      return key('Q');
    case 'next':
      return key('W');
    case 'sprint':
      return key(keyLabel(bindings.sprintKey));
    case 'kick':
      return key(keyLabel(bindings.kickKey));
    case 'dynamite':
      return key(keyLabel(bindings.dynKey));
    case 'nav':
      return key('↑') + key('↓');
    case 'adjust':
      return key('←') + key('→');
  }
  return '';
}

export function refreshGlyphs(root: ParentNode, device: Device): void {
  root.querySelectorAll<HTMLElement>('[data-g]').forEach((el) => {
    el.innerHTML = glyph(el.dataset.g as GlyphName, device);
  });
}

export function g(name: GlyphName): string {
  return `<span class="gl" data-g="${name}"></span>`;
}
