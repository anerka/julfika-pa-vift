import type { GameAudio } from './audio';
import { DESKS } from './config';
import type { PersonRig } from './characters';
import type { Hud } from './ui/hud';
import type { Pt } from './world';

const IDLE_LINES = ['Hej på dig!', 'God jul!', 'Mmm, det doftar pepparkakor!', 'Har du sett Kåda?', 'Akta julmusten!', 'Fina tomtemössan!', 'Jag fikar helst med mandlar.', 'Pssst – Grinchen går runt idag.'];
const ORDER_LINES = ['Är det min fika? Tack!', 'Äntligen – jag är hungrig!', 'Här borta! Jag har väntat!'];
const PITCHES = [210, 150, 120, 250];
const HEAR_RANGE = 4.6;

/** Kollegorna vid skrivborden pratar när man går förbi: korta svenska repliker plus pladderljud. */
export class ColleagueChatter {
  private cooldown: number[] = [];
  private bob: number[] = [];
  private global = 0;

  reset(): void {
    this.cooldown = DESKS.map(() => 2 + Math.random() * 4);
    this.bob = DESKS.map(() => 0);
    this.global = 0;
  }

  update(
    dt: number,
    player: Pt,
    d: { people: PersonRig[]; names: string[]; audio: GameAudio; hud: Hud; deskSpots: Pt[]; wantedDesk: number | null; busy: boolean },
  ): void {
    this.global = Math.max(0, this.global - dt);
    d.people.forEach((rig, i) => {
      this.bob[i] = Math.max(0, (this.bob[i] ?? 0) - dt);
      rig.head.rotation.x = this.bob[i] > 0 ? Math.sin(this.bob[i] * 18) * 0.18 : 0;
      const near = Math.hypot(player.x - d.deskSpots[i].x, player.z - d.deskSpots[i].z) < HEAR_RANGE;
      if (!near || d.busy) return;
      this.cooldown[i] = (this.cooldown[i] ?? 3) - dt;
      if (this.cooldown[i] > 0 || this.global > 0) return;
      const wants = d.wantedDesk === i;
      const lines = wants ? ORDER_LINES : IDLE_LINES;
      const line = lines[Math.floor(Math.random() * lines.length)];
      d.audio.talk(PITCHES[i] ?? 180, Math.max(3, Math.min(7, Math.round(line.length / 4))));
      d.hud.say(d.names[i], line, 2200);
      this.bob[i] = 0.9;
      this.cooldown[i] = 11 + Math.random() * 8;
      this.global = 4;
    });
  }
}
