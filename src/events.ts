import * as THREE from 'three';
import type { GameAudio } from './audio';
import type { CameraRig } from './camera';
import { makeDog, makeOfficeChair, makePerson, type DogRig, type PersonRig } from './characters';
import { CELL, TREE_POS } from './config';
import { roomAt } from './layout';
import type { Effects } from './effects';
import type { Input } from './input';
import type { Player } from './player';
import type { Tray } from './tray';
import type { Hud, PointDir } from './ui/hud';
import type { Pt, World } from './world';

export interface EventCtx {
  world: World;
  player: Player;
  tray: Tray;
  effects: Effects;
  audio: GameAudio;
  hud: Hud;
  input: Input;
  cam: CameraRig;
  scene: THREE.Scene;
  t: number;
  carrying: boolean;
  names: string[];
  visitedKitchen: boolean;
  greeted: Set<number>;
  toast(text: string, kind?: 'info' | 'good' | 'bad' | 'event', ms?: number): void;
  shout(who: string, text: string, ms?: number): void;
  kick(dx: number, dz: number, strength: number): void;
  shove(dx: number, dz: number, dist: number): void;
  slapTray(): void;
  addBonus(points: number, label: string): void;
  fallLine(): string;
}

interface GameEvent {
  kind: 'chair' | 'courtesy' | 'visitor' | 'dog';
  done: boolean;
  update(dt: number, ctx: EventCtx): void;
  dispose(ctx: EventCtx): void;
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
const possessive = (name: string) => (/[sxz]$/i.test(name) ? name : `${name}s`);
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/* ------------------------------------------------------------------ Kåda ---- */

export class DogActor {
  rig: DogRig;
  pos: Pt;
  heading = 0;
  state: 'hidden' | 'enter' | 'chase' | 'nudge' | 'sniff' | 'return' | 'rest' | 'proud' = 'hidden';
  private timer = 0;
  private phase = 0;
  private target: Pt | null = null;
  private nutTarget: ReturnType<Effects['nearestFloorNut']> = null;
  private nudged = false;
  slapCooldown = 0;
  private flingT = -1;
  private flingFrom: Pt = { x: 0, z: 0 };
  private flingStage: 'out' | 'stuck' | 'back' | 'none' = 'none';
  private stuckT = 0;
  private flingTo: Pt = { x: 0, z: 0 };
  private fromH = 1;

  constructor(private scene: THREE.Scene, private world: World) {
    this.rig = makeDog();
    this.pos = { ...world.dogBasket };
    this.rig.group.visible = false;
    scene.add(this.rig.group);
  }

  get visible(): boolean {
    return this.state !== 'hidden';
  }

  get busy(): boolean {
    return this.state === 'enter' || this.state === 'chase' || this.state === 'nudge' || this.state === 'sniff' || this.state === 'return';
  }

  appear(ctx: EventCtx): void {
    this.state = 'enter';
    this.timer = 0;
    this.nudged = false;
    this.nutTarget = null;
    this.pos = { x: this.world.dogBasket.x + 0.2, z: this.world.dogBasket.z - 0.2 };
    this.rig.group.visible = true;
    ctx.audio.bark();
    ctx.toast('Voff! Kåda, kontorshunden, har vaknat!', 'event', 3200);
  }

  reset(): void {
    this.state = 'hidden';
    this.rig.group.visible = false;
    this.rig.group.position.y = 0;
    this.pos = { ...this.world.dogBasket };
    this.flingStage = 'none';
    this.slapCooldown = 0;
  }

  private wp: Pt | null = null;
  private wpTimer = 0;

  /** Går mot p via dörrar (BFS). Returnerar fågelvägen till p, inte till mellanmålet. */
  private moveToward(p: Pt, speed: number, dt: number, world: World): number {
    const total = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    this.wpTimer -= dt;
    if (!this.wp || this.wpTimer <= 0) {
      this.wp = world.waypointToward(this.pos, p);
      this.wpTimer = 0.2;
    }
    const wp = this.wp;
    const dx = wp.x - this.pos.x;
    const dz = wp.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.05) {
      const step = Math.min(d, speed * dt);
      this.pos.x += (dx / d) * step;
      this.pos.z += (dz / d) * step;
      const target = Math.atan2(dx, dz);
      let diff = target - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += diff * Math.min(1, dt * 10);
      world.collide(this.pos, 0.3);
    }
    return total;
  }

  update(dt: number, ctx: EventCtx): void {
    this.phase += dt * (this.state === 'rest' ? 0 : 9);
    this.slapCooldown = Math.max(0, this.slapCooldown - dt);
    if (this.state !== 'hidden') this.timer += dt;
    const player = ctx.player.pos;
    let moving = 0;
    let excited = 0.2;

    switch (this.state) {
      case 'enter':
        if (this.timer > 1.4) {
          this.state = 'chase';
          this.timer = 0;
        }
        excited = 1;
        break;
      case 'chase': {
        const d = this.moveToward(player, 3.3, dt, ctx.world);
        moving = d > 0.6 ? 1 : 0.2;
        excited = 1;
        const seen = d < 1.15 && ctx.world.wallFraction(this.pos.x, this.pos.z, player.x, player.z, 0.2) > 0.99;
        if (seen) {
          if (ctx.carrying && !this.nudged) {
            this.state = 'nudge';
            this.timer = 0;
          } else if (!ctx.carrying && this.timer > 6) {
            this.state = 'return';
          }
        }
        if (this.timer > 20 && !this.nudged) this.state = 'return';
        break;
      }
      case 'nudge':
        moving = 0;
        excited = 1;
        this.rig.head.rotation.x = Math.sin(this.timer * 20) * 0.35;
        if (this.timer > 0.35 && !this.nudged) {
          this.nudged = true;
          const dx = player.x - this.pos.x;
          const dz = player.z - this.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          ctx.audio.bark();
          ctx.audio.bump();
          ctx.kick(dx / d, dz / d, 1.5);
          ctx.shove(dx / d, dz / d, 0.3);
          ctx.toast('Kåda knuffar till brickan!', 'event', 1800);
        }
        if (this.timer > 1.0) {
          this.rig.head.rotation.x = 0;
          this.nutTarget = ctx.effects.nearestFloorNut(this.pos.x, this.pos.z, 12);
          this.state = this.nutTarget ? 'sniff' : 'return';
          this.timer = 0;
          if (this.nutTarget) ctx.toast('Kåda nosar efter en tappad nöt...', 'event', 1800);
        }
        break;
      case 'sniff':
        if (this.nutTarget && !this.nutTarget.taken) {
          const d = this.moveToward(this.nutTarget, 2.6, dt, ctx.world);
          moving = d > 0.3 ? 1 : 0;
          if (d <= 0.3) {
            this.rig.head.rotation.x = 0.6 + Math.sin(this.timer * 14) * 0.15;
            this.pausedSniff = (this.pausedSniff ?? 0) + dt;
            if (this.pausedSniff > 1.8) {
              ctx.effects.takeNut(this.nutTarget);
              this.pausedSniff = 0;
              this.rig.head.rotation.x = 0;
              ctx.audio.tick();
              ctx.toast('Slurp! Kåda tog nöten.', 'event', 1400);
              this.state = 'return';
              this.timer = 0;
            }
          }
        } else {
          this.state = 'return';
        }
        break;
      case 'return': {
        const d = this.moveToward(this.world.dogBasket, 2.4, dt, ctx.world);
        moving = d > 0.4 ? 1 : 0;
        if (d < 0.4) {
          this.state = 'rest';
          this.timer = 0;
        }
        break;
      }
      case 'rest':
        this.rig.head.rotation.x = 0.35;
        this.rig.group.scale.y = 0.92;
        break;
      case 'proud':
        excited = 1;
        this.rig.head.rotation.x = Math.sin(this.timer * 12) * 0.25;
        if (this.timer > 2.2) {
          this.state = 'return';
          this.rig.head.rotation.x = 0;
        }
        break;
      default:
        break;
    }
    if (this.state !== 'rest') this.rig.group.scale.y = 1;
    if (this.state !== 'sniff' && this.state !== 'nudge' && this.state !== 'proud' && this.state !== 'rest') this.rig.head.rotation.x = 0;
    this.rig.animate(this.phase, moving, excited);
    this.rig.group.position.set(this.pos.x, 0, this.pos.z);
    this.rig.group.rotation.y = this.heading;
    this.updateFling(dt, ctx);
  }

  private pausedSniff = 0;

  /** Spelaren (tomhänt) klappar hunden: slapstick ut genom fönstret. */
  tryPet(ctx: EventCtx): boolean {
    if (!this.visible || ctx.carrying || this.flingStage !== 'none' || this.slapCooldown > 0) return false;
    if (dist(ctx.player.pos, this.pos) > 1.9) return false;
    ctx.audio.bark();
    ctx.toast('Kåda blir överförtjust – och välter dig rakt ut genom fönstret!', 'event', 2600);
    this.flingStage = 'out';
    this.flingT = 0;
    this.flingFrom = { ...ctx.player.pos };
    this.flingTo = { ...ctx.world.windowSpot };
    this.fromH = 0;
    ctx.player.ghost = true;
    ctx.player.vel = { x: 0, z: 0 };
    this.state = 'proud';
    this.timer = 0;
    this.slapCooldown = 30;
    ctx.audio.whoosh();
    return true;
  }

  get flinging(): boolean {
    return this.flingStage !== 'none';
  }

  private updateFling(dt: number, ctx: EventCtx): void {
    if (this.flingStage === 'none') return;
    const p = ctx.player;
    const world = ctx.world;
    this.flingT += dt;
    if (this.flingStage === 'out') {
      const span = dist(this.flingFrom, this.flingTo);
      const dur = Math.min(2.2, 1.05 + span * 0.045);
      const k = Math.min(1, this.flingT / dur);
      p.pos.x = this.flingFrom.x + (this.flingTo.x - this.flingFrom.x) * k;
      p.pos.z = this.flingFrom.z + (this.flingTo.z - this.flingFrom.z) * k;
      p.group.position.y = Math.sin(k * Math.PI) * Math.max(1.6, Math.min(3.6, span * 0.2));
      p.group.rotation.x = k * Math.PI * 2;
      p.group.rotation.y = p.heading;
      p.syncMesh();
      if (k >= 1) {
        this.flingStage = 'stuck';
        this.flingT = 0;
        this.flingFrom = { ...world.windowSpot };
        this.flingTo = { x: world.drift.x, z: world.drift.z - 0.3 };
      }
    } else if (this.flingStage === 'stuck') {
      const dur = 0.7;
      const k = Math.min(1, this.flingT / dur);
      p.pos.x = this.flingFrom.x + (this.flingTo.x - this.flingFrom.x) * k;
      p.pos.z = this.flingFrom.z + (this.flingTo.z - this.flingFrom.z) * k;
      if (k < 1) {
        p.group.position.y = 1.0 * Math.sin(k * Math.PI * 0.5) * (1 - k) + 0.1;
        p.group.rotation.x = Math.PI * 2 + k * 2;
      } else {
        p.group.position.y = -0.35;
        p.group.rotation.x = 2.0;
        this.stuckT += dt;
        if (this.stuckT > 0.02 && this.stuckT - dt <= 0.02) {
          ctx.audio.splat();
          ctx.shout('', ctx.fallLine(), 2400);
        }
      }
      p.syncMesh();
      if (this.flingT > 3.6) {
        this.flingStage = 'back';
        this.flingT = 0;
        this.stuckT = 0;
        this.flingFrom = { x: world.drift.x, z: world.drift.z - 0.3 };
        this.flingTo = { x: world.windowSpot.x - 0.3, z: world.windowSpot.z - 1.6 };
        ctx.audio.boing();
        ctx.toast('Brrr! Tillbaka in genom fönstret.', 'event', 1800);
      }
    } else if (this.flingStage === 'back') {
      const dur = 1.0;
      const k = Math.min(1, this.flingT / dur);
      p.pos.x = this.flingFrom.x + (this.flingTo.x - this.flingFrom.x) * k;
      p.pos.z = this.flingFrom.z + (this.flingTo.z - this.flingFrom.z) * k;
      p.group.position.y = Math.sin(k * Math.PI) * 1.8 - (1 - k) * 0.35 * (1 - k);
      p.group.rotation.x = (1 - k) * 2.0;
      p.syncMesh();
      if (k >= 1) {
        p.group.position.y = 0;
        p.group.rotation.x = 0;
        p.ghost = false;
        p.vel = { x: 0, z: 0 };
        this.flingStage = 'none';
        ctx.audio.slip();
        ctx.shout('', 'Det var kallt, men härligt!', 1800);
      }
    }
  }
}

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

  constructor(ctx: EventCtx) {
    this.question = VisitorEvent.pickQuestion(ctx);
    this.rig = makePerson({ shirt: 0x6a1b9a, hair: 0xeeeeee, hat: 0x00897b, hatTrim: 0xffd54f, pointyEars: true });
    this.rig.holdTray(false);
    const j = ctx.world.junction;
    this.rig.group.position.set(j.x, 0, j.z);
    const toPlayer = Math.atan2(ctx.player.pos.x - j.x, ctx.player.pos.z - j.z);
    this.rig.group.rotation.y = toPlayer;
    ctx.scene.add(this.rig.group);
    this.alignYaw = ctx.cam.nearestCardinal();
    ctx.audio.alert();
    ctx.audio.voice(300, 5);
    ctx.hud.showVisitor(this.question.text);
    ctx.shout('Besökare', this.question.text, VisitorEvent.DURATION * 1000);
  }

  static pickQuestion(ctx: EventCtx): Question {
    const list: Question[] = [{ text: 'Hej! Vilket håll är det till julgranen?', answer: 'E' }];
    if (ctx.visitedKitchen) list.push({ text: 'Ursäkta, vilket håll är det till köket?', answer: 'N' });
    const deskAnswers: ('N' | 'S' | 'E' | 'W')[] = ['N', 'W', 'S', 'E'];
    ctx.greeted.forEach((i) => {
      list.push({ text: `Vilket håll är det till ${possessive(ctx.names[i])} skrivbord?`, answer: deskAnswers[i] });
    });
    return list[Math.floor(Math.random() * list.length)];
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

export class EventManager {
  active: GameEvent | null = null;
  dog: DogActor;
  private nextAt = 25;
  private lastKind: GameEvent['kind'] | null = null;
  private dogStarted = false;
  private visitorDone = false;
  private count = 0;
  private dogEndsAt = 0;

  constructor(scene: THREE.Scene, private world: World) {
    this.dog = new DogActor(scene, world);
  }

  reset(ctx: EventCtx): void {
    if (this.active) this.active.dispose(ctx);
    this.active = null;
    this.nextAt = 25;
    this.lastKind = null;
    this.dogStarted = false;
    this.visitorDone = false;
    this.count = 0;
    this.dog.reset();
    ctx.player.ghost = false;
  }

  get freezePlayer(): boolean {
    return this.active instanceof VisitorEvent && this.active.frozen;
  }

  get lockCamera(): boolean {
    return this.freezePlayer || this.dog.flinging;
  }

  get eventCount(): number {
    return this.count;
  }

  update(dt: number, ctx: EventCtx): void {
    this.dog.update(dt, ctx);

    if (this.active) {
      this.active.update(dt, ctx);
      if (this.active.kind === 'dog' && !this.dog.busy) this.active.done = true;
      if (this.active.done) {
        this.active.dispose(ctx);
        this.nextAt = ctx.t + rand(13, 20);
        this.active = null;
      }
      return;
    }
    if (ctx.player.ghost) return;
    if (ctx.t < this.nextAt) return;

    if (!this.dogStarted) {
      this.dogStarted = true;
      this.dog.appear(ctx);
      this.lastKind = 'dog';
      this.count++;
      this.dogEndsAt = ctx.t + 24;
      this.active = {
        kind: 'dog',
        done: false,
        update: () => {
          if (ctx.t > this.dogEndsAt) this.active!.done = true;
        },
        dispose: () => {
          if (this.dog.busy) this.dog.state = 'return';
        },
      };
      return;
    }

    if (!this.visitorDone && ctx.carrying && ctx.tray.hasCargo && dist(ctx.player.pos, ctx.world.junction) < 1.9 && ctx.t > 30) {
      const forced = ctx.t > 100;
      if (forced || Math.random() < 0.7) {
        this.visitorDone = true;
        this.active = new VisitorEvent(ctx);
        this.lastKind = 'visitor';
        this.count++;
        return;
      }
    }

    if (this.count >= 6) return;
    const options: ('chair' | 'courtesy')[] = ['chair', 'courtesy'];
    const pick = options.filter((k) => k !== this.lastKind);
    const kind = pick[Math.floor(Math.random() * pick.length)] ?? 'chair';
    if (kind === 'chair') {
      const pp = ctx.player.pos;
      if (roomAt(Math.floor(pp.x / CELL), Math.floor(pp.z / CELL)) === 'hall' && pp.z > 3.5 && pp.z < 15.5) {
        this.active = new ChairEvent(ctx, pp.z > 9.5);
        this.lastKind = 'chair';
        this.count++;
      }
    } else {
      const ev = this.tryCourtesy(ctx);
      if (ev) {
        this.active = ev;
        this.lastKind = 'courtesy';
        this.count++;
      }
    }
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

export const DOG_PET_RANGE = 1.9;
