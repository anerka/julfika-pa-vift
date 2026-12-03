import * as THREE from 'three';
import { CHARACTERS, GRADES, type CharacterId, type Difficulty } from './config';
import { makePerson, type PersonRig } from './characters';
import type { Pt, World } from './world';

export interface MoveResult {
  ax: number;
  az: number;
  hit: boolean;
  hitSpeed: number;
  nx: number;
  nz: number;
}

const RADIUS = 0.36;
const MAX_ACCEL = 16;

export class Player {
  pos: Pt = { x: 0, z: 0 };
  vel: Pt = { x: 0, z: 0 };
  heading = 0;
  rig: PersonRig;
  group = new THREE.Group();
  radius = RADIUS;
  private phase = 0;
  /** När true flyger spelaren fritt (hundens slapstick) och kolliderar inte. */
  ghost = false;
  private character: CharacterId;

  constructor(character: CharacterId) {
    this.character = character;
    this.rig = this.buildRig(character);
    this.group.add(this.rig.group);
  }

  private buildRig(id: CharacterId): PersonRig {
    const c = CHARACTERS[id];
    const rig = makePerson({ shirt: c.shirt, hair: c.hair, hat: c.shirt === 0xc62828 ? 0x2e7d32 : 0xc62828, hatTrim: 0xffffff });
    rig.holdTray(true);
    return rig;
  }

  setCharacter(id: CharacterId): void {
    this.group.remove(this.rig.group);
    this.character = id;
    this.rig = this.buildRig(id);
    this.group.add(this.rig.group);
  }

  get stepPhase(): number {
    return this.phase;
  }

  get id(): CharacterId {
    return this.character;
  }

  teleport(p: Pt, heading: number): void {
    this.pos = { ...p };
    this.vel = { x: 0, z: 0 };
    this.heading = heading;
    this.syncMesh();
  }

  trayAnchor(): { x: number; y: number; z: number } {
    return {
      x: this.pos.x + Math.sin(this.heading) * 0.62,
      y: 1.02,
      z: this.pos.z + Math.cos(this.heading) * 0.62,
    };
  }

  update(dt: number, wish: Pt, speed: number, tau: number, world: World, frozen: boolean): MoveResult {
    if (this.ghost) return { ax: 0, az: 0, hit: false, hitSpeed: 0, nx: 0, nz: 0 };
    const tx = frozen ? 0 : wish.x * speed;
    const tz = frozen ? 0 : wish.z * speed;
    const k = 1 - Math.exp(-dt / tau);
    const pvx = this.vel.x;
    const pvz = this.vel.z;
    let vx = pvx + (tx - pvx) * k;
    let vz = pvz + (tz - pvz) * k;
    this.pos.x += vx * dt;
    this.pos.z += vz * dt;
    const col = world.collide(this.pos, this.radius);
    let hitSpeed = 0;
    if (col.hit) {
      const vn = vx * col.nx + vz * col.nz;
      if (vn < 0) {
        hitSpeed = -vn;
        vx -= vn * col.nx;
        vz -= vn * col.nz;
      }
    }
    this.vel.x = vx;
    this.vel.z = vz;
    let ax = (vx - pvx) / dt;
    let az = (vz - pvz) / dt;
    const am = Math.hypot(ax, az);
    if (am > MAX_ACCEL) {
      ax *= MAX_ACCEL / am;
      az *= MAX_ACCEL / am;
    }

    const sp = Math.hypot(vx, vz);
    if (sp > 0.25) {
      const target = Math.atan2(vx, vz);
      let d = target - this.heading;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.heading += d * (1 - Math.exp(-dt * 11));
    }
    this.phase += sp * dt * 3.6;
    this.rig.animate(this.phase, Math.min(1, sp / 1.6));
    this.syncMesh();
    return { ax, az, hit: col.hit, hitSpeed, nx: col.nx, nz: col.nz };
  }

  speedFor(mode: Difficulty): number {
    return GRADES[mode].speed;
  }

  tauFor(mode: Difficulty): number {
    return GRADES[mode].tau;
  }

  syncMesh(): void {
    this.group.position.set(this.pos.x, this.group.position.y, this.pos.z);
    this.group.rotation.y = this.heading;
  }

  private leanF = 0;
  private leanS = 0;

  /** Mjuk kroppslutning som alltid återgår till upprätt när målet är 0 (max ca 12 grader). */
  setLean(forward: number, side: number, dt: number): void {
    const MAX = 0.21;
    const tf = Math.max(-MAX, Math.min(MAX, forward));
    const ts = Math.max(-MAX, Math.min(MAX, side));
    const k = 1 - Math.exp(-dt * 9);
    this.leanF += (tf - this.leanF) * k;
    this.leanS += (ts - this.leanS) * k;
    if (Math.abs(this.leanF) < 0.002 && tf === 0) this.leanF = 0;
    if (Math.abs(this.leanS) < 0.002 && ts === 0) this.leanS = 0;
    this.rig.body.rotation.order = 'ZXY';
    this.rig.body.rotation.x = this.leanF;
    this.rig.body.rotation.z = this.leanS;
  }

  resetLean(): void {
    this.leanF = this.leanS = 0;
    this.rig.body.rotation.set(0, 0, 0);
  }
}
