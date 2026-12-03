import * as THREE from 'three';
import {
  DESKS,
  DOG_BASKET,
  JUNCTION,
  KITCHEN_PC,
  KITCHEN_SPOT,
  SNOWDRIFT_POS,
  TREE_POS,
  WALL_H,
  WINDOW_CELLS,
  WINDOW_SPOT,
} from './config';
import { makeLabelSprite, makePerson, setLabelText, setSeated, type PersonRig } from './characters';
import { CELL, DOORS, DOOR_WIDTH, MAP, MAP_H, MAP_W, doorCenter, roomAt, roomBox, wx, wz, type RoomId } from './layout';

export { wx, wz };

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Pt {
  x: number;
  z: number;
}

type Surface = RoomId | 'door';

const FLOOR_COLORS: Record<Surface, [number, number]> = {
  kitchen: [0xe9f1f2, 0xc5d6da],
  A1: [0x2f6b4f, 0x2a5f46],
  A2: [0x7a2a2f, 0x6d2429],
  A3: [0x2d4f7a, 0x274669],
  hall: [0x8d6a49, 0x836141],
  mid: [0xcdb89a, 0xc2ac8c],
  den: [0xb89a74, 0xad8f69],
  lobby: [0xb18a5c, 0xa57f52],
  S1: [0x8d6a49, 0x836141],
  S2: [0x8d6a49, 0x836141],
  T1: [0x3a6b52, 0x335f48],
  link: [0x8d6a49, 0x836141],
  T2: [0x6d3b3f, 0x613337],
  door: [0xa57f52, 0x9a7549],
};

const WALL_COLORS: Record<Surface, number> = {
  kitchen: 0xe6eef0,
  A1: 0xcfe0cf,
  A2: 0xe8d2cf,
  A3: 0xd3dcec,
  hall: 0xefe6d8,
  mid: 0xf2e9d6,
  den: 0xf0e2cc,
  lobby: 0xf0e6d2,
  S1: 0xefe6d8,
  S2: 0xefe6d8,
  T1: 0xd5e6d8,
  link: 0xefe6d8,
  T2: 0xecd5d6,
  door: 0xefe6d8,
};

const BULB_COLORS = [0xff4040, 0x58e060, 0xffd54f, 0x4aa8ff, 0xfff3d0];

const COLLEAGUE_STYLES = [
  { shirt: 0x8e24aa, hair: 0x6d4c41 },
  { shirt: 0x00838f, hair: 0x212121 },
  { shirt: 0xef6c00, hair: 0xe0b060 },
  { shirt: 0x558b2f, hair: 0x8d6e63 },
];

export class World {
  scene = new THREE.Scene();
  boxes: Box[] = [];
  deskSigns: THREE.Sprite[] = [];
  deskPeople: PersonRig[] = [];
  deskSpots: Pt[] = DESKS.map((d) => ({ x: d.spotX, z: d.spotZ }));
  kitchenSpot: Pt = { ...KITCHEN_SPOT };
  kitchenPc: Pt = { ...KITCHEN_PC };
  junction: Pt = { ...JUNCTION };
  dogBasket: Pt = { ...DOG_BASKET };
  windowSpot: Pt = { ...WINDOW_SPOT };
  drift: Pt = { ...SNOWDRIFT_POS };
  treePos: Pt = { ...TREE_POS };
  pcLabel!: THREE.Sprite;
  sun!: THREE.DirectionalLight;

  private mats = new Map<number, THREE.MeshStandardMaterial>();
  private bulbMeshes: THREE.InstancedMesh[] = [];
  private snow!: THREE.Points;
  private snowSpeeds!: Float32Array;
  private marker = new THREE.Group();
  private markerRing!: THREE.Mesh;
  private star!: THREE.Mesh;
  private treeLight!: THREE.PointLight;
  private pcScreen!: THREE.Mesh;
  private t = 0;

  constructor() {
    this.scene.background = new THREE.Color(0x0d1530);
    this.scene.fog = new THREE.Fog(0x0d1530, 40, 110);
    this.buildLights();
    this.buildGround();
    this.buildShell();
    this.buildDoors();
    this.buildKitchen();
    this.buildDesksAndRooms();
    this.buildLounge();
    this.buildDecor();
    this.buildOutside();
    this.buildNav();
    this.buildMarker();
  }

  private m(color: number, rough = 0.85, emissive = 0): THREE.MeshStandardMaterial {
    const key = color * 1000 + Math.round(rough * 10) * 10 + (emissive ? 1 : 0);
    let mm = this.mats.get(key);
    if (!mm) {
      mm = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
      if (emissive) {
        mm.emissive = new THREE.Color(emissive);
        mm.emissiveIntensity = 1;
      }
      this.mats.set(key, mm);
    }
    return mm;
  }

  private box(
    w: number,
    h: number,
    d: number,
    color: number,
    x: number,
    y: number,
    z: number,
    opts: { collide?: boolean; rough?: number; emissive?: number; cast?: boolean } = {},
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.m(color, opts.rough ?? 0.85, opts.emissive ?? 0));
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.cast ?? true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    if (opts.collide) this.boxes.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    return mesh;
  }

  private cyl(rt: number, rb: number, h: number, color: number, x: number, y: number, z: number, seg = 14, collide = false): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), this.m(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    if (collide) {
      const r = Math.max(rt, rb);
      this.boxes.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
    }
    return mesh;
  }

  private buildLights(): void {
    this.scene.add(new THREE.HemisphereLight(0xcfdcff, 0x4a3030, 1.3));
    const sun = new THREE.DirectionalLight(0xb8c8ff, 1.4);
    sun.position.set(wx(44), 46, wz(2));
    sun.target.position.set(wx(30), 0, wz(14));
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    const cam = sun.shadow.camera;
    cam.left = -34;
    cam.right = 34;
    cam.top = 24;
    cam.bottom = -24;
    cam.near = 5;
    cam.far = 110;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun, sun.target);
    this.sun = sun;

    const warm = (x: number, z: number, color = 0xffd9a0, intensity = 18, y = 2.3) => {
      const l = new THREE.PointLight(color, intensity, 12, 1.6);
      l.position.set(x, y, z);
      this.scene.add(l);
      return l;
    };
    warm(7.8, 3.5, 0xffe2b0);
    warm(7.8, 13.5, 0xffe2b0);
    warm(2.8, 3.0, 0xcfffd8);
    warm(2.8, 9.2, 0xffd0d0);
    warm(2.8, 14.6, 0xd0e0ff);
    warm(14.0, 3.0, 0xfff0d8, 16);
    warm(15.0, 7.2, 0xffcf9a, 14);
    warm(14.0, 11.0, 0xffe2b0, 12);
    warm(13.8, 15.3, 0xffd9a0, 12);
    warm(22.0, 6.0, 0xffe2b0, 14);
    warm(28.1, 5.0, 0xcfffd8, 18);
    warm(36.9, 5.0, 0xffd0d0, 18);
    this.treeLight = warm(TREE_POS.x, TREE_POS.z, 0xff9a70, 30, 2.4);
    warm(21.2, 1.5, 0xffe2b0, 12);
  }

  private buildGround(): void {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), this.m(0xdfe8f7, 1));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.12;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  isWall(c: number, r: number): boolean {
    if (c < 0 || r < 0 || c >= MAP_W || r >= MAP_H) return true;
    return MAP[r][c] === '#';
  }

  private nearFloor(c: number, r: number): boolean {
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) if (!this.isWall(c + dc, r + dr)) return true;
    return false;
  }

  private buildShell(): void {
    const floorCells: { c: number; r: number }[] = [];
    const wallCells: { c: number; r: number }[] = [];
    for (let r = 0; r < MAP_H; r++) {
      for (let c = 0; c < MAP_W; c++) {
        if (!this.isWall(c, r)) floorCells.push({ c, r });
        else if (this.nearFloor(c, r)) wallCells.push({ c, r });
      }
    }
    const floors = new THREE.InstancedMesh(
      new THREE.BoxGeometry(CELL, 0.12, CELL),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      floorCells.length,
    );
    const tmp = new THREE.Object3D();
    const col = new THREE.Color();
    floorCells.forEach(({ c, r }, i) => {
      tmp.position.set(wx(c + 0.5), -0.06, wz(r + 0.5));
      tmp.updateMatrix();
      floors.setMatrixAt(i, tmp.matrix);
      col.setHex(FLOOR_COLORS[roomAt(c, r) ?? 'door'][(c + r) % 2]);
      floors.setColorAt(i, col);
    });
    floors.receiveShadow = true;
    this.scene.add(floors);

    const isWindow = (c: number, r: number) =>
      r === WINDOW_CELLS.r && c >= WINDOW_CELLS.c0 && c <= WINDOW_CELLS.c1;
    const solid = wallCells.filter((w) => !isWindow(w.c, w.r));
    const walls = new THREE.InstancedMesh(
      new THREE.BoxGeometry(CELL, WALL_H, CELL),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      solid.length,
    );
    solid.forEach(({ c, r }, i) => {
      tmp.position.set(wx(c + 0.5), WALL_H / 2, wz(r + 0.5));
      tmp.updateMatrix();
      walls.setMatrixAt(i, tmp.matrix);
      let zone: Surface = 'hall';
      outer: for (const [dc, dr] of [
        [0, -1],
        [0, 1],
        [-1, 0],
        [1, 0],
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        if (!this.isWall(c + dc, r + dr)) {
          zone = roomAt(c + dc, r + dr) ?? 'hall';
          break outer;
        }
      }
      col.setHex(WALL_COLORS[zone]);
      walls.setColorAt(i, col);
    });
    walls.castShadow = true;
    walls.receiveShadow = true;
    this.scene.add(walls);

    for (let c = WINDOW_CELLS.c0; c <= WINDOW_CELLS.c1; c++) {
      const x = wx(c + 0.5);
      const z = wz(WINDOW_CELLS.r + 0.5);
      this.box(CELL, 0.95, CELL, 0xf0e6d2, x, 0.475, z, { cast: true });
      this.box(CELL, WALL_H - 2.15, CELL, 0xf0e6d2, x, (2.15 + WALL_H) / 2, z);
      this.box(CELL + 0.1, 0.08, CELL * 0.5, 0xffffff, x, 0.99, z + CELL * 0.15, { cast: false });
    }
    const wxMid = (wx(WINDOW_CELLS.c0) + wx(WINDOW_CELLS.c1 + 1)) / 2;
    const wzMid = wz(WINDOW_CELLS.r + 0.5);
    const winW = (WINDOW_CELLS.c1 - WINDOW_CELLS.c0 + 1) * CELL;
    this.box(0.1, 1.25, 0.2, 0x6d4c41, wx(WINDOW_CELLS.c0) + 0.05, 1.55, wzMid, { cast: false });
    this.box(0.1, 1.25, 0.2, 0x6d4c41, wx(WINDOW_CELLS.c1 + 1) - 0.05, 1.55, wzMid, { cast: false });
    this.box(0.1, 1.25, 0.2, 0x6d4c41, wxMid, 1.55, wzMid, { cast: false });
    this.box(0.35, 1.3, 0.1, 0xb71c1c, wx(WINDOW_CELLS.c0) + 0.3, 1.5, wzMid - CELL * 0.45, { cast: false });
    this.box(0.35, 1.3, 0.1, 0xb71c1c, wx(WINDOW_CELLS.c1 + 1) - 0.3, 1.5, wzMid - CELL * 0.45, { cast: false });
    const open = this.box(0.7, 1.15, 0.05, 0x9ad0ff, wx(WINDOW_CELLS.c0) + 0.5, 1.55, wzMid - 0.35, { cast: false });
    open.rotation.y = 1.0;
    (open.material as THREE.MeshStandardMaterial).transparent = true;
    (open.material as THREE.MeshStandardMaterial).opacity = 0.45;
    void winW;
  }

  private buildKitchen(): void {
    const cy = 0.96;
    const counterZ = 1.05;
    const cx0 = 11.0;
    const cx1 = 14.3;
    const cMid = (cx0 + cx1) / 2;
    this.box(cx1 - cx0, 0.9, 0.8, 0xf5f5f5, cMid, 0.45, counterZ, { collide: true });
    this.box(cx1 - cx0, 0.06, 0.85, 0x8d6e63, cMid, 0.93, counterZ, { cast: false });
    for (let i = 0; i < 5; i++) {
      this.box(0.66, 0.8, 0.02, i % 2 ? 0xc62828 : 0x2e7d32, cx0 + 0.35 + i * 0.66, 0.45, counterZ + 0.41, { cast: false });
    }
    this.box(0.7, 0.3, 0.5, 0xb71c1c, 11.5, cy + 0.15, counterZ, {});
    for (let i = 0; i < 4; i++) this.cyl(0.05, 0.05, 0.28, 0x4e1a0a, 11.5 - 0.24 + i * 0.16, cy + 0.44, counterZ, 8);
    const bowl = (x: number, color: number, fill: number) => {
      this.cyl(0.2, 0.12, 0.12, color, x, cy + 0.06, counterZ, 14);
      this.cyl(0.17, 0.17, 0.05, fill, x, cy + 0.12, counterZ, 14);
    };
    bowl(12.4, 0xfafafa, 0x8d6e63);
    bowl(13.0, 0xfafafa, 0xe8cfa0);
    this.cyl(0.2, 0.2, 0.26, 0x9e9e9e, 13.7, cy + 0.13, counterZ, 14);
    this.cyl(0.18, 0.18, 0.04, 0xf3e6c8, 13.7, cy + 0.27, counterZ, 14);

    const px = this.kitchenPc.x;
    const pz = this.kitchenPc.z;
    this.box(1.5, 0.78, 0.8, 0xeceff1, px, 0.39, pz, { collide: true });
    this.box(1.55, 0.05, 0.85, 0x6d4c41, px, 0.8, pz, { cast: false });
    this.box(0.8, 0.5, 0.05, 0x212121, px, 1.3, pz - 0.1);
    this.pcScreen = this.box(0.72, 0.42, 0.02, 0x4fc3f7, px, 1.3, pz - 0.07, { emissive: 0x2288cc, cast: false });
    this.box(0.1, 0.18, 0.1, 0x212121, px, 1.02, pz - 0.1);
    this.box(0.5, 0.03, 0.18, 0x424242, px, 0.84, pz + 0.2, { cast: false });
    this.pcLabel = makeLabelSprite('Beställningar: 0', { w: 360, h: 80, font: 38, bg: 'rgba(10,50,90,0.85)' });
    this.pcLabel.position.set(px, 1.95, pz - 0.05);
    this.pcLabel.scale.set(1.35, 0.3, 1);
    this.scene.add(this.pcLabel);

    this.box(0.85, 1.9, 0.8, 0xeceff1, 11.15, 0.95, 4.5, { collide: true });
    this.box(0.04, 0.5, 0.04, 0x90a4ae, 11.6, 1.3, 4.5 - 0.2, { cast: false });
    this.box(0.04, 0.5, 0.04, 0x90a4ae, 11.6, 1.3, 4.5 + 0.2, { cast: false });
    this.box(2.0, 0.9, 0.9, 0xffffff, 13.4, 0.45, 3.5, { collide: true });
    this.box(2.1, 0.05, 1.0, 0xc62828, 13.4, 0.92, 3.5, { cast: false });
    this.cyl(0.05, 0.05, 0.2, 0xfff3d0, 13.4, 1.05, 3.5, 8);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffc040 }));
    flame.position.set(13.4, 1.19, 3.5);
    this.scene.add(flame);
    this.box(0.5, 0.7, 0.5, 0x6d4c41, 17.05, 0.35, 2.8, { collide: true });
    this.cyl(0.2, 0.12, 0.35, 0x2e7d32, 17.05, 0.9, 2.8, 8);
  }

  private buildDoors(): void {
    for (const d of DOORS) {
      const c = doorCenter(d);
      const v = d.axis === 'v';
      const wallThick = CELL;
      const lintelH = WALL_H - 2.15;
      const along = (a: number, b: number): [number, number] => (v ? [a, b] : [b, a]);
      const [lw, ld] = along(wallThick, DOOR_WIDTH);
      this.box(lw, lintelH, ld, 0xefe6d8, c.x, 2.15 + lintelH / 2, c.z, { cast: true });
      // Alla karmdelar har egna plan (inget koplanärt med väggen eller varandra) så att inget z-fightar.
      for (const side of [-1, 1]) {
        const off = (DOOR_WIDTH / 2 - 0.03) * side;
        const [pw, pd] = along(wallThick + 0.04, 0.08);
        this.box(pw, 2.15, pd, 0x6d4c41, c.x + (v ? 0 : off), 1.075, c.z + (v ? off : 0), { cast: false });
      }
      const [tw, td] = along(wallThick + 0.056, DOOR_WIDTH + 0.16);
      this.box(tw, 0.08, td, 0x6d4c41, c.x, 2.15, c.z, { cast: false });
      const [rw, rd] = along(wallThick + 0.09, DOOR_WIDTH + 0.16);
      this.box(rw, 0.05, rd, 0xc62828, c.x, 2.28, c.z, { cast: false });
      for (const face of [-1, 1]) {
        const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 14), this.m(0x1b6b2f, 1));
        const half = wallThick / 2 + 0.03;
        wreath.position.set(c.x + (v ? face * half : 0), 2.45, c.z + (v ? 0 : face * half));
        wreath.rotation.y = v ? Math.PI / 2 : 0;
        this.scene.add(wreath);
      }
    }
  }

  private buildDesksAndRooms(): void {
    DESKS.forEach((d, i) => {
      const x = d.x;
      const z = d.z;
      this.box(2.0, 0.06, 0.85, 0xa87f55, x, 0.76, z, { cast: true });
      this.box(0.06, 0.74, 0.8, 0x6d4c41, x - 0.95, 0.37, z);
      this.box(0.06, 0.74, 0.8, 0x6d4c41, x + 0.95, 0.37, z);
      this.box(0.6, 0.62, 0.7, 0x8d6e63, x + 0.65, 0.4, z);
      this.boxes.push({ minX: x - 1.0, maxX: x + 1.0, minZ: z - 0.45, maxZ: Math.min(roomBox(d.room).maxZ, z + 1.45) });
      this.box(0.62, 0.42, 0.04, 0x212121, x - 0.1, 1.08, z + 0.1);
      this.box(0.56, 0.36, 0.02, 0x4a7fa5, x - 0.1, 1.08, z + 0.13, { emissive: 0x16304a, cast: false });
      this.box(0.08, 0.14, 0.08, 0x212121, x - 0.1, 0.86, z + 0.1);
      this.cyl(0.05, 0.05, 0.1, 0xc62828, x + 0.6, 0.84, z - 0.15, 10);
      this.box(0.18, 0.12, 0.18, 0xffd54f, x + 0.25, 0.82, z - 0.1, { cast: false });
      const chair = this.box(0.55, 0.08, 0.55, 0x37474f, x, 0.5, z + 0.95);
      this.box(0.55, 0.6, 0.08, 0x37474f, x, 0.85, z + 1.2);
      this.box(0.06, 0.45, 0.06, 0x212121, chair.position.x, 0.25, chair.position.z);
      const person = makePerson({ ...COLLEAGUE_STYLES[i], hat: i % 2 ? 0x2e7d32 : 0xc62828 });
      person.group.position.set(x, 0, z + 0.95);
      person.group.rotation.y = Math.PI;
      setSeated(person, true);
      this.scene.add(person.group);
      this.deskPeople.push(person);
      const sign = makeLabelSprite('Kollega', { w: 300, h: 90, font: 46 });
      sign.position.set(x, 1.95, z - 0.15);
      sign.scale.set(1.05, 0.31, 1);
      this.scene.add(sign);
      this.deskSigns.push(sign);
      this.box(0.8, 0.1, 0.04, 0xffd54f, x, 0.62, z - 0.43, { cast: false });
    });

    this.shelf(0.9, 3.4, 1.8);
    this.shelf(0.9, 9.1, 1.8);
    this.shelf(0.9, 14.7, 1.8);
    this.plant(4.55, 5.6);
    this.plant(4.55, 10.8);
    this.plant(4.55, 17.0);
    this.rug(2.8, 3.4, 2.4, 0x7a2a2f);
    this.rug(2.8, 9.1, 2.4, 0x2f6b4f);
    this.rug(2.8, 14.7, 2.4, 0xc9a24a);

    this.rug(7.8, 9.0, 1.2, 0x9b2d2d, 16.4);
    this.plant(7.8, 1.0);
    this.plant(7.8, 17.0);
    this.miniTree(6.15, 6.2);
    this.miniTree(9.45, 5.2);
    this.plant(6.1, 12.8);
    this.miniTree(9.45, 12.4);

    this.cyl(1.2, 1.2, 0.02, 0xa23030, 15.0, 0.01, 7.1, 28);
    this.plant(16.9, 8.3);
    this.miniTree(16.9, 6.1);
    this.plant(12.9, 6.0);

    this.sofa(16.3, 15.4, 2.6, 0xb71c1c);
    this.box(0.8, 0.35, 1.3, 0x8d6e63, 14.8, 0.18, 15.4, { collide: true });
    this.cyl(0.12, 0.12, 0.2, 0xffffff, 14.8, 0.45, 15.4, 10);
    this.plant(11.2, 17.0);
    this.miniTree(13.2, 17.1);
    this.plant(16.4, 13.6);
    this.rug(13.2, 15.4, 2.6, 0x2d4f7a, 3.2);

    this.shelf(17.2, 11.4, 1.6);
    this.box(0.8, 1.0, 0.7, 0xcfd8dc, 15.9, 0.5, 10.2, { collide: true });
    this.box(0.7, 0.04, 0.5, 0x4fc3f7, 15.9, 1.02, 10.2, { emissive: 0x2288cc, cast: false });
    this.miniTree(16.9, 9.9);
    this.rug(13.4, 11.2, 2.8, 0x2f6b4f, 2.4);

    this.plant(24.0, 0.95);
    this.plant(18.6, 3.5);
    this.plant(24.0, 7.1);
    this.rug(21.7, 5.4, 2.4, 0xa23030, 3.0);

    this.shelf(25.9, 3.75, 1.8);
    this.plant(29.6, 9.2);
    this.plant(29.6, 4.3);
    this.rug(28.1, 7.2, 3.0, 0x2f6b4f, 4.2);

    this.plant(32.5, 2.1);

    this.sofa(38.85, 5.2, 3.0, 0xb71c1c);
    this.box(0.9, 0.35, 1.5, 0x8d6e63, 36.9, 0.18, 5.2, { collide: true });
    this.cyl(0.12, 0.12, 0.2, 0xffffff, 36.9, 0.45, 5.2, 10);
    this.miniTree(37.8, 9.0);
    this.plant(35.2, 9.2);
    this.shelf(34.9, 7.0, 1.6);
    this.rug(36.6, 5.2, 2.6, 0x2d4f7a, 4.0);
  }

  private shelf(x: number, z: number, len: number): void {
    this.box(0.45, 2.0, len, 0x6d4c41, x, 1.0, z, { collide: true });
    for (let i = 0; i < 4; i++) this.box(0.4, 0.04, len - 0.1, 0x4e342e, x + 0.04, 0.5 + i * 0.5, z, { cast: false });
    const n = Math.floor((len - 0.3) / 0.3);
    for (let i = 0; i < n; i++) {
      this.box(0.25, 0.3, 0.14, [0xc62828, 0x2e7d32, 0x1565c0, 0xf9a825][i % 4], x + 0.07, 0.67 + (i % 3) * 0.5, z - (len - 0.4) / 2 + i * 0.3, { cast: false });
    }
  }

  private sofa(x: number, z: number, len: number, color: number): void {
    this.box(0.95, 0.5, len, color, x - 0.1, 0.25, z, { collide: true });
    this.box(0.25, 0.6, len, color, x + 0.3, 0.7, z);
  }

  private rug(x: number, z: number, w: number, color: number, d = w): void {
    this.box(w, 0.02, d, color, x, 0.01, z, { cast: false });
  }

  private plant(x: number, z: number): void {
    this.cyl(0.25, 0.2, 0.4, 0xbf6a3f, x, 0.2, z, 10, true);
    for (let i = 0; i < 6; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.8, 5), this.m(0x2e7d32));
      const a = (i / 6) * Math.PI * 2;
      leaf.position.set(x + Math.cos(a) * 0.12, 0.8, z + Math.sin(a) * 0.12);
      leaf.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
      leaf.castShadow = true;
      this.scene.add(leaf);
    }
  }

  private miniTree(x: number, z: number): void {
    this.cyl(0.04, 0.04, 0.3, 0x5d4037, x, 0.15, z, 6);
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.4 - i * 0.1, 0.55, 10), this.m(0x1b5e20));
      cone.position.set(x, 0.55 + i * 0.4, z);
      cone.castShadow = true;
      this.scene.add(cone);
    }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: 0xffe082 }));
    star.position.set(x, 1.85, z);
    this.scene.add(star);
    this.boxes.push({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4 });
  }

  private buildLounge(): void {
    const { x, z } = this.treePos;
    this.cyl(0.15, 0.2, 0.4, 0x5d4037, x, 0.2, z, 8);
    const layers = [
      { r: 1.1, h: 1.0, y: 0.9 },
      { r: 0.9, h: 0.95, y: 1.55 },
      { r: 0.7, h: 0.9, y: 2.15 },
      { r: 0.48, h: 0.8, y: 2.7 },
    ];
    for (const l of layers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(l.r, l.h, 16), this.m(0x1b6b2f, 0.95));
      cone.position.set(x, l.y, z);
      cone.castShadow = true;
      this.scene.add(cone);
    }
    this.boxes.push({ minX: x - 0.9, maxX: x + 0.9, minZ: z - 0.9, maxZ: z + 0.9 });
    this.star = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xffe082 }));
    this.star.position.set(x, 3.25, z);
    this.scene.add(this.star);

    const orn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4 }), 46);
    const tmp = new THREE.Object3D();
    const col = new THREE.Color();
    const cols = [0xe53935, 0xffd54f, 0x42a5f5, 0xffffff, 0xab47bc];
    for (let i = 0; i < 46; i++) {
      const lv = layers[i % 4];
      const a = i * 2.4;
      const frac = 0.2 + ((i * 37) % 70) / 100;
      const rr = lv.r * frac * 0.95;
      tmp.position.set(x + Math.cos(a) * rr, lv.y - lv.h / 2 + 0.1 + (1 - frac) * lv.h * 0.95, z + Math.sin(a) * rr);
      tmp.updateMatrix();
      orn.setMatrixAt(i, tmp.matrix);
      col.setHex(cols[i % cols.length]);
      orn.setColorAt(i, col);
    }
    this.scene.add(orn);

    const giftCols = [0xc62828, 0x1565c0, 0xf9a825, 0x2e7d32, 0x8e24aa];
    for (let i = 0; i < 6; i++) {
      const a = 0.6 + i * 0.95;
      const gx = x + Math.cos(a) * 1.35;
      const gz = z + Math.sin(a) * 1.15;
      const s = 0.28 + (i % 3) * 0.08;
      const g = this.box(s, s, s, giftCols[i % 5], gx, s / 2, gz, { collide: true });
      g.rotation.y = a;
      this.box(s + 0.02, s + 0.02, 0.05, 0xffe082, gx, s / 2, gz, { cast: false }).rotation.y = a;
    }
    // Hundkorg
    this.cyl(0.55, 0.5, 0.2, 0x8d6e63, this.dogBasket.x, 0.1, this.dogBasket.z, 14);
    this.cyl(0.42, 0.42, 0.05, 0xc62828, this.dogBasket.x, 0.2, this.dogBasket.z, 14);

    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 512;
    bannerCanvas.height = 128;
    const ctx = bannerCanvas.getContext('2d')!;
    ctx.fillStyle = '#b71c1c';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#ffe082';
    ctx.font = 'bold 76px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOD JUL!', 256, 68);
    ctx.strokeStyle = '#ffe082';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 500, 116);
    const bt = new THREE.CanvasTexture(bannerCanvas);
    bt.colorSpace = THREE.SRGBColorSpace;
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: bt }));
    banner.position.set(19.8, 1.9, wz(WINDOW_CELLS.r) - 0.03);
    banner.rotation.y = Math.PI;
    this.scene.add(banner);
  }

  private buildDecor(): void {
    const faces: { x: number; z: number; ang: number; horizontal: boolean }[] = [];
    for (let r = 0; r < MAP_H; r++) {
      for (let c = 0; c < MAP_W; c++) {
        if (!this.isWall(c, r)) continue;
        const win = r === WINDOW_CELLS.r && c >= WINDOW_CELLS.c0 && c <= WINDOW_CELLS.c1;
        if (win) continue;
        if (!this.isWall(c, r + 1)) faces.push({ x: wx(c + 0.5), z: wz(r + 1) - 0.07, ang: 0.0001, horizontal: true });
        if (!this.isWall(c, r - 1)) faces.push({ x: wx(c + 0.5), z: wz(r) + 0.07, ang: Math.PI, horizontal: true });
        if (!this.isWall(c + 1, r)) faces.push({ x: wx(c + 1) - 0.07, z: wz(r + 0.5), ang: Math.PI / 2, horizontal: false });
        if (!this.isWall(c - 1, r)) faces.push({ x: wx(c) + 0.07, z: wz(r + 0.5), ang: -Math.PI / 2, horizontal: false });
      }
    }
    const garland = new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, 0.09, 0.09), new THREE.MeshStandardMaterial({ color: 0x1b6b2f, roughness: 1 }), faces.length);
    const tmp = new THREE.Object3D();
    const counts = BULB_COLORS.map(() => 0);
    const bulbPos: THREE.Matrix4[][] = BULB_COLORS.map(() => []);
    faces.forEach((f, i) => {
      tmp.position.set(f.x, 2.3, f.z);
      tmp.rotation.set(0, f.horizontal ? 0 : Math.PI / 2, 0);
      tmp.scale.set(1, 1, 1);
      tmp.updateMatrix();
      garland.setMatrixAt(i, tmp.matrix);
      for (let k = 0; k < 3; k++) {
        const frac = 0.2 + k * 0.3;
        const off = (frac - 0.5) * CELL;
        const y = 2.3 - 0.1 * Math.sin(Math.PI * frac) - 0.05;
        const cidx = (i * 3 + k) % BULB_COLORS.length;
        tmp.position.set(f.horizontal ? f.x + off : f.x, y, f.horizontal ? f.z : f.z + off);
        tmp.rotation.set(0, 0, 0);
        tmp.updateMatrix();
        bulbPos[cidx].push(tmp.matrix.clone());
        counts[cidx]++;
      }
    });
    this.scene.add(garland);
    BULB_COLORS.forEach((color, idx) => {
      const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ color }), Math.max(1, counts[idx]));
      bulbPos[idx].forEach((mtx, i) => mesh.setMatrixAt(i, mtx));
      mesh.count = counts[idx];
      this.scene.add(mesh);
      this.bulbMeshes.push(mesh);
    });

    // Kransar
    let n = 0;
    faces.forEach((f, i) => {
      if (i % 16 !== 3) return;
      const wreath = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.08, 8, 20), this.m(0x1b6b2f, 1));
      wreath.add(ring);
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), this.m(0xd32f2f));
      bow.position.set(0, -0.26, 0.04);
      bow.scale.set(1.8, 1, 0.8);
      wreath.add(bow);
      const nx = Math.sin(f.ang + (f.horizontal ? 0 : 0));
      void nx;
      wreath.position.set(f.x, 1.65, f.z);
      wreath.rotation.y = f.ang;
      this.scene.add(wreath);
      n++;
    });
    void n;

    // Pappersstjärnor
    for (const [x, z] of [
      [2.8, 6.4],
      [2.8, 12.6],
      [7.8, 6.0],
      [14.0, 6.9],
      [14.0, 11.0],
      [21.5, 5.6],
      [28.1, 3.0],
      [36.9, 8.0],
    ]) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: 0xffe082 }));
      s.position.set(x, 2.2, z);
      s.scale.set(1, 1, 1);
      this.scene.add(s);
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 4), this.m(0xdddddd));
      line.position.set(x, 2.55, z);
      this.scene.add(line);
    }
  }

  private buildOutside(): void {
    const drift = new THREE.Mesh(new THREE.SphereGeometry(2.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.m(0xffffff, 1));
    drift.scale.set(1.5, 0.75, 1);
    drift.position.set(this.drift.x, -0.12, this.drift.z);
    drift.castShadow = true;
    drift.receiveShadow = true;
    this.scene.add(drift);
    const drift2 = drift.clone();
    drift2.scale.set(0.9, 0.5, 0.8);
    drift2.position.set(this.drift.x + 3.2, -0.12, this.drift.z + 0.8);
    this.scene.add(drift2);

    const rnd = (s: number) => {
      const x = Math.sin(s * 127.1) * 43758.5453;
      return x - Math.floor(x);
    };
    for (let i = 0; i < 60; i++) {
      const a = rnd(i + 1) * Math.PI * 2;
      const rad = 24 + rnd(i + 50) * 22;
      const cx = wx(MAP_W / 2) + Math.cos(a) * (rad + 14);
      const cz = wz(MAP_H / 2) + Math.sin(a) * (rad - 2);
      if (cx > -3 && cx < wx(MAP_W) + 3 && cz > -3 && cz < wz(MAP_H) + 3) continue;
      const s = 0.8 + rnd(i + 99) * 0.9;
      this.cyl(0.18 * s, 0.25 * s, 1.2 * s, 0x5d4037, cx, 0.6 * s, cz, 6);
      for (let k = 0; k < 3; k++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry((1.5 - k * 0.4) * s, 2 * s, 8), this.m(k === 2 ? 0xe6f0ff : 0x1c4d36, 1));
        cone.position.set(cx, (1.7 + k * 1.1) * s, cz);
        cone.castShadow = true;
        this.scene.add(cone);
      }
    }

    const N = 1800;
    const pos = new Float32Array(N * 3);
    this.snowSpeeds = new Float32Array(N);
    for (let i = 0; i < N; i++) this.respawnSnow(pos, i, true);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snow = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.85, depthWrite: false }));
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  private respawnSnow(pos: Float32Array, i: number, initial: boolean): void {
    const W = wx(MAP_W);
    const H = wz(MAP_H);
    let x = 0;
    let z = 0;
    for (let tries = 0; tries < 10; tries++) {
      x = -30 + Math.random() * (W + 60);
      z = -26 + Math.random() * (H + 52);
      if (!(x > -1 && x < W + 1 && z > -1 && z < H + 1)) break;
    }
    pos[i * 3] = x;
    pos[i * 3 + 1] = initial ? Math.random() * 22 : 22;
    pos[i * 3 + 2] = z;
    this.snowSpeeds[i] = 1.2 + Math.random() * 1.6;
  }

  private buildMarker(): void {
    this.markerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.07, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.9 }),
    );
    this.markerRing.rotation.x = Math.PI / 2;
    this.markerRing.position.y = 0.06;
    this.marker.add(this.markerRing);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 3, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
    );
    beam.position.y = 1.5;
    this.marker.add(beam);
    this.marker.visible = false;
    this.scene.add(this.marker);
  }

  setMarker(p: Pt | null, color = 0xffd54f): void {
    if (!p) {
      this.marker.visible = false;
      return;
    }
    this.marker.visible = true;
    this.marker.position.set(p.x, 0, p.z);
    this.marker.traverse((o) => {
      const mm = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (mm && 'color' in mm) mm.color.setHex(color);
    });
  }

  setNames(names: string[]): void {
    names.forEach((n, i) => setLabelText(this.deskSigns[i], n));
  }

  setOrderBadge(n: number): void {
    setLabelText(this.pcLabel, n > 0 ? `Beställningar: ${n}` : 'Inga beställningar');
    const mat = this.pcScreen.material as THREE.MeshStandardMaterial;
    mat.emissiveIntensity = n > 0 ? 1.6 : 0.6;
  }

  inBuilding(x: number, z: number): boolean {
    return x > -1 && x < wx(MAP_W) + 1 && z > -1 && z < wz(MAP_H) + 1;
  }

  isFloorAt(x: number, z: number): boolean {
    return !this.isWall(Math.floor(x / CELL), Math.floor(z / CELL));
  }

  /** Cirkel mot väggar och möbler. Ändrar p och returnerar normalen vid träff. */
  collide(p: Pt, radius: number): { hit: boolean; nx: number; nz: number } {
    let hit = false;
    let nx = 0;
    let nz = 0;
    for (let iter = 0; iter < 3; iter++) {
      const c0 = Math.floor((p.x - radius) / CELL);
      const c1 = Math.floor((p.x + radius) / CELL);
      const r0 = Math.floor((p.z - radius) / CELL);
      const r1 = Math.floor((p.z + radius) / CELL);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (this.isWall(c, r)) {
            const res = this.pushOut(p, radius, c * CELL, (c + 1) * CELL, r * CELL, (r + 1) * CELL);
            if (res) {
              hit = true;
              nx = res.nx;
              nz = res.nz;
            }
          }
        }
      }
      for (const b of this.boxes) {
        if (p.x + radius < b.minX || p.x - radius > b.maxX || p.z + radius < b.minZ || p.z - radius > b.maxZ) continue;
        const res = this.pushOut(p, radius, b.minX, b.maxX, b.minZ, b.maxZ);
        if (res) {
          hit = true;
          nx = res.nx;
          nz = res.nz;
        }
      }
    }
    return { hit, nx, nz };
  }

  private pushOut(p: Pt, r: number, minX: number, maxX: number, minZ: number, maxZ: number): { nx: number; nz: number } | null {
    const cx = Math.max(minX, Math.min(p.x, maxX));
    const cz = Math.max(minZ, Math.min(p.z, maxZ));
    let dx = p.x - cx;
    let dz = p.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return null;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      p.x = cx + (dx / d) * r;
      p.z = cz + (dz / d) * r;
      return { nx: dx / d, nz: dz / d };
    }
    const toLeft = p.x - minX;
    const toRight = maxX - p.x;
    const toTop = p.z - minZ;
    const toBottom = maxZ - p.z;
    const m = Math.min(toLeft, toRight, toTop, toBottom);
    dx = 0;
    dz = 0;
    if (m === toLeft) {
      p.x = minX - r;
      dx = -1;
    } else if (m === toRight) {
      p.x = maxX + r;
      dx = 1;
    } else if (m === toTop) {
      p.z = minZ - r;
      dz = -1;
    } else {
      p.z = maxZ + r;
      dz = 1;
    }
    return { nx: dx, nz: dz };
  }

  /** Första brukbara avstånd (0..1) längs en sträcka innan en vägg blockerar. */
  wallFraction(x0: number, z0: number, x1: number, z1: number, margin = 0.3): number {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(2, Math.ceil(len / 0.12));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const blocked =
        this.isWall(Math.floor((x - margin) / CELL), Math.floor(z / CELL)) ||
        this.isWall(Math.floor((x + margin) / CELL), Math.floor(z / CELL)) ||
        this.isWall(Math.floor(x / CELL), Math.floor((z - margin) / CELL)) ||
        this.isWall(Math.floor(x / CELL), Math.floor((z + margin) / CELL));
      if (blocked) return Math.max(0, (i - 1) / steps);
    }
    return 1;
  }

  private navOpen!: Uint8Array;

  private buildNav(): void {
    this.navOpen = new Uint8Array(MAP_W * MAP_H);
    for (let r = 1; r < MAP_H - 1; r++) {
      for (let c = 1; c < MAP_W - 1; c++) {
        let ok = true;
        for (let dr = -1; dr <= 1 && ok; dr++) for (let dc = -1; dc <= 1; dc++) if (this.isWall(c + dc, r + dr)) ok = false;
        this.navOpen[r * MAP_W + c] = ok ? 1 : 0;
      }
    }
  }

  private nearestOpen(x: number, z: number): number {
    const c0 = Math.floor(x / CELL);
    const r0 = Math.floor(z / CELL);
    let best = -1;
    let bestD = Infinity;
    for (let rad = 0; rad < 6 && best < 0; rad++) {
      for (let r = r0 - rad; r <= r0 + rad; r++) {
        for (let c = c0 - rad; c <= c0 + rad; c++) {
          if (c < 0 || r < 0 || c >= MAP_W || r >= MAP_H || !this.navOpen[r * MAP_W + c]) continue;
          const d = (c - c0) ** 2 + (r - r0) ** 2;
          if (d < bestD) {
            bestD = d;
            best = r * MAP_W + c;
          }
        }
      }
    }
    return best;
  }

  /** Nästa mellanmål på väg från A till B genom dörrarna (BFS över rutnätet). */
  waypointToward(from: Pt, to: Pt, margin = 0.32): Pt {
    if (this.wallFraction(from.x, from.z, to.x, to.z, margin) >= 0.999) return to;
    const start = this.nearestOpen(from.x, from.z);
    const goal = this.nearestOpen(to.x, to.z);
    if (start < 0 || goal < 0) return to;
    const prev = new Int32Array(MAP_W * MAP_H).fill(-1);
    prev[start] = start;
    const queue = [start];
    for (let qi = 0; qi < queue.length && prev[goal] < 0; qi++) {
      const cur = queue[qi];
      const cc = cur % MAP_W;
      const cr = (cur - cc) / MAP_W;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const nc = cc + dc;
          const nr = cr + dr;
          const ni = nr * MAP_W + nc;
          if (nc < 0 || nr < 0 || nc >= MAP_W || nr >= MAP_H || !this.navOpen[ni] || prev[ni] >= 0) continue;
          if (dc && dr && (!this.navOpen[cr * MAP_W + nc] || !this.navOpen[nr * MAP_W + cc])) continue;
          prev[ni] = cur;
          queue.push(ni);
        }
      }
    }
    if (prev[goal] < 0) return to;
    const path: Pt[] = [];
    for (let n = goal; n !== start; n = prev[n]) path.push({ x: ((n % MAP_W) + 0.5) * CELL, z: (Math.floor(n / MAP_W) + 0.5) * CELL });
    path.reverse();
    let pick = path[0];
    for (const p of path) {
      if (this.wallFraction(from.x, from.z, p.x, p.z, margin) >= 0.999) pick = p;
      else break;
    }
    return pick;
  }

  update(dt: number): void {
    this.t += dt;
    const t = this.t;
    this.bulbMeshes.forEach((m, i) => {
      const k = 0.55 + 0.45 * Math.sin(t * (1.6 + i * 0.35) + i * 1.7);
      (m.material as THREE.MeshBasicMaterial).color.setHex(BULB_COLORS[i]).multiplyScalar(k);
    });
    this.star.rotation.y += dt * 0.8;
    this.treeLight.intensity = 28 + Math.sin(t * 3.1) * 3 + Math.sin(t * 7.3) * 1.5;
    const pos = this.snow.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < this.snowSpeeds.length; i++) {
      arr[i * 3 + 1] -= this.snowSpeeds[i] * dt;
      arr[i * 3] += Math.sin(t * 0.7 + i) * 0.25 * dt;
      if (arr[i * 3 + 1] < -0.1) this.respawnSnow(arr, i, false);
    }
    pos.needsUpdate = true;
    if (this.marker.visible) {
      this.markerRing.scale.setScalar(1 + Math.sin(t * 4) * 0.1);
    }
  }
}
