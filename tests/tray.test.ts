import { describe, expect, it } from 'vitest';
import { DESKS, DIFFICULTIES, GRADES, MAP, parseDifficulty } from '../src/config';
import { CELL, DOORS, ROOMS, roomAt } from '../src/layout';
import { MAX_TILT_ANGLE, TILT_VIEW_GAIN, Tray } from '../src/tray';
import { OrderBook, scoreDelivery } from '../src/orders';

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

interface Leg {
  dirX: number;
  dirZ: number;
  seconds: number;
}

function walk(tray: Tray, legs: Leg[], assist = 0) {
  const g = GRADES[tray.mode];
  let vx = 0;
  let vz = 0;
  const dt = 1 / 60;
  const ctl = { x: 0, z: 0 };
  for (const leg of legs) {
    for (let t = 0; t < leg.seconds; t += dt) {
      const k = 1 - Math.exp(-dt / g.tau);
      const nvx = vx + (leg.dirX * g.speed - vx) * k;
      const nvz = vz + (leg.dirZ * g.speed - vz) * k;
      const ax = (nvx - vx) / dt;
      const az = (nvz - vz) / dt;
      vx = nvx;
      vz = nvz;
      const ideal = (a: number, drift: number) =>
        Math.max(-1, Math.min(1, assist * (((g.lean + g.inertial) * a) / 9.8 - drift) / g.maxTilt));
      ctl.x += (ideal(ax, tray.driftX) - ctl.x) * (1 - Math.exp(-dt * 6));
      ctl.z += (ideal(az, tray.driftZ) - ctl.z) * (1 - Math.exp(-dt * 6));
      tray.step(dt, ax, az, ctl.x, ctl.z);
    }
  }
}

const route: Leg[] = [
  { dirX: 1, dirZ: 0, seconds: 4 },
  { dirX: 0, dirZ: 1, seconds: 4 },
  { dirX: 0, dirZ: 0, seconds: 1.2 },
  { dirX: -1, dirZ: 0, seconds: 3 },
  { dirX: 0, dirZ: -1, seconds: 3 },
  { dirX: 1, dirZ: 0, seconds: 3 },
  { dirX: 0, dirZ: 1, seconds: 2 },
  { dirX: -1, dirZ: 0, seconds: 4 },
  { dirX: 0, dirZ: 0, seconds: 1 },
];

function loss(grade: (typeof DIFFICULTIES)[number], assist: number): number {
  let total = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const tray = new Tray(grade);
    tray.load({ blandade: 10, julmust: 1 }, seeded(seed));
    walk(tray, route, assist);
    total += tray.lostItems + tray.spilledJuice;
  }
  return total / 6;
}

describe('karta', () => {
  it('har rektangulär form', () => {
    for (const row of MAP) expect(row.length).toBe(MAP[0].length);
  });

  it('har dörrar bara där ritningen visar dem och köket når alla rum', () => {
    const open = (c: number, r: number) => MAP[r]?.[c] === '.';
    const seen = new Set<string>();
    const start = [Math.floor(15 / CELL), Math.floor(2.5 / CELL)];
    const queue = [start];
    seen.add(start.join(','));
    while (queue.length) {
      const [c, r] = queue.pop()!;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${c + dc},${r + dr}`;
        if (open(c + dc, r + dr) && !seen.has(key)) {
          seen.add(key);
          queue.push([c + dc, r + dr]);
        }
      }
    }
    const reached = new Set<string>();
    for (const k of seen) {
      const [c, r] = k.split(',').map(Number);
      const id = roomAt(c, r);
      if (id) reached.add(id);
    }
    for (const room of ROOMS) expect(reached.has(room.id), room.id).toBe(true);
    expect(DOORS).toHaveLength(16);
  });

  it('de tre vänstra rummen är djupare än tidigare och skrivborden ligger i dem', () => {
    const h = (id: string) => {
      const r = ROOMS.find((x) => x.id === id)!;
      return r.y1 - r.y0;
    };
    expect(h('A1')).toBe(10);
    expect(h('A3')).toBe(10);
    expect(DESKS.slice(0, 3).map((d) => d.room)).toEqual(['A1', 'A2', 'A3']);
  });
});

describe('grader', () => {
  it('har fyra grader med svenska namn', () => {
    expect(DIFFICULTIES).toEqual(['latt', 'medel', 'svar', 'galenskap']);
    expect(DIFFICULTIES.map((d) => GRADES[d].label)).toEqual(['Lätt', 'Medel', 'Svår', 'Galenskap']);
  });

  it('gamla namn mappas till nya grader', () => {
    expect(parseDifficulty('easy')).toBe('latt');
    expect(parseDifficulty('hard')).toBe('svar');
    expect(parseDifficulty('galenskap')).toBe('galenskap');
  });

  it('säkert tempo blir långsammare och stötar kraftigare för högre grad', () => {
    for (let i = 1; i < DIFFICULTIES.length; i++) {
      const lo = GRADES[DIFFICULTIES[i - 1]];
      const hi = GRADES[DIFFICULTIES[i]];
      expect(hi.speed).toBeLessThan(lo.speed);
      expect(hi.impulse).toBeGreaterThan(lo.impulse);
      expect(hi.lean).toBeGreaterThan(lo.lean);
    }
  });

  it('kompenserar man med bålen går det bra på lätt men inte utan på galenskap', () => {
    expect(loss('latt', 1)).toBeLessThan(1);
    expect(loss('galenskap', 1)).toBeGreaterThanOrEqual(loss('latt', 1));
    expect(loss('galenskap', 1)).toBeLessThan(4);
    expect(loss('svar', 1)).toBeLessThan(2);
    expect(loss('galenskap', 0)).toBeGreaterThan(5);
  });
});

describe('bricka', () => {
  it('lätt: 10 nötter + julmust klarar en promenad med korrigering', () => {
    const tray = new Tray('latt');
    tray.load({ blandade: 10, julmust: 1 }, seeded(3));
    walk(tray, route, 1);
    expect(tray.counts().blandade).toBe(10);
    expect(tray.glassFills()[0]).toBeGreaterThan(0.9);
  });

  it('brickan har alltid en mild lutning (bias) som växer fram när spaken släpps', () => {
    for (const grade of DIFFICULTIES) {
      const tray = new Tray(grade);
      tray.load({ blandade: 10, julmust: 1 }, seeded(4));
      for (let i = 0; i < 60 * 6; i++) tray.step(1 / 60, 0, 0, 0, 0);
      const tilt = Math.hypot(tray.tiltX, tray.tiltZ);
      expect(tilt, grade).toBeGreaterThan(0.06);
      expect(tilt, grade).toBeLessThan(0.34);
    }
  });

  it('motsatt spak gör brickan plan igen (återhämtning), även på galenskap', () => {
    for (const grade of DIFFICULTIES) {
      const g = GRADES[grade];
      const tray = new Tray(grade);
      tray.load({ blandade: 10, julmust: 1 }, seeded(6));
      for (let i = 0; i < 60 * 5; i++) tray.step(1 / 60, 0, 0, 0, 0);
      const before = Math.hypot(tray.tiltX, tray.tiltZ);
      for (let i = 0; i < 60 * 4; i++) {
        const stick = (v: number, d: number) => Math.max(-1, Math.min(1, -(d + 0.5 * v) / g.maxTilt));
        tray.step(1 / 60, 0, 0, stick(tray.tiltX, tray.driftX), stick(tray.tiltZ, tray.driftZ));
      }
      const after = Math.hypot(tray.tiltX, tray.tiltZ);
      expect(after, grade).toBeLessThan(0.06);
      expect(after, grade).toBeLessThan(before);
    }
  });

  it('lutningen är hårt begränsad till 45 grader i alla riktningar', () => {
    for (const grade of DIFFICULTIES) {
      const tray = new Tray(grade);
      tray.load({ blandade: 10, julmust: 1 }, seeded(2));
      for (let i = 0; i < 600; i++) {
        const a = (i / 40) * Math.PI;
        tray.kick(Math.cos(a), Math.sin(a), 3);
        tray.step(1 / 60, Math.cos(a) * 60, Math.sin(a) * 60, Math.cos(a + 2), Math.sin(a + 2), { sprint: 1, swayX: 0.5, swayZ: -0.5 });
        expect(Math.hypot(tray.tiltX, tray.tiltZ) * TILT_VIEW_GAIN).toBeLessThanOrEqual(MAX_TILT_ANGLE + 1e-9);
      }
    }
  });

  it('spring ökar driften men en aktiv spelare klarar sig fortfarande på lätt', () => {
    const tray = new Tray('latt');
    tray.load({ blandade: 10, julmust: 1 }, seeded(5));
    walk(tray, route, 1);
    expect(tray.lostItems).toBeLessThan(3);
  });

  it('en hård krock sprider lasten och galenskap slår hårdare än lätt', () => {
    const hit = (g: 'latt' | 'galenskap') => {
      const tray = new Tray(g);
      tray.load({ blandade: 20, julmust: 2 }, seeded(7));
      tray.kick(1, 0, 1.2);
      for (let i = 0; i < 180; i++) tray.step(1 / 60, 0, 0, 0, 0);
      return tray.lostItems + tray.spilledJuice;
    };
    expect(hit('galenskap')).toBeGreaterThan(0);
    expect(hit('galenskap')).toBeGreaterThanOrEqual(hit('latt'));
  });
});

describe('beställningar och poäng', () => {
  it('första beställningen är 10 blandade nötter + 1 julmust till första skrivbordet', () => {
    const book = new OrderBook(seeded(1));
    const o = book.update(0)!;
    expect(o.deskIndex).toBe(0);
    expect(o.items).toEqual({ blandade: 10, julmust: 1 });
  });

  it('perfekt leverans ger 100 poäng', () => {
    const order = { id: 1, deskIndex: 0, items: { blandade: 10, julmust: 1 }, createdAt: 0, carried: true };
    const counts = { julmust: 1, julgrot: 0, blandade: 10, mandlar: 0, pepparkaka: 0 };
    const r = scoreDelivery(order, counts, [1], 'Martin', seeded(1));
    expect(r.perfect).toBe(true);
    expect(r.points).toBe(100);
  });

  it('saknade och spillda saker ger avdrag', () => {
    const order = { id: 1, deskIndex: 0, items: { blandade: 10, julmust: 1 }, createdAt: 0, carried: true };
    const counts = { julmust: 1, julgrot: 0, blandade: 6, mandlar: 0, pepparkaka: 0 };
    const r = scoreDelivery(order, counts, [0.5], 'Martin', seeded(1));
    expect(r.perfect).toBe(false);
    expect(r.points).toBeLessThan(80);
    expect(r.comment.length).toBeGreaterThan(0);
  });
});
