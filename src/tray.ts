import { GRADES, ITEMS, ITEM_KINDS, TRAY_AREA_CAP, type Difficulty, type ItemKind } from './config';

export type Loadout = Partial<Record<ItemKind, number>>;

export interface TrayItem {
  id: number;
  kind: ItemKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  fill: number;
  sx: number;
  sz: number;
  svx: number;
  svz: number;
}

export type TrayEvent =
  | { type: 'juice'; x: number; z: number; dx: number; dz: number; amount: number }
  | { type: 'drop'; item: TrayItem; x: number; z: number; vx: number; vz: number }
  | { type: 'bounce'; kind: ItemKind };

interface Phys {
  muS: number;
  muK: number;
  escape: number;
  edge: number;
  restitution: number;
}

const PHYS: Record<ItemKind, Phys> = {
  julmust: { muS: 0.5, muK: 0.35, escape: 0.9, edge: 0.55, restitution: 0.2 },
  julgrot: { muS: 0.45, muK: 0.32, escape: 0.85, edge: 0.5, restitution: 0.15 },
  pepparkaka: { muS: 0.4, muK: 0.28, escape: 0.8, edge: 0.45, restitution: 0.25 },
  blandade: { muS: 0.2, muK: 0.1, escape: 0.75, edge: 0.42, restitution: 0.5 },
  mandlar: { muS: 0.17, muK: 0.09, escape: 0.75, edge: 0.42, restitution: 0.45 },
};

export interface StepExtras {
  /** 0..1: springer, ökar drift och lutning. */
  sprint?: number;
  /** Extra svaj från stegen (rad, världskoordinater). */
  swayX?: number;
  swayZ?: number;
}

const G = 9.8;
/** Visuell lutning av brickan = tilt * TILT_VIEW_GAIN. Aldrig mer än 45 grader. */
export const TILT_VIEW_GAIN = 1.4;
export const MAX_TILT_ANGLE = Math.PI / 4;
export const TILT_CAP = MAX_TILT_ANGLE / TILT_VIEW_GAIN;

function capTilt(v: { x: number; z: number }): void {
  const m = Math.hypot(v.x, v.z);
  if (m > TILT_CAP) {
    v.x *= TILT_CAP / m;
    v.z *= TILT_CAP / m;
  }
}
export const TRAY_RADIUS = 0.36;
const SLOSH_OMEGA = 9;
const SLOSH_DAMP = 0.1;
const SLOSH_LIMIT = 0.4;

export function loadoutArea(lo: Loadout): number {
  let a = 0;
  for (const k of ITEM_KINDS) a += (lo[k] ?? 0) * ITEMS[k].area;
  return a;
}

export function canAddToLoadout(lo: Loadout, kind: ItemKind, n: number): number {
  const def = ITEMS[kind];
  const have = lo[kind] ?? 0;
  let room = def.max - have;
  const free = TRAY_AREA_CAP - loadoutArea(lo);
  room = Math.min(room, Math.floor(free / def.area));
  return Math.max(0, Math.min(n, room));
}

export class Tray {
  items: TrayItem[] = [];
  tiltX = 0;
  tiltZ = 0;
  private clock = 0;
  slopeX = 0;
  slopeZ = 0;
  private accX = 0;
  private accZ = 0;
  /** Ständig sidodrift (rad) som man måste parera hela tiden. */
  driftX = 0;
  driftZ = 0;
  /** Hur mycket driften har trappats upp (1 = normalt, ökar när man inte pareras). */
  instab = 1;
  private driftAng = 0;
  private driftGoal = 0;
  private driftTimer = 0;
  private age = 0;
  private rng: () => number = Math.random;
  private nextId = 1;
  spilledJuice = 0;
  lostItems = 0;

  constructor(public mode: Difficulty = 'latt') {}

  get hasCargo(): boolean {
    return this.items.length > 0;
  }

  clear(): void {
    this.items = [];
    this.tiltX = this.tiltZ = 0;
    this.slopeX = this.slopeZ = this.accX = this.accZ = 0;
    this.driftX = this.driftZ = 0;
    this.instab = 1;
    this.age = 0;
    this.driftTimer = 0;
  }

  load(lo: Loadout, rand: () => number = Math.random): void {
    this.clear();
    this.rng = rand;
    this.driftAng = rand() * Math.PI * 2;
    this.driftGoal = this.driftAng;
    const order: ItemKind[] = ['julmust', 'julgrot', 'pepparkaka', 'blandade', 'mandlar'];
    for (const kind of order) {
      const n = lo[kind] ?? 0;
      for (let i = 0; i < n; i++) {
        const r = ITEMS[kind].radius;
        let x = 0;
        let z = 0;
        for (let attempt = 0; attempt < 60; attempt++) {
          const ang = rand() * Math.PI * 2;
          const rad = Math.sqrt(rand()) * (TRAY_RADIUS - r - 0.02);
          x = Math.cos(ang) * rad;
          z = Math.sin(ang) * rad;
          if (this.items.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + r + 0.004)) break;
        }
        this.items.push({
          id: this.nextId++,
          kind,
          x,
          z,
          vx: 0,
          vz: 0,
          r,
          fill: 1,
          sx: 0,
          sz: 0,
          svx: 0,
          svz: 0,
        });
      }
    }
    for (let it = 0; it < 60; it++) this.relax();
  }

  private relax(): void {
    const items = this.items;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        const min = a.r + b.r;
        if (d < min) {
          if (d < 1e-5) {
            dx = 1;
            dz = 0;
            d = 1;
          }
          const push = (min - d) / 2;
          a.x -= (dx / d) * push;
          a.z -= (dz / d) * push;
          b.x += (dx / d) * push;
          b.z += (dz / d) * push;
        }
      }
    }
    for (const a of items) {
      const d = Math.hypot(a.x, a.z);
      const lim = TRAY_RADIUS - a.r;
      if (d > lim) {
        a.x = (a.x / d) * lim;
        a.z = (a.z / d) * lim;
      }
    }
  }

  kick(dx: number, dz: number, strength: number): void {
    const g = GRADES[this.mode];
    const power = strength * g.impulse;
    for (const it of this.items) {
      const v = power * (0.6 + Math.random() * 0.8);
      it.vx += dx * v;
      it.vz += dz * v;
      if (it.kind === 'julmust') {
        it.svx += dx * power * 4;
        it.svz += dz * power * 4;
      }
    }
    const t = { x: this.tiltX + dx * power * 0.14, z: this.tiltZ + dz * power * 0.14 };
    capTilt(t);
    this.tiltX = t.x;
    this.tiltZ = t.z;
  }

  counts(): Record<ItemKind, number> {
    const c = { julmust: 0, julgrot: 0, blandade: 0, mandlar: 0, pepparkaka: 0 } as Record<ItemKind, number>;
    for (const it of this.items) c[it.kind]++;
    return c;
  }

  glassFills(): number[] {
    return this.items.filter((i) => i.kind === 'julmust').map((i) => i.fill);
  }

  /** Radien (0..1) där kantmarkeringen ritas: bräckligaste lasten på brickan. */
  warnLevel(): number {
    let min = 1;
    for (const it of this.items) min = Math.min(min, PHYS[it.kind].edge);
    return Math.min(1, min / 0.8);
  }

  step(dt: number, ax: number, az: number, tinX: number, tinZ: number, ext: StepExtras = {}): TrayEvent[] {
    const events: TrayEvent[] = [];
    const sub = dt > 0.02 ? Math.ceil(dt / 0.016) : 1;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) this.substep(h, ax, az, tinX, tinZ, ext, events);
    return events;
  }

  /** Mild, långsamt vandrande lutning (bias) som brickan alltid har. Växer lite om den lämnas oparerad. */
  private updateDrift(dt: number, g: (typeof GRADES)[Difficulty], sprint: number): void {
    this.age += dt;
    const ramp = Math.max(0, Math.min(1, (this.age - 0.5) / 1.5));
    this.driftTimer -= dt;
    if (this.driftTimer <= 0) {
      this.driftTimer = 2.5 + this.rng() * 2.5;
      this.driftGoal = this.driftAng + (this.rng() - 0.5) * 2.2;
    }
    let da = this.driftGoal - this.driftAng;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    this.driftAng += da * (1 - Math.exp(-dt * 0.7));
    const sm = Math.hypot(this.slopeX, this.slopeZ);
    if (sm > 0.22) this.instab = Math.min(1.5, this.instab + dt * 0.3);
    else this.instab = Math.max(1, this.instab - dt * 0.8);
    const amp = g.drift * ramp * this.instab * (1 + 0.3 * sprint);
    const k = 1 - Math.exp(-dt * 2);
    this.driftX += (Math.cos(this.driftAng) * amp - this.driftX) * k;
    this.driftZ += (Math.sin(this.driftAng) * amp - this.driftZ) * k;
  }

  private substep(dt: number, ax: number, az: number, tinX: number, tinZ: number, ext: StepExtras, events: TrayEvent[]): void {
    const k = 1 - Math.exp(-dt * 22);
    this.accX += (ax - this.accX) * k;
    this.accZ += (az - this.accZ) * k;

    const g = GRADES[this.mode];
    this.clock += dt;
    const wobX = g.wobble * (Math.sin(this.clock * 1.7) + 0.6 * Math.sin(this.clock * 3.1 + 1.3));
    const wobZ = g.wobble * (Math.sin(this.clock * 1.3 + 2.1) + 0.6 * Math.sin(this.clock * 2.6));
    const kk = 1 - Math.exp(-dt * g.response);
    this.updateDrift(dt, g, ext.sprint ?? 0);
    const target = {
      x: (-g.lean * this.accX) / G + tinX * g.maxTilt + wobX + this.driftX + (ext.swayX ?? 0),
      z: (-g.lean * this.accZ) / G + tinZ * g.maxTilt + wobZ + this.driftZ + (ext.swayZ ?? 0),
    };
    capTilt(target);
    this.tiltX += (target.x - this.tiltX) * kk;
    this.tiltZ += (target.z - this.tiltZ) * kk;
    let sx = this.tiltX + (-this.accX / G) * g.inertial;
    let sz = this.tiltZ + (-this.accZ / G) * g.inertial;
    const sm = Math.hypot(sx, sz);
    if (sm > 1.2) {
      sx *= 1.2 / sm;
      sz *= 1.2 / sm;
    }
    this.slopeX = sx;
    this.slopeZ = sz;

    const items = this.items;
    for (const it of items) {
      const P = PHYS[it.kind];
      const fx = G * sx;
      const fz = G * sz;
      const speed = Math.hypot(it.vx, it.vz);
      if (speed < 0.03 && Math.hypot(fx, fz) < G * P.muS) {
        it.vx = 0;
        it.vz = 0;
      } else {
        it.vx += fx * dt;
        it.vz += fz * dt;
        const sp = Math.hypot(it.vx, it.vz);
        if (sp > 0) {
          const dec = Math.min(sp, G * P.muK * dt);
          it.vx -= (it.vx / sp) * dec;
          it.vz -= (it.vz / sp) * dec;
        }
      }
      it.x += it.vx * dt;
      it.z += it.vz * dt;

      if (it.kind === 'julmust') this.slosh(it, sx, sz, dt, events);
    }

    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const min = a.r + b.r;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-9) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const nz = dz / d;
          const push = (min - d) / 2;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
          const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (rv < 0) {
            const e = Math.min(PHYS[a.kind].restitution, PHYS[b.kind].restitution);
            const j2 = (-(1 + e) * rv) / 2;
            a.vx -= j2 * nx;
            a.vz -= j2 * nz;
            b.vx += j2 * nx;
            b.vz += j2 * nz;
            if (rv < -0.4) events.push({ type: 'bounce', kind: a.kind });
          }
        }
      }
    }

    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      const P = PHYS[it.kind];
      const d = Math.hypot(it.x, it.z);
      const lim = TRAY_RADIUS - it.r * 0.6;
      if (d > lim && d > 1e-6) {
        const nx = it.x / d;
        const nz = it.z / d;
        const vn = it.vx * nx + it.vz * nz;
        const outward = sx * nx + sz * nz;
        const edge = P.edge * g.edge;
        if (vn > P.escape || outward > edge) {
          items.splice(i, 1);
          this.lostItems++;
          events.push({ type: 'drop', item: it, x: it.x, z: it.z, vx: it.vx, vz: it.vz });
        } else {
          it.x = nx * lim;
          it.z = nz * lim;
          if (vn > 0) {
            it.vx -= (1 + P.restitution) * vn * nx;
            it.vz -= (1 + P.restitution) * vn * nz;
            if (vn > 0.35) events.push({ type: 'bounce', kind: it.kind });
          }
        }
      }
    }
  }

  private slosh(it: TrayItem, sx: number, sz: number, dt: number, events: TrayEvent[]): void {
    const w = SLOSH_OMEGA;
    it.svx += (w * w * (sx - it.sx) - 2 * SLOSH_DAMP * w * it.svx) * dt;
    it.svz += (w * w * (sz - it.sz) - 2 * SLOSH_DAMP * w * it.svz) * dt;
    it.sx += it.svx * dt;
    it.sz += it.svz * dt;
    const m = Math.hypot(it.sx, it.sz);
    const lim = SLOSH_LIMIT + 0.35 * (1 - it.fill);
    if (m > lim && it.fill > 0) {
      const amount = Math.min(it.fill, (m - lim) * 1.8 * dt);
      if (amount > 0) {
        it.fill -= amount;
        this.spilledJuice += amount;
        events.push({ type: 'juice', x: it.x, z: it.z, dx: it.sx / m, dz: it.sz / m, amount });
      }
    }
  }

  /** Rycker n slumpade saker från brickan (Grinchen). Sakerna flyger mot (tx, tz) relativt brickans mitt. */
  grab(n: number, tx: number, tz: number): TrayEvent[] {
    const out: TrayEvent[] = [];
    const len = Math.hypot(tx, tz) || 1;
    for (let i = 0; i < n && this.items.length > 0; i++) {
      const idx = Math.floor(this.rng() * this.items.length);
      const [it] = this.items.splice(idx, 1);
      this.lostItems++;
      if (it.kind === 'julmust') {
        this.spilledJuice += it.fill;
        out.push({ type: 'juice', x: it.x, z: it.z, dx: tx / len, dz: tz / len, amount: it.fill });
        it.fill = 0;
      }
      out.push({ type: 'drop', item: it, x: it.x, z: it.z, vx: (tx / len) * (1.6 + Math.random()), vz: (tz / len) * (1.6 + Math.random()) });
    }
    return out;
  }

  /** Slår bort allt från brickan (besökaren). */
  slapAway(): TrayEvent[] {
    const out: TrayEvent[] = [];
    for (const it of this.items) {
      if (it.kind === 'julmust') {
        this.spilledJuice += it.fill;
        out.push({ type: 'juice', x: it.x, z: it.z, dx: 1, dz: 0.3, amount: it.fill });
        it.fill = 0;
      }
      out.push({ type: 'drop', item: it, x: it.x, z: it.z, vx: 2.5 + Math.random(), vz: (Math.random() - 0.5) * 2 });
    }
    this.lostItems += this.items.length;
    this.items = [];
    return out;
  }
}
