import * as THREE from 'three';

export interface WaterLightingConfig {
  sunDir: THREE.Vector3;
  sunColor: number;
  skyColor: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
}

export interface AnimatedFountainSystem {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  syncLighting: (cfg: WaterLightingConfig) => void;
  dispose: () => void;
}

const WATER_VERT = `
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorldPos;
varying float vWaveHeight;

void main() {
  vUv = uv;
  vec3 p = position;

  // Multi-directional animated surface swell
  float dist = length(uv - 0.5) * 2.0;
  float ringWave = sin(dist * 26.0 - uTime * 3.8) * 0.045 * exp(-dist * 1.1);
  float swell1 = sin(p.x * 0.42 + uTime * 1.9) * cos(p.y * 0.36 - uTime * 1.4) * 0.032;
  float swell2 = sin((p.x + p.y) * 0.72 - uTime * 2.4) * 0.018;
  float h = ringWave + swell1 + swell2;
  p.z += h;
  vWaveHeight = h;

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WATER_FRAG = `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;

varying vec2 vUv;
varying vec3 vWorldPos;
varying float vWaveHeight;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

// Fast animated heightfield for analytic normal perturbation
float waveField(vec2 p, float t) {
  float d = length(p);
  float ripple = sin(d * 2.9 - t * 4.2) * 0.34 * exp(-d * 0.065);
  float n1 = noise(p * 0.42 + vec2(t * 0.34, -t * 0.22));
  float n2 = noise(p * 0.92 + vec2(-t * 0.45, t * 0.38));
  float n3 = noise(p * 2.15 + vec2(t * 0.72, t * 0.56));
  return ripple + (n1 * 0.52 + n2 * 0.3 + n3 * 0.18);
}

// Bright underwater caustic web
float caustics(vec2 p, float t) {
  vec2 a = p * 0.48 + vec2(t * 0.18, -t * 0.14);
  vec2 b = p * 0.62 - vec2(t * 0.15, t * 0.21);
  float c1 = abs(sin(a.x * 2.7 + noise(a * 1.4) * 2.8) * cos(a.y * 2.7 - noise(b * 1.3) * 2.4));
  float c2 = abs(sin(b.x * 3.1 - noise(b * 1.6) * 2.5) * cos(b.y * 2.9 + noise(a * 1.5) * 2.6));
  return pow(1.0 - min(c1, c2), 4.5);
}

void main() {
  vec2 local = (vUv - 0.5) * 38.0;
  float dist = length(local);
  float edgeDist = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)) * 2.0;

  // Finite-difference surface normal from animated ripples
  float eps = 0.24;
  float hC = waveField(local, uTime);
  float hX = waveField(local + vec2(eps, 0.0), uTime);
  float hZ = waveField(local + vec2(0.0, eps), uTime);
  vec3 N = normalize(vec3((hC - hX) * 1.85, 1.0, (hC - hZ) * 1.85));

  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);

  // Schlick Fresnel reflection of sky
  float NdotV = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - NdotV, 4.0) * 0.78 + 0.1;

  // Depth tint (bright turquoise shallow edges -> rich sapphire center)
  float depthFactor = smoothstep(0.95, 0.2, edgeDist);
  vec3 waterBody = mix(uShallowColor, uDeepColor, depthFactor * 0.75);

  // Sparkling animated caustics
  float caust = caustics(local + N.xz * 2.2, uTime);
  waterBody += vec3(0.45, 0.88, 0.96) * caust * (0.28 + 0.24 * (1.0 - depthFactor));

  // Sky reflection + sun sparkle glints
  vec3 reflColor = mix(uSkyColor, vec3(0.92, 0.97, 1.0), 0.25);
  vec3 col = mix(waterBody, reflColor, fresnel);

  float specBroad = pow(max(dot(N, H), 0.0), 48.0) * 0.45;
  float specSharp = pow(max(dot(N, H), 0.0), 320.0) * 1.65;
  col += uSunColor * (specBroad + specSharp);

  // Frothy white foam around central fountain obelisk base & pool border rim
  float centerFoam = smoothstep(6.2, 3.6, dist) * (0.65 + 0.35 * sin(dist * 7.0 - uTime * 5.2));
  float ringFoam = smoothstep(0.86, 0.98, edgeDist) * (0.55 + 0.45 * noise(local * 1.6 + uTime * 0.5));
  float jetLandingFoam = smoothstep(1.9, 0.0, abs(dist - 9.4)) * (0.55 + 0.45 * sin(atan(local.y, local.x) * 8.0 + uTime * 4.5));
  float foam = clamp(centerFoam * 0.85 + ringFoam * 0.65 + jetLandingFoam * 0.55, 0.0, 1.0);
  col = mix(col, vec3(0.94, 0.98, 1.0), foam * 0.8);

  // Subtle alpha translucency so tiled floor shows beneath edges
  float alpha = clamp(mix(0.72, 0.92, depthFactor) + foam * 0.16, 0.72, 0.98);

  // Atmospheric distance fog
  float camDist = length(cameraPosition - vWorldPos);
  float fogAmt = smoothstep(uFogNear, uFogFar, camDist);
  col = mix(col, uFogColor, fogAmt);

  gl_FragColor = vec4(col, alpha);
}
`;

const JET_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const JET_FRAG = `
uniform float uTime;
uniform float uPhase;
varying vec2 vUv;

void main() {
  float flow = fract(vUv.x * 3.0 - uTime * 2.4 + uPhase);
  float streak = smoothstep(0.0, 0.25, flow) * smoothstep(1.0, 0.55, flow);
  float fadeEnds = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
  float core = 0.55 + 0.45 * sin(vUv.y * 12.56 + uTime * 6.0);
  vec3 col = mix(vec3(0.62, 0.9, 0.98), vec3(1.0, 1.0, 1.0), streak * 0.85);
  float alpha = (0.38 + streak * 0.52) * fadeEnds * core;
  gl_FragColor = vec4(col, alpha);
}
`;

export function createAnimatedFountain(
  centerX: number,
  centerZ: number,
  poolSize: number
): AnimatedFountainSystem {
  const group = new THREE.Group();
  group.position.set(centerX, 0, centerZ);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Tiled turquoise underwater basin floor
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = 256;
  tileCanvas.height = 256;
  const tctx = tileCanvas.getContext('2d')!;
  tctx.fillStyle = '#0e5b73';
  tctx.fillRect(0, 0, 256, 256);
  tctx.strokeStyle = '#1d8ca6';
  tctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 32) {
    tctx.beginPath();
    tctx.moveTo(i, 0);
    tctx.lineTo(i, 256);
    tctx.stroke();
    tctx.beginPath();
    tctx.moveTo(0, i);
    tctx.lineTo(256, i);
    tctx.stroke();
  }
  const basinTex = new THREE.CanvasTexture(tileCanvas);
  basinTex.colorSpace = THREE.SRGBColorSpace;
  basinTex.wrapS = THREE.RepeatWrapping;
  basinTex.wrapT = THREE.RepeatWrapping;
  basinTex.repeat.set(9, 9);

  const basinGeo = new THREE.PlaneGeometry(poolSize, poolSize);
  const basinMat = new THREE.MeshStandardMaterial({
    map: basinTex,
    roughness: 0.42,
    metalness: 0.08,
  });
  const basinMesh = new THREE.Mesh(basinGeo, basinMat);
  basinMesh.rotation.x = -Math.PI / 2;
  basinMesh.position.y = 0.08;
  basinMesh.receiveShadow = true;
  group.add(basinMesh);
  geometries.push(basinGeo);
  materials.push(basinMat);

  // Main animated GLSL water plane
  const waterGeo = new THREE.PlaneGeometry(poolSize, poolSize, 48, 48);
  const waterMat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.58, 0.36, 0.72).normalize() },
      uSunColor: { value: new THREE.Color(0xffe4b5) },
      uSkyColor: { value: new THREE.Color(0x5fa4dc) },
      uShallowColor: { value: new THREE.Color(0x1cb2c2) },
      uDeepColor: { value: new THREE.Color(0x0c4f78) },
      uFogColor: { value: new THREE.Color(0xe6cda8) },
      uFogNear: { value: 160 },
      uFogFar: { value: 680 },
    },
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = 0.72;
  group.add(waterMesh);
  geometries.push(waterGeo);
  materials.push(waterMat);

  // 8 arcing animated fountain water jets spraying out from the central spire
  const jetMats: THREE.ShaderMaterial[] = [];
  const splashRings: THREE.Mesh[] = [];
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xe6fbff,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  materials.push(ringMat);

  const ringGeo = new THREE.RingGeometry(0.45, 0.95, 20);
  geometries.push(ringGeo);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p0 = new THREE.Vector3(Math.cos(a) * 2.1, 6.2, Math.sin(a) * 2.1);
    const p1 = new THREE.Vector3(Math.cos(a) * 5.8, 9.8, Math.sin(a) * 5.8);
    const p2 = new THREE.Vector3(Math.cos(a) * 9.4, 0.72, Math.sin(a) * 9.4);
    const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
    const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.22, 7, false);
    const jMat = new THREE.ShaderMaterial({
      vertexShader: JET_VERT,
      fragmentShader: JET_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: i * 0.21 },
      },
    });
    const jetMesh = new THREE.Mesh(tubeGeo, jMat);
    group.add(jetMesh);
    geometries.push(tubeGeo);
    materials.push(jMat);
    jetMats.push(jMat);

    // Expanding splash foam ring where each jet hits the lagoon
    const sr = new THREE.Mesh(ringGeo, ringMat);
    sr.rotation.x = -Math.PI / 2;
    sr.position.set(p2.x, 0.79, p2.z);
    group.add(sr);
    splashRings.push(sr);
  }

  // Central rising plume spray droplets
  const dropCount = 36;
  const dropGeo = new THREE.SphereGeometry(0.24, 6, 6);
  const dropMat = new THREE.MeshBasicMaterial({
    color: 0xe8fbff,
    transparent: true,
    opacity: 0.78,
  });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
  group.add(drops);
  geometries.push(dropGeo);
  materials.push(dropMat);

  const dropDummy = new THREE.Object3D();
  const dropSeeds = Array.from({ length: dropCount }, (_, i) => ({
    angle: (i / dropCount) * Math.PI * 2 + (i % 3) * 0.2,
    speed: 0.65 + (i % 5) * 0.14,
    phase: i * 0.17,
    radius: 1.0 + (i % 4) * 1.15,
  }));

  return {
    group,
    update: (_dt: number, elapsed: number) => {
      waterMat.uniforms.uTime.value = elapsed;
      for (const jm of jetMats) jm.uniforms.uTime.value = elapsed;

      for (let i = 0; i < splashRings.length; i++) {
        const s = 0.7 + ((elapsed * 1.2 + i * 0.37) % 1.0) * 1.8;
        splashRings[i].scale.setScalar(s);
      }

      for (let i = 0; i < dropCount; i++) {
        const seed = dropSeeds[i];
        const t = (elapsed * seed.speed + seed.phase) % 1.0;
        const r = t * seed.radius * 2.1 + 0.5;
        const y = 7.6 + Math.sin(t * Math.PI) * 5.2 - t * t * 6.5;
        dropDummy.position.set(Math.cos(seed.angle) * r, Math.max(0.75, y), Math.sin(seed.angle) * r);
        const sc = 0.6 + Math.sin(t * Math.PI) * 0.9;
        dropDummy.scale.setScalar(sc);
        dropDummy.updateMatrix();
        drops.setMatrixAt(i, dropDummy.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
    syncLighting: (cfg: WaterLightingConfig) => {
      waterMat.uniforms.uSunDir.value.copy(cfg.sunDir).normalize();
      waterMat.uniforms.uSunColor.value.setHex(cfg.sunColor);
      waterMat.uniforms.uSkyColor.value.setHex(cfg.skyColor);
      waterMat.uniforms.uFogColor.value.setHex(cfg.fogColor);
      waterMat.uniforms.uFogNear.value = cfg.fogNear;
      waterMat.uniforms.uFogFar.value = cfg.fogFar;
    },
    dispose: () => {
      basinTex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
