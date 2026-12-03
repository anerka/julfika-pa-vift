import { CELL, MAP, MAP_H, MAP_W } from './layout';

export { CELL, MAP, MAP_H, MAP_W };
export const WALL_H = 2.7;
export const ROUND_SECONDS = 180;

export type Difficulty = 'latt' | 'medel' | 'svar' | 'galenskap';
export type CharacterId = 'martin' | 'mattias' | 'sandra';
export type ItemKind = 'julmust' | 'julgrot' | 'blandade' | 'mandlar' | 'pepparkaka';

export interface PointM {
  x: number;
  z: number;
}

/** Alla koordinater nedan är meter i världen. */
export const JUNCTION: PointM = { x: 7.8, z: 10.0 };
export const KITCHEN_PC: PointM = { x: 15.0, z: 1.05 };
export const KITCHEN_SPOT: PointM = { x: 15.0, z: 2.65 };
export const PLAYER_START: PointM = { x: 15.8, z: 4.2 };
export const TREE_POS: PointM = { x: 19.6, z: 5.8 };
export const DOG_BASKET: PointM = { x: 23.4, z: 4.1 };
/** Fönstret i lounge-rummets (S2) sydvägg (cellkolumner) och snödrivan utanför. */
export const WINDOW_CELLS = { c0: 34, c1: 38, r: 12 };
export const WINDOW_SPOT: PointM = { x: 22.8, z: 6.95 };
export const SNOWDRIFT_POS: PointM = { x: 23.0, z: 10.6 };
export const WINDOW_LANDING: PointM = { x: 22.5, z: 5.4 };

export interface DeskDef {
  x: number;
  z: number;
  spotX: number;
  spotZ: number;
  room: 'A1' | 'A2' | 'A3' | 'T1';
}

export const DESKS: DeskDef[] = [
  { x: 2.4, z: 3.4, spotX: 2.4, spotZ: 1.95, room: 'A1' },
  { x: 2.4, z: 9.1, spotX: 2.4, spotZ: 7.65, room: 'A2' },
  { x: 2.4, z: 14.7, spotX: 2.4, spotZ: 13.25, room: 'A3' },
  { x: 28.1, z: 7.6, spotX: 28.1, spotZ: 6.15, room: 'T1' },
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

export interface GradeDef {
  id: Difficulty;
  label: string;
  text: string;
  /** Högsta gånghastighet (m/s). */
  speed: number;
  /** Tidskonstant för acceleration (s). Större = släpigare start och stopp. */
  tau: number;
  /** Hur mycket kroppen lutar brickan av acceleration, bromsning och svängar. */
  lean: number;
  /** Hur kraftigt lasten glider av ren tröghet. */
  inertial: number;
  /** Hur snabbt brickan följer lutningen. */
  response: number;
  /** Största lutning spelaren själv kan ge (WASD / höger spak). */
  maxTilt: number;
  /** Hur lätt lasten tar sig över kanten (1 = normalt). */
  edge: number;
  /** Multiplikator för alla knuffar från hinder, hund och kollegor. */
  impulse: number;
  /** Jämn vinglighet som man måste parera hela tiden. */
  wobble: number;
  /** Mild bias: brickan lutar lite åt ett långsamt vandrande håll (rad). Pareras med motsatt spak. */
  drift: number;
  /** Fartmultiplikator vid spring. */
  sprintBoost: number;
}

export const GRADES: Record<Difficulty, GradeDef> = {
  latt: {
    id: 'latt',
    label: 'Lätt',
    text: 'Lugnt tempo. Brickan lutar lite åt ett håll – tryck spaken åt motsatt håll så blir den plan igen.',
    speed: 2.0,
    tau: 0.5,
    lean: 0.55,
    inertial: 0.22,
    response: 7,
    maxTilt: 0.5,
    edge: 1.15,
    impulse: 1.0,
    wobble: 0,
    drift: 0.11,
    sprintBoost: 1.45,
  },
  medel: {
    id: 'medel',
    label: 'Medel',
    text: 'Brickan lutar mer och i svängar. Parera med spaken åt motsatt håll. Hinder knuffar hårdare.',
    speed: 1.85,
    tau: 0.52,
    lean: 0.75,
    inertial: 0.32,
    response: 8,
    maxTilt: 0.5,
    edge: 1.0,
    impulse: 1.35,
    wobble: 0,
    drift: 0.14,
    sprintBoost: 1.5,
  },
  svar: {
    id: 'svar',
    label: 'Svår',
    text: 'Kroppen svajar kraftigt framåt, bakåt och i varje sväng. Du måste hela tiden jobba emot med överkroppen.',
    speed: 1.7,
    tau: 0.5,
    lean: 0.95,
    inertial: 0.4,
    response: 9,
    maxTilt: 0.5,
    edge: 1.0,
    impulse: 1.8,
    wobble: 0.03,
    drift: 0.17,
    sprintBoost: 1.5,
  },
  galenskap: {
    id: 'galenskap',
    label: 'Galenskap',
    text: 'Julstress! Brickan vill hela tiden åt alla håll, hindren slår som tomtens släde och kontoret är fullt av överraskningar.',
    speed: 1.55,
    tau: 0.46,
    lean: 1.15,
    inertial: 0.46,
    response: 10,
    maxTilt: 0.5,
    edge: 0.9,
    impulse: 2.4,
    wobble: 0.06,
    drift: 0.2,
    sprintBoost: 1.55,
  },
};

export const DIFFICULTIES = Object.keys(GRADES) as Difficulty[];
export const DIFFICULTY_INFO = GRADES;

export function parseDifficulty(v: unknown): Difficulty {
  if (v === 'easy') return 'latt';
  if (v === 'hard') return 'svar';
  return (DIFFICULTIES as string[]).includes(v as string) ? (v as Difficulty) : 'latt';
}
