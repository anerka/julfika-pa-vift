import { makePerson, type PersonRig } from './characters';
import { dist, rand, type EventCtx, type GameEvent } from './eventTypes';
import { g } from './ui/glyphs';
import type { Pt } from './world';

const LINES = ['Ge hit julfikan!', 'Jag HATAR pepparkakor!', 'Stanna, din tomte!', 'Allt det där ska bli mitt!', 'Fika är för mesar!'];

/** Tid (s) jakten pågår som längst innan Grinchen tröttnar. */
export const GRINCH_MAX_CHASE = 22;
/** Så långt ifrån (m) räknas man som undkommen. */
export const GRINCH_ESCAPE_DIST = 14;
export const GRINCH_CATCH_DIST = 0.95;
const SPEED_FACTOR = 1.05;

type Stage = 'warn' | 'chase' | 'leave';

/** Grinchen dyker upp och jagar spelaren. Jakten är alltid tidsbegränsad och kan avslutas genom att springa ifrån honom. */
export class GrinchEvent implements GameEvent {
  kind = 'grinch' as const;
  done = false;
  pos: Pt;
  private rig: PersonRig;
  private stage: Stage = 'warn';
  private t = 0;
  private chaseT = 0;
  private phase = 0;
  private heading = 0;
  private wp: Pt | null = null;
  private wpTimer = 0;
  private lineT = 0;
  private leaveFrom: Pt;

  constructor(ctx: EventCtx, spawn: Pt) {
    this.pos = { ...spawn };
    this.leaveFrom = { ...spawn };
    this.rig = makePerson({ shirt: 0x2e7d32, hair: 0x558b2f, skin: 0x8bc34a, hat: 0xc62828, hatTrim: 0xffffff, pants: 0x1b5e20, pointyEars: true, scale: 1.12 });
    this.rig.holdTray(false);
    this.rig.group.position.set(this.pos.x, 0, this.pos.z);
    ctx.scene.add(this.rig.group);
    this.heading = Math.atan2(ctx.player.pos.x - this.pos.x, ctx.player.pos.z - this.pos.z);
    this.rig.group.rotation.y = this.heading;
    ctx.audio.growl();
    ctx.toast('Grinchen har fått syn på dig!', 'bad', 2600);
    ctx.shout('Grinchen', 'Jag ska ta din fika!', 2400);
  }

  get active(): boolean {
    return this.stage !== 'leave';
  }

  private steer(target: Pt, speed: number, dt: number, ctx: EventCtx): void {
    this.wpTimer -= dt;
    if (!this.wp || this.wpTimer <= 0) {
      this.wp = ctx.world.waypointToward(this.pos, target);
      this.wpTimer = 0.2;
    }
    const dx = this.wp.x - this.pos.x;
    const dz = this.wp.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.04) {
      const step = Math.min(d, speed * dt);
      this.pos.x += (dx / d) * step;
      this.pos.z += (dz / d) * step;
      let diff = Math.atan2(dx, dz) - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += diff * Math.min(1, dt * 9);
      ctx.world.collide(this.pos, 0.34);
    }
  }

  private startLeaving(ctx: EventCtx, outcome: 'timeout' | 'escaped' | 'caught'): void {
    this.stage = 'leave';
    this.t = 0;
    this.leaveFrom = { ...this.pos };
    ctx.hud.setChase(null);
    if (outcome === 'escaped') {
      ctx.audio.fanfare();
      ctx.shout('Grinchen', 'Äh, du är för snabb! Jag ger upp!', 2600);
      ctx.addBonus(10, 'Du sprang ifrån Grinchen');
    } else if (outcome === 'timeout') {
      ctx.audio.growl();
      ctx.shout('Grinchen', 'Puh... jag orkar inte mer. Humbug!', 2600);
      ctx.toast('Grinchen tröttnade och gick sin väg.', 'good', 2400);
    }
  }

  update(dt: number, ctx: EventCtx): void {
    this.t += dt;
    this.phase += dt * 9;
    const p = ctx.player.pos;
    let moving = 0;

    if (this.stage === 'warn') {
      this.heading = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
      this.rig.armR.rotation.x = -2.4;
      this.rig.armR.rotation.z = Math.sin(this.t * 14) * 0.2;
      if (this.t > 1.5) {
        this.stage = 'chase';
        this.t = 0;
        this.rig.armR.rotation.set(0, 0, 0);
      }
    } else if (this.stage === 'chase') {
      this.chaseT += dt;
      this.lineT -= dt;
      const d = dist(p, this.pos);
      this.steer(p, ctx.walkSpeed * SPEED_FACTOR, dt, ctx);
      moving = 1;
      ctx.hud.setChase(`Grinchen jagar dig! Håll ${g('sprint')} och spring!`);
      if (this.lineT <= 0) {
        ctx.audio.talk(95, 4);
        if (Math.random() < 0.6) ctx.shout('Grinchen', LINES[Math.floor(Math.random() * LINES.length)], 1800);
        this.lineT = rand(4, 6);
      }
      if (d < GRINCH_CATCH_DIST && !ctx.player.ghost) {
        this.caught(ctx);
      } else if (d > GRINCH_ESCAPE_DIST && this.chaseT > 3) {
        this.startLeaving(ctx, 'escaped');
      } else if (this.chaseT > GRINCH_MAX_CHASE) {
        this.startLeaving(ctx, 'timeout');
      }
    } else {
      this.steer(this.leaveFrom.x > p.x ? { x: this.leaveFrom.x + 8, z: this.leaveFrom.z } : { x: this.leaveFrom.x - 8, z: this.leaveFrom.z }, ctx.walkSpeed * 0.9, dt, ctx);
      moving = 1;
      this.rig.group.scale.setScalar(Math.max(0.01, 1.12 * (1 - Math.max(0, this.t - 1.2) / 0.8)));
      if (this.t > 2) this.done = true;
    }

    this.rig.animate(this.phase, moving);
    this.rig.group.position.set(this.pos.x, 0, this.pos.z);
    this.rig.group.rotation.y = this.heading;
  }

  private caught(ctx: EventCtx): void {
    const p = ctx.player.pos;
    const dx = p.x - this.pos.x;
    const dz = p.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    ctx.audio.bump();
    ctx.audio.growl();
    ctx.softShove(dx / d, dz / d, 0.12);
    ctx.stun(0.9);
    if (ctx.carrying && ctx.tray.hasCargo) {
      const n = Math.max(2, Math.ceil(ctx.tray.items.length * 0.4));
      const taken = ctx.grabFromTray(n, this.pos.x, this.pos.z);
      ctx.toast(`Grinchen snodde ${taken} saker från brickan!`, 'bad', 3000);
      ctx.shout('Grinchen', 'Hohoho... eller snarare HUMBUG!', 2400);
    } else {
      ctx.toast('Grinchen puttade till dig och skrattade.', 'bad', 2600);
    }
    this.startLeaving(ctx, 'caught');
  }

  dispose(ctx: EventCtx): void {
    ctx.hud.setChase(null);
    ctx.scene.remove(this.rig.group);
  }
}
