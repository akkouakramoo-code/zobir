import * as THREE from 'three';
import { TeamId } from './types';
import { enhanceCharacterMaterial } from './worldShaders';

export interface ArticulatedSoldier {
  group: THREE.Group;
  pelvis: THREE.Mesh;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  headMesh: THREE.Mesh;
  bodyMesh: THREE.Mesh;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  gunRig: THREE.Group;
  gunMag: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  shadowPlane: THREE.Mesh;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
  lastHpDrawn: number;
  lastNameDrawn: string;
  lastDistDrawn: number;
  dispose: () => void;
}

const sharedGeos = {
  pelvis: new THREE.BoxGeometry(0.46, 0.18, 0.3),
  belt: new THREE.BoxGeometry(0.5, 0.07, 0.34),
  torso: new THREE.BoxGeometry(0.54, 0.56, 0.34),
  vestPlate: new THREE.BoxGeometry(0.49, 0.42, 0.39),
  backpack: new THREE.BoxGeometry(0.38, 0.42, 0.18),
  pouch: new THREE.BoxGeometry(0.11, 0.14, 0.08),
  pauldron: new THREE.BoxGeometry(0.19, 0.18, 0.28),
  head: new THREE.BoxGeometry(0.3, 0.31, 0.3),
  helmet: new THREE.BoxGeometry(0.37, 0.16, 0.37),
  helmetStripe: new THREE.BoxGeometry(0.08, 0.18, 0.39),
  nvgMount: new THREE.BoxGeometry(0.12, 0.08, 0.08),
  visor: new THREE.BoxGeometry(0.28, 0.1, 0.08),
  thigh: new THREE.BoxGeometry(0.19, 0.36, 0.2),
  kneePad: new THREE.BoxGeometry(0.16, 0.11, 0.07),
  shin: new THREE.BoxGeometry(0.17, 0.34, 0.18),
  boot: new THREE.BoxGeometry(0.19, 0.11, 0.3),
  armUpper: new THREE.BoxGeometry(0.15, 0.3, 0.15),
  armFore: new THREE.BoxGeometry(0.13, 0.26, 0.13),
  glove: new THREE.BoxGeometry(0.12, 0.1, 0.12),
  gunBody: new THREE.BoxGeometry(0.075, 0.1, 0.64),
  gunStock: new THREE.BoxGeometry(0.06, 0.1, 0.24),
  gunBarrel: new THREE.CylinderGeometry(0.016, 0.016, 0.36, 8),
  gunMag: new THREE.BoxGeometry(0.055, 0.16, 0.08),
  muzzle: new THREE.OctahedronGeometry(0.18, 0),
  shadow: new THREE.PlaneGeometry(1.3, 1.3),
};

function drawNameplate(
  canvas: HTMLCanvasElement,
  name: string,
  team: TeamId,
  hpPct: number,
  isBot: boolean,
  distanceM?: number
): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const isAlpha = team === 'alpha';
  const accent = isBot
    ? isAlpha
      ? '#38bdf8'
      : '#ef4444'
    : isAlpha
    ? '#22d3ee'
    : '#f97316';

  // Crisp translucent badge with bright border for real human players
  ctx.fillStyle = isBot ? 'rgba(10, 14, 20, 0.72)' : 'rgba(8, 12, 18, 0.88)';
  ctx.fillRect(10, 6, 236, 50);

  if (!isBot) {
    ctx.strokeStyle = isAlpha ? '#34d399' : '#fb923c';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(10, 6, 236, 50);
  }

  ctx.fillStyle = accent;
  ctx.fillRect(10, 52, 236, 4);

  // Bright live indicator dot for real human players
  if (!isBot) {
    ctx.fillStyle = isAlpha ? '#34d399' : '#fb923c';
    ctx.beginPath();
    ctx.arc(26, 24, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const distSuffix = distanceM !== undefined && distanceM >= 4 ? ` · ${Math.round(distanceM)}m` : '';
  const text = isBot ? `${name} [BOT]` : `${name}${distSuffix}`;
  ctx.fillText(text, isBot ? 128 : 134, 24, 204);

  // Compact HP bar
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(28, 40, 200, 7);
  ctx.fillStyle = hpPct > 0.5 ? (isAlpha ? '#34d399' : '#ef4444') : '#f59e0b';
  ctx.fillRect(28, 40, Math.max(0, Math.min(1, hpPct)) * 200, 7);
}

export function createArticulatedSoldier(opts: {
  name: string;
  team: TeamId;
  isBot: boolean;
  shadowTexture: THREE.Texture;
  hitboxUserData: Record<string, unknown>;
}): ArticulatedSoldier {
  const group = new THREE.Group();
  const isAlpha = opts.team === 'alpha';
  const rimHex = isAlpha ? 0x38bdf8 : 0xf97316;

  // Apply custom Fresnel Rim Shader to soldiers & bots for crisp tactical silhouettes!
  const uniformMat = enhanceCharacterMaterial(
    new THREE.MeshStandardMaterial({
      color: isAlpha ? 0x2a5475 : 0x99342c,
      roughness: 0.74,
      metalness: 0.14,
    }),
    rimHex,
    0.58
  );
  const vestMat = enhanceCharacterMaterial(
    new THREE.MeshStandardMaterial({
      color: 0x1e2228,
      roughness: 0.58,
      metalness: 0.32,
    }),
    rimHex,
    0.42
  );
  const accentMat = enhanceCharacterMaterial(
    new THREE.MeshStandardMaterial({
      color: isAlpha ? 0x38bdf8 : 0xf59e0b,
      roughness: 0.34,
      metalness: 0.52,
    }),
    rimHex,
    0.45
  );
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc99c7c,
    roughness: 0.8,
    metalness: 0.0,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: isAlpha ? 0x0ea5e9 : 0xf59e0b,
    emissive: isAlpha ? 0x0369a1 : 0x78350f,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.92,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x1b2026,
    roughness: 0.3,
    metalness: 0.86,
  });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: opts.shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.76,
  });

  // Pelvis + utility belt
  const pelvis = new THREE.Mesh(sharedGeos.pelvis, vestMat);
  pelvis.position.set(0, 0.78, 0);
  pelvis.castShadow = true;
  group.add(pelvis);

  const belt = new THREE.Mesh(sharedGeos.belt, vestMat);
  belt.position.set(0, 0.06, 0);
  pelvis.add(belt);

  // Articulated legs with knee pads & boots
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.14, 0.76, 0);
    const thigh = new THREE.Mesh(sharedGeos.thigh, uniformMat);
    thigh.position.set(0, -0.18, 0);
    thigh.castShadow = true;
    thigh.userData = { ...opts.hitboxUserData, hitbox: 'body' };
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.36, 0);
    const kneePad = new THREE.Mesh(sharedGeos.kneePad, vestMat);
    kneePad.position.set(0, 0.0, 0.1);
    knee.add(kneePad);

    const shin = new THREE.Mesh(sharedGeos.shin, uniformMat);
    shin.position.set(0, -0.17, 0);
    shin.castShadow = true;
    shin.userData = { ...opts.hitboxUserData, hitbox: 'body' };
    knee.add(shin);

    const boot = new THREE.Mesh(sharedGeos.boot, vestMat);
    boot.position.set(0, -0.34, 0.055);
    boot.castShadow = true;
    knee.add(boot);

    hip.add(knee);
    return { hip, knee };
  };

  const left = makeLeg(-1);
  const right = makeLeg(1);
  group.add(left.hip);
  group.add(right.hip);

  // Articulated torso pivot
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.86, 0);
  group.add(torsoPivot);

  const bodyMesh = new THREE.Mesh(sharedGeos.torso, uniformMat);
  bodyMesh.position.set(0, 0.28, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyMesh.userData = { ...opts.hitboxUserData, hitbox: 'body' };
  torsoPivot.add(bodyMesh);

  const vest = new THREE.Mesh(sharedGeos.vestPlate, vestMat);
  vest.position.set(0, 0.3, 0);
  vest.castShadow = true;
  vest.userData = { ...opts.hitboxUserData, hitbox: 'body' };
  torsoPivot.add(vest);

  // Tactical backpack
  const backpack = new THREE.Mesh(sharedGeos.backpack, vestMat);
  backpack.position.set(0, 0.32, -0.22);
  torsoPivot.add(backpack);

  // Mag pouches across vest front
  for (let i = -1; i <= 1; i++) {
    const pouch = new THREE.Mesh(sharedGeos.pouch, vestMat);
    pouch.position.set(i * 0.14, 0.2, 0.2);
    torsoPivot.add(pouch);
  }

  // Team-colored shoulder pauldrons
  const pL = new THREE.Mesh(sharedGeos.pauldron, accentMat);
  pL.position.set(-0.34, 0.48, 0);
  torsoPivot.add(pL);
  const pR = pL.clone();
  pR.position.x = 0.34;
  torsoPivot.add(pR);

  // Articulated head pivot + helmet + tactical glowing visor + NVG mount
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.62, 0);
  torsoPivot.add(headPivot);

  const headMesh = new THREE.Mesh(sharedGeos.head, skinMat);
  headMesh.position.set(0, 0.14, 0);
  headMesh.castShadow = true;
  headMesh.userData = { ...opts.hitboxUserData, hitbox: 'head' };
  headPivot.add(headMesh);

  const helmet = new THREE.Mesh(sharedGeos.helmet, vestMat);
  helmet.position.set(0, 0.26, 0);
  helmet.userData = { ...opts.hitboxUserData, hitbox: 'head' };
  headPivot.add(helmet);

  const stripe = new THREE.Mesh(sharedGeos.helmetStripe, accentMat);
  stripe.position.set(0, 0.265, 0);
  headPivot.add(stripe);

  const nvg = new THREE.Mesh(sharedGeos.nvgMount, vestMat);
  nvg.position.set(0, 0.28, 0.19);
  headPivot.add(nvg);

  const visor = new THREE.Mesh(sharedGeos.visor, visorMat);
  visor.position.set(0, 0.16, 0.145);
  visor.userData = { ...opts.hitboxUserData, hitbox: 'head' };
  headPivot.add(visor);

  // Articulated shoulder joints & weapon rig (supports smooth reload & aim tracking!)
  const gunRig = new THREE.Group();
  gunRig.position.set(0, 0.42, 0.12);
  torsoPivot.add(gunRig);

  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(0.32, 0.04, 0.02);
  const rUpper = new THREE.Mesh(sharedGeos.armUpper, uniformMat);
  rUpper.position.set(0, -0.06, 0.14);
  rUpper.rotation.x = -Math.PI / 2 + 0.14;
  rightShoulder.add(rUpper);
  const rFore = new THREE.Mesh(sharedGeos.armFore, uniformMat);
  rFore.position.set(-0.04, -0.08, 0.34);
  rFore.rotation.x = -Math.PI / 2 + 0.1;
  rFore.rotation.z = 0.22;
  rightShoulder.add(rFore);
  const rGlove = new THREE.Mesh(sharedGeos.glove, vestMat);
  rGlove.position.set(-0.08, -0.07, 0.44);
  rightShoulder.add(rGlove);
  gunRig.add(rightShoulder);

  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(-0.3, 0.03, 0.06);
  const lUpper = new THREE.Mesh(sharedGeos.armUpper, uniformMat);
  lUpper.position.set(0.08, -0.05, 0.16);
  lUpper.rotation.x = -Math.PI / 2 + 0.2;
  lUpper.rotation.z = -0.45;
  leftShoulder.add(lUpper);
  const lFore = new THREE.Mesh(sharedGeos.armFore, uniformMat);
  lFore.position.set(0.28, -0.07, 0.38);
  lFore.rotation.x = -Math.PI / 2 + 0.1;
  lFore.rotation.z = -0.78;
  leftShoulder.add(lFore);
  const lGlove = new THREE.Mesh(sharedGeos.glove, vestMat);
  lGlove.position.set(0.46, -0.06, 0.49);
  leftShoulder.add(lGlove);
  gunRig.add(leftShoulder);

  const gunBody = new THREE.Mesh(sharedGeos.gunBody, gunMat);
  gunBody.position.set(0.22, -0.02, 0.38);
  gunRig.add(gunBody);

  const gunStock = new THREE.Mesh(sharedGeos.gunStock, vestMat);
  gunStock.position.set(0.22, -0.03, 0.08);
  gunRig.add(gunStock);

  const gunBarrel = new THREE.Mesh(sharedGeos.gunBarrel, gunMat);
  gunBarrel.rotation.x = Math.PI / 2;
  gunBarrel.position.set(0.22, 0.01, 0.8);
  gunRig.add(gunBarrel);

  const gunMag = new THREE.Mesh(sharedGeos.gunMag, accentMat);
  gunMag.position.set(0.22, -0.1, 0.44);
  gunMag.rotation.x = 0.18;
  gunRig.add(gunMag);

  const muzzleFlash = new THREE.Mesh(sharedGeos.muzzle, flashMat);
  muzzleFlash.position.set(0.22, 0.01, 1.0);
  muzzleFlash.visible = false;
  gunRig.add(muzzleFlash);

  const shadowPlane = new THREE.Mesh(sharedGeos.shadow, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;

  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 256;
  labelCanvas.height = 64;
  drawNameplate(labelCanvas, opts.name, opts.team, 1, opts.isBot);
  const labelTex = new THREE.CanvasTexture(labelCanvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const labelMat = new THREE.SpriteMaterial({
    map: labelTex,
    transparent: true,
    depthTest: false,
    sizeAttenuation: !opts.isBot ? false : true,
  });
  const labelSprite = new THREE.Sprite(labelMat);
  if (!opts.isBot) {
    // Constant crisp screen-space size so real players and their names are always readable!
    labelSprite.scale.set(0.19, 0.048, 1);
  } else {
    labelSprite.scale.set(1.55, 0.39, 1);
  }
  labelSprite.position.set(0, 2.28, 0);
  labelSprite.renderOrder = 25;
  group.add(labelSprite);

  return {
    group,
    pelvis,
    torsoPivot,
    headPivot,
    headMesh,
    bodyMesh,
    leftHip: left.hip,
    leftKnee: left.knee,
    rightHip: right.hip,
    rightKnee: right.knee,
    leftShoulder,
    rightShoulder,
    gunRig,
    gunMag,
    muzzleFlash,
    shadowPlane,
    labelSprite,
    labelCanvas,
    labelTex,
    lastHpDrawn: 1,
    lastNameDrawn: opts.name,
    lastDistDrawn: -1,
    dispose: () => {
      uniformMat.dispose();
      vestMat.dispose();
      accentMat.dispose();
      skinMat.dispose();
      visorMat.dispose();
      gunMat.dispose();
      flashMat.dispose();
      shadowMat.dispose();
      labelTex.dispose();
      labelMat.dispose();
    },
  };
}

export function animateSoldier(
  s: ArticulatedSoldier,
  opts: {
    name: string;
    team: TeamId;
    isBot: boolean;
    hpPct: number;
    speed: number;
    walkPhase: number;
    sprinting: boolean;
    crouching: boolean;
    wallSliding: boolean;
    reloading?: boolean;
    reloadPhase?: number;
    strafeLean?: number;
    airborne?: boolean;
    aimPitch: number;
    hitFlash: number;
    shootRecoil: number;
    time: number;
    alive: boolean;
    distanceM?: number;
  }
): void {
  const hpRounded = Math.round(opts.hpPct * 20) / 20;
  const distBucket = opts.distanceM !== undefined ? Math.round(opts.distanceM / 5) * 5 : -1;
  if (
    hpRounded !== s.lastHpDrawn ||
    opts.name !== s.lastNameDrawn ||
    (!opts.isBot && distBucket !== s.lastDistDrawn)
  ) {
    s.lastHpDrawn = hpRounded;
    s.lastNameDrawn = opts.name;
    s.lastDistDrawn = distBucket;
    drawNameplate(s.labelCanvas, opts.name, opts.team, hpRounded, opts.isBot, opts.distanceM);
    s.labelTex.needsUpdate = true;
  }

  // Keep real human players' overhead nameplates crisp & readable at every distance
  if (!opts.isBot && opts.distanceM !== undefined) {
    const h = Math.max(0.036, Math.min(0.06, 0.06 - opts.distanceM * 0.0001));
    s.labelSprite.scale.set(h * 4, h, 1);
  }

  s.labelSprite.visible = opts.alive;
  s.shadowPlane.visible = opts.alive;

  if (!opts.alive) {
    // Collapsing knee buckle feel during death animation
    s.leftHip.rotation.x = -0.35;
    s.leftKnee.rotation.x = 0.72;
    s.rightHip.rotation.x = -0.2;
    s.rightKnee.rotation.x = 0.45;
    return;
  }

  const moving = opts.speed > 0.35;
  const strideAmp = opts.sprinting ? 0.92 : moving ? 0.62 : 0;
  const phase = opts.walkPhase;

  if (opts.airborne) {
    // Athletic mid-air jump tuck pose
    s.torsoPivot.position.y = 0.9;
    s.pelvis.position.y = 0.82;
    s.leftHip.rotation.x = -0.58;
    s.leftKnee.rotation.x = 0.92;
    s.rightHip.rotation.x = -0.3;
    s.rightKnee.rotation.x = 0.68;
  } else if (opts.crouching) {
    s.pelvis.position.y = 0.56;
    s.torsoPivot.position.y = 0.62;
    s.leftHip.rotation.x = -0.92;
    s.leftKnee.rotation.x = 1.32;
    s.rightHip.rotation.x = -0.92;
    s.rightKnee.rotation.x = 1.32;
  } else {
    const breathe = Math.sin(opts.time * 2.5) * 0.016;
    const bounce = moving ? Math.abs(Math.sin(phase)) * (opts.sprinting ? 0.07 : 0.045) : breathe;
    s.pelvis.position.y = 0.78 + bounce * 0.6;
    s.torsoPivot.position.y = 0.86 + bounce;

    s.leftHip.rotation.x = Math.sin(phase) * strideAmp;
    s.leftKnee.rotation.x = Math.max(0, Math.sin(phase - 0.82) * strideAmp * 0.95);
    s.rightHip.rotation.x = Math.sin(phase + Math.PI) * strideAmp;
    s.rightKnee.rotation.x = Math.max(0, Math.sin(phase + Math.PI - 0.82) * strideAmp * 0.95);
  }

  // Counter-rotating shoulders + forward sprint lean + dynamic strafe lean + hit flinch
  const lean = opts.sprinting ? 0.28 : opts.crouching ? 0.18 : 0.05;
  const flinch = opts.hitFlash > 0 ? -0.22 * (opts.hitFlash / 0.14) : 0;
  const strafeTilt = (opts.strafeLean ?? 0) * 0.16;

  s.torsoPivot.rotation.x = lean + flinch;
  s.torsoPivot.rotation.y = moving ? Math.sin(phase) * (opts.sprinting ? 0.11 : 0.06) : Math.sin(opts.time * 1.4) * 0.03;
  s.torsoPivot.rotation.z = opts.wallSliding ? 0.24 : strafeTilt + Math.sin(phase) * (moving ? 0.045 : 0);

  // Head tracks target pitch & glances slightly smoothly
  s.headPivot.rotation.x = -opts.aimPitch * 0.48 - flinch * 0.6;
  s.headPivot.rotation.y = -s.torsoPivot.rotation.y * 0.65;

  // Reload magazine swap animation!
  if (opts.reloading) {
    const rp = opts.reloadPhase ?? 0;
    const dip = Math.sin(rp * Math.PI);
    s.gunRig.rotation.x = -0.35 + dip * 0.52;
    s.gunRig.rotation.z = dip * 0.38;
    s.gunRig.position.z = 0.08;
    s.leftShoulder.rotation.x = dip * 0.45;
    s.leftShoulder.position.y = 0.03 - dip * 0.14;
    s.gunMag.position.y = -0.1 - dip * 0.16;
  } else {
    s.gunRig.rotation.x = -opts.aimPitch * 0.68 - opts.shootRecoil * 0.38;
    s.gunRig.rotation.z = 0;
    s.gunRig.position.z = 0.12 - opts.shootRecoil * 0.16;
    s.leftShoulder.rotation.x = 0;
    s.leftShoulder.position.y = 0.03;
    s.gunMag.position.y = -0.1;
  }

  // Hit flash tint on body
  const bodyMat = s.bodyMesh.material as THREE.MeshStandardMaterial;
  bodyMat.emissive.setHex(opts.hitFlash > 0 ? 0x7a1a1a : 0x000000);
}
