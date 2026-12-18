import * as THREE from 'three';
import { ShaderPreset } from './types';

export interface SkySystem {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  applyPreset: (preset: ShaderPreset) => {
    sunColor: number;
    sunIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    fogColor: number;
    fogNear: number;
    fogFar: number;
    bgColor: number;
    skyColor: number;
    sunDir: THREE.Vector3;
  };
  update: (time: number) => void;
  dispose: () => void;
}

const VERT = `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = `
uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform vec3 uGroundColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uTime;
uniform float uCloudStrength;
varying vec3 vWorldDir;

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

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = dir.y;

  vec3 col;
  if (h >= 0.0) {
    float t = pow(clamp(h, 0.0, 1.0), 0.58);
    col = mix(uHorizonColor, uZenithColor, t);
  } else {
    float t = clamp(-h * 4.5, 0.0, 1.0);
    col = mix(uHorizonColor, uGroundColor, t);
  }

  // Sun disk & atmospheric Mie glow
  float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
  col += uSunColor * pow(sunAmt, 14.0) * 0.42;
  col += uSunColor * pow(sunAmt, 380.0) * 1.45;

  // Soft high-altitude drifting cloud wisps
  if (h > 0.04 && uCloudStrength > 0.01) {
    vec2 uv = dir.xz / (h + 0.18) * 1.65 + vec2(uTime * 0.008, uTime * 0.003);
    float c = noise(uv) * 0.6 + noise(uv * 2.4 + 3.1) * 0.3 + noise(uv * 5.2) * 0.1;
    float cloudMask = smoothstep(0.56, 0.82, c) * smoothstep(0.04, 0.22, h);
    vec3 cloudCol = mix(uHorizonColor * 1.08, vec3(1.0, 0.98, 0.95), 0.72);
    col = mix(col, cloudCol, cloudMask * uCloudStrength);
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export function createSkySystem(): SkySystem {
  const geo = new THREE.SphereGeometry(2200, 32, 20);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(0x2f6ba8) },
      uHorizonColor: { value: new THREE.Color(0xe6ccb0) },
      uGroundColor: { value: new THREE.Color(0xb89670) },
      uSunDir: { value: new THREE.Vector3(0.58, 0.42, 0.68).normalize() },
      uSunColor: { value: new THREE.Color(0xfff1cc) },
      uTime: { value: 0 },
      uCloudStrength: { value: 0.46 },
    },
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;

  const applyPreset = (preset: ShaderPreset) => {
    if (preset === 'golden') {
      material.uniforms.uZenithColor.value.setHex(0x2d649d);
      material.uniforms.uHorizonColor.value.setHex(0xeed0a8);
      material.uniforms.uGroundColor.value.setHex(0xb89268);
      material.uniforms.uSunDir.value.set(0.58, 0.36, 0.72).normalize();
      material.uniforms.uSunColor.value.setHex(0xffdfa0);
      material.uniforms.uCloudStrength.value = 0.52;
      mesh.visible = true;
      return {
        sunColor: 0xffe4b5,
        sunIntensity: 2.35,
        hemiSky: 0xaed2f4,
        hemiGround: 0xc89d72,
        hemiIntensity: 0.94,
        fogColor: 0xe6cda8,
        fogNear: 240,
        fogFar: 1120,
        bgColor: 0xe6cda8,
        skyColor: 0x629ed4,
        sunDir: new THREE.Vector3(0.58, 0.36, 0.72).normalize(),
      };
    }
    if (preset === 'dusk') {
      material.uniforms.uZenithColor.value.setHex(0x162447);
      material.uniforms.uHorizonColor.value.setHex(0xc96b4e);
      material.uniforms.uGroundColor.value.setHex(0x4a352c);
      material.uniforms.uSunDir.value.set(-0.62, 0.14, 0.76).normalize();
      material.uniforms.uSunColor.value.setHex(0xff9466);
      material.uniforms.uCloudStrength.value = 0.55;
      mesh.visible = true;
      return {
        sunColor: 0xffa07a,
        sunIntensity: 1.75,
        hemiSky: 0x6b7aa1,
        hemiGround: 0x5c3e33,
        hemiIntensity: 0.78,
        fogColor: 0xb9765c,
        fogNear: 210,
        fogFar: 1040,
        bgColor: 0x263252,
        skyColor: 0x6a5c7a,
        sunDir: new THREE.Vector3(-0.62, 0.14, 0.76).normalize(),
      };
    }
    if (preset === 'daylight') {
      material.uniforms.uZenithColor.value.setHex(0x2d7bd1);
      material.uniforms.uHorizonColor.value.setHex(0xd4e6f7);
      material.uniforms.uGroundColor.value.setHex(0xc7b195);
      material.uniforms.uSunDir.value.set(0.45, 0.72, 0.52).normalize();
      material.uniforms.uSunColor.value.setHex(0xffffff);
      material.uniforms.uCloudStrength.value = 0.42;
      mesh.visible = true;
      return {
        sunColor: 0xfff8eb,
        sunIntensity: 2.25,
        hemiSky: 0xc9e4ff,
        hemiGround: 0xbca282,
        hemiIntensity: 1.0,
        fogColor: 0xd6e1ea,
        fogNear: 270,
        fogFar: 1180,
        bgColor: 0xcbe0f2,
        skyColor: 0x6db3ec,
        sunDir: new THREE.Vector3(0.45, 0.72, 0.52).normalize(),
      };
    }
    // Flat fast FPS Boost sky
    mesh.visible = false;
    return {
      sunColor: 0xfff5e0,
      sunIntensity: 1.85,
      hemiSky: 0xc7dff5,
      hemiGround: 0xb89b78,
      hemiIntensity: 1.05,
      fogColor: 0xd9cbb5,
      fogNear: 120,
      fogFar: 500,
      bgColor: 0xcde0f0,
      skyColor: 0x7cb4e2,
      sunDir: new THREE.Vector3(0.5, 0.65, 0.5).normalize(),
    };
  };

  return {
    mesh,
    material,
    applyPreset,
    update: (time: number) => {
      material.uniforms.uTime.value = time;
    },
    dispose: () => {
      geo.dispose();
      material.dispose();
    },
  };
}
