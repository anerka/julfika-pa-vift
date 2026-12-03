import { describe, expect, it } from 'vitest';
import { MAP } from '../src/config';
import { Tray } from '../src/tray';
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

function walk(tray: Tray, legs: Leg[], tau: number, speed: number, hardAssist = 0) {
  let vx = 0;
  let vz = 0;
  const dt = 1 / 60;
  let accTotal = 0;
  for (const leg of legs) {
    for (let t = 0; t < leg.seconds; t += dt) {
      const tx = leg.dirX * speed;
      const tz = leg.dirZ * speed;
      const k = 1 - Math.exp(-dt / tau);
      const nvx = vx + (tx - vx) * k;
      const nvz = vz + (tz - vz) * k;
      const ax = (nvx - vx) / dt;
      const az = (nvz - vz) / dt;
      vx = nvx;
      vz = nvz;
      accTotal += Math.hypot(ax, az);
      const tinX = hardAssist ? Math.max(-1, Math.min(1, (ax / 9.8) * hardAssist)) : 0;
      const tinZ = hardAssist ? Math.max(-1, Math.min(1, (az / 9.8) * hardAssist)) : 0;
      tray.step(dt, ax, az, tinX, tinZ);
    }
  }
  return accTotal;
}

const route: Leg[] = [
  { dirX: 1, dirZ: 0, seconds: 4 },
  { dirX: 0, dirZ: 1, seconds: 4 },
  { dirX: 0, dirZ: 0, seconds: 1.5 },
  { dirX: -1, dirZ: 0, seconds: 3 },
  { dirX: 0, dirZ: 0, seconds: 1.5 },
];

describe('karta', () => {
  it('har rektangulär form', () => {
    for (const row of MAP) expect(row.length).toBe(MAP[0].length);
  });
});

describe('bricka', () => {
  it('lätt: 10 nötter + julmust klarar en lugn promenad med svängar', () => {
    const tray = new Tray('easy');
    tray.load({ blandade: 10, julmust: 1 }, seeded(3));
    walk(tray, route, 0.45, 2.6);
    const c = tray.counts();
    expect(c.blandade).toBe(10);
    expect(c.julmust).toBe(1);
    expect(tray.glassFills()[0]).toBeGreaterThan(0.95);
  });

  it('svår: går att klara med aktiv tippning', () => {
    const tray = new Tray('hard');
    tray.load({ blandade: 10, julmust: 1 }, seeded(5));
    walk(tray, route, 0.45, 2.3, 1.8);
    const c = tray.counts();
    expect(c.blandade).toBeGreaterThanOrEqual(9);
    expect(tray.glassFills()[0]).toBeGreaterThan(0.8);
  });

  it('svår: utan korrigering tappar man något', () => {
    let lost = 0;
    for (let s = 1; s <= 5; s++) {
      const tray = new Tray('hard');
      tray.load({ blandade: 20, julmust: 2 }, seeded(s));
      walk(tray, route, 0.3, 2.6, 0);
      lost += tray.lostItems + tray.spilledJuice;
    }
    expect(lost).toBeGreaterThan(0);
  });

  it('en hård krock sprider lasten', () => {
    const tray = new Tray('easy');
    tray.load({ blandade: 20, julmust: 2 }, seeded(7));
    tray.step(1 / 60, 40, 0, 0, 0);
    tray.kick(1, 0, 2);
    for (let i = 0; i < 120; i++) tray.step(1 / 60, 0, 0, 0, 0);
    expect(tray.lostItems + tray.spilledJuice).toBeGreaterThan(0);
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
