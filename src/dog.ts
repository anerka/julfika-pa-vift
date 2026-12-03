import * as THREE from 'three';
import { makeDog, type DogRig } from './characters';
import { dist, rand, type EventCtx } from './eventTypes';
import type { Effects } from './effects';
import type { Pt, World } from './world';

export type DogState =
  | 'hidden'
  | 'enter'
  | 'chase'
  | 'nudge'
  | 'sniff'
  | 'return'
  | 'rest'
  | 'carried'
  | 'thrown'
  | 'outside'
  | 'comeback'
  | 'fuse'
  | 'gone';

export type DogToss = 'throw' | 'kick';

export const DOG_PICKUP_RANGE = 1.7;
export const WINDOW_RANGE = 1.9;
const CARRY_LIMIT = 30;
/** Sekunder från att dynamiten stoppas i halsen tills Kåda exploderar. */
export const FUSE_SECONDS = 3;
/** Så långt (m) når tryckvågen. Närmast = starkast knuff, vid kanten nästan inget. */
export const BLAST_RADIUS = 6.5;
/** Tryckvågens styrka 0..1 på avstånd d (m); väggar i vägen dämpar den. */
export function blastStrength(d: number, open: boolean): number {
  return Math.pow(Math.max(0, 1 - d / BLAST_RADIUS), 1.3) * (open ? 1 : 0.35);
}
const LIT_BURNOUT = 12;
const GONE_SECONDS = 9;

/** Kåda, kontorshunden: stör lätt, kan lyftas och kastas eller sparkas ut genom fönstret. */
export class DogActor {
  rig: DogRig;
  pos: Pt;
  heading = 0;
  state: DogState = 'hidden';
  slapCooldown = 0;
  private timer = 0;
  private phase = 0;
  private barkT = 0;
  private nudged = false;
  private pausedSniff = 0;
  private nutTarget: ReturnType<Effects['nearestFloorNut']> = null;
  private wp: Pt | null = null;
  private wpTimer = 0;
  private toss: DogToss = 'throw';
  private from: Pt = { x: 0, z: 0 };
  private to: Pt = { x: 0, z: 0 };
  private carryT = 0;
  /** Dynamitstickan är tänd men inte stoppad i halsen än. */
  lit = false;
  private litT = 0;
  private fuseT = 0;
  private lastTick = -1;
  private panicT = 0;
  private panicDir = 0;
  private afterBlast = false;

  constructor(private scene: THREE.Scene, private world: World) {
    this.rig = makeDog();
    this.pos = { ...world.dogBasket };
    this.rig.group.visible = false;
    scene.add(this.rig.group);
  }

  get visible(): boolean {
    return this.state !== 'hidden';
  }

  /** Kåda är aktiv i kontoret och stör (inte bärs eller är utomhus). */
  get busy(): boolean {
    return this.state === 'enter' || this.state === 'chase' || this.state === 'nudge' || this.state === 'sniff' || this.state === 'return';
  }

  get carried(): boolean {
    return this.state === 'carried';
  }

  get away(): boolean {
    return this.state === 'thrown' || this.state === 'outside' || this.state === 'comeback' || this.state === 'gone';
  }

  get fusing(): boolean {
    return this.state === 'fuse';
  }

  get resting(): boolean {
    return this.state === 'hidden' || this.state === 'rest';
  }

  appear(ctx: EventCtx): void {
    this.state = 'enter';
    this.timer = 0;
    this.nudged = false;
    this.nutTarget = null;
    this.pos = { x: this.world.dogBasket.x + 0.2, z: this.world.dogBasket.z - 0.2 };
    this.rig.group.visible = true;
    ctx.audio.bark();
    ctx.toast('Voff! Kåda, kontorshunden, har vaknat!', 'event', 3000);
  }

  reset(): void {
    this.state = 'hidden';
    this.rig.group.visible = false;
    this.rig.group.position.y = 0;
    this.rig.group.rotation.set(0, 0, 0);
    this.pos = { ...this.world.dogBasket };
    this.slapCooldown = 0;
    this.carryT = 0;
    this.lit = false;
    this.fuseT = 0;
    this.afterBlast = false;
    this.rig.group.scale.set(1, 1, 1);
    this.rig.setDynamite('none', 0);
  }

  /** Går mot p via dörrar (BFS). Returnerar fågelvägen till p. */
  private moveToward(p: Pt, speed: number, dt: number, stopAt = 0): number {
    const total = dist(p, this.pos);
    if (total <= stopAt) return total;
    this.wpTimer -= dt;
    if (!this.wp || this.wpTimer <= 0) {
      this.wp = this.world.waypointToward(this.pos, p);
      this.wpTimer = 0.2;
    }
    const dx = this.wp.x - this.pos.x;
    const dz = this.wp.z - this.pos.z;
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
      this.world.collide(this.pos, 0.3);
    }
    return total;
  }

  canPickUp(ctx: EventCtx): boolean {
    if (!this.visible || this.carried || this.away || this.fusing || ctx.carrying || this.slapCooldown > 0) return false;
    return dist(ctx.player.pos, this.pos) < DOG_PICKUP_RANGE;
  }

  nearWindow(ctx: EventCtx): boolean {
    return dist(ctx.player.pos, this.world.windowSpot) < WINDOW_RANGE;
  }

  pickUp(ctx: EventCtx): void {
    this.state = 'carried';
    this.carryT = 0;
    this.timer = 0;
    ctx.audio.yelp();
    ctx.toast('Du lyfte upp Kåda! Bär honom till fönstret vid granen.', 'event', 3200);
  }

  /** Tänder en dynamitstav. Den måste sedan stoppas i halsen på Kåda (bekräfta) för att starta nedräkningen. */
  lightDynamite(ctx: EventCtx): void {
    if (!this.carried || this.lit) return;
    this.lit = true;
    this.litT = 0;
    ctx.audio.ignite();
    ctx.audio.yelp();
    ctx.toast('Du tände en dynamitstav! Stoppa den i halsen på Kåda – eller släck den.', 'event', 3600);
  }

  extinguish(ctx: EventCtx, message = 'Du släckte stubinen. Kåda andas ut.'): void {
    if (!this.lit) return;
    this.lit = false;
    ctx.toast(message, 'info', 2200);
  }

  /** Dynamiten ner i halsen: Kåda släpps och exploderar efter FUSE_SECONDS. */
  stuffDynamite(ctx: EventCtx): void {
    if (!this.carried || !this.lit) return;
    const h = ctx.player.heading;
    this.pos = { x: ctx.player.pos.x + Math.sin(h) * 0.8, z: ctx.player.pos.z + Math.cos(h) * 0.8 };
    ctx.world.collide(this.pos, 0.3);
    this.state = 'fuse';
    this.lit = false;
    this.fuseT = 0;
    this.timer = 0;
    this.lastTick = -1;
    this.panicT = 0;
    this.heading = h;
    this.slapCooldown = 99;
    this.afterBlast = true;
    ctx.audio.yelp();
    ctx.audio.ignite();
    ctx.toast('Dynamiten sitter i halsen på Kåda! SPRING!', 'bad', 2200);
  }

  private explode(ctx: EventCtx): void {
    const origin = { x: this.pos.x, y: 0.45, z: this.pos.z };
    this.state = 'gone';
    this.timer = 0;
    this.rig.group.visible = false;
    this.rig.group.scale.set(1, 1, 1);
    this.rig.setDynamite('none', 0);
    ctx.hud.setFuse(null);
    ctx.explodeDog(origin);
    const p = ctx.player.pos;
    let dx = p.x - this.pos.x;
    let dz = p.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) {
      dx = -Math.sin(ctx.player.heading);
      dz = -Math.cos(ctx.player.heading);
    } else {
      dx /= d;
      dz /= d;
    }
    const open = ctx.world.wallFraction(this.pos.x, this.pos.z, p.x, p.z, 0.2) > 0.99;
    const strength = blastStrength(d, open);
    ctx.shake(0.12 + 0.45 * Math.pow(Math.max(0, 1 - d / (BLAST_RADIUS * 1.6)), 1.2));
    if (strength > 0.02) ctx.blast(dx, dz, strength);
  }

  /** Släpper ner hunden där man står; han trippar tillbaka till korgen. */
  putDown(ctx: EventCtx, message = 'Du la ner Kåda försiktigt.'): void {
    this.state = 'return';
    this.timer = 0;
    this.slapCooldown = 8;
    this.rig.group.rotation.set(0, 0, 0);
    this.rig.group.position.y = 0;
    ctx.audio.bark(0.6);
    ctx.toast(message, 'info', 2000);
  }

  /** Kasta (mjukt, stor båge) eller sparka (kort, hårt) ut genom fönstret. */
  tossOut(ctx: EventCtx, kind: DogToss): void {
    this.toss = kind;
    this.state = 'thrown';
    this.timer = 0;
    const h = ctx.player.heading;
    this.from = { x: ctx.player.pos.x + Math.sin(h) * 0.5, z: ctx.player.pos.z + Math.cos(h) * 0.5 };
    this.to = { x: this.world.drift.x + rand(-0.9, 0.9), z: this.world.drift.z + rand(-0.3, 0.7) };
    this.heading = Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z);
    if (kind === 'kick') {
      ctx.audio.whoosh();
      ctx.audio.yelp();
      ctx.toast('Du sparkade ut Kåda genom fönstret!', 'event', 2600);
    } else {
      ctx.audio.whoosh();
      ctx.audio.bark(0.8);
      ctx.toast('Du kastade ut Kåda genom fönstret – ut i snön!', 'event', 2600);
    }
  }

  private flightPose(k: number): void {
    const kick = this.toss === 'kick';
    const arc = kick ? 1.3 : 2.6;
    const y = 0.9 * (1 - k) + Math.sin(k * Math.PI) * arc;
    this.pos.x = this.from.x + (this.to.x - this.from.x) * k;
    this.pos.z = this.from.z + (this.to.z - this.from.z) * k;
    this.rig.group.position.set(this.pos.x, Math.max(-0.2, y), this.pos.z);
    this.rig.group.rotation.set(kick ? k * Math.PI * 2.5 : -k * Math.PI * 2, this.heading, kick ? k * Math.PI * 4 : 0);
  }

  update(dt: number, ctx: EventCtx): void {
    this.phase += dt * (this.state === 'rest' ? 0 : 9);
    this.slapCooldown = Math.max(0, this.slapCooldown - dt);
    this.barkT -= dt;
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
        const d = this.moveToward(player, 3.2, dt, 0.85);
        moving = d > 1.0 ? 1 : 0.1;
        excited = 1;
        if (this.barkT <= 0 && d < 7) {
          ctx.audio.bark();
          this.barkT = rand(3.2, 5);
        }
        const seen = d < 1.15 && ctx.world.wallFraction(this.pos.x, this.pos.z, player.x, player.z, 0.2) > 0.99;
        if (seen && ctx.carrying && !this.nudged) {
          this.state = 'nudge';
          this.timer = 0;
        }
        if (!ctx.carrying && this.timer > 16) this.state = 'return';
        if (this.timer > 20 && !this.nudged) this.state = 'return';
        break;
      }
      case 'nudge':
        moving = 0;
        excited = 1;
        this.rig.head.rotation.x = Math.sin(this.timer * 20) * 0.3;
        if (this.timer > 0.35 && !this.nudged) {
          this.nudged = true;
          const dx = player.x - this.pos.x;
          const dz = player.z - this.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          ctx.audio.bark(0.8);
          ctx.softShove(dx / d, dz / d, 0.04);
          ctx.kick(dx / d, dz / d, 0.3);
          ctx.toast('Kåda nosar på brickan.', 'event', 1600);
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
          const d = this.moveToward(this.nutTarget, 2.6, dt);
          moving = d > 0.3 ? 1 : 0;
          if (d <= 0.3) {
            this.rig.head.rotation.x = 0.6 + Math.sin(this.timer * 14) * 0.15;
            this.pausedSniff += dt;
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
        const d = this.moveToward(this.world.dogBasket, 2.4, dt);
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
      case 'carried': {
        this.carryT += dt;
        const h = ctx.player.heading;
        this.pos = { x: player.x + Math.sin(h) * 0.5, z: player.z + Math.cos(h) * 0.5 };
        this.heading = h;
        excited = 1;
        moving = 1;
        this.rig.head.rotation.x = Math.sin(this.timer * 9) * 0.25;
        if (this.barkT <= 0) {
          ctx.audio.yelp();
          this.barkT = rand(2.6, 4);
        }
        if (this.lit) {
          this.litT += dt;
          ctx.audio.fuse();
          if (this.litT > LIT_BURNOUT) this.extinguish(ctx, 'Stubinen brann ut av sig själv.');
        }
        if (this.carryT > CARRY_LIMIT) {
          this.lit = false;
          this.pos = { x: player.x + Math.sin(h) * 0.7, z: player.z + Math.cos(h) * 0.7 };
          this.putDown(ctx, 'Kåda slingrade sig loss och sprang därifrån.');
        }
        break;
      }
      case 'thrown': {
        const dur = this.toss === 'kick' ? 0.95 : 1.4;
        const k = Math.min(1, this.timer / dur);
        this.flightPose(k);
        if (k >= 1) {
          this.state = 'outside';
          this.timer = 0;
          this.barkT = 0.4;
          ctx.audio.splat();
        }
        break;
      }
      case 'outside': {
        const stay = this.toss === 'kick' ? 5 : 3.2;
        this.rig.group.position.set(this.pos.x, -0.12, this.pos.z);
        this.rig.group.rotation.set(0, this.heading + Math.sin(this.timer * 22) * 0.25, 0);
        excited = 1;
        if (this.barkT <= 0) {
          ctx.audio.bark(this.toss === 'kick' ? 1.3 : 0.9);
          this.barkT = 1.1;
        }
        if (this.timer > stay) {
          this.state = 'comeback';
          this.timer = 0;
          this.from = { ...this.pos };
          this.to = { x: this.world.windowSpot.x - 0.6, z: this.world.windowSpot.z - 0.9 };
          this.toss = 'throw';
          ctx.audio.whoosh();
        }
        break;
      }
      case 'fuse': {
        this.fuseT += dt;
        this.panicT -= dt;
        if (this.panicT <= 0) {
          this.panicT = rand(0.25, 0.5);
          this.panicDir = Math.random() * Math.PI * 2;
        }
        this.heading += (this.panicDir - this.heading) * Math.min(1, dt * 6);
        this.pos.x += Math.sin(this.panicDir) * 2.7 * dt;
        this.pos.z += Math.cos(this.panicDir) * 2.7 * dt;
        ctx.world.collide(this.pos, 0.3);
        moving = 1;
        excited = 1.5;
        ctx.audio.fuse();
        if (this.barkT <= 0) {
          ctx.audio.yelp();
          this.barkT = 0.45;
        }
        const step = Math.floor(this.fuseT);
        if (step !== this.lastTick && step < FUSE_SECONDS) {
          this.lastTick = step;
          ctx.audio.fuseTick(step === FUSE_SECONDS - 1);
        }
        const left = Math.max(0, FUSE_SECONDS - this.fuseT);
        ctx.hud.setFuse(`SPRING! Kåda exploderar om <b>${Math.ceil(left)}</b>`);
        const k = this.fuseT / FUSE_SECONDS;
        this.rig.group.scale.setScalar(1 + 0.22 * k * (0.6 + 0.4 * Math.abs(Math.sin(this.fuseT * 22))));
        if (this.fuseT >= FUSE_SECONDS) this.explode(ctx);
        break;
      }
      case 'gone':
        if (this.timer > GONE_SECONDS) {
          this.state = 'comeback';
          this.timer = 0;
          this.from = { ...this.world.drift };
          this.to = { x: this.world.windowSpot.x - 0.6, z: this.world.windowSpot.z - 0.9 };
          this.toss = 'throw';
          this.rig.group.visible = true;
          ctx.audio.whoosh();
        }
        break;
      case 'comeback': {
        const k = Math.min(1, this.timer / 1.1);
        this.flightPose(k);
        this.rig.group.rotation.set(0, Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z), 0);
        if (k >= 1) {
          this.rig.group.position.y = 0;
          this.state = 'return';
          this.timer = 0;
          this.slapCooldown = 14;
          ctx.audio.bark();
          ctx.toast(this.afterBlast ? 'Kåda är tillbaka – hel och vit som nysnö, som om inget hänt!' : 'Kåda är tillbaka och skakar av sig snön!', 'event', 2600);
          this.afterBlast = false;
        }
        break;
      }
      default:
        break;
    }

    if (this.state !== 'rest' && this.state !== 'fuse') this.rig.group.scale.y = 1;
    this.rig.setDynamite(this.state === 'fuse' ? 'mouth' : this.lit ? 'held' : 'none', this.timer + this.fuseT);
    if (this.state !== 'sniff' && this.state !== 'nudge' && this.state !== 'rest' && this.state !== 'carried') this.rig.head.rotation.x = 0;
    this.rig.animate(this.phase, moving, excited);
    const flying = this.state === 'thrown' || this.state === 'comeback' || this.state === 'outside';
    if (!flying) {
      if (this.state === 'carried') {
        this.rig.group.position.set(this.pos.x, 0.82 + Math.sin(this.timer * 7) * 0.03, this.pos.z);
        this.rig.group.rotation.set(-0.3, this.heading, Math.sin(this.timer * 11) * 0.2);
      } else {
        this.rig.group.position.set(this.pos.x, 0, this.pos.z);
        this.rig.group.rotation.set(0, this.heading, 0);
      }
    }
  }
}
