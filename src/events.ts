import * as THREE from 'three';
import { makeOfficeChair, makePerson, type PersonRig } from './characters';
import { CELL, TREE_POS } from './config';
import { DogActor } from './dog';
import { dist, possessive, rand, type EventCtx, type GameEvent } from './eventTypes';
import { GrinchEvent } from './grinch';
import { roomAt } from './layout';
import type { PointDir } from './ui/hud';
import type { Pt, World } from './world';

export type { EventCtx } from './eventTypes';

/* ------------------------------------------------------------ Kontorsstol ---- */

class ChairEvent implements GameEvent {
  kind = 'chair' as const;
  done = false;
  private chair = makeOfficeChair();
  private pos: Pt;
  private vel: Pt = { x: 0, z: 0 };
  private t = 0;
  private dir: number;
  private launched = false;
  private hitCooldown = 0;

  constructor(ctx: EventCtx, fromNorth: boolean) {
    this.dir = fromNorth ? 1 : -1;
    const lane = Math.max(6.3, Math.min(9.3, ctx.player.pos.x));
    this.pos = { x: lane, z: fromNorth ? 1.3 : 16.8 };
    this.chair.position.set(this.pos.x, 0, this.pos.z);
    this.chair.rotation.y = this.dir > 0 ? 0 : Math.PI;
    ctx.scene.add(this.chair);
    ctx.audio.alert();
    ctx.audio.chair();
    ctx.toast('Kontorsstolen börjar rulla! Se upp i korridoren!', 'event', 2600);
  }

  update(dt: number, ctx: EventCtx): void {
    this.t += dt;
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    if (!this.launched) {
      this.chair.position.x = this.pos.x + Math.sin(this.t * 40) * 0.03;
      this.chair.rotation.z = Math.sin(this.t * 30) * 0.04;
      if (this.t > 1.7) {
        this.launched = true;
        this.vel = { x: 0, z: this.dir * 4.4 };
        ctx.audio.chair();
      }
      return;
    }
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp > 0.05) {
      const dec = Math.min(sp, 0.65 * dt);
      this.vel.x -= (this.vel.x / sp) * dec;
      this.vel.z -= (this.vel.z / sp) * dec;
    }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const col = ctx.world.collide(this.pos, 0.4);
    if (col.hit) {
      const vn = this.vel.x * col.nx + this.vel.z * col.nz;
      if (vn < 0) {
        this.vel.x -= 1.6 * vn * col.nx;
        this.vel.z -= 1.6 * vn * col.nz;
        ctx.audio.bump();
      }
    }
    this.chair.position.set(this.pos.x, 0, this.pos.z);
    this.chair.rotation.y += sp * dt * 1.4;

    const pp = ctx.player.pos;
    const d = dist(pp, this.pos);
    if (d < 0.85 && sp > 0.4 && this.hitCooldown <= 0 && !ctx.player.ghost) {
      const nx = (pp.x - this.pos.x) / (d || 1);
      const nz = (pp.z - this.pos.z) / (d || 1);
      ctx.audio.bump();
      ctx.audio.chair();
      ctx.shove(nx, nz, 0.55);
      ctx.kick(nx, nz, 2.3);
      ctx.toast('Aj! Stolen krockade med dig!', 'bad', 1800);
      this.vel.x = -this.vel.x * 0.35;
      this.vel.z = -this.vel.z * 0.35;
      this.hitCooldown = 1.2;
    }
    if (sp < 0.06 && this.t > 3) this.done = true;
    if (this.t > 14) this.done = true;
  }

  dispose(ctx: EventCtx): void {
    ctx.scene.remove(this.chair);
  }
}

/* ------------------------------------------------------- Artighetsdansen ---- */

class CourtesyEvent implements GameEvent {
  kind = 'courtesy' as const;
  done = false;
  private rig: PersonRig;
  private pos: Pt;
  private axis: Pt;
  private lat: Pt;
  private t = 0;
  private lines = 0;
  private phase = 0;
  private leaving = false;
  private sideSign = 1;
  private bumpCd = 0;

  constructor(ctx: EventCtx, start: Pt, axis: Pt) {
    this.pos = { ...start };
    this.axis = axis;
    this.lat = { x: -axis.z, z: axis.x };
    this.rig = makePerson({ shirt: 0xd81b60, hair: 0x4e342e, hat: 0x2e7d32 });
    this.rig.holdTray(false);
    this.rig.group.position.set(this.pos.x, 0, this.pos.z);
    this.rig.group.rotation.y = Math.atan2(-axis.x, -axis.z);
    ctx.scene.add(this.rig.group);
    ctx.audio.alert();
    ctx.toast('En kollega kommer emot dig i korridoren!', 'event', 2400);
    ctx.shout('Kollega', 'Hoppsan!', 1200);
  }

  update(dt: number, ctx: EventCtx): void {
    this.t += dt;
    this.bumpCd = Math.max(0, this.bumpCd - dt);
    const p = ctx.player.pos;
    const rel = { x: p.x - this.pos.x, z: p.z - this.pos.z };
    const playerLat = rel.x * this.lat.x + rel.z * this.lat.z;
    const along = rel.x * this.axis.x + rel.z * this.axis.z;

    if (!this.leaving) {
      if (this.t > 0.9) {
        const interval = 0.85;
        const idx = Math.floor((this.t - 0.9) / interval);
        if (idx >= this.lines && this.lines < 4) {
          this.lines++;
          this.sideSign *= -1;
          ctx.shout('Kollega', this.lines % 2 ? 'Efter dig!' : 'Nej, efter dig!', 1000);
          ctx.audio.voice(260, 4);
        }
      }
      const targetLat = this.lines < 4 ? playerLat * 0.9 : 0;
      const cur = (this.pos.x - p.x) * this.lat.x + (this.pos.z - p.z) * this.lat.z;
      const curLat = cur + playerLat;
      const nextLat = curLat + (targetLat - curLat) * Math.min(1, dt * 3.2);
      const dl = nextLat - curLat;
      this.pos.x += this.lat.x * dl;
      this.pos.z += this.lat.z * dl;
      if (along > 1.6) {
        this.pos.x -= this.axis.x * dt * 0.0;
      }
      if (this.t > 4.6) {
        this.leaving = true;
        ctx.shout('Kollega', 'Varsågod, gå först!', 1500);
        this.sideSign = playerLat >= 0 ? -1 : 1;
      }
    } else {
      this.pos.x += this.lat.x * this.sideSign * dt * 1.8;
      this.pos.z += this.lat.z * this.sideSign * dt * 1.8;
      if (this.t > 9) this.done = true;
    }
    ctx.world.collide(this.pos, 0.34);
    this.rig.animate(this.phase, 0.6);
    this.phase += dt * 6;
    this.rig.group.position.set(this.pos.x, 0, this.pos.z);
    this.rig.body.rotation.z = Math.sin(this.t * 8) * 0.12;

    const d = dist(p, this.pos);
    if (d < 0.88 && this.bumpCd <= 0 && !ctx.player.ghost) {
      const nx = (p.x - this.pos.x) / (d || 1);
      const nz = (p.z - this.pos.z) / (d || 1);
      ctx.shove(nx, nz, 0.3);
      ctx.kick(nx, nz, 1.4);
      ctx.audio.bump();
      ctx.shout('Kollega', 'Oj, förlåt!', 1100);
      this.bumpCd = 0.8;
    }
    if (this.t > 18) this.done = true;
  }

  dispose(ctx: EventCtx): void {
    ctx.scene.remove(this.rig.group);
  }
}

/* ------------------------------------------------------ Vilsen besökare ---- */

interface Question {
  text: string;
  answer: 'N' | 'S' | 'E' | 'W';
}

const COMPASS: Record<'N' | 'S' | 'E' | 'W', Pt> = {
  N: { x: 0, z: -1 },
  S: { x: 0, z: 1 },
  E: { x: 1, z: 0 },
  W: { x: -1, z: 0 },
};

export class VisitorEvent implements GameEvent {
  kind = 'visitor' as const;
  done = false;
  private rig: PersonRig;
  private t = 0;
  private needNeutral = true;
  private resolved: 'none' | 'ok' | 'bad' = 'none';
  private afterT = 0;
  private question: Question;
  private alignYaw: number;

  static readonly DURATION = 4;

  constructor(ctx: EventCtx, spawn: Pt, question: Question) {
    this.question = question;
    this.rig = makePerson({ shirt: 0x6a1b9a, hair: 0xeeeeee, hat: 0x00897b, hatTrim: 0xffd54f, pointyEars: true });
    this.rig.holdTray(false);
    this.rig.group.position.set(spawn.x, 0, spawn.z);
    const toPlayer = Math.atan2(ctx.player.pos.x - spawn.x, ctx.player.pos.z - spawn.z);
    this.rig.group.rotation.y = toPlayer;
    ctx.scene.add(this.rig.group);
    this.alignYaw = ctx.cam.nearestCardinal();
    ctx.audio.alert();
    ctx.audio.voice(300, 5);
    ctx.hud.showVisitor(this.question.text);
    ctx.shout('Besökare', this.question.text, VisitorEvent.DURATION * 1000);
  }

  /** Svaret är åt vilket håll man faktiskt måste gå från besökarens plats. Tvetydiga riktningar (diagonaler) slumpas bort. */
  static planQuestion(ctx: EventCtx, at: Pt): Question | null {
    const targets: { label: string; to: Pt }[] = [
      { label: 'julgranen', to: TREE_POS },
      { label: 'Kådas korg', to: ctx.world.dogBasket },
    ];
    if (ctx.visitedKitchen) targets.push({ label: 'köket', to: ctx.world.kitchenSpot });
    ctx.greeted.forEach((i) => targets.push({ label: `${possessive(ctx.names[i])} skrivbord`, to: ctx.world.deskSpots[i] }));
    const options: Question[] = [];
    for (const t of targets) {
      if (dist(at, t.to) < 3.5) continue;
      const wp = ctx.world.waypointToward(at, t.to);
      const dx = wp.x - at.x;
      const dz = wp.z - at.z;
      const ax = Math.abs(dx);
      const az = Math.abs(dz);
      if (Math.max(ax, az) < 0.6 || Math.max(ax, az) < Math.min(ax, az) * 1.6) continue;
      const answer: Question['answer'] = ax > az ? (dx > 0 ? 'E' : 'W') : dz > 0 ? 'S' : 'N';
      options.push({ text: `Ursäkta! Vilket håll är det till ${t.label}?`, answer });
    }
    return options.length ? options[Math.floor(Math.random() * options.length)] : null;
  }

  get frozen(): boolean {
    return this.resolved === 'none';
  }

  private cardinalFromInput(ctx: EventCtx, dir: PointDir): 'N' | 'S' | 'E' | 'W' {
    const a = this.alignYaw;
    const fwd = { x: Math.sin(a), z: Math.cos(a) };
    const right = { x: -Math.cos(a), z: Math.sin(a) };
    const v =
      dir === 'up' ? fwd : dir === 'down' ? { x: -fwd.x, z: -fwd.z } : dir === 'right' ? right : { x: -right.x, z: -right.z };
    let best: 'N' | 'S' | 'E' | 'W' = 'N';
    let bd = -2;
    (Object.keys(COMPASS) as ('N' | 'S' | 'E' | 'W')[]).forEach((k) => {
      const d = v.x * COMPASS[k].x + v.z * COMPASS[k].z;
      if (d > bd) {
        bd = d;
        best = k;
      }
    });
    void ctx;
    return best;
  }

  update(dt: number, ctx: EventCtx): void {
    if (this.resolved === 'none') {
      this.t += dt;
      ctx.cam.snapYawTo(this.alignYaw, dt);
      const mv = ctx.input.move;
      const mag = Math.hypot(mv.x, mv.y);
      if (this.needNeutral) {
        if (mag < 0.25) this.needNeutral = false;
      }
      let dir: PointDir | null = null;
      if (!this.needNeutral && mag > 0.6) {
        dir = Math.abs(mv.y) >= Math.abs(mv.x) ? (mv.y > 0 ? 'up' : 'down') : mv.x > 0 ? 'right' : 'left';
      }
      ctx.hud.setVisitorBar(1 - this.t / VisitorEvent.DURATION, this.needNeutral);
      ctx.hud.setVisitorDir(dir);
      if (this.t % 1 < dt) ctx.audio.tick();
      if (dir) {
        const card = this.cardinalFromInput(ctx, dir);
        if (card === this.question.answer) this.finish(ctx, true);
        else this.finish(ctx, false);
      } else if (this.t >= VisitorEvent.DURATION) {
        this.finish(ctx, false, true);
      }
    } else {
      this.afterT += dt;
      this.rig.group.position.y = this.resolved === 'ok' ? Math.abs(Math.sin(this.afterT * 8)) * 0.3 : 0;
      if (this.afterT > 2.4) this.done = true;
    }
  }

  private finish(ctx: EventCtx, ok: boolean, timeout = false): void {
    ctx.hud.hideVisitor();
    if (ok) {
      this.resolved = 'ok';
      ctx.audio.fanfare();
      ctx.shout('Besökare', 'Tack så mycket! Där ser man, du kan kontoret!', 2200);
      ctx.addBonus(15, 'Hjälpte en vilsen besökare');
    } else {
      this.resolved = 'bad';
      ctx.audio.bad();
      ctx.shout('Besökare', timeout ? 'Hallå? Äh, jag letar själv... oj, brickan!' : 'Jaså, åt det hållet?! Oj – brickan!', 2400);
      if (ctx.carrying) {
        ctx.audio.whoosh();
        ctx.slapTray();
      }
    }
  }

  dispose(ctx: EventCtx): void {
    ctx.hud.hideVisitor();
    ctx.scene.remove(this.rig.group);
  }
}

/* -------------------------------------------------------------- Chef ---- */

const GRINCH_SPAWNS: Pt[] = [
  { x: 7.8, z: 2.0 },
  { x: 7.8, z: 16.4 },
  { x: 2.4, z: 1.95 },
  { x: 2.4, z: 7.65 },
  { x: 2.4, z: 13.25 },
  { x: 12.0, z: 9.0 },
  { x: 19.6, z: 8.5 },
  { x: 28.1, z: 6.15 },
];

export class EventManager {
  active: GameEvent | null = null;
  dog: DogActor;
  private nextAt = 14;
  private lastKind: GameEvent['kind'] | null = null;
  private dogNextAt = 20;
  private grinchNextAt = 38;
  private visitorShown = false;
  private orderLoadedAt = 0;
  private count = 0;

  constructor(scene: THREE.Scene, private world: World) {
    this.dog = new DogActor(scene, world);
  }

  reset(ctx: EventCtx): void {
    if (this.active) this.active.dispose(ctx);
    this.active = null;
    this.nextAt = 14;
    this.dogNextAt = 20;
    this.grinchNextAt = 38;
    this.lastKind = null;
    this.visitorShown = false;
    this.orderLoadedAt = 0;
    this.count = 0;
    this.dog.reset();
    ctx.player.ghost = false;
  }

  /** En ny bricka är packad: besökaren får visa sig en gång per leverans. */
  onOrderLoaded(ctx: EventCtx): void {
    this.visitorShown = false;
    this.orderLoadedAt = ctx.t;
    this.nextAt = Math.min(this.nextAt, ctx.t + 6.5);
  }

  get freezePlayer(): boolean {
    return this.active instanceof VisitorEvent && this.active.frozen;
  }

  get lockCamera(): boolean {
    return this.freezePlayer;
  }

  get eventCount(): number {
    return this.count;
  }

  get grinch(): GrinchEvent | null {
    return this.active instanceof GrinchEvent ? this.active : null;
  }

  update(dt: number, ctx: EventCtx): void {
    this.dog.update(dt, ctx);
    if (this.dog.resting && ctx.t >= this.dogNextAt && !ctx.player.ghost) {
      this.dog.appear(ctx);
      this.dogNextAt = ctx.t + rand(32, 48);
    }

    if (this.active) {
      this.active.update(dt, ctx);
      if (this.active.done) {
        this.active.dispose(ctx);
        this.nextAt = ctx.t + rand(4.5, 8);
        this.active = null;
      }
      return;
    }
    if (ctx.player.ghost || ctx.t < this.nextAt || this.dog.carried) return;

    if (this.tryVisitor(ctx)) return;

    const kinds = (['chair', 'courtesy', 'grinch'] as const).filter((k) => k !== this.lastKind);
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    for (const kind of kinds) {
      const ev = kind === 'chair' ? this.tryChair(ctx) : kind === 'courtesy' ? this.tryCourtesy(ctx) : this.tryGrinch(ctx);
      if (ev) {
        this.active = ev;
        this.lastKind = kind;
        this.count++;
        return;
      }
    }
    this.nextAt = ctx.t + 1;
  }

  private tryVisitor(ctx: EventCtx): boolean {
    if (this.visitorShown || !ctx.carrying || !ctx.tray.hasCargo || ctx.t - this.orderLoadedAt < 6) return false;
    const p = ctx.player;
    const heading = p.heading;
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, Math.PI]) {
      const a = heading + turn;
      const at = { x: p.pos.x + Math.sin(a) * 2.4, z: p.pos.z + Math.cos(a) * 2.4 };
      const cx = Math.floor(at.x / CELL);
      const cz = Math.floor(at.z / CELL);
      if (!ctx.world.isFloorAt(at.x, at.z) || roomAt(cx, cz) === 'door') continue;
      if (ctx.world.wallFraction(p.pos.x, p.pos.z, at.x, at.z, 0.5) < 0.99) continue;
      if (dist(at, TREE_POS) < 1.6 || dist(at, ctx.world.kitchenSpot) < 1.6 || dist(at, ctx.world.dogBasket) < 1.4) continue;
      const q = VisitorEvent.planQuestion(ctx, at);
      if (!q) continue;
      this.visitorShown = true;
      this.active = new VisitorEvent(ctx, at, q);
      this.lastKind = 'visitor';
      this.count++;
      return true;
    }
    return false;
  }

  private tryChair(ctx: EventCtx): ChairEvent | null {
    const pp = ctx.player.pos;
    if (roomAt(Math.floor(pp.x / CELL), Math.floor(pp.z / CELL)) === 'hall' && pp.z > 3.5 && pp.z < 15.5) return new ChairEvent(ctx, pp.z > 9.5);
    return null;
  }

  private tryGrinch(ctx: EventCtx): GrinchEvent | null {
    if (ctx.t < this.grinchNextAt || this.dog.away) return null;
    const pp = ctx.player.pos;
    const options = GRINCH_SPAWNS.filter((s) => {
      const d = dist(s, pp);
      return d > 6 && d < 12 && ctx.world.isFloorAt(s.x, s.z);
    });
    if (!options.length) return null;
    const spawn = options[Math.floor(Math.random() * options.length)];
    this.grinchNextAt = ctx.t + rand(55, 80);
    return new GrinchEvent(ctx, spawn);
  }

  private tryCourtesy(ctx: EventCtx): CourtesyEvent | null {
    const p = ctx.player;
    const sp = Math.hypot(p.vel.x, p.vel.z);
    if (sp < 1.2) return null;
    const ax = Math.abs(p.vel.x) > Math.abs(p.vel.z) ? Math.sign(p.vel.x) : 0;
    const az = ax === 0 ? Math.sign(p.vel.z) : 0;
    const axis = { x: ax, z: az };
    const need = 4.2;
    const end = { x: p.pos.x + axis.x * need, z: p.pos.z + axis.z * need };
    if (ctx.world.wallFraction(p.pos.x, p.pos.z, end.x, end.z, 0.6) < 0.99) return null;
    const lat = { x: -axis.z, z: axis.x };
    const near = [-0.9, 0, 0.9].every((o) => ctx.world.isFloorAt(end.x + lat.x * o, end.z + lat.z * o));
    if (!near) return null;
    if (dist(end, ctx.world.junction) < 1.4) return null;
    if (dist(end, TREE_POS) < 3 || dist(p.pos, TREE_POS) < 3) return null;
    return new CourtesyEvent(ctx, end, axis);
  }
}
