import * as THREE from 'three';
import type { GameAudio } from './audio';
import { CameraRig } from './camera';
import { ColleagueChatter } from './colleagues';
import { CHARACTERS, DESKS, GRADES, PLAYER_START, ROUND_SECONDS, type Difficulty } from './config';
import type { Effects } from './effects';
import { EventManager, type EventCtx } from './events';
import type { Input } from './input';
import { OrderBook, scoreDelivery, type Order } from './orders';
import { Player } from './player';
import { Tray, type Loadout, type TrayEvent } from './tray';
import type { TrayView } from './trayView';
import { g } from './ui/glyphs';
import type { Hud } from './ui/hud';
import { resolvedNames, type ResultData, type Settings } from './ui/screens';
import type { Pt, World } from './world';

export interface RoundHost {
  openKitchen(preselect?: number): void;
  openWrongDesk(deskIndex: number, rightIndex: number): void;
  onTimeUp(): void;
}

export interface RoundDeps {
  scene: THREE.Scene;
  world: World;
  cam: CameraRig;
  input: Input;
  audio: GameAudio;
  hud: Hud;
  effects: Effects;
  trayView: TrayView;
  host: RoundHost;
}

const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
const INTERACT_RADIUS = 1.55;

export class Round {
  settings!: Settings;
  names: string[] = [];
  mode: Difficulty = 'latt';
  player: Player;
  tray = new Tray('latt');
  orders = new OrderBook();
  events: EventManager;
  carried: Order | null = null;
  returnToKitchen = false;
  timeLeft = ROUND_SECONDS;
  score = 0;
  deliveries = 0;
  perfect = 0;
  bonus = 0;
  visitedKitchen = false;
  greeted = new Set<number>();
  active = false;

  stamina = 1;
  private frameDt = 1 / 60;
  private sprintLock = false;
  private sprintRest = 0;
  private sprintAmt = 0;
  private stunT = 0;
  private knock = { x: 0, z: 0 };
  private chatter = new ColleagueChatter();
  private ctx!: EventCtx;
  private chatterCd = 0;
  private bumpCd = 0;
  private lastPrompt = '';
  private lastCarrying = false;
  private time = 0;

  constructor(private d: RoundDeps) {
    this.player = new Player('martin');
    d.scene.add(this.player.group);
    this.events = new EventManager(d.scene, d.world);
  }

  get elapsed(): number {
    return ROUND_SECONDS - this.timeLeft;
  }

  get carrying(): boolean {
    return this.carried !== null;
  }

  get bestResultName(): string {
    return CHARACTERS[this.settings.character].name;
  }

  start(settings: Settings): void {
    const d = this.d;
    this.settings = { ...settings, names: [...settings.names] };
    this.names = resolvedNames(settings);
    this.mode = settings.difficulty;
    this.tray = new Tray(this.mode);
    this.orders = new OrderBook();
    this.carried = null;
    this.returnToKitchen = false;
    this.timeLeft = ROUND_SECONDS;
    this.score = 0;
    this.deliveries = 0;
    this.perfect = 0;
    this.bonus = 0;
    this.visitedKitchen = false;
    this.greeted = new Set();
    this.chatterCd = 0;
    this.bumpCd = 0;
    this.lastPrompt = '';
    this.lastCarrying = false;
    this.time = 0;
    this.stamina = 1;
    this.sprintLock = false;
    this.sprintRest = 0;
    this.sprintAmt = 0;
    this.stunT = 0;
    this.knock = { x: 0, z: 0 };
    this.chatter.reset();
    this.active = true;

    d.effects.reset();
    d.trayView.clearMeshes();
    d.world.setNames(this.names);
    this.player.setCharacter(settings.character);
    this.player.ghost = false;
    this.player.group.position.y = 0;
    this.player.group.rotation.x = 0;
    this.player.rig.holdTray(false);
    const start = { ...PLAYER_START };
    this.player.teleport(start, Math.PI);
    this.player.resetLean();
    d.cam.reset(Math.PI);
    this.ctx = this.buildCtx();
    this.events.reset(this.ctx);
    d.hud.reset(this.mode);
    d.hud.setScore(0);
    d.hud.setTime(this.timeLeft);
    d.hud.setMeterVisible(false);
    d.hud.show();
    this.player.group.visible = true;
    this.spawnOrders();
    const c = CHARACTERS[settings.character];
    d.hud.say(c.name, pick(c.lines.start), 3200);
    d.hud.toast('Gå till köksdatorn (K på kartan) och välj en beställning!', 'info', 4200);
    d.world.update(0);
    this.syncVisuals();
  }

  private buildCtx(): EventCtx {
    const self = this;
    const d = this.d;
    return {
      world: d.world,
      player: this.player,
      tray: this.tray,
      effects: d.effects,
      audio: d.audio,
      hud: d.hud,
      input: d.input,
      cam: d.cam,
      scene: d.scene,
      get t() {
        return self.elapsed;
      },
      get carrying() {
        return self.carrying;
      },
      get walkSpeed() {
        return GRADES[self.mode].speed;
      },
      names: this.names,
      get visitedKitchen() {
        return self.visitedKitchen;
      },
      greeted: this.greeted,
      toast: (text, kind = 'info', ms = 2400) => d.hud.toast(text, kind, ms),
      shout: (who, text, ms = 2600) => {
        if (!text) return;
        d.hud.say(who || self.bestResultName, text, ms);
      },
      kick: (dx, dz, strength) => self.tray.kick(dx, dz, strength),
      shove: (dx, dz, dist) => {
        const k = GRADES[self.mode].impulse;
        self.player.pos.x += dx * dist * k;
        self.player.pos.z += dz * dist * k;
        self.player.vel.x += dx * dist * k * 7;
        self.player.vel.z += dz * dist * k * 7;
        d.world.collide(self.player.pos, self.player.radius);
      },
      softShove: (dx, dz, dist) => {
        self.player.pos.x += dx * dist;
        self.player.pos.z += dz * dist;
        self.player.vel.x += dx * 0.35;
        self.player.vel.z += dz * 0.35;
        d.world.collide(self.player.pos, self.player.radius);
      },
      grabFromTray: (n, fx, fz) => {
        const a = self.player.trayAnchor();
        const before = self.tray.items.length;
        self.handleTrayEvents(self.tray.grab(n, fx - a.x, fz - a.z));
        return before - self.tray.items.length;
      },
      stun: (seconds) => {
        self.stunT = Math.max(self.stunT, seconds);
      },
      slapTray: () => self.slapTray(),
      explodeDog: (origin) => d.effects.explodeDog(origin),
      shake: (amount) => d.cam.shake(amount),
      blast: (dx, dz, strength) => {
        self.knock.x += dx * strength * 12;
        self.knock.z += dz * strength * 12;
        if (self.carried) self.tray.kick(dx, dz, strength * 1.5);
        if (strength > 0.3) {
          self.stunT = Math.max(self.stunT, 0.35 + strength * 0.9);
          d.hud.toast(strength > 0.65 ? 'BANG! Tryckvågen slog dig av fötterna!' : 'BANG! Du vacklar till av tryckvågen.', 'bad', 2200);
        }
      },
      addBonus: (points, label) => {
        self.score += points;
        self.bonus += points;
        d.hud.setScore(self.score);
        d.hud.toast(`${label}: +${points} poäng`, 'good', 3000);
      },
      fallLine: () => pick(CHARACTERS[self.settings.character].lines.fall),
    };
  }

  private spawnOrders(): void {
    const o = this.orders.update(this.elapsed);
    if (o) this.announceOrder(o, true);
    this.d.world.setOrderBadge(this.orders.orders.length);
  }

  private announceOrder(o: Order, first = false): void {
    if (!first) {
      this.d.audio.ding();
      this.d.hud.toast(`Ny beställning till ${this.names[o.deskIndex]}!`, 'info', 2600);
    }
    this.d.world.setOrderBadge(this.orders.orders.length);
  }

  private mapTarget(): { pt: Pt | null; text: string } {
    if (this.carried) {
      const i = this.carried.deskIndex;
      if (this.returnToKitchen) {
        return { pt: this.d.world.kitchenSpot, text: 'Gå tillbaka till <b>köksdatorn</b> och packa om' };
      }
      return { pt: this.d.world.deskSpots[i], text: `Leverera till <b>${this.names[i]}</b> (skrivbord ${i + 1})` };
    }
    if (this.orders.orders.length) return { pt: this.d.world.kitchenSpot, text: 'Gå till <b>köksdatorn</b> och välj en beställning' };
    return { pt: this.d.world.kitchenSpot, text: 'Inga beställningar just nu – vänta vid <b>köket</b>' };
  }

  loadFromKitchen(order: Order, loadout: Loadout): void {
    this.visitedKitchen = true;
    this.tray.load(loadout);
    this.d.trayView.clearMeshes();
    for (const o of this.orders.orders) o.carried = false;
    order.carried = true;
    this.carried = order;
    this.returnToKitchen = false;
    this.player.rig.holdTray(true);
    this.events.onOrderLoaded(this.ctx);
    this.d.audio.pick();
    this.d.hud.toast(`Brickan är packad till ${this.names[order.deskIndex]} – lugn och fin nu!`, 'good', 3000);
  }

  kitchenOpened(): void {
    this.visitedKitchen = true;
  }

  private handleTrayEvents(events: TrayEvent[]): void {
    if (!events.length) return;
    const a = this.player.trayAnchor();
    let spilled = false;
    for (const e of events) {
      if (e.type === 'juice') {
        this.d.effects.spillJuice({ x: a.x + e.x, y: a.y + 0.08, z: a.z + e.z }, e.dx, e.dz, e.amount);
        spilled = true;
      } else if (e.type === 'drop') {
        this.d.effects.dropItem(e.item.kind, { x: a.x + e.x, y: a.y + 0.03, z: a.z + e.z }, e.vx, e.vz);
        spilled = true;
      } else if (e.type === 'bounce') {
        this.d.audio.clink();
      }
    }
    if (spilled && this.chatterCd <= 0) {
      const c = CHARACTERS[this.settings.character];
      this.d.hud.say(c.name, pick(c.lines.spill), 2200);
      this.chatterCd = 5;
    }
  }

  slapTray(): void {
    const events = this.tray.slapAway();
    this.handleTrayEvents(events);
    this.d.audio.bump();
    if (this.carried) {
      this.carried.carried = false;
      this.carried = null;
    }
    this.returnToKitchen = false;
    this.d.hud.toast('Brickan flög iväg! Beställningen ligger kvar på köksdatorn – packa om.', 'bad', 4000);
  }

  private get blocked(): boolean {
    return this.events.freezePlayer || this.stunT > 0 || this.player.ghost;
  }

  interact(): void {
    if (this.blocked) return;
    const ctx = this.ctx;
    const dog = this.events.dog;
    if (dog.carried) {
      if (dog.lit) {
        dog.stuffDynamite(ctx);
        return;
      }
      if (dog.nearWindow(ctx)) dog.tossOut(ctx, 'throw');
      else dog.putDown(ctx);
      return;
    }
    if (dog.canPickUp(ctx)) {
      dog.pickUp(ctx);
      return;
    }
    const p = this.player.pos;
    if (dist(p, this.d.world.kitchenSpot) < INTERACT_RADIUS + 0.3) {
      this.visitedKitchen = true;
      this.d.audio.click();
      this.d.host.openKitchen(this.carried?.id);
      return;
    }
    if (this.carried) {
      for (let i = 0; i < DESKS.length; i++) {
        if (dist(p, this.d.world.deskSpots[i]) < INTERACT_RADIUS) {
          this.deliver(i);
          return;
        }
      }
    }
  }

  /** Sparkknappen: sparkar ut Kåda när man bär honom vid fönstret. */
  interactKick(): void {
    if (this.blocked) return;
    const dog = this.events.dog;
    if (!dog.carried || dog.lit) return;
    if (dog.nearWindow(this.ctx)) dog.tossOut(this.ctx, 'kick');
    else this.d.hud.toast('Gå fram till fönstret för att sparka ut Kåda.', 'info', 1800);
  }

  /** Dynamitknappen: tänd en stav på Kåda (när man bär honom), eller släck den igen. */
  interactDynamite(): void {
    if (this.blocked) return;
    const dog = this.events.dog;
    if (!dog.carried) {
      if (dog.canPickUp(this.ctx)) this.d.hud.toast('Ta upp Kåda först, tänd sedan dynamiten.', 'info', 2000);
      return;
    }
    if (dog.lit) dog.extinguish(this.ctx);
    else dog.lightDynamite(this.ctx);
  }

  private deliver(deskIndex: number): void {
    const order = this.carried!;
    this.greeted.add(deskIndex);
    if (order.deskIndex !== deskIndex) {
      this.d.audio.bad();
      this.d.host.openWrongDesk(deskIndex, order.deskIndex);
      return;
    }
    const c = CHARACTERS[this.settings.character];
    const res = scoreDelivery(order, this.tray.counts(), this.tray.glassFills(), c.name);
    this.score += res.points;
    this.deliveries++;
    if (res.perfect) {
      this.perfect++;
      this.d.audio.fanfare();
      this.d.hud.say(c.name, pick(c.lines.perfect), 2800);
    } else {
      this.d.audio.ding();
    }
    this.d.hud.showResult({ name: this.names[deskIndex], comment: res.comment, points: res.points, perfect: res.perfect });
    this.d.hud.setScore(this.score);
    this.orders.remove(order.id);
    this.d.world.setOrderBadge(this.orders.orders.length);
    this.tray.clear();
    this.carried = null;
    this.returnToKitchen = false;
    this.d.trayView.clearMeshes();
    this.player.rig.holdTray(false);
  }

  stop(): void {
    this.active = false;
    if (this.ctx) this.events.reset(this.ctx);
    this.d.effects.reset();
    this.d.trayView.clearMeshes();
    this.d.trayView.pivot.visible = false;
    this.d.world.setMarker(null);
    this.d.hud.hide();
    this.player.group.visible = false;
  }

  chooseReturnToKitchen(): void {
    this.returnToKitchen = true;
  }

  results(best: number, newBest: boolean): ResultData {
    return {
      score: this.score,
      deliveries: this.deliveries,
      perfect: this.perfect,
      bonus: this.bonus,
      spilledGlasses: this.tray.spilledJuice,
      lost: this.tray.lostItems,
      best,
      newBest,
      name: this.bestResultName,
    };
  }

  private wishVector(): { wish: Pt; len: number } {
    const mv = this.d.input.move;
    const len = Math.min(1, Math.hypot(mv.x, mv.y));
    if (len < 0.001) return { wish: { x: 0, z: 0 }, len: 0 };
    const f = this.d.cam.forward;
    const r = this.d.cam.right;
    const x = r.x * mv.x + f.x * mv.y;
    const z = r.z * mv.x + f.z * mv.y;
    const m = Math.hypot(x, z) || 1;
    return { wish: { x: x / m, z: z / m }, len };
  }

  update(dt: number): void {
    const d = this.d;
    this.frameDt = dt;
    this.time += dt;
    this.chatterCd = Math.max(0, this.chatterCd - dt);
    this.bumpCd = Math.max(0, this.bumpCd - dt);
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.active = false;
      this.syncVisuals();
      d.host.onTimeUp();
      return;
    }

    const o = this.orders.update(this.elapsed);
    if (o) this.announceOrder(o);

    this.stunT = Math.max(0, this.stunT - dt);
    const { wish, len } = this.wishVector();
    const frozen = this.events.freezePlayer || this.stunT > 0;
    const sprinting = this.updateSprint(dt, len, frozen);
    const grade = GRADES[this.mode];
    const speed = this.player.speedFor(this.mode) * (sprinting ? grade.sprintBoost : 1) * len;
    const res = this.player.update(dt, wish, speed, this.player.tauFor(this.mode) * (sprinting ? 0.85 : 1), d.world, frozen);

    if (Math.hypot(this.knock.x, this.knock.z) > 0.05) {
      this.player.pos.x += this.knock.x * dt;
      this.player.pos.z += this.knock.z * dt;
      d.world.collide(this.player.pos, this.player.radius);
      const decay = Math.exp(-dt * 6);
      this.knock.x *= decay;
      this.knock.z *= decay;
    } else this.knock = { x: 0, z: 0 };

    if (res.hit && res.hitSpeed > 0.5 && this.bumpCd <= 0) {
      this.bumpCd = 0.45;
      d.audio.bump();
      if (this.carried) {
        this.tray.kick(-res.nx, -res.nz, Math.min(1.6, res.hitSpeed * 0.55));
        if (res.hitSpeed > 1.2 && this.chatterCd <= 0) {
          const c = CHARACTERS[this.settings.character];
          d.hud.say(c.name, pick(c.lines.bump), 2000);
          this.chatterCd = 4;
        }
      }
    }

    let tinX = 0;
    let tinZ = 0;
    {
      const t = d.input.tilt;
      const f = d.cam.forward;
      const r = d.cam.right;
      tinX = r.x * t.x + f.x * t.y;
      tinZ = r.z * t.x + f.z * t.y;
      const m = Math.hypot(tinX, tinZ);
      if (m > 1) {
        tinX /= m;
        tinZ /= m;
      }
    }
    this.handleTrayEvents(this.tray.step(dt, res.ax, res.az, tinX, tinZ, this.walkSway(len)));

    this.events.update(dt, this.ctx);

    d.effects.update(dt);
    d.world.update(dt);
    this.chatter.update(dt, this.player.pos, {
      people: d.world.deskPeople,
      names: this.names,
      audio: d.audio,
      hud: d.hud,
      deskSpots: d.world.deskSpots,
      wantedDesk: this.carried ? this.carried.deskIndex : null,
      busy: this.events.freezePlayer,
    });
    d.cam.follow(dt, this.player.pos, this.player.heading, wish, len, d.world, this.events.lockCamera);
    this.syncVisuals();
    this.updateHud();
  }

  /** Spring: kostar uthållighet, ger högre fart men gör brickan vildare. Returnerar om man springer nu. */
  private updateSprint(dt: number, moveLen: number, frozen: boolean): boolean {
    const want = this.d.input.sprint && moveLen > 0.3 && !frozen && !this.sprintLock && this.stamina > 0;
    if (want) {
      this.stamina = Math.max(0, this.stamina - dt / 5.5);
      this.sprintRest = 0.7;
      if (this.stamina <= 0) {
        this.sprintLock = true;
        this.d.hud.toast('Du är andfådd – dra efter andan!', 'info', 1400);
      }
    } else {
      this.sprintRest = Math.max(0, this.sprintRest - dt);
      if (this.sprintRest <= 0) this.stamina = Math.min(1, this.stamina + dt / 8);
      if (this.sprintLock && this.stamina > 0.3) this.sprintLock = false;
    }
    this.sprintAmt += ((want ? 1 : 0) - this.sprintAmt) * Math.min(1, dt * 6);
    this.d.hud.setStamina(this.stamina, want, this.sprintLock);
    return want;
  }

  /** Stegen gungar brickan i takt med gången; mer vid snabb gång och spring. */
  private walkSway(moveLen: number): { sprint: number; swayX: number; swayZ: number } {
    const sp = Math.hypot(this.player.vel.x, this.player.vel.z);
    const frac = Math.min(1.4, sp / Math.max(0.5, GRADES[this.mode].speed));
    const amp = 0.03 * frac * (1 + this.sprintAmt * 0.9) * (moveLen > 0.05 || sp > 0.4 ? 1 : 0);
    const h = this.player.heading;
    const ph = this.player.stepPhase;
    const side = Math.sin(ph) * amp;
    const fore = Math.cos(ph * 2) * amp * 0.7;
    return { sprint: this.sprintAmt, swayX: Math.cos(h) * side + Math.sin(h) * fore, swayZ: -Math.sin(h) * side + Math.cos(h) * fore };
  }

  private syncVisuals(): void {
    const carrying = this.carrying;
    const holding = carrying || this.events.dog.carried;
    if (holding !== this.lastCarrying) {
      this.lastCarrying = holding;
      this.player.rig.holdTray(holding);
    }
    const a = this.player.trayAnchor();
    this.d.trayView.pivot.visible = carrying && !this.player.ghost;
    this.d.trayView.sync(this.tray, a.x, a.y + this.player.group.position.y, a.z);
    if (!this.player.ghost) {
      const t = this.tray;
      const fwd = t.tiltZ * Math.cos(this.player.heading) + t.tiltX * Math.sin(this.player.heading);
      const side = t.tiltX * Math.cos(this.player.heading) - t.tiltZ * Math.sin(this.player.heading);
      this.player.setLean(carrying ? fwd * 0.5 : 0, carrying ? -side * 0.5 : 0, this.frameDt);
    }
  }

  private promptFor(): string | null {
    if (this.blocked) return null;
    const p = this.player.pos;
    const dog = this.events.dog;
    if (dog.carried) {
      if (dog.lit) return `${g('confirm')} <b>Stoppa dynamiten i halsen på Kåda!</b> &nbsp;·&nbsp; ${g('dynamite')} Släck`;
      return dog.nearWindow(this.ctx)
        ? `${g('confirm')} Kasta ut Kåda &nbsp;·&nbsp; ${g('kick')} Sparka ut &nbsp;·&nbsp; ${g('dynamite')} Tänd dynamit`
        : `${g('confirm')} Släpp Kåda &nbsp;·&nbsp; ${g('dynamite')} Tänd dynamit &nbsp;·&nbsp; <small>fönstret vid granen: kasta/sparka ut</small>`;
    }
    if (dog.fusing) return null;
    if (dog.canPickUp(this.ctx)) {
      return `${g('confirm')} Ta upp Kåda`;
    }
    if (dist(p, this.d.world.kitchenSpot) < INTERACT_RADIUS + 0.3) {
      return `${g('confirm')} ${this.carried ? 'Packa om vid köksdatorn' : 'Öppna köksdatorn'}`;
    }
    if (this.carried) {
      for (let i = 0; i < DESKS.length; i++) {
        if (dist(p, this.d.world.deskSpots[i]) < INTERACT_RADIUS) return `${g('confirm')} Leverera till ${this.names[i]}`;
      }
    }
    return null;
  }

  updateHud(): void {
    const d = this.d;
    d.hud.setTime(this.timeLeft);
    const tgt = this.mapTarget();
    d.hud.setObjective(tgt.text);
    d.world.setMarker(tgt.pt, this.returnToKitchen ? 0x4fc3f7 : 0xffd54f);
    const prompt = this.promptFor();
    const key = prompt ?? '';
    if (key !== this.lastPrompt) {
      this.lastPrompt = key;
      d.hud.setPrompt(prompt);
      d.hud.refreshDevice(d.input.device);
    }
    d.hud.updateTrayPanel(this.tray, this.carried);
    if (this.carrying || this.tray.hasCargo) d.hud.drawMeterRotated(this.tray, d.cam.yaw);
    const dog = this.events.dog;
    d.hud.drawMinimap(
      { x: this.player.pos.x, z: this.player.pos.z, heading: this.player.heading },
      this.names,
      tgt.pt,
      dog.visible && !dog.away ? dog.pos : null,
      this.events.grinch && this.events.grinch.active ? this.events.grinch.pos : null,
      this.time,
    );
  }
}
