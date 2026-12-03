import {
  CHARACTERS,
  CHARACTER_IDS,
  DEFAULT_NAMES,
  DIFFICULTIES,
  DIFFICULTY_INFO,
  ITEMS,
  ITEM_KINDS,
  type CharacterId,
  type Difficulty,
  type ItemKind,
  parseDifficulty,
} from '../config';
import type { Order } from '../orders';
import { canAddToLoadout, type Loadout } from '../tray';
import { g } from './glyphs';
import { Screen, html, type Row } from './screen';

export interface Settings {
  character: CharacterId;
  difficulty: Difficulty;
  names: string[];
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem('julfika.settings');
    if (raw) {
      const s = JSON.parse(raw) as Partial<Settings>;
      return {
        character: s.character && CHARACTERS[s.character] ? s.character : 'martin',
        difficulty: parseDifficulty(s.difficulty),
        names: [0, 1, 2, 3].map((i) => (s.names?.[i] ?? (i === 0 ? 'Elias' : '')).toString().slice(0, 14)),
      };
    }
  } catch {
    /* ignore */
  }
  return { character: 'martin', difficulty: 'latt', names: ['Elias', '', '', ''] };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem('julfika.settings', JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function resolvedNames(s: Settings): string[] {
  return s.names.map((n, i) => (n.trim() ? n.trim() : DEFAULT_NAMES[i]));
}

const btnRow = (label: string, cls = '', onActivate?: () => void): Row => {
  const el = html(`<button type="button" class="btn ${cls}">${label}</button>`);
  return { el, kind: 'button', onActivate };
};

export function titleScreen(cb: { onPlay(): void; onHow(): void; onControls(): void; onMute(): boolean; muted: boolean; best: number }): Screen {
  const root = html(`
    <div class="panel title-panel">
      <div class="logo"><span class="logo-top">Julfika</span><span class="logo-bottom">på vift</span></div>
      <p class="lead">Kontoret doftar pepparkakor och glögg. Bär fikabrickan genom korridorerna, balansera julmusten
      och leverera till rätt kollega innan tomten kommer!</p>
      <div class="menu"></div>
      <p class="best"></p>
      <p class="hint">Välj med ${g('nav')} &nbsp;·&nbsp; Bekräfta med ${g('confirm')}</p>
    </div>`);
  const menu = root.querySelector('.menu')!;
  const play = btnRow('Spela', 'primary', cb.onPlay);
  const how = btnRow('Så spelar du', '', cb.onHow);
  const controls = btnRow('Kontroller', '', cb.onControls);
  const mute = btnRow(cb.muted ? 'Ljud: av' : 'Ljud: på', '', () => {
    const m = cb.onMute();
    mute.el.textContent = m ? 'Ljud: av' : 'Ljud: på';
  });
  [play, how, controls, mute].forEach((r) => menu.appendChild(r.el));
  (root.querySelector('.best') as HTMLElement).textContent = cb.best > 0 ? `Ditt bästa resultat: ${cb.best} poäng` : '';
  return new Screen(root, [play, how, controls, mute]);
}

export function howToScreen(onBack: () => void): Screen {
  const root = html(`
    <div class="panel how-panel">
      <h2>Så spelar du</h2>
      <div class="cols">
        <div>
          <h3>Uppdraget</h3>
          <ol class="steps">
            <li>Gå till <b>köksdatorn</b> och välj en beställning.</li>
            <li>Packa brickan – exakt det kollegan beställt.</li>
            <li>Balansera brickan genom korridoren och leverera till rätt skrivbord.</li>
            <li>Full poäng ger du genom rätt antal och <b>fulla</b> julmustglas.</li>
          </ol>
          <p>Balansmätaren: <b>linjen</b> visar brickans lutning, <b>pricken</b> visar åt vilket håll lasten glider. Brickan <b>driver hela tiden åt ett håll</b> och gungar när du går – parera hela vägen, annars glider allt av.</p>
          <p><b>Kåda</b> (kontorshunden): ${g('confirm')} tar upp honom (utan bricka). Bär honom till fönstret vid granen: ${g('confirm')} <b>kastar ut</b> honom, ${g('kick')} <b>sparkar ut</b> honom. Eller ${g('dynamite')} <b>tänd en dynamitstav</b>, ${g('confirm')} stoppa den i halsen på honom och spring – du har <b>3 sekunder</b>! <b>Grinchen</b> dyker upp ibland – spring ifrån honom med ${g('sprint')}!</p>
        </div>
        <div>
          <h3>Tangentbord</h3>
          <p>Gå: <kbd class="key">←</kbd><kbd class="key">↑</kbd><kbd class="key">↓</kbd><kbd class="key">→</kbd></p>
          <p>Parera brickan: <kbd class="key">W</kbd><kbd class="key">A</kbd><kbd class="key">S</kbd><kbd class="key">D</kbd></p>
          <p>Spring: <kbd class="key">Shift</kbd> &nbsp; Sparka ut Kåda: <kbd class="key">F</kbd> &nbsp; Dynamit: <kbd class="key">G</kbd></p>
          <p>Använd/bekräfta: <kbd class="key">E</kbd> &nbsp; Paus/tillbaka: <kbd class="key">Esc</kbd></p>
          <h3>Xbox-kontroll</h3>
          <p>Gå: vänster spak &nbsp; Parera brickan: höger spak &nbsp; Spring: tryck <b>vänster spak</b> (L3)</p>
          <p>Sparka ut Kåda: <span class="pad x">X</span> &nbsp; Dynamit: <span class="pad y">Y</span> &nbsp; <small>(alla knappar kan ändras under Kontroller)</small></p>
          <p>Använd/bekräfta: <span class="pad a">A</span> &nbsp; Tillbaka: <span class="pad b">B</span> &nbsp; Paus: <span class="pad menu">☰</span></p>
          <p>Menyer: styrkors eller vänster spak. ±10 nötter: <span class="pad bumper">LB</span><span class="pad bumper">RB</span></p>
        </div>
      </div>
      <div class="menu"></div>
    </div>`);
  const back = btnRow('Tillbaka', 'primary', onBack);
  root.querySelector('.menu')!.appendChild(back.el);
  const s = new Screen(root, [back]);
  s.onBack = onBack;
  return s;
}

export function setupScreen(
  settings: Settings,
  cb: { onStart(s: Settings): void; onBack(): void; onChange(): void },
): Screen {
  const root = html(`
    <div class="panel setup-panel">
      <h2>Förbered rundan</h2>
      <div class="field"><div class="field-label">Karaktär</div><div class="cards chars"></div></div>
      <div class="field"><div class="field-label">Svårighet</div><div class="cards diffs"></div><p class="diff-text"></p></div>
      <div class="field"><div class="field-label">Dina fyra kollegor</div><div class="names"></div></div>
      <div class="menu"></div>
      <p class="hint">${g('nav')} välj &nbsp;·&nbsp; ${g('adjust')} ändra &nbsp;·&nbsp; ${g('confirm')} bekräfta &nbsp;·&nbsp; ${g('back')} tillbaka</p>
    </div>`);

  const charCards = root.querySelector('.chars')!;
  const charEls: HTMLElement[] = [];
  const renderChars = () => charEls.forEach((el, i) => el.classList.toggle('selected', CHARACTER_IDS[i] === settings.character));
  CHARACTER_IDS.forEach((id) => {
    const c = CHARACTERS[id];
    const col = '#' + c.shirt.toString(16).padStart(6, '0');
    const el = html(`
      <div class="card char">
        <div class="avatar" style="--shirt:${col}"><i class="hat"></i><i class="face"></i><i class="body"></i></div>
        <b>${c.name}</b><small>${c.tagline}</small>
      </div>`);
    el.addEventListener('click', () => {
      settings.character = id;
      renderChars();
      cb.onChange();
    });
    charCards.appendChild(el);
    charEls.push(el);
  });
  renderChars();
  const charRow: Row = {
    el: charCards.parentElement!,
    kind: 'choice',
    onLeft: () => {
      const i = CHARACTER_IDS.indexOf(settings.character);
      settings.character = CHARACTER_IDS[(i + CHARACTER_IDS.length - 1) % CHARACTER_IDS.length];
      renderChars();
      cb.onChange();
    },
    onRight: () => {
      const i = CHARACTER_IDS.indexOf(settings.character);
      settings.character = CHARACTER_IDS[(i + 1) % CHARACTER_IDS.length];
      renderChars();
      cb.onChange();
    },
  };
  charRow.onActivate = charRow.onRight;

  const diffCards = root.querySelector('.diffs')!;
  const diffText = root.querySelector('.diff-text') as HTMLElement;
  const diffEls: HTMLElement[] = [];
  const diffs: Difficulty[] = DIFFICULTIES;
  const renderDiff = () => {
    diffEls.forEach((el, i) => el.classList.toggle('selected', diffs[i] === settings.difficulty));
    diffText.textContent = DIFFICULTY_INFO[settings.difficulty].text;
  };
  diffs.forEach((d) => {
    const el = html(`<div class="card diff"><b>${DIFFICULTY_INFO[d].label}</b></div>`);
    el.addEventListener('click', () => {
      settings.difficulty = d;
      renderDiff();
      cb.onChange();
    });
    diffCards.appendChild(el);
    diffEls.push(el);
  });
  renderDiff();
  const stepDiff = (dir: number) => {
    const i = diffs.indexOf(settings.difficulty);
    settings.difficulty = diffs[(i + dir + diffs.length) % diffs.length];
    renderDiff();
    cb.onChange();
  };
  const diffRow: Row = {
    el: diffCards.parentElement!,
    kind: 'choice',
    onLeft: () => stepDiff(-1),
    onRight: () => stepDiff(1),
    onActivate: () => stepDiff(1),
  };

  const namesEl = root.querySelector('.names')!;
  const nameRows: Row[] = [0, 1, 2, 3].map((i) => {
    const el = html(`
      <label class="name-row"><span>Skrivbord ${i + 1}</span>
      <input type="text" maxlength="14" autocomplete="off" spellcheck="false" placeholder="${DEFAULT_NAMES[i]}" value="${settings.names[i] ?? ''}" /></label>`);
    const input = el.querySelector('input')!;
    input.addEventListener('input', () => {
      settings.names[i] = input.value;
      cb.onChange();
    });
    namesEl.appendChild(el);
    return { el, kind: 'text', input } as Row;
  });

  const start = btnRow('Starta rundan!', 'primary', () => cb.onStart(settings));
  const back = btnRow('Tillbaka', '', cb.onBack);
  root.querySelector('.menu')!.append(start.el, back.el);

  const s = new Screen(root, [charRow, diffRow, ...nameRows, start, back]);
  s.onBack = cb.onBack;
  return s;
}

export function pauseScreen(cb: { onResume(): void; onRestart(): void; onControls(): void; onMenu(): void; onMute(): boolean; muted: boolean; title?: string; note?: string }): Screen {
  const root = html(`
    <div class="panel small-panel">
      <h2>${cb.title ?? 'Paus'}</h2>
      <p class="lead">${cb.note ?? 'Ta en klunk glögg. Tiden står still.'}</p>
      <div class="menu"></div>
    </div>`);
  const rows = [
    btnRow('Fortsätt', 'primary', cb.onResume),
    btnRow('Starta om rundan', '', cb.onRestart),
    btnRow('Kontroller', '', cb.onControls),
    btnRow(cb.muted ? 'Ljud: av' : 'Ljud: på', '', () => {
      const m = cb.onMute();
      rows[3].el.textContent = m ? 'Ljud: av' : 'Ljud: på';
    }),
    btnRow('Huvudmeny', '', cb.onMenu),
  ];
  rows.forEach((r) => root.querySelector('.menu')!.appendChild(r.el));
  const s = new Screen(root, rows);
  s.onBack = cb.onResume;
  return s;
}

export function disconnectScreen(cb: { onContinue(): void; onMenu(): void }): Screen {
  const root = html(`
    <div class="panel small-panel">
      <h2>Handkontrollen försvann</h2>
      <p class="lead">Spelet pausades. Koppla in kontrollen igen och tryck på en knapp – eller fortsätt med tangentbordet.</p>
      <div class="menu"></div>
    </div>`);
  const rows = [btnRow('Fortsätt på tangentbordet', 'primary', cb.onContinue), btnRow('Huvudmeny', '', cb.onMenu)];
  rows.forEach((r) => root.querySelector('.menu')!.appendChild(r.el));
  return new Screen(root, rows);
}

export function wrongDeskScreen(deskName: string, rightName: string, cb: { onContinue(): void; onKitchen(): void }): Screen {
  const root = html(`
    <div class="panel small-panel">
      <h2>Fel skrivbord!</h2>
      <p class="lead"><b>${deskName}</b> skakar på huvudet: &quot;Det där är inte till mig – det är till ${rightName}.&quot;<br/>Du behåller brickan.</p>
      <div class="menu"></div>
    </div>`);
  const rows = [
    btnRow(`Leverera resten till ${rightName}`, 'primary', cb.onContinue),
    btnRow('Tillbaka till köket', '', cb.onKitchen),
  ];
  rows.forEach((r) => root.querySelector('.menu')!.appendChild(r.el));
  const s = new Screen(root, rows);
  s.onBack = cb.onContinue;
  return s;
}

export interface ResultData {
  score: number;
  deliveries: number;
  perfect: number;
  bonus: number;
  spilledGlasses: number;
  lost: number;
  best: number;
  newBest: boolean;
  name: string;
}

export function resultsScreen(d: ResultData, cb: { onAgain(): void; onMenu(): void }): Screen {
  const verdict =
    d.score >= 400 ? 'Tomtens favoritservitör!' : d.score >= 250 ? 'Riktigt bra julfika!' : d.score >= 100 ? 'Hyfsat – lite spill hör julen till.' : 'Nästa gång går det bättre – ta det lugnt med brickan!';
  const root = html(`
    <div class="panel results-panel">
      <h2>Tiden är ute!</h2>
      <div class="big-score">${d.score}<small>poäng</small></div>
      <p class="lead">${verdict}</p>
      ${d.newBest ? '<p class="newbest">Nytt personbästa!</p>' : ''}
      <ul class="stats">
        <li><span>Servitör</span><b>${d.name}</b></li>
        <li><span>Leveranser</span><b>${d.deliveries}</b></li>
        <li><span>Perfekta leveranser</span><b>${d.perfect}</b></li>
        <li><span>Bonus (vilsen besökare)</span><b>${d.bonus}</b></li>
        <li><span>Spilld julmust</span><b>${d.spilledGlasses.toFixed(1)} glas</b></li>
        <li><span>Tappade saker</span><b>${d.lost} st</b></li>
        <li><span>Bästa resultat</span><b>${d.best}</b></li>
      </ul>
      <div class="menu"></div>
    </div>`);
  const rows = [btnRow('Ny runda', 'primary', cb.onAgain), btnRow('Huvudmeny', '', cb.onMenu)];
  rows.forEach((r) => root.querySelector('.menu')!.appendChild(r.el));
  return new Screen(root, rows);
}

export interface KitchenCallbacks {
  orders(): Order[];
  nameOf(deskIndex: number): string;
  onTake(order: Order, loadout: Loadout): void;
  onClose(): void;
  sound: { click(): void; pick(): void; back(): void; bad(): void };
}

export function kitchenScreen(cb: KitchenCallbacks, preselect?: number): Screen {
  const root = html(`<div class="panel kitchen-panel"></div>`);
  const screen = new Screen(root, []);
  screen.onNavSound = () => cb.sound.click();
  let chosen: Order | null = null;
  let loadout: Loadout = {};

  const hint = (extra = '') => `<p class="hint">${g('nav')} välj &nbsp;·&nbsp; ${g('confirm')} bekräfta &nbsp;·&nbsp; ${g('back')} stäng ${extra}</p>`;

  const showOrders = (focus = 0) => {
    chosen = null;
    const orders = cb.orders();
    root.innerHTML = `<h2>Köksdatorn – beställningar</h2>
      <p class="lead">${orders.length ? 'Välj vilken beställning du vill packa.' : 'Inga beställningar just nu – nya kommer snart!'}</p>
      <div class="order-list"></div><div class="menu"></div>${hint()}`;
    const list = root.querySelector('.order-list')!;
    const rows: Row[] = orders.map((o) => {
      const el = html(
        `<button type="button" class="order-card"><span class="who">Till ${cb.nameOf(o.deskIndex)} <small>skrivbord ${o.deskIndex + 1}</small></span>
         <span class="what">${ITEM_KINDS.filter((k) => (o.items[k] ?? 0) > 0)
           .map((k) => ITEMS[k].noun(o.items[k] as number))
           .join(' &nbsp;+&nbsp; ')}</span></button>`,
      );
      list.appendChild(el);
      return {
        el,
        kind: 'button' as const,
        onActivate: () => {
          cb.sound.pick();
          showPack(o);
        },
      };
    });
    const close = btnRow('Stäng', rows.length ? '' : 'primary', cb.onClose);
    root.querySelector('.menu')!.appendChild(close.el);
    rows.push(close);
    screen.setRows(rows, Math.min(focus, rows.length - 1));
  };

  const showPack = (order: Order) => {
    chosen = order;
    loadout = {};
    root.innerHTML = `<h2>Packa brickan till ${cb.nameOf(order.deskIndex)}</h2>
      <p class="lead">Lägg på exakt det som beställts. Nötter och mandlar går i tiotal med ${g('prev')} ${g('next')}.</p>
      <div class="pack-list"></div><div class="menu"></div>
      <p class="hint">${g('nav')} välj rad &nbsp;·&nbsp; ${g('adjust')} ±1 &nbsp;·&nbsp; ${g('prev')}${g('next')} ±10 (nötter) &nbsp;·&nbsp; ${g('back')} tillbaka</p>`;
    const list = root.querySelector('.pack-list')!;
    const rows: Row[] = [];
    const updaters: (() => void)[] = [];
    ITEM_KINDS.forEach((kind) => {
      const def = ITEMS[kind];
      const el = html(`
        <div class="pack-row">
          <span class="pk-name">${def.label}</span>
          <span class="pk-ordered"></span>
          <span class="pk-ctl"><button type="button" class="mini" data-d="-1">−</button><b class="pk-n">0</b><button type="button" class="mini" data-d="1">+</button></span>
          ${def.bigStep > 1 ? '<span class="pk-big"><button type="button" class="mini" data-d="-10">−10</button><button type="button" class="mini" data-d="10">+10</button></span>' : '<span class="pk-big"></span>'}
        </div>`);
      const nEl = el.querySelector('.pk-n') as HTMLElement;
      const ordEl = el.querySelector('.pk-ordered') as HTMLElement;
      const change = (d: number) => {
        const cur = loadout[kind] ?? 0;
        if (d > 0) {
          const add = canAddToLoadout(loadout, kind, d);
          if (add === 0) {
            cb.sound.bad();
            flash(root, cur >= def.max ? `Max ${def.max} av ${def.label.toLowerCase()}.` : 'Brickan är full!');
            return;
          }
          loadout[kind] = cur + add;
        } else {
          loadout[kind] = Math.max(0, cur + d);
        }
        cb.sound.click();
        refresh();
      };
      const update = () => {
        const n = loadout[kind] ?? 0;
        const want = order.items[kind] ?? 0;
        nEl.textContent = String(n);
        ordEl.textContent = want ? `beställt ${want}` : 'ej beställt';
        el.classList.toggle('ok', want > 0 && n === want);
        el.classList.toggle('over', n > want);
        el.classList.toggle('want', want > 0);
      };
      updaters.push(update);
      el.querySelectorAll<HTMLButtonElement>('.mini').forEach((b) => b.addEventListener('click', () => change(Number(b.dataset.d))));
      list.appendChild(el);
      rows.push({
        el,
        kind: 'item',
        onLeft: () => change(-1),
        onRight: () => change(1),
        onActivate: () => change(1),
        onPrev: () => change(def.bigStep > 1 ? -10 : -1),
        onNext: () => change(def.bigStep > 1 ? 10 : 1),
      });
    });
    const refresh = () => updaters.forEach((u) => u());
    refresh();
    const done = btnRow('Klar – ta brickan', 'primary', () => {
      const total = ITEM_KINDS.reduce((a, k) => a + (loadout[k] ?? 0), 0);
      if (total === 0) {
        cb.sound.bad();
        flash(root, 'Brickan är tom!');
        return;
      }
      cb.sound.pick();
      cb.onTake(order, { ...loadout });
    });
    const back = btnRow('Tillbaka till beställningar', '', () => {
      cb.sound.back();
      showOrders();
    });
    root.querySelector('.menu')!.append(done.el, back.el);
    rows.push(done, back);
    screen.setRows(rows, 0);
  };

  screen.onBack = () => {
    if (chosen) {
      cb.sound.back();
      showOrders();
    } else cb.onClose();
  };

  const orders = cb.orders();
  const pre = preselect !== undefined ? orders.find((o) => o.id === preselect) : undefined;
  if (pre) showPack(pre);
  else showOrders();
  return screen;
}

function flash(root: HTMLElement, text: string): void {
  let el = root.querySelector('.flash') as HTMLElement | null;
  if (!el) {
    el = document.createElement('div');
    el.className = 'flash';
    root.appendChild(el);
  }
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}
