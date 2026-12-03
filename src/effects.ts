import * as THREE from 'three';
import type { GameAudio } from './audio';
import type { ItemKind } from './config';
import { DogGibs } from './gibs';
import { makeItemMesh } from './trayView';
import type { World } from './world';

interface Droplet {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  amount: number;
  color: number;
}

interface Puddle {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  target: number;
  color: number;
}

interface Falling {
  group: THREE.Group;
  kind: ItemKind;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  bounces: number;
  settled: boolean;
  age: number;
  rolling: boolean;
}

export interface FloorNut {
  x: number;
  z: number;
  taken: boolean;
  group: THREE.Object3D;
}

const dropGeo = new THREE.SphereGeometry(0.03, 6, 6);
const BLOOD_COLORS = [0x8e0c0c, 0xb01818, 0x6f0808];
const puddleGeo = new THREE.CircleGeometry(1, 24);

export class Effects {
  private droplets: Droplet[] = [];
  private puddles: Puddle[] = [];
  private falling: Falling[] = [];
  private debris: THREE.Object3D[] = [];
  floorNuts: FloorNut[] = [];
  private gibs: DogGibs;

  constructor(private scene: THREE.Scene, private world: World, private audio: GameAudio) {
    this.gibs = new DogGibs(scene, world, (x, z, amount) => {
      if (this.world.isFloorAt(x, z)) this.addPuddle(x, z, amount, BLOOD_COLORS[Math.floor(Math.random() * BLOOD_COLORS.length)]);
    });
  }

  reset(): void {
    for (const d of this.droplets) this.scene.remove(d.mesh);
    for (const p of this.puddles) this.scene.remove(p.mesh);
    for (const f of this.falling) this.scene.remove(f.group);
    for (const d of this.debris) this.scene.remove(d);
    this.droplets = [];
    this.puddles = [];
    this.falling = [];
    this.debris = [];
    this.floorNuts = [];
    this.gibs.reset();
  }

  spillJuice(origin: { x: number; y: number; z: number }, dx: number, dz: number, amount: number, color = 0x6b2410): void {
    const n = Math.max(1, Math.min(18, Math.round(amount * 22)));
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(dropGeo, new THREE.MeshStandardMaterial({ color, roughness: 0.2 }));
      const s = 0.5 + Math.random() * 0.9;
      mesh.scale.setScalar(s);
      mesh.position.set(origin.x, origin.y, origin.z);
      this.scene.add(mesh);
      const sp = 1.0 + Math.random() * 1.6;
      this.droplets.push({
        mesh,
        vx: dx * sp + (Math.random() - 0.5) * 0.8,
        vy: 1.2 + Math.random() * 1.4,
        vz: dz * sp + (Math.random() - 0.5) * 0.8,
        amount: (amount / n) * 1.0,
        color,
      });
    }
    this.audio.spill(Math.min(1.5, 0.4 + amount * 2));
  }

  /** Kåda exploderar: bitar, blodstänk på golvet, eldklot och rök. */
  explodeDog(origin: { x: number; y: number; z: number }): void {
    this.gibs.burst(origin);
    for (let i = 0; i < 70; i++) {
      const color = BLOOD_COLORS[i % BLOOD_COLORS.length];
      const mesh = new THREE.Mesh(dropGeo, new THREE.MeshStandardMaterial({ color, roughness: 0.25 }));
      mesh.scale.setScalar(0.9 + Math.random() * 1.8);
      mesh.position.set(origin.x, origin.y, origin.z);
      this.scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.pow(Math.random(), 0.7) * 6.2;
      this.droplets.push({ mesh, vx: Math.cos(ang) * sp, vy: 1.5 + Math.random() * 6, vz: Math.sin(ang) * sp, amount: 0.22 + Math.random() * 0.2, color });
    }
    this.audio.explosion();
  }

  dropItem(kind: ItemKind, origin: { x: number; y: number; z: number }, vx: number, vz: number): void {
    const { group } = makeItemMesh(kind, Math.floor(Math.random() * 1000));
    group.position.set(origin.x, origin.y, origin.z);
    this.scene.add(group);
    this.falling.push({
      group,
      kind,
      vx: vx * 1.1 + (Math.random() - 0.5) * 0.4,
      vy: 0.8 + Math.random() * 0.6,
      vz: vz * 1.1 + (Math.random() - 0.5) * 0.4,
      spin: (Math.random() - 0.5) * 12,
      bounces: 0,
      settled: false,
      age: 0,
      rolling: kind === 'blandade' || kind === 'mandlar',
    });
  }

  private addPuddle(x: number, z: number, amount: number, color: number): void {
    let near = this.puddles.find((p) => p.color === color && Math.hypot(p.x - x, p.z - z) < Math.max(0.25, p.radius * 0.9));
    if (!near) {
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.15, transparent: true, opacity: 0.85, depthWrite: false });
      const mesh = new THREE.Mesh(puddleGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.012 + this.puddles.length * 0.0004, z);
      mesh.scale.setScalar(0.05);
      mesh.scale.y = 0.05;
      this.scene.add(mesh);
      near = { mesh, x, z, radius: 0.05, target: 0.1, color };
      this.puddles.push(near);
      if (this.puddles.length > 80) {
        const old = this.puddles.shift()!;
        this.scene.remove(old.mesh);
      }
    }
    near.target = Math.min(1.1, near.target + Math.sqrt(amount) * 0.28);
  }

  private settle(f: Falling): void {
    f.settled = true;
    f.group.position.y = 0.0;
    this.debris.push(f.group);
    if (this.debris.length > 110) {
      const old = this.debris.shift()!;
      this.scene.remove(old);
    }
    if (f.kind === 'blandade' || f.kind === 'mandlar') {
      this.floorNuts.push({ x: f.group.position.x, z: f.group.position.z, taken: false, group: f.group });
    }
  }

  update(dt: number): void {
    this.gibs.update(dt);
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const d = this.droplets[i];
      d.vy -= 9.8 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      if (d.mesh.position.y <= 0.02) {
        const { x, z } = d.mesh.position;
        if (this.world.isFloorAt(x, z)) this.addPuddle(x, z, d.amount, d.color);
        this.scene.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.droplets.splice(i, 1);
      }
    }
    for (const p of this.puddles) {
      if (p.radius < p.target) {
        p.radius = Math.min(p.target, p.radius + dt * 0.5);
        p.mesh.scale.set(p.radius, p.radius, p.radius);
      }
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.age += dt;
      const p = f.group.position;
      if (f.rolling && f.bounces >= 3) {
        const sp = Math.hypot(f.vx, f.vz);
        const dec = Math.min(sp, 1.4 * dt);
        if (sp > 0) {
          f.vx -= (f.vx / sp) * dec;
          f.vz -= (f.vz / sp) * dec;
        }
        p.x += f.vx * dt;
        p.z += f.vz * dt;
        if (!this.world.isFloorAt(p.x, p.z)) {
          p.x -= f.vx * dt;
          p.z -= f.vz * dt;
          f.vx = f.vz = 0;
        }
        if (Math.hypot(f.vx, f.vz) < 0.04) {
          this.settle(f);
          this.falling.splice(i, 1);
        }
        continue;
      }
      f.vy -= 9.8 * dt;
      p.x += f.vx * dt;
      p.y += f.vy * dt;
      p.z += f.vz * dt;
      f.group.rotation.y += f.spin * dt;
      if (!this.world.isFloorAt(p.x, p.z)) {
        p.x -= f.vx * dt;
        p.z -= f.vz * dt;
        f.vx *= -0.3;
        f.vz *= -0.3;
      }
      if (p.y <= 0) {
        p.y = 0;
        f.bounces++;
        if (f.kind === 'julmust') {
          this.addPuddle(p.x, p.z, 0.35, 0x6b2410);
          this.audio.splash(1.2);
          f.group.rotation.z = Math.PI / 2;
          f.group.position.y = 0.05;
          this.settle(f);
          this.falling.splice(i, 1);
        } else if (f.kind === 'julgrot') {
          this.addPuddle(p.x, p.z, 0.4, 0xf4e7cf);
          this.audio.splat();
          f.group.rotation.x = Math.PI;
          f.group.position.y = 0.065;
          this.settle(f);
          this.falling.splice(i, 1);
        } else if (f.kind === 'pepparkaka') {
          this.audio.clink();
          this.settle(f);
          this.falling.splice(i, 1);
        } else {
          f.vy = Math.abs(f.vy) * 0.5;
          f.vx *= 0.7;
          f.vz *= 0.7;
          if (f.bounces === 1) this.audio.clatter();
          if (f.vy < 0.3) f.bounces = 3;
        }
      }
    }
  }

  nearestFloorNut(x: number, z: number, maxDist: number): FloorNut | null {
    let best: FloorNut | null = null;
    let bd = maxDist;
    for (const n of this.floorNuts) {
      if (n.taken) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }

  takeNut(n: FloorNut): void {
    n.taken = true;
    this.scene.remove(n.group);
  }
}
