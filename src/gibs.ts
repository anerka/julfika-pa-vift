import * as THREE from 'three';
import type { World } from './world';

interface Gib {
  group: THREE.Group;
  vx: number;
  vy: number;
  vz: number;
  sx: number;
  sy: number;
  sz: number;
  half: number;
  settled: boolean;
  age: number;
}

interface Fx {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  kind: 'flash' | 'smoke';
  vy: number;
}

const WHITE = 0xf6f6f0;
const BLOOD = 0xa30f0f;
const LIFE = 22;

const std = (color: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color, roughness: rough });
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const sphereGeo = new THREE.SphereGeometry(1, 14, 12);

/** Bitar av Kåda: vita klumpar med blodiga ytor som flyger, studsar och stannar kvar en stund. */
export class DogGibs {
  private gibs: Gib[] = [];
  private fx: Fx[] = [];

  constructor(
    private scene: THREE.Scene,
    private world: World,
    private onBounce: (x: number, z: number, amount: number) => void,
  ) {}

  reset(): void {
    for (const g of this.gibs) this.scene.remove(g.group);
    for (const f of this.fx) this.scene.remove(f.mesh);
    this.gibs = [];
    this.fx = [];
  }

  private piece(w: number, h: number, d: number, color: number, bloody: boolean): THREE.Group {
    const group = new THREE.Group();
    const m = new THREE.Mesh(boxGeo, std(color));
    m.scale.set(w, h, d);
    m.castShadow = true;
    group.add(m);
    if (bloody) {
      const cap = new THREE.Mesh(boxGeo, std(BLOOD, 0.35));
      cap.scale.set(w * 1.02, h * 0.45, d * 1.02);
      cap.position.y = h * 0.28;
      group.add(cap);
      const cap2 = new THREE.Mesh(boxGeo, std(BLOOD, 0.35));
      cap2.scale.set(w * 0.5, h * 1.02, d * 0.5);
      cap2.position.set(w * 0.15, 0, d * 0.1);
      group.add(cap2);
    }
    return group;
  }

  burst(origin: { x: number; y: number; z: number }): void {
    const specs: { w: number; h: number; d: number; color: number; bloody: boolean }[] = [
      { w: 0.3, h: 0.3, d: 0.32, color: WHITE, bloody: true },
      { w: 0.3, h: 0.28, d: 0.3, color: WHITE, bloody: true },
      { w: 0.26, h: 0.25, d: 0.26, color: WHITE, bloody: true },
      { w: 0.16, h: 0.12, d: 0.16, color: 0xfff1d6, bloody: true },
      { w: 0.09, h: 0.28, d: 0.09, color: WHITE, bloody: true },
      { w: 0.09, h: 0.28, d: 0.09, color: WHITE, bloody: true },
      { w: 0.09, h: 0.24, d: 0.09, color: WHITE, bloody: true },
      { w: 0.09, h: 0.24, d: 0.09, color: WHITE, bloody: true },
      { w: 0.07, h: 0.16, d: 0.1, color: 0xd5d5d0, bloody: true },
      { w: 0.07, h: 0.16, d: 0.1, color: 0xd5d5d0, bloody: true },
      { w: 0.07, h: 0.07, d: 0.3, color: WHITE, bloody: false },
      { w: 0.18, h: 0.16, d: 0.18, color: 0xc62828, bloody: false },
    ];
    for (let i = 0; i < 9; i++) {
      const s = 0.06 + Math.random() * 0.07;
      specs.push({ w: s, h: s * (0.6 + Math.random() * 0.6), d: s, color: i % 3 === 0 ? 0x7a0a0a : BLOOD, bloody: false });
    }
    for (const sp of specs) {
      const group = this.piece(sp.w, sp.h, sp.d, sp.color, sp.bloody);
      group.position.set(origin.x, origin.y, origin.z);
      this.scene.add(group);
      const ang = Math.random() * Math.PI * 2;
      const out = 2.2 + Math.random() * 4.4;
      this.gibs.push({
        group,
        vx: Math.cos(ang) * out,
        vy: 3.5 + Math.random() * 5,
        vz: Math.sin(ang) * out,
        sx: (Math.random() - 0.5) * 16,
        sy: (Math.random() - 0.5) * 16,
        sz: (Math.random() - 0.5) * 16,
        half: Math.min(sp.w, sp.h, sp.d) / 2,
        settled: false,
        age: 0,
      });
    }

    const flash = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.95, depthWrite: false }));
    flash.position.set(origin.x, origin.y, origin.z);
    this.scene.add(flash);
    this.fx.push({ mesh: flash, age: 0, life: 0.38, kind: 'flash', vy: 0 });
    for (let i = 0; i < 9; i++) {
      const smoke = new THREE.Mesh(sphereGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? 0x555555 : 0x777777, transparent: true, opacity: 0.55, depthWrite: false }));
      smoke.position.set(origin.x + (Math.random() - 0.5) * 0.8, origin.y + Math.random() * 0.4, origin.z + (Math.random() - 0.5) * 0.8);
      smoke.scale.setScalar(0.2);
      this.scene.add(smoke);
      this.fx.push({ mesh: smoke, age: 0, life: 1.4 + Math.random() * 0.9, kind: 'smoke', vy: 0.7 + Math.random() * 0.9 });
    }
  }

  update(dt: number): void {
    for (let i = this.gibs.length - 1; i >= 0; i--) {
      const g = this.gibs[i];
      g.age += dt;
      if (g.age > LIFE) {
        const k = Math.max(0, 1 - (g.age - LIFE) / 1);
        g.group.scale.setScalar(k);
        if (k <= 0) {
          this.scene.remove(g.group);
          this.gibs.splice(i, 1);
        }
        continue;
      }
      if (g.settled) continue;
      const p = g.group.position;
      g.vy -= 14 * dt;
      const nx = p.x + g.vx * dt;
      const nz = p.z + g.vz * dt;
      if (this.world.isFloorAt(nx, nz) && !this.world.collide({ x: nx, z: nz }, 0.05).hit) {
        p.x = nx;
        p.z = nz;
      } else {
        g.vx *= -0.35;
        g.vz *= -0.35;
      }
      p.y += g.vy * dt;
      g.group.rotation.x += g.sx * dt;
      g.group.rotation.y += g.sy * dt;
      g.group.rotation.z += g.sz * dt;
      if (p.y <= g.half) {
        p.y = g.half;
        if (Math.abs(g.vy) > 1.2) this.onBounce(p.x, p.z, 0.25);
        g.vy = Math.abs(g.vy) * 0.32;
        g.vx *= 0.7;
        g.vz *= 0.7;
        g.sx *= 0.5;
        g.sy *= 0.5;
        g.sz *= 0.5;
        if (g.vy < 0.5 && Math.hypot(g.vx, g.vz) < 0.35) {
          g.settled = true;
          g.group.rotation.x = Math.round(g.group.rotation.x / (Math.PI / 2)) * (Math.PI / 2);
          g.group.rotation.z = Math.round(g.group.rotation.z / (Math.PI / 2)) * (Math.PI / 2);
        }
      }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.age += dt;
      const k = f.age / f.life;
      const mat = f.mesh.material as THREE.MeshBasicMaterial;
      if (f.kind === 'flash') {
        f.mesh.scale.setScalar(0.3 + k * 2.6);
        mat.opacity = Math.max(0, 0.95 * (1 - k));
      } else {
        f.mesh.position.y += f.vy * dt;
        f.mesh.scale.setScalar(0.2 + k * 0.9);
        mat.opacity = Math.max(0, 0.55 * (1 - k));
      }
      if (k >= 1) {
        this.scene.remove(f.mesh);
        mat.dispose();
        this.fx.splice(i, 1);
      }
    }
  }
}
