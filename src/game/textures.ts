import * as THREE from 'three';

export interface ProceduralTextures {
  sandstone: THREE.CanvasTexture;
  sandstoneDark: THREE.CanvasTexture;
  floorTile: THREE.CanvasTexture;
  desertGround: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  crateMetal: THREE.CanvasTexture;
  wallRunPanel: THREE.CanvasTexture;
  siteMarkerA: THREE.CanvasTexture;
  siteMarkerB: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function addGrain(
  ctx: CanvasRenderingContext2D,
  size: number,
  amount: number,
  seed = 1
) {
  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < size * size * 0.18; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = rand() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${rand() * amount})`;
    ctx.fillRect(x, y, 2, 2);
  }
}

function finishTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer
): ProceduralTextures {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // 1. Sandstone Plaster Wall (Dust2-inspired warm sunlit limestone)
  const [cSand, gSand] = makeCanvas(512);
  gSand.fillStyle = '#d8c3a2';
  gSand.fillRect(0, 0, 512, 512);
  // Subtle masonry bands
  for (let y = 0; y < 512; y += 64) {
    gSand.fillStyle = y % 128 === 0 ? 'rgba(130,98,64,0.08)' : 'rgba(255,245,225,0.06)';
    gSand.fillRect(0, y, 512, 62);
    gSand.fillStyle = 'rgba(105,78,50,0.22)';
    gSand.fillRect(0, y + 62, 512, 2);
    const offset = (y / 64) % 2 === 0 ? 0 : 64;
    for (let x = offset; x < 512; x += 128) {
      gSand.fillRect(x, y, 2, 62);
    }
  }
  // Baseboard weathering
  const gradSand = gSand.createLinearGradient(0, 380, 0, 512);
  gradSand.addColorStop(0, 'rgba(90,68,45,0)');
  gradSand.addColorStop(1, 'rgba(90,68,45,0.28)');
  gSand.fillStyle = gradSand;
  gSand.fillRect(0, 380, 512, 132);
  addGrain(gSand, 512, 0.08, 11);
  const sandstone = finishTexture(cSand, 2, 1, maxAniso);

  // 2. Darker Architectural Concrete / Trim
  const [cDark, gDark] = makeCanvas(512);
  gDark.fillStyle = '#8b8378';
  gDark.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 128) {
    gDark.fillStyle = 'rgba(30,28,25,0.25)';
    gDark.fillRect(0, y, 512, 4);
    for (let x = 0; x < 512; x += 128) {
      gDark.fillRect(x, y, 3, 128);
      // Formwork tie holes
      gDark.fillStyle = 'rgba(25,22,20,0.35)';
      gDark.beginPath();
      gDark.arc(x + 20, y + 20, 4, 0, Math.PI * 2);
      gDark.arc(x + 108, y + 20, 4, 0, Math.PI * 2);
      gDark.arc(x + 20, y + 108, 4, 0, Math.PI * 2);
      gDark.arc(x + 108, y + 108, 4, 0, Math.PI * 2);
      gDark.fill();
    }
  }
  addGrain(gDark, 512, 0.09, 29);
  const sandstoneDark = finishTexture(cDark, 2, 1, maxAniso);

  // 3. Courtyard Flagstone Floor
  const [cFloor, gFloor] = makeCanvas(512);
  gFloor.fillStyle = '#c9b597';
  gFloor.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const shade = ((x * 7 + y * 13) % 24) - 12;
      gFloor.fillStyle = `rgb(${201 + shade}, ${181 + shade}, ${151 + shade})`;
      gFloor.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  gFloor.strokeStyle = 'rgba(85,68,48,0.32)';
  gFloor.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    gFloor.beginPath();
    gFloor.moveTo(i, 0);
    gFloor.lineTo(i, 512);
    gFloor.stroke();
    gFloor.beginPath();
    gFloor.moveTo(0, i);
    gFloor.lineTo(512, i);
    gFloor.stroke();
  }
  addGrain(gFloor, 512, 0.08, 41);
  const floorTile = finishTexture(cFloor, 18, 18, maxAniso);

  // 4. Outer Desert Ground
  const [cDesert, gDesert] = makeCanvas(512);
  gDesert.fillStyle = '#c7a47b';
  gDesert.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 16) {
    gDesert.fillStyle = `rgba(145,108,68,${0.05 + 0.04 * Math.sin(y * 0.08)})`;
    gDesert.fillRect(0, y, 512, 10);
  }
  addGrain(gDesert, 512, 0.1, 73);
  const desertGround = finishTexture(cDesert, 20, 20, maxAniso);

  // 5. Tactical Wooden Supply Crate
  const [cCrate, gCrate] = makeCanvas(256);
  gCrate.fillStyle = '#9c6f44';
  gCrate.fillRect(0, 0, 256, 256);
  // Horizontal planks
  for (let y = 0; y < 256; y += 32) {
    gCrate.fillStyle = y % 64 === 0 ? '#a8794b' : '#8f653d';
    gCrate.fillRect(0, y, 256, 30);
    gCrate.fillStyle = '#4e331b';
    gCrate.fillRect(0, y + 30, 256, 2);
  }
  // Diagonal brace & border frame
  gCrate.strokeStyle = '#6c4928';
  gCrate.lineWidth = 22;
  gCrate.strokeRect(11, 11, 234, 234);
  gCrate.lineWidth = 18;
  gCrate.beginPath();
  gCrate.moveTo(22, 22);
  gCrate.lineTo(234, 234);
  gCrate.stroke();
  addGrain(gCrate, 256, 0.07, 53);
  const crateWood = finishTexture(cCrate, 1, 1, maxAniso);

  // 6. Corrugated Shipping Container Steel
  const [cMetal, gMetal] = makeCanvas(256);
  gMetal.fillStyle = '#3b4e5c';
  gMetal.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 24) {
    gMetal.fillStyle = 'rgba(255,255,255,0.08)';
    gMetal.fillRect(x, 0, 8, 256);
    gMetal.fillStyle = 'rgba(0,0,0,0.22)';
    gMetal.fillRect(x + 12, 0, 8, 256);
  }
  gMetal.strokeStyle = '#25313b';
  gMetal.lineWidth = 14;
  gMetal.strokeRect(7, 7, 242, 242);
  addGrain(gMetal, 256, 0.06, 61);
  const crateMetal = finishTexture(cMetal, 1, 1, maxAniso);

  // 7. Wall-Run / Wall-Slide Panel (High-contrast slate + tactical amber chevrons)
  const [cWallRun, gWR] = makeCanvas(512);
  gWR.fillStyle = '#252c36';
  gWR.fillRect(0, 0, 512, 512);
  // Brushed horizontal grip ribs
  for (let y = 0; y < 512; y += 32) {
    gWR.fillStyle = y % 64 === 0 ? '#2c3440' : '#1f252e';
    gWR.fillRect(0, y, 512, 30);
    gWR.fillStyle = '#141920';
    gWR.fillRect(0, y + 30, 512, 2);
  }
  // Top and bottom amber safety stripes
  gWR.fillStyle = '#f59e0b';
  gWR.fillRect(0, 22, 512, 16);
  gWR.fillRect(0, 474, 512, 16);
  // Painted directional chevrons showing wall-slide grip
  gWR.strokeStyle = 'rgba(245,158,11,0.52)';
  gWR.lineWidth = 14;
  for (let x = -40; x < 560; x += 140) {
    gWR.beginPath();
    gWR.moveTo(x, 175);
    gWR.lineTo(x + 56, 256);
    gWR.lineTo(x, 337);
    gWR.stroke();
  }
  addGrain(gWR, 512, 0.06, 97);
  const wallRunPanel = finishTexture(cWallRun, 2, 1, maxAniso);

  // 8. Site Markers
  const makeSite = (letter: string, color: string) => {
    const [c, g] = makeCanvas(256);
    g.clearRect(0, 0, 256, 256);
    g.strokeStyle = color;
    g.lineWidth = 10;
    g.strokeRect(20, 20, 216, 216);
    g.fillStyle = color;
    g.font = 'bold 165px "Barlow Condensed", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(letter, 128, 134);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, maxAniso);
    return t;
  };
  const siteMarkerA = makeSite('A', 'rgba(220, 60, 45, 0.85)');
  const siteMarkerB = makeSite('B', 'rgba(220, 60, 45, 0.85)');

  // 9. Soft radial contact shadow
  const [cShadow, gSh] = makeCanvas(128);
  const rg = gSh.createRadialGradient(64, 64, 6, 64, 64, 60);
  rg.addColorStop(0, 'rgba(0,0,0,0.55)');
  rg.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  gSh.fillStyle = rg;
  gSh.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(cShadow);

  return {
    sandstone,
    sandstoneDark,
    floorTile,
    desertGround,
    crateWood,
    crateMetal,
    wallRunPanel,
    siteMarkerA,
    siteMarkerB,
    contactShadow,
    dispose: () => {
      sandstone.dispose();
      sandstoneDark.dispose();
      floorTile.dispose();
      desertGround.dispose();
      crateWood.dispose();
      crateMetal.dispose();
      wallRunPanel.dispose();
      siteMarkerA.dispose();
      siteMarkerB.dispose();
      contactShadow.dispose();
    },
  };
}
