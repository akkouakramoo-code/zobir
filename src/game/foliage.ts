import * as THREE from 'three';

export interface FoliageSystem {
  group: THREE.Group;
  setDetailMode: (mode: 'low' | 'high') => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export interface TreePlacement {
  x: number;
  z: number;
  height: number;
  yaw?: number;
}

export interface PlantPlacement {
  x: number;
  z: number;
  scale: number;
  yaw?: number;
}

export interface FoliageLayout {
  palms: TreePlacement[];
  olives: TreePlacement[];
  cypresses: TreePlacement[];
  bushes: PlantPlacement[];
  agaves: PlantPlacement[];
  grassTufts: PlantPlacement[];
  fallingLeafArea: number;
}

// ─── PROCEDURAL ALPHA-CUTOUT BOTANICAL TEXTURES ─────────────────

function createPalmFrondTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 512);

  // Tapered central woody midrib spine (bottom = trunk attachment, top = tip)
  const ribGrad = ctx.createLinearGradient(0, 512, 0, 0);
  ribGrad.addColorStop(0, '#6e6338');
  ribGrad.addColorStop(0.5, '#6a7d39');
  ribGrad.addColorStop(1, '#98a653');
  ctx.strokeStyle = ribGrad;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 512);
  ctx.lineTo(128, 12);
  ctx.stroke();

  // Individual serrated pinnate leaflets radiating cleanly along both sides
  const pairs = 34;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1); // 0 = base, 1 = tip
    const yBase = 485 - t * 455;
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const len = 18 + envelope * 102;
    const width = 4.2 + envelope * 5.2;

    for (const side of [-1, 1]) {
      const tipX = 128 + side * len * (0.94 + Math.sin(i * 1.7) * 0.05);
      const tipY = yBase - (16 + t * 34) + Math.cos(i * 2.1) * 5;
      const ctrlX = 128 + side * len * 0.56;
      const ctrlY = yBase - (10 + t * 18);

      const g = ctx.createLinearGradient(128, yBase, tipX, tipY);
      const hueShift = (i % 3) * 6;
      g.addColorStop(0, `rgb(${48 + hueShift}, ${88 + hueShift}, 34)`);
      g.addColorStop(0.65, `rgb(${68 + hueShift}, ${116 + hueShift}, 42)`);
      g.addColorStop(1, t > 0.72 ? '#a99e4e' : `rgb(${94 + hueShift}, ${134 + hueShift}, 52)`);

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(128, yBase + width * 0.55);
      ctx.quadraticCurveTo(ctrlX, ctrlY + width * 0.35, tipX, tipY);
      ctx.quadraticCurveTo(ctrlX, ctrlY - width * 0.7, 128, yBase - width * 0.55);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createLeafClusterTexture(
  palette: [string, string, string],
  denseCount = 92
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Subtle branching twig skeleton inside the cluster
  ctx.strokeStyle = '#534131';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 240);
  ctx.quadraticCurveTo(122, 165, 134, 78);
  ctx.moveTo(126, 175);
  ctx.lineTo(66, 118);
  ctx.moveTo(130, 155);
  ctx.lineTo(192, 102);
  ctx.stroke();

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < denseCount; i++) {
    const angle = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.62) * 102;
    const cx = 128 + Math.cos(angle) * rad;
    const cy = 128 + Math.sin(angle) * rad * 0.88;
    const rx = 11 + rand() * 14;
    const ry = 5.5 + rand() * 6.5;
    const rot = rand() * Math.PI * 2;

    // Top leaves slightly brighter (sunlit crown baking)
    const bright = (1 - cy / 256) * 0.6 + rand() * 0.4;
    const col = bright > 0.68 ? palette[2] : bright > 0.34 ? palette[1] : palette[0];

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-rx, 0);
    ctx.quadraticCurveTo(0, -ry * 1.45, rx, 0);
    ctx.quadraticCurveTo(0, ry * 1.45, -rx, 0);
    ctx.closePath();
    ctx.fill();

    // Fine leaf midrib highlight
    ctx.strokeStyle = 'rgba(220, 240, 165, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.75, 0);
    ctx.lineTo(rx * 0.75, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGrassTuftTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const blades = 26;
  for (let i = 0; i < blades; i++) {
    const t = i / (blades - 1);
    const bx = 26 + t * 204 + Math.sin(i * 4.3) * 8;
    const h = 115 + ((i * 37) % 120);
    const sway = (t - 0.5) * 78 + Math.sin(i * 2.9) * 26;
    const w = 6.5 + (i % 3) * 2.2;

    const g = ctx.createLinearGradient(bx, 256, bx + sway, 256 - h);
    g.addColorStop(0, '#364d24');
    g.addColorStop(0.5, i % 3 === 0 ? '#5c7a33' : '#4a6e2d');
    g.addColorStop(1, i % 4 === 0 ? '#b7aa55' : '#8ea848');

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.5, 256);
    ctx.quadraticCurveTo(bx + sway * 0.38 - w * 0.25, 256 - h * 0.55, bx + sway, 256 - h);
    ctx.quadraticCurveTo(bx + sway * 0.38 + w * 0.25, 256 - h * 0.55, bx + w * 0.5, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPalmBarkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6f5239';
  ctx.fillRect(0, 0, 128, 256);

  // Horizontal fibrous bark rings
  for (let y = 0; y < 256; y += 14) {
    ctx.fillStyle = y % 28 === 0 ? '#543c27' : '#846446';
    ctx.fillRect(0, y, 128, 6);
    ctx.fillStyle = 'rgba(28, 18, 10, 0.35)';
    ctx.fillRect(0, y + 6, 128, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  return tex;
}

// ─── CUSTOM GLSL WIND-ANIMATED FOLIAGE SHADER ───────────────────

function applyWindShader(
  mat: THREE.MeshStandardMaterial,
  uTime: { value: number },
  opts: {
    strength: number;
    speed: number;
    flutter: number;
    heightWeight: 'uvY' | 'posY' | 'radial';
    cacheKey: string;
    sssTint?: number;
  }
): THREE.MeshStandardMaterial {
  const sssCol = new THREE.Color(opts.sssTint ?? 0xb8cf58);
  mat.customProgramCacheKey = () => `sp_wind_${opts.cacheKey}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uTime;
    shader.uniforms.uWindStrength = { value: opts.strength };
    shader.uniforms.uWindSpeed = { value: opts.speed };
    shader.uniforms.uWindFlutter = { value: opts.flutter };
    shader.uniforms.uSssColor = { value: sssCol };

    const weightExpr =
      opts.heightWeight === 'uvY'
        ? 'clamp(uv.y, 0.0, 1.0)'
        : opts.heightWeight === 'radial'
        ? 'clamp(length(position.xz) * 0.48, 0.0, 1.0)'
        : 'clamp(position.y * 0.32, 0.0, 1.0)';

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindStrength;
        uniform float uWindSpeed;
        uniform float uWindFlutter;
        varying float vWindTip;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 wOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          wOrigin = instanceMatrix[3].xyz;
        #else
          wOrigin = modelMatrix[3].xyz;
        #endif
        float wWeight = ${weightExpr};
        wWeight = wWeight * wWeight;
        vWindTip = wWeight;

        float phase = wOrigin.x * 0.075 + wOrigin.z * 0.062;
        float gust = sin(uWindTime * uWindSpeed + phase) * 0.65
                   + sin(uWindTime * (uWindSpeed * 0.43) + phase * 0.55) * 0.35;
        float crossSway = cos(uWindTime * (uWindSpeed * 0.82) + phase * 1.3 + position.x * 0.9);
        float leafFlutter = sin(uWindTime * 4.4 + position.x * 3.1 + position.z * 2.7 + phase * 2.0) * uWindFlutter;

        transformed.x += (gust * uWindStrength + leafFlutter) * wWeight;
        transformed.z += (crossSway * uWindStrength * 0.58 - leafFlutter * 0.6) * wWeight;
        transformed.y += abs(leafFlutter) * 0.4 * wWeight;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSssColor;
        varying float vWindTip;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        // Warm sunlit leaf-tip subsurface glow
        gl_FragColor.rgb += uSssColor * vWindTip * 0.14;
        #include <dithering_fragment>`
      );
  };

  mat.needsUpdate = true;
  return mat;
}

// ─── CURVED MULTI-SEGMENT BOTANICAL GEOMETRIES ──────────────────

function createCurvedFrondGeo(): THREE.BufferGeometry {
  // Base at (0,0,0), arching outward along +Z and drooping realistically
  const segs = 7;
  const geo = new THREE.PlaneGeometry(2.15, 5.2, 2, segs);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i); // -2.6..2.6
    const t = (y + 2.6) / 5.2; // 0 = base, 1 = tip
    const zOut = t * 5.0;
    const archY = Math.sin(t * Math.PI * 0.78) * 1.35 - t * t * 1.55;
    // Slight V-fold along frond width for crisp 3D light catch
    const vFold = Math.abs(x) * 0.14;
    pos.setXYZ(i, x, archY - vFold, zOut);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCurvedPalmTrunkGeo(): THREE.BufferGeometry {
  // Slight natural desert bend rising from y=0 to y=1 (scaled per tree height!)
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.035, 0.34, 0.01),
    new THREE.Vector3(0.075, 0.68, -0.012),
    new THREE.Vector3(0.045, 1.0, 0.0),
  ]);
  const geo = new THREE.TubeGeometry(curve, 10, 0.34, 7, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = Math.max(0, Math.min(1, pos.getY(i)));
    // Taper trunk smoothly from thick root flare to narrow crown
    const cx = Math.sin(y * Math.PI * 0.85) * 0.065;
    const radiusScale = 1.28 - y * 0.66;
    pos.setX(i, cx + (pos.getX(i) - cx) * radiusScale);
    pos.setZ(i, pos.getZ(i) * radiusScale);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCrossedCardGeo(w: number, h: number, tilt = 0.22): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(w, h, 2, 2);
    // Shift upward so pivot sits at the bottom base y=0
    p.translate(0, h * 0.45, 0);
    // Subtle outward cup/arch so cards look volumetric from every angle
    const pos = p.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k);
      const py = pos.getY(k);
      pos.setZ(k, -px * px * 0.09 + Math.sin(py * 0.5) * 0.06);
    }
    p.rotateX((i === 0 ? 1 : -0.6) * tilt);
    p.rotateY((i * Math.PI) / 3);
    p.computeVertexNormals();
    planes.push(p);
  }
  return mergeGeos(planes);
}

function createAgaveBladeGeo(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.28, 2.15, 4, 3);
  g.scale(1.0, 1.0, 0.28);
  g.translate(0, 1.075, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / 2.15;
    pos.setZ(i, pos.getZ(i) + t * t * 0.92);
  }
  g.computeVertexNormals();
  return g;
}

function createAgaveRosetteGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const baseBlade = createAgaveBladeGeo();
  for (let i = 0; i < 10; i++) {
    const b = baseBlade.clone();
    const ring = i < 5 ? 0 : 1;
    const tilt = ring === 0 ? 0.48 : 0.92;
    b.scale(ring === 0 ? 0.85 : 1.08, ring === 0 ? 0.88 : 1.06, 1.0);
    b.rotateX(tilt);
    b.rotateY(((i % 5) / 5) * Math.PI * 2 + ring * 0.62);
    parts.push(b);
  }
  baseBlade.dispose();
  return mergeGeos(parts);
}

function createCypressCrownGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const layers = [
    { y: 0.28, w: 3.1, h: 3.8 },
    { y: 0.56, w: 2.5, h: 3.6 },
    { y: 0.82, w: 1.75, h: 3.1 },
  ];
  for (let l = 0; l < layers.length; l++) {
    const ly = layers[l];
    for (let i = 0; i < 2; i++) {
      const p = new THREE.PlaneGeometry(ly.w, ly.h, 1, 2);
      p.translate(0, ly.y * 5.2 + ly.h * 0.3, 0);
      p.rotateY((i * Math.PI) / 2 + l * 0.55);
      p.computeVertexNormals();
      parts.push(p);
    }
  }
  return mergeGeos(parts);
}

function createOliveCanopyGeo(): THREE.BufferGeometry {
  // Lush layered volumetric crown made from 8 angled botanical leaf cluster cards
  const parts: THREE.BufferGeometry[] = [];
  const spots: [number, number, number, number, number, number][] = [
    [0, 1.25, 0, 5.2, 4.4, 0],
    [0, 1.35, 0, 5.0, 4.2, Math.PI / 2],
    [-1.4, 0.55, 0.9, 4.1, 3.6, 0.45],
    [1.45, 0.5, -0.8, 4.2, 3.6, 1.9],
    [0.8, 0.72, 1.35, 3.9, 3.4, 2.75],
    [-0.9, 0.68, -1.3, 4.0, 3.5, 0.95],
  ];
  for (const [ox, oy, oz, w, h, ry] of spots) {
    const p = new THREE.PlaneGeometry(w, h, 2, 2);
    const pos = p.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      pos.setZ(k, -Math.pow(pos.getX(k), 2) * 0.08);
    }
    p.rotateX(-0.22);
    p.rotateY(ry);
    p.translate(ox, oy, oz);
    p.computeVertexNormals();
    parts.push(p);
  }
  // Upper crown horizontal umbrella cap
  const top = new THREE.PlaneGeometry(4.8, 4.8, 2, 2);
  top.rotateX(-Math.PI / 2);
  top.translate(0, 2.35, 0);
  top.computeVertexNormals();
  parts.push(top);

  return mergeGeos(parts);
}

function mergeGeos(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertCount = 0;
  let indexCount = 0;
  const nonIndexed = list.map((g) => {
    const out = g.index ? g.toNonIndexed() : g;
    vertCount += out.attributes.position.count;
    indexCount += out.attributes.position.count;
    return out;
  });

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  let offset = 0;
  for (const g of nonIndexed) {
    const p = g.attributes.position as THREE.BufferAttribute;
    const n = g.attributes.normal as THREE.BufferAttribute;
    const u = g.attributes.uv as THREE.BufferAttribute | undefined;
    for (let i = 0; i < p.count; i++) {
      const i3 = (offset + i) * 3;
      const i2 = (offset + i) * 2;
      positions[i3] = p.getX(i);
      positions[i3 + 1] = p.getY(i);
      positions[i3 + 2] = p.getZ(i);
      normals[i3] = n ? n.getX(i) : 0;
      normals[i3 + 1] = n ? n.getY(i) : 1;
      normals[i3 + 2] = n ? n.getZ(i) : 0;
      uvs[i2] = u ? u.getX(i) : 0;
      uvs[i2 + 1] = u ? u.getY(i) : 0;
    }
    offset += p.count;
    if (g !== list[nonIndexed.indexOf(g)]) g.dispose();
  }
  list.forEach((g) => g.dispose());

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  void indexCount;
  return merged;
}

// ─── MAIN FOLIAGE BUILDER ───────────────────────────────────────

export function buildFoliageSystem(layout: FoliageLayout): FoliageSystem {
  const group = new THREE.Group();
  const uTime = { value: 0 };
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  // Shared high-craft botanical textures
  const palmBarkTex = trackTex(createPalmBarkTexture());
  const palmFrondTex = trackTex(createPalmFrondTexture());
  const oliveClusterTex = trackTex(
    createLeafClusterTexture(['#374a29', '#566d37', '#8ea155'], 96)
  );
  const cypressTex = trackTex(
    createLeafClusterTexture(['#1f3622', '#2e4f2c', '#4f7339'], 102)
  );
  const bushTex = trackTex(
    createLeafClusterTexture(['#3b4e24', '#5c7532', '#97aa4f'], 84)
  );
  const grassTex = trackTex(createGrassTuftTexture());

  // Shared materials with live GLSL wind animation
  const palmTrunkMat = trackMat(
    new THREE.MeshStandardMaterial({ map: palmBarkTex, roughness: 0.94, metalness: 0.0 })
  );
  const dateFruitMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb97a2c, roughness: 0.65, metalness: 0.05 })
  );
  const oliveBarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c4a39, roughness: 0.95 })
  );

  const palmFrondMat = trackMat(
    applyWindShader(
      new THREE.MeshStandardMaterial({
        map: palmFrondTex,
        alphaTest: 0.36,
        side: THREE.DoubleSide,
        roughness: 0.72,
        metalness: 0.02,
      }),
      uTime,
      { strength: 0.42, speed: 1.45, flutter: 0.14, heightWeight: 'uvY', cacheKey: 'palm', sssTint: 0xc8d868 }
    )
  );

  const oliveLeafMat = trackMat(
    applyWindShader(
      new THREE.MeshStandardMaterial({
        map: oliveClusterTex,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.78,
        metalness: 0.02,
      }),
      uTime,
      { strength: 0.24, speed: 1.65, flutter: 0.11, heightWeight: 'posY', cacheKey: 'olive', sssTint: 0xb2cc6c }
    )
  );

  const cypressMat = trackMat(
    applyWindShader(
      new THREE.MeshStandardMaterial({
        map: cypressTex,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.82,
        metalness: 0.02,
      }),
      uTime,
      { strength: 0.34, speed: 1.32, flutter: 0.09, heightWeight: 'posY', cacheKey: 'cypress', sssTint: 0x6f994a }
    )
  );

  const bushMat = trackMat(
    applyWindShader(
      new THREE.MeshStandardMaterial({
        map: bushTex,
        alphaTest: 0.36,
        side: THREE.DoubleSide,
        roughness: 0.82,
      }),
      uTime,
      { strength: 0.18, speed: 2.0, flutter: 0.09, heightWeight: 'uvY', cacheKey: 'bush', sssTint: 0xaab854 }
    )
  );

  const agaveMat = trackMat(
    applyWindShader(
      new THREE.MeshStandardMaterial({
        color: 0x5b7a58,
        roughness: 0.62,
        metalness: 0.04,
      }),
      uTime,
      { strength: 0.12, speed: 1.8, flutter: 0.04, heightWeight: 'radial', cacheKey: 'agave', sssTint: 0x89ab6b }
    )
  );

  const grassMat = trackMat(
    applyWindShader(
      new THREE.MeshStandardMaterial({
        map: grassTex,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.84,
      }),
      uTime,
      { strength: 0.32, speed: 2.25, flutter: 0.1, heightWeight: 'uvY', cacheKey: 'grass', sssTint: 0xc2cf5c }
    )
  );

  const dummy = new THREE.Object3D();

  // 1. Curved Date Palm Trees (12 arched pinnate fronds + hanging date cluster!)
  if (layout.palms.length > 0) {
    const trunkGeo = trackGeo(createCurvedPalmTrunkGeo());
    const trunkInst = new THREE.InstancedMesh(trunkGeo, palmTrunkMat, layout.palms.length);
    const frondGeo = trackGeo(createCurvedFrondGeo());
    const frondsPerPalm = 12;
    const frondInst = new THREE.InstancedMesh(
      frondGeo,
      palmFrondMat,
      layout.palms.length * frondsPerPalm
    );
    const dateGeo = trackGeo(new THREE.SphereGeometry(0.45, 7, 6));
    const datesPerPalm = 3;
    const dateInst = new THREE.InstancedMesh(
      dateGeo,
      dateFruitMat,
      layout.palms.length * datesPerPalm
    );

    let fi = 0;
    let di = 0;
    layout.palms.forEach((p, idx) => {
      const yaw = p.yaw ?? (idx * 2.399);
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, p.height, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      // Crown top sits slightly offset from trunk curve end (0.045 * scaleX = ~0.05)
      const topX = p.x + Math.cos(-yaw) * 0.045;
      const topZ = p.z + Math.sin(-yaw) * 0.045;
      const topY = p.height - 0.15;

      // Golden hanging date clusters under crown
      for (let d = 0; d < datesPerPalm; d++) {
        const da = yaw + (d / datesPerPalm) * Math.PI * 2;
        dummy.position.set(topX + Math.cos(da) * 0.42, topY - 0.72, topZ + Math.sin(da) * 0.42);
        dummy.rotation.set(0, da, 0);
        dummy.scale.set(0.85, 1.35, 0.85);
        dummy.updateMatrix();
        dateInst.setMatrixAt(di++, dummy.matrix);
      }

      // Upper & lower tiers of arched feathered palm fronds
      for (let f = 0; f < frondsPerPalm; f++) {
        const tier = f < 5 ? 0 : 1; // 5 soaring inner, 7 drooping outer
        const a = yaw + ((tier === 0 ? f / 5 : (f - 5) / 7) * Math.PI * 2) + tier * 0.45;
        dummy.position.set(topX, topY + (tier === 0 ? 0.25 : 0), topZ);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.y = a;
        dummy.rotation.x = tier === 0 ? -0.45 : 0.18;
        dummy.rotation.z = Math.sin(f * 3.1) * 0.1;
        const sc = (p.height / 13.0) * (tier === 0 ? 0.88 : 1.08);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        frondInst.setMatrixAt(fi++, dummy.matrix);
      }
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    frondInst.instanceMatrix.needsUpdate = true;
    dateInst.instanceMatrix.needsUpdate = true;
    group.add(trunkInst, frondInst, dateInst);
  }

  // 2. Mediterranean Olive / Shade Canopy Trees (branching trunks + volumetric leaf cards!)
  if (layout.olives.length > 0) {
    const baseTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.46, 3.6, 7));
    const limbGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.22, 2.5, 5));
    const trunkInst = new THREE.InstancedMesh(baseTrunkGeo, oliveBarkMat, layout.olives.length);
    const limbInst = new THREE.InstancedMesh(limbGeo, oliveBarkMat, layout.olives.length * 3);
    const canopyGeo = trackGeo(createOliveCanopyGeo());
    const canopyInst = new THREE.InstancedMesh(canopyGeo, oliveLeafMat, layout.olives.length);

    let li = 0;
    layout.olives.forEach((o, idx) => {
      const s = o.height / 7.5;
      const yaw = o.yaw ?? idx * 1.93;
      dummy.position.set(o.x, 1.8 * s, o.z);
      dummy.rotation.set(0.05, yaw, 0.04);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      for (let b = 0; b < 3; b++) {
        const ba = yaw + (b / 3) * Math.PI * 2;
        dummy.position.set(o.x + Math.sin(ba) * 0.55 * s, 3.6 * s, o.z + Math.cos(ba) * 0.55 * s);
        dummy.rotation.set(0.55, ba, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        limbInst.setMatrixAt(li++, dummy.matrix);
      }

      dummy.position.set(o.x, 4.15 * s, o.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s * 1.15, s * 1.05, s * 1.15);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(idx, dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    limbInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    group.add(trunkInst, limbInst, canopyInst);
  }

  // 3. Tall Mediterranean Cypress Trees (classic CS skyline!)
  if (layout.cypresses.length > 0) {
    const cTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 3.0, 5));
    const cTrunkInst = new THREE.InstancedMesh(cTrunkGeo, oliveBarkMat, layout.cypresses.length);
    const cCrownGeo = trackGeo(createCypressCrownGeo());
    const cCrownInst = new THREE.InstancedMesh(cCrownGeo, cypressMat, layout.cypresses.length);

    layout.cypresses.forEach((cy, idx) => {
      const s = cy.height / 11.5;
      const yaw = cy.yaw ?? idx * 1.61;
      dummy.position.set(cy.x, 1.5 * s, cy.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      cTrunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cy.x, 1.0 * s, cy.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s * 1.12, s * 1.12, s * 1.12);
      dummy.updateMatrix();
      cCrownInst.setMatrixAt(idx, dummy.matrix);
    });
    cTrunkInst.instanceMatrix.needsUpdate = true;
    cCrownInst.instanceMatrix.needsUpdate = true;
    group.add(cTrunkInst, cCrownInst);
  }

  // 4. Leafy Wind-Swaying Bushes (alpha-cutout crossed cards!)
  let bushInst: THREE.InstancedMesh | null = null;
  if (layout.bushes.length > 0) {
    const bushGeo = trackGeo(createCrossedCardGeo(2.8, 2.0, 0.3));
    bushInst = new THREE.InstancedMesh(bushGeo, bushMat, layout.bushes.length);
    layout.bushes.forEach((b, i) => {
      dummy.position.set(b.x, 0, b.z);
      dummy.rotation.set(0, b.yaw ?? i * 2.1, 0);
      dummy.scale.set(b.scale * 1.15, b.scale * 0.92, b.scale * 1.15);
      dummy.updateMatrix();
      bushInst!.setMatrixAt(i, dummy.matrix);
    });
    bushInst.instanceMatrix.needsUpdate = true;
    bushInst.matrixAutoUpdate = false;
    bushInst.updateMatrix();
    group.add(bushInst);
  }

  // 5. Desert Agave Rosettes
  let agaveInst: THREE.InstancedMesh | null = null;
  if (layout.agaves.length > 0) {
    const agaveGeo = trackGeo(createAgaveRosetteGeo());
    agaveInst = new THREE.InstancedMesh(agaveGeo, agaveMat, layout.agaves.length);
    layout.agaves.forEach((a, i) => {
      dummy.position.set(a.x, 0, a.z);
      dummy.rotation.set(0, a.yaw ?? i * 1.7, 0);
      dummy.scale.setScalar(a.scale);
      dummy.updateMatrix();
      agaveInst!.setMatrixAt(i, dummy.matrix);
    });
    agaveInst.instanceMatrix.needsUpdate = true;
    agaveInst.matrixAutoUpdate = false;
    agaveInst.updateMatrix();
    group.add(agaveInst);
  }

  // 6. Animated Swaying Tall Grass / Reed Tufts
  let grassInst: THREE.InstancedMesh | null = null;
  if (layout.grassTufts.length > 0) {
    const grassGeo = trackGeo(createCrossedCardGeo(1.75, 1.55, 0.14));
    grassInst = new THREE.InstancedMesh(grassGeo, grassMat, layout.grassTufts.length);
    layout.grassTufts.forEach((g, i) => {
      dummy.position.set(g.x, -0.04, g.z);
      dummy.rotation.set(0, g.yaw ?? i * 2.4, 0);
      dummy.scale.set(g.scale, g.scale * (0.85 + (i % 4) * 0.12), g.scale);
      dummy.updateMatrix();
      grassInst!.setMatrixAt(i, dummy.matrix);
    });
    grassInst.instanceMatrix.needsUpdate = true;
    grassInst.matrixAutoUpdate = false;
    grassInst.updateMatrix();
    group.add(grassInst);
  }

  // 7. Drifting Tumbling Falling Leaves (olive-gold autumn breeze across the map!)
  const maxLeafCount = 240;
  let activeLeafCount = maxLeafCount;
  const leafGeo = trackGeo(new THREE.PlaneGeometry(0.42, 0.22));
  const leafMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xaab453,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
  );
  const fallingLeaves = new THREE.InstancedMesh(leafGeo, leafMat, maxLeafCount);
  const leafState = new Array(maxLeafCount).fill(null).map((_, i) => ({
    x: (((i * 73) % 1000) / 1000 - 0.5) * layout.fallingLeafArea,
    y: 2 + ((i * 29) % 24),
    z: (((i * 139) % 1000) / 1000 - 0.5) * layout.fallingLeafArea,
    speedY: 0.65 + (i % 5) * 0.18,
    driftX: 1.1 + (i % 4) * 0.35,
    driftZ: 0.45 + (i % 3) * 0.25,
    phase: i * 1.17,
    tumble: 1.6 + (i % 5) * 0.45,
  }));
  group.add(fallingLeaves);

  const setDetailMode = (mode: 'low' | 'high') => {
    const low = mode === 'low';
    if (bushInst) bushInst.count = low ? Math.floor(layout.bushes.length * 0.42) : layout.bushes.length;
    if (agaveInst) agaveInst.count = low ? Math.floor(layout.agaves.length * 0.45) : layout.agaves.length;
    if (grassInst) grassInst.count = low ? Math.floor(layout.grassTufts.length * 0.28) : layout.grassTufts.length;
    activeLeafCount = low ? 55 : maxLeafCount;
    fallingLeaves.count = activeLeafCount;
  };

  const update = (dt: number, elapsed: number) => {
    uTime.value = elapsed;

    // Animate drifting falling leaves smoothly
    const half = layout.fallingLeafArea * 0.5;
    for (let i = 0; i < activeLeafCount; i++) {
      const ls = leafState[i];
      ls.y -= ls.speedY * dt;
      ls.x += (ls.driftX + Math.sin(elapsed * 1.4 + ls.phase) * 0.9) * dt;
      ls.z += (ls.driftZ + Math.cos(elapsed * 1.1 + ls.phase) * 0.7) * dt;
      if (ls.y < 0.25) {
        ls.y = 18 + (i % 10);
      }
      if (ls.x > half) ls.x = -half;
      if (ls.z > half) ls.z = -half;

      dummy.position.set(ls.x, ls.y, ls.z);
      dummy.rotation.set(
        elapsed * ls.tumble + ls.phase,
        elapsed * (ls.tumble * 0.7) + ls.phase,
        Math.sin(elapsed * 2.2 + ls.phase) * 0.9
      );
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      fallingLeaves.setMatrixAt(i, dummy.matrix);
    }
    fallingLeaves.instanceMatrix.needsUpdate = true;
  };

  return {
    group,
    setDetailMode,
    update,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
