import { ITEMS, ITEM_KINDS, type ItemKind } from './config';
import type { Loadout } from './tray';

export interface Order {
  id: number;
  deskIndex: number;
  items: Loadout;
  createdAt: number;
  carried: boolean;
}

export interface DeliveryLine {
  kind: ItemKind;
  ordered: number;
  got: number;
  fill: number;
}

export interface DeliveryResult {
  points: number;
  perfect: boolean;
  lines: DeliveryLine[];
  extras: { kind: ItemKind; n: number }[];
  comment: string;
}

export function orderSummary(items: Loadout): string {
  return ITEM_KINDS.filter((k) => (items[k] ?? 0) > 0)
    .map((k) => ITEMS[k].noun(items[k] as number))
    .join(', ');
}

export class OrderBook {
  orders: Order[] = [];
  private nextId = 1;
  private nextSpawnAt = 0;
  private lastDesk = -1;
  private spawned = 0;

  constructor(private rand: () => number = Math.random, public maxOpen = 3) {}

  reset(): void {
    this.orders = [];
    this.nextId = 1;
    this.nextSpawnAt = 0;
    this.lastDesk = -1;
    this.spawned = 0;
  }

  update(t: number): Order | null {
    if (t < this.nextSpawnAt) return null;
    if (this.orders.length >= this.maxOpen) {
      this.nextSpawnAt = t + 6;
      return null;
    }
    const order = this.spawned === 0 ? this.firstOrder(t) : this.randomOrder(t);
    this.orders.push(order);
    this.spawned++;
    this.nextSpawnAt = t + 24 + this.rand() * 8;
    return order;
  }

  private firstOrder(t: number): Order {
    this.lastDesk = 0;
    return { id: this.nextId++, deskIndex: 0, items: { blandade: 10, julmust: 1 }, createdAt: t, carried: false };
  }

  private randomOrder(t: number): Order {
    let desk = Math.floor(this.rand() * 4);
    if (desk === this.lastDesk) desk = (desk + 1 + Math.floor(this.rand() * 3)) % 4;
    this.lastDesk = desk;
    const pool: ItemKind[] = ['julmust', 'julgrot', 'mandlar', 'blandade', 'pepparkaka'];
    const kinds: ItemKind[] = [];
    const want = 1 + Math.floor(this.rand() * 3);
    while (kinds.length < want) {
      const k = pool[Math.floor(this.rand() * pool.length)];
      if (kinds.includes(k)) continue;
      if ((k === 'mandlar' && kinds.includes('blandade')) || (k === 'blandade' && kinds.includes('mandlar'))) continue;
      kinds.push(k);
    }
    const items: Loadout = {};
    for (const k of kinds) {
      if (k === 'mandlar' || k === 'blandade') items[k] = this.rand() < 0.65 ? 10 : 20;
      else if (k === 'pepparkaka') items[k] = 2 + Math.floor(this.rand() * 3);
      else items[k] = 1 + Math.floor(this.rand() * 2);
    }
    return { id: this.nextId++, deskIndex: desk, items, createdAt: t, carried: false };
  }

  remove(id: number): void {
    this.orders = this.orders.filter((o) => o.id !== id);
  }

  get(id: number): Order | undefined {
    return this.orders.find((o) => o.id === id);
  }
}

export function scoreDelivery(
  order: Order,
  counts: Record<ItemKind, number>,
  fills: number[],
  playerName: string,
  rand: () => number = Math.random,
): DeliveryResult {
  const lines: DeliveryLine[] = [];
  const extras: { kind: ItemKind; n: number }[] = [];
  let sum = 0;
  let perfect = true;
  const sortedFills = [...fills].sort((a, b) => b - a);

  for (const kind of ITEM_KINDS) {
    const ordered = order.items[kind] ?? 0;
    const got = counts[kind];
    if (ordered === 0) {
      if (got > 0) {
        extras.push({ kind, n: got });
        perfect = false;
      }
      continue;
    }
    let frac: number;
    let fill = 1;
    if (kind === 'julmust') {
      const used = sortedFills.slice(0, ordered);
      frac = used.reduce((a, f) => a + Math.min(1, f), 0) / ordered;
      fill = used.length ? used.reduce((a, f) => a + f, 0) / used.length : 0;
      if (got !== ordered || used.some((f) => f < 0.95)) perfect = false;
    } else {
      frac = Math.min(got, ordered) / ordered;
      if (got !== ordered) perfect = false;
    }
    const extra = Math.max(0, got - ordered) / ordered;
    const lineScore = Math.max(0, frac - extra * 0.5);
    sum += lineScore;
    lines.push({ kind, ordered, got, fill });
  }

  let score = lines.length ? sum / lines.length : 0;
  for (const e of extras) score -= Math.min(0.2, 0.05 * e.n);
  score = Math.max(0, Math.min(1, score));
  const points = perfect ? 100 : Math.min(99, Math.round(score * 100));
  return { points, perfect, lines, extras, comment: commentFor(lines, extras, perfect, playerName, rand) };
}

function pick<T>(arr: T[], rand: () => number): T {
  return arr[Math.floor(rand() * arr.length)];
}

function commentFor(
  lines: DeliveryLine[],
  extras: { kind: ItemKind; n: number }[],
  perfect: boolean,
  playerName: string,
  rand: () => number,
): string {
  if (perfect) {
    return pick(
      [
        `Precis det jag ville ha, tack ${playerName}!`,
        'Perfekt julfika! Inte en droppe fel.',
        'Wow – exakt rätt antal och full julmust!',
      ],
      rand,
    );
  }
  const parts: string[] = [];
  for (const l of lines) {
    if (l.kind === 'julmust' && l.got >= l.ordered && l.fill < 0.95) {
      parts.push(
        l.fill < 0.35
          ? 'Min julmust är ju nästan tom!'
          : `Min julmust är bara ${Math.round(l.fill * 100)} % full – vad hände?`,
      );
    } else if (l.got < l.ordered) {
      parts.push(
        l.got === 0
          ? `Jag beställde ${ITEMS[l.kind].noun(l.ordered)} men fick ingenting!`
          : `Jag beställde ${ITEMS[l.kind].noun(l.ordered)} men fick bara ${l.got}.`,
      );
    } else if (l.got > l.ordered) {
      parts.push(`Oj, jag fick ${l.got - l.ordered} för många ${ITEMS[l.kind].label.toLowerCase()} – tack ändå!`);
    }
  }
  for (const e of extras) {
    parts.push(`Jag beställde aldrig ${ITEMS[e.kind].label.toLowerCase()}, men det går bra.`);
  }
  return parts.slice(0, 2).join(' ') || 'Tack för fikat!';
}
