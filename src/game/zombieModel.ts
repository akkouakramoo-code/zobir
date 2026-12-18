import * as THREE from 'three';
import { ZombieKind } from './types';

export interface ArticulatedZombie {
  group: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  headMesh: THREE.Mesh;
  bodyMesh: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  shadowPlane: THREE.Mesh;
  hpSprite: THREE.Sprite;
  hpCanvas: HTMLCanvasElement;
  hpTex: THREE.CanvasTexture;
  lastHpDrawn: number;
  kind: ZombieKind;
  dispose: () => void;
}

// Globally shared geometries for minimal 940MX VRAM & draw-call overhead
const Z_GEOS = {
  pelvis: new THREE.BoxGeometry(0.42, 0.16, 0.28),
  torso: new THREE.BoxGeometry(0.52, 0.58, 0.34),
  head: new THREE.BoxGeometry(0.32, 0.33, 0.32),
  eye: new THREE.BoxGeometry(0.065, 0.04, 0.04),
  jaw: new THREE.BoxGeometry(0.24, 0.08, 0.16),
  arm: new THREE.BoxGeometry(0.14, 0.58, 0.14),
  leg: new THREE.BoxGeometry(0.17, 0.68, 0.17),
  hump: new THREE.BoxGeometry(0.44, 0.22, 0.24),
  shadow: new THREE.PlaneGeometry(1.25, 1.25),
};

// Shared base materials per zombie kind (only body/head cloned for hit flash? Actually we swap emissive cleanly by toggling a cheap tint or lightweight per-instance skin material!)
const SKIN_HEX: Record<ZombieKind, number> = {
  shambler: 0x5c7c48,
  runner: 0x7b635f,
  brute: 0x3b4e32,
};

const CLOTH_HEX: Record<ZombieKind, number> = {
  shambler: 0x323942,
  runner: 0x3d2226,
  brute: 0x222629,
};

const EYE_HEX: Record<ZombieKind, number> = {
  shambler: 0xd9f99d,
  runner: 0xff4d4f,
  brute: 0xfb923c,
};

const SHARED_EYE_MAT: Record<ZombieKind, THREE.MeshBasicMaterial> = {
  shambler: new THREE.MeshBasicMaterial({ color: EYE_HEX.shambler }),
  runner: new THREE.MeshBasicMaterial({ color: EYE_HEX.runner }),
  brute: new THREE.MeshBasicMaterial({ color: EYE_HEX.brute }),
};

const SHARED_CLOTH_MAT: Record<ZombieKind, THREE.MeshStandardMaterial> = {
  shambler: new THREE.MeshStandardMaterial({ color: CLOTH_HEX.shambler, roughness: 0.92, metalness: 0.05 }),
  runner: new THREE.MeshStandardMaterial({ color: CLOTH_HEX.runner, roughness: 0.85, metalness: 0.05 }),
  brute: new THREE.MeshStandardMaterial({ color: CLOTH_HEX.brute, roughness: 0.9, metalness: 0.12 }),
};

function drawZombieHp(canvas: HTMLCanvasElement, kind: ZombieKind, pct: number): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(10, 12, 16, 0.78)';
  ctx.fillRect(8, 6, 112, 14);

  const barColor =
    kind === 'brute' ? '#fb923c' : kind === 'runner' ? '#ef4444' : '#84cc16';
  ctx.fillStyle = barColor;
  ctx.fillRect(10, 8, Math.max(0, Math.min(1, pct)) * 108, 10);
}

export function createArticulatedZombie(opts: {
  kind: ZombieKind;
  shadowTexture: THREE.Texture;
  hitboxUserData: Record<string, unknown>;
}): ArticulatedZombie {
  const group = new THREE.Group();
  const scale = opts.kind === 'brute' ? 1.32 : opts.kind === 'runner' ? 0.94 : 1.0;
  group.scale.setScalar(scale);

  // Per-zombie skin material allows clean hit-flash tint without affecting other zombies
  const skinMat = new THREE.MeshStandardMaterial({
    color: SKIN_HEX[opts.kind],
    roughness: 0.88,
    metalness: 0.04,
  });
  const clothMat = SHARED_CLOTH_MAT[opts.kind];
  const eyeMat = SHARED_EYE_MAT[opts.kind];
  const shadowMat = new THREE.MeshBasicMaterial({
    map: opts.shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.68, 0);
  const lLegMesh = new THREE.Mesh(Z_GEOS.leg, clothMat);
  lLegMesh.position.y = -0.34;
  lLegMesh.userData = { ...opts.hitboxUserData, hitbox: 'body' };
  leftLeg.add(lLegMesh);
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.68, 0);
  const rLegMesh = new THREE.Mesh(Z_GEOS.leg, clothMat);
  rLegMesh.position.y = -0.34;
  rLegMesh.userData = { ...opts.hitboxUserData, hitbox: 'body' };
  rightLeg.add(rLegMesh);
  group.add(rightLeg);

  const pelvis = new THREE.Mesh(Z_GEOS.pelvis, clothMat);
  pelvis.position.set(0, 0.72, 0);
  group.add(pelvis);

  // Torso pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.78, 0);
  group.add(torsoPivot);

  const bodyMesh = new THREE.Mesh(Z_GEOS.torso, skinMat);
  bodyMesh.position.set(0, 0.29, 0);
  bodyMesh.userData = { ...opts.hitboxUserData, hitbox: 'body' };
  torsoPivot.add(bodyMesh);

  if (opts.kind === 'brute') {
    const hump = new THREE.Mesh(Z_GEOS.hump, skinMat);
    hump.position.set(0, 0.54, -0.08);
    hump.userData = { ...opts.hitboxUserData, hitbox: 'body' };
    torsoPivot.add(hump);
  }

  // Head with glowing eyes
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.62, 0.04);
  torsoPivot.add(headPivot);

  const headMesh = new THREE.Mesh(Z_GEOS.head, skinMat);
  headMesh.position.set(0, 0.16, 0);
  headMesh.userData = { ...opts.hitboxUserData, hitbox: 'head' };
  headPivot.add(headMesh);

  const jaw = new THREE.Mesh(Z_GEOS.jaw, clothMat);
  jaw.position.set(0, 0.04, 0.12);
  headPivot.add(jaw);

  const eyeL = new THREE.Mesh(Z_GEOS.eye, eyeMat);
  eyeL.position.set(-0.075, 0.19, 0.16);
  headPivot.add(eyeL);
  const eyeR = new THREE.Mesh(Z_GEOS.eye, eyeMat);
  eyeR.position.set(0.075, 0.19, 0.16);
  headPivot.add(eyeR);

  // Outstretched zombie arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 0.52, 0.06);
  const lArmMesh = new THREE.Mesh(Z_GEOS.arm, skinMat);
  lArmMesh.position.set(0, -0.24, 0);
  leftArm.add(lArmMesh);
  leftArm.rotation.x = -Math.PI * 0.46;
  torsoPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 0.52, 0.06);
  const rArmMesh = new THREE.Mesh(Z_GEOS.arm, skinMat);
  rArmMesh.position.set(0, -0.24, 0);
  rightArm.add(rArmMesh);
  rightArm.rotation.x = -Math.PI * 0.46;
  torsoPivot.add(rightArm);

  // Ground shadow
  const shadowPlane = new THREE.Mesh(Z_GEOS.shadow, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.scale.setScalar(scale);

  // Compact HP bar sprite (shown only once damaged)
  const hpCanvas = document.createElement('canvas');
  hpCanvas.width = 128;
  hpCanvas.height = 24;
  drawZombieHp(hpCanvas, opts.kind, 1);
  const hpTex = new THREE.CanvasTexture(hpCanvas);
  hpTex.colorSpace = THREE.SRGBColorSpace;
  const hpMat = new THREE.SpriteMaterial({
    map: hpTex,
    transparent: true,
    depthTest: true,
  });
  const hpSprite = new THREE.Sprite(hpMat);
  hpSprite.scale.set(0.95, 0.18, 1);
  hpSprite.position.set(0, 1.98, 0);
  hpSprite.visible = opts.kind === 'brute';
  group.add(hpSprite);

  return {
    group,
    torsoPivot,
    headPivot,
    headMesh,
    bodyMesh,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    shadowPlane,
    hpSprite,
    hpCanvas,
    hpTex,
    lastHpDrawn: 1,
    kind: opts.kind,
    dispose: () => {
      skinMat.dispose();
      shadowMat.dispose();
      hpTex.dispose();
      hpMat.dispose();
    },
  };
}

export function animateZombie(
  z: ArticulatedZombie,
  opts: {
    hpPct: number;
    speed: number;
    walkPhase: number;
    hitFlash: number;
    alive: boolean;
    time: number;
  }
): void {
  const hpRounded = Math.round(opts.hpPct * 20) / 20;
  if (hpRounded !== z.lastHpDrawn) {
    z.lastHpDrawn = hpRounded;
    drawZombieHp(z.hpCanvas, z.kind, hpRounded);
    z.hpTex.needsUpdate = true;
  }

  z.hpSprite.visible = opts.alive && (opts.hpPct < 0.99 || z.kind === 'brute');
  z.shadowPlane.visible = opts.alive;

  const skinMat = z.bodyMesh.material as THREE.MeshStandardMaterial;
  skinMat.emissive.setHex(opts.hitFlash > 0 ? 0xaa2020 : 0x000000);

  if (!opts.alive) {
    z.leftArm.rotation.x = -0.25;
    z.rightArm.rotation.x = -0.25;
    return;
  }

  const p = opts.walkPhase;
  const amp = z.kind === 'runner' ? 0.85 : z.kind === 'brute' ? 0.45 : 0.58;
  const moving = opts.speed > 0.2;

  z.leftLeg.rotation.x = moving ? Math.sin(p) * amp : 0;
  z.rightLeg.rotation.x = moving ? Math.sin(p + Math.PI) * amp : 0;

  // Menacing hunch & sway
  const hunch = z.kind === 'runner' ? 0.46 : z.kind === 'brute' ? 0.2 : 0.28;
  const flinch = opts.hitFlash > 0 ? -0.26 * (opts.hitFlash / 0.14) : 0;
  z.torsoPivot.rotation.x = hunch + flinch;
  z.torsoPivot.rotation.z = moving ? Math.sin(p * 0.5) * (z.kind === 'shambler' ? 0.12 : 0.06) : 0;
  z.headPivot.rotation.x = -hunch * 0.55;
  z.headPivot.rotation.z = Math.sin(opts.time * 2.2 + p * 0.3) * 0.08;

  // Clawing outstretched arms
  z.leftArm.rotation.x = -Math.PI * 0.45 + Math.sin(p * 1.1) * 0.22;
  z.rightArm.rotation.x = -Math.PI * 0.45 + Math.cos(p * 1.1) * 0.22;
}
