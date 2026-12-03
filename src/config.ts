export const CELL = 1.25;
export const WALL_H = 2.7;
export const ROUND_SECONDS = 180;

export type Difficulty = 'easy' | 'hard';
export type CharacterId = 'martin' | 'mattias' | 'sandra';
export type ItemKind = 'julmust' | 'julgrot' | 'blandade' | 'mandlar' | 'pepparkaka';

/**
 * Kontorets planlösning (28 x 18 celler). '#' = vägg, '.' = golv.
 * Kök uppe till vänster, en korridor med skarp sväng, en fyrvägskorsning
 * (norr = köket, väst = rum A, öst = rum B, syd = lobbyn med julgranen).
 */
export const MAP: string[] = [
  '############################',
  '#........###################',
  '#........###################',
  '#..............#############',
  '#..............#############',
  '#........####..#############',
  '#........####..#############',
  '#........####..#############',
  '#############..#############',
  '#..........................#',
  '#..........................#',
  '#........####..####........#',
  '#........#........#........#',
  '#........#........#........#',
  '#........#........#........#',
  '#........#........#........#',
  '#........#........#........#',
  '############################',
];

export const MAP_W = MAP[0].length;
export const MAP_H = MAP.length;

export const JUNCTION = { c: 14, r: 10 };
export const KITCHEN_PC = { c: 6.5, r: 1.55 };
export const KITCHEN_SPOT = { c: 6.5, r: 3.0 };
export const PLAYER_START = { c: 7.5, r: 4.2 };
export const TREE_POS = { c: 14, r: 15 };
export const WINDOW_CELLS = { c0: 12, c1: 15, r: 17 };
export const SNOWDRIFT_POS = { c: 14, r: 19.3 };
export const DOG_BASKET = { c: 11.3, r: 15.2 };

export const DESKS = [
  { c: 2.8, r: 15.45, spotC: 2.8, spotR: 13.9 },
  { c: 6.4, r: 15.45, spotC: 6.4, spotR: 13.9 },
  { c: 21.0, r: 15.45, spotC: 21.0, spotR: 13.9 },
  { c: 24.4, r: 15.45, spotC: 24.4, spotR: 13.9 },
];

export const DEFAULT_NAMES = ['Elias', 'Maja', 'Bosse', 'Lisbet'];

export interface ItemDef {
  kind: ItemKind;
  label: string;
  noun: (n: number) => string;
  bigStep: number;
  max: number;
  radius: number;
  area: number;
}

const circleArea = (r: number) => Math.PI * r * r;

export const ITEMS: Record<ItemKind, ItemDef> = {
  julmust: {
    kind: 'julmust',
    label: 'Julmust',
    noun: (n) => `${n} glas julmust`,
    bigStep: 1,
    max: 4,
    radius: 0.055,
    area: circleArea(0.06),
  },
  julgrot: {
    kind: 'julgrot',
    label: 'Julgröt',
    noun: (n) => `${n} ${n === 1 ? 'skål' : 'skålar'} julgröt`,
    bigStep: 1,
    max: 3,
    radius: 0.072,
    area: circleArea(0.078),
  },
  pepparkaka: {
    kind: 'pepparkaka',
    label: 'Pepparkakor',
    noun: (n) => `${n} ${n === 1 ? 'pepparkaka' : 'pepparkakor'}`,
    bigStep: 1,
    max: 6,
    radius: 0.05,
    area: circleArea(0.054),
  },
  blandade: {
    kind: 'blandade',
    label: 'Blandade nötter',
    noun: (n) => `${n} blandade nötter`,
    bigStep: 10,
    max: 30,
    radius: 0.021,
    area: circleArea(0.025),
  },
  mandlar: {
    kind: 'mandlar',
    label: 'Mandlar',
    noun: (n) => `${n} mandlar`,
    bigStep: 10,
    max: 30,
    radius: 0.023,
    area: circleArea(0.027),
  },
};

export const ITEM_KINDS = Object.keys(ITEMS) as ItemKind[];
export const TRAY_AREA_CAP = 0.2;

export interface CharacterDef {
  id: CharacterId;
  name: string;
  tagline: string;
  shirt: number;
  accent: number;
  hair: number;
  pitch: number;
  lines: { spill: string[]; bump: string[]; perfect: string[]; fall: string[]; start: string[] };
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  martin: {
    id: 'martin',
    name: 'Martin',
    tagline: 'Lugn som en tomte i snödrivan',
    shirt: 0xc62828,
    accent: 0xffffff,
    hair: 0x5d4037,
    pitch: 150,
    lines: {
      start: ['Nu fikar vi!', 'Julmusten är redo, är du?'],
      spill: ['Hoppsan hejsan!', 'Där gick julmusten!', 'Det var inte meningen...'],
      bump: ['Aj! Väggen stod i vägen.', 'Oj, där small det!'],
      perfect: ['Julfika deluxe!', 'Inte ett korn spillt!'],
      fall: ['Nämen, vem la en snödriva där?'],
    },
  },
  mattias: {
    id: 'mattias',
    name: 'Mattias',
    tagline: 'Snabb på foten, ibland för snabb',
    shirt: 0x2e7d32,
    accent: 0xffd54f,
    hair: 0xf9a825,
    pitch: 120,
    lines: {
      start: ['Brickan är min vän!', 'Kör, kör, kör!'],
      spill: ['Oj oj oj!', 'Plask! Där försvann en nöt.', 'Det där var väl kontrollerat?'],
      bump: ['Bom i väggen!', 'Nämen, väggen igen!'],
      perfect: ['Tomtens bästa servitör!', 'Klockrent!'],
      fall: ['Jag trodde det var en pepparkaksdriva!'],
    },
  },
  sandra: {
    id: 'sandra',
    name: 'Sandra',
    tagline: 'Elegant, tills brickan lutar',
    shirt: 0x1565c0,
    accent: 0xff8a80,
    hair: 0x3e2723,
    pitch: 230,
    lines: {
      start: ['God jul på er alla!', 'Dags för julfika!'],
      spill: ['Nämen kära nån!', 'Där rann julen iväg!', 'Tomten får torka upp!'],
      bump: ['Ajaj, mitt knä!', 'Väggen flyttade sig inte.'],
      perfect: ['Det blev ingen spillning alls!', 'Snyggt serverat, om jag får säga det själv.'],
      fall: ['Kallt! Kallt! Kallt!'],
    },
  },
};

export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];

export const DIFFICULTY_INFO: Record<Difficulty, { label: string; text: string }> = {
  easy: {
    label: 'Lätt',
    text: 'Gå med piltangenter/vänster spak. Brickan balanserar sig själv – bromsa och korrigera när den vinglar.',
  },
  hard: {
    label: 'Svår',
    text: 'Fötter: piltangenter/vänster spak. Tippa bricka och överkropp med WASD/höger spak, helt oberoende.',
  },
};
