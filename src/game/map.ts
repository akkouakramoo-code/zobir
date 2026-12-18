import * as THREE from 'three';
import {
  buildFoliageSystem,
  FoliageSystem,
  PlantPlacement,
  TreePlacement,
} from './foliage';
import { ProceduralTextures } from './textures';
import { RadarBox } from './types';
import {
  AnimatedFountainSystem,
  createAnimatedFountain,
  WaterLightingConfig,
} from './waterShader';
import { enhanceStructureMaterial } from './worldShaders';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  wallRun: boolean;
  shootable: boolean;
  mesh?: THREE.Mesh;
  stamp?: number;
}

export interface RaycastHit {
  distance: number;
  px: number;
  py: number;
  pz: number;
  nx: number;
  ny: number;
  nz: number;
}

export interface HealthPickupItem {
  id: number;
  pos: THREE.Vector3;
  kind: 'medkit' | 'full_pack';
  healAmount: number;
  armorAmount: number;
  respawnDuration: number;
  respawnTimer: number;
  active: boolean;
  group: THREE.Group;
  ring: THREE.Mesh;
  baseY: number;
}

export interface BuiltMap {
  group: THREE.Group;
  colliders: ColliderBox[];
  shootMeshes: THREE.Object3D[];
  radarBoxes: RadarBox[];
  healthPickups: HealthPickupItem[];
  playerSpawn: THREE.Vector3;
  alphaSpawns: THREE.Vector3[];
  bravoSpawns: THREE.Vector3[];
  botSpawns: THREE.Vector3[];
  mapSize: number;
  borderLimit: number;
  queryColliders: (minX: number, maxX: number, minZ: number, maxZ: number) => ColliderBox[];
  raycastWorld: (
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ) => RaycastHit | null;
  setLowSpecMode: (low: boolean) => void;
  update: (dt: number, elapsed: number) => void;
  syncWaterLighting: (cfg: WaterLightingConfig) => void;
  dispose: () => void;
}

// Deterministic fast PRNG for clean repeatable map layout
function createRng(seedInit = 42069) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export function buildDustlineMap(textures: ProceduralTextures): BuiltMap {
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const shootMeshes: THREE.Object3D[] = [];
  const radarBoxes: RadarBox[] = [];
  const healthPickups: HealthPickupItem[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const rand = createRng(98765);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Keep track of building/solid footprints so trees/plants never spawn inside walls
  const noPlantZones: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  const markNoPlant = (cx: number, cz: number, hw: number, hd: number) => {
    noPlantZones.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
  };
  const isClearForPlant = (x: number, z: number, pad = 2.0): boolean => {
    // Keep clear of central oasis water basin
    if (Math.abs(x) < 22.5 && Math.abs(z) < 22.5) return false;
    // Keep clear of main cross-town road lanes
    if (Math.abs(x) < 12.5 || Math.abs(z) < 12.5) return false;
    for (const zbox of noPlantZones) {
      if (
        x >= zbox.minX - pad &&
        x <= zbox.maxX + pad &&
        z >= zbox.minZ - pad &&
        z <= zbox.maxZ + pad
      ) {
        return false;
      }
    }
    return true;
  };

  // 1000m × 1000m playable mega-map (3× the surface area of the previous 580×580 map!)
  const mapHalf = 500;
  const borderLimit = 491.5;

  // Scale tiled surface repeats cleanly across the sprawling 1000×1000 world
  textures.floorTile.repeat.set(192, 192);
  textures.desertGround.repeat.set(175, 175);

  // Shared materials enhanced with custom GLSL ground-AO, sand-dust & bounce shaders
  const wallMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        map: textures.sandstone,
        roughness: 0.88,
        metalness: 0.04,
      }),
      { aoStrength: 0.38, dustStrength: 0.28 }
    )
  );
  const housePlasterMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xe3cfaf,
        map: textures.sandstone,
        roughness: 0.9,
        metalness: 0.02,
      }),
      { aoStrength: 0.4, dustStrength: 0.26 }
    )
  );
  const houseWarmMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xd9b38c,
        map: textures.sandstone,
        roughness: 0.9,
        metalness: 0.02,
      }),
      { aoStrength: 0.4, dustStrength: 0.26 }
    )
  );
  const houseSageMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xc8cbb6,
        map: textures.sandstone,
        roughness: 0.9,
        metalness: 0.02,
      }),
      { aoStrength: 0.38, dustStrength: 0.22 }
    )
  );
  const terracottaMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xb55d42,
        roughness: 0.85,
        metalness: 0.05,
      }),
      { aoStrength: 0.24, dustStrength: 0.2 }
    )
  );
  const wallDarkMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        map: textures.sandstoneDark,
        roughness: 0.8,
        metalness: 0.08,
      }),
      { aoStrength: 0.36, dustStrength: 0.22 }
    )
  );
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.floorTile,
      roughness: 0.86,
      metalness: 0.04,
    })
  );
  const grassGroundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x62733c,
      roughness: 0.95,
      metalness: 0.0,
    })
  );
  const desertMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.desertGround,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b4742,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const roadStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2c78c,
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  const woodCrateMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        map: textures.crateWood,
        roughness: 0.82,
        metalness: 0.05,
      }),
      { aoStrength: 0.3, dustStrength: 0.16 }
    )
  );
  const shutterWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3c24,
      roughness: 0.86,
      metalness: 0.04,
    })
  );
  const metalCrateMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        map: textures.crateMetal,
        roughness: 0.42,
        metalness: 0.72,
      }),
      { aoStrength: 0.28, dustStrength: 0.18 }
    )
  );
  const blueContainerMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x2a5173,
        roughness: 0.56,
        metalness: 0.48,
      }),
      { aoStrength: 0.32, dustStrength: 0.2 }
    )
  );
  const rustContainerMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x7c3e2f,
        roughness: 0.62,
        metalness: 0.42,
      }),
      { aoStrength: 0.32, dustStrength: 0.22 }
    )
  );
  const oliveContainerMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x4b5c3e,
        roughness: 0.6,
        metalness: 0.4,
      }),
      { aoStrength: 0.32, dustStrength: 0.2 }
    )
  );
  const wallRunMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.wallRunPanel,
      roughness: 0.34,
      metalness: 0.68,
    })
  );
  const amberTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.32,
      metalness: 0.45,
    })
  );
  const hazardBorderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x78350f,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.35,
    })
  );
  const borderBeaconMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xf59e0b })
  );
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb08b63,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    })
  );
  const tarpBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x355770,
      roughness: 0.9,
      side: THREE.DoubleSide,
    })
  );
  const tarpRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8a3d33,
      roughness: 0.9,
      side: THREE.DoubleSide,
    })
  );
  const tarpSandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb89a67,
      roughness: 0.92,
      side: THREE.DoubleSide,
    })
  );
  const marbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9e2d4,
      roughness: 0.36,
      metalness: 0.12,
    })
  );
  const vehicleTanMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({ color: 0xb59f75, roughness: 0.62, metalness: 0.25 }),
      { aoStrength: 0.35, dustStrength: 0.28 }
    )
  );
  const wheelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.92 }));
  const glassDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d2c3a, roughness: 0.14, metalness: 0.85 }));
  const lampGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd27d }));
  const concreteMat = trackMat(
    enhanceStructureMaterial(
      new THREE.MeshStandardMaterial({ color: 0x9b958b, roughness: 0.9, metalness: 0.04 }),
      { aoStrength: 0.42, dustStrength: 0.24 }
    )
  );
  const barrelRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9f2d28, roughness: 0.46, metalness: 0.55 }));
  const barrelBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x265c87, roughness: 0.48, metalness: 0.55 }));

  // Medkit shared materials
  const medWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.12 })
  );
  const medCrossRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.45, roughness: 0.35 })
  );
  const medFullCaseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f766e, emissive: 0x115e59, emissiveIntensity: 0.3, roughness: 0.26, metalness: 0.38 })
  );
  const medFullCrossMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.7, roughness: 0.25 })
  );
  const medGoldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.22 })
  );

  // Foliage placement arrays fed to buildFoliageSystem()
  const palms: TreePlacement[] = [];
  const olives: TreePlacement[] = [];
  const cypresses: TreePlacement[] = [];
  const bushes: PlantPlacement[] = [];
  const agaves: PlantPlacement[] = [];
  const grassTufts: PlantPlacement[] = [];

  // Vast surrounding desert valley floor
  const outerGround = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3400, 3400)),
    desertMat
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.08;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // Main playable town courtyard floor (1000×1000m!)
  const arenaFloor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(mapHalf * 2 + 12, mapHalf * 2 + 12)),
    floorMat
  );
  arenaFloor.rotation.x = -Math.PI / 2;
  arenaFloor.position.y = 0;
  arenaFloor.receiveShadow = true;
  group.add(arenaFloor);
  shootMeshes.push(arenaFloor);

  // Subtle green park/oasis ground lawns inside botanical & garden districts
  const addLawnPatch = (x: number, z: number, w: number, d: number) => {
    const lawn = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), grassGroundMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(x, 0.018, z);
    lawn.receiveShadow = true;
    group.add(lawn);
  };
  addLawnPatch(0, 0, 74, 74); // Oasis central lawn rim
  addLawnPatch(365, -365, 195, 195); // NE Botanical Estate & Olive Grove
  addLawnPatch(-365, 365, 150, 150); // SW Oasis Village park
  addLawnPatch(-112, -262, 62, 54);
  addLawnPatch(112, 262, 62, 54);

  // Cross-town tactical roads + ring road linking EVERY outer district seamlessly!
  const addRoad = (x: number, z: number, w: number, d: number, vertical: boolean) => {
    const road = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, 0.025, z);
    road.receiveShadow = true;
    group.add(road);

    const stripe = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(vertical ? 0.55 : w - 12, vertical ? d - 12 : 0.55)),
      roadStripeMat
    );
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(x, 0.032, z);
    group.add(stripe);
  };
  // 4 Grand Cardinal Boulevards all the way to the 1000×1000 border
  addRoad(0, -262, 18, 456, true);
  addRoad(0, 262, 18, 456, true);
  addRoad(-262, 0, 456, 18, false);
  addRoad(262, 0, 456, 18, false);

  // Outer District Ring Highway (±265m) connecting NW / NE / SW / SE districts
  addRoad(0, -265, 545, 14, false);
  addRoad(0, 265, 545, 14, false);
  addRoad(-265, 0, 14, 545, true);
  addRoad(265, 0, 14, 545, true);

  // Distant monumental desert mesas framing the massive horizon
  const mesaCount = 30;
  for (let i = 0; i < mesaCount; i++) {
    const a = (i / mesaCount) * Math.PI * 2;
    const dist = 710 + (i % 3) * 110;
    const w = 135 + (i % 4) * 42;
    const h = 72 + (i % 5) * 28;
    const mesa = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(w * 0.34, w * 0.58, h, 7)),
      rockMat
    );
    mesa.position.set(Math.cos(a) * dist, h * 0.5 - 3, Math.sin(a) * dist);
    mesa.rotation.y = a * 1.4;
    group.add(mesa);
  }

  // Helper: place solid AABB blocks
  const addBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    opts?: {
      wallRun?: boolean;
      noRadar?: boolean;
      capTrim?: boolean;
      castShadow?: boolean;
      shootable?: boolean;
    }
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y + h * 0.5, z);
    mesh.castShadow = opts?.castShadow !== false;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (opts?.shootable !== false) shootMeshes.push(mesh);

    if (opts?.capTrim) {
      const cap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(w + 0.24, 0.36, d + 0.24)),
        wallDarkMat
      );
      cap.position.set(x, y + h + 0.18, z);
      cap.castShadow = false;
      cap.receiveShadow = true;
      group.add(cap);
    }

    colliders.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minY: y,
      maxY: y + h,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      wallRun: !!opts?.wallRun,
      shootable: opts?.shootable !== false,
      mesh,
    });

    if (y < 2.2) markNoPlant(x, z, w * 0.5, d * 0.5);

    if (!opts?.noRadar && y < 3.6) {
      radarBoxes.push({ x, z, w, d, wallRun: !!opts?.wallRun, low: h <= 2.5 });
    }
    return mesh;
  };

  // Invisible solid barrier collider (anti-glitch / anti-escape border)
  const addInvisibleBarrier = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number
  ) => {
    colliders.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minY: y,
      maxY: y + h,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      wallRun: false,
      shootable: false,
    });
  };

  // Helper: Enterable CS-style Mediterranean House with doorways, windows, walkable roof & AC units
  const addEnterableHouse = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    wallH: number,
    accentRoof: THREE.Material,
    opts?: {
      awningSide?: 'south' | 'north' | 'east' | 'west';
      wallRunOuter?: boolean;
      warm?: boolean;
      sage?: boolean;
    }
  ) => {
    const t = 0.95;
    const doorW = 4.6;
    const halfW = w * 0.5;
    const halfD = d * 0.5;
    const sideLenX = (w - doorW) * 0.5;
    const sideLenZ = (d - doorW) * 0.5;
    const bodyMat = opts?.sage ? houseSageMat : opts?.warm ? houseWarmMat : housePlasterMat;

    markNoPlant(cx, cz, halfW + 4.5, halfD + 4.5);

    // North wall with doorway
    addBox(cx - (doorW + sideLenX) * 0.5, 0, cz - halfD, sideLenX, wallH, t, bodyMat, {
      wallRun: opts?.wallRunOuter,
      castShadow: false,
    });
    addBox(cx + (doorW + sideLenX) * 0.5, 0, cz - halfD, sideLenX, wallH, t, bodyMat, {
      wallRun: opts?.wallRunOuter,
      castShadow: false,
    });
    addBox(cx, wallH - 1.7, cz - halfD, doorW, 1.7, t, wallMat, { noRadar: true, castShadow: false });

    // South wall with doorway
    addBox(cx - (doorW + sideLenX) * 0.5, 0, cz + halfD, sideLenX, wallH, t, bodyMat, {
      wallRun: opts?.wallRunOuter,
      castShadow: false,
    });
    addBox(cx + (doorW + sideLenX) * 0.5, 0, cz + halfD, sideLenX, wallH, t, bodyMat, {
      wallRun: opts?.wallRunOuter,
      castShadow: false,
    });
    addBox(cx, wallH - 1.7, cz + halfD, doorW, 1.7, t, wallMat, { noRadar: true, castShadow: false });

    // West wall with doorway
    addBox(cx - halfW, 0, cz - (doorW + sideLenZ) * 0.5, t, wallH, sideLenZ, bodyMat, {
      wallRun: opts?.wallRunOuter,
      castShadow: false,
    });
    addBox(cx - halfW, 0, cz + (doorW + sideLenZ) * 0.5, t, wallH, sideLenZ, bodyMat, {
      wallRun: opts?.wallRunOuter,
      castShadow: false,
    });
    addBox(cx - halfW, wallH - 1.7, cz, t, 1.7, doorW, wallMat, { noRadar: true, castShadow: false });

    // East wall with wide shooting window
    addBox(cx + halfW, 0, cz - (doorW + sideLenZ) * 0.5, t, wallH, sideLenZ, bodyMat, {
      wallRun: opts?.wallRunOuter,
      castShadow: false,
    });
    addBox(cx + halfW, 0, cz + (doorW + sideLenZ) * 0.5, t, wallH, sideLenZ, bodyMat, {
      wallRun: opts?.wallRunOuter,
      castShadow: false,
    });
    addBox(cx + halfW, 0, cz, t, 1.2, doorW, wallDarkMat, { noRadar: true, castShadow: false });
    addBox(cx + halfW, wallH - 1.6, cz, t, 1.6, doorW, wallMat, { noRadar: true, castShadow: false });

    // Walkable flat rooftop + parapet
    addBox(cx, wallH, cz, w + 1.0, 0.58, d + 1.0, wallDarkMat, { noRadar: true, castShadow: false });
    addBox(cx, wallH + 0.58, cz - halfD, w + 0.6, 1.15, 0.58, accentRoof, { noRadar: true, castShadow: false });
    addBox(cx, wallH + 0.58, cz + halfD, w + 0.6, 1.15, 0.58, accentRoof, { noRadar: true, castShadow: false });
    addBox(cx - halfW, wallH + 0.58, cz, 0.58, 1.15, d + 0.4, accentRoof, { noRadar: true, castShadow: false });
    addBox(cx + halfW, wallH + 0.58, cz, 0.58, 1.15, d + 0.4, accentRoof, { noRadar: true, castShadow: false });

    // Window shutters
    const shutterGeo = trackGeo(new THREE.BoxGeometry(0.18, 1.9, 0.9));
    const sh1 = new THREE.Mesh(shutterGeo, shutterWoodMat);
    sh1.position.set(cx + halfW + 0.52, 2.45, cz - doorW * 0.5 - 0.52);
    group.add(sh1);
    const sh2 = sh1.clone();
    sh2.position.z = cz + doorW * 0.5 + 0.52;
    group.add(sh2);

    // Rooftop AC unit & water tank
    const ac = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.25, 1.5)), metalCrateMat);
    ac.position.set(cx + halfW * 0.42, wallH + 1.2, cz - halfD * 0.35);
    group.add(ac);
    const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.85, 0.85, 2.1, 8)), blueContainerMat);
    tank.position.set(cx - halfW * 0.46, wallH + 1.65, cz + halfD * 0.35);
    group.add(tank);

    // Interior tactical cover crate
    addBox(cx + 2.4, 0, cz - 1.8, 2.2, 1.5, 2.2, woodCrateMat, { castShadow: false });

    // Exterior step-up crate stairs to rooftop
    addBox(cx - halfW - 1.7, 0, cz + 2.8, 2.5, 1.5, 2.8, woodCrateMat, { castShadow: false });
    addBox(cx - halfW - 1.7, 1.5, cz - 0.2, 2.5, 1.7, 2.8, woodCrateMat, { castShadow: false });
    addBox(cx - halfW - 1.7, 3.2, cz - 3.2, 2.5, 1.7, 2.8, woodCrateMat, { castShadow: false });

    if (opts?.awningSide) {
      const awning = new THREE.Mesh(
        trackGeo(
          new THREE.PlaneGeometry(
            opts.awningSide === 'east' || opts.awningSide === 'west' ? 4.4 : w * 0.62,
            opts.awningSide === 'east' || opts.awningSide === 'west' ? d * 0.58 : 4.4
          )
        ),
        opts.warm ? tarpRedMat : opts.sage ? tarpSandMat : tarpBlueMat
      );
      awning.rotation.x = -Math.PI / 2;
      if (opts.awningSide === 'south') awning.position.set(cx, 4.1, cz + halfD + 2.2);
      else if (opts.awningSide === 'north') awning.position.set(cx, 4.1, cz - halfD - 2.2);
      else if (opts.awningSide === 'east') awning.position.set(cx + halfW + 2.2, 4.1, cz);
      else awning.position.set(cx - halfW - 2.2, 4.1, cz);
      group.add(awning);
    }
  };

  const addWatchtower = (x: number, z: number, height = 26) => {
    addBox(x, 0, z, 12, height, 12, wallMat, { noRadar: false, capTrim: true });
    const roof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(14.5, 1.3, 14.5)),
      terracottaMat
    );
    roof.position.set(x, height + 0.65, z);
    group.add(roof);
  };

  const addMarketStall = (x: number, z: number, mat: THREE.Material) => {
    addBox(x, 0, z, 6.2, 1.3, 2.2, woodCrateMat, { castShadow: false });
    const roof = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.6, 4.8)), mat);
    roof.rotation.x = -Math.PI / 2;
    roof.position.set(x, 3.8, z);
    group.add(roof);
  };

  const addArchway = (x: number, z: number, rotateY: boolean) => {
    const span = 22;
    const h = 11.5;
    if (!rotateY) {
      addBox(x - span * 0.5, 0, z, 3.2, h, 3.2, wallMat, { capTrim: true, castShadow: false });
      addBox(x + span * 0.5, 0, z, 3.2, h, 3.2, wallMat, { capTrim: true, castShadow: false });
      addBox(x, h - 2.6, z, span + 4.4, 2.6, 3.4, wallDarkMat, { noRadar: true, castShadow: false });
      addBox(x, h, z, span + 5.2, 0.85, 3.8, terracottaMat, { noRadar: true, castShadow: false });
    } else {
      addBox(x, 0, z - span * 0.5, 3.2, h, 3.2, wallMat, { capTrim: true, castShadow: false });
      addBox(x, 0, z + span * 0.5, 3.2, h, 3.2, wallMat, { capTrim: true, castShadow: false });
      addBox(x, h - 2.6, z, 3.4, 2.6, span + 4.4, wallDarkMat, { noRadar: true, castShadow: false });
      addBox(x, h, z, 3.8, 0.85, span + 5.2, terracottaMat, { noRadar: true, castShadow: false });
    }
  };

  const wheelGeoShared = trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 0.52, 10));
  const hlGeoShared = trackGeo(new THREE.BoxGeometry(0.45, 0.24, 0.12));
  const addDesertTruck = (x: number, z: number, yawRad: number) => {
    const vg = new THREE.Group();
    vg.position.set(x, 0, z);
    vg.rotation.y = yawRad;

    const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 1.35, 6.8)), vehicleTanMat);
    chassis.position.set(0, 1.3, 0);
    chassis.receiveShadow = true;
    vg.add(chassis);

    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.15, 1.35, 3.2)), vehicleTanMat);
    cab.position.set(0, 2.55, -0.4);
    vg.add(cab);

    const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.72, 0.14)), glassDarkMat);
    windshield.position.set(0, 2.62, -2.02);
    vg.add(windshield);

    const rack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.25, 2.2)), wallDarkMat);
    rack.position.set(0, 3.3, -0.4);
    vg.add(rack);

    const wheelSpots: [number, number][] = [
      [-1.72, -2.15],
      [1.72, -2.15],
      [-1.72, 2.05],
      [1.72, 2.05],
    ];
    for (const [wx, wz] of wheelSpots) {
      const wMesh = new THREE.Mesh(wheelGeoShared, wheelMat);
      wMesh.rotation.z = Math.PI / 2;
      wMesh.position.set(wx, 0.68, wz);
      vg.add(wMesh);
    }

    const hl1 = new THREE.Mesh(hlGeoShared, lampGlowMat);
    hl1.position.set(-1.1, 1.45, -3.42);
    vg.add(hl1);
    const hl2 = hl1.clone();
    hl2.position.x = 1.1;
    vg.add(hl2);

    group.add(vg);
    shootMeshes.push(chassis, cab);

    const rotated = Math.abs(Math.sin(yawRad)) > 0.7;
    const colW = rotated ? 6.9 : 3.7;
    const colD = rotated ? 3.7 : 6.9;
    markNoPlant(x, z, colW * 0.5 + 1.5, colD * 0.5 + 1.5);
    colliders.push({
      minX: x - colW * 0.5,
      maxX: x + colW * 0.5,
      minY: 0,
      maxY: 3.1,
      minZ: z - colD * 0.5,
      maxZ: z + colD * 0.5,
      wallRun: false,
      shootable: true,
    });
    radarBoxes.push({ x, z, w: colW, d: colD, low: true });
  };

  // Tactical 3D Healing Item Builder
  let nextPickupId = 1;
  const medBoxGeo = trackGeo(new THREE.BoxGeometry(1.05, 0.62, 0.78));
  const medCrossBarGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.14, 0.1));
  const medCrossBarVGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.46, 0.1));
  const medHandleGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.12, 0.12));
  const medRingGeo = trackGeo(new THREE.RingGeometry(0.85, 1.12, 20));
  const medRingRedMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })
  );
  const medRingGreenMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
  );

  const addHealthPickup = (x: number, y: number, z: number, kind: 'medkit' | 'full_pack') => {
    const isFull = kind === 'full_pack';
    const pg = new THREE.Group();
    const baseY = y + 0.85;
    pg.position.set(x, baseY, z);
    pg.add(new THREE.Mesh(medBoxGeo, isFull ? medFullCaseMat : medWhiteMat));
    const crossMat = isFull ? medFullCrossMat : medCrossRedMat;
    const cf1 = new THREE.Mesh(medCrossBarGeo, crossMat);
    cf1.position.set(0, 0, 0.395);
    const cf2 = new THREE.Mesh(medCrossBarVGeo, crossMat);
    cf2.position.set(0, 0, 0.395);
    const cb1 = cf1.clone();
    cb1.position.z = -0.395;
    const cb2 = cf2.clone();
    cb2.position.z = -0.395;
    const handle = new THREE.Mesh(medHandleGeo, isFull ? medGoldTrimMat : wallDarkMat);
    handle.position.set(0, 0.37, 0);
    pg.add(cf1, cf2, cb1, cb2, handle);
    if (isFull) {
      const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.09, 0.1, 0.82)), medGoldTrimMat);
      band.position.y = -0.18;
      pg.add(band);
    }
    const ring = new THREE.Mesh(medRingGeo, isFull ? medRingGreenMat : medRingRedMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.08, z);
    group.add(pg, ring);
    healthPickups.push({
      id: nextPickupId++,
      pos: new THREE.Vector3(x, y, z),
      kind,
      healAmount: isFull ? 100 : 45,
      armorAmount: isFull ? 50 : 0,
      respawnDuration: isFull ? 28 : 18,
      respawnTimer: 0,
      active: true,
      group: pg,
      ring,
      baseY,
    });
  };

  // ─── HARD UN-GLITCHABLE 1000×1000 PERIMETER FORTRESS ───────────
  const perimH = 30;
  const perimThick = 8;
  addBox(0, 0, -mapHalf, mapHalf * 2 + 10, perimH, perimThick, wallMat, { capTrim: true, castShadow: false });
  addBox(0, 0, mapHalf, mapHalf * 2 + 10, perimH, perimThick, wallMat, { capTrim: true, castShadow: false });
  addBox(-mapHalf, 0, 0, perimThick, perimH, mapHalf * 2 + 10, wallMat, { capTrim: true, castShadow: false });
  addBox(mapHalf, 0, 0, perimThick, perimH, mapHalf * 2 + 10, wallMat, { capTrim: true, castShadow: false });

  const curbDist = mapHalf - 4.8;
  addBox(0, 0, -curbDist, mapHalf * 2 - 4, 0.85, 1.4, hazardBorderMat, { noRadar: true, castShadow: false });
  addBox(0, 0, curbDist, mapHalf * 2 - 4, 0.85, 1.4, hazardBorderMat, { noRadar: true, castShadow: false });
  addBox(-curbDist, 0, 0, 1.4, 0.85, mapHalf * 2 - 4, hazardBorderMat, { noRadar: true, castShadow: false });
  addBox(curbDist, 0, 0, 1.4, 0.85, mapHalf * 2 - 4, hazardBorderMat, { noRadar: true, castShadow: false });

  // Tall invisible anti-escape / anti-walljump border walls (y = 0..160)
  const invisDist = borderLimit + 2.6;
  addInvisibleBarrier(0, 0, -invisDist, mapHalf * 2 + 24, 160, 4);
  addInvisibleBarrier(0, 0, invisDist, mapHalf * 2 + 24, 160, 4);
  addInvisibleBarrier(-invisDist, 0, 0, 4, 160, mapHalf * 2 + 24);
  addInvisibleBarrier(invisDist, 0, 0, 4, 160, mapHalf * 2 + 24);

  // Glowing border beacon poles every 100m
  const beaconGeo = trackGeo(new THREE.BoxGeometry(1.0, 6.2, 1.0));
  const beaconCapGeo = trackGeo(new THREE.BoxGeometry(1.3, 0.8, 1.3));
  for (let p = -480; p <= 480; p += 100) {
    const spots: [number, number][] = [
      [p, -curbDist],
      [p, curbDist],
      [-curbDist, p],
      [curbDist, p],
    ];
    for (const [bx, bz] of spots) {
      const pole = new THREE.Mesh(beaconGeo, wallDarkMat);
      pole.position.set(bx, 3.1, bz);
      const cap = new THREE.Mesh(beaconCapGeo, borderBeaconMat);
      cap.position.set(bx, 6.5, bz);
      group.add(pole, cap);
    }
  }

  // Fortress bastions & corner watchtowers around the 1000×1000 perimeter
  const cornerTowers: [number, number][] = [
    [-490, -490], [490, -490], [-490, 490], [490, 490],
    [0, -490], [0, 490], [-490, 0], [490, 0],
    [-265, -490], [265, -490], [-265, 490], [265, 490],
    [-490, -265], [490, -265], [-490, 265], [490, 265],
  ];
  for (const [tx, tz] of cornerTowers) addWatchtower(tx, tz, 34);

  // ─── GRAND CENTRAL ANIMATED OASIS FOUNTAIN LAGOON (0, 0) ───────
  const poolSize = 40;
  const poolHalf = poolSize * 0.5;
  addBox(0, 0, -poolHalf - 1.1, poolSize + 4.4, 1.25, 2.2, marbleMat);
  addBox(0, 0, poolHalf + 1.1, poolSize + 4.4, 1.25, 2.2, marbleMat);
  addBox(-poolHalf - 1.1, 0, 0, 2.2, 1.25, poolSize, marbleMat);
  addBox(poolHalf + 1.1, 0, 0, 2.2, 1.25, poolSize, marbleMat);

  addBox(0, 0, 0, 7.2, 1.8, 7.2, marbleMat, { capTrim: true });
  addBox(0, 1.8, 0, 4.6, 2.8, 4.6, marbleMat, { capTrim: true });
  addBox(0, 4.6, 0, 2.8, 3.2, 2.8, wallDarkMat, { capTrim: true });
  const finial = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(1.15, 0)),
    amberTrimMat
  );
  finial.position.set(0, 9.1, 0);
  group.add(finial);

  const fountain: AnimatedFountainSystem = createAnimatedFountain(0, 0, poolSize);
  group.add(fountain.group);

  // Corner Oasis pillars + lush palms + reed grass ring
  const plazaOffset = poolHalf + 10;
  for (const [px, pz] of [
    [-plazaOffset, -plazaOffset],
    [plazaOffset, -plazaOffset],
    [-plazaOffset, plazaOffset],
    [plazaOffset, plazaOffset],
  ] as [number, number][]) {
    addBox(px, 0, pz, 2.4, 6.2, 2.4, marbleMat, { capTrim: true });
    palms.push({ x: px * 1.15, z: pz * 1.15, height: 14.5 + rand() * 2.5 });
  }
  // Lush animated grass reeds & agave framing the water basin!
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const r = poolHalf + 4.8 + rand() * 6.5;
    const gx = Math.cos(a) * r;
    const gz = Math.sin(a) * r;
    if (Math.abs(gx) > 10 && Math.abs(gz) > 10) {
      grassTufts.push({ x: gx, z: gz, scale: 0.9 + rand() * 0.65, yaw: rand() * 6.28 });
      if (i % 4 === 0) agaves.push({ x: gx + (rand() - 0.5) * 3, z: gz + (rand() - 0.5) * 3, scale: 0.85 + rand() * 0.45 });
    }
  }

  // ─── INNER DUSTLINE OLD TOWN RING ──────────────────────────────
  addEnterableHouse(0, -68, 26, 18, 6.0, terracottaMat, { awningSide: 'south', warm: true });
  addEnterableHouse(0, 68, 26, 18, 6.0, terracottaMat, { awningSide: 'north', warm: true });
  addEnterableHouse(-68, 0, 20, 26, 6.0, wallDarkMat, { awningSide: 'east' });
  addEnterableHouse(68, 0, 20, 26, 6.0, wallDarkMat, { awningSide: 'west' });
  addEnterableHouse(-62, -62, 20, 18, 5.8, terracottaMat, { awningSide: 'east' });
  addEnterableHouse(62, -62, 20, 18, 5.8, terracottaMat, { awningSide: 'west' });
  addEnterableHouse(-62, 62, 20, 18, 5.8, wallDarkMat, { awningSide: 'north', warm: true });
  addEnterableHouse(62, 62, 20, 18, 5.8, wallDarkMat, { awningSide: 'north', warm: true });

  // Grand Boulevard Archways (inner + mid + outer ring entrances!)
  addArchway(0, -44, false);
  addArchway(0, 44, false);
  addArchway(-44, 0, true);
  addArchway(44, 0, true);
  addArchway(0, -245, false);
  addArchway(0, 245, false);
  addArchway(-245, 0, true);
  addArchway(245, 0, true);
  addArchway(0, -395, false);
  addArchway(0, 395, false);
  addArchway(-395, 0, true);
  addArchway(395, 0, true);

  // ─── MID-RING DISTRICTS (Site A, Site B, North Citadel, South Bazaar) ───
  // Site A Fortress (West)
  addEnterableHouse(-165, -90, 26, 20, 6.4, terracottaMat, { awningSide: 'east', wallRunOuter: true });
  addEnterableHouse(-215, -145, 24, 18, 6.0, wallDarkMat, { awningSide: 'south' });
  addEnterableHouse(-165, 88, 24, 20, 5.8, terracottaMat, { awningSide: 'east', warm: true });
  addBox(-195, 0, -118, 12, 3.8, 5.0, rustContainerMat);
  addBox(-182, 0, -106, 4.2, 2.4, 4.2, woodCrateMat);
  addBox(-182, 2.4, -106, 2.6, 2.0, 2.6, woodCrateMat);
  addBox(-210, 0, -102, 11, 3.6, 4.8, blueContainerMat);
  addWatchtower(-245, -120, 18);

  const decalA = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(14, 14)),
    trackMat(new THREE.MeshBasicMaterial({ map: textures.siteMarkerA, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
  );
  decalA.rotation.x = -Math.PI / 2;
  decalA.position.set(-192, 0.045, -132);
  group.add(decalA);

  // Site B Docks (East)
  addEnterableHouse(165, -90, 26, 20, 6.4, wallDarkMat, { awningSide: 'west', wallRunOuter: true });
  addEnterableHouse(215, -145, 24, 18, 6.0, terracottaMat, { awningSide: 'south', warm: true });
  addEnterableHouse(165, 88, 24, 20, 5.8, terracottaMat, { awningSide: 'west' });
  addBox(195, 0, -118, 12, 3.8, 5.0, blueContainerMat);
  addBox(195, 3.8, -118, 11, 3.6, 4.8, metalCrateMat);
  addBox(182, 0, -106, 4.2, 2.4, 4.2, woodCrateMat);
  addBox(210, 0, -102, 11, 3.6, 4.8, rustContainerMat);
  addWatchtower(245, -120, 18);

  const decalB = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(14, 14)),
    trackMat(new THREE.MeshBasicMaterial({ map: textures.siteMarkerB, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
  );
  decalB.rotation.x = -Math.PI / 2;
  decalB.position.set(192, 0.045, -132);
  group.add(decalB);

  // North Citadel & South Bazaar
  addEnterableHouse(-65, -185, 26, 18, 6.4, wallDarkMat, { awningSide: 'south' });
  addEnterableHouse(65, -185, 26, 18, 6.4, wallDarkMat, { awningSide: 'south' });
  addEnterableHouse(0, -228, 34, 20, 7.0, terracottaMat, { awningSide: 'south', warm: true });
  addBox(0, 7.5, -135, 62, 1.4, 7.5, wallDarkMat, { noRadar: true, castShadow: false });
  addBox(-29, 0, -135, 3.2, 7.5, 6.5, wallMat);
  addBox(29, 0, -135, 3.2, 7.5, 6.5, wallMat);

  addEnterableHouse(-65, 185, 26, 18, 6.2, terracottaMat, { awningSide: 'north', warm: true });
  addEnterableHouse(65, 185, 26, 18, 6.2, terracottaMat, { awningSide: 'north', warm: true });
  addEnterableHouse(0, 228, 34, 20, 6.8, wallDarkMat, { awningSide: 'north' });
  addMarketStall(-28, 152, tarpRedMat);
  addMarketStall(28, 152, tarpBlueMat);
  addMarketStall(-28, 168, tarpSandMat);
  addMarketStall(28, 168, tarpRedMat);
  addMarketStall(-115, 128, tarpBlueMat);
  addMarketStall(115, 128, tarpSandMat);

  // Mid-ring townhouses (16 houses filling all mid quadrants!)
  const midHouses: [number, number, number, number, number, boolean, 'north' | 'south' | 'east' | 'west'][] = [
    [-118, -88, 22, 16, 6.2, true, 'east'],
    [118, -88, 22, 16, 6.2, false, 'west'],
    [-118, 88, 22, 16, 5.8, false, 'east'],
    [118, 88, 22, 16, 5.8, true, 'west'],
    [-124, -148, 24, 16, 6.6, false, 'south'],
    [124, -148, 24, 16, 6.6, true, 'south'],
    [-124, 148, 24, 16, 6.2, true, 'north'],
    [124, 148, 24, 16, 6.2, false, 'north'],
    [-218, -56, 22, 16, 6.4, true, 'east'],
    [218, -56, 22, 16, 6.4, false, 'west'],
    [-218, 56, 22, 16, 6.0, false, 'east'],
    [218, 56, 22, 16, 6.0, true, 'west'],
    [-215, 195, 24, 18, 5.8, true, 'east'],
    [215, 195, 24, 18, 5.8, true, 'west'],
    [-215, -225, 24, 18, 5.8, false, 'south'],
    [215, -225, 24, 18, 5.8, false, 'south'],
  ];
  for (const [hx, hz, hw, hd, hh, warm, awning] of midHouses) {
    addEnterableHouse(hx, hz, hw, hd, hh, warm ? terracottaMat : wallDarkMat, { awningSide: awning, warm });
  }

  // ─── 4 NEW OUTER RING MEGA-DISTRICTS (Packing ±290..±470m FULL!) ───

  // 1) NW INDUSTRIAL YARD & SHIPPING PORT (x: -465..-295, z: -465..-295)
  addEnterableHouse(-338, -335, 32, 22, 7.2, wallDarkMat, { awningSide: 'east' });
  addEnterableHouse(-418, -335, 28, 20, 6.8, terracottaMat, { awningSide: 'south' });
  addEnterableHouse(-338, -425, 28, 20, 6.6, wallDarkMat, { awningSide: 'south' });
  addEnterableHouse(-422, -425, 30, 22, 7.0, wallDarkMat, { awningSide: 'east' });
  addWatchtower(-380, -380, 22);
  // Industrial shipping container maze (stacked & angled lanes)
  const nwContainers: [number, number, number, number, number, THREE.Material][] = [
    [-312, -382, 14, 4.6, 0, blueContainerMat],
    [-312, -382, 13, 4.4, 3.8, rustContainerMat],
    [-365, -305, 14, 4.6, 0, metalCrateMat],
    [-395, -305, 14, 4.6, 0, oliveContainerMat],
    [-448, -382, 14, 4.6, 0, rustContainerMat],
    [-448, -382, 12, 4.4, 3.8, blueContainerMat],
    [-380, -455, 16, 4.8, 0, blueContainerMat],
    [-345, -372, 10, 4.2, 0, oliveContainerMat],
  ];
  for (const [cx, cz, cw, cd, cy, cmat] of nwContainers) addBox(cx, cy, cz, cw, 3.8, cd, cmat, { castShadow: false });
  addDesertTruck(-362, -352, 0.12);
  addDesertTruck(-404, -398, Math.PI * 0.52);

  // 2) NE BOTANICAL VILLA ESTATE & OLIVE GROVE (x: +295..+465, z: -465..-295)
  const neVillas: [number, number, number, number, 'north' | 'south' | 'east' | 'west'][] = [
    [332, -328, 24, 18, 'west'],
    [422, -328, 24, 18, 'south'],
    [332, -422, 26, 18, 'north'],
    [422, -422, 26, 18, 'west'],
    [378, -376, 22, 16, 'south'],
  ];
  for (const [vx, vz, vw, vd, awn] of neVillas) {
    addEnterableHouse(vx, vz, vw, vd, 6.2, terracottaMat, { awningSide: awn, sage: true });
  }
  addMarketStall(378, -338, tarpBlueMat);
  addMarketStall(378, -412, tarpSandMat);
  addDesertTruck(318, -375, -0.05);
  // Dense NE olive orchard & lush swaying grass meadow
  for (let gx = 305; gx <= 462; gx += 26) {
    for (let gz = -462; gz <= -305; gz += 26) {
      if (isClearForPlant(gx, gz, 3.5)) {
        olives.push({ x: gx + (rand() - 0.5) * 6, z: gz + (rand() - 0.5) * 6, height: 7.2 + rand() * 3.0 });
      }
    }
  }

  // 3) SW DESERT MARKET VILLAGE & MOTOR POOL (x: -465..-295, z: +295..+465)
  const swHouses: [number, number, number, number, boolean, 'north' | 'south' | 'east' | 'west'][] = [
    [-330, 326, 24, 18, true, 'east'],
    [-424, 326, 24, 18, false, 'south'],
    [-330, 424, 24, 18, false, 'north'],
    [-424, 424, 26, 18, true, 'east'],
    [-376, 376, 22, 18, true, 'north'],
    [-456, 376, 18, 22, false, 'east'],
  ];
  for (const [hx, hz, hw, hd, warm, awn] of swHouses) {
    addEnterableHouse(hx, hz, hw, hd, 6.0, warm ? terracottaMat : wallDarkMat, { awningSide: awn, warm });
  }
  addMarketStall(-352, 352, tarpRedMat);
  addMarketStall(-402, 352, tarpBlueMat);
  addMarketStall(-352, 402, tarpSandMat);
  addMarketStall(-402, 402, tarpRedMat);
  addDesertTruck(-318, 378, 0);
  addDesertTruck(-376, 448, Math.PI / 2);

  // 4) SE FORTRESS BARRACKS & FUEL DEPOT (x: +295..+465, z: +295..+465)
  addEnterableHouse(336, 336, 28, 20, 6.8, wallDarkMat, { awningSide: 'west' });
  addEnterableHouse(424, 336, 28, 20, 6.6, terracottaMat, { awningSide: 'north' });
  addEnterableHouse(336, 424, 28, 20, 6.6, terracottaMat, { awningSide: 'east', warm: true });
  addEnterableHouse(424, 424, 28, 20, 6.8, wallDarkMat, { awningSide: 'west' });
  addWatchtower(380, 380, 24);
  const seContainers: [number, number, number, number, THREE.Material][] = [
    [310, 380, 14, 4.6, oliveContainerMat],
    [450, 380, 14, 4.6, rustContainerMat],
    [380, 310, 14, 4.6, blueContainerMat],
    [380, 450, 14, 4.6, metalCrateMat],
  ];
  for (const [cx, cz, cw, cd, cmat] of seContainers) addBox(cx, 0, cz, cw, 3.8, cd, cmat, { castShadow: false });
  addDesertTruck(362, 350, -0.2);
  addDesertTruck(408, 406, 2.9);

  // ─── OUTER CARDINAL CORRIDOR VILLAGES (Filling N/S/E/W gaps!) ──
  const cardinalTowns: [number, number, number, number, boolean, 'north' | 'south' | 'east' | 'west'][] = [
    // North Avenue (z = -310..-455)
    [-58, -328, 24, 18, true, 'east'], [58, -328, 24, 18, false, 'west'],
    [-125, -335, 24, 18, false, 'south'], [125, -335, 24, 18, true, 'south'],
    [-195, -335, 24, 18, true, 'south'], [195, -335, 24, 18, false, 'south'],
    [-58, -422, 26, 18, false, 'south'], [58, -422, 26, 18, true, 'south'],
    [-142, -425, 24, 18, true, 'east'], [142, -425, 24, 18, false, 'west'],
    [-212, -422, 24, 18, false, 'east'], [212, -422, 24, 18, true, 'west'],
    // South Avenue (z = +310..+455)
    [-58, 328, 24, 18, false, 'east'], [58, 328, 24, 18, true, 'west'],
    [-125, 335, 24, 18, true, 'north'], [125, 335, 24, 18, false, 'north'],
    [-195, 335, 24, 18, false, 'north'], [195, 335, 24, 18, true, 'north'],
    [-58, 422, 26, 18, true, 'north'], [58, 422, 26, 18, false, 'north'],
    [-142, 425, 24, 18, false, 'east'], [142, 425, 24, 18, true, 'west'],
    [-212, 422, 24, 18, true, 'east'], [212, 422, 24, 18, false, 'west'],
    // West Avenue (x = -310..-455)
    [-330, -68, 20, 24, true, 'south'], [-330, 68, 20, 24, false, 'north'],
    [-335, -142, 20, 24, false, 'east'], [-335, 142, 20, 24, true, 'east'],
    [-335, -210, 20, 22, true, 'east'], [-335, 210, 20, 22, false, 'east'],
    [-424, -68, 22, 24, false, 'east'], [-424, 68, 22, 24, true, 'east'],
    [-425, -155, 22, 24, true, 'south'], [-425, 155, 22, 24, false, 'north'],
    [-424, -222, 22, 22, false, 'east'], [-424, 222, 22, 22, true, 'east'],
    // East Avenue (x = +310..+455)
    [330, -68, 20, 24, false, 'south'], [330, 68, 20, 24, true, 'north'],
    [335, -142, 20, 24, true, 'west'], [335, 142, 20, 24, false, 'west'],
    [335, -210, 20, 22, false, 'west'], [335, 210, 20, 22, true, 'west'],
    [424, -68, 22, 24, true, 'west'], [424, 68, 22, 24, false, 'west'],
    [425, -155, 22, 24, false, 'south'], [425, 155, 22, 24, true, 'north'],
    [424, -222, 22, 22, true, 'west'], [424, 222, 22, 22, false, 'west'],
  ];
  for (const [hx, hz, hw, hd, warm, awn] of cardinalTowns) {
    addEnterableHouse(hx, hz, hw, hd, 6.0 + (Math.abs(hx + hz) % 3) * 0.45, warm ? terracottaMat : wallDarkMat, {
      awningSide: awn,
      warm,
      sage: !warm && (Math.abs(hx) > 300 && hz < 0),
    });
  }

  // Extra street tactical containers lining outer avenues
  const containerList: [number, number, number, number, THREE.Material][] = [
    [-125, -42, 12, 4.4, blueContainerMat], [125, -42, 12, 4.4, rustContainerMat],
    [-125, 42, 12, 4.4, metalCrateMat], [125, 42, 12, 4.4, blueContainerMat],
    [-150, 185, 12, 4.4, rustContainerMat], [150, 185, 12, 4.4, blueContainerMat],
    [-150, -185, 12, 4.4, metalCrateMat], [150, -185, 12, 4.4, rustContainerMat],
    [-42, 118, 11, 4.0, blueContainerMat], [42, 118, 11, 4.0, rustContainerMat],
    [-42, -118, 11, 4.0, metalCrateMat], [42, -118, 11, 4.0, blueContainerMat],
    [-238, 18, 12, 4.6, rustContainerMat], [238, 18, 12, 4.6, blueContainerMat],
    [-238, -28, 12, 4.6, metalCrateMat], [238, -28, 12, 4.6, rustContainerMat],
    [-92, -378, 12, 4.5, oliveContainerMat], [92, -378, 12, 4.5, rustContainerMat],
    [-92, 378, 12, 4.5, blueContainerMat], [92, 378, 12, 4.5, oliveContainerMat],
    [-378, -96, 12, 4.5, metalCrateMat], [-378, 96, 12, 4.5, blueContainerMat],
    [378, -96, 12, 4.5, rustContainerMat], [378, 96, 12, 4.5, oliveContainerMat],
  ];
  for (const [cx, cz, w, d, mat] of containerList) addBox(cx, 0, cz, w, 3.8, d, mat, { castShadow: false });

  // ─── EPIC AMBER-CHEVRON WALL-SLIDE EXPRESSWAYS (Inner + Outer!) ──
  // Inner expressways
  addBox(-24, 0, -108, 1.8, 9.0, 44, wallRunMat, { wallRun: true, castShadow: false });
  addBox(24, 0, -108, 1.8, 9.0, 44, wallRunMat, { wallRun: true, castShadow: false });
  addBox(-24, 0, 108, 1.8, 9.0, 44, wallRunMat, { wallRun: true, castShadow: false });
  addBox(24, 0, 108, 1.8, 9.0, 44, wallRunMat, { wallRun: true, castShadow: true });
  addBox(-118, 0, -24, 52, 9.0, 1.8, wallRunMat, { wallRun: true, castShadow: false });
  addBox(-118, 0, 24, 52, 9.0, 1.8, wallRunMat, { wallRun: true, castShadow: false });
  addBox(118, 0, -24, 52, 9.0, 1.8, wallRunMat, { wallRun: true, castShadow: false });
  addBox(118, 0, 24, 52, 9.0, 1.8, wallRunMat, { wallRun: true, castShadow: false });

  // Outer highway fast wall-run express tracks!
  addBox(-24, 0, -342, 1.8, 9.5, 68, wallRunMat, { wallRun: true, castShadow: false });
  addBox(24, 0, -342, 1.8, 9.5, 68, wallRunMat, { wallRun: true, castShadow: false });
  addBox(-24, 0, 342, 1.8, 9.5, 68, wallRunMat, { wallRun: true, castShadow: false });
  addBox(24, 0, 342, 1.8, 9.5, 68, wallRunMat, { wallRun: true, castShadow: false });
  addBox(-342, 0, -24, 68, 9.5, 1.8, wallRunMat, { wallRun: true, castShadow: false });
  addBox(-342, 0, 24, 68, 9.5, 1.8, wallRunMat, { wallRun: true, castShadow: false });
  addBox(342, 0, -24, 68, 9.5, 1.8, wallRunMat, { wallRun: true, castShadow: false });
  addBox(342, 0, 24, 68, 9.5, 1.8, wallRunMat, { wallRun: true, castShadow: false });

  // Perimeter ring express walls
  addBox(-468, 0, 0, 2.0, 10.0, 118, wallRunMat, { wallRun: true, castShadow: false });
  addBox(468, 0, 0, 2.0, 10.0, 118, wallRunMat, { wallRun: true, castShadow: false });
  addBox(0, 0, -468, 118, 10.0, 2.0, wallRunMat, { wallRun: true, castShadow: false });
  addBox(0, 0, 468, 118, 10.0, 2.0, wallRunMat, { wallRun: true, castShadow: false });

  // Overhead shaded street tarps
  const addStreetTarp = (x: number, y: number, z: number, w: number, d: number, mat: THREE.Material) => {
    const t = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), mat);
    t.rotation.x = -Math.PI / 2;
    t.position.set(x, y, z);
    group.add(t);
  };
  addStreetTarp(-46, 7.6, 0, 14, 18, tarpRedMat);
  addStreetTarp(46, 7.6, 0, 14, 18, tarpBlueMat);
  addStreetTarp(0, 7.8, 128, 22, 8, tarpSandMat);
  addStreetTarp(0, 7.8, -128, 22, 8, tarpRedMat);
  addStreetTarp(0, 8.2, 315, 22, 10, tarpBlueMat);
  addStreetTarp(0, 8.2, -315, 22, 10, tarpSandMat);
  addStreetTarp(-315, 8.2, 0, 10, 22, tarpRedMat);
  addStreetTarp(315, 8.2, 0, 10, 22, tarpBlueMat);

  // Additional parked convoy trucks on inner avenues
  addDesertTruck(-162, -138, 0.08);
  addDesertTruck(162, -138, -0.12);
  addDesertTruck(-18, 178, Math.PI / 2);
  addDesertTruck(18, -178, -Math.PI / 2);
  addDesertTruck(-96, 12, 0.0);
  addDesertTruck(96, -12, Math.PI);
  addDesertTruck(-18, -320, 0.04);
  addDesertTruck(18, 320, Math.PI - 0.04);
  addDesertTruck(-280, 18, Math.PI / 2);
  addDesertTruck(280, -18, -Math.PI / 2);

  // Boulevard Street Lamps running ALL the way from oasis to perimeter (Instanced feels blazingly fast!)
  const lampPoleGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 8.2, 6));
  const lampArmGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.18, 0.18));
  const lampBulbGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.22, 0.45));
  for (let d = 56; d <= 440; d += 56) {
    const spots: [number, number, number][] = [
      [-10.5, d, 0], [10.5, d, Math.PI],
      [-10.5, -d, 0], [10.5, -d, Math.PI],
      [d, -10.5, Math.PI / 2], [d, 10.5, -Math.PI / 2],
      [-d, -10.5, Math.PI / 2], [-d, 10.5, -Math.PI / 2],
    ];
    for (const [lx, lz, rot] of spots) {
      const lg = new THREE.Group();
      lg.position.set(lx, 0, lz);
      lg.rotation.y = rot;
      const pole = new THREE.Mesh(lampPoleGeo, wallDarkMat);
      pole.position.y = 4.1;
      const arm = new THREE.Mesh(lampArmGeo, wallDarkMat);
      arm.position.set(0.85, 8.1, 0);
      const bulb = new THREE.Mesh(lampBulbGeo, lampGlowMat);
      bulb.position.set(1.55, 7.95, 0);
      lg.add(pole, arm, bulb);
      group.add(lg);
    }
  }

  // Concrete Jersey Barriers lining boulevards & intersections
  const jerseyCoords: [number, number, number, number][] = [
    [-8, 88, 5.4, 1.1], [8, 88, 5.4, 1.1], [-8, -88, 5.4, 1.1], [8, -88, 5.4, 1.1],
    [-88, -8, 1.1, 5.4], [-88, 8, 1.1, 5.4], [88, -8, 1.1, 5.4], [88, 8, 1.1, 5.4],
    [-148, -110, 6.0, 1.2], [148, -110, 6.0, 1.2], [-148, 34, 6.0, 1.2], [148, 34, 6.0, 1.2],
    [-34, 142, 6.0, 1.2], [34, 142, 6.0, 1.2], [-34, -142, 6.0, 1.2], [34, -142, 6.0, 1.2],
    [-8, 286, 5.8, 1.2], [8, 286, 5.8, 1.2], [-8, -286, 5.8, 1.2], [8, -286, 5.8, 1.2],
    [-286, -8, 1.2, 5.8], [-286, 8, 1.2, 5.8], [286, -8, 1.2, 5.8], [286, 8, 1.2, 5.8],
    [-8, 378, 5.8, 1.2], [8, -378, 5.8, 1.2], [-378, 8, 1.2, 5.8], [378, -8, 1.2, 5.8],
  ];
  for (const [jx, jz, jw, jd] of jerseyCoords) {
    addBox(jx, 0, jz, jw, 1.35, jd, concreteMat, { castShadow: false });
  }

  // Scattered Oil Barrels across town & depots
  const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 1.28, 8));
  const barrelSpots: [number, number, boolean][] = [
    [-32, -26, true], [-33.1, -26.8, false], [32, -26, false], [33.1, -26.8, true],
    [-32, 26, true], [32, 26, false], [-176, -98, true], [-177.2, -97.1, true],
    [176, -98, false], [177.2, -97.1, true], [-12, 160, true], [12, 160, false],
    [-12, -160, false], [12, -160, true], [-204, 182, true], [204, 182, false],
    [-348, -395, true], [-349.2, -394.1, false], [360, 360, true], [361.2, 359, false],
    [-392, 336, false], [-390.8, 337.2, true], [412, -392, false], [-168, -365, true],
    [168, 365, true], [-365, 168, false], [365, -168, true],
  ];
  for (const [bx, bz, isRed] of barrelSpots) {
    const barrel = new THREE.Mesh(barrelGeo, isRed ? barrelRedMat : barrelBlueMat);
    barrel.position.set(bx, 0.64, bz);
    group.add(barrel);
    shootMeshes.push(barrel);
  }

  // ─── LUSH REALISTIC ANIMATED TREES, GROVES & PLANTS ────────────
  // 1) Boulevard Date Palm Avenues lining all 4 grand roads
  for (let d = 56; d <= 452; d += 44) {
    const spots: [number, number][] = [
      [-15.5, d], [15.5, d], [-15.5, -d], [15.5, -d],
      [d, -15.5], [d, 15.5], [-d, -15.5], [-d, 15.5],
    ];
    for (const [px, pz] of spots) {
      if (isClearForPlant(px, pz, 1.2)) {
        palms.push({ x: px, z: pz, height: 12.2 + rand() * 3.8, yaw: rand() * Math.PI * 2 });
      }
    }
  }

  // 2) Cypress Windbreak Lines framing the outer perimeter fortress walls & avenues
  for (let c = -440; c <= 440; c += 55) {
    const edge = 478;
    const spots: [number, number][] = [
      [c, -edge], [c, edge], [-edge, c], [edge, c],
    ];
    for (const [cx, cz] of spots) {
      if (Math.abs(cx) > 20 && Math.abs(cz) > 20 && isClearForPlant(cx, cz, 1.5)) {
        cypresses.push({ x: cx, z: cz, height: 11 + rand() * 4.5, yaw: rand() * 6.28 });
      }
    }
  }
  // Cypress accents flanking outer ring road corners & courtyards
  for (let i = 0; i < 62; i++) {
    const x = (rand() - 0.5) * 900;
    const z = (rand() - 0.5) * 900;
    if (isClearForPlant(x, z, 3.2)) {
      cypresses.push({ x, z, height: 10 + rand() * 4.5, yaw: rand() * 6.28 });
    }
  }

  // 3) Mediterranean Olive Shade Trees scattered in courtyards & park pockets across the entire 1000×1000 map
  for (let i = 0; i < 82; i++) {
    const x = (rand() - 0.5) * 910;
    const z = (rand() - 0.5) * 910;
    if (isClearForPlant(x, z, 3.8)) {
      olives.push({ x, z, height: 6.8 + rand() * 3.4, yaw: rand() * 6.28 });
    }
  }

  // 4) Extra Palm clusters inside outer villages & oasis pockets
  for (let i = 0; i < 42; i++) {
    const x = (rand() - 0.5) * 900;
    const z = (rand() - 0.5) * 900;
    if (isClearForPlant(x, z, 3.0)) {
      palms.push({ x, z, height: 11.5 + rand() * 4.5, yaw: rand() * 6.28 });
    }
  }

  // 5) Lush Leafy Wind-Swaying Bushes, Desert Agave & Tall Grass Meadows
  for (let i = 0; i < 290; i++) {
    const x = (rand() - 0.5) * 940;
    const z = (rand() - 0.5) * 940;
    if (isClearForPlant(x, z, 1.4)) {
      bushes.push({ x, z, scale: 0.72 + rand() * 0.75, yaw: rand() * 6.28 });
    }
  }
  for (let i = 0; i < 150; i++) {
    const x = (rand() - 0.5) * 930;
    const z = (rand() - 0.5) * 930;
    if (isClearForPlant(x, z, 1.4)) {
      agaves.push({ x, z, scale: 0.78 + rand() * 0.65, yaw: rand() * 6.28 });
    }
  }
  for (let i = 0; i < 480; i++) {
    const x = (rand() - 0.5) * 940;
    const z = (rand() - 0.5) * 940;
    if (isClearForPlant(x, z, 0.8)) {
      grassTufts.push({ x, z, scale: 0.75 + rand() * 0.82, yaw: rand() * 6.28 });
    }
  }

  // Build the entire GLSL wind-animated botanical system in ~10 instanced draw calls!
  const foliage: FoliageSystem = buildFoliageSystem({
    palms,
    olives,
    cypresses,
    bushes,
    agaves,
    grassTufts,
    fallingLeafArea: 680,
  });
  group.add(foliage.group);

  // Atmospheric floating golden desert dust motes drifting across the town
  const moteCount = 460;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rand() - 0.5) * 820;
    motePos[i * 3 + 1] = 1.4 + rand() * 28;
    motePos[i * 3 + 2] = (rand() - 0.5) * 820;
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xfde6b8,
      size: 0.56,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  group.add(dustMotes);

  // ─── 56 TACTICAL HEALING ITEMS ACROSS THE 1000×1000 MAP ─────────
  const pickupCoords: [number, number, number, 'medkit' | 'full_pack'][] = [
    // Central Oasis Plaza
    [-26, 0, 0, 'full_pack'], [26, 0, 0, 'full_pack'],
    [0, 0, -26, 'full_pack'], [0, 0, 26, 'full_pack'],
    // Inner villas
    [0, 0, -68, 'medkit'], [0, 0, 68, 'medkit'], [-68, 0, 0, 'medkit'], [68, 0, 0, 'medkit'],
    [-62, 0, -62, 'medkit'], [62, 0, -62, 'medkit'], [-62, 0, 62, 'medkit'], [62, 0, 62, 'medkit'],
    // Site A & B
    [-192, 0, -132, 'full_pack'], [-165, 0, -90, 'medkit'], [-165, 0, 88, 'medkit'], [-215, 0, -145, 'medkit'],
    [192, 0, -132, 'full_pack'], [165, 0, -90, 'medkit'], [165, 0, 88, 'medkit'], [215, 0, -145, 'medkit'],
    // North & South mid-town
    [0, 0, -206, 'full_pack'], [0, 0, 206, 'full_pack'],
    [-65, 0, -185, 'medkit'], [65, 0, -185, 'medkit'], [-65, 0, 185, 'medkit'], [65, 0, 185, 'medkit'],
    // NW Industrial Yard
    [-338, 0, -335, 'medkit'], [-418, 0, -335, 'medkit'], [-380, 0, -352, 'full_pack'], [-422, 0, -425, 'medkit'],
    // NE Botanical Villa Estate
    [332, 0, -328, 'medkit'], [422, 0, -328, 'medkit'], [378, 0, -376, 'full_pack'], [422, 0, -422, 'medkit'],
    // SW Market Village
    [-330, 0, 326, 'medkit'], [-424, 0, 326, 'medkit'], [-376, 0, 376, 'full_pack'], [-424, 0, 424, 'medkit'],
    // SE Fortress Barracks
    [336, 0, 336, 'medkit'], [424, 0, 336, 'medkit'], [380, 0, 355, 'full_pack'], [424, 0, 424, 'medkit'],
    // Outer cardinal avenue towns
    [-58, 0, -328, 'medkit'], [58, 0, -328, 'medkit'], [-58, 0, -422, 'full_pack'], [58, 0, -422, 'medkit'],
    [-58, 0, 328, 'medkit'], [58, 0, 328, 'medkit'], [58, 0, 422, 'full_pack'], [-58, 0, 422, 'medkit'],
    [-330, 0, -68, 'medkit'], [-330, 0, 68, 'medkit'], [330, 0, -68, 'medkit'], [330, 0, 68, 'medkit'],
    [-424, 0, -68, 'full_pack'], [424, 0, 68, 'full_pack'],
  ];
  for (const [hx, hy, hz, kind] of pickupCoords) addHealthPickup(hx, hy, hz, kind);

  // ─── SPAWN POINTS ACROSS THE 1000×1000 WORLD ───────────────────
  const alphaSpawns = [
    new THREE.Vector3(0, 0.1, 140),
    new THREE.Vector3(-18, 0.1, 146),
    new THREE.Vector3(18, 0.1, 146),
    new THREE.Vector3(-42, 0.1, 138),
    new THREE.Vector3(42, 0.1, 138),
    new THREE.Vector3(-90, 0.1, 118),
    new THREE.Vector3(90, 0.1, 118),
    new THREE.Vector3(-128, 0.1, 108),
    new THREE.Vector3(128, 0.1, 108),
    new THREE.Vector3(0, 0.1, 198),
  ];

  const bravoSpawns = [
    new THREE.Vector3(0, 0.1, -140),
    new THREE.Vector3(-18, 0.1, -146),
    new THREE.Vector3(18, 0.1, -146),
    new THREE.Vector3(-42, 0.1, -138),
    new THREE.Vector3(42, 0.1, -138),
    new THREE.Vector3(-90, 0.1, -118),
    new THREE.Vector3(90, 0.1, -118),
    new THREE.Vector3(-128, 0.1, -108),
    new THREE.Vector3(128, 0.1, -108),
    new THREE.Vector3(0, 0.1, -198),
  ];

  // Dynamic bot patrol points across central oasis, old town, sites & ALL outer mega-districts!
  const botSpawns: THREE.Vector3[] = [
    new THREE.Vector3(0, 0.1, -96),
    new THREE.Vector3(-42, 0.1, -42),
    new THREE.Vector3(42, 0.1, -42),
    new THREE.Vector3(-42, 0.1, 42),
    new THREE.Vector3(42, 0.1, 42),
    new THREE.Vector3(-96, 0.1, -38),
    new THREE.Vector3(96, 0.1, -38),
    new THREE.Vector3(-145, 0.1, -78),
    new THREE.Vector3(145, 0.1, -78),
    new THREE.Vector3(-180, 0.1, -142),
    new THREE.Vector3(180, 0.1, -142),
    new THREE.Vector3(0, 0.1, -162),
    new THREE.Vector3(-120, 0.1, 68),
    new THREE.Vector3(120, 0.1, 68),
    // Outer ring patrol spots
    new THREE.Vector3(-265, 0.1, -265),
    new THREE.Vector3(265, 0.1, -265),
    new THREE.Vector3(-265, 0.1, 265),
    new THREE.Vector3(265, 0.1, 265),
    new THREE.Vector3(0, 0.1, -310),
    new THREE.Vector3(0, 0.1, 310),
    new THREE.Vector3(-310, 0.1, 0),
    new THREE.Vector3(310, 0.1, 0),
  ];

  const playerSpawn = new THREE.Vector3(0, 0.1, 96);

  // ─── PERFORMANCE ENGINE: MERGE STATIC MESHES BY MATERIAL ───────
  // Collapses ~2,200+ individual house/lamp/prop draw calls down to ~25-30!
  group.updateMatrixWorld(true);
  const dynamicRoots = new Set<THREE.Object3D>([
    fountain.group,
    foliage.group,
    dustMotes,
    finial,
    ...healthPickups.map((p) => p.group),
    ...healthPickups.map((p) => p.ring),
  ]);

  const isInsideDynamic = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== group) {
      if (dynamicRoots.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  const buckets = new Map<
    THREE.Material,
    { meshes: THREE.Mesh[]; castShadow: boolean; receiveShadow: boolean }
  >();
  group.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    if (Array.isArray(m.material)) return;
    if (isInsideDynamic(m)) return;
    const mat = m.material as THREE.Material;
    let b = buckets.get(mat);
    if (!b) {
      b = { meshes: [], castShadow: false, receiveShadow: false };
      buckets.set(mat, b);
    }
    b.meshes.push(m);
    if (m.castShadow) b.castShadow = true;
    if (m.receiveShadow) b.receiveShadow = true;
  });

  const mergedMeshes: THREE.Mesh[] = [];
  const tmpV = new THREE.Vector3();
  const tmpN = new THREE.Vector3();
  const tmpNormalMat = new THREE.Matrix3();

  for (const [mat, bucket] of buckets.entries()) {
    if (bucket.meshes.length < 2) continue;
    let totalVerts = 0;
    const prep: { geo: THREE.BufferGeometry; mat4: THREE.Matrix4; own: boolean }[] = [];
    for (const m of bucket.meshes) {
      const src = m.geometry;
      if (!src || !src.attributes.position) continue;
      const own = Boolean(src.index);
      const g = own ? src.toNonIndexed() : src;
      totalVerts += g.attributes.position.count;
      prep.push({ geo: g, mat4: m.matrixWorld, own });
    }
    if (totalVerts === 0) continue;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    let offset = 0;

    for (const item of prep) {
      const pAttr = item.geo.attributes.position as THREE.BufferAttribute;
      const nAttr = item.geo.attributes.normal as THREE.BufferAttribute | undefined;
      const uAttr = item.geo.attributes.uv as THREE.BufferAttribute | undefined;
      tmpNormalMat.getNormalMatrix(item.mat4);

      for (let i = 0; i < pAttr.count; i++) {
        const i3 = (offset + i) * 3;
        const i2 = (offset + i) * 2;
        tmpV.set(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i)).applyMatrix4(item.mat4);
        positions[i3] = tmpV.x;
        positions[i3 + 1] = tmpV.y;
        positions[i3 + 2] = tmpV.z;

        if (nAttr) {
          tmpN.set(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i)).applyMatrix3(tmpNormalMat).normalize();
          normals[i3] = tmpN.x;
          normals[i3 + 1] = tmpN.y;
          normals[i3 + 2] = tmpN.z;
        } else {
          normals[i3 + 1] = 1;
        }

        if (uAttr) {
          uvs[i2] = uAttr.getX(i);
          uvs[i2 + 1] = uAttr.getY(i);
        }
      }
      offset += pAttr.count;
      if (item.own) item.geo.dispose();
    }

    const mergedGeo = trackGeo(new THREE.BufferGeometry());
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    mergedGeo.computeBoundingSphere();

    const mergedMesh = new THREE.Mesh(mergedGeo, mat);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.matrixAutoUpdate = false;
    mergedMesh.updateMatrix();
    mergedMeshes.push(mergedMesh);

    // Detach original tiny meshes from scene graph (and keep shootMeshes lean!)
    for (const m of bucket.meshes) {
      if (m.parent) m.parent.remove(m);
    }
  }

  // Remove empty leftover helper Groups (e.g. truck & lamp wrapper groups)
  for (let i = group.children.length - 1; i >= 0; i--) {
    const ch = group.children[i];
    if (!dynamicRoots.has(ch) && ch.type === 'Group' && ch.children.length === 0) {
      group.remove(ch);
    }
  }
  for (const mm of mergedMeshes) group.add(mm);
  // Keep shootMeshes compact (merged static meshes only)
  shootMeshes.length = 0;
  for (const mm of mergedMeshes) shootMeshes.push(mm);
  shootMeshes.push(arenaFloor);

  // ─── 32m SPATIAL HASH GRID FOR O(1) COLLISION & RAYCASTING ─────
  const GRID_MIN = -544;
  const CELL_SIZE = 32;
  const GRID_DIM = 34; // 34 * 32 = 1088 covers [-544, +544]
  const grid: ColliderBox[][] = new Array(GRID_DIM * GRID_DIM);
  for (let i = 0; i < grid.length; i++) grid[i] = [];

  const toCell = (v: number): number =>
    Math.max(0, Math.min(GRID_DIM - 1, Math.floor((v - GRID_MIN) / CELL_SIZE)));

  for (const c of colliders) {
    c.mesh = undefined; // Drop dead mesh refs so GPU memory can stay tiny
    c.stamp = 0;
    const x0 = toCell(c.minX);
    const x1 = toCell(c.maxX);
    const z0 = toCell(c.minZ);
    const z1 = toCell(c.maxZ);
    for (let gz = z0; gz <= z1; gz++) {
      const row = gz * GRID_DIM;
      for (let gx = x0; gx <= x1; gx++) {
        grid[row + gx].push(c);
      }
    }
  }

  let queryStamp = 1;
  const queryOut: ColliderBox[] = [];
  const queryColliders = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): ColliderBox[] => {
    queryStamp = (queryStamp + 1) | 0;
    if (queryStamp === 0) queryStamp = 1;
    queryOut.length = 0;
    const x0 = toCell(minX);
    const x1 = toCell(maxX);
    const z0 = toCell(minZ);
    const z1 = toCell(maxZ);
    for (let gz = z0; gz <= z1; gz++) {
      const row = gz * GRID_DIM;
      for (let gx = x0; gx <= x1; gx++) {
        const list = grid[row + gx];
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (c.stamp !== queryStamp) {
            c.stamp = queryStamp;
            queryOut.push(c);
          }
        }
      }
    }
    return queryOut;
  };

  // Pure-math ray-vs-AABB slab intersection over spatial grid (100× faster than Raycaster!)
  const raycastWorld = (
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): RaycastHit | null => {
    let bestT = maxDist;
    let bestNx = 0;
    let bestNy = 0;
    let bestNz = 0;
    let hit = false;

    // Ground plane y = 0
    if (dy < -1e-6 && oy >= 0) {
      const tg = -oy / dy;
      if (tg >= 0 && tg < bestT) {
        bestT = tg;
        bestNx = 0;
        bestNy = 1;
        bestNz = 0;
        hit = true;
      }
    }

    const invX = Math.abs(dx) > 1e-8 ? 1 / dx : 1e12;
    const invY = Math.abs(dy) > 1e-8 ? 1 / dy : 1e12;
    const invZ = Math.abs(dz) > 1e-8 ? 1 / dz : 1e12;

    const ex = ox + dx * maxDist;
    const ez = oz + dz * maxDist;
    const list = queryColliders(
      Math.min(ox, ex),
      Math.max(ox, ex),
      Math.min(oz, ez),
      Math.max(oz, ez)
    );

    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b.shootable) continue;

      let tx1 = (b.minX - ox) * invX;
      let tx2 = (b.maxX - ox) * invX;
      let nx = -1;
      if (tx1 > tx2) {
        const tmp = tx1;
        tx1 = tx2;
        tx2 = tmp;
        nx = 1;
      }

      let ty1 = (b.minY - oy) * invY;
      let ty2 = (b.maxY - oy) * invY;
      let ny = -1;
      if (ty1 > ty2) {
        const tmp = ty1;
        ty1 = ty2;
        ty2 = tmp;
        ny = 1;
      }

      let tz1 = (b.minZ - oz) * invZ;
      let tz2 = (b.maxZ - oz) * invZ;
      let nz = -1;
      if (tz1 > tz2) {
        const tmp = tz1;
        tz1 = tz2;
        tz2 = tmp;
        nz = 1;
      }

      let tmin = tx1;
      let hnx = nx;
      let hny = 0;
      let hnz = 0;
      if (ty1 > tmin) {
        tmin = ty1;
        hnx = 0;
        hny = ny;
        hnz = 0;
      }
      if (tz1 > tmin) {
        tmin = tz1;
        hnx = 0;
        hny = 0;
        hnz = nz;
      }
      const tmax = Math.min(tx2, Math.min(ty2, tz2));

      if (tmax >= Math.max(0, tmin) && tmin >= 0 && tmin < bestT) {
        bestT = tmin;
        bestNx = hnx;
        bestNy = hny;
        bestNz = hnz;
        hit = true;
      }
    }

    if (!hit) return null;
    return {
      distance: bestT,
      px: ox + dx * bestT,
      py: oy + dy * bestT,
      pz: oz + dz * bestT,
      nx: bestNx,
      ny: bestNy,
      nz: bestNz,
    };
  };

  let lowSpec = false;
  const setLowSpecMode = (low: boolean) => {
    lowSpec = low;
    foliage.setDetailMode(low ? 'low' : 'high');
    dustMotes.visible = !low;
  };

  return {
    group,
    colliders,
    shootMeshes,
    radarBoxes,
    healthPickups,
    playerSpawn,
    alphaSpawns,
    bravoSpawns,
    botSpawns,
    mapSize: mapHalf * 2,
    borderLimit,
    queryColliders,
    raycastWorld,
    setLowSpecMode,
    update: (dt: number, elapsed: number) => {
      fountain.update(dt, elapsed);
      foliage.update(dt, elapsed);

      finial.rotation.y = elapsed * 0.7;

      if (!lowSpec) {
        dustMotes.rotation.y = elapsed * 0.006;
        dustMotes.position.y = Math.sin(elapsed * 0.3) * 0.8;
      }

      for (const hp of healthPickups) {
        if (hp.active) {
          hp.group.visible = true;
          hp.group.position.y = hp.baseY + Math.sin(elapsed * 3.1 + hp.id) * 0.18;
          hp.group.rotation.y = elapsed * 1.65 + hp.id * 0.5;
          hp.ring.visible = true;
          const pulse = 0.92 + Math.sin(elapsed * 3.8 + hp.id) * 0.14;
          hp.ring.scale.setScalar(pulse);
        } else {
          hp.respawnTimer -= dt;
          hp.group.visible = false;
          hp.ring.visible = false;
          if (hp.respawnTimer <= 0) {
            hp.active = true;
            hp.respawnTimer = 0;
          }
        }
      }
    },
    syncWaterLighting: (cfg: WaterLightingConfig) => {
      fountain.syncLighting(cfg);
    },
    dispose: () => {
      fountain.dispose();
      foliage.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
