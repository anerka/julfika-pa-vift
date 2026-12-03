import type * as THREE from 'three';
import type { GameAudio } from './audio';
import type { CameraRig } from './camera';
import type { Effects } from './effects';
import type { Input } from './input';
import type { Player } from './player';
import type { Tray } from './tray';
import type { Hud } from './ui/hud';
import type { Pt, World } from './world';

export interface EventCtx {
  world: World;
  player: Player;
  tray: Tray;
  effects: Effects;
  audio: GameAudio;
  hud: Hud;
  input: Input;
  cam: CameraRig;
  scene: THREE.Scene;
  t: number;
  carrying: boolean;
  /** Spelarens vanliga gånghastighet (m/s) på aktuell nivå. */
  walkSpeed: number;
  names: string[];
  visitedKitchen: boolean;
  greeted: Set<number>;
  toast(text: string, kind?: 'info' | 'good' | 'bad' | 'event', ms?: number): void;
  shout(who: string, text: string, ms?: number): void;
  kick(dx: number, dz: number, strength: number): void;
  shove(dx: number, dz: number, dist: number): void;
  /** Lätt knuff: flyttar spelaren några centimeter, ingen skalning med nivån. */
  softShove(dx: number, dz: number, dist: number): void;
  /** Tar bort n saker från brickan (Grinchen). Returnerar antal. */
  grabFromTray(n: number, fromX: number, fromZ: number): number;
  /** Fryser spelaren en kort stund (snubblar, blir ertad). */
  stun(seconds: number): void;
  slapTray(): void;
  /** Kådas explosion: bitar, blodstänk, ljud och skakning vid origin. */
  explodeDog(origin: { x: number; y: number; z: number }): void;
  /** Tryckvåg mot spelaren: riktning bort från explosionen, styrka 0..1 (närmare = starkare). */
  blast(dx: number, dz: number, strength: number): void;
  shake(amount: number): void;
  addBonus(points: number, label: string): void;
  fallLine(): string;
}

export interface GameEvent {
  kind: 'chair' | 'courtesy' | 'visitor' | 'grinch';
  done: boolean;
  update(dt: number, ctx: EventCtx): void;
  dispose(ctx: EventCtx): void;
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const possessive = (name: string) => (/[sxz]$/i.test(name) ? name : `${name}s`);
