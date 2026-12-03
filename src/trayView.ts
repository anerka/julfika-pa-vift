import * as THREE from 'three';
import { ITEMS, type ItemKind } from './config';
import { TILT_VIEW_GAIN, TRAY_RADIUS, type Tray, type TrayItem } from './tray';

const NUT_COLORS = [0x8d5a2b, 0xa0703a, 0x6d4020, 0xb98b53];
const LIQUID = 0x6b2410;

const glassMat = new THREE.MeshStandardMaterial({ color: 0xdff4ff, roughness: 0.1, transparent: true, opacity: 0.32, depthWrite: false });
const liquidMat = new THREE.MeshStandardMaterial({ color: LIQUID, roughness: 0.25, transparent: true, opacity: 0.92 });
const bowlMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.5 });
const bandMat = new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.5 });
const porridgeMat = new THREE.MeshStandardMaterial({ color: 0xf4e7cf, roughness: 0.9 });
const cinnamonMat = new THREE.MeshStandardMaterial({ color: 0x8d5a2b, roughness: 1 });
const gingerMat = new THREE.MeshStandardMaterial({ color: 0xa1662f, roughness: 0.9 });
const icingMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
const nutMats = NUT_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
const almondMat = new THREE.MeshStandardMaterial({ color: 0xdcb98a, roughness: 0.7 });

const nutGeo = new THREE.SphereGeometry(1, 8, 6);
const glassGeo = new THREE.CylinderGeometry(0.052, 0.042, 0.13, 14, 1, true);
const glassBase = new THREE.CylinderGeometry(0.042, 0.042, 0.01, 14);
const liquidGeo = new THREE.CylinderGeometry(0.047, 0.04, 0.115, 14);
const bowlGeo = new THREE.CylinderGeometry(0.078, 0.05, 0.065, 14);
const bandGeo = new THREE.CylinderGeometry(0.0775, 0.0725, 0.012, 14);
const porridgeGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.012, 14);
const bodyGeo = new THREE.BoxGeometry(0.05, 0.014, 0.06);
const headGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.014, 10);
const limbGeo = new THREE.BoxGeometry(0.1, 0.014, 0.018);
const legGeo = new THREE.BoxGeometry(0.018, 0.014, 0.05);
const icingGeo = new THREE.BoxGeometry(0.01, 0.003, 0.01);

export interface ItemMesh {
  group: THREE.Group;
  liquid?: THREE.Mesh;
}

export function itemHeight(kind: ItemKind): number {
  switch (kind) {
    case 'julmust':
      return 0.13;
    case 'julgrot':
      return 0.065;
    case 'pepparkaka':
      return 0.014;
    default:
      return 0.04;
  }
}

export function makeItemMesh(kind: ItemKind, seed = 0): ItemMesh {
  const group = new THREE.Group();
  let liquid: THREE.Mesh | undefined;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    group.add(m);
    return m;
  };
  if (kind === 'julmust') {
    add(glassGeo, glassMat, 0, 0.065, 0);
    add(glassBase, glassMat, 0, 0.005, 0);
    liquid = add(liquidGeo, liquidMat, 0, 0.0625, 0);
    const straw = add(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 6), bandMat, 0.015, 0.1, 0.01);
    straw.rotation.z = -0.15;
  } else if (kind === 'julgrot') {
    add(bowlGeo, bowlMat, 0, 0.0325, 0);
    add(bandGeo, bandMat, 0, 0.045, 0);
    add(porridgeGeo, porridgeMat, 0, 0.06, 0);
    add(new THREE.SphereGeometry(0.012, 6, 6), cinnamonMat, 0, 0.07, 0);
    add(new THREE.SphereGeometry(0.01, 6, 6), almondMat, 0.03, 0.068, 0.01);
  } else if (kind === 'pepparkaka') {
    add(bodyGeo, gingerMat, 0, 0.007, 0);
    add(headGeo, gingerMat, 0, 0.007, -0.045);
    add(limbGeo, gingerMat, 0, 0.007, -0.015);
    add(legGeo, gingerMat, -0.012, 0.007, 0.05);
    add(legGeo, gingerMat, 0.012, 0.007, 0.05);
    add(icingGeo, icingMat, -0.007, 0.016, -0.048);
    add(icingGeo, icingMat, 0.007, 0.016, -0.048);
    add(icingGeo, icingMat, 0, 0.016, 0);
    group.rotation.y = seed * 2.3;
  } else {
    const r = ITEMS[kind].radius;
    const m = add(nutGeo, kind === 'mandlar' ? almondMat : nutMats[seed % nutMats.length], 0, r * 0.8, 0);
    if (kind === 'mandlar') m.scale.set(r * 0.75, r * 0.65, r * 1.25);
    else m.scale.set(r, r * 0.85, r);
    m.rotation.y = seed;
  }
  return { group, liquid };
}

export class TrayView {
  pivot = new THREE.Group();
  private meshes = new Map<number, ItemMesh>();

  constructor(scene: THREE.Scene) {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(TRAY_RADIUS + 0.02, TRAY_RADIUS + 0.02, 0.025, 28),
      new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: 0.3, metalness: 0.6 }),
    );
    disc.position.y = -0.0125;
    disc.castShadow = true;
    this.pivot.add(disc);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(TRAY_RADIUS + 0.02, 0.014, 8, 36),
      new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.4, metalness: 0.3 }),
    );
    rim.rotation.x = Math.PI / 2;
    this.pivot.add(rim);
    const lace = new THREE.Mesh(
      new THREE.CylinderGeometry(TRAY_RADIUS - 0.04, TRAY_RADIUS - 0.04, 0.004, 24),
      new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.9 }),
    );
    lace.position.y = 0.002;
    this.pivot.add(lace);
    scene.add(this.pivot);
  }

  clearMeshes(): void {
    for (const m of this.meshes.values()) this.pivot.remove(m.group);
    this.meshes.clear();
  }

  sync(tray: Tray, x: number, y: number, z: number): void {
    this.pivot.position.set(x, y, z);
    this.pivot.rotation.set(tray.tiltZ * TILT_VIEW_GAIN, 0, -tray.tiltX * TILT_VIEW_GAIN);
    const alive = new Set<number>();
    for (const it of tray.items) {
      alive.add(it.id);
      let mesh = this.meshes.get(it.id);
      if (!mesh) {
        mesh = makeItemMesh(it.kind, it.id);
        this.pivot.add(mesh.group);
        this.meshes.set(it.id, mesh);
      }
      mesh.group.position.set(it.x, 0.004, it.z);
      if (mesh.liquid) this.updateLiquid(mesh.liquid, it);
    }
    for (const [id, m] of this.meshes) {
      if (!alive.has(id)) {
        this.pivot.remove(m.group);
        this.meshes.delete(id);
      }
    }
  }

  private updateLiquid(liquid: THREE.Mesh, it: TrayItem): void {
    const f = Math.max(0.001, it.fill);
    liquid.scale.set(1, f, 1);
    liquid.position.y = 0.005 + (0.115 * f) / 2;
    liquid.rotation.set(it.sz * 0.55, 0, -it.sx * 0.55);
  }
}
