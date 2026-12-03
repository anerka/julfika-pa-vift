import * as THREE from 'three';
import { CELL, MAP_H, MAP_W } from './config';
import type { Pt, World } from './world';

export function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class CameraRig {
  camera = new THREE.PerspectiveCamera(58, 1, 0.1, 220);
  yaw = 0;
  private dist = 5.0;
  private curDist = 5.0;
  private swingSide = 1;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private ready = false;
  private shakeAmt = 0;

  get forward(): Pt {
    return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
  }
  get right(): Pt {
    return { x: -Math.cos(this.yaw), z: Math.sin(this.yaw) };
  }

  /** Snabb justering så att kameran snappar mjukt till närmaste väderstreck (för besökarfrågan). */
  snapYawTo(target: number, dt: number): void {
    this.yaw += angleDiff(target, this.yaw) * (1 - Math.exp(-dt * 6));
  }

  nearestCardinal(): number {
    return Math.round(this.yaw / (Math.PI / 2)) * (Math.PI / 2);
  }

  /**
   * Mjuk följning: kameran vrider sig mot spelarens gångriktning. Går man rakt mot kameran
   * svänger den runt (långsamt) så att sikten framåt aldrig skyms av spelaren, och den hålls
   * hög med blicken riktad en bit framför spelaren.
   */
  follow(dt: number, p: Pt, heading: number, wish: Pt, wishLen: number, world: World, lockYaw: boolean): void {
    if (!lockYaw && wishLen > 0.2) {
      const fwd = this.forward;
      const dot = (wish.x * fwd.x + wish.z * fwd.z) / (Math.hypot(wish.x, wish.z) || 1);
      let diff = angleDiff(heading, this.yaw);
      let gain: number;
      if (dot > 0.5) gain = 1.5;
      else if (dot > -0.2) gain = (0.55 * (dot + 0.2)) / 0.7;
      else {
        if (Math.abs(diff) > Math.PI - 0.35) diff = this.swingSide * (Math.PI - 0.35);
        else this.swingSide = diff >= 0 ? 1 : -1;
        gain = 0.55 + 0.7 * Math.min(1, (-dot - 0.2) / 0.8);
      }
      this.yaw += diff * (1 - Math.exp(-dt * gain));
    }

    const fwd = this.forward;
    const wantedDist = this.dist;
    const desired = new THREE.Vector3(p.x - fwd.x * wantedDist, 3.6, p.z - fwd.z * wantedDist);
    const f = world.wallFraction(p.x, p.z, desired.x, desired.z, 0.4);
    const target = Math.max(0.8, wantedDist * f - 0.1);
    const rate = target < this.curDist ? 8 : 1.6;
    if (!this.ready) this.curDist = target;
    else this.curDist += (target - this.curDist) * (1 - Math.exp(-dt * rate));
    const k = (this.curDist - 0.8) / (wantedDist - 0.8);
    const h = 3.1 + 0.6 * Math.max(0, Math.min(1, k));
    const cam = new THREE.Vector3(p.x - fwd.x * this.curDist, h, p.z - fwd.z * this.curDist);
    const lookAt = new THREE.Vector3(p.x + fwd.x * 2.2, 0.55, p.z + fwd.z * 2.2);
    if (!this.ready) {
      this.pos.copy(cam);
      this.look.copy(lookAt);
      this.ready = true;
    } else {
      this.pos.lerp(cam, 1 - Math.exp(-dt * 5));
      this.look.lerp(lookAt, 1 - Math.exp(-dt * 6));
    }
    this.camera.position.copy(this.pos);
    if (this.shakeAmt > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmt;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmt;
      this.camera.position.z += (Math.random() - 0.5) * this.shakeAmt;
      this.shakeAmt *= Math.exp(-dt * 5);
    } else this.shakeAmt = 0;
    this.camera.lookAt(this.look);
  }

  /** Kort skakning (t.ex. explosion). amount i meter. */
  shake(amount: number): void {
    this.shakeAmt = Math.max(this.shakeAmt, amount);
  }

  orbit(t: number): void {
    const cx = (MAP_W * CELL) / 2;
    const cz = (MAP_H * CELL) / 2;
    const a = t * 0.07 + 0.6;
    const r = 34;
    this.camera.position.set(cx + Math.sin(a) * r * 1.1, 18 + Math.sin(t * 0.13) * 1.5, cz + Math.cos(a) * r * 0.8);
    this.camera.lookAt(cx, 0.5, cz);
    this.ready = false;
  }

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Flytta tillbaka kameran bakom en position direkt (ny runda). */
  reset(yaw: number): void {
    this.yaw = yaw;
    this.curDist = this.dist;
    this.ready = false;
  }
}
