import * as THREE from 'three';

/**
 * Enhances a MeshStandardMaterial for architectural structures/walls/props with:
 * - Soft vertical ground-contact ambient occlusion darkening (y < 2.4m)
 * - Subtle wind-blown desert dust/sand accumulation near ground edges
 * - Subtle warm desert bounce light on undersides and lower walls
 */
export function enhanceStructureMaterial(
  mat: THREE.MeshStandardMaterial,
  opts?: {
    aoStrength?: number;
    dustColor?: number;
    dustStrength?: number;
    bounceColor?: number;
    grainStrength?: number;
  }
): THREE.MeshStandardMaterial {
  const aoStrength = opts?.aoStrength ?? 0.34;
  const dustColor = new THREE.Color(opts?.dustColor ?? 0xd2b38a);
  const dustStrength = opts?.dustStrength ?? 0.24;
  const bounceColor = new THREE.Color(opts?.bounceColor ?? 0xe8c390);
  const grainStrength = opts?.grainStrength ?? 0.045;

  mat.customProgramCacheKey = () =>
    `strikepoint_struct_${aoStrength.toFixed(2)}_${dustStrength.toFixed(2)}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDustColor = { value: dustColor };
    shader.uniforms.uBounceColor = { value: bounceColor };
    shader.uniforms.uAoStrength = { value: aoStrength };
    shader.uniforms.uDustStrength = { value: dustStrength };
    shader.uniforms.uGrainStrength = { value: grainStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vStructWorldPos;
        varying vec3 vStructWorldNorm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 swp = modelMatrix * vec4(transformed, 1.0);
        vStructWorldPos = swp.xyz;
        vStructWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uDustColor;
        uniform vec3 uBounceColor;
        uniform float uAoStrength;
        uniform float uDustStrength;
        uniform float uGrainStrength;
        varying vec3 vStructWorldPos;
        varying vec3 vStructWorldNorm;
        float spHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        // Ground-contact AO darkening & wind-blown sand dust gradient
        float hAO = smoothstep(0.0, 2.3, vStructWorldPos.y);
        float aoFactor = mix(1.0 - uAoStrength, 1.0, hAO);
        gl_FragColor.rgb *= aoFactor;

        float grain = (spHash(floor(vStructWorldPos.xz * 2.5 + vStructWorldPos.y * 2.0)) - 0.5) * uGrainStrength;
        gl_FragColor.rgb += grain;

        // Subtle dust buildup on lower faces & upward-facing edges
        float dustMask = (1.0 - smoothstep(0.0, 2.8, vStructWorldPos.y)) * uDustStrength;
        float topDust = max(vStructWorldNorm.y, 0.0) * 0.14 * uDustStrength;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uDustColor * aoFactor, clamp(dustMask + topDust, 0.0, 0.42));

        // Warm sunlit desert bounce light from below
        float bounceMask = max(-vStructWorldNorm.y, 0.0) * 0.12 + (1.0 - smoothstep(0.0, 4.5, vStructWorldPos.y)) * 0.05;
        gl_FragColor.rgb += uBounceColor * bounceMask * 0.45;
        #include <dithering_fragment>`
      );
  };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Enhances a player/bot MeshStandardMaterial with:
 * - Crisp view-angle Fresnel rim glow (team-colored tactical silhouette pop!)
 * - Soft ambient lift so soldiers remain readable in shadows
 */
export function enhanceCharacterMaterial(
  mat: THREE.MeshStandardMaterial,
  rimColorHex: number,
  rimStrength = 0.55
): THREE.MeshStandardMaterial {
  const rimCol = new THREE.Color(rimColorHex);
  mat.customProgramCacheKey = () =>
    `strikepoint_char_${rimColorHex.toString(16)}_${rimStrength.toFixed(2)}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimCol };
    shader.uniforms.uRimStrength = { value: rimStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCharWorldPos;
        varying vec3 vCharWorldNorm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 cwp = modelMatrix * vec4(transformed, 1.0);
        vCharWorldPos = cwp.xyz;
        vCharWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimColor;
        uniform float uRimStrength;
        varying vec3 vCharWorldPos;
        varying vec3 vCharWorldNorm;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        vec3 cV = normalize(cameraPosition - vCharWorldPos);
        vec3 cN = normalize(vCharWorldNorm);
        float cFresnel = pow(1.0 - max(dot(cN, cV), 0.0), 3.0);
        float upBoost = 0.65 + 0.35 * max(cN.y, 0.0);
        gl_FragColor.rgb += uRimColor * cFresnel * uRimStrength * upBoost;
        #include <dithering_fragment>`
      );
  };
  mat.needsUpdate = true;
  return mat;
}
