import * as THREE from 'three';
import { WeaponDef } from './types';

// Shared procedural PBR weapon surface textures (crisp close-up realism, zero 404s)
let woodTex: THREE.CanvasTexture | null = null;
let metalTex: THREE.CanvasTexture | null = null;
let polyTex: THREE.CanvasTexture | null = null;

function getWoodTexture(): THREE.CanvasTexture {
  if (woodTex) return woodTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7e431c';
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 2) {
    const wave = Math.sin(y * 0.24) * 16 + Math.cos(y * 0.09) * 10;
    const tone = Math.round(wave);
    ctx.fillStyle = `rgb(${126 + tone}, ${67 + Math.round(tone * 0.58)}, ${28 + Math.round(tone * 0.34)})`;
    ctx.fillRect(0, y, 256, 2);
  }
  ctx.strokeStyle = 'rgba(35,14,4,0.34)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    const y0 = i * 7.2;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(85, y0 + Math.sin(i * 1.4) * 7, 175, y0 - Math.cos(i) * 6, 256, y0);
    ctx.stroke();
  }
  woodTex = new THREE.CanvasTexture(c);
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.wrapS = THREE.RepeatWrapping;
  woodTex.wrapT = THREE.RepeatWrapping;
  return woodTex;
}

function getBrushedMetalTexture(): THREE.CanvasTexture {
  if (metalTex) return metalTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cdd3db';
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y++) {
    const a = 0.04 + ((y * 37) % 10) * 0.013;
    ctx.fillStyle = y % 2 === 0 ? `rgba(255,255,255,${a})` : `rgba(18,22,28,${a})`;
    ctx.fillRect(0, y, 256, 1);
  }
  metalTex = new THREE.CanvasTexture(c);
  metalTex.colorSpace = THREE.SRGBColorSpace;
  metalTex.wrapS = THREE.RepeatWrapping;
  metalTex.wrapT = THREE.RepeatWrapping;
  return metalTex;
}

function getPolymerGripTexture(): THREE.CanvasTexture {
  if (polyTex) return polyTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  for (let y = 0; y < 128; y += 6) {
    for (let x = (y / 6) % 2 === 0 ? 0 : 3; x < 128; x += 6) {
      ctx.fillRect(x, y, 3, 3);
    }
  }
  polyTex = new THREE.CanvasTexture(c);
  polyTex.colorSpace = THREE.SRGBColorSpace;
  polyTex.wrapS = THREE.RepeatWrapping;
  polyTex.wrapT = THREE.RepeatWrapping;
  return polyTex;
}

interface WeaponMats {
  primary: THREE.MeshStandardMaterial;
  secondary: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  steelBright: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  bakelite: THREE.MeshStandardMaterial;
  olive: THREE.MeshStandardMaterial;
  tan: THREE.MeshStandardMaterial;
  polymer: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  shellRed: THREE.MeshStandardMaterial;
  opticGlass: THREE.MeshPhysicalMaterial;
  tritiumGreen: THREE.MeshBasicMaterial;
  redDot: THREE.MeshBasicMaterial;
  boreBlack: THREE.MeshBasicMaterial;
  glove: THREE.MeshStandardMaterial;
  knuckle: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  sleeve: THREE.MeshStandardMaterial;
}

function createMaterials(w: WeaponDef): WeaponMats {
  const polymerTex = getPolymerGripTexture();
  return {
    primary: new THREE.MeshStandardMaterial({
      color: w.primaryColor,
      metalness: w.metalness,
      roughness: w.roughness,
      map: w.metalness > 0.65 ? getBrushedMetalTexture() : undefined,
    }),
    secondary: new THREE.MeshStandardMaterial({
      color: w.secondaryColor,
      metalness: Math.max(0.06, w.metalness - 0.45),
      roughness: Math.min(0.9, w.roughness + 0.25),
      map: w.metalness < 0.55 ? polymerTex : undefined,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: w.accentColor,
      metalness: Math.min(0.96, w.metalness + 0.14),
      roughness: Math.max(0.14, w.roughness - 0.14),
    }),
    steelDark: new THREE.MeshStandardMaterial({
      color: 0x16191e,
      metalness: 0.78,
      roughness: 0.3,
      map: getBrushedMetalTexture(),
    }),
    steelBright: new THREE.MeshStandardMaterial({
      color: 0xd9dfe6,
      metalness: 0.96,
      roughness: 0.14,
      map: getBrushedMetalTexture(),
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: getWoodTexture(),
      metalness: 0.04,
      roughness: 0.58,
    }),
    bakelite: new THREE.MeshStandardMaterial({
      color: 0x8f3a1e,
      metalness: 0.08,
      roughness: 0.42,
    }),
    olive: new THREE.MeshStandardMaterial({
      color: 0x4b5c3e,
      metalness: 0.12,
      roughness: 0.62,
      map: polymerTex,
    }),
    tan: new THREE.MeshStandardMaterial({
      color: 0xa48e6a,
      metalness: 0.12,
      roughness: 0.6,
      map: polymerTex,
    }),
    polymer: new THREE.MeshStandardMaterial({
      color: 0x202328,
      metalness: 0.12,
      roughness: 0.68,
      map: polymerTex,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xd9a848,
      metalness: 0.94,
      roughness: 0.2,
    }),
    shellRed: new THREE.MeshStandardMaterial({
      color: 0xbe2424,
      metalness: 0.12,
      roughness: 0.42,
    }),
    opticGlass: new THREE.MeshPhysicalMaterial({
      color: 0x2b95d6,
      metalness: 0.1,
      roughness: 0.04,
      transparent: true,
      opacity: 0.68,
      clearcoat: 1.0,
    }),
    tritiumGreen: new THREE.MeshBasicMaterial({ color: 0x22c55e }),
    redDot: new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    boreBlack: new THREE.MeshBasicMaterial({ color: 0x040507 }),
    glove: new THREE.MeshStandardMaterial({
      color: 0x23272e,
      metalness: 0.1,
      roughness: 0.8,
      map: polymerTex,
    }),
    knuckle: new THREE.MeshStandardMaterial({
      color: 0x3b414c,
      metalness: 0.35,
      roughness: 0.46,
    }),
    skin: new THREE.MeshStandardMaterial({
      color: 0xcfa07e,
      metalness: 0.0,
      roughness: 0.78,
    }),
    sleeve: new THREE.MeshStandardMaterial({
      color: 0x343d33,
      metalness: 0.0,
      roughness: 0.92,
    }),
  };
}

function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addCyl(
  parent: THREE.Group,
  rt: number,
  rb: number,
  len: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = Math.PI / 2,
  ry = 0,
  rz = 0,
  seg = 12
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, seg), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function createGlovedHand(mats: WeaponMats): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 0.068, 0.052, 0.092, mats.glove, 0, 0, 0);
  addBox(g, 0.066, 0.017, 0.032, mats.knuckle, 0, 0.024, -0.02);
  // 4 curled fingers
  for (let i = 0; i < 4; i++) {
    const fx = -0.022 + i * 0.0145;
    addBox(g, 0.012, 0.028, 0.032, mats.glove, fx, -0.02, -0.044, 0.48);
  }
  addBox(g, 0.058, 0.046, 0.036, mats.skin, 0, -0.004, 0.06);
  addBox(g, 0.072, 0.062, 0.028, mats.knuckle, 0.002, -0.005, 0.088);
  addBox(g, 0.084, 0.074, 0.27, mats.sleeve, 0.008, -0.01, 0.22, 0.07);
  return g;
}

function addBore(parent: THREE.Group, r: number, y: number, z: number, mats: WeaponMats): void {
  const b = new THREE.Mesh(new THREE.CircleGeometry(r, 10), mats.boreBlack);
  b.position.set(0, y, z);
  b.rotation.y = Math.PI;
  parent.add(b);
}

function addPicatinnyRail(
  parent: THREE.Group,
  mats: WeaponMats,
  y: number,
  zStart: number,
  length: number,
  teeth = 7
): void {
  addBox(parent, 0.024, 0.01, length, mats.steelDark, 0, y, zStart - length * 0.5);
  for (let i = 0; i < teeth; i++) {
    addBox(
      parent,
      0.03,
      0.007,
      0.012,
      mats.accent,
      0,
      y + 0.006,
      zStart - (i + 0.5) * (length / teeth)
    );
  }
}

function addCurvedAKMag(parent: THREE.Group, mat: THREE.Material, y: number, z: number, segs = 5): void {
  for (let i = 0; i < segs; i++) {
    const t = i / (segs - 1);
    const rot = -0.14 - t * 0.42;
    const my = y - i * 0.044;
    const mz = z - Math.pow(i, 1.45) * 0.012;
    addBox(parent, 0.034, 0.052, 0.06, mat, 0, my, mz, rot);
  }
}

function addSniperScope(
  parent: THREE.Group,
  mats: WeaponMats,
  y: number,
  z: number,
  scale = 1.0
): void {
  // Twin scope rings
  addBox(parent, 0.036 * scale, 0.044 * scale, 0.026 * scale, mats.steelDark, 0, y - 0.018 * scale, z - 0.06 * scale);
  addBox(parent, 0.036 * scale, 0.044 * scale, 0.026 * scale, mats.steelDark, 0, y - 0.018 * scale, z + 0.06 * scale);
  // Main tube
  addCyl(parent, 0.022 * scale, 0.022 * scale, 0.34 * scale, mats.steelDark, 0, y + 0.014 * scale, z);
  // Flared objective bell (front)
  addCyl(parent, 0.038 * scale, 0.023 * scale, 0.095 * scale, mats.steelDark, 0, y + 0.014 * scale, z - 0.21 * scale);
  // Ocular bell (rear)
  addCyl(parent, 0.023 * scale, 0.031 * scale, 0.075 * scale, mats.steelDark, 0, y + 0.014 * scale, z + 0.19 * scale);
  // Windage & elevation turrets
  addCyl(parent, 0.012 * scale, 0.012 * scale, 0.024 * scale, mats.accent, 0, y + 0.044 * scale, z, 0, 0, 0, 10);
  addCyl(parent, 0.011 * scale, 0.011 * scale, 0.022 * scale, mats.accent, 0.028 * scale, y + 0.014 * scale, z, 0, 0, Math.PI / 2, 10);
  // Reflective sapphire lens
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.032 * scale, 18), mats.opticGlass);
  lens.position.set(0, y + 0.014 * scale, z - 0.258 * scale);
  lens.rotation.y = Math.PI;
  parent.add(lens);
}

function addRedDot(parent: THREE.Group, mats: WeaponMats, y: number, z: number): void {
  addBox(parent, 0.042, 0.008, 0.064, mats.steelDark, 0, y, z);
  addBox(parent, 0.006, 0.034, 0.052, mats.steelDark, -0.019, y + 0.018, z);
  addBox(parent, 0.006, 0.034, 0.052, mats.steelDark, 0.019, y + 0.018, z);
  addBox(parent, 0.042, 0.006, 0.048, mats.steelDark, 0, y + 0.036, z);
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.026), mats.opticGlass);
  lens.position.set(0, y + 0.018, z - 0.016);
  parent.add(lens);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 8, 8), mats.redDot);
  dot.position.set(0, y + 0.019, z - 0.01);
  parent.add(dot);
}

// ─── ICONIC AK-47 / GALIL ────────────────────────────────────────
function buildAKStyle(gun: THREE.Group, w: WeaponDef, mats: WeaponMats): number {
  const isGalil = w.id === 'galil_ar';
  // Stamped steel receiver + ribbed top dust cover
  addBox(gun, 0.052, 0.072, 0.34, mats.steelDark, 0, 0.005, -0.14);
  addBox(gun, 0.048, 0.026, 0.31, mats.primary, 0, 0.046, -0.13);
  for (let i = 0; i < 4; i++) {
    addBox(gun, 0.05, 0.006, 0.012, mats.steelDark, 0, 0.06, -0.04 - i * 0.055);
  }
  // Ejection port brass bolt carrier & charging handle
  addBox(gun, 0.008, 0.02, 0.075, mats.steelBright, 0.028, 0.032, -0.11);
  addCyl(gun, 0.007, 0.007, 0.035, mats.steelBright, 0.042, 0.032, -0.14, 0, 0, Math.PI / 2);

  // Iconic laminated birch wood lower & upper handguard (or tactical polymer for Galil)
  const hgMat = isGalil ? mats.olive : mats.wood;
  addBox(gun, 0.054, 0.048, 0.22, hgMat, 0, 0.002, -0.41);
  addBox(gun, 0.044, 0.034, 0.16, hgMat, 0, 0.042, -0.39);
  // Handguard vent slots
  addBox(gun, 0.058, 0.01, 0.08, mats.boreBlack, 0, 0.024, -0.41);

  // Elevated gas tube & exposed barrel
  addCyl(gun, 0.0095, 0.0095, 0.28, mats.steelDark, 0, 0.046, -0.52);
  addCyl(gun, 0.011, 0.011, 0.48, mats.steelDark, 0, 0.015, -0.55);

  // Tall hooded triangular AK front sight post
  addBox(gun, 0.014, 0.048, 0.02, mats.steelDark, 0, 0.048, -0.73);
  addBox(gun, 0.024, 0.008, 0.018, mats.steelDark, 0, 0.07, -0.73);

  // Iconic slanted AK muzzle compensator
  addCyl(gun, 0.014, 0.014, 0.055, mats.steelDark, 0, 0.015, -0.81, Math.PI / 2 + 0.18);
  addBore(gun, 0.009, 0.015, -0.84, mats);

  // Signature 5-segment curved banana magazine (bakelite/steel)
  addCurvedAKMag(gun, isGalil ? mats.steelDark : mats.bakelite, -0.056, -0.22, 5);

  // Angled wooden/polymer pistol grip + trigger guard
  addBox(gun, 0.038, 0.13, 0.056, isGalil ? mats.polymer : mats.wood, 0, -0.085, 0.042, 0.34);
  addBox(gun, 0.018, 0.008, 0.068, mats.steelDark, 0, -0.055, -0.028);
  addBox(gun, 0.007, 0.028, 0.01, mats.steelBright, 0, -0.036, -0.02, 0.25);

  // Tapered iconic wooden AK stock (or folding skeleton stock for Galil)
  if (isGalil) {
    addBox(gun, 0.02, 0.014, 0.24, mats.steelDark, 0, 0.025, 0.16);
    addBox(gun, 0.02, 0.014, 0.24, mats.steelDark, 0, -0.035, 0.16, 0.12);
    addBox(gun, 0.038, 0.11, 0.028, mats.polymer, 0, -0.01, 0.28);
  } else {
    addBox(gun, 0.042, 0.068, 0.27, mats.wood, 0, -0.018, 0.16, 0.14);
    addBox(gun, 0.044, 0.115, 0.024, mats.steelDark, 0, -0.038, 0.3);
  }

  return -0.84;
}

// ─── ICONIC AR-15: M4A4 / M4A1-S ─────────────────────────────────
function buildM4Style(gun: THREE.Group, w: WeaponDef, mats: WeaponMats): number {
  const isSilenced = Boolean(w.suppressed);
  // Lower + Flat-top upper receiver with brass deflector
  addBox(gun, 0.052, 0.054, 0.3, mats.primary, 0, -0.004, -0.14);
  addBox(gun, 0.056, 0.046, 0.29, mats.steelDark, 0, 0.034, -0.13);
  addBox(gun, 0.018, 0.022, 0.026, mats.steelDark, 0.034, 0.028, -0.08); // brass deflector
  addCyl(gun, 0.009, 0.009, 0.032, mats.steelDark, 0.032, 0.022, -0.04); // forward assist
  addPicatinnyRail(gun, mats, 0.062, 0.01, 0.28, 7);

  // Handguard: M4A1-S round ribbed sleeve vs M4A4 quad-rail + vertical grip
  if (isSilenced) {
    addCyl(gun, 0.028, 0.028, 0.31, mats.polymer, 0, 0.022, -0.43);
    for (let i = 0; i < 6; i++) {
      addCyl(gun, 0.03, 0.03, 0.012, mats.steelDark, 0, 0.022, -0.3 - i * 0.048);
    }
  } else {
    addBox(gun, 0.058, 0.058, 0.27, mats.secondary, 0, 0.02, -0.41);
    addPicatinnyRail(gun, mats, 0.055, -0.29, 0.24, 6);
    addBox(gun, 0.028, 0.092, 0.032, mats.polymer, 0, -0.052, -0.44); // vertical foregrip
  }

  // Barrel & Iconic A2 Triangle Front Sight Tower
  addCyl(gun, 0.011, 0.011, 0.44, mats.steelDark, 0, 0.024, -0.56);
  addBox(gun, 0.014, 0.068, 0.028, mats.steelDark, 0, 0.055, -0.62);
  addBox(gun, 0.018, 0.01, 0.022, mats.tritiumGreen, 0, 0.088, -0.62);

  let muzzleZ = -0.81;
  if (isSilenced) {
    // Iconic long matte cylindrical M4A1-S suppressor
    addCyl(gun, 0.023, 0.023, 0.32, mats.steelDark, 0, 0.024, -0.82);
    addCyl(gun, 0.025, 0.025, 0.018, mats.accent, 0, 0.024, -0.68);
    addCyl(gun, 0.025, 0.025, 0.014, mats.accent, 0, 0.024, -0.96);
    muzzleZ = -0.98;
  } else {
    // Birdcage flash hider
    addCyl(gun, 0.0145, 0.0145, 0.068, mats.steelDark, 0, 0.024, -0.79);
  }
  addBore(gun, isSilenced ? 0.014 : 0.009, 0.024, muzzleZ, mats);

  // Straight STANAG 30-rd magazine with steel ribs
  addBox(gun, 0.032, 0.165, 0.058, mats.steelDark, 0, -0.1, -0.22, -0.09);
  addBox(gun, 0.035, 0.012, 0.06, mats.accent, 0, -0.135, -0.223, -0.09);

  // Pistol grip + Buffer tube + Collapsible Crane Stock
  addBox(gun, 0.038, 0.13, 0.054, mats.polymer, 0, -0.082, 0.03, 0.28);
  addBox(gun, 0.018, 0.008, 0.062, mats.steelDark, 0, -0.052, -0.03);
  addCyl(gun, 0.018, 0.018, 0.22, mats.steelDark, 0, 0.026, 0.12);
  addBox(gun, 0.044, 0.115, 0.14, mats.polymer, 0, -0.008, 0.25);
  addBox(gun, 0.048, 0.125, 0.02, mats.steelDark, 0, -0.01, 0.325);

  if (w.hasScope === 'reddot') addRedDot(gun, mats, 0.068, -0.12);
  return muzzleZ;
}

// ─── BULLPUP RIFLES: AUG / FAMAS / SG 553 ────────────────────────
function buildBullpupOrSG(gun: THREE.Group, w: WeaponDef, mats: WeaponMats): number {
  if (w.id === 'famas') {
    // Iconic French FAMAS giant carry-handle arch!
    addBox(gun, 0.052, 0.098, 0.56, mats.primary, 0, 0.002, -0.02);
    // Arch pillars & flat bridge handle
    addBox(gun, 0.036, 0.085, 0.035, mats.polymer, 0, 0.09, -0.25);
    addBox(gun, 0.036, 0.085, 0.035, mats.polymer, 0, 0.09, 0.13);
    addBox(gun, 0.036, 0.024, 0.42, mats.polymer, 0, 0.134, -0.06);
    addCyl(gun, 0.01, 0.01, 0.34, mats.steelDark, 0, 0.028, -0.44);
    addBore(gun, 0.008, 0.028, -0.61, mats);
    // Rear straight mag (bullpup!)
    addBox(gun, 0.032, 0.15, 0.052, mats.steelDark, 0, -0.1, 0.14);
    addBox(gun, 0.038, 0.125, 0.05, mats.polymer, 0, -0.09, -0.09, 0.2);
    addBox(gun, 0.054, 0.13, 0.03, mats.steelDark, 0, -0.008, 0.27);
    return -0.61;
  }

  if (w.id === 'aug') {
    // Steyr AUG iconic olive molded bullpup + angled integral foregrip + raised scope
    addBox(gun, 0.054, 0.11, 0.52, mats.olive, 0, -0.004, 0.0);
    addBox(gun, 0.044, 0.048, 0.26, mats.steelDark, 0, 0.058, -0.12);
    addCyl(gun, 0.012, 0.012, 0.42, mats.steelDark, 0, 0.034, -0.44);
    addCyl(gun, 0.016, 0.016, 0.06, mats.steelDark, 0, 0.034, -0.66);
    addBore(gun, 0.009, 0.034, -0.69, mats);
    // Angled built-in forward grip
    addBox(gun, 0.03, 0.11, 0.038, mats.polymer, 0, -0.072, -0.26, -0.35);
    // Rear waffle curved translucent mag
    addCurvedAKMag(gun, mats.tan, -0.06, 0.15, 4);
    // Signature raised integrated tubular Swarovski optic
    addSniperScope(gun, mats, 0.098, -0.1, 0.65);
    addBox(gun, 0.042, 0.13, 0.032, mats.polymer, 0, -0.005, 0.275);
    return -0.69;
  }

  // SG 553
  addBox(gun, 0.054, 0.092, 0.34, mats.primary, 0, 0.008, -0.14);
  addBox(gun, 0.056, 0.062, 0.28, mats.tan, 0, 0.004, -0.43);
  addCyl(gun, 0.011, 0.011, 0.44, mats.steelDark, 0, 0.022, -0.58);
  addBore(gun, 0.009, 0.022, -0.8, mats);
  addCurvedAKMag(gun, mats.polymer, -0.06, -0.22, 4);
  addSniperScope(gun, mats, 0.088, -0.12, 0.62);
  addBox(gun, 0.038, 0.128, 0.054, mats.tan, 0, -0.085, 0.035, 0.26);
  addBox(gun, 0.042, 0.098, 0.24, mats.polymer, 0, -0.005, 0.16);
  return -0.8;
}

// ─── ICONIC SNIPERS: AWP / SSG 08 / SCAR-20 / G3SG1 ──────────────
function buildSniperStyle(gun: THREE.Group, w: WeaponDef, mats: WeaponMats): number {
  const isAWP = w.id === 'awp';
  const isSCAR = w.id === 'scar_20';
  const isScout = w.id === 'ssg_08';

  const chassisMat = isAWP ? mats.olive : isSCAR ? mats.tan : isScout ? mats.accent : mats.steelDark;

  if (isAWP) {
    // Iconic Accuracy International OD-green thumbhole chassis stock!
    addBox(gun, 0.054, 0.084, 0.56, chassisMat, 0, -0.005, -0.22);
    // Steel action receiver + bolt handle knob
    addBox(gun, 0.048, 0.048, 0.28, mats.steelDark, 0, 0.048, -0.09);
    addCyl(gun, 0.008, 0.008, 0.048, mats.steelBright, 0.036, 0.04, -0.02, 0, 0, Math.PI / 2 - 0.5);
    const boltBall = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), mats.steelBright);
    boltBall.position.set(0.06, 0.025, -0.02);
    gun.add(boltBall);

    // Thumbhole stock cutout geometry (top bridge + bottom rail + buttpad)
    addBox(gun, 0.044, 0.036, 0.28, chassisMat, 0, 0.028, 0.18);
    addBox(gun, 0.042, 0.026, 0.24, chassisMat, 0, -0.068, 0.18);
    addBox(gun, 0.048, 0.125, 0.045, chassisMat, 0, -0.02, 0.31);
    addBox(gun, 0.052, 0.132, 0.024, mats.polymer, 0, -0.02, 0.34);
    addBox(gun, 0.046, 0.024, 0.12, mats.polymer, 0, 0.056, 0.24); // cheek riser

    // Long heavy fluted barrel + giant box muzzle brake
    addCyl(gun, 0.015, 0.017, 0.78, mats.steelDark, 0, 0.042, -0.78);
    addBox(gun, 0.042, 0.036, 0.088, mats.steelDark, 0, 0.042, -1.18);
    addBore(gun, 0.012, 0.042, -1.23, mats);

    // Oversized Leupold sniper scope
    addSniperScope(gun, mats, 0.112, -0.14, 1.15);
    // Boxy 5-round mag
    addBox(gun, 0.042, 0.09, 0.088, mats.polymer, 0, -0.08, -0.2);
    // Folded front bipod legs
    addCyl(gun, 0.008, 0.008, 0.26, mats.steelDark, -0.034, -0.04, -0.66, Math.PI / 2 - 0.08);
    addCyl(gun, 0.008, 0.008, 0.26, mats.steelDark, 0.034, -0.04, -0.66, Math.PI / 2 - 0.08);
    return -1.23;
  }

  // SSG 08 Scout / SCAR-20 / G3SG1
  addBox(gun, 0.05, 0.072, 0.5, chassisMat, 0, 0.0, -0.18);
  addBox(gun, 0.046, 0.042, 0.26, mats.steelDark, 0, 0.044, -0.1);
  addPicatinnyRail(gun, mats, 0.068, 0.02, 0.36, 8);
  addCyl(gun, 0.013, 0.014, isScout ? 0.66 : 0.6, mats.steelDark, 0, 0.036, -0.68);
  const mz = isScout ? -1.03 : -0.99;
  addBox(gun, 0.032, 0.028, 0.062, mats.steelDark, 0, 0.036, mz + 0.02);
  addBore(gun, 0.01, 0.036, mz, mats);
  addSniperScope(gun, mats, 0.106, -0.12, 1.0);
  addBox(gun, 0.036, 0.118, 0.058, mats.steelDark, 0, -0.086, -0.2);
  addBox(gun, 0.038, 0.125, 0.05, mats.polymer, 0, -0.082, 0.03, 0.28);
  addBox(gun, 0.044, isSCAR ? 0.11 : 0.082, 0.26, chassisMat, 0, -0.012, 0.18);
  addBox(gun, 0.048, 0.12, 0.024, mats.polymer, 0, -0.014, 0.315);
  return mz;
}

// ─── PISTOLS: DEAGLE / USP-S / GLOCK / P250 / FIVE-SEVEN / DUALIES ─
function buildPistolSingle(gun: THREE.Group, w: WeaponDef, mats: WeaponMats): number {
  const isDeagle = w.id === 'desert_eagle';
  const isUSPS = w.id === 'usp_s';
  const s = isDeagle ? 1.24 : 1.0;

  // Lower polymer/steel frame
  addBox(gun, 0.042 * s, 0.034 * s, 0.22 * s, isDeagle ? mats.steelBright : mats.polymer, 0, -0.008, -0.07 * s);
  // Iconic heavy reciprocating slide (sloped triangular barrel feel on Desert Eagle!)
  if (isDeagle) {
    addBox(gun, 0.052, 0.048, 0.29, mats.steelBright, 0, 0.034, -0.095);
    addBox(gun, 0.034, 0.018, 0.28, mats.steelBright, 0, 0.06, -0.098);
    // Side vent grooves on Deagle barrel
    addBox(gun, 0.056, 0.008, 0.11, mats.steelDark, 0, 0.034, -0.17);
  } else {
    addBox(gun, 0.044, 0.042, 0.23, mats.primary, 0, 0.026, -0.072);
    // Crisp slide serrations
    for (let i = 0; i < 4; i++) {
      addBox(gun, 0.048, 0.028, 0.005, mats.steelDark, 0, 0.026, 0.025 - i * 0.013);
    }
  }

  // Exposed rear hammer on Deagle/USP-S/Berettas
  if (isDeagle || isUSPS || w.id === 'dual_berettas') {
    addBox(gun, 0.014, 0.024, 0.016, mats.steelDark, 0, 0.048, 0.048, -0.5);
  }

  // Glowing 3-dot tritium iron sights
  addBox(gun, 0.008, 0.014, 0.01, mats.steelDark, 0, 0.052 * s, -0.17 * s);
  addBox(gun, 0.005, 0.005, 0.005, mats.tritiumGreen, 0, 0.058 * s, -0.165 * s);
  addBox(gun, 0.005, 0.005, 0.005, mats.tritiumGreen, -0.011, 0.052 * s, 0.032);
  addBox(gun, 0.005, 0.005, 0.005, mats.tritiumGreen, 0.011, 0.052 * s, 0.032);

  // Trigger guard & ergonomic angled grip
  addBox(gun, 0.018, 0.008, 0.068, mats.polymer, 0, -0.044, -0.046);
  addBox(gun, 0.007, 0.026, 0.008, mats.steelDark, 0, -0.028, -0.036, 0.25);
  addBox(
    gun,
    0.04 * s,
    0.135 * s,
    0.058 * s,
    w.id === 'dual_berettas' ? mats.wood : mats.polymer,
    0,
    -0.072 * s,
    0.026,
    0.3
  );

  // Optional thick matte USP-S suppressor
  let muzzleZ = isDeagle ? -0.24 : -0.19;
  if (isUSPS) {
    addCyl(gun, 0.021, 0.021, 0.28, mats.steelDark, 0, 0.026, -0.32);
    addCyl(gun, 0.023, 0.023, 0.015, mats.accent, 0, 0.026, -0.195);
    addCyl(gun, 0.023, 0.023, 0.014, mats.accent, 0, 0.026, -0.445);
    muzzleZ = -0.46;
  }
  addBore(gun, isUSPS ? 0.012 : isDeagle ? 0.012 : 0.008, 0.028 * s, muzzleZ, mats);
  return muzzleZ;
}

// ─── SMGS: P90 / PP-BIZON / MP5-SD / MAC-10 / MP9 / UMP-45 ───────
function buildSMGStyle(gun: THREE.Group, w: WeaponDef, mats: WeaponMats): number {
  if (w.id === 'p90') {
    // Unmistakable futuristic P90 thumbhole bullpup with horizontal top mag!
    addBox(gun, 0.06, 0.12, 0.44, mats.primary, 0, 0.0, -0.04);
    addBox(gun, 0.056, 0.04, 0.2, mats.polymer, 0, -0.072, -0.14); // front handguard curve
    // Top translucent horizontal 50-rd magazine with visible brass rounds
    const topMagMat = new THREE.MeshPhysicalMaterial({
      color: 0x8a7248,
      roughness: 0.22,
      transparent: true,
      opacity: 0.72,
    });
    addBox(gun, 0.052, 0.032, 0.34, topMagMat, 0, 0.074, -0.03);
    for (let i = 0; i < 8; i++) {
      addCyl(gun, 0.0055, 0.0055, 0.044, mats.brass, 0, 0.074, 0.1 - i * 0.034, 0, 0, Math.PI / 2, 6);
    }
    // Integrated tall ring reflex optic
    addBox(gun, 0.038, 0.054, 0.09, mats.steelDark, 0, 0.105, -0.2);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 6), mats.redDot);
    dot.position.set(0, 0.108, -0.2);
    gun.add(dot);
    addCyl(gun, 0.013, 0.013, 0.16, mats.steelDark, 0, 0.02, -0.32);
    addBore(gun, 0.009, 0.02, -0.4, mats);
    return -0.4;
  }

  if (w.id === 'pp_bizon') {
    // Signature under-barrel ribbed cylindrical helical 64-rd drum!
    addBox(gun, 0.052, 0.074, 0.34, mats.primary, 0, 0.018, -0.12);
    addCyl(gun, 0.011, 0.011, 0.34, mats.steelDark, 0, 0.03, -0.42);
    // Helical drum cylinder
    addCyl(gun, 0.042, 0.042, 0.28, mats.steelDark, 0, -0.032, -0.36);
    for (let i = 0; i < 5; i++) {
      addCyl(gun, 0.044, 0.044, 0.01, mats.accent, 0, -0.032, -0.24 - i * 0.055);
    }
    addBore(gun, 0.009, 0.03, -0.59, mats);
    addBox(gun, 0.038, 0.125, 0.052, mats.polymer, 0, -0.076, 0.03, 0.26);
    addBox(gun, 0.024, 0.016, 0.22, mats.steelDark, 0, 0.028, 0.16);
    addBox(gun, 0.042, 0.105, 0.026, mats.polymer, 0, -0.004, 0.27);
    return -0.59;
  }

  if (w.id === 'mp5_sd') {
    // Iconic MP5-SD: thick ribbed integral suppressor + curved banana mag + circular sight hood
    addBox(gun, 0.05, 0.082, 0.34, mats.primary, 0, 0.016, -0.12);
    addCyl(gun, 0.027, 0.027, 0.36, mats.polymer, 0, 0.018, -0.46);
    for (let i = 0; i < 7; i++) {
      addCyl(gun, 0.029, 0.029, 0.01, mats.steelDark, 0, 0.018, -0.3 - i * 0.048);
    }
    addCurvedAKMag(gun, mats.steelDark, -0.05, -0.22, 4);
    addBox(gun, 0.038, 0.125, 0.054, mats.polymer, 0, -0.082, 0.03, 0.26);
    addBox(gun, 0.036, 0.082, 0.22, mats.polymer, 0, 0.0, 0.16);
    addRedDot(gun, mats, 0.062, -0.1);
    addBore(gun, 0.014, 0.018, -0.64, mats);
    return -0.64;
  }

  // MAC-10 / MP9 / UMP-45
  const isMac = w.id === 'mac_10';
  addBox(gun, isMac ? 0.062 : 0.054, isMac ? 0.088 : 0.096, isMac ? 0.28 : 0.38, mats.primary, 0, 0.016, -0.14);
  addCyl(gun, 0.012, 0.012, isMac ? 0.18 : 0.26, mats.steelDark, 0, 0.024, isMac ? -0.36 : -0.44);
  addBox(gun, 0.034, 0.165, 0.048, mats.steelDark, 0, -0.105, isMac ? 0.02 : -0.21);
  if (!isMac) {
    addBox(gun, 0.038, 0.125, 0.052, mats.polymer, 0, -0.085, 0.03, 0.26);
    addBox(gun, 0.036, 0.082, 0.2, mats.polymer, 0, 0.005, 0.16);
    addRedDot(gun, mats, 0.066, -0.12);
  } else {
    // Sliding wire stock on MAC-10
    addBox(gun, 0.01, 0.01, 0.18, mats.steelBright, -0.024, 0.016, 0.09);
    addBox(gun, 0.01, 0.01, 0.18, mats.steelBright, 0.024, 0.016, 0.09);
    addBox(gun, 0.062, 0.075, 0.012, mats.steelBright, 0, -0.01, 0.18);
  }
  const mz = isMac ? -0.45 : -0.57;
  addBore(gun, 0.009, 0.024, mz, mats);
  return mz;
}

// ─── SHOTGUNS: NOVA / XM1014 / MAG-7 ─────────────────────────────
function buildShotgunStyle(gun: THREE.Group, w: WeaponDef, mats: WeaponMats): number {
  const isMag7 = w.id === 'mag_7';
  const isNova = w.id === 'nova';

  if (isMag7) {
    // Chunky bullpup yellow-accented box shotgun
    addBox(gun, 0.062, 0.125, 0.42, mats.primary, 0, 0.01, -0.16);
    addBox(gun, 0.066, 0.02, 0.24, mats.accent, 0, 0.048, -0.2);
    addBox(gun, 0.052, 0.064, 0.18, mats.steelDark, 0, 0.028, -0.42);
    addBox(gun, 0.046, 0.145, 0.072, mats.steelDark, 0, -0.092, 0.01, 0.22);
    addBox(gun, 0.048, 0.11, 0.03, mats.polymer, 0, -0.004, 0.065);
    addBore(gun, 0.018, 0.028, -0.51, mats);
    return -0.51;
  }

  // Nova / XM1014 classic long barrel + under-tube + side red shotgun shell saddle!
  addBox(gun, 0.054, 0.088, 0.34, mats.primary, 0, 0.012, -0.13);
  addCyl(gun, 0.018, 0.018, 0.62, mats.steelDark, 0, 0.036, -0.58); // Heavy 12-gauge barrel
  addCyl(gun, 0.015, 0.015, 0.56, mats.steelDark, 0, -0.006, -0.54); // Tubular magazine
  // Ribbed pump forend
  addBox(gun, 0.058, 0.054, 0.22, isNova ? mats.wood : mats.polymer, 0, -0.008, -0.5);
  // Iconic side shell saddle holding 4 red brass-rimmed 12-gauge shells!
  for (let i = 0; i < 4; i++) {
    addCyl(gun, 0.01, 0.01, 0.068, mats.shellRed, -0.034, 0.012, -0.05 - i * 0.03, Math.PI / 2);
    addCyl(gun, 0.0105, 0.0105, 0.016, mats.brass, -0.034, 0.012, -0.02 - i * 0.03, Math.PI / 2);
  }
  addBox(gun, 0.042, 0.115, 0.26, isNova ? mats.wood : mats.polymer, 0, -0.022, 0.16, 0.18);
  addBox(gun, 0.046, 0.128, 0.024, mats.polymer, 0, -0.042, 0.295);
  if (w.hasScope === 'reddot') addRedDot(gun, mats, 0.062, -0.11);
  addBore(gun, 0.015, 0.036, -0.89, mats);
  return -0.89;
}

// ─── LMGS: M249 SAW / NEGEV ──────────────────────────────────────
function buildLMGStyle(gun: THREE.Group, w: WeaponDef, mats: WeaponMats): number {
  const isNegev = w.id === 'negev';
  // Big hinged feed-tray receiver + top carry handle
  addBox(gun, 0.072, 0.112, 0.42, mats.primary, 0, 0.018, -0.14);
  addBox(gun, 0.076, 0.026, 0.22, mats.steelDark, 0, 0.082, -0.14); // feed tray cover
  // Perforated barrel heat shield shroud
  addBox(gun, 0.068, 0.076, 0.34, mats.steelDark, 0, 0.02, -0.49);
  for (let i = 0; i < 4; i++) {
    addBox(gun, 0.072, 0.016, 0.028, mats.boreBlack, 0, 0.024, -0.37 - i * 0.075);
  }
  addCyl(gun, 0.014, 0.014, 0.52, mats.steelDark, 0, 0.028, -0.68);
  addBox(gun, 0.024, 0.04, 0.032, mats.steelDark, 0, 0.068, -0.84);
  // Giant ammo box drum underneath
  addBox(gun, 0.125, 0.138, 0.155, isNegev ? mats.tan : mats.olive, -0.02, -0.098, -0.18);
  // Dangling curved 5.56 brass cartridge belt!
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    addCyl(
      gun,
      0.0068,
      0.0068,
      0.056,
      mats.brass,
      -0.048 - Math.sin(t * Math.PI) * 0.034,
      0.03 - t * 0.095,
      -0.18,
      Math.PI / 2,
      0,
      0,
      8
    );
  }
  // Folded front bipod & beefy stock
  addCyl(gun, 0.008, 0.008, 0.24, mats.steelDark, -0.038, -0.04, -0.58);
  addCyl(gun, 0.008, 0.008, 0.24, mats.steelDark, 0.038, -0.04, -0.58);
  addBox(gun, 0.042, 0.13, 0.058, mats.polymer, 0, -0.092, 0.045, 0.26);
  addBox(gun, 0.048, 0.11, 0.25, mats.polymer, 0, -0.006, 0.18);
  addBore(gun, 0.011, 0.028, -0.94, mats);
  return -0.94;
}

export function buildWeaponViewModel(w: WeaponDef): {
  group: THREE.Group;
  muzzlePoint: THREE.Vector3;
} {
  const root = new THREE.Group();
  const mats = createMaterials(w);

  // ── KATANA SWORD ───────────────────────────────────────────────
  if (w.id === 'katana_sword') {
    addCyl(root, 0.017, 0.019, 0.3, mats.polymer, 0, -0.01, 0.12);
    for (let i = 0; i < 7; i++) {
      const wrap = new THREE.Mesh(
        new THREE.TorusGeometry(0.0195, 0.0042, 6, 12),
        i % 2 === 0 ? mats.brass : mats.steelDark
      );
      wrap.position.set(0, -0.01, -0.01 + i * 0.04);
      root.add(wrap);
    }
    addCyl(root, 0.022, 0.019, 0.034, mats.brass, 0, -0.01, 0.275);
    addCyl(root, 0.06, 0.06, 0.016, mats.brass, 0, -0.01, -0.04, Math.PI / 2, 0, 0, 20);
    addBox(root, 0.019, 0.045, 0.052, mats.brass, 0, 0.005, -0.07);

    const bladeEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 1.0,
      roughness: 0.05,
    });
    for (let s = 0; s < 6; s++) {
      const curveY = s * s * 0.0042;
      const tilt = s * 0.038;
      addBox(root, 0.009, 0.032, 0.15, mats.steelBright, 0, 0.006 + curveY, -0.15 - s * 0.135, tilt);
      addBox(root, 0.004, 0.012, 0.15, bladeEdgeMat, 0, -0.012 + curveY, -0.15 - s * 0.135, tilt);
    }
    const rh = createGlovedHand(mats);
    rh.position.set(0.01, -0.02, 0.08);
    root.add(rh);
    root.position.set(0.28, -0.25, -0.34);
    root.rotation.set(0.22, 0.28, -0.24);
    return { group: root, muzzlePoint: new THREE.Vector3(0.08, -0.08, -0.65) };
  }

  // ── KARAMBIT KNIFE ─────────────────────────────────────────────
  if (w.modelType === 'knife') {
    addBox(root, 0.026, 0.048, 0.135, mats.polymer, 0, 0, -0.02);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0085, 10, 22), mats.accent);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(0, -0.004, 0.068);
    root.add(ring);
    addBox(root, 0.008, 0.042, 0.13, mats.steelBright, 0, 0.016, -0.14, 0.28);
    addBox(root, 0.007, 0.026, 0.12, mats.accent, 0, 0.058, -0.225, 0.84);
    const rh = createGlovedHand(mats);
    rh.position.set(0.01, -0.018, 0.042);
    root.add(rh);
    root.position.set(0.24, -0.22, -0.34);
    root.rotation.set(0.18, 0.22, -0.32);
    return { group: root, muzzlePoint: new THREE.Vector3(0.1, -0.1, -0.5) };
  }

  // ── ZEUS X27 TASER ─────────────────────────────────────────────
  if (w.modelType === 'taser') {
    addBox(root, 0.06, 0.092, 0.22, mats.primary, 0, 0, -0.05);
    addBox(root, 0.065, 0.026, 0.16, mats.polymer, 0, -0.012, -0.04);
    const arcMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    addCyl(root, 0.006, 0.006, 0.065, arcMat, -0.016, 0.012, -0.185);
    addCyl(root, 0.006, 0.006, 0.065, arcMat, 0.016, 0.012, -0.185);
    addBox(root, 0.044, 0.128, 0.058, mats.polymer, 0, -0.075, 0.028, 0.24);
    const rh = createGlovedHand(mats);
    rh.position.set(0.012, -0.066, 0.075);
    root.add(rh);
    root.position.set(0.24, -0.22, -0.38);
    return { group: root, muzzlePoint: new THREE.Vector3(0, 0.012, -0.22) };
  }

  // ── DUAL BERETTAS ──────────────────────────────────────────────
  if (w.modelType === 'dual') {
    const rightG = new THREE.Group();
    buildPistolSingle(rightG, w, mats);
    rightG.position.set(0.18, 0, 0);
    const rh = createGlovedHand(mats);
    rh.position.set(0.006, -0.068, 0.072);
    rightG.add(rh);
    root.add(rightG);

    const leftG = new THREE.Group();
    buildPistolSingle(leftG, w, mats);
    leftG.position.set(-0.22, -0.01, 0.02);
    const lh = createGlovedHand(mats);
    lh.position.set(-0.006, -0.068, 0.072);
    leftG.add(lh);
    root.add(leftG);

    root.position.set(0.02, -0.22, -0.44);
    return { group: root, muzzlePoint: new THREE.Vector3(0, 0.018, -0.36) };
  }

  // ── BUILD ARCHETYPE-SPECIFIC CS WEAPON ─────────────────────────
  const gun = new THREE.Group();
  let muzzleZ = -0.78;
  let muzzleY = 0.024;
  let leftHandZ = -0.38;

  if (w.id === 'ak_47' || w.id === 'galil_ar') {
    muzzleZ = buildAKStyle(gun, w, mats);
    leftHandZ = -0.41;
  } else if (w.id === 'm4a4' || w.id === 'm4a1_s') {
    muzzleZ = buildM4Style(gun, w, mats);
    leftHandZ = -0.43;
  } else if (w.id === 'famas' || w.id === 'aug' || w.id === 'sg_553') {
    muzzleZ = buildBullpupOrSG(gun, w, mats);
    leftHandZ = w.id === 'aug' ? -0.26 : -0.34;
  } else if (w.modelType === 'sniper') {
    muzzleZ = buildSniperStyle(gun, w, mats);
    muzzleY = 0.04;
    leftHandZ = -0.46;
  } else if (w.modelType === 'pistol') {
    muzzleZ = buildPistolSingle(gun, w, mats);
    muzzleY = 0.028;
  } else if (w.modelType === 'smg' || w.modelType === 'p90' || w.modelType === 'bizon') {
    muzzleZ = buildSMGStyle(gun, w, mats);
    leftHandZ = w.id === 'p90' ? -0.18 : -0.32;
  } else if (w.modelType === 'shotgun') {
    muzzleZ = buildShotgunStyle(gun, w, mats);
    muzzleY = 0.036;
    leftHandZ = -0.48;
  } else if (w.modelType === 'lmg') {
    muzzleZ = buildLMGStyle(gun, w, mats);
    muzzleY = 0.028;
    leftHandZ = -0.46;
  } else {
    muzzleZ = buildM4Style(gun, w, mats);
  }

  root.add(gun);

  // Trigger hand (right)
  const rightHand = createGlovedHand(mats);
  rightHand.position.set(0.01, -0.072, w.modelType === 'pistol' ? 0.078 : 0.088);
  root.add(rightHand);

  // Support hand (left) tuned per weapon
  if (w.modelType !== 'pistol') {
    const leftHand = createGlovedHand(mats);
    leftHand.position.set(-0.048, -0.045, leftHandZ);
    leftHand.rotation.y = -0.38;
    leftHand.rotation.z = 0.24;
    root.add(leftHand);
  }

  const baseZ = w.modelType === 'pistol' ? -0.4 : -0.42;
  const baseX = w.modelType === 'pistol' ? 0.22 : 0.25;
  const baseY = w.modelType === 'pistol' ? -0.2 : -0.21;
  root.position.set(baseX, baseY, baseZ);

  return {
    group: root,
    muzzlePoint: new THREE.Vector3(0, muzzleY, muzzleZ),
  };
}
