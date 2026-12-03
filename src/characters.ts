import * as THREE from 'three';

const mat = (color: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });

export interface PersonRig {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  head: THREE.Group;
  body: THREE.Group;
  holdTray(on: boolean): void;
  animate(phase: number, amount: number): void;
}

export interface PersonStyle {
  shirt: number;
  hair: number;
  skin?: number;
  hat?: number;
  hatTrim?: number;
  pants?: number;
  pointyEars?: boolean;
  scale?: number;
}

function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
    }
  });
  return o;
}

export function makePerson(style: PersonStyle): PersonRig {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const skin = mat(style.skin ?? 0xf1c7a5);
  const shirt = mat(style.shirt);
  const pants = mat(style.pants ?? 0x37474f);

  const makeLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.8, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.18), pants);
    m.position.y = -0.4;
    pivot.add(m);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.26), mat(0x212121));
    shoe.position.set(0, -0.78, 0.04);
    pivot.add(shoe);
    body.add(pivot);
    return pivot;
  };
  const legL = makeLeg(-0.1);
  const legR = makeLeg(0.1);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.62, 14), shirt);
  torso.position.y = 1.12;
  body.add(torso);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.06, 14), mat(0x263238));
  belt.position.y = 0.84;
  body.add(belt);

  const makeArm = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.38, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.11), shirt);
    m.position.y = -0.27;
    pivot.add(m);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skin);
    hand.position.y = -0.58;
    pivot.add(hand);
    body.add(pivot);
    return pivot;
  };
  const armL = makeArm(-0.27);
  const armR = makeArm(0.27);

  const head = new THREE.Group();
  head.position.y = 1.64;
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 14), skin);
  head.add(skull);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    mat(style.hair),
  );
  hair.rotation.x = -0.35;
  hair.position.set(0, 0.015, -0.015);
  head.add(hair);
  const eyeMat = mat(0x111111);
  for (const x of [-0.065, 0.065]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), eyeMat);
    eye.position.set(x, 0.02, 0.155);
    head.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), mat(0xe57373));
  nose.position.set(0, -0.025, 0.17);
  head.add(nose);

  if (style.pointyEars) {
    for (const x of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 6), skin);
      ear.position.set(x * 0.18, 0.02, 0);
      ear.rotation.z = -x * 1.2;
      head.add(ear);
    }
  }

  const hatColor = style.hat ?? 0xc62828;
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 14), mat(hatColor));
  hat.position.set(0, 0.28, -0.04);
  hat.rotation.x = -0.28;
  head.add(hat);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.035, 8, 20), mat(style.hatTrim ?? 0xffffff));
  trim.rotation.x = Math.PI / 2 - 0.1;
  trim.position.set(0, 0.145, 0);
  head.add(trim);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mat(style.hatTrim ?? 0xffffff));
  pom.position.set(0, 0.43, -0.13);
  head.add(pom);

  group.scale.setScalar(style.scale ?? 1);
  shadowed(group);

  let holding = false;
  const rig: PersonRig = {
    group,
    legL,
    legR,
    armL,
    armR,
    head,
    body,
    holdTray(on: boolean) {
      holding = on;
      const a = on ? -1.15 : 0;
      armL.rotation.x = a;
      armR.rotation.x = a;
      armL.rotation.z = on ? 0.18 : 0;
      armR.rotation.z = on ? -0.18 : 0;
    },
    animate(phase: number, amount: number) {
      const s = Math.sin(phase) * 0.7 * amount;
      legL.rotation.x = s;
      legR.rotation.x = -s;
      body.position.y = Math.abs(Math.sin(phase)) * 0.035 * amount;
      if (holding) {
        const w = Math.sin(phase * 2) * 0.09 * amount;
        armL.rotation.x = -1.15 + w;
        armR.rotation.x = -1.15 - w;
        armL.rotation.z = 0.18 + Math.sin(phase) * 0.06 * amount;
        armR.rotation.z = -0.18 + Math.sin(phase) * 0.06 * amount;
      } else {
        armL.rotation.x = -s * 1.25;
        armR.rotation.x = s * 1.25;
        armL.rotation.z = 0.05 + 0.06 * amount;
        armR.rotation.z = -0.05 - 0.06 * amount;
      }
    },
  };
  return rig;
}

export function setSeated(rig: PersonRig, seated: boolean): void {
  if (seated) {
    rig.legL.rotation.x = -1.45;
    rig.legR.rotation.x = -1.45;
    rig.body.position.y = -0.3;
    rig.armL.rotation.x = -0.9;
    rig.armR.rotation.x = -0.9;
  }
}

export interface DogRig {
  group: THREE.Group;
  tail: THREE.Group;
  head: THREE.Group;
  legs: THREE.Group[];
  animate(phase: number, amount: number, excited: number): void;
  /** Dynamitstickan: 'held' bärs bredvid huvudet, 'mouth' sitter i halsen. t = tid för gnistflimmer. */
  setDynamite(mode: 'none' | 'held' | 'mouth', t: number): void;
}

export function makeDog(): DogRig {
  const group = new THREE.Group();
  const fur = mat(0xf7f7f2);
  const light = mat(0xffffff);
  const dark = mat(0xcfd2d4);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.7), fur);
  body.position.y = 0.42;
  group.add(body);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.55), light);
  belly.position.y = 0.27;
  group.add(belly);
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0.4);
  group.add(head);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.25, 0.26), fur);
  head.add(skull);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.16), light);
  snout.position.set(0, -0.04, 0.18);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), mat(0x111111));
  nose.position.set(0, -0.0, 0.27);
  head.add(nose);
  for (const x of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.1), dark);
    ear.position.set(x * 0.15, 0.04, -0.02);
    ear.rotation.z = x * 0.35;
    head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), mat(0x111111));
    eye.position.set(x * 0.07, 0.05, 0.13);
    head.add(eye);
  }
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 10), mat(0xc62828));
  hat.position.set(0.03, 0.22, -0.02);
  hat.rotation.z = -0.25;
  head.add(hat);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), mat(0xffffff));
  pom.position.set(0.1, 0.32, -0.02);
  head.add(pom);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 14), mat(0x2e7d32));
  collar.position.set(0, 0.55, 0.28);
  collar.rotation.x = Math.PI / 2 - 0.4;
  group.add(collar);

  const tail = new THREE.Group();
  tail.position.set(0, 0.55, -0.35);
  const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.3), fur);
  tailMesh.position.set(0, 0.06, -0.12);
  tailMesh.rotation.x = 0.5;
  tail.add(tailMesh);
  group.add(tail);

  const legs: THREE.Group[] = [];
  for (const [x, z] of [
    [-0.12, 0.25],
    [0.12, 0.25],
    [-0.12, -0.25],
    [0.12, -0.25],
  ]) {
    const p = new THREE.Group();
    p.position.set(x, 0.3, z);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.09), fur);
    m.position.y = -0.15;
    p.add(m);
    group.add(p);
    legs.push(p);
  }
  const dynamite = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 10), mat(0xd32f2f, 0.5));
  stick.rotation.x = Math.PI / 2;
  dynamite.add(stick);
  for (const z of [-0.07, 0.07]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.025, 10), mat(0xfff3c4, 0.6));
    band.rotation.x = Math.PI / 2;
    band.position.z = z;
    dynamite.add(band);
  }
  const fuseWire = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 6), mat(0x3e2723));
  fuseWire.position.set(0, 0.05, -0.15);
  fuseWire.rotation.x = -0.6;
  dynamite.add(fuseWire);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffb300 }));
  spark.position.set(0, 0.105, -0.2);
  dynamite.add(spark);
  dynamite.visible = false;
  head.add(dynamite);
  shadowed(group);
  return {
    group,
    tail,
    head,
    legs,
    setDynamite(mode, t) {
      dynamite.visible = mode !== 'none';
      if (mode === 'held') {
        dynamite.position.set(0.24, 0.12, 0.2);
        dynamite.rotation.set(-0.5, 0.2, 0.4);
      } else if (mode === 'mouth') {
        dynamite.position.set(0, -0.05, 0.3);
        dynamite.rotation.set(0.05, 0, 0);
      }
      const f = 0.7 + Math.abs(Math.sin(t * 38)) * 0.7;
      spark.scale.setScalar(f);
      (spark.material as THREE.MeshBasicMaterial).color.setHex(Math.sin(t * 53) > 0 ? 0xffe082 : 0xff6f00);
    },
    animate(phase, amount, excited) {
      legs.forEach((l, i) => (l.rotation.x = Math.sin(phase + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.8 : 0)) * 0.7 * amount));
      tail.rotation.y = Math.sin(phase * 1.7 + 1) * (0.3 + excited * 0.8);
    },
  };
}

export function makeOfficeChair(): THREE.Group {
  const g = new THREE.Group();
  const dark = mat(0x263238, 0.6);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), mat(0xb71c1c));
  seat.position.y = 0.52;
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.08), mat(0xb71c1c));
  back.position.set(0, 0.85, -0.24);
  g.add(back);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), dark);
  post.position.y = 0.32;
  g.add(post);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.05), dark);
    arm.position.set(Math.cos(a) * 0.2, 0.14, Math.sin(a) * 0.2);
    arm.rotation.y = -a;
    g.add(arm);
    const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), dark);
    wheel.position.set(Math.cos(a) * 0.38, 0.05, Math.sin(a) * 0.38);
    g.add(wheel);
  }
  shadowed(g);
  return g;
}

export function makeLabelSprite(text: string, opts: { bg?: string; fg?: string; w?: number; h?: number; font?: number } = {}): THREE.Sprite {
  const w = opts.w ?? 256;
  const h = opts.h ?? 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.userData.canvas = canvas;
  sprite.userData.opts = opts;
  sprite.scale.set((w / h) * 0.5, 0.5, 1);
  sprite.renderOrder = 10;
  setLabelText(sprite, text);
  return sprite;
}

export function setLabelText(sprite: THREE.Sprite, text: string): void {
  const canvas = sprite.userData.canvas as HTMLCanvasElement;
  const opts = sprite.userData.opts as { bg?: string; fg?: string; font?: number };
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = opts.bg ?? 'rgba(20,10,10,0.78)';
  const r = 22;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, r);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffd54f';
  ctx.stroke();
  ctx.fillStyle = opts.fg ?? '#ffffff';
  ctx.font = `bold ${opts.font ?? 44}px "Trebuchet MS", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 3);
  (sprite.material.map as THREE.CanvasTexture).needsUpdate = true;
}
