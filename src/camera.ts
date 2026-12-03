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
  private dist = 4.1;
  private curDist = 4.1;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private ready = false;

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
   * Mjuk följning: kameran vrider sig långsamt mot spelarens blickriktning, men inte när man backar
   * eller står still, så sidosteg/baklänges ger inget hårt kamerasnäpp.
   */
  follow(dt: number, p: Pt, heading: number, wish: Pt, wishLen: number, world: World, lockYaw: boolean): void {
    if (!lockYaw && wishLen > 0.2) {
      const fwd = this.forward;
      const dot = (wish.x * fwd.x + wish.z * fwd.z) / (Math.hypot(wish.x, wish.z) || 1);
      if (dot > -0.4) {
        const diff = angleDiff(heading, this.yaw);
        const gain = dot > 0.5 ? 1.7 : (0.6 * (dot + 0.4)) / 0.9;
        this.yaw += diff * (1 - Math.exp(-dt * gain));
      }
    }

    const fwd = this.forward;
    const head = new THREE.Vector3(p.x, 1.45, p.z);
    const wantedDist = this.dist;
    const desired = new THREE.Vector3(p.x - fwd.x * wantedDist, 2.9, p.z - fwd.z * wantedDist);
    const f = world.wallFraction(p.x, p.z, desired.x, desired.z, 0.4);
    const target = Math.max(1.35, wantedDist * f - 0.1);
    const rate = target < this.curDist ? 14 : 2.2;
    this.curDist += (target - this.curDist) * (1 - Math.exp(-dt * rate));
    const k = (this.curDist - 1.35) / (wantedDist - 1.35);
    const h = 2.0 + 0.9 * Math.max(0, Math.min(1, k));
    const cam = new THREE.Vector3(p.x - fwd.x * this.curDist, h, p.z - fwd.z * this.curDist);
    const lookAt = new THREE.Vector3(p.x + fwd.x * 1.4, 0.95, p.z + fwd.z * 1.4);
    void head;
    if (!this.ready) {
      this.pos.copy(cam);
      this.look.copy(lookAt);
      this.ready = true;
    } else {
      const kp = 1 - Math.exp(-dt * 11);
      this.pos.lerp(cam, kp);
      this.look.lerp(lookAt, kp);
    }
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }

  orbit(t: number): void {
    const cx = (MAP_W * CELL) / 2;
    const cz = (MAP_H * CELL) / 2;
    const a = t * 0.07 + 0.6;
    const r = 25;
    this.camera.position.set(cx + Math.sin(a) * r * 1.15, 15 + Math.sin(t * 0.13) * 1.5, cz + Math.cos(a) * r * 0.85);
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
