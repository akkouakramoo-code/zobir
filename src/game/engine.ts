import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import { buildDustlineMap, BuiltMap } from './map';
import { GameNetwork } from './network';
import {
  animateSoldier,
  ArticulatedSoldier,
  createArticulatedSoldier,
} from './soldierModel';
import { createSkySystem, SkySystem } from './skyShader';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  BotDifficulty,
  BoostPreset,
  DEFAULT_GRAPHICS,
  GameMode,
  GamePhase,
  GameSnapshot,
  getTeamSize,
  GraphicsSettings,
  KillFeedEntry,
  MATCH_DURATION_SEC,
  MatchType,
  PlayStyle,
  PreferredTeam,
  RemotePlayerState,
  ScoreboardEntry,
  TeamFormat,
  TeamId,
  WeaponDef,
  ZombieKind,
} from './types';
import { buildWeaponViewModel } from './weaponModels';
import { getWeaponById, WEAPONS } from './weapons';
import {
  animateZombie,
  ArticulatedZombie,
  createArticulatedZombie,
} from './zombieModel';

interface BotActor {
  id: string;
  name: string;
  team: TeamId;
  soldier: ArticulatedSoldier;
  pos: THREE.Vector3;
  yaw: number;
  aimPitch: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  fireCooldown: number;
  strafeDir: number;
  strafeTimer: number;
  walkPhase: number;
  speed: number;
  flashTimer: number;
  shootRecoil: number;
  hitFlash: number;
  shootingFlag: number;
  sprinting: boolean;
  crouching: boolean;
  targetWaypoint: THREE.Vector3;
  waypointTimer: number;
  ammo: number;
  reloading: boolean;
  reloadTimer: number;
  lastKnownPos: THREE.Vector3 | null;
  memoryTimer: number;
  reactionTimer: number;
  strafeLean: number;
  jumpVel: number;
  jumpY: number;
  deathTimer: number;
  kills: number;
  deaths: number;
  headshots: number;
  score: number;
}

interface RemotePeerVisual {
  id: string;
  state: RemotePlayerState;
  soldier: ArticulatedSoldier;
  displayPos: THREE.Vector3;
  displayYaw: number;
  walkPhase: number;
  shootRecoil: number;
  flashTimer: number;
  hitFlash: number;
  shootingFlag: number;
  deathTimer: number;
}

interface ZombieVisual {
  id: string;
  kind: ZombieKind;
  mesh: ArticulatedZombie;
  targetPos: THREE.Vector3;
  displayPos: THREE.Vector3;
  targetYaw: number;
  displayYaw: number;
  hp: number;
  maxHp: number;
  walkPhase: number;
  hitFlash: number;
  attackCd: number;
  speed: number;
  damage: number;
}

interface TracerFX {
  mesh: THREE.Line;
  life: number;
  maxLife: number;
}

interface ParticleFX {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface DecalFX {
  mesh: THREE.Mesh;
  life: number;
}

const BOT_NAMES_ALPHA = [
  'Atlas',
  'Kestrel',
  'Orion',
  'Pulse',
  'Echo',
  'Nova',
  'Cipher',
  'Warden',
  'Ranger',
];

const BOT_NAMES_BRAVO = [
  'Viper',
  'Jackal',
  'Nomad',
  'Rook',
  'Spectre',
  'Banshee',
  'Talon',
  'Sable',
  'Cinder',
  'Reaper',
];

const PLAYER_RADIUS = 0.52;
const PLAYER_STAND_HEIGHT = 1.82;
const PLAYER_CROUCH_HEIGHT = 1.18;
const EYE_STAND = 1.62;
const EYE_CROUCH = 1.02;
const GRAVITY = 25.0;
const JUMP_SPEED = 9.4;
const DOUBLE_JUMP_SPEED = 9.0;
const WALL_JUMP_UP = 9.2;
const WALL_JUMP_OUT = 10.6;
const BASE_FOV = 76;

// Reusable math objects (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export class ShooterEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private weaponPivot: THREE.Group;
  private activeWeaponModel: THREE.Group | null = null;
  private muzzleLocalPos = new THREE.Vector3(0, 0, -0.7);
  private muzzleFlashMesh: THREE.Mesh;
  private muzzleLight: THREE.PointLight;
  private textures: ProceduralTextures;
  private sky: SkySystem;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private map: BuiltMap;
  private lastRenderW = 0;
  private lastRenderH = 0;
  private lastEffectivePr = 0;
  private isSoftwareGl: boolean;
  private isLowSpecGpu: boolean;
  private envTex: THREE.Texture | null = null;
  private net: GameNetwork;

  // Graphics, FPS boost & live FPS counter
  private graphics: GraphicsSettings = { ...DEFAULT_GRAPHICS };
  private fps = 0;
  private frameMs = 0;
  private fpsFrameCount = 0;
  private fpsAccumTime = 0;
  private lastRenderTs = 0;

  private rafId = 0;
  private timerId = 0;
  private disposed = false;
  private lastTime = 0;
  private snapshotAccum = 0;
  private netSyncAccum = 0;
  private elapsedTime = 0;

  // Match & Lobby state
  private phase: GamePhase = 'title';
  private mode: GameMode = 'arsenal';
  private playStyle: PlayStyle = 'solo';
  private matchType: MatchType = 'pvp';
  private teamFormat: TeamFormat = '5v5';
  private playerTeam: TeamId = 'alpha';
  private playerName = 'Operator';
  private botDifficulty: BotDifficulty = 'normal';
  private roomCode: string | null = null;
  private selfNetId: string | null = null;
  private onlineConnected = false;
  private fillBots = true;
  private alphaKills = 0;
  private bravoKills = 0;
  private matchTimeLeft = MATCH_DURATION_SEC; // 5:00 timer
  private matchWinner: TeamId | 'draw' | null = null;
  private wave = 1;
  private zombiesRemaining = 0;
  private zombieWavePause = 0;
  private soloZombiesPending = 0;
  private soloWaveCooldown = 0;
  private soloZombieSpawnTimer = 0.6;
  private soloZombieSeq = 1;
  private remoteScoreboard: ScoreboardEntry[] = [];
  private onNetError?: (msg: string) => void;

  // Player stats
  private health = 100;
  private maxHealth = 100;
  private armor = 100;
  private maxArmor = 100;
  private money = 99999;
  private kills = 0;
  private deaths = 0;
  private headshots = 0;
  private streak = 0;
  private score = 0;
  private round = 1;
  private roundTimeLeft = 115;
  private roundEndTimer = 0;
  private roundResult: 'win' | 'loss' | null = null;
  private roundReason = '';
  private playerWins = 0;
  private botWins = 0;

  // Loadout & weapon runtime
  private primaryId = 'ak_47';
  private secondaryId = 'desert_eagle';
  private specialId = 'tactical_knife';
  private activeSlot: 1 | 2 | 3 = 1;
  private lastSlot: 1 | 2 | 3 = 2;
  private ammoState = new Map<string, { mag: number; reserve: number }>();
  private fireCooldown = 0;
  private burstQueue = 0;
  private burstTimer = 0;
  private reloading = false;
  private reloadTimer = 0;
  private scoped = false;
  private recoilPitchOffset = 0;
  private recoilYawOffset = 0;
  private viewmodelRecoilZ = 0;
  private viewmodelRecoilPitch = 0;
  private muzzleFlashTimer = 0;
  private switchAnim = 0;
  private knifeSwing = 0;
  private crosshairSpread = 0.01;
  private hitMarker = 0;
  private hitHeadshot = false;
  private damageFlash = 0;
  private damageAngle = 0;
  private healFlash = 0;
  private healBanner: { text: string; timer: number } | null = null;
  private borderWarning = false;
  private killBanner: { text: string; sub: string; timer: number } | null = null;
  private killFeed: KillFeedEntry[] = [];
  private killFeedId = 1;

  // Player physics
  private playerPos = new THREE.Vector3(0, 0.1, 34);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpsLeft = 2;
  private sprinting = false;
  private crouching = false;
  private wallSliding = false;
  private wallSlideSide: -1 | 0 | 1 = 0;
  private wallNormal = new THREE.Vector3();
  private wallCoyoteTimer = 0;
  private lastWallNormal = new THREE.Vector3();
  private cameraRoll = 0;
  private eyeHeight = EYE_STAND;
  private bobPhase = 0;
  private footstepTimer = 0;
  private sensitivity = 0.0022;
  private mouseSmoothing = 0.45;
  private isFullscreen = false;
  private mouseDownLeft = false;
  private pointerLockSkipEvents = 0;
  private lastClientX = -1;
  private lastClientY = -1;
  private keys = new Set<string>();

  // Entities & FX
  private bots: BotActor[] = [];
  private remotePeers = new Map<string, RemotePeerVisual>();
  private zombies = new Map<string, ZombieVisual>();
  private tracers: TracerFX[] = [];
  private particles: ParticleFX[] = [];
  private decals: DecalFX[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  private decalGeo = new THREE.CircleGeometry(0.09, 8);
  private decalMat = new THREE.MeshBasicMaterial({
    color: 0x161616,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  // Bound event listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onFullscreenChangeBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    onSnapshot: (snap: GameSnapshot) => void,
    onNetError?: (msg: string) => void
  ) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.onNetError = onNetError;

    // Load saved callsign & graphics settings
    let hasSavedGfx = false;
    try {
      const saved = localStorage.getItem('strikepoint_callsign');
      if (saved) this.playerName = saved.slice(0, 16);
      const savedGfx = localStorage.getItem('strikepoint_graphics_v1');
      if (savedGfx) {
        hasSavedGfx = true;
        const parsed = JSON.parse(savedGfx) as Partial<GraphicsSettings>;
        this.graphics = { ...DEFAULT_GRAPHICS, ...parsed };
      }
      const savedSens = localStorage.getItem('strikepoint_sens');
      if (savedSens) {
        const s = parseFloat(savedSens);
        if (Number.isFinite(s)) this.sensitivity = THREE.MathUtils.clamp(s, 0.0006, 0.008);
      }
      const savedSmooth = localStorage.getItem('strikepoint_smooth');
      if (savedSmooth) {
        const sm = parseFloat(savedSmooth);
        if (Number.isFinite(sm)) this.mouseSmoothing = THREE.MathUtils.clamp(sm, 0, 1);
      }
    } catch {
      // ignore
    }

    // Detect software WebGL & mobile/low-VRAM GPUs (e.g. NVIDIA 940MX 2GB, Intel HD/UHD, MX110-MX230)
    const gpuInfo = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return { software: true, lowSpec: true };
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const software = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      const lowSpec =
        software ||
        /940MX|930MX|920MX|920M|930M|840M|820M|MX110|MX130|MX150|MX230|MX250|GT 7\d\d|GT 6\d\d|Intel|HD Graphics|UHD Graphics|Iris Xe|Vega [368]|Radeon R[2-5]/i.test(
          gpu
        );
      return { software, lowSpec };
    })();
    this.isSoftwareGl = gpuInfo.software;
    this.isLowSpecGpu = gpuInfo.lowSpec;

    // Auto-select tuned 940MX 60 FPS preset on first boot for low-VRAM GPUs
    if (!hasSavedGfx && this.isLowSpecGpu && !this.isSoftwareGl) {
      this.graphics = {
        ...DEFAULT_GRAPHICS,
        preset: 'mx940',
        fpsLimit: 60,
        renderScale: 0.8,
        shadows: 'off',
        shader: 'flat',
        tracers: true,
        bulletDecals: false,
        exposure: 1.08,
      };
    }

    // Renderer (disable expensive MSAA on low-VRAM GPUs for huge fillrate savings!)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isLowSpecGpu,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl || this.isLowSpecGpu ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.graphics.shadows !== 'off';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    this.container.appendChild(this.renderer.domElement);

    // Scene & Lighting
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcde0f0);
    this.scene.fog = new THREE.Fog(0xdccbb2, 48, 165);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    this.scene.environment = this.envTex;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(
      this.graphics.fov,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.08,
      2400
    );
    this.scene.add(this.camera);

    // Custom GLSL Atmospheric Sky Dome Shader
    this.sky = createSkySystem();
    this.scene.add(this.sky.mesh);

    this.hemiLight = new THREE.HemisphereLight(0xb8d8f8, 0xc2a178, 0.94);
    this.hemiLight.position.set(0, 90, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe4b5, 2.25);
    this.sunLight.position.set(68, 92, 54);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    const d = 96;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.5);
    rimLight.position.set(-70, 42, -65);
    this.scene.add(rimLight);

    this.textures = createProceduralTextures(this.renderer);
    this.map = buildDustlineMap(this.textures);
    this.scene.add(this.map.group);

    this.applyGraphics(this.graphics, false);

    this.weaponPivot = new THREE.Group();
    this.camera.add(this.weaponPivot);

    const flashGeo = new THREE.OctahedronGeometry(0.11, 0);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd27d,
      transparent: true,
      opacity: 0.95,
    });
    this.muzzleFlashMesh = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleFlashMesh.visible = false;
    this.weaponPivot.add(this.muzzleFlashMesh);

    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 8);
    this.weaponPivot.add(this.muzzleLight);

    this.resetAllAmmo();
    this.rebuildActiveWeaponModel();

    // Setup ambient title screen squad bots
    this.spawnSoloSquads('3v3');
    this.resetPlayerPosition();

    // Real WebSocket multiplayer network client
    this.net = new GameNetwork({
      onConnectionChange: (connected) => {
        this.onlineConnected = connected;
        this.emitSnapshot();
      },
      onJoined: (data) => {
        this.selfNetId = data.playerId;
        this.roomCode = data.code;
        this.playerTeam = data.team;
        this.teamFormat = data.format;
        this.matchType = data.matchType;
        this.fillBots = data.fillBots;
        this.playStyle = 'online';
        this.playerPos.set(data.spawn[0], data.spawn[1], data.spawn[2]);
        this.playerVel.set(0, 0, 0);
        this.yaw = data.team === 'alpha' ? 0 : Math.PI;
        this.pitch = 0;
        this.targetYaw = this.yaw;
        this.targetPitch = 0;
        this.health = 100;
        this.armor = 100;
        this.wave = 1;
        this.zombiesRemaining = 0;
        this.zombieWavePause = 0;
        this.clearBots();
        this.clearRemotePeers();
        this.clearZombies();
        this.phase = 'playing';
        this.requestPointerLock();
        this.emitSnapshot();
      },
      onRoomState: (data) => {
        this.roomCode = data.code;
        this.matchType = data.matchType;
        this.matchTimeLeft = data.timeLeft;
        this.alphaKills = data.alphaKills;
        this.bravoKills = data.bravoKills;
        this.matchWinner = data.winner;
        if (data.wave !== undefined) this.wave = data.wave;
        if (data.zombiesRemaining !== undefined) this.zombiesRemaining = data.zombiesRemaining;
        if (data.wavePause !== undefined) this.zombieWavePause = data.wavePause;

        if (data.status === 'ended' && this.phase !== 'gameOver') {
          this.phase = 'gameOver';
          this.scoped = false;
          this.keys.clear();
          this.mouseDownLeft = false;
          soundEngine.setWallSliding(false);
          if (document.pointerLockElement) document.exitPointerLock();
        } else if (data.status === 'live' && this.phase === 'gameOver') {
          this.phase = 'playing';
          this.requestPointerLock();
        }

        // Sync scoreboard + remote peers
        const activeIds = new Set<string>();
        const board: ScoreboardEntry[] = [];
        for (const p of data.players) {
          const isSelf = p.id === this.selfNetId;
          const wDef = getWeaponById(p.weaponId);
          board.push({
            id: p.id,
            name: p.name,
            team: p.team,
            kills: p.kills,
            deaths: p.deaths,
            headshots: p.headshots,
            score: p.score,
            weaponName: wDef.shortName,
            alive: p.alive,
            isBot: p.isBot,
            isSelf,
          });
          if (isSelf) {
            this.kills = p.kills;
            this.deaths = p.deaths;
            this.headshots = p.headshots;
            this.score = p.score;
            if (p.alive && this.health <= 0) {
              this.playerPos.set(p.x, p.y, p.z);
              this.health = p.maxHp;
              this.armor = 100;
            }
          } else {
            activeIds.add(p.id);
            this.upsertRemotePeer(p);
          }
        }
        this.remoteScoreboard = board;

        // Remove disconnected peers
        for (const [id, peer] of this.remotePeers.entries()) {
          if (!activeIds.has(id)) {
            this.scene.remove(peer.soldier.group);
            this.scene.remove(peer.soldier.shadowPlane);
            peer.soldier.dispose();
            this.remotePeers.delete(id);
          }
        }
        this.emitSnapshot();
      },
      onPeerState: (p) => {
        if (p.id === this.selfNetId) return;
        this.upsertRemotePeer(p);
      },
      onPeerShoot: (ev) => {
        const peer = this.remotePeers.get(ev.playerId);
        if (!peer) return;
        peer.flashTimer = 0.06;
        peer.shootRecoil = 1.0;
        peer.shootingFlag = 1.2;
        const start = new THREE.Vector3(
          peer.displayPos.x,
          peer.displayPos.y + 1.32,
          peer.displayPos.z
        );
        const end = new THREE.Vector3(ev.ex, ev.ey, ev.ez);
        this.spawnTracer(start, end, peer.state.team === 'alpha' ? 0x38bdf8 : 0xf87171);
        soundEngine.playBotShoot(start.distanceTo(this.playerPos));
      },
      onKillEvent: (ev) => {
        const isMyKill = ev.killerId === this.selfNetId;
        const isMyDeath = ev.victimId === this.selfNetId;
        if (isMyKill) {
          soundEngine.playKill(ev.headshot);
          this.streak += 1;
          this.killBanner = {
            text: ev.wallSlideKill
              ? 'WALL-SLIDE KILL'
              : ev.headshot
              ? 'HEADSHOT'
              : 'ELIMINATED',
            sub: `${ev.victimName} · ${ev.weaponName}`,
            timer: 1.4,
          };
        }
        if (isMyDeath) {
          this.health = 0;
          this.streak = 0;
          this.damageFlash = 1.0;
          this.killBanner = {
            text: 'ELIMINATED',
            sub: `by ${ev.killerName} · Respawning`,
            timer: 2.0,
          };
        }
        this.killFeed.unshift({
          id: this.killFeedId++,
          killer: ev.killerName,
          victim: ev.victimName,
          weapon: ev.weaponName,
          headshot: ev.headshot,
          playerKill: isMyKill,
          wallSlideKill: ev.wallSlideKill,
          killerTeam: ev.killerTeam,
          timestamp: Date.now(),
        });
        if (this.killFeed.length > 5) this.killFeed.pop();
        this.emitSnapshot();
      },
      onZombieState: (ev) => {
        if (this.playStyle !== 'online' || this.matchType !== 'survival') return;
        this.syncServerZombies(ev);
      },
      onDamaged: (ev) => {
        const healed = ev.hp > this.health;
        this.health = ev.hp;
        if (healed) {
          this.healFlash = 0.7;
          this.healBanner = { text: 'WAVE CLEARED +35 HP', timer: 1.8 };
          soundEngine.playHeal(false);
        } else {
          this.damageFlash = 0.85;
          this.damageAngle =
            Math.atan2(ev.fromX - this.playerPos.x, ev.fromZ - this.playerPos.z) + this.yaw;
          soundEngine.playPlayerDamage();
        }
      },
      onError: (msg) => {
        if (this.onNetError) this.onNetError(msg);
      },
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onMouseMoveBound = (e) => this.handleMouseMove(e);
    this.onMouseDownBound = (e) => this.handleMouseDown(e);
    this.onMouseUpBound = (e) => this.handleMouseUp(e);
    this.onWheelBound = (e) => this.handleWheel(e);
    this.onContextMenuBound = (e) => e.preventDefault();
    this.onPointerLockChangeBound = () => this.handlePointerLockChange();
    this.onFullscreenChangeBound = () => this.handleFullscreenChange();
    this.onContextLostBound = (e) => e.preventDefault();
    this.onContextRestoredBound = () => {
      this.handleResize();
    };

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('wheel', this.onWheelBound, { passive: true });
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenuBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    document.addEventListener('fullscreenchange', this.onFullscreenChangeBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    this.isFullscreen = Boolean(document.fullscreenElement);

    this.emitSnapshot();
    this.lastTime = performance.now();
    this.tick();
  }

  private resetAllAmmo(): void {
    for (const w of WEAPONS) {
      this.ammoState.set(w.id, { mag: w.magSize, reserve: w.reserveAmmo });
    }
  }

  private getActiveWeapon(): WeaponDef {
    const id =
      this.activeSlot === 1
        ? this.primaryId
        : this.activeSlot === 2
        ? this.secondaryId
        : this.specialId;
    return getWeaponById(id);
  }

  private rebuildActiveWeaponModel(): void {
    if (this.activeWeaponModel) {
      this.weaponPivot.remove(this.activeWeaponModel);
      this.activeWeaponModel.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
      this.activeWeaponModel = null;
    }

    const w = this.getActiveWeapon();
    const { group, muzzlePoint } = buildWeaponViewModel(w);
    this.activeWeaponModel = group;
    this.muzzleLocalPos.copy(muzzlePoint);
    this.weaponPivot.add(group);
    this.muzzleFlashMesh.position.copy(group.position).add(this.muzzleLocalPos);
    this.muzzleLight.position.copy(this.muzzleFlashMesh.position);
    this.switchAnim = 1.0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.scoped = false;
    this.burstQueue = 0;
  }

  private clearBots(): void {
    for (const b of this.bots) {
      this.scene.remove(b.soldier.group);
      this.scene.remove(b.soldier.shadowPlane);
      b.soldier.dispose();
    }
    this.bots = [];
  }

  private clearRemotePeers(): void {
    for (const peer of this.remotePeers.values()) {
      this.scene.remove(peer.soldier.group);
      this.scene.remove(peer.soldier.shadowPlane);
      peer.soldier.dispose();
    }
    this.remotePeers.clear();
  }

  private clearZombies(): void {
    for (const zm of this.zombies.values()) {
      this.scene.remove(zm.mesh.group);
      this.scene.remove(zm.mesh.shadowPlane);
      zm.mesh.dispose();
    }
    this.zombies.clear();
  }

  private syncServerZombies(ev: {
    wave: number;
    zombiesRemaining: number;
    wavePause: number;
    totalZombieKills: number;
    z: [string, number, number, number, number, number, number, number][];
  }): void {
    if (ev.wave > this.wave) {
      this.killBanner = {
        text: `WAVE ${ev.wave}`,
        sub: 'Zombies incoming — stay together!',
        timer: 2.0,
      };
    }
    this.wave = ev.wave;
    this.zombiesRemaining = ev.zombiesRemaining;
    this.zombieWavePause = ev.wavePause;
    this.alphaKills = ev.totalZombieKills;

    const activeIds = new Set<string>();
    for (const tuple of ev.z) {
      const [id, kindCode, x, y, z, yaw, hp, maxHp] = tuple;
      activeIds.add(id);
      const kind: ZombieKind =
        kindCode === 2 ? 'brute' : kindCode === 1 ? 'runner' : 'shambler';
      let vis = this.zombies.get(id);
      if (!vis) {
        const mesh = createArticulatedZombie({
          kind,
          shadowTexture: this.textures.contactShadow,
          hitboxUserData: { zombieId: id, team: 'bravo' },
        });
        mesh.group.position.set(x, y, z);
        mesh.group.rotation.y = yaw;
        mesh.shadowPlane.position.set(x, y + 0.03, z);
        this.scene.add(mesh.group);
        this.scene.add(mesh.shadowPlane);
        vis = {
          id,
          kind,
          mesh,
          targetPos: new THREE.Vector3(x, y, z),
          displayPos: new THREE.Vector3(x, y, z),
          targetYaw: yaw,
          displayYaw: yaw,
          hp,
          maxHp,
          walkPhase: Math.random() * Math.PI * 2,
          hitFlash: 0,
          attackCd: 0,
          speed: kind === 'runner' ? 6.8 : kind === 'brute' ? 3.2 : 4.4,
          damage: kind === 'brute' ? 28 : kind === 'runner' ? 12 : 14,
        };
        this.zombies.set(id, vis);
      } else {
        vis.targetPos.set(x, y, z);
        vis.targetYaw = yaw;
        vis.hp = hp;
        vis.maxHp = maxHp;
      }
    }

    for (const [id, vis] of this.zombies.entries()) {
      if (!activeIds.has(id)) {
        this.spawnSparks(
          new THREE.Vector3(vis.displayPos.x, vis.displayPos.y + 1.1, vis.displayPos.z),
          0x84cc16,
          7
        );
        this.scene.remove(vis.mesh.group);
        this.scene.remove(vis.mesh.shadowPlane);
        vis.mesh.dispose();
        this.zombies.delete(id);
      }
    }
  }

  private upsertRemotePeer(p: RemotePlayerState): void {
    let peer = this.remotePeers.get(p.id);
    if (!peer) {
      const soldier = createArticulatedSoldier({
        name: p.name,
        team: p.team,
        isBot: p.isBot,
        shadowTexture: this.textures.contactShadow,
        hitboxUserData: { remoteId: p.id, team: p.team },
      });
      this.scene.add(soldier.group);
      this.scene.add(soldier.shadowPlane);
      peer = {
        id: p.id,
        state: p,
        soldier,
        displayPos: new THREE.Vector3(p.x, p.y, p.z),
        displayYaw: p.yaw,
        walkPhase: 0,
        shootRecoil: 0,
        flashTimer: 0,
        hitFlash: 0,
        shootingFlag: 0,
        deathTimer: 0,
      };
      this.remotePeers.set(p.id, peer);
    } else {
      const wasAlive = peer.state.alive;
      peer.state = p;
      if (wasAlive && !p.alive) peer.deathTimer = 0.6;
      if (!wasAlive && p.alive) {
        peer.soldier.group.visible = true;
        peer.soldier.group.rotation.x = 0;
        peer.displayPos.set(p.x, p.y, p.z);
      }
    }
  }

  private spawnSoloSquads(format: TeamFormat): void {
    this.clearBots();
    const perTeam = getTeamSize(format);
    const allyCount = Math.max(0, perTeam - 1);
    const enemyCount = perTeam;

    const addBot = (team: TeamId, idx: number) => {
      const id = `bot_${team}_${idx}`;
      const name =
        team === 'alpha'
          ? BOT_NAMES_ALPHA[idx % BOT_NAMES_ALPHA.length]
          : BOT_NAMES_BRAVO[idx % BOT_NAMES_BRAVO.length];
      const soldier = createArticulatedSoldier({
        name,
        team,
        isBot: true,
        shadowTexture: this.textures.contactShadow,
        hitboxUserData: { botId: id, team },
      });
      this.scene.add(soldier.group);
      this.scene.add(soldier.shadowPlane);

      const sp =
        team === 'alpha'
          ? this.map.alphaSpawns[idx % this.map.alphaSpawns.length].clone()
          : this.map.botSpawns[idx % this.map.botSpawns.length].clone();

      const bot: BotActor = {
        id,
        name,
        team,
        soldier,
        pos: sp,
        yaw: team === 'alpha' ? Math.PI : 0,
        aimPitch: 0,
        hp: 100,
        maxHp: 100,
        alive: true,
        respawnTimer: 0,
        fireCooldown: 0.7 + Math.random() * 1.1,
        strafeDir: idx % 2 === 0 ? 1 : -1,
        strafeTimer: 1.4 + Math.random() * 1.4,
        walkPhase: Math.random() * Math.PI * 2,
        speed: 0,
        flashTimer: 0,
        shootRecoil: 0,
        hitFlash: 0,
        shootingFlag: 0,
        sprinting: false,
        crouching: false,
        targetWaypoint: this.pickWaypoint(sp),
        waypointTimer: 2 + Math.random() * 3,
        ammo: 30,
        reloading: false,
        reloadTimer: 0,
        lastKnownPos: null,
        memoryTimer: 0,
        reactionTimer: 0,
        strafeLean: 0,
        jumpVel: 0,
        jumpY: 0,
        deathTimer: 0,
        kills: 0,
        deaths: 0,
        headshots: 0,
        score: 0,
      };
      this.syncBotVisual(bot);
      this.bots.push(bot);
    };

    for (let i = 0; i < allyCount; i++) addBot('alpha', i);
    for (let i = 0; i < enemyCount; i++) addBot('bravo', i);
  }

  private pickWaypoint(from: THREE.Vector3): THREE.Vector3 {
    const candidates = this.map.botSpawns;
    for (let attempt = 0; attempt < 6; attempt++) {
      const p = candidates[Math.floor(Math.random() * candidates.length)];
      if (p.distanceTo(from) > 8) return p.clone();
    }
    return new THREE.Vector3((Math.random() - 0.5) * 20, 0.1, (Math.random() - 0.5) * 20);
  }

  private syncBotVisual(b: BotActor): void {
    b.soldier.group.position.copy(b.pos);
    b.soldier.group.rotation.y = b.yaw;
    b.soldier.shadowPlane.position.set(b.pos.x, b.pos.y + 0.03, b.pos.z);
  }

  private resetPlayerPosition(): void {
    this.playerPos.copy(this.map.playerSpawn);
    this.playerVel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.health = this.maxHealth;
    this.armor = this.maxArmor;
    this.grounded = true;
    this.jumpsLeft = 2;
    this.wallSliding = false;
    this.wallSlideSide = 0;
    this.scoped = false;
    this.reloading = false;
    this.reloadTimer = 0;
    this.recoilPitchOffset = 0;
    this.recoilYawOffset = 0;
  }

  // ─── PUBLIC API CALLED BY REACT ───────────────────────────────

  public setPlayerName(name: string): void {
    const clean = name.replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 16) || 'Operator';
    this.playerName = clean;
    try {
      localStorage.setItem('strikepoint_callsign', clean);
    } catch {
      // ignore
    }
    this.emitSnapshot();
  }

  public setTeamFormat(format: TeamFormat): void {
    this.teamFormat = format;
    this.emitSnapshot();
  }

  public setPlayStyle(style: PlayStyle): void {
    this.playStyle = style;
    this.emitSnapshot();
  }

  public setBotDifficulty(diff: BotDifficulty): void {
    this.botDifficulty = diff;
    this.emitSnapshot();
  }

  public setFillBots(fill: boolean): void {
    this.fillBots = fill;
    this.emitSnapshot();
  }

  public setMatchType(matchType: MatchType): void {
    this.matchType = matchType;
    this.emitSnapshot();
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.emitSnapshot();
  }

  public startSoloGame(format?: TeamFormat): void {
    if (format) this.teamFormat = format;
    this.net.disconnect();
    this.clearRemotePeers();
    this.clearZombies();
    this.roomCode = null;
    this.selfNetId = null;
    this.playStyle = 'solo';
    this.matchType = 'pvp';
    this.playerTeam = 'alpha';
    soundEngine.unlock();

    this.kills = 0;
    this.deaths = 0;
    this.headshots = 0;
    this.streak = 0;
    this.score = 0;
    this.alphaKills = 0;
    this.bravoKills = 0;
    this.matchTimeLeft = MATCH_DURATION_SEC; // Exact 5-minute match timer
    this.matchWinner = null;
    this.round = 1;
    this.playerWins = 0;
    this.botWins = 0;
    this.money = 99999;
    this.killFeed = [];
    this.killBanner = null;
    this.resetAllAmmo();
    this.resetPlayerPosition();
    this.spawnSoloSquads(this.teamFormat);
    this.phase = 'playing';
    this.requestPointerLock();
    this.emitSnapshot();
  }

  public startSoloSurvival(): void {
    this.net.disconnect();
    this.clearRemotePeers();
    this.clearBots();
    this.clearZombies();
    this.roomCode = null;
    this.selfNetId = null;
    this.playStyle = 'solo';
    this.matchType = 'survival';
    this.playerTeam = 'alpha';
    soundEngine.unlock();

    this.kills = 0;
    this.deaths = 0;
    this.headshots = 0;
    this.streak = 0;
    this.score = 0;
    this.alphaKills = 0;
    this.bravoKills = 0;
    this.matchTimeLeft = 0;
    this.matchWinner = null;
    this.wave = 1;
    this.soloZombiesPending = 8;
    this.zombiesRemaining = 8;
    this.soloWaveCooldown = 1.5;
    this.zombieWavePause = 2;
    this.soloZombieSpawnTimer = 0.5;
    this.money = 99999;
    this.killFeed = [];
    this.killBanner = {
      text: 'WAVE 1',
      sub: 'Survive the zombie horde!',
      timer: 2.0,
    };
    this.resetAllAmmo();
    this.resetPlayerPosition();
    this.phase = 'playing';
    this.requestPointerLock();
    this.emitSnapshot();
  }

  public joinOnlineMatch(opts: {
    action: 'quick' | 'create' | 'join';
    format: TeamFormat;
    matchType?: MatchType;
    roomCode?: string;
    fillBots: boolean;
    durationSec?: number;
    preferredTeam?: PreferredTeam;
  }): void {
    soundEngine.unlock();
    const mt: MatchType = opts.matchType ?? this.matchType;
    this.teamFormat = opts.format;
    this.matchType = mt;
    this.fillBots = opts.fillBots;
    this.playStyle = 'online';
    this.killFeed = [];
    this.killBanner = null;
    this.money = 99999;
    this.resetAllAmmo();
    this.net.connectAndJoin({
      action: opts.action,
      format: opts.format,
      matchType: mt,
      name: this.playerName,
      weaponId: this.getActiveWeapon().id,
      roomCode: opts.roomCode,
      fillBots: opts.fillBots,
      durationSec: opts.durationSec,
      preferredTeam: opts.preferredTeam,
    });
  }

  public rematch(): void {
    if (this.playStyle === 'online') {
      this.net.sendRematch();
    } else if (this.matchType === 'survival') {
      this.startSoloSurvival();
    } else {
      this.startSoloGame(this.teamFormat);
    }
  }

  public resumeGame(): void {
    soundEngine.unlock();
    this.phase = 'playing';
    this.lastClientX = -1;
    this.lastClientY = -1;
    this.requestPointerLock();
    this.emitSnapshot();
  }

  public openBuyMenu(): void {
    if (this.phase === 'title') {
      this.startSoloGame(this.teamFormat);
    }
    this.phase = 'buy';
    this.scoped = false;
    this.keys.clear();
    this.mouseDownLeft = false;
    this.lastClientX = -1;
    this.lastClientY = -1;
    soundEngine.setWallSliding(false);
    if (document.pointerLockElement) document.exitPointerLock();
    this.emitSnapshot();
  }

  public closeBuyMenu(): void {
    this.phase = 'playing';
    this.lastClientX = -1;
    this.lastClientY = -1;
    this.requestPointerLock();
    this.emitSnapshot();
  }

  public equipWeapon(weaponId: string): boolean {
    const w = getWeaponById(weaponId);
    if (w.slot === 1) this.primaryId = w.id;
    else if (w.slot === 2) this.secondaryId = w.id;
    else this.specialId = w.id;

    this.lastSlot = this.activeSlot;
    this.activeSlot = w.slot;
    this.ammoState.set(w.id, { mag: w.magSize, reserve: w.reserveAmmo });
    this.rebuildActiveWeaponModel();
    soundEngine.playSwitch();
    this.emitSnapshot();
    return true;
  }

  public toggleMute(): void {
    soundEngine.setMuted(!soundEngine.isMuted());
    this.emitSnapshot();
  }

  public setSensitivity(sens: number): void {
    this.sensitivity = THREE.MathUtils.clamp(sens, 0.0006, 0.008);
    try {
      localStorage.setItem('strikepoint_sens', String(this.sensitivity));
    } catch {
      // ignore
    }
    this.emitSnapshot();
  }

  public setMouseSmoothing(smooth: number): void {
    this.mouseSmoothing = THREE.MathUtils.clamp(smooth, 0, 1);
    try {
      localStorage.setItem('strikepoint_smooth', String(this.mouseSmoothing));
    } catch {
      // ignore
    }
    this.emitSnapshot();
  }

  public toggleFullscreen(): void {
    try {
      if (document.fullscreenElement) {
        const res = document.exitFullscreen?.();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } else {
        const el = document.documentElement;
        const res = el.requestFullscreen?.();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      // ignore fullscreen denial in restricted iframes
    }
  }

  public setGraphics(partial: Partial<GraphicsSettings>): void {
    this.graphics = { ...this.graphics, ...partial };
    this.applyGraphics(this.graphics, true);
    this.emitSnapshot();
  }

  public applyBoostPreset(preset: BoostPreset): void {
    const presets: Record<BoostPreset, Partial<GraphicsSettings>> = {
      mx940: {
        preset: 'mx940',
        renderScale: 0.8,
        shadows: 'off',
        shader: 'flat',
        tracers: true,
        bulletDecals: false,
        exposure: 1.08,
        fpsLimit: 60,
      },
      ultra_boost: {
        preset: 'ultra_boost',
        renderScale: 0.65,
        shadows: 'off',
        shader: 'flat',
        tracers: false,
        bulletDecals: false,
        exposure: 1.06,
        fpsLimit: 'unlimited',
      },
      balanced: {
        preset: 'balanced',
        renderScale: 0.9,
        shadows: 'fast',
        shader: 'daylight',
        tracers: true,
        bulletDecals: true,
        exposure: 1.08,
        fpsLimit: 'unlimited',
      },
      realistic: {
        preset: 'realistic',
        renderScale: 1.0,
        shadows: 'soft',
        shader: 'golden',
        tracers: true,
        bulletDecals: true,
        exposure: 1.12,
        fpsLimit: 'unlimited',
      },
      cinema: {
        preset: 'cinema',
        renderScale: 1.25,
        shadows: 'soft',
        shader: 'dusk',
        tracers: true,
        bulletDecals: true,
        exposure: 1.18,
        fpsLimit: 'unlimited',
      },
    };
    this.setGraphics(presets[preset]);
  }

  private computeEffectivePixelRatio(g: GraphicsSettings, cssW: number, cssH: number): number {
    const isLight = g.preset === 'mx940' || g.preset === 'ultra_boost';
    const baseDpr =
      this.isSoftwareGl || this.isLowSpecGpu || isLight || (this.isFullscreen && g.preset !== 'cinema')
        ? 1
        : Math.min(window.devicePixelRatio || 1, 1.5);
    let pr = this.isSoftwareGl
      ? Math.min(1, g.renderScale)
      : Math.max(0.45, Math.min(1.5, baseDpr * g.renderScale));

    // Cap total internal pixel count so fullscreen on 1080p/1440p/4K laptops stays silky smooth
    const maxPixels =
      g.preset === 'ultra_boost'
        ? 520_000
        : g.preset === 'mx940'
        ? 760_000
        : g.preset === 'balanced'
        ? this.isLowSpecGpu
          ? 920_000
          : this.isFullscreen
          ? 1_450_000
          : 2_073_600
        : g.preset === 'realistic'
        ? this.isLowSpecGpu
          ? 1_100_000
          : 2_073_600
        : 3_686_400;

    const totalPx = cssW * cssH * pr * pr;
    if (totalPx > maxPixels && cssW > 0 && cssH > 0) {
      pr = Math.max(0.45, Math.min(pr, Math.sqrt(maxPixels / (cssW * cssH))));
    }
    return Math.round(pr * 100) / 100;
  }

  private applyGraphics(g: GraphicsSettings, persist: boolean): void {
    const isLight = g.preset === 'mx940' || g.preset === 'ultra_boost';
    this.renderer.toneMappingExposure = g.exposure;

    const shadowAllowed = !this.isSoftwareGl && g.shadows !== 'off';
    this.renderer.shadowMap.enabled = shadowAllowed;
    this.renderer.shadowMap.type =
      g.shadows === 'soft' ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
    this.sunLight.castShadow = shadowAllowed;
    if (shadowAllowed) {
      const sz = g.shadows === 'soft' ? 2048 : 1024;
      if (this.sunLight.shadow.mapSize.width !== sz) {
        this.sunLight.shadow.mapSize.set(sz, sz);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    const skyCfg = this.sky.applyPreset(g.shader);
    // Drop expensive per-pixel PMREM env lookup on 940MX / ultra_boost presets for big fullscreen FPS gain
    this.scene.environment = isLight ? null : this.envTex;
    this.sunLight.color.setHex(skyCfg.sunColor);
    this.sunLight.intensity = isLight ? skyCfg.sunIntensity * 1.12 : skyCfg.sunIntensity;
    this.hemiLight.color.setHex(skyCfg.hemiSky);
    this.hemiLight.groundColor.setHex(skyCfg.hemiGround);
    this.hemiLight.intensity = isLight ? skyCfg.hemiIntensity + 0.34 : skyCfg.hemiIntensity;
    this.scene.background = new THREE.Color(skyCfg.bgColor);
    this.scene.fog = new THREE.Fog(skyCfg.fogColor, skyCfg.fogNear, skyCfg.fogFar);

    if (this.map) {
      // Cut foliage alphaTest overdraw & pause ambient dust motes on low-VRAM / boost presets!
      this.map.setLowSpecMode(isLight || g.shadows === 'off');
      this.map.syncWaterLighting({
        sunDir: skyCfg.sunDir,
        sunColor: skyCfg.sunColor,
        skyColor: skyCfg.skyColor,
        fogColor: skyCfg.fogColor,
        fogNear: skyCfg.fogNear,
        fogFar: skyCfg.fogFar,
      });
    }

    this.camera.fov = g.fov;
    this.camera.far = isLight ? 560 : 2400;
    this.camera.updateProjectionMatrix();
    this.handleResize(true);

    if (persist) {
      try {
        localStorage.setItem('strikepoint_graphics_v1', JSON.stringify(g));
      } catch {
        // ignore
      }
    }
  }

  public returnToTitle(): void {
    this.net.disconnect();
    this.clearRemotePeers();
    this.clearZombies();
    this.roomCode = null;
    this.selfNetId = null;
    this.phase = 'title';
    this.scoped = false;
    this.keys.clear();
    this.mouseDownLeft = false;
    this.lastClientX = -1;
    this.lastClientY = -1;
    soundEngine.setWallSliding(false);
    if (document.pointerLockElement) document.exitPointerLock();
    this.spawnSoloSquads('3v3');
    this.emitSnapshot();
  }

  public requestPointerLock(): void {
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock) {
        this.pointerLockSkipEvents = 3;
        this.lastClientX = -1;
        this.lastClientY = -1;
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  // ─── INPUT HANDLERS ───────────────────────────────────────────

  private handleResize(force = false): void {
    const w = Math.max(1, Math.round(this.container.clientWidth || window.innerWidth));
    const h = Math.max(1, Math.round(this.container.clientHeight || window.innerHeight));
    const pr = this.computeEffectivePixelRatio(this.graphics, w, h);
    if (!force && w === this.lastRenderW && h === this.lastRenderH && pr === this.lastEffectivePr) {
      return;
    }
    this.lastRenderW = w;
    this.lastRenderH = h;
    this.lastEffectivePr = pr;
    const aspect = w / h;
    if (Math.abs(this.camera.aspect - aspect) > 0.0005) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, true);
  }

  private handleFullscreenChange(): void {
    this.isFullscreen = Boolean(document.fullscreenElement);
    // Avoid spike delta when entering/leaving fullscreen while pointer lock transitions
    this.pointerLockSkipEvents = 4;
    this.lastClientX = -1;
    this.lastClientY = -1;
    this.handleResize(true);
    window.setTimeout(() => {
      if (!this.disposed) this.handleResize(true);
    }, 120);
    this.emitSnapshot();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }

    if (e.code === 'Tab') {
      e.preventDefault();
      this.keys.add('Tab');
      return;
    }

    if (e.repeat && (e.code === 'Space' || e.code === 'KeyB' || e.code === 'KeyR')) {
      return;
    }

    if (e.code === 'KeyB' && (this.phase === 'playing' || this.phase === 'buy')) {
      e.preventDefault();
      if (this.phase === 'buy') this.closeBuyMenu();
      else this.openBuyMenu();
      return;
    }

    if (e.code === 'Escape') {
      if (this.phase === 'buy') {
        this.closeBuyMenu();
        return;
      }
      if (this.phase === 'playing') {
        this.phase = 'paused';
        this.keys.clear();
        this.mouseDownLeft = false;
        soundEngine.setWallSliding(false);
        this.emitSnapshot();
        return;
      }
      if (this.phase === 'paused') {
        this.resumeGame();
        return;
      }
    }

    if (this.phase !== 'playing') return;

    this.keys.add(e.code);

    if (e.code === 'Space') {
      e.preventDefault();
      this.jumpBufferTimer = 0.14;
    } else if (e.code === 'KeyR') {
      this.startReload();
    } else if (e.code === 'Digit1') {
      this.switchSlot(1);
    } else if (e.code === 'Digit2') {
      this.switchSlot(2);
    } else if (e.code === 'Digit3') {
      this.switchSlot(3);
    } else if (e.code === 'KeyQ') {
      this.switchSlot(this.lastSlot);
    } else if (e.code === 'KeyE') {
      this.toggleScope();
    } else if (e.code === 'BracketRight') {
      this.cycleAllWeapons(1);
    } else if (e.code === 'BracketLeft') {
      this.cycleAllWeapons(-1);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.phase !== 'playing') return;
    const locked = document.pointerLockElement === this.renderer.domElement;
    const sensMult = this.scoped ? 0.42 : 1.0;

    if (locked) {
      // Ignore the bogus jump events Chromium/Windows fire right as pointer lock engages
      if (this.pointerLockSkipEvents > 0) {
        this.pointerLockSkipEvents -= 1;
        return;
      }
      const mx = e.movementX;
      const my = e.movementY;
      if (!Number.isFinite(mx) || !Number.isFinite(my)) return;
      // Ignore extreme Windows/Chromium pointer-lock jump spikes while allowing fast flicks
      if (Math.abs(mx) > 360 || Math.abs(my) > 360) return;

      const cmx = THREE.MathUtils.clamp(mx, -200, 200);
      const cmy = THREE.MathUtils.clamp(my, -200, 200);
      this.targetYaw -= cmx * this.sensitivity * sensMult;
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch - cmy * this.sensitivity * sensMult,
        -Math.PI / 2 + 0.04,
        Math.PI / 2 - 0.04
      );
      if (this.mouseSmoothing <= 0.01) {
        this.yaw = this.targetYaw;
        this.pitch = this.targetPitch;
      }
      return;
    }

    // Windowed drag fallback when pointer lock is unavailable: clamped client deltas
    if (!this.mouseDownLeft && e.buttons === 0) {
      this.lastClientX = -1;
      this.lastClientY = -1;
      return;
    }
    if (this.lastClientX < 0 || this.lastClientY < 0) {
      this.lastClientX = e.clientX;
      this.lastClientY = e.clientY;
      return;
    }
    const dx = THREE.MathUtils.clamp(e.clientX - this.lastClientX, -120, 120);
    const dy = THREE.MathUtils.clamp(e.clientY - this.lastClientY, -120, 120);
    this.lastClientX = e.clientX;
    this.lastClientY = e.clientY;

    this.targetYaw -= dx * this.sensitivity * sensMult;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - dy * this.sensitivity * sensMult,
      -Math.PI / 2 + 0.04,
      Math.PI / 2 - 0.04
    );
    if (this.mouseSmoothing <= 0.01) {
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
    }
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.phase !== 'playing') return;
    soundEngine.unlock();
    this.lastClientX = e.clientX;
    this.lastClientY = e.clientY;
    if (document.pointerLockElement !== this.renderer.domElement) {
      this.requestPointerLock();
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.tryShoot(true);
    } else if (e.button === 2) {
      this.toggleScope();
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.lastClientX = -1;
      this.lastClientY = -1;
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.phase !== 'playing') return;
    if (Math.abs(e.deltaY) < 4) return;
    this.cycleAllWeapons(e.deltaY > 0 ? 1 : -1);
  }

  private handlePointerLockChange(): void {
    if (document.pointerLockElement === this.renderer.domElement) {
      this.pointerLockSkipEvents = 3;
      this.lastClientX = -1;
      this.lastClientY = -1;
      return;
    }
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.keys.clear();
      this.mouseDownLeft = false;
      this.lastClientX = -1;
      this.lastClientY = -1;
      soundEngine.setWallSliding(false);
      this.emitSnapshot();
    }
  }

  private switchSlot(slot: 1 | 2 | 3): void {
    if (this.activeSlot === slot) return;
    this.lastSlot = this.activeSlot;
    this.activeSlot = slot;
    this.rebuildActiveWeaponModel();
    soundEngine.playSwitch();
    this.emitSnapshot();
  }

  private cycleAllWeapons(dir: 1 | -1): void {
    const active = this.getActiveWeapon();
    const idx = WEAPONS.findIndex((w) => w.id === active.id);
    const nextW = WEAPONS[(idx + dir + WEAPONS.length) % WEAPONS.length];
    if (nextW.slot === 1) this.primaryId = nextW.id;
    else if (nextW.slot === 2) this.secondaryId = nextW.id;
    else this.specialId = nextW.id;
    this.activeSlot = nextW.slot;
    this.ammoState.set(nextW.id, { mag: nextW.magSize, reserve: nextW.reserveAmmo });
    this.rebuildActiveWeaponModel();
    soundEngine.playSwitch();
    this.emitSnapshot();
  }

  private toggleScope(): void {
    const w = this.getActiveWeapon();
    if (!w.scopeFov) return;
    this.scoped = !this.scoped;
    soundEngine.playScope();
    this.emitSnapshot();
  }

  private startReload(): void {
    const w = this.getActiveWeapon();
    if (w.fireMode === 'melee' || this.reloading) return;
    const st = this.ammoState.get(w.id)!;
    if (st.mag >= w.magSize || st.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = w.reloadTime;
    this.scoped = false;
    soundEngine.playReload();
    this.emitSnapshot();
  }

  // ─── COMBAT & SHOOTING ────────────────────────────────────────

  private tryShoot(isFreshClick: boolean): void {
    if (this.reloading || this.fireCooldown > 0 || this.health <= 0) return;
    const w = this.getActiveWeapon();

    if (w.fireMode === 'melee') {
      this.performMelee(w);
      return;
    }

    if (w.fireMode === 'semi' && !isFreshClick) return;
    if (w.fireMode === 'burst' && !isFreshClick && this.burstQueue <= 0) return;

    const st = this.ammoState.get(w.id)!;
    if (st.mag <= 0) {
      if (isFreshClick) {
        soundEngine.playEmpty();
        this.startReload();
      }
      return;
    }

    if (w.fireMode === 'burst' && isFreshClick && this.burstQueue === 0) {
      this.burstQueue = (w.burstCount ?? 3) - 1;
      this.burstTimer = 0.068;
    }

    st.mag -= 1;
    this.fireCooldown = 60 / w.rpm;
    this.fireBullet(w);

    if (st.mag === 0 && (st.reserve > 0 || w.fireMode === 'taser')) {
      this.startReload();
    }
  }

  private intersectRaySphere(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    cx: number,
    cy: number,
    cz: number,
    r: number,
    maxDist: number
  ): number {
    const fx = ox - cx;
    const fy = oy - cy;
    const fz = oz - cz;
    const b = fx * dx + fy * dy + fz * dz;
    const c = fx * fx + fy * fy + fz * fz - r * r;
    const disc = b * b - c;
    if (disc < 0) return -1;
    const t = -b - Math.sqrt(disc);
    if (t >= 0 && t <= maxDist) return t;
    if (c <= 0) return 0.05; // Origin inside sphere (point-blank shot)
    return -1;
  }

  private intersectRayCylinderY(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    cx: number,
    cz: number,
    yMin: number,
    yMax: number,
    r: number,
    maxDist: number
  ): number {
    const fx = ox - cx;
    const fz = oz - cz;
    const a = dx * dx + dz * dz;
    if (a < 1e-6) {
      // Nearly vertical ray
      if (fx * fx + fz * fz > r * r) return -1;
      if (oy >= yMin && oy <= yMax) return 0.05;
      const tLow = (yMin - oy) / (dy || 1e-6);
      const tHigh = (yMax - oy) / (dy || 1e-6);
      const tMin = Math.min(tLow, tHigh);
      return tMin >= 0 && tMin <= maxDist ? tMin : -1;
    }
    const b = fx * dx + fz * dz;
    const c = fx * fx + fz * fz - r * r;
    const disc = b * b - a * c;
    if (disc < 0) return -1;
    const sq = Math.sqrt(disc);
    let t = (-b - sq) / a;
    if (t < 0) {
      // If origin is inside radius horizontally, check y overlap
      if (c <= 0 && oy >= yMin && oy <= yMax) return 0.05;
      t = (-b + sq) / a;
    }
    if (t >= 0 && t <= maxDist) {
      const hy = oy + dy * t;
      if (hy >= yMin && hy <= yMax) return t;
    }
    // Check top/bottom caps for steep shots from high ground
    if (Math.abs(dy) > 1e-5) {
      const tCap = ((dy < 0 ? yMax : yMin) - oy) / dy;
      if (tCap >= 0 && tCap <= maxDist) {
        const hx = fx + dx * tCap;
        const hz = fz + dz * tCap;
        if (hx * hx + hz * hz <= r * r) return tCap;
      }
    }
    return -1;
  }

  private raycastEnemies(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number
  ): {
    dist: number;
    isHead: boolean;
    point: THREE.Vector3;
    userData: Record<string, unknown>;
  } | null {
    let bestDist = maxDist;
    let bestHead = false;
    let bestData: Record<string, unknown> | null = null;

    const testTarget = (
      cx: number,
      baseY: number,
      cz: number,
      bodyRadius: number,
      bodyHeight: number,
      headX: number,
      headY: number,
      headZ: number,
      headRadius: number,
      userData: Record<string, unknown>
    ) => {
      // Generous headshot sphere checked first (prioritized if hit)
      const th = this.intersectRaySphere(
        ox,
        oy,
        oz,
        dx,
        dy,
        dz,
        headX,
        headY,
        headZ,
        headRadius,
        bestDist
      );
      const tb = this.intersectRayCylinderY(
        ox,
        oy,
        oz,
        dx,
        dy,
        dz,
        cx,
        cz,
        baseY - 0.1,
        baseY + bodyHeight,
        bodyRadius,
        bestDist
      );
      if (th >= 0 && (tb < 0 || th <= tb + 0.28)) {
        bestDist = th;
        bestHead = true;
        bestData = userData;
      } else if (tb >= 0) {
        bestDist = tb;
        bestHead = false;
        bestData = userData;
      }
    };

    // Enemy bots (big generous cylinder + head sphere covering legs, arms, vest & helmet)
    for (const b of this.bots) {
      if (!b.alive || b.team === this.playerTeam) continue;
      const baseY = b.pos.y + b.jumpY;
      const bodyH = b.crouching ? 1.18 : 1.58;
      const headY = baseY + (b.crouching ? 1.28 : 1.68);
      testTarget(
        b.pos.x,
        baseY,
        b.pos.z,
        0.64,
        bodyH,
        b.pos.x,
        headY,
        b.pos.z,
        0.38,
        { botId: b.id, team: b.team }
      );
    }

    // Remote real players (extra forgiving for network movement interpolation!)
    if (this.matchType === 'pvp') {
      for (const peer of this.remotePeers.values()) {
        if (!peer.state.alive || peer.state.team === this.playerTeam) continue;
        const baseY = peer.displayPos.y;
        const bodyH = peer.state.crouching ? 1.18 : 1.58;
        const headY = baseY + (peer.state.crouching ? 1.28 : 1.68);
        testTarget(
          peer.displayPos.x,
          baseY,
          peer.displayPos.z,
          0.72,
          bodyH,
          peer.displayPos.x,
          headY,
          peer.displayPos.z,
          0.42,
          { remoteId: peer.id, team: peer.state.team }
        );
      }
    }

    // Zombies (generous scaled cylinder + slightly forward hunched head sphere)
    for (const zm of this.zombies.values()) {
      const scale = zm.kind === 'brute' ? 1.32 : zm.kind === 'runner' ? 0.94 : 1.0;
      const baseY = zm.displayPos.y;
      const headFwd = 0.14 * scale;
      const headX = zm.displayPos.x + Math.sin(zm.displayYaw) * headFwd;
      const headZ = zm.displayPos.z + Math.cos(zm.displayYaw) * headFwd;
      const headY = baseY + (zm.kind === 'runner' ? 1.44 : 1.58) * scale;
      testTarget(
        zm.displayPos.x,
        baseY,
        zm.displayPos.z,
        0.72 * scale,
        1.56 * scale,
        headX,
        headY,
        headZ,
        0.44 * scale,
        { zombieId: zm.id, team: 'bravo' }
      );
    }

    if (!bestData) return null;
    return {
      dist: bestDist,
      isHead: bestHead,
      point: new THREE.Vector3(ox + dx * bestDist, oy + dy * bestDist, oz + dz * bestDist),
      userData: bestData,
    };
  }

  private performMelee(w: WeaponDef): void {
    this.fireCooldown = 60 / w.rpm;
    this.knifeSwing = 1.0;
    soundEngine.playShoot('knife');

    this.camera.getWorldPosition(_rayOrigin);
    this.camera.getWorldDirection(_rayDir);

    const hit = this.raycastEnemies(
      _rayOrigin.x,
      _rayOrigin.y,
      _rayOrigin.z,
      _rayDir.x,
      _rayDir.y,
      _rayDir.z,
      w.range + 0.85
    );
    if (hit) {
      const dmg = w.damage * (hit.isHead ? w.headshotMult : 1);
      this.applyHit(hit.userData, dmg, hit.isHead, w);
      this.spawnSparks(hit.point, 0xef4444, 6);
    }
  }

  private fireBullet(w: WeaponDef): void {
    soundEngine.playShoot(w.soundType);

    this.viewmodelRecoilZ = w.modelType === 'sniper' ? 0.14 : 0.065;
    this.viewmodelRecoilPitch = w.modelType === 'sniper' ? 0.14 : 0.05;
    this.muzzleFlashTimer = 0.045;
    this.muzzleFlashMesh.visible = true;
    this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleFlashMesh.scale.setScalar(
      w.suppressed ? 0.5 : w.modelType === 'sniper' ? 1.5 : 1.0
    );
    this.muzzleLight.intensity = w.suppressed ? 0.8 : 4.2;

    const speed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const spreadMult = this.scoped
      ? 0.25
      : this.crouching
      ? 0.58
      : this.wallSliding
      ? 0.85
      : 1.0;
    const totalSpread =
      (w.spread +
        (speed > 1.2 ? w.moveSpread : 0) +
        (!this.grounded ? w.jumpSpread : 0)) *
      spreadMult;

    this.camera.getWorldPosition(_rayOrigin);
    this.camera.getWorldDirection(_forward);
    _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const up = _vec3A.set(0, 1, 0).applyQuaternion(this.camera.quaternion);

    const muzzleWorld = _vec3B.copy(this.muzzleFlashMesh.position);
    this.weaponPivot.localToWorld(muzzleWorld);

    const pellets = w.pellets ?? 1;
    let lastEnd = _vec3A.copy(_rayOrigin).addScaledVector(_forward, 40).clone();

    for (let p = 0; p < pellets; p++) {
      const sx = (Math.random() - 0.5) * 2 * totalSpread;
      const sy = (Math.random() - 0.5) * 2 * totalSpread;
      _rayDir
        .copy(_forward)
        .addScaledVector(_right, sx)
        .addScaledVector(up, sy)
        .normalize();

      const worldHit = this.map.raycastWorld(
        _rayOrigin.x,
        _rayOrigin.y,
        _rayOrigin.z,
        _rayDir.x,
        _rayDir.y,
        _rayDir.z,
        w.range
      );
      const worldDist = worldHit ? worldHit.distance : w.range;

      const enemyHit = this.raycastEnemies(
        _rayOrigin.x,
        _rayOrigin.y,
        _rayOrigin.z,
        _rayDir.x,
        _rayDir.y,
        _rayDir.z,
        worldDist + 0.08
      );

      let endPoint = _vec3A.copy(_rayOrigin).addScaledVector(_rayDir, worldDist).clone();

      if (enemyHit) {
        endPoint = enemyHit.point;
        const distFalloff = Math.max(0.45, 1 - (enemyHit.dist / w.range) * 0.45);
        const dmg = w.damage * distFalloff * (enemyHit.isHead ? w.headshotMult : 1);
        this.applyHit(enemyHit.userData, dmg, enemyHit.isHead, w);
        this.spawnSparks(
          enemyHit.point,
          enemyHit.isHead ? 0xfbbf24 : 0xef4444,
          enemyHit.isHead ? 9 : 5
        );
      } else if (worldHit) {
        const hitPt = new THREE.Vector3(worldHit.px, worldHit.py, worldHit.pz);
        endPoint = hitPt;
        this.spawnSparks(hitPt, 0xd8c3a2, 4);
        if (this.graphics.bulletDecals) {
          this.spawnDecal(hitPt, new THREE.Vector3(worldHit.nx, worldHit.ny, worldHit.nz));
        }
      }

      lastEnd = endPoint;
      if (this.graphics.tracers && p < 3) {
        this.spawnTracer(
          muzzleWorld,
          endPoint,
          w.fireMode === 'taser' ? 0x38bdf8 : w.suppressed ? 0xffe8a3 : 0xffd166
        );
      }
    }

    if (this.playStyle === 'online') {
      this.net.sendShoot({
        weaponId: w.id,
        ex: lastEnd.x,
        ey: lastEnd.y,
        ez: lastEnd.z,
      });
    }

    const pitchRad = THREE.MathUtils.degToRad(w.recoilPitch);
    const yawRad = THREE.MathUtils.degToRad((Math.random() - 0.5) * 2 * w.recoilYaw);
    this.recoilPitchOffset += pitchRad * 0.58;
    this.recoilYawOffset += yawRad * 0.58;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch + pitchRad * 0.36,
      -Math.PI / 2 + 0.04,
      Math.PI / 2 - 0.04
    );
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + pitchRad * 0.36,
      -Math.PI / 2 + 0.04,
      Math.PI / 2 - 0.04
    );
    // Keep horizontal aim purely visual via recoilYawOffset so firing never causes permanent yaw drift
    this.crosshairSpread = Math.min(0.11, this.crosshairSpread + 0.018);
  }

  private applyHit(
    userData: Record<string, unknown>,
    damage: number,
    headshot: boolean,
    w: WeaponDef
  ): void {
    this.hitMarker = 1.0;
    this.hitHeadshot = headshot;
    soundEngine.playHit(headshot);

    if (typeof userData.zombieId === 'string') {
      const vis = this.zombies.get(userData.zombieId);
      if (vis) vis.hitFlash = 0.14;
      if (this.playStyle === 'online') {
        this.net.sendZombieHit({
          zombieId: userData.zombieId,
          damage: Math.round(damage),
          headshot,
          wallSlideKill: this.wallSliding,
          weaponName: w.shortName,
        });
      } else if (vis) {
        vis.hp -= damage;
        if (vis.hp <= 0) {
          this.kills += 1;
          this.alphaKills += 1;
          if (headshot) this.headshots += 1;
          this.streak += 1;
          const pts = vis.kind === 'brute' ? 250 : vis.kind === 'runner' ? 125 : 100;
          this.score += pts + (headshot ? 50 : 0) + (this.wallSliding ? 75 : 0);
          soundEngine.playKill(headshot);
          const vName =
            vis.kind === 'brute'
              ? 'Brute Zombie'
              : vis.kind === 'runner'
              ? 'Runner Zombie'
              : 'Zombie';
          this.killBanner = {
            text: headshot ? 'HEADSHOT' : 'ZOMBIE KILLED',
            sub: `${vName} · ${w.shortName}`,
            timer: 1.1,
          };
          this.killFeed.unshift({
            id: this.killFeedId++,
            killer: this.playerName,
            victim: vName,
            weapon: w.shortName,
            headshot,
            playerKill: true,
            wallSlideKill: this.wallSliding,
            killerTeam: 'alpha',
            timestamp: Date.now(),
          });
          if (this.killFeed.length > 5) this.killFeed.pop();
          this.spawnSparks(
            new THREE.Vector3(vis.displayPos.x, vis.displayPos.y + 1.1, vis.displayPos.z),
            0x84cc16,
            8
          );
          this.scene.remove(vis.mesh.group);
          this.scene.remove(vis.mesh.shadowPlane);
          vis.mesh.dispose();
          this.zombies.delete(userData.zombieId);
        }
      }
      return;
    }

    if (typeof userData.remoteId === 'string' && this.playStyle === 'online') {
      if (this.matchType === 'survival') return;
      const peer = this.remotePeers.get(userData.remoteId);
      if (peer) peer.hitFlash = 0.14;
      this.net.sendHit({
        targetId: userData.remoteId,
        damage: Math.round(damage),
        headshot,
        wallSlideKill: this.wallSliding,
        weaponName: w.shortName,
      });
      return;
    }

    if (typeof userData.botId === 'string') {
      this.damageBot(userData.botId, damage, headshot, w);
    }
  }

  private damageBot(
    botId: string,
    amount: number,
    headshot: boolean,
    w: WeaponDef,
    attackerBot?: BotActor
  ): void {
    const b = this.bots.find((x) => x.id === botId);
    if (!b || !b.alive) return;

    b.hp -= amount;
    b.hitFlash = 0.14;

    if (b.hp <= 0) {
      b.alive = false;
      b.hp = 0;
      b.deaths += 1;
      b.deathTimer = 0.55;
      b.respawnTimer = 2.8;
      b.soldier.muzzleFlash.visible = false;

      if (b.team === 'alpha') this.bravoKills += 1;
      else this.alphaKills += 1;

      if (!attackerBot) {
        const isWallSlideKill = this.wallSliding;
        this.kills += 1;
        this.streak += 1;
        if (headshot) this.headshots += 1;
        const pts =
          (headshot ? 150 : 100) +
          (isWallSlideKill ? 100 : 0) +
          (this.streak >= 3 ? 50 : 0);
        this.score += pts;
        soundEngine.playKill(headshot);

        this.killBanner = {
          text: isWallSlideKill
            ? 'WALL-SLIDE KILL'
            : headshot
            ? 'HEADSHOT'
            : 'ELIMINATED',
          sub: `${w.name} · +${pts}`,
          timer: 1.35,
        };
        this.killFeed.unshift({
          id: this.killFeedId++,
          killer: this.playerName,
          victim: b.name,
          weapon: w.shortName,
          headshot,
          playerKill: true,
          wallSlideKill: isWallSlideKill,
          killerTeam: this.playerTeam,
          timestamp: Date.now(),
        });
      } else {
        attackerBot.kills += 1;
        if (headshot) attackerBot.headshots += 1;
        attackerBot.score += headshot ? 150 : 100;
        this.killFeed.unshift({
          id: this.killFeedId++,
          killer: attackerBot.name,
          victim: b.name,
          weapon: 'Rifle',
          headshot,
          playerKill: false,
          wallSlideKill: false,
          killerTeam: attackerBot.team,
          timestamp: Date.now(),
        });
      }
      if (this.killFeed.length > 5) this.killFeed.pop();
    }
  }

  // ─── FX HELPERS ───────────────────────────────────────────────

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ mesh: line, life: 0.09, maxLife: 0.09 });
  }

  private spawnSparks(pos: THREE.Vector3, color: number, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        Math.random() * 4.5 + 1.2,
        (Math.random() - 0.5) * 6
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.28 + Math.random() * 0.16, maxLife: 0.4 });
    }
  }

  private spawnDecal(pos: THREE.Vector3, normal: THREE.Vector3): void {
    const mesh = new THREE.Mesh(this.decalGeo, this.decalMat);
    mesh.position.copy(pos).addScaledVector(normal, 0.02);
    mesh.lookAt(pos.clone().add(normal));
    this.scene.add(mesh);
    this.decals.push({ mesh, life: 12 });
    if (this.decals.length > 48) {
      const old = this.decals.shift()!;
      this.scene.remove(old.mesh);
    }
  }

  // ─── PHYSICS ──────────────────────────────────────────────────

  private updatePlayerPhysics(dt: number): void {
    const w = this.getActiveWeapon();
    this.crouching = this.keys.has('ControlLeft') || this.keys.has('KeyC');
    const wantSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      !this.crouching &&
      !this.scoped &&
      this.keys.has('KeyW');

    let wishX = 0;
    let wishZ = 0;
    if (this.keys.has('KeyW')) wishZ -= 1;
    if (this.keys.has('KeyS')) wishZ += 1;
    if (this.keys.has('KeyA')) wishX -= 1;
    if (this.keys.has('KeyD')) wishX += 1;

    const len = Math.hypot(wishX, wishZ);
    if (len > 0) {
      wishX /= len;
      wishZ /= len;
    }

    this.sprinting = wantSprint && len > 0;
    const baseSpeed = 7.4 * w.moveSpeed;
    const targetSpeed = this.crouching
      ? baseSpeed * 0.56
      : this.scoped
      ? baseSpeed * 0.58
      : this.sprinting
      ? baseSpeed * 1.48
      : baseSpeed;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const moveX = wishX * cosY + wishZ * sinY;
    const moveZ = -wishX * sinY + wishZ * cosY;

    const accel = this.grounded ? 14.5 : this.wallSliding ? 11.0 : 5.2;
    const targetVx = moveX * targetSpeed * (this.wallSliding ? 1.18 : 1);
    const targetVz = moveZ * targetSpeed * (this.wallSliding ? 1.18 : 1);

    if (len > 0 || this.grounded) {
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, accel, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, accel, dt);
    }

    if (this.grounded) {
      this.coyoteTimer = 0.12;
      this.jumpsLeft = 2;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    this.wallCoyoteTimer = Math.max(0, this.wallCoyoteTimer - dt);

    const wallCheck = this.detectNearbyWall(this.playerPos, PLAYER_RADIUS + 0.34);
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const canWallSlide =
      !this.grounded && wallCheck.hit && this.playerPos.y > 0.25 && horizSpeed > 2.2;

    if (canWallSlide) {
      this.wallSliding = true;
      this.wallNormal.copy(wallCheck.normal);
      this.lastWallNormal.copy(wallCheck.normal);
      this.wallCoyoteTimer = 0.16;
      this.jumpsLeft = 1;

      const rightX = cosY;
      const rightZ = -sinY;
      const dotR = wallCheck.normal.x * rightX + wallCheck.normal.z * rightZ;
      this.wallSlideSide = dotR > 0 ? -1 : 1;

      const minFall = wallCheck.wallRun ? -1.4 : -2.6;
      if (this.playerVel.y < minFall) {
        this.playerVel.y = THREE.MathUtils.damp(this.playerVel.y, minFall, 12, dt);
      }
      if (wallCheck.wallRun && len > 0 && horizSpeed < 11.4) {
        const factor = 1 + 2.2 * dt;
        this.playerVel.x *= Math.min(1.06, factor);
        this.playerVel.z *= Math.min(1.06, factor);
      }
    } else {
      this.wallSliding = false;
      this.wallSlideSide = 0;
    }

    soundEngine.setWallSliding(this.wallSliding && this.phase === 'playing');

    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        this.playerVel.y = JUMP_SPEED;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpsLeft = 1;
        this.jumpBufferTimer = 0;
        soundEngine.playJump(false);
      } else if (this.wallSliding || this.wallCoyoteTimer > 0) {
        const n = this.wallSliding ? this.wallNormal : this.lastWallNormal;
        this.playerVel.y = WALL_JUMP_UP;
        this.playerVel.x += n.x * WALL_JUMP_OUT;
        this.playerVel.z += n.z * WALL_JUMP_OUT;
        this.wallSliding = false;
        this.wallCoyoteTimer = 0;
        this.jumpsLeft = 1;
        this.jumpBufferTimer = 0;
        soundEngine.playWallJump();
      } else if (this.jumpsLeft > 0) {
        this.playerVel.y = DOUBLE_JUMP_SPEED;
        if (len > 0) {
          this.playerVel.x = THREE.MathUtils.lerp(
            this.playerVel.x,
            moveX * targetSpeed * 1.15,
            0.45
          );
          this.playerVel.z = THREE.MathUtils.lerp(
            this.playerVel.z,
            moveZ * targetSpeed * 1.15,
            0.45
          );
        }
        this.jumpsLeft -= 1;
        this.jumpBufferTimer = 0;
        soundEngine.playJump(true);
      }
    }

    const grav = this.wallSliding ? GRAVITY * 0.24 : GRAVITY;
    this.playerVel.y -= grav * dt;

    // Anti-tunneling substepped movement so fast sprint / wall-jumps can NEVER glitch through walls!
    const playerH = this.crouching ? PLAYER_CROUCH_HEIGHT : PLAYER_STAND_HEIGHT;
    const stepDist = Math.hypot(this.playerVel.x * dt, this.playerVel.z * dt);
    const substeps = Math.max(1, Math.min(6, Math.ceil(stepDist / 0.42)));
    const sdt = dt / substeps;
    for (let s = 0; s < substeps; s++) {
      this.playerPos.x += this.playerVel.x * sdt;
      this.resolveAxisCollision('x', playerH);
      this.playerPos.z += this.playerVel.z * sdt;
      this.resolveAxisCollision('z', playerH);
      this.playerPos.y += this.playerVel.y * sdt;
      this.resolveVerticalCollision(playerH);
    }

    // Hard un-glitchable map border clamp + safety floor/ceiling recovery
    const lim = this.map.borderLimit;
    let hitBorder = false;
    if (this.playerPos.x < -lim) {
      this.playerPos.x = -lim;
      this.playerVel.x = Math.max(0, this.playerVel.x);
      hitBorder = true;
    } else if (this.playerPos.x > lim) {
      this.playerPos.x = lim;
      this.playerVel.x = Math.min(0, this.playerVel.x);
      hitBorder = true;
    }
    if (this.playerPos.z < -lim) {
      this.playerPos.z = -lim;
      this.playerVel.z = Math.max(0, this.playerVel.z);
      hitBorder = true;
    } else if (this.playerPos.z > lim) {
      this.playerPos.z = lim;
      this.playerVel.z = Math.min(0, this.playerVel.z);
      hitBorder = true;
    }
    if (this.playerPos.y < 0 || !Number.isFinite(this.playerPos.y)) {
      this.playerPos.y = 0;
      this.playerVel.y = 0;
      this.grounded = true;
    } else if (this.playerPos.y > 115) {
      this.playerPos.y = 115;
      this.playerVel.y = Math.min(0, this.playerVel.y);
    }
    this.borderWarning =
      hitBorder ||
      Math.abs(this.playerPos.x) > lim - 1.4 ||
      Math.abs(this.playerPos.z) > lim - 1.4;

    const groundSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.grounded && groundSpeed > 1.4) {
      this.bobPhase += dt * (this.sprinting ? 14.5 : 10.0);
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        soundEngine.playFootstep(this.sprinting);
        this.footstepTimer = this.sprinting ? 0.28 : this.crouching ? 0.52 : 0.38;
      }
    } else if (this.wallSliding) {
      this.bobPhase += dt * 11;
    }

    const targetEye = this.crouching ? EYE_CROUCH : EYE_STAND;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 14, dt);
    const targetRoll = this.wallSliding ? this.wallSlideSide * -0.22 : 0;
    this.cameraRoll = THREE.MathUtils.damp(this.cameraRoll, targetRoll, 11, dt);

    const baseFov = this.graphics.fov || BASE_FOV;
    const targetFov =
      this.scoped && w.scopeFov
        ? w.scopeFov
        : baseFov + (this.wallSliding ? 11 : this.sprinting ? 8.5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 13, dt);
      this.camera.updateProjectionMatrix();
    }

    const bobY =
      this.grounded && groundSpeed > 1.4
        ? Math.sin(this.bobPhase) * (this.sprinting ? 0.06 : 0.032)
        : 0;
    this.camera.position.set(
      this.playerPos.x,
      this.playerPos.y + this.eyeHeight + bobY,
      this.playerPos.z
    );
    _euler.set(
      this.pitch + this.recoilPitchOffset * 0.25,
      this.yaw + this.recoilYawOffset * 0.18,
      this.cameraRoll,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(_euler);
  }

  private detectNearbyWall(
    pos: THREE.Vector3,
    checkRadius: number
  ): { hit: boolean; normal: THREE.Vector3; wallRun: boolean } {
    const outNormal = new THREE.Vector3();
    let bestDist = checkRadius;
    let hit = false;
    let wallRun = false;

    const nearby = this.map.queryColliders(
      pos.x - checkRadius,
      pos.x + checkRadius,
      pos.z - checkRadius,
      pos.z + checkRadius
    );
    for (let i = 0; i < nearby.length; i++) {
      const box = nearby[i];
      if (box.maxY - box.minY < 2.2) continue;
      if (pos.y + 1.4 < box.minY || pos.y + 0.3 > box.maxY) continue;
      const closestX = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.001 && dist < bestDist) {
        bestDist = dist;
        outNormal.set(dx / dist, 0, dz / dist);
        hit = true;
        wallRun = box.wallRun;
      }
    }
    return { hit, normal: outNormal, wallRun };
  }

  private resolveAxisCollision(axis: 'x' | 'z', playerH: number): void {
    const p = this.playerPos;
    const nearby = this.map.queryColliders(
      p.x - PLAYER_RADIUS - 0.1,
      p.x + PLAYER_RADIUS + 0.1,
      p.z - PLAYER_RADIUS - 0.1,
      p.z + PLAYER_RADIUS + 0.1
    );
    for (let i = 0; i < nearby.length; i++) {
      const b = nearby[i];
      if (p.y + playerH <= b.minY + 0.02 || p.y >= b.maxY - 0.02) continue;
      const overlapX = p.x + PLAYER_RADIUS > b.minX && p.x - PLAYER_RADIUS < b.maxX;
      const overlapZ = p.z + PLAYER_RADIUS > b.minZ && p.z - PLAYER_RADIUS < b.maxZ;
      if (overlapX && overlapZ) {
        if (b.maxY - p.y <= 0.95 && this.grounded) {
          p.y = b.maxY;
          continue;
        }
        if (axis === 'x') {
          if (this.playerVel.x > 0) p.x = b.minX - PLAYER_RADIUS;
          else if (this.playerVel.x < 0) p.x = b.maxX + PLAYER_RADIUS;
          this.playerVel.x = 0;
        } else {
          if (this.playerVel.z > 0) p.z = b.minZ - PLAYER_RADIUS;
          else if (this.playerVel.z < 0) p.z = b.maxZ + PLAYER_RADIUS;
          this.playerVel.z = 0;
        }
      }
    }
  }

  private resolveVerticalCollision(playerH: number): void {
    const p = this.playerPos;
    this.grounded = false;
    if (p.y <= 0) {
      p.y = 0;
      this.playerVel.y = 0;
      this.grounded = true;
    }
    const nearby = this.map.queryColliders(
      p.x - PLAYER_RADIUS - 0.1,
      p.x + PLAYER_RADIUS + 0.1,
      p.z - PLAYER_RADIUS - 0.1,
      p.z + PLAYER_RADIUS + 0.1
    );
    for (let i = 0; i < nearby.length; i++) {
      const b = nearby[i];
      const overlapX = p.x + PLAYER_RADIUS > b.minX && p.x - PLAYER_RADIUS < b.maxX;
      const overlapZ = p.z + PLAYER_RADIUS > b.minZ && p.z - PLAYER_RADIUS < b.maxZ;
      if (!overlapX || !overlapZ) continue;
      if (this.playerVel.y <= 0 && p.y <= b.maxY && p.y >= b.maxY - 1.1) {
        p.y = b.maxY;
        this.playerVel.y = 0;
        this.grounded = true;
      } else if (
        this.playerVel.y > 0 &&
        p.y + playerH >= b.minY &&
        p.y + playerH <= b.minY + 0.9
      ) {
        p.y = b.minY - playerH;
        this.playerVel.y = 0;
      }
    }
  }

  // ─── ARTICULATED SOLO BOTS & REMOTE PEERS ─────────────────────

  private updateBots(dt: number): void {
    const profile =
      this.botDifficulty === 'pro'
        ? {
            combatSpeed: 6.0,
            patrolSpeed: 8.2,
            turnRate: 14,
            reactionDelay: 0.16,
            fireMin: 0.22,
            fireVar: 0.2,
            jumpChance: 0.028,
            crouchChance: 0.62,
            sightRange: 108,
          }
        : this.botDifficulty === 'easy'
        ? {
            combatSpeed: 4.8,
            patrolSpeed: 6.6,
            turnRate: 8.5,
            reactionDelay: 0.48,
            fireMin: 0.52,
            fireVar: 0.33,
            jumpChance: 0.004,
            crouchChance: 0.25,
            sightRange: 84,
          }
        : {
            combatSpeed: 5.4,
            patrolSpeed: 7.4,
            turnRate: 11.5,
            reactionDelay: 0.3,
            fireMin: 0.34,
            fireVar: 0.28,
            jumpChance: 0.014,
            crouchChance: 0.48,
            sightRange: 96,
          };

    for (const b of this.bots) {
      if (!b.alive) {
        b.deathTimer = Math.max(0, b.deathTimer - dt);
        b.soldier.group.rotation.x = THREE.MathUtils.damp(
          b.soldier.group.rotation.x,
          -Math.PI * 0.48,
          8,
          dt
        );
        b.soldier.group.position.y = Math.max(
          b.pos.y - 0.1,
          b.soldier.group.position.y - dt * 1.4
        );
        if (b.deathTimer <= 0) b.soldier.group.visible = false;

        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          const sp =
            b.team === 'alpha'
              ? this.map.alphaSpawns[Math.floor(Math.random() * this.map.alphaSpawns.length)]
              : this.map.botSpawns[Math.floor(Math.random() * this.map.botSpawns.length)];
          b.pos.copy(sp);
          b.hp = b.maxHp;
          b.ammo = 30;
          b.reloading = false;
          b.reloadTimer = 0;
          b.lastKnownPos = null;
          b.memoryTimer = 0;
          b.reactionTimer = profile.reactionDelay;
          b.jumpVel = 0;
          b.jumpY = 0;
          b.strafeLean = 0;
          b.alive = true;
          b.soldier.group.visible = true;
          b.soldier.group.rotation.x = 0;
          b.targetWaypoint = this.pickWaypoint(b.pos);
          this.syncBotVisual(b);
        }
        animateSoldier(b.soldier, {
          name: b.name,
          team: b.team,
          isBot: true,
          hpPct: 0,
          speed: 0,
          walkPhase: b.walkPhase,
          sprinting: false,
          crouching: false,
          wallSliding: false,
          reloading: false,
          reloadPhase: 0,
          strafeLean: 0,
          airborne: false,
          aimPitch: 0,
          hitFlash: 0,
          shootRecoil: 0,
          time: this.elapsedTime,
          alive: false,
        });
        continue;
      }

      b.flashTimer = Math.max(0, b.flashTimer - dt);
      b.soldier.muzzleFlash.visible = b.flashTimer > 0;
      b.shootRecoil = Math.max(0, b.shootRecoil - dt * 5.5);
      b.shootingFlag = Math.max(0, b.shootingFlag - dt);
      b.hitFlash = Math.max(0, b.hitFlash - dt);

      if (b.reloading) {
        b.reloadTimer -= dt;
        if (b.reloadTimer <= 0) {
          b.reloading = false;
          b.reloadTimer = 0;
          b.ammo = 30;
        }
      }

      // Passive pickup collection whenever a wounded bot walks over an active medkit
      if (b.hp < b.maxHp) {
        for (const p of this.map.healthPickups) {
          if (!p.active) continue;
          const dx = b.pos.x - p.pos.x;
          const dz = b.pos.z - p.pos.z;
          const dy = Math.abs(b.pos.y - p.pos.y);
          if (dx * dx + dz * dz < 2.1 * 2.1 && dy < 2.5) {
            b.hp = Math.min(b.maxHp, b.hp + p.healAmount);
            p.active = false;
            p.respawnTimer = p.respawnDuration;
            break;
          }
        }
      }

      // Find nearest opposing target (bot or player) with LOS
      const hadMemory = b.memoryTimer > 0 && b.lastKnownPos !== null;
      let targetPos: THREE.Vector3 | null = null;
      let targetBot: BotActor | null = null;
      let bestDist = profile.sightRange;

      if (b.team !== this.playerTeam && this.phase === 'playing' && this.health > 0) {
        const pd = b.pos.distanceTo(this.playerPos);
        if (pd < bestDist && this.hasLineOfSight(b.pos, this.playerPos)) {
          bestDist = pd;
          targetPos = this.playerPos;
        }
      }
      for (const other of this.bots) {
        if (!other.alive || other.team === b.team) continue;
        const d = b.pos.distanceTo(other.pos);
        if (d < bestDist && this.hasLineOfSight(b.pos, other.pos)) {
          bestDist = d;
          targetPos = other.pos;
          targetBot = other;
        }
      }

      // Active medkit seeking when wounded and not in close-range duel
      let seekingPickup: THREE.Vector3 | null = null;
      if (b.hp < 58 && (!targetPos || bestDist > 16)) {
        let bestP = 55;
        for (const p of this.map.healthPickups) {
          if (!p.active) continue;
          const d = Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z);
          if (d < bestP) {
            bestP = d;
            seekingPickup = p.pos;
          }
        }
      }

      let moveDirX = 0;
      let moveDirZ = 0;
      let moveSpeed = targetPos ? profile.combatSpeed : profile.patrolSpeed;
      let desiredLean = 0;
      b.sprinting = !targetPos;

      if (targetPos) {
        if (!hadMemory) b.reactionTimer = profile.reactionDelay;
        b.lastKnownPos = targetPos.clone();
        b.memoryTimer = 6.5;

        const dx = targetPos.x - b.pos.x;
        const dz = targetPos.z - b.pos.z;
        const dy = targetPos.y - b.pos.y;
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - b.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        b.yaw += diff * Math.min(1, dt * profile.turnRate);
        b.aimPitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.max(1, bestDist)), -0.5, 0.5);

        b.strafeTimer -= dt;
        if (b.strafeTimer <= 0) {
          b.strafeDir *= -1;
          b.strafeTimer =
            this.botDifficulty === 'pro'
              ? 0.65 + Math.random() * 0.75
              : this.botDifficulty === 'easy'
              ? 1.15 + Math.random() * 1.1
              : 0.85 + Math.random() * 0.95;
        }

        // Tactical crouch-peek & jump strafing
        const wave = Math.sin(this.elapsedTime * (this.botDifficulty === 'pro' ? 3.2 : 2.1) + b.pos.x * 0.15);
        b.crouching = b.reloading || (bestDist > 12 && wave > 1 - profile.crouchChance * 0.85);
        if (
          b.jumpY <= 0.01 &&
          !b.reloading &&
          !b.crouching &&
          bestDist < 38 &&
          Math.random() < profile.jumpChance * (dt * 60)
        ) {
          b.jumpVel = 7.4;
        }

        if (seekingPickup) {
          const pdx = seekingPickup.x - b.pos.x;
          const pdz = seekingPickup.z - b.pos.z;
          const pd = Math.max(0.01, Math.hypot(pdx, pdz));
          moveDirX = pdx / pd;
          moveDirZ = pdz / pd;
          b.sprinting = true;
        } else {
          const nx = dx / Math.max(0.01, bestDist);
          const nz = dz / Math.max(0.01, bestDist);
          moveDirX = -nz * b.strafeDir * (b.reloading ? 0.95 : 0.88);
          moveDirZ = nx * b.strafeDir * (b.reloading ? 0.95 : 0.88);
          desiredLean = b.strafeDir;
          if (bestDist > 28) {
            moveDirX += nx * 0.52;
            moveDirZ += nz * 0.52;
          } else if (bestDist < 8) {
            moveDirX -= nx * 0.55;
            moveDirZ -= nz * 0.55;
          }
        }

        // Reaction timer & reload-aware firing
        if (!b.reloading) {
          if (b.reactionTimer > 0) {
            b.reactionTimer -= dt;
          } else {
            b.fireCooldown -= dt;
            if (b.fireCooldown <= 0) {
              this.botFire(b, targetPos, bestDist, targetBot);
              b.ammo -= 1;
              if (b.ammo <= 0) {
                b.reloading = true;
                b.reloadTimer = 2.0;
              }
              b.fireCooldown = profile.fireMin + Math.random() * profile.fireVar;
            }
          }
        }
      } else {
        b.crouching = b.reloading;
        b.aimPitch = THREE.MathUtils.damp(b.aimPitch, 0, 6, dt);

        if (b.memoryTimer > 0 && b.lastKnownPos) {
          b.memoryTimer -= dt;
          const mdx = b.lastKnownPos.x - b.pos.x;
          const mdz = b.lastKnownPos.z - b.pos.z;
          const mdist = Math.hypot(mdx, mdz);
          if (mdist < 2.8) {
            b.memoryTimer = 0;
            b.lastKnownPos = null;
          } else {
            moveDirX = mdx / mdist;
            moveDirZ = mdz / mdist;
            moveSpeed = profile.patrolSpeed;
          }
        } else if (seekingPickup) {
          const pdx = seekingPickup.x - b.pos.x;
          const pdz = seekingPickup.z - b.pos.z;
          const pd = Math.max(0.01, Math.hypot(pdx, pdz));
          moveDirX = pdx / pd;
          moveDirZ = pdz / pd;
        } else {
          b.waypointTimer -= dt;
          const wdx = b.targetWaypoint.x - b.pos.x;
          const wdz = b.targetWaypoint.z - b.pos.z;
          const wdist = Math.hypot(wdx, wdz);
          if (wdist < 2.5 || b.waypointTimer <= 0) {
            b.targetWaypoint = this.pickWaypoint(b.pos);
            b.waypointTimer = 4.5 + Math.random() * 4;
          } else {
            moveDirX = wdx / wdist;
            moveDirZ = wdz / wdist;
          }
        }
      }

      // Normalize desired movement & apply 3-direction obstacle-avoidance feeler steering
      const mLen = Math.hypot(moveDirX, moveDirZ);
      if (mLen > 0.01) {
        moveDirX /= mLen;
        moveDirZ /= mLen;

        const baseAngle = Math.atan2(moveDirX, moveDirZ);
        const feelerDist = 1.85;
        const testDir = (ang: number) =>
          !this.pointInsideWall(
            b.pos.x + Math.sin(ang) * feelerDist,
            b.pos.y,
            b.pos.z + Math.cos(ang) * feelerDist,
            0.62
          );

        if (!testDir(baseAngle)) {
          const leftOk = testDir(baseAngle + 0.785);
          const rightOk = testDir(baseAngle - 0.785);
          if (leftOk && !rightOk) {
            moveDirX = Math.sin(baseAngle + 0.785);
            moveDirZ = Math.cos(baseAngle + 0.785);
          } else if (rightOk && !leftOk) {
            moveDirX = Math.sin(baseAngle - 0.785);
            moveDirZ = Math.cos(baseAngle - 0.785);
          } else if (leftOk && rightOk) {
            const steer = b.strafeDir > 0 ? 0.785 : -0.785;
            moveDirX = Math.sin(baseAngle + steer);
            moveDirZ = Math.cos(baseAngle + steer);
          } else {
            const hard = b.strafeDir > 0 ? 1.57 : -1.57;
            moveDirX = Math.sin(baseAngle + hard);
            moveDirZ = Math.cos(baseAngle + hard);
            b.strafeDir *= -1;
          }
        }

        if (!targetPos) {
          const moveYaw = Math.atan2(moveDirX, moveDirZ);
          let yDiff = moveYaw - b.yaw;
          while (yDiff > Math.PI) yDiff -= Math.PI * 2;
          while (yDiff < -Math.PI) yDiff += Math.PI * 2;
          b.yaw += yDiff * Math.min(1, dt * 8.5);
        }
      }

      const prevX = b.pos.x;
      const prevZ = b.pos.z;
      const lim = this.map.borderLimit - 1.0;
      const nextX = THREE.MathUtils.clamp(b.pos.x + moveDirX * moveSpeed * dt, -lim, lim);
      const nextZ = THREE.MathUtils.clamp(b.pos.z + moveDirZ * moveSpeed * dt, -lim, lim);
      if (!this.pointInsideWall(nextX, b.pos.y, b.pos.z, 0.55)) b.pos.x = nextX;
      else b.strafeDir *= -1;
      if (!this.pointInsideWall(b.pos.x, b.pos.y, nextZ, 0.55)) b.pos.z = nextZ;
      else b.strafeDir *= -1;

      const groundY = this.sampleGroundY(b.pos.x, b.pos.z, b.pos.y - b.jumpY);
      if (b.jumpY > 0 || b.jumpVel > 0) {
        b.jumpVel -= 22.0 * dt;
        b.jumpY += b.jumpVel * dt;
        if (b.jumpY <= 0) {
          b.jumpY = 0;
          b.jumpVel = 0;
        }
      }
      b.pos.y = groundY + b.jumpY;

      const actualSpeed = Math.hypot(b.pos.x - prevX, b.pos.z - prevZ) / Math.max(0.001, dt);
      b.speed = actualSpeed;
      b.walkPhase += dt * actualSpeed * (b.sprinting ? 2.4 : 1.95);
      b.strafeLean = THREE.MathUtils.damp(b.strafeLean, desiredLean, 10, dt);

      this.syncBotVisual(b);
      animateSoldier(b.soldier, {
        name: b.name,
        team: b.team,
        isBot: true,
        hpPct: b.hp / b.maxHp,
        speed: b.speed,
        walkPhase: b.walkPhase,
        sprinting: b.sprinting,
        crouching: b.crouching,
        wallSliding: false,
        reloading: b.reloading,
        reloadPhase: b.reloading ? 1 - b.reloadTimer / 2.0 : 0,
        strafeLean: b.strafeLean,
        airborne: b.jumpY > 0.08,
        aimPitch: b.aimPitch,
        hitFlash: b.hitFlash,
        shootRecoil: b.shootRecoil,
        time: this.elapsedTime,
        alive: true,
      });
    }
  }

  private updateRemotePeers(dt: number): void {
    for (const peer of this.remotePeers.values()) {
      const p = peer.state;
      peer.flashTimer = Math.max(0, peer.flashTimer - dt);
      peer.soldier.muzzleFlash.visible = peer.flashTimer > 0;
      peer.shootRecoil = Math.max(0, peer.shootRecoil - dt * 5.5);
      peer.hitFlash = Math.max(0, peer.hitFlash - dt);
      peer.shootingFlag = Math.max(0, peer.shootingFlag - dt);

      if (!p.alive) {
        peer.deathTimer = Math.max(0, peer.deathTimer - dt);
        peer.soldier.group.rotation.x = THREE.MathUtils.damp(
          peer.soldier.group.rotation.x,
          -Math.PI * 0.48,
          8,
          dt
        );
        if (peer.deathTimer <= 0) peer.soldier.group.visible = false;
        animateSoldier(peer.soldier, {
          name: p.name,
          team: p.team,
          isBot: p.isBot,
          hpPct: 0,
          speed: 0,
          walkPhase: peer.walkPhase,
          sprinting: false,
          crouching: false,
          wallSliding: false,
          aimPitch: 0,
          hitFlash: 0,
          shootRecoil: 0,
          time: this.elapsedTime,
          alive: false,
        });
        continue;
      }

      const prevX = peer.displayPos.x;
      const prevZ = peer.displayPos.z;
      peer.displayPos.x = THREE.MathUtils.damp(peer.displayPos.x, p.x, 14, dt);
      peer.displayPos.y = THREE.MathUtils.damp(peer.displayPos.y, p.y, 14, dt);
      peer.displayPos.z = THREE.MathUtils.damp(peer.displayPos.z, p.z, 14, dt);
      peer.displayYaw = p.yaw + Math.PI; // model faces +Z

      const speed = Math.hypot(peer.displayPos.x - prevX, peer.displayPos.z - prevZ) / Math.max(0.001, dt);
      peer.walkPhase += dt * speed * (p.sprinting ? 2.4 : 1.9);

      peer.soldier.group.visible = true;
      peer.soldier.group.position.copy(peer.displayPos);
      peer.soldier.group.rotation.y = peer.displayYaw;
      peer.soldier.group.rotation.x = 0;
      peer.soldier.shadowPlane.position.set(
        peer.displayPos.x,
        peer.displayPos.y + 0.03,
        peer.displayPos.z
      );

      animateSoldier(peer.soldier, {
        name: p.name,
        team: p.team,
        isBot: p.isBot,
        hpPct: p.hp / p.maxHp,
        speed,
        walkPhase: peer.walkPhase,
        sprinting: p.sprinting,
        crouching: p.crouching,
        wallSliding: p.wallSliding,
        aimPitch: p.pitch,
        hitFlash: peer.hitFlash,
        shootRecoil: peer.shootRecoil,
        time: this.elapsedTime,
        alive: true,
        distanceM: peer.displayPos.distanceTo(this.playerPos),
      });
    }
  }

  private spawnSoloZombie(): void {
    let sx = this.playerPos.x;
    let sz = this.playerPos.z;
    for (let tries = 0; tries < 8; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 24 + Math.random() * 20;
      const tx = Math.max(-470, Math.min(470, this.playerPos.x + Math.cos(ang) * dist));
      const tz = Math.max(-470, Math.min(470, this.playerPos.z + Math.sin(ang) * dist));
      if (Math.abs(tx) < 22 && Math.abs(tz) < 22) continue;
      sx = tx;
      sz = tz;
      break;
    }
    const w = this.wave;
    const roll = Math.random();
    let kind: ZombieKind = 'shambler';
    if (w >= 3 && roll < Math.min(0.22, 0.08 + w * 0.02)) kind = 'brute';
    else if (w >= 2 && roll < Math.min(0.55, 0.25 + w * 0.04)) kind = 'runner';

    const hpScale = 1 + (w - 1) * 0.18;
    const maxHp = Math.round(
      (kind === 'brute' ? 320 : kind === 'runner' ? 75 : 110) * hpScale
    );
    const id = `sz_${this.soloZombieSeq++}`;
    const mesh = createArticulatedZombie({
      kind,
      shadowTexture: this.textures.contactShadow,
      hitboxUserData: { zombieId: id, team: 'bravo' },
    });
    mesh.group.position.set(sx, 0.1, sz);
    mesh.shadowPlane.position.set(sx, 0.13, sz);
    this.scene.add(mesh.group);
    this.scene.add(mesh.shadowPlane);
    this.zombies.set(id, {
      id,
      kind,
      mesh,
      targetPos: new THREE.Vector3(sx, 0.1, sz),
      displayPos: new THREE.Vector3(sx, 0.1, sz),
      targetYaw: Math.atan2(this.playerPos.x - sx, this.playerPos.z - sz),
      displayYaw: Math.atan2(this.playerPos.x - sx, this.playerPos.z - sz),
      hp: maxHp,
      maxHp,
      walkPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      attackCd: 0.4,
      speed: kind === 'runner' ? 6.8 : kind === 'brute' ? 3.2 : 4.2 + Math.min(1.4, w * 0.12),
      damage: kind === 'brute' ? 28 : kind === 'runner' ? 12 : 14,
    });
  }

  private updateZombies(dt: number): void {
    if (this.matchType !== 'survival') return;

    if (this.playStyle === 'solo' && this.phase === 'playing') {
      this.matchTimeLeft += dt;
      if (this.soloWaveCooldown > 0) {
        this.soloWaveCooldown = Math.max(0, this.soloWaveCooldown - dt);
        this.zombieWavePause = Math.ceil(this.soloWaveCooldown);
      } else {
        this.zombieWavePause = 0;
        if (this.soloZombiesPending > 0 && this.zombies.size < 24) {
          this.soloZombieSpawnTimer -= dt;
          if (this.soloZombieSpawnTimer <= 0) {
            this.spawnSoloZombie();
            this.soloZombiesPending -= 1;
            this.soloZombieSpawnTimer = Math.max(0.32, 1.05 - this.wave * 0.08);
          }
        }
        if (this.soloZombiesPending <= 0 && this.zombies.size === 0) {
          this.wave += 1;
          this.soloZombiesPending = Math.min(60, 8 + (this.wave - 1) * 5);
          this.soloWaveCooldown = 3.5;
          this.zombieWavePause = 4;
          this.health = Math.min(this.maxHealth, this.health + 35);
          this.healFlash = 0.7;
          this.healBanner = { text: 'WAVE CLEARED +35 HP', timer: 1.8 };
          this.killBanner = {
            text: `WAVE ${this.wave}`,
            sub: 'More zombies incoming!',
            timer: 2.0,
          };
          soundEngine.playHeal(false);
        }
      }
      this.zombiesRemaining = this.zombies.size + this.soloZombiesPending;

      const list = Array.from(this.zombies.values());
      for (const zm of list) {
        zm.attackCd = Math.max(0, zm.attackCd - dt);
        const dx = this.playerPos.x - zm.displayPos.x;
        const dz = this.playerPos.z - zm.displayPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.05) zm.targetYaw = Math.atan2(dx, dz);
        if (dist > 1.85) {
          let vx = (dx / Math.max(0.01, dist)) * zm.speed;
          let vz = (dz / Math.max(0.01, dist)) * zm.speed;
          for (const other of list) {
            if (other === zm) continue;
            const sx = zm.displayPos.x - other.displayPos.x;
            const sz = zm.displayPos.z - other.displayPos.z;
            const sd2 = sx * sx + sz * sz;
            if (sd2 > 0.001 && sd2 < 2.2) {
              const d = Math.sqrt(sd2);
              const push = (1.5 - d) * 2.2;
              vx += (sx / d) * push;
              vz += (sz / d) * push;
            }
          }
          zm.targetPos.x = Math.max(-486, Math.min(486, zm.displayPos.x + vx * dt));
          zm.targetPos.z = Math.max(-486, Math.min(486, zm.displayPos.z + vz * dt));
          zm.targetPos.y = this.sampleGroundY(zm.targetPos.x, zm.targetPos.z, zm.displayPos.y);
        } else if (zm.attackCd <= 0 && Math.abs(this.playerPos.y - zm.displayPos.y) < 2.4 && this.health > 0) {
          zm.attackCd = zm.kind === 'runner' ? 0.85 : zm.kind === 'brute' ? 1.25 : 1.05;
          const absorb = Math.min(this.armor, zm.damage * 0.35);
          this.armor = Math.max(0, this.armor - absorb);
          this.health = Math.max(0, this.health - (zm.damage - absorb));
          this.damageFlash = 0.85;
          this.damageAngle =
            Math.atan2(zm.displayPos.x - this.playerPos.x, zm.displayPos.z - this.playerPos.z) + this.yaw;
          soundEngine.playPlayerDamage();
          if (this.health <= 0) {
            this.deaths += 1;
            this.matchWinner = 'bravo';
            this.phase = 'gameOver';
            this.scoped = false;
            this.keys.clear();
            this.mouseDownLeft = false;
            soundEngine.setWallSliding(false);
            if (document.pointerLockElement) document.exitPointerLock();
          }
        }
      }
    }

    // Smooth visual interpolation & animation for both Online & Solo zombies
    for (const zm of this.zombies.values()) {
      zm.hitFlash = Math.max(0, zm.hitFlash - dt);
      const prevX = zm.displayPos.x;
      const prevZ = zm.displayPos.z;
      const damp = this.playStyle === 'online' ? 11 : 18;
      zm.displayPos.x = THREE.MathUtils.damp(zm.displayPos.x, zm.targetPos.x, damp, dt);
      zm.displayPos.y = THREE.MathUtils.damp(zm.displayPos.y, zm.targetPos.y, damp, dt);
      zm.displayPos.z = THREE.MathUtils.damp(zm.displayPos.z, zm.targetPos.z, damp, dt);

      let dyaw = zm.targetYaw - zm.displayYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      zm.displayYaw += dyaw * Math.min(1, dt * 10);

      const moveSpeed = Math.hypot(zm.displayPos.x - prevX, zm.displayPos.z - prevZ) / Math.max(0.001, dt);
      zm.walkPhase += dt * moveSpeed * (zm.kind === 'runner' ? 2.4 : 1.7);

      zm.mesh.group.position.copy(zm.displayPos);
      zm.mesh.group.rotation.y = zm.displayYaw;
      zm.mesh.shadowPlane.position.set(
        zm.displayPos.x,
        zm.displayPos.y + 0.03,
        zm.displayPos.z
      );

      animateZombie(zm.mesh, {
        hpPct: zm.hp / Math.max(1, zm.maxHp),
        speed: moveSpeed,
        walkPhase: zm.walkPhase,
        hitFlash: zm.hitFlash,
        alive: true,
        time: this.elapsedTime,
      });
    }
  }

  private sampleGroundY(x: number, z: number, currentY: number): number {
    let best = 0;
    const nearby = this.map.queryColliders(x - 0.1, x + 0.1, z - 0.1, z + 0.1);
    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
      if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
        if (c.maxY <= currentY + 1.1 && c.maxY > best) best = c.maxY;
      }
    }
    return best;
  }

  private pointInsideWall(x: number, y: number, z: number, r: number): boolean {
    const nearby = this.map.queryColliders(x - r, x + r, z - r, z + r);
    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
      if (c.maxY <= y + 1.0 || c.minY >= y + 1.8) continue;
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const ox = from.x;
    const oy = from.y + 1.5;
    const oz = from.z;
    const dx = to.x - ox;
    const dy = to.y + 1.3 - oy;
    const dz = to.z - oz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.25) return true;
    const inv = 1 / dist;
    return this.map.raycastWorld(ox, oy, oz, dx * inv, dy * inv, dz * inv, dist - 0.4) === null;
  }

  private botFire(
    b: BotActor,
    targetPos: THREE.Vector3,
    dist: number,
    targetBot: BotActor | null
  ): void {
    b.flashTimer = 0.06;
    b.shootRecoil = 1.0;
    b.shootingFlag = 1.2;
    soundEngine.playBotShoot(b.pos.distanceTo(this.playerPos));

    const diffStats =
      this.botDifficulty === 'pro'
        ? { baseHit: 0.79, minHit: 0.34, dmgMin: 12, dmgMax: 21, hsChance: 0.32, spread: 0.7 }
        : this.botDifficulty === 'easy'
        ? { baseHit: 0.48, minHit: 0.16, dmgMin: 8, dmgMax: 14, hsChance: 0.12, spread: 1.5 }
        : { baseHit: 0.64, minHit: 0.24, dmgMin: 10, dmgMax: 17, hsChance: 0.2, spread: 1.05 };

    const start = new THREE.Vector3(b.pos.x, b.pos.y + 1.28, b.pos.z);
    const end = new THREE.Vector3(
      targetPos.x + (Math.random() - 0.5) * diffStats.spread,
      targetPos.y + 1.2 + (Math.random() - 0.5) * 0.55,
      targetPos.z + (Math.random() - 0.5) * diffStats.spread
    );
    this.spawnTracer(start, end, b.team === 'alpha' ? 0x38bdf8 : 0xf87171);

    if (targetBot) {
      if (Math.random() < diffStats.baseHit * 0.85) {
        const hs = Math.random() < diffStats.hsChance;
        const raw = diffStats.dmgMin + Math.random() * (diffStats.dmgMax - diffStats.dmgMin);
        this.damageBot(targetBot.id, hs ? Math.round(raw * 2.1) : Math.round(raw * 1.4), hs, getWeaponById('ak_47'), b);
      }
      return;
    }

    const movePenalty =
      (this.wallSliding ? 0.26 : this.sprinting ? 0.18 : 0.06) + dist * 0.0045;
    const hitChance = THREE.MathUtils.clamp(
      diffStats.baseHit - movePenalty,
      diffStats.minHit,
      0.78
    );

    if (Math.random() < hitChance) {
      const hs = Math.random() < diffStats.hsChance;
      const baseDmg = diffStats.dmgMin + Math.random() * (diffStats.dmgMax - diffStats.dmgMin);
      const dmg = Math.round(hs ? baseDmg * 1.75 : baseDmg);
      const armorAbsorb = this.armor > 0 ? Math.min(this.armor, Math.round(dmg * 0.38)) : 0;
      this.armor -= armorAbsorb;
      this.health -= dmg - armorAbsorb;
      this.damageFlash = 0.85;
      this.damageAngle =
        Math.atan2(b.pos.x - this.playerPos.x, b.pos.z - this.playerPos.z) + this.yaw;
      soundEngine.playPlayerDamage();

      if (this.health <= 0) {
        this.health = 0;
        this.deaths += 1;
        this.bravoKills += 1;
        b.kills += 1;
        if (hs) b.headshots += 1;
        b.score += hs ? 150 : 100;
        this.streak = 0;
        this.killFeed.unshift({
          id: this.killFeedId++,
          killer: b.name,
          victim: this.playerName,
          weapon: 'AK-47',
          headshot: hs,
          playerKill: false,
          wallSlideKill: false,
          killerTeam: b.team,
          timestamp: Date.now(),
        });
        if (this.killFeed.length > 5) this.killFeed.pop();
        this.resetPlayerPosition();
        this.killBanner = {
          text: hs ? 'HEADSHOTTED' : 'RESPAWNED',
          sub: `Eliminated by ${b.name}`,
          timer: 1.35,
        };
      }
    }
  }

  // ─── VIEWMODEL WITH 360° TURN-AROUND SPIN RELOAD ─────────────

  private updateViewModel(dt: number): void {
    if (!this.activeWeaponModel) return;
    const w = this.getActiveWeapon();
    this.activeWeaponModel.visible = !(this.scoped && w.scopeOverlay === 'sniper');

    this.recoilPitchOffset = THREE.MathUtils.damp(this.recoilPitchOffset, 0, 12, dt);
    this.recoilYawOffset = THREE.MathUtils.damp(this.recoilYawOffset, 0, 12, dt);
    this.viewmodelRecoilZ = THREE.MathUtils.damp(this.viewmodelRecoilZ, 0, 16, dt);
    this.viewmodelRecoilPitch = THREE.MathUtils.damp(this.viewmodelRecoilPitch, 0, 14, dt);
    this.switchAnim = THREE.MathUtils.damp(this.switchAnim, 0, 10, dt);
    this.knifeSwing = THREE.MathUtils.damp(this.knifeSwing, 0, 12, dt);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleFlashMesh.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    const speed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const bobX = Math.cos(this.bobPhase * 0.5) * (speed > 1.2 ? 0.012 : 0.002);
    const bobY = Math.abs(Math.sin(this.bobPhase * 0.5)) * (speed > 1.2 ? -0.014 : -0.002);

    // Sleek 360-degree turn-around spin reload animation!
    let reloadSpinX = 0;
    let reloadSpinZ = 0;
    let reloadLiftY = 0;
    if (this.reloading && w.reloadTime > 0) {
      const p = THREE.MathUtils.clamp(1 - this.reloadTimer / w.reloadTime, 0, 1);
      // Smooth easeInOutCubic curve for crisp toss-and-spin feel
      const eased =
        p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      reloadSpinX = eased * Math.PI * 2; // Full 360° flip around!
      reloadSpinZ = Math.sin(p * Math.PI) * 0.28; // Stylish cant mid-spin
      reloadLiftY = Math.sin(p * Math.PI) * 0.06; // Gentle upward toss
    }

    const sprintCant = this.sprinting && w.modelType !== 'knife' ? 0.42 : 0;
    const wallCant = this.wallSliding ? this.wallSlideSide * 0.25 : 0;
    const scopeCenter = this.scoped && w.scopeOverlay !== 'sniper' ? -0.22 : 0;

    this.weaponPivot.position.set(
      bobX + scopeCenter,
      bobY + reloadLiftY - this.switchAnim * 0.28,
      this.viewmodelRecoilZ + (this.knifeSwing > 0 ? -this.knifeSwing * 0.2 : 0)
    );
    this.weaponPivot.rotation.set(
      this.viewmodelRecoilPitch - reloadSpinX - sprintCant * 0.3,
      -sprintCant * 0.45 + (this.knifeSwing > 0 ? this.knifeSwing * 0.65 : 0),
      wallCant - sprintCant * 0.35 + reloadSpinZ
    );
  }

  private updateFX(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.LineBasicMaterial).opacity = t.life / t.maxLife;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.vel.y -= 14 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.setScalar(Math.max(0.1, p.life / p.maxLife));
      }
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) {
        this.scene.remove(this.decals[i].mesh);
        this.decals.splice(i, 1);
      }
    }
  }

  // ─── MAIN LOOP ────────────────────────────────────────────────

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.rafId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.rafId = window.setTimeout(cb, 80);
      }
    };
    this.rafId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();

    // Respect optional FPS limit with tolerance so 60Hz monitors stay smoothly locked at 60 FPS
    if (!this.isSoftwareGl && this.graphics.fpsLimit !== 'unlimited') {
      const minInterval = 1000 / this.graphics.fpsLimit;
      if (now - this.lastRenderTs < minInterval - 2.5) {
        this.rafId = requestAnimationFrame(this.tick);
        return;
      }
    }
    this.lastRenderTs = now;

    const rawDt = Math.max(0.0001, (now - this.lastTime) / 1000);
    const dt = Math.min(0.05, rawDt);
    this.lastTime = now;
    this.elapsedTime += dt;

    // Rolling real FPS counter
    this.fpsFrameCount += 1;
    this.fpsAccumTime += rawDt;
    if (this.fpsAccumTime >= 0.35) {
      this.fps = Math.round(this.fpsFrameCount / this.fpsAccumTime);
      this.frameMs = Math.round((this.fpsAccumTime / this.fpsFrameCount) * 10000) / 10;
      this.fpsFrameCount = 0;
      this.fpsAccumTime = 0;
    }

    this.sky.update(this.elapsedTime);
    this.map.update(dt, this.elapsedTime);

    if (this.phase === 'title') {
      const angle = this.elapsedTime * 0.1;
      this.camera.position.set(
        Math.cos(angle) * 62,
        24 + Math.sin(angle * 0.7) * 3.5,
        Math.sin(angle) * 62
      );
      this.camera.lookAt(0, 4.5, 0);
      this.weaponPivot.visible = false;
      this.updateBots(dt * 0.7);
      this.updateFX(dt);
    } else if (this.phase === 'playing') {
      this.weaponPivot.visible = true;
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);

      if (this.burstQueue > 0) {
        this.burstTimer -= dt;
        if (this.burstTimer <= 0) {
          const w = this.getActiveWeapon();
          const st = this.ammoState.get(w.id)!;
          if (st.mag > 0) {
            st.mag -= 1;
            this.fireBullet(w);
          }
          this.burstQueue -= 1;
          this.burstTimer = 0.068;
        }
      }

      if (this.mouseDownLeft && this.getActiveWeapon().fireMode === 'auto') {
        this.tryShoot(false);
      }

      if (this.reloading) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          const w = this.getActiveWeapon();
          const st = this.ammoState.get(w.id)!;
          const need = w.magSize - st.mag;
          const take = w.fireMode === 'taser' ? need : Math.min(need, st.reserve);
          st.mag += take;
          if (w.fireMode !== 'taser') st.reserve -= take;
          this.reloading = false;
          this.reloadTimer = 0;
        }
      }

      // Framerate-independent smooth mouse look damping
      if (this.mouseSmoothing > 0.01) {
        const lambda = THREE.MathUtils.lerp(42, 14, this.mouseSmoothing);
        this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, lambda, dt);
        this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, lambda, dt);
      } else {
        this.yaw = this.targetYaw;
        this.pitch = this.targetPitch;
      }

      this.updatePlayerPhysics(dt);
      this.checkHealthPickups();
      this.updateViewModel(dt);

      // Keep crisp directional shadows anchored around the player on the huge 580×580 map
      if (this.sunLight.castShadow) {
        this.sunLight.target.position.set(this.playerPos.x, 0, this.playerPos.z);
        this.sunLight.position.set(this.playerPos.x + 68, 92, this.playerPos.z + 54);
      }

      if (this.playStyle === 'solo') {
        if (this.matchType === 'survival') {
          this.updateZombies(dt);
        } else {
          this.updateBots(dt);
          // 5-minute solo match timer
          this.matchTimeLeft = Math.max(0, this.matchTimeLeft - dt);
          if (this.matchTimeLeft <= 0) {
            this.matchWinner =
              this.alphaKills > this.bravoKills
                ? 'alpha'
                : this.bravoKills > this.alphaKills
                ? 'bravo'
                : 'draw';
            this.phase = 'gameOver';
            this.scoped = false;
            this.keys.clear();
            this.mouseDownLeft = false;
            soundEngine.setWallSliding(false);
            if (document.pointerLockElement) document.exitPointerLock();
          }
        }
      } else {
        this.updateRemotePeers(dt);
        if (this.matchType === 'survival') this.updateZombies(dt);
        this.netSyncAccum += dt;
        if (this.netSyncAccum >= 0.055) {
          this.netSyncAccum = 0;
          this.net.sendState({
            x: this.playerPos.x,
            y: this.playerPos.y,
            z: this.playerPos.z,
            yaw: this.yaw,
            pitch: this.pitch,
            weaponId: this.getActiveWeapon().id,
            sprinting: this.sprinting,
            crouching: this.crouching,
            wallSliding: this.wallSliding,
          });
        }
      }

      this.updateFX(dt);

      this.hitMarker = Math.max(0, this.hitMarker - dt * 4.5);
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
      this.healFlash = Math.max(0, this.healFlash - dt * 1.9);
      if (this.healBanner) {
        this.healBanner.timer -= dt;
        if (this.healBanner.timer <= 0) this.healBanner = null;
      }
      if (this.killBanner) {
        this.killBanner.timer -= dt;
        if (this.killBanner.timer <= 0) this.killBanner = null;
      }

      const speed = Math.hypot(this.playerVel.x, this.playerVel.z);
      const targetSpread =
        this.getActiveWeapon().spread +
        (speed > 1.2 ? this.getActiveWeapon().moveSpread * 0.65 : 0) +
        (!this.grounded ? 0.032 : 0) +
        (this.sprinting ? 0.024 : 0);
      this.crosshairSpread = THREE.MathUtils.damp(this.crosshairSpread, targetSpread, 9, dt);
    } else if (this.phase === 'paused' || this.phase === 'buy') {
      if (this.playStyle === 'online') this.updateRemotePeers(dt);
      if (this.matchType === 'survival') this.updateZombies(dt);
      this.updateFX(dt);
    }

    this.renderer.render(this.scene, this.camera);

    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.06) {
      this.snapshotAccum = 0;
      this.emitSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      // Always align frames with the display refresh rate for stutter-free fullscreen smoothness & responsive mouse input
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private checkHealthPickups(): void {
    if (this.health <= 0) return;
    const needsHp = this.health < this.maxHealth;
    const needsArmor = this.armor < this.maxArmor;
    if (!needsHp && !needsArmor) return;

    for (const p of this.map.healthPickups) {
      if (!p.active) continue;
      if (p.kind === 'medkit' && !needsHp) continue;
      const dx = this.playerPos.x - p.pos.x;
      const dz = this.playerPos.z - p.pos.z;
      const dy = Math.abs(this.playerPos.y - p.pos.y);
      if (dx * dx + dz * dz < 2.25 * 2.25 && dy < 2.4) {
        const gainedHp = Math.min(this.maxHealth - this.health, p.healAmount);
        const gainedArmor = Math.min(this.maxArmor - this.armor, p.armorAmount);
        if (gainedHp <= 0 && gainedArmor <= 0) continue;

        this.health += gainedHp;
        this.armor += gainedArmor;
        p.active = false;
        p.respawnTimer = p.respawnDuration;

        this.healFlash = 1.0;
        const isFull = p.kind === 'full_pack';
        this.healBanner = {
          text: isFull
            ? `FULL PACK · +${Math.round(gainedHp)} HP${gainedArmor > 0 ? ` · +${Math.round(gainedArmor)} ARMOR` : ''}`
            : `+${Math.round(gainedHp)} HP`,
          timer: 1.6,
        };
        soundEngine.playHeal(isFull);
        break;
      }
    }
  }

  private buildScoreboard(): ScoreboardEntry[] {
    if (this.playStyle === 'online' && this.remoteScoreboard.length > 0) {
      return [...this.remoteScoreboard].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    }
    const entries: ScoreboardEntry[] = [
      {
        id: 'self',
        name: this.playerName,
        team: this.playerTeam,
        kills: this.kills,
        deaths: this.deaths,
        headshots: this.headshots,
        score: this.score,
        weaponName: this.getActiveWeapon().shortName,
        alive: this.health > 0,
        isBot: false,
        isSelf: true,
      },
      ...this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        team: b.team,
        kills: b.kills,
        deaths: b.deaths,
        headshots: b.headshots,
        score: b.score,
        weaponName: 'AK-47',
        alive: b.alive,
        isBot: true,
        isSelf: false,
      })),
    ];
    return entries.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  }

  private emitSnapshot(): void {
    const w = this.getActiveWeapon();
    const st = this.ammoState.get(w.id) ?? { mag: w.magSize, reserve: w.reserveAmmo };

    const enemiesRadar =
      this.matchType === 'survival'
        ? Array.from(this.zombies.values()).map((zm) => ({
            x: zm.displayPos.x,
            z: zm.displayPos.z,
            alive: true,
            shooting: false,
            team: 'bravo' as TeamId,
            isZombie: true,
            zombieKind: zm.kind,
          }))
        : this.playStyle === 'online'
        ? Array.from(this.remotePeers.values())
            .filter((p) => p.state.team !== this.playerTeam)
            .map((p) => ({
              x: p.displayPos.x,
              z: p.displayPos.z,
              alive: p.state.alive,
              shooting: p.shootingFlag > 0,
              team: p.state.team,
              isHuman: !p.state.isBot,
            }))
        : this.bots
            .filter((b) => b.team !== this.playerTeam)
            .map((b) => ({
              x: b.pos.x,
              z: b.pos.z,
              alive: b.alive,
              shooting: b.shootingFlag > 0,
              team: b.team,
              isHuman: false,
            }));

    const alliesRadar =
      this.playStyle === 'online'
        ? Array.from(this.remotePeers.values())
            .filter((p) => p.state.team === this.playerTeam)
            .map((p) => ({
              x: p.displayPos.x,
              z: p.displayPos.z,
              alive: p.state.alive,
              shooting: p.shootingFlag > 0,
              team: p.state.team,
              isHuman: !p.state.isBot,
            }))
        : this.bots
            .filter((b) => b.team === this.playerTeam)
            .map((b) => ({
              x: b.pos.x,
              z: b.pos.z,
              alive: b.alive,
              shooting: b.shootingFlag > 0,
              team: b.team,
              isHuman: false,
            }));

    const realPlayerCount =
      this.playStyle === 'online'
        ? 1 + Array.from(this.remotePeers.values()).filter((p) => !p.state.isBot).length
        : 1;

    this.onSnapshot({
      phase: this.phase,
      mode: this.mode,
      playStyle: this.playStyle,
      matchType: this.matchType,
      teamFormat: this.teamFormat,
      playerTeam: this.playerTeam,
      playerName: this.playerName,
      botDifficulty: this.botDifficulty,
      roomCode: this.roomCode,
      onlineConnected: this.onlineConnected,
      fillBots: this.fillBots,
      realPlayerCount,
      wave: this.wave,
      zombiesAlive: this.zombies.size,
      zombiesRemaining: this.zombiesRemaining,
      zombieWavePause: this.zombieWavePause,
      alphaKills: this.alphaKills,
      bravoKills: this.bravoKills,
      matchTimeLeft: Math.max(0, Math.ceil(this.matchTimeLeft)),
      matchWinner: this.matchWinner,
      scoreboard: this.buildScoreboard(),
      health: Math.max(0, Math.ceil(this.health)),
      maxHealth: this.maxHealth,
      armor: Math.max(0, Math.ceil(this.armor)),
      maxArmor: this.maxArmor,
      money: this.money,
      kills: this.kills,
      deaths: this.deaths,
      headshots: this.headshots,
      streak: this.streak,
      score: this.score,
      round: this.round,
      roundTimeLeft: Math.ceil(this.roundTimeLeft),
      enemiesAlive: enemiesRadar.filter((e) => e.alive).length,
      enemiesTotal: enemiesRadar.length,
      playerWins: this.playerWins,
      botWins: this.botWins,
      roundResult: this.roundResult,
      roundReason: this.roundReason,
      activeWeapon: w,
      loadout: {
        primaryId: this.primaryId,
        secondaryId: this.secondaryId,
        specialId: this.specialId,
        activeSlot: this.activeSlot,
      },
      ammo: st.mag,
      reserve: st.reserve,
      reloading: this.reloading,
      reloadProgress:
        this.reloading && w.reloadTime > 0 ? 1 - this.reloadTimer / w.reloadTime : 0,
      scoped: this.scoped,
      scopeType: this.scoped ? w.scopeOverlay ?? null : null,
      crosshairSpread: this.crosshairSpread,
      hitMarker: this.hitMarker,
      hitHeadshot: this.hitHeadshot,
      damageFlash: this.damageFlash,
      damageAngle: this.damageAngle,
      healFlash: this.healFlash,
      healBanner: this.healBanner ? { ...this.healBanner } : null,
      borderWarning: this.borderWarning,
      speed: Math.round(Math.hypot(this.playerVel.x, this.playerVel.z) * 10) / 10,
      sprinting: this.sprinting,
      wallSliding: this.wallSliding,
      wallSlideSide: this.wallSlideSide,
      jumpsLeft: this.jumpsLeft,
      grounded: this.grounded,
      crouching: this.crouching,
      killBanner: this.killBanner ? { ...this.killBanner } : null,
      killFeed: [...this.killFeed],
      radar: {
        playerX: this.playerPos.x,
        playerZ: this.playerPos.z,
        playerYaw: this.yaw,
        enemies: enemiesRadar,
        allies: alliesRadar,
        boxes: this.map.radarBoxes,
        healthItems: this.map.healthPickups.map((hp) => ({
          x: hp.pos.x,
          z: hp.pos.z,
          active: hp.active,
          full: hp.kind === 'full_pack',
        })),
        mapSize: this.map.mapSize,
      },
      muted: soundEngine.isMuted(),
      sensitivity: this.sensitivity,
      mouseSmoothing: this.mouseSmoothing,
      isFullscreen: this.isFullscreen,
      isSoftwareGl: this.isSoftwareGl,
      fps: this.fps,
      frameMs: this.frameMs,
      graphics: { ...this.graphics },
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    window.clearTimeout(this.timerId);
    soundEngine.setWallSliding(false);
    this.net.disconnect();

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('wheel', this.onWheelBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    document.removeEventListener('fullscreenchange', this.onFullscreenChangeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.clearBots();
    this.clearRemotePeers();
    this.clearZombies();
    this.envTex?.dispose();
    this.envTex = null;
    this.sky.dispose();
    this.map.dispose();
    this.textures.dispose();
    this.sparkGeo.dispose();
    this.decalGeo.dispose();
    this.decalMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
