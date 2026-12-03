import { bindings, keyLabel, padLabel, resetBindings, saveBindings } from '../controls';
import type { Input } from '../input';
import { g } from './glyphs';
import { Screen, html, type Row } from './screen';

type Slot = 'sprintKey' | 'sprintPad' | 'kickKey' | 'kickPad' | 'dynKey' | 'dynPad';

const SLOTS: { slot: Slot; label: string; pad: boolean }[] = [
  { slot: 'sprintKey', label: 'Spring – tangentbord', pad: false },
  { slot: 'sprintPad', label: 'Spring – kontroll', pad: true },
  { slot: 'kickKey', label: 'Sparka ut Kåda – tangentbord', pad: false },
  { slot: 'kickPad', label: 'Sparka ut Kåda – kontroll', pad: true },
  { slot: 'dynKey', label: 'Dynamit på Kåda – tangentbord', pad: false },
  { slot: 'dynPad', label: 'Dynamit på Kåda – kontroll', pad: true },
];

const valueOf = (slot: Slot): string => {
  const v = bindings[slot];
  return typeof v === 'number' ? padLabel(v) : keyLabel(v);
};

export function controlsScreen(input: Input, onBack: () => void): Screen {
  const root = html(`
    <div class="panel controls-panel">
      <h2>Kontroller</h2>
      <p class="lead">Välj en rad och tryck bekräfta, tryck sedan den tangent eller knapp du vill använda. <b>Esc</b> eller <b>B</b> avbryter.</p>
      <div class="menu"></div>
      <p class="note controls-note"></p>
      <p class="hint">${g('nav')} välj &nbsp;·&nbsp; ${g('confirm')} ändra &nbsp;·&nbsp; ${g('back')} tillbaka</p>
    </div>`);
  const menu = root.querySelector('.menu')!;
  const note = root.querySelector('.controls-note') as HTMLElement;
  const rows: Row[] = [];
  const labels: HTMLElement[] = [];

  const render = () => {
    SLOTS.forEach((s, i) => (labels[i].innerHTML = `${s.label}: <b>${valueOf(s.slot)}</b>`));
    swapRow.el.innerHTML = `Spakar: <b>${bindings.swapSticks ? 'vänster parerar, höger går' : 'vänster går, höger parerar'}</b>`;
  };

  const listen = (index: number) => {
    const s = SLOTS[index];
    labels[index].innerHTML = `${s.label}: <b>${s.pad ? 'tryck en knapp på kontrollen…' : 'tryck en tangent…'}</b>`;
    note.textContent = '';
    const arm = () =>
      input.captureNext((c) => {
        if (c.kind === 'cancel') {
          note.textContent = '';
        } else if (c.kind === 'reserved') {
          note.textContent = 'Den tangenten/knappen används redan till något annat – välj en annan.';
        } else if (c.kind === 'key' && !s.pad) {
          (bindings as unknown as Record<string, string | number | boolean>)[s.slot] = c.code;
          saveBindings(bindings);
          note.textContent = `Sparat: ${keyLabel(c.code)}.`;
        } else if (c.kind === 'pad' && s.pad) {
          (bindings as unknown as Record<string, string | number | boolean>)[s.slot] = c.button;
          saveBindings(bindings);
          note.textContent = `Sparat: ${padLabel(c.button)}.`;
        } else {
          note.textContent = s.pad ? 'Tryck en knapp på kontrollen.' : 'Tryck en tangent på tangentbordet.';
          arm();
          return;
        }
        render();
        input.clearNav();
      });
    arm();
  };

  SLOTS.forEach((s, i) => {
    const el = html(`<button type="button" class="btn controls-row"></button>`);
    labels.push(el);
    rows.push({ el, kind: 'button', onActivate: () => listen(i) });
    menu.appendChild(el);
  });

  const swapRow: Row = {
    el: html(`<button type="button" class="btn controls-row"></button>`),
    kind: 'button',
    onActivate: () => {
      bindings.swapSticks = !bindings.swapSticks;
      saveBindings(bindings);
      note.textContent = bindings.swapSticks ? 'Vänster spak parerar brickan, höger spak går.' : 'Vänster spak går, höger spak parerar brickan.';
      render();
    },
  };
  menu.appendChild(swapRow.el);
  rows.push(swapRow);

  const resetEl = html(`<button type="button" class="btn">Återställ standard</button>`);
  const reset: Row = {
    el: resetEl,
    kind: 'button',
    onActivate: () => {
      resetBindings();
      note.textContent = 'Standardkontroller återställda.';
      render();
    },
  };
  const backEl = html(`<button type="button" class="btn primary">Tillbaka</button>`);
  const back: Row = { el: backEl, kind: 'button', onActivate: onBack };
  menu.append(resetEl, backEl);
  rows.push(reset, back);
  render();

  const s = new Screen(root, rows);
  s.onBack = () => {
    if (input.isCapturing) {
      input.captureNext(null);
      render();
      return;
    }
    onBack();
  };
  return s;
}
