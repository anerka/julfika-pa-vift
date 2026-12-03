/**
 * Kontorets planlösning, byggd efter ritningen (rektanglar i enheter om en cell).
 * Varje rum får golv inuti sin rektangel; väggen mellan två rum är en cell tjock och
 * dörrar sågas ut där rummen delar vägg. Alla mått i världen är meter (CELL per cell).
 */
export const CELL = 0.625;

export type RoomId =
  | 'A1'
  | 'A2'
  | 'A3'
  | 'hall'
  | 'kitchen'
  | 'mid'
  | 'den'
  | 'lobby'
  | 'S1'
  | 'S2'
  | 'T1'
  | 'link'
  | 'T2';

export interface Room {
  id: RoomId;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Rektanglar i ritningens enheter. Golvet ligger på x0+1..x1-1 och y0+1..y1-1 (cellindex). */
export const ROOMS: Room[] = [
  { id: 'A1', x0: 0, y0: 0, x1: 8, y1: 10 },
  { id: 'A2', x0: 0, y0: 10, x1: 8, y1: 18 },
  { id: 'A3', x0: 0, y0: 18, x1: 8, y1: 28 },
  { id: 'hall', x0: 8, y0: 0, x1: 16, y1: 28 },
  { id: 'kitchen', x0: 16, y0: 0, x1: 28, y1: 8 },
  { id: 'mid', x0: 19, y0: 8, x1: 28, y1: 14 },
  { id: 'den', x0: 16, y0: 14, x1: 28, y1: 20 },
  { id: 'lobby', x0: 16, y0: 20, x1: 27, y1: 28 },
  { id: 'S1', x0: 28, y0: 0, x1: 40, y1: 4 },
  { id: 'S2', x0: 28, y0: 4, x1: 40, y1: 12 },
  { id: 'T1', x0: 40, y0: 0, x1: 49, y1: 16 },
  { id: 'link', x0: 49, y0: 0, x1: 54, y1: 4 },
  { id: 'T2', x0: 54, y0: 0, x1: 63, y1: 16 },
];

export interface Door {
  axis: 'v' | 'h';
  /** Väggens kolumn (v) eller rad (h). */
  at: number;
  /** Första raden (v) eller kolumnen (h) i dörröppningen. */
  from: number;
  between: [RoomId, RoomId];
}

const DOOR_CELLS = 3;
export const DOOR_WIDTH = DOOR_CELLS * CELL;

/** Dörrar sitter bara där de grå markeringarna står på ritningen – inte på varje gemensam vägg. */
export const DOORS: Door[] = [
  { axis: 'v', at: 8, from: 2, between: ['A1', 'hall'] },
  { axis: 'h', at: 10, from: 3, between: ['A1', 'A2'] },
  { axis: 'v', at: 8, from: 11, between: ['A2', 'hall'] },
  { axis: 'h', at: 18, from: 3, between: ['A2', 'A3'] },
  { axis: 'v', at: 8, from: 22, between: ['A3', 'hall'] },
  { axis: 'v', at: 16, from: 2, between: ['hall', 'kitchen'] },
  { axis: 'v', at: 16, from: 15, between: ['hall', 'den'] },
  { axis: 'v', at: 16, from: 22, between: ['hall', 'lobby'] },
  { axis: 'h', at: 8, from: 22, between: ['kitchen', 'mid'] },
  { axis: 'h', at: 14, from: 20, between: ['mid', 'den'] },
  { axis: 'h', at: 20, from: 18, between: ['den', 'lobby'] },
  { axis: 'v', at: 28, from: 1, between: ['kitchen', 'S1'] },
  { axis: 'h', at: 4, from: 32, between: ['S1', 'S2'] },
  { axis: 'v', at: 40, from: 1, between: ['S1', 'T1'] },
  { axis: 'v', at: 49, from: 1, between: ['T1', 'link'] },
  { axis: 'v', at: 54, from: 1, between: ['link', 'T2'] },
];

const COLS = 64;
const ROWS = 29;

export const roomFloor = (r: Room) => ({ c0: r.x0 + 1, c1: r.x1 - 1, r0: r.y0 + 1, r1: r.y1 - 1 });

function buildGrid(): { map: string[]; rooms: (RoomId | 'door' | null)[][] } {
  const rooms: (RoomId | 'door' | null)[][] = Array.from({ length: ROWS }, () => Array<RoomId | 'door' | null>(COLS).fill(null));
  for (const room of ROOMS) {
    const f = roomFloor(room);
    for (let r = f.r0; r <= f.r1; r++) for (let c = f.c0; c <= f.c1; c++) rooms[r][c] = room.id;
  }
  for (const d of DOORS) {
    for (let i = 0; i < DOOR_CELLS; i++) {
      const c = d.axis === 'v' ? d.at : d.from + i;
      const r = d.axis === 'v' ? d.from + i : d.at;
      rooms[r][c] = 'door';
    }
  }
  const map = rooms.map((row) => row.map((v) => (v ? '.' : '#')).join(''));
  return { map, rooms };
}

const grid = buildGrid();
export const MAP: string[] = grid.map;
export const MAP_W = COLS;
export const MAP_H = ROWS;

export function roomAt(c: number, r: number): RoomId | 'door' | null {
  return grid.rooms[r]?.[c] ?? null;
}

export const wx = (c: number) => c * CELL;
export const wz = (r: number) => r * CELL;

/** Rummets golv i meter. */
export function roomBox(id: RoomId): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const room = ROOMS.find((r) => r.id === id)!;
  const f = roomFloor(room);
  return { minX: wx(f.c0), maxX: wx(f.c1 + 1), minZ: wz(f.r0), maxZ: wz(f.r1 + 1) };
}

export function doorCenter(d: Door): { x: number; z: number } {
  if (d.axis === 'v') return { x: wx(d.at + 0.5), z: wz(d.from + DOOR_CELLS / 2) };
  return { x: wx(d.from + DOOR_CELLS / 2), z: wz(d.at + 0.5) };
}
