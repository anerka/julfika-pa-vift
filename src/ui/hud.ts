import { CELL, DESKS, GRADES, ITEMS, ITEM_KINDS, KITCHEN_PC, MAP, MAP_H, MAP_W, ROUND_SECONDS, TREE_POS, type Difficulty } from '../config';
import type { Device } from '../input';
import type { Order } from '../orders';
import { Tray } from '../tray';
import { g, refreshGlyphs } from './glyphs';

type ToastKind = 'info' | 'good' | 'bad' | 'event';

export type PointDir = 'up' | 'down' | 'left' | 'right';

const MAP_PX = 5;

export class Hud {
  root: HTMLElement;
  private timeEl: HTMLElement;
  private scoreEl: HTMLElement;
  private objEl: HTMLElement;
  private promptEl: HTMLElement;
  private toastEl: HTMLElement;
  private bubbleEl: HTMLElement;
  private resultEl: HTMLElement;
  private visitorEl: HTMLElement;
  private trayEl: HTMLElement;
  private balanceEl: HTMLElement;
  private modeEl: HTMLElement;
  private staminaEl: HTMLElement;
  private chaseEl: HTMLElement;
  private fuseEl: HTMLElement;
  private lastFuse = '';
  private lastChase = '';
  private meter: HTMLCanvasElement;
  private minimap: HTMLCanvasElement;
  private toastTimer = 0;
  private bubbleTimer = 0;
  private resultTimer = 0;
  private lastTrayHtml = '';
  private lastPrompt = '';
  private lastObj = '';
  private lastTime = -1;
  private lastScore = -1;
  private mapBase: HTMLCanvasElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud hidden';
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="pill"><span class="lbl">Tid</span><b class="h-time">3:00</b></div>
        <div class="pill"><span class="lbl">Poäng</span><b class="h-score">0</b></div>
        <div class="objective h-obj"></div>
      </div>
      <canvas class="minimap" width="${MAP_W * MAP_PX}" height="${MAP_H * MAP_PX}"></canvas>
      <div class="mode-chip h-mode"></div>
      <div class="stamina h-stamina"><span>Spring</span><div class="st-bar"><i></i></div><span class="st-key">${g('sprint')}</span></div>
      <div class="chase h-chase"></div>
      <div class="fuse h-fuse"></div>
      <div class="hud-bottom">
        <div class="balance h-balance">
          <canvas class="meter" width="170" height="170"></canvas>
          <div class="tray-panel h-tray"></div>
        </div>
      </div>
      <div class="prompt h-prompt"></div>
      <div class="toast h-toast"></div>
      <div class="bubble h-bubble"></div>
      <div class="result-card h-result"></div>
      <div class="visitor h-visitor"></div>`;
    parent.appendChild(this.root);
    const q = <T extends HTMLElement>(s: string) => this.root.querySelector(s) as T;
    this.timeEl = q('.h-time');
    this.scoreEl = q('.h-score');
    this.objEl = q('.h-obj');
    this.promptEl = q('.h-prompt');
    this.toastEl = q('.h-toast');
    this.bubbleEl = q('.h-bubble');
    this.resultEl = q('.h-result');
    this.visitorEl = q('.h-visitor');
    this.trayEl = q('.h-tray');
    this.balanceEl = q('.h-balance');
    this.modeEl = q('.h-mode');
    this.staminaEl = q('.h-stamina');
    this.chaseEl = q('.h-chase');
    this.fuseEl = q('.h-fuse');
    this.meter = q('.meter');
    this.minimap = q('.minimap');
    this.mapBase = document.createElement('canvas');
    this.mapBase.width = this.minimap.width;
    this.mapBase.height = this.minimap.height;
    this.drawMapBase();
  }

  show(): void {
    this.root.classList.remove('hidden');
  }
  hide(): void {
    this.root.classList.add('hidden');
  }

  reset(difficulty: Difficulty): void {
    this.lastTime = -1;
    this.lastScore = -1;
    this.lastTrayHtml = '';
    this.lastPrompt = '';
    this.lastObj = '';
    this.setChase(null);
    this.setFuse(null);
    this.toastEl.classList.remove('show');
    this.bubbleEl.classList.remove('show');
    this.resultEl.classList.remove('show');
    this.hideVisitor();
    this.modeEl.textContent = `${GRADES[difficulty].label} nivå`;
  }

  private device: Device = 'keyboard';

  refreshDevice(device: Device): void {
    this.device = device;
    refreshGlyphs(this.root, device);
  }

  setStamina(frac: number, sprinting: boolean, tired: boolean): void {
    const bar = this.staminaEl.querySelector('.st-bar i') as HTMLElement;
    bar.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
    this.staminaEl.classList.toggle('active', sprinting);
    this.staminaEl.classList.toggle('tired', tired);
    this.staminaEl.classList.toggle('full', frac >= 0.999 && !sprinting);
  }

  setFuse(htmlText: string | null): void {
    const v = htmlText ?? '';
    if (v === this.lastFuse) return;
    this.lastFuse = v;
    this.fuseEl.innerHTML = v;
    this.fuseEl.classList.toggle('show', !!v);
  }

  setChase(htmlText: string | null): void {
    const v = htmlText ?? '';
    if (v === this.lastChase) return;
    this.lastChase = v;
    this.chaseEl.innerHTML = v;
    refreshGlyphs(this.chaseEl, this.device);
    this.chaseEl.classList.toggle('show', !!v);
  }

  setTime(seconds: number): void {
    const s = Math.max(0, Math.ceil(seconds));
    if (s === this.lastTime) return;
    this.lastTime = s;
    this.timeEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    this.timeEl.parentElement!.classList.toggle('urgent', s <= 20);
  }

  setScore(score: number): void {
    if (score === this.lastScore) return;
    this.lastScore = score;
    this.scoreEl.textContent = String(score);
    this.scoreEl.parentElement!.classList.remove('pop');
    void this.scoreEl.offsetWidth;
    this.scoreEl.parentElement!.classList.add('pop');
  }

  setObjective(text: string): void {
    if (text === this.lastObj) return;
    this.lastObj = text;
    this.objEl.innerHTML = text;
    refreshGlyphs(this.objEl, this.device);
  }

  setPrompt(htmlText: string | null): void {
    const v = htmlText ?? '';
    if (v === this.lastPrompt) return;
    this.lastPrompt = v;
    this.promptEl.innerHTML = v;
    refreshGlyphs(this.promptEl, this.device);
    this.promptEl.classList.toggle('show', !!v);
  }

  toast(text: string, kind: ToastKind = 'info', ms = 2400): void {
    this.toastEl.textContent = text;
    this.toastEl.className = `toast h-toast show ${kind}`;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  say(who: string, text: string, ms = 2600): void {
    this.bubbleEl.innerHTML = `<b>${who}:</b> ${text}`;
    this.bubbleEl.classList.add('show');
    window.clearTimeout(this.bubbleTimer);
    this.bubbleTimer = window.setTimeout(() => this.bubbleEl.classList.remove('show'), ms);
  }

  showResult(d: { name: string; comment: string; points: number; perfect: boolean; extra?: string }): void {
    this.resultEl.innerHTML = `
      <div class="rc-head"><b>${d.name}</b><span class="rc-points ${d.perfect ? 'perfect' : ''}">+${d.points}</span></div>
      <p>&quot;${d.comment}&quot;</p>${d.perfect ? '<p class="rc-perfect">Perfekt leverans!</p>' : ''}${d.extra ? `<p class="rc-extra">${d.extra}</p>` : ''}`;
    this.resultEl.classList.add('show');
    window.clearTimeout(this.resultTimer);
    this.resultTimer = window.setTimeout(() => this.resultEl.classList.remove('show'), 5200);
  }

  showVisitor(question: string): void {
    this.visitorEl.innerHTML = `
      <div class="v-box">
        <div class="v-title">En vilsen besökare!</div>
        <div class="v-question">${question}</div>
        <div class="v-pad">
          <span data-d="up">▲</span><span data-d="left">◀</span><span class="v-me">Du</span><span data-d="right">▶</span><span data-d="down">▼</span>
        </div>
        <div class="v-bar"><i></i></div>
        <p class="hint">Peka med ${g('move')} – släpp först riktningen</p>
      </div>`;
    refreshGlyphs(this.visitorEl, this.device);
    this.visitorEl.classList.add('show');
  }

  setVisitorBar(frac: number, neutralNeeded: boolean): void {
    const bar = this.visitorEl.querySelector('.v-bar i') as HTMLElement | null;
    if (bar) bar.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
    this.visitorEl.classList.toggle('wait-neutral', neutralNeeded);
  }

  setVisitorDir(dir: PointDir | null): void {
    this.visitorEl.querySelectorAll<HTMLElement>('[data-d]').forEach((el) => el.classList.toggle('on', el.dataset.d === dir));
  }

  hideVisitor(): void {
    this.visitorEl.classList.remove('show');
    this.visitorEl.innerHTML = '';
  }

  setMeterVisible(v: boolean): void {
    this.balanceEl.classList.toggle('show', v);
  }

  drawMeter(tray: Tray): void {
    const ctx = this.meter.getContext('2d')!;
    const w = this.meter.width;
    const c = w / 2;
    const R = c - 10;
    ctx.clearRect(0, 0, w, w);
    const grd = ctx.createRadialGradient(c, c, 4, c, c, R);
    grd.addColorStop(0, 'rgba(18,40,60,0.92)');
    grd.addColorStop(1, 'rgba(8,20,32,0.92)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffd54f';
    ctx.stroke();
    const scale = (s: number) => (s / 0.8) * R;
    const warn = tray.warnLevel() * R;
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ff5252';
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(c, c, warn, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(c - R, c);
    ctx.lineTo(c + R, c);
    ctx.moveTo(c, c - R);
    ctx.lineTo(c, c + R);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, R * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // Linjen = brickans lutning (nedåt-riktning). Skärmens upp = framåt/kamerariktning hanteras av anroparen.
    const tx = tray.tiltX;
    const tz = tray.tiltZ;
    const tl = Math.min(R, scale(Math.hypot(tx, tz) * 1.4));
    const ang = Math.atan2(tz, tx);
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8ee0ff';
    ctx.beginPath();
    ctx.moveTo(c - Math.cos(ang) * tl * 0.5, c - Math.sin(ang) * tl * 0.5);
    ctx.lineTo(c + Math.cos(ang) * tl, c + Math.sin(ang) * tl);
    ctx.stroke();

    const sx = tray.slopeX;
    const sz = tray.slopeZ;
    const m = Math.hypot(sx, sz);
    const dm = Math.min(R - 6, scale(m));
    const dx = m > 1e-6 ? (sx / m) * dm : 0;
    const dz = m > 1e-6 ? (sz / m) * dm : 0;
    const danger = dm >= warn;
    ctx.fillStyle = danger ? '#ff5252' : m > tray.warnLevel() * 0.8 * 0.6 ? '#ffb74d' : '#76ff7a';
    ctx.beginPath();
    ctx.arc(c + dx, c + dz, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  /** Ritar balansmätaren i kameraorientering: `yaw` roterar världens x/z till skärmens upp/höger. */
  drawMeterRotated(tray: Tray, yaw: number): void {
    const proxy = new Tray(tray.mode);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    // världens (x,z) -> skärm (höger, ner): höger = (-cos, sin)·v, framåt = (sin, cos)·v
    const rot = (x: number, z: number) => ({ x: -cos * x + sin * z, z: -(sin * x + cos * z) });
    const t = rot(tray.tiltX, tray.tiltZ);
    const s = rot(tray.slopeX, tray.slopeZ);
    proxy.tiltX = t.x;
    proxy.tiltZ = t.z;
    proxy.slopeX = s.x;
    proxy.slopeZ = s.z;
    proxy.items = tray.items;
    this.drawMeter(proxy);
  }

  updateTrayPanel(tray: Tray, order: Order | null): void {
    if (!order && !tray.hasCargo) {
      this.setMeterVisible(false);
      return;
    }
    this.setMeterVisible(true);
    const counts = tray.counts();
    const fills = tray.glassFills();
    let out = `<div class="tp-title">På brickan</div>`;
    for (const kind of ITEM_KINDS) {
      const want = order?.items[kind] ?? 0;
      const have = counts[kind];
      if (!want && !have) continue;
      const cls = want === have ? 'ok' : have > want ? 'over' : 'miss';
      out += `<div class="tp-row ${cls}"><span>${ITEMS[kind].label}</span><b>${have}${order ? ` / ${want}` : ''}</b></div>`;
      if (kind === 'julmust' && fills.length) {
        out += `<div class="tp-glasses">${fills
          .map((f) => `<i class="glass"><u style="height:${Math.round(f * 100)}%"></u></i>`)
          .join('')}</div>`;
      }
    }
    if (out !== this.lastTrayHtml) {
      this.lastTrayHtml = out;
      this.trayEl.innerHTML = out;
    }
  }

  setModeChipDevice(text: string): void {
    void text;
  }

  private drawMapBase(): void {
    const ctx = this.mapBase.getContext('2d')!;
    ctx.fillStyle = 'rgba(8,16,28,0.85)';
    ctx.fillRect(0, 0, this.mapBase.width, this.mapBase.height);
    for (let r = 0; r < MAP_H; r++) {
      for (let c = 0; c < MAP_W; c++) {
        if (MAP[r][c] === '.') {
          ctx.fillStyle = '#6b7f94';
          ctx.fillRect(c * MAP_PX, r * MAP_PX, MAP_PX, MAP_PX);
        }
      }
    }
  }

  drawMinimap(player: { x: number; z: number; heading: number }, names: string[], target: { x: number; z: number } | null, dog: { x: number; z: number } | null, grinch: { x: number; z: number } | null, t: number): void {
    const ctx = this.minimap.getContext('2d')!;
    ctx.drawImage(this.mapBase, 0, 0);
    const px = (x: number) => (x / CELL) * MAP_PX;
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4fc3f7';
    ctx.fillRect(px(KITCHEN_PC.x) - 7, px(KITCHEN_PC.z) - 4, 14, 8);
    ctx.fillStyle = '#04283c';
    ctx.fillText('K', px(KITCHEN_PC.x), px(KITCHEN_PC.z));
    DESKS.forEach((d, i) => {
      ctx.fillStyle = '#ffd54f';
      ctx.fillRect(px(d.x) - 8, px(d.z) - 5, 16, 10);
      ctx.fillStyle = '#3b2a00';
      ctx.fillText((names[i] ?? '?').slice(0, 1).toUpperCase(), px(d.x), px(d.z));
    });
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath();
    ctx.arc(px(TREE_POS.x), px(TREE_POS.z), 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText('★', px(TREE_POS.x), px(TREE_POS.z));
    if (target) {
      ctx.strokeStyle = '#ffeb3b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px(target.x), px(target.z), 7 + Math.sin(t * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (dog) {
      ctx.fillStyle = '#c98a4b';
      ctx.beginPath();
      ctx.arc(px(dog.x), px(dog.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (grinch) {
      ctx.fillStyle = '#7cb342';
      ctx.strokeStyle = '#c62828';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px(grinch.x), px(grinch.z), 5 + Math.sin(t * 9) * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(px(player.x), px(player.z));
    ctx.rotate(-player.heading);
    ctx.fillStyle = '#ff5252';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.lineTo(-5, -5);
    ctx.lineTo(5, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

export const ROUND_LABEL = `${Math.floor(ROUND_SECONDS / 60)}:00`;
