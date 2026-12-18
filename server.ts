import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import crypto from 'crypto';
import { WEAPONS } from './src/game/weapons';
import {
  getTeamSize,
  MATCH_DURATION_SEC,
  MatchType,
  PreferredTeam,
  RemotePlayerState,
  RoomSummary,
  TeamFormat,
  TeamId,
  ZombieKind,
} from './src/game/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_FORMATS = new Set<TeamFormat>([
  '1v1',
  '2v2',
  '3v3',
  '4v4',
  '5v5',
  '10v10',
]);

const VALID_WEAPONS = new Set<string>(WEAPONS.map((w) => w.id));

const ALPHA_SPAWNS: [number, number, number][] = [
  [0, 0.1, 140],
  [-18, 0.1, 146],
  [18, 0.1, 146],
  [-42, 0.1, 138],
  [42, 0.1, 138],
  [-90, 0.1, 118],
  [90, 0.1, 118],
  [-128, 0.1, 108],
  [128, 0.1, 108],
  [0, 0.1, 198],
];

const BRAVO_SPAWNS: [number, number, number][] = [
  [0, 0.1, -140],
  [-18, 0.1, -146],
  [18, 0.1, -146],
  [-42, 0.1, -138],
  [42, 0.1, -138],
  [-90, 0.1, -118],
  [90, 0.1, -118],
  [-128, 0.1, -108],
  [128, 0.1, -108],
  [0, 0.1, -198],
];

interface ServerPlayer extends RemotePlayerState {
  ws: WebSocket | null;
  respawnAt: number;
  lastShotAt: number;
}

interface ServerZombie {
  id: string;
  kind: ZombieKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  attackCd: number;
}

interface ServerRoom {
  code: string;
  format: TeamFormat;
  matchType: MatchType;
  fillBots: boolean;
  durationSec: number;
  timeLeft: number;
  status: 'live' | 'ended';
  winner: TeamId | 'draw' | null;
  alphaKills: number;
  bravoKills: number;
  players: Map<string, ServerPlayer>;
  zombies: Map<string, ServerZombie>;
  wave: number;
  zombiesPending: number;
  waveCooldown: number;
  zombieSpawnTimer: number;
  zombieSeq: number;
  createdAt: number;
  endedAt: number;
  tickCount: number;
}

const SURVIVAL_MAX_PLAYERS = 8;
const SURVIVAL_MAX_ALIVE_ZOMBIES = 24;

function zombieKindCode(kind: ZombieKind): number {
  return kind === 'brute' ? 2 : kind === 'runner' ? 1 : 0;
}

function getWaveZombieTotal(wave: number): number {
  return Math.min(60, 8 + (wave - 1) * 5);
}

const rooms = new Map<string, ServerRoom>();
const clientRoom = new Map<WebSocket, { roomCode: string; playerId: string }>();

function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Player';
  const s = raw.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16);
  return s || 'Player';
}

function cleanRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10);
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[crypto.randomInt(chars.length)];
  }
  return `DS-${suffix}`;
}

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function pickSpawn(team: TeamId, index: number): [number, number, number] {
  const arr = team === 'alpha' ? ALPHA_SPAWNS : BRAVO_SPAWNS;
  return arr[Math.abs(index) % arr.length];
}

function getRoomMaxPlayers(room: ServerRoom): number {
  return room.matchType === 'survival' ? SURVIVAL_MAX_PLAYERS : getTeamSize(room.format) * 2;
}

function pickBalancedTeam(room: ServerRoom, preferred?: PreferredTeam): TeamId {
  // Co-op Survival: every real player teams up on Team Alpha!
  if (room.matchType === 'survival') return 'alpha';
  const perTeam = getTeamSize(room.format);
  let alpha = 0;
  let bravo = 0;
  for (const p of room.players.values()) {
    if (p.isBot) continue;
    if (p.team === 'alpha') alpha++;
    else bravo++;
  }
  if (preferred === 'alpha' && alpha < perTeam) return 'alpha';
  if (preferred === 'bravo' && bravo < perTeam) return 'bravo';
  return alpha <= bravo ? 'alpha' : 'bravo';
}

function getRoomSummary(r: ServerRoom): RoomSummary {
  let humans = 0;
  for (const p of r.players.values()) if (!p.isBot) humans++;
  return {
    code: r.code,
    format: r.format,
    matchType: r.matchType,
    humanCount: humans,
    totalCount: r.players.size,
    maxPlayers: getRoomMaxPlayers(r),
    timeLeft: Math.max(0, Math.ceil(r.timeLeft)),
    durationSec: r.durationSec,
    alphaKills: r.alphaKills,
    bravoKills: r.bravoKills,
    fillBots: r.fillBots,
    status: r.status,
    wave: r.matchType === 'survival' ? r.wave : undefined,
    zombiesAlive: r.matchType === 'survival' ? r.zombies.size + r.zombiesPending : undefined,
  };
}

function serializePlayer(p: ServerPlayer): RemotePlayerState {
  return {
    id: p.id,
    name: p.name,
    team: p.team,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    hp: Math.max(0, Math.round(p.hp)),
    maxHp: p.maxHp,
    alive: p.alive,
    weaponId: p.weaponId,
    sprinting: p.sprinting,
    crouching: p.crouching,
    wallSliding: p.wallSliding,
    kills: p.kills,
    deaths: p.deaths,
    headshots: p.headshots,
    score: p.score,
    isBot: p.isBot,
  };
}

function sendJson(ws: WebSocket | null, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // ignore broken pipe
  }
}

function broadcast(room: ServerRoom, payload: unknown, exceptId?: string): void {
  const raw = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (p.id === exceptId || !p.ws || p.ws.readyState !== WebSocket.OPEN) continue;
    try {
      p.ws.send(raw);
    } catch {
      // ignore
    }
  }
}

function createRoom(
  format: TeamFormat,
  fillBots: boolean,
  matchType: MatchType,
  durationSec = MATCH_DURATION_SEC,
  preferredCode?: string
): ServerRoom {
  let code =
    preferredCode && preferredCode.length >= 4 && !rooms.has(preferredCode)
      ? preferredCode
      : generateRoomCode();
  while (rooms.has(code)) code = generateRoomCode();
  const safeDuration = Math.max(60, Math.min(1800, Math.round(durationSec)));
  const room: ServerRoom = {
    code,
    format,
    matchType,
    fillBots,
    durationSec: safeDuration,
    timeLeft: matchType === 'survival' ? 0 : safeDuration,
    status: 'live',
    winner: null,
    alphaKills: 0,
    bravoKills: 0,
    players: new Map(),
    zombies: new Map(),
    wave: 1,
    zombiesPending: matchType === 'survival' ? getWaveZombieTotal(1) : 0,
    waveCooldown: matchType === 'survival' ? 2.0 : 0,
    zombieSpawnTimer: 0.5,
    zombieSeq: 1,
    createdAt: Date.now(),
    endedAt: 0,
    tickCount: 0,
  };
  rooms.set(code, room);
  return room;
}

function sendRoomSnapshot(room: ServerRoom): void {
  const players = Array.from(room.players.values()).map(serializePlayer);
  broadcast(room, {
    type: 'room_state',
    code: room.code,
    format: room.format,
    matchType: room.matchType,
    fillBots: room.fillBots,
    timeLeft: Math.max(0, Math.ceil(room.timeLeft)),
    status: room.status,
    winner: room.winner,
    alphaKills: room.alphaKills,
    bravoKills: room.bravoKills,
    wave: room.wave,
    zombiesRemaining: room.zombies.size + room.zombiesPending,
    wavePause: Math.max(0, Math.ceil(room.waveCooldown)),
    players,
  });
}

function broadcastZombieState(room: ServerRoom): void {
  if (room.matchType !== 'survival') return;
  const z: [string, number, number, number, number, number, number, number][] = [];
  for (const zm of room.zombies.values()) {
    z.push([
      zm.id,
      zombieKindCode(zm.kind),
      Math.round(zm.x * 100) / 100,
      Math.round(zm.y * 100) / 100,
      Math.round(zm.z * 100) / 100,
      Math.round(zm.yaw * 100) / 100,
      Math.max(0, Math.round(zm.hp)),
      zm.maxHp,
    ]);
  }
  broadcast(room, {
    type: 'zombie_state',
    wave: room.wave,
    zombiesRemaining: room.zombies.size + room.zombiesPending,
    wavePause: Math.max(0, Math.ceil(room.waveCooldown)),
    totalZombieKills: room.alphaKills,
    z,
  });
}

function spawnServerZombie(room: ServerRoom): void {
  const alivePlayers = Array.from(room.players.values()).filter((p) => p.alive);
  if (alivePlayers.length === 0) return;

  // Spawn around a random alive player so action stays tight even on the 1000m map
  const anchor = alivePlayers[Math.floor(Math.random() * alivePlayers.length)];
  let sx = anchor.x;
  let sz = anchor.z;
  for (let tries = 0; tries < 8; tries++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = 24 + Math.random() * 20;
    const tx = Math.max(-470, Math.min(470, anchor.x + Math.cos(ang) * dist));
    const tz = Math.max(-470, Math.min(470, anchor.z + Math.sin(ang) * dist));
    if (Math.abs(tx) < 22 && Math.abs(tz) < 22) continue; // keep out of central water
    sx = tx;
    sz = tz;
    break;
  }

  const w = room.wave;
  const roll = Math.random();
  let kind: ZombieKind = 'shambler';
  if (w >= 3 && roll < Math.min(0.22, 0.08 + w * 0.02)) {
    kind = 'brute';
  } else if (w >= 2 && roll < Math.min(0.55, 0.25 + w * 0.04)) {
    kind = 'runner';
  }

  const hpScale = 1 + (w - 1) * 0.18;
  const maxHp = Math.round(
    (kind === 'brute' ? 320 : kind === 'runner' ? 75 : 110) * hpScale
  );
  const speed = kind === 'runner' ? 6.8 : kind === 'brute' ? 3.2 : 4.2 + Math.min(1.4, w * 0.12);
  const damage = kind === 'brute' ? 28 : kind === 'runner' ? 12 : 14;

  const id = `z_${room.zombieSeq++}`;
  room.zombies.set(id, {
    id,
    kind,
    x: sx,
    y: 0.1,
    z: sz,
    yaw: Math.atan2(anchor.x - sx, anchor.z - sz),
    hp: maxHp,
    maxHp,
    speed,
    damage,
    attackCd: 0.35,
  });
}

function resetRoomMatch(room: ServerRoom): void {
  room.timeLeft = room.matchType === 'survival' ? 0 : room.durationSec;
  room.status = 'live';
  room.winner = null;
  room.alphaKills = 0;
  room.bravoKills = 0;
  room.zombies.clear();
  room.wave = 1;
  room.zombiesPending = room.matchType === 'survival' ? getWaveZombieTotal(1) : 0;
  room.waveCooldown = room.matchType === 'survival' ? 2.0 : 0;
  room.zombieSpawnTimer = 0.5;
  let i = 0;
  for (const p of room.players.values()) {
    const sp = pickSpawn(p.team, i++);
    p.x = sp[0];
    p.y = sp[1];
    p.z = sp[2];
    p.hp = p.maxHp;
    p.alive = true;
    p.kills = 0;
    p.deaths = 0;
    p.headshots = 0;
    p.score = 0;
    p.respawnAt = 0;
  }
  sendRoomSnapshot(room);
  broadcastZombieState(room);
}

// Authoritative room ticker (10 Hz for respawns, 1 Hz for 5-min match timer)
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    let humanCount = 0;
    for (const p of room.players.values()) {
      if (!p.isBot) humanCount++;
    }
    if (humanCount === 0 && now - room.createdAt > 15000) {
      rooms.delete(code);
      continue;
    }

    room.tickCount++;

    // Handle respawns
    let changed = false;
    let spawnIdx = 0;
    const alivePlayersList = Array.from(room.players.values()).filter((p) => p.alive);
    for (const p of room.players.values()) {
      const allowRespawn =
        room.matchType === 'pvp' || alivePlayersList.length > 0;
      if (
        allowRespawn &&
        !p.alive &&
        room.status === 'live' &&
        p.respawnAt > 0 &&
        now >= p.respawnAt
      ) {
        const sp =
          room.matchType === 'survival' && alivePlayersList.length > 0
            ? ([alivePlayersList[0].x + 2.5, alivePlayersList[0].y, alivePlayersList[0].z + 2.5] as [number, number, number])
            : pickSpawn(p.team, spawnIdx + Math.floor(Math.random() * 5));
        p.x = sp[0];
        p.y = sp[1];
        p.z = sp[2];
        p.hp = p.maxHp;
        p.alive = true;
        p.respawnAt = 0;
        changed = true;
      }
      spawnIdx++;
    }

    // Co-op Survival Zombies Simulation (10 Hz)
    if (room.matchType === 'survival' && room.status === 'live' && humanCount > 0) {
      const dt = 0.1;
      const living = Array.from(room.players.values()).filter((p) => p.alive);

      if (living.length === 0) {
        room.status = 'ended';
        room.endedAt = now;
        room.winner = 'bravo';
        changed = true;
      } else {
        if (room.waveCooldown > 0) {
          room.waveCooldown = Math.max(0, room.waveCooldown - dt);
        } else {
          // Spawn queued zombies up to cap
          if (room.zombiesPending > 0 && room.zombies.size < SURVIVAL_MAX_ALIVE_ZOMBIES) {
            room.zombieSpawnTimer -= dt;
            if (room.zombieSpawnTimer <= 0) {
              spawnServerZombie(room);
              room.zombiesPending -= 1;
              room.zombieSpawnTimer = Math.max(0.32, 1.05 - room.wave * 0.08);
            }
          }

          // Advance wave when all zombies are defeated
          if (room.zombiesPending <= 0 && room.zombies.size === 0) {
            room.wave += 1;
            room.zombiesPending = getWaveZombieTotal(room.wave);
            room.waveCooldown = 3.5;
            room.zombieSpawnTimer = 0.4;
            // Reward survivors with +35 HP & respawn downed teammates
            for (const p of room.players.values()) {
              if (p.alive) {
                p.hp = Math.min(p.maxHp, p.hp + 35);
                sendJson(p.ws, {
                  type: 'damaged',
                  hp: Math.round(p.hp),
                  fromX: p.x,
                  fromZ: p.z,
                });
              } else {
                const sp = [living[0].x + 2, living[0].y, living[0].z + 2];
                p.x = sp[0];
                p.y = sp[1];
                p.z = sp[2];
                p.hp = p.maxHp;
                p.alive = true;
                p.respawnAt = 0;
              }
            }
            changed = true;
          }
        }

        // Update zombie movement & attacks toward nearest living human
        const zombieArr = Array.from(room.zombies.values());
        for (const zm of zombieArr) {
          zm.attackCd = Math.max(0, zm.attackCd - dt);
          let nearest: ServerPlayer | null = null;
          let bestDistSq = Infinity;
          for (const p of living) {
            const dx = p.x - zm.x;
            const dz = p.z - zm.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < bestDistSq) {
              bestDistSq = d2;
              nearest = p;
            }
          }
          if (!nearest) continue;
          const dist = Math.sqrt(bestDistSq);
          const dx = nearest.x - zm.x;
          const dz = nearest.z - zm.z;
          if (dist > 0.01) {
            zm.yaw = Math.atan2(dx, dz);
          }

          if (dist > 1.85) {
            let vx = (dx / Math.max(0.01, dist)) * zm.speed;
            let vz = (dz / Math.max(0.01, dist)) * zm.speed;
            // Lightweight separation so zombies fan out naturally
            for (const other of zombieArr) {
              if (other === zm) continue;
              const sx = zm.x - other.x;
              const sz = zm.z - other.z;
              const sd2 = sx * sx + sz * sz;
              if (sd2 > 0.001 && sd2 < 2.2) {
                const push = (1.5 - Math.sqrt(sd2)) * 2.2;
                vx += (sx / Math.sqrt(sd2)) * push;
                vz += (sz / Math.sqrt(sd2)) * push;
              }
            }
            zm.x = Math.max(-486, Math.min(486, zm.x + vx * dt));
            zm.z = Math.max(-486, Math.min(486, zm.z + vz * dt));
          } else if (zm.attackCd <= 0 && Math.abs(nearest.y - zm.y) < 2.4) {
            zm.attackCd = zm.kind === 'runner' ? 0.85 : zm.kind === 'brute' ? 1.25 : 1.05;
            nearest.hp -= zm.damage;
            if (nearest.hp <= 0) {
              nearest.hp = 0;
              nearest.alive = false;
              nearest.deaths += 1;
              nearest.respawnAt = now + 5500;
              broadcast(room, {
                type: 'kill_event',
                killerId: zm.id,
                killerName: zm.kind === 'brute' ? 'Brute Zombie' : zm.kind === 'runner' ? 'Runner Zombie' : 'Zombie',
                killerTeam: 'bravo',
                victimId: nearest.id,
                victimName: nearest.name,
                weaponName: 'Claws',
                headshot: false,
                wallSlideKill: false,
              });
              changed = true;
            } else {
              sendJson(nearest.ws, {
                type: 'damaged',
                hp: Math.round(nearest.hp),
                fromX: zm.x,
                fromZ: zm.z,
              });
            }
          }
        }

        broadcastZombieState(room);
      }
    }

    // 1-second timer tick
    if (room.tickCount % 10 === 0) {
      if (room.status === 'live') {
        if (room.matchType === 'survival') {
          room.timeLeft += 1; // count survived seconds UP
          changed = true;
        } else {
          room.timeLeft = Math.max(0, room.timeLeft - 1);
          if (room.timeLeft <= 0) {
            room.status = 'ended';
            room.endedAt = now;
            room.winner =
              room.alphaKills > room.bravoKills
                ? 'alpha'
                : room.bravoKills > room.alphaKills
                ? 'bravo'
                : 'draw';
          }
          changed = true;
        }
      }
    }

    if (changed) {
      sendRoomSnapshot(room);
    }
  }
}, 100);

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/rooms', (_req, res) => {
    const list: RoomSummary[] = [];
    for (const r of rooms.values()) {
      list.push(getRoomSummary(r));
    }
    list.sort((a, b) => b.humanCount - a.humanCount);
    res.json({ rooms: list });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      const type = String(msg.type || '');

      if (type === 'join_or_create') {
        // Leave prior room if any
        leaveCurrentRoom(ws);

        const rawFormat = String(msg.format || '5v5') as TeamFormat;
        const format: TeamFormat = VALID_FORMATS.has(rawFormat) ? rawFormat : '5v5';
        const matchType: MatchType = msg.matchType === 'survival' ? 'survival' : 'pvp';
        const name = cleanName(msg.name);
        const weaponId = VALID_WEAPONS.has(String(msg.weaponId))
          ? String(msg.weaponId)
          : 'ak_47';
        const requestedCode = cleanRoomCode(msg.roomCode);
        const fillBots = Boolean(msg.fillBots);
        const rawDuration = Number(msg.durationSec);
        const requestedDuration =
          Number.isFinite(rawDuration) && rawDuration >= 60 && rawDuration <= 1800
            ? Math.round(rawDuration)
            : MATCH_DURATION_SEC;
        const rawPreferred = String(msg.preferredTeam || 'auto');
        const preferredTeam: PreferredTeam =
          rawPreferred === 'alpha' || rawPreferred === 'bravo' ? rawPreferred : 'auto';

        let room: ServerRoom | undefined;
        if (msg.action === 'create') {
          room = createRoom(format, fillBots, matchType, requestedDuration, requestedCode);
        } else if (requestedCode) {
          room = rooms.get(requestedCode);
          if (!room) {
            sendJson(ws, { type: 'error', message: `Room ${requestedCode} not found. Check the code and try again.` });
            return;
          }
          if (room.status === 'ended') {
            sendJson(ws, { type: 'error', message: `Room ${requestedCode} has already ended.` });
            return;
          }
          const max = getRoomMaxPlayers(room);
          let humans = 0;
          for (const p of room.players.values()) if (!p.isBot) humans++;
          if (humans >= max) {
            sendJson(ws, { type: 'error', message: `Room ${requestedCode} is full.` });
            return;
          }
        } else if (msg.action === 'quick') {
          // Find live matching room with open slot
          for (const r of rooms.values()) {
            const typeMatches = r.matchType === matchType;
            const formatMatches = matchType === 'survival' || r.format === format;
            if (typeMatches && formatMatches && r.status === 'live') {
              const max = getRoomMaxPlayers(r);
              let humans = 0;
              for (const p of r.players.values()) if (!p.isBot) humans++;
              if (humans < max) {
                room = r;
                break;
              }
            }
          }
        }

        if (!room) {
          room = createRoom(format, fillBots, matchType, requestedDuration);
        }

        const team = pickBalancedTeam(room, preferredTeam);
        const sp = pickSpawn(team, room.players.size);
        const playerId = crypto.randomBytes(6).toString('hex');
        const player: ServerPlayer = {
          id: playerId,
          name,
          team,
          x: sp[0],
          y: sp[1],
          z: sp[2],
          yaw: team === 'alpha' ? 0 : Math.PI,
          pitch: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
          weaponId,
          sprinting: false,
          crouching: false,
          wallSliding: false,
          kills: 0,
          deaths: 0,
          headshots: 0,
          score: 0,
          isBot: false,
          ws,
          respawnAt: 0,
          lastShotAt: 0,
        };
        room.players.set(playerId, player);
        clientRoom.set(ws, { roomCode: room.code, playerId });

        sendJson(ws, {
          type: 'joined',
          playerId,
          code: room.code,
          team,
          format: room.format,
          matchType: room.matchType,
          fillBots: room.fillBots,
          spawn: sp,
        });
        sendRoomSnapshot(room);
        if (room.matchType === 'survival') {
          broadcastZombieState(room);
        }
        return;
      }

      const binding = clientRoom.get(ws);
      if (!binding) return;
      const room = rooms.get(binding.roomCode);
      if (!room) return;
      const player = room.players.get(binding.playerId);
      if (!player) return;

      if (type === 'state') {
        player.x = clamp(msg.x, -491.5, 491.5, player.x);
        player.y = clamp(msg.y, 0, 115, player.y);
        player.z = clamp(msg.z, -491.5, 491.5, player.z);
        player.yaw = clamp(msg.yaw, -100, 100, player.yaw);
        player.pitch = clamp(msg.pitch, -1.6, 1.6, player.pitch);
        player.sprinting = Boolean(msg.sprinting);
        player.crouching = Boolean(msg.crouching);
        player.wallSliding = Boolean(msg.wallSliding);
        if (VALID_WEAPONS.has(String(msg.weaponId))) {
          player.weaponId = String(msg.weaponId);
        }
        // Lightweight state relay to peers (excluding sender)
        broadcast(
          room,
          {
            type: 'peer_state',
            p: serializePlayer(player),
          },
          player.id
        );
      } else if (type === 'shoot') {
        const now = Date.now();
        if (now - player.lastShotAt < 40) return;
        player.lastShotAt = now;
        const wId = VALID_WEAPONS.has(String(msg.weaponId))
          ? String(msg.weaponId)
          : player.weaponId;
        broadcast(
          room,
          {
            type: 'peer_shoot',
            playerId: player.id,
            weaponId: wId,
            ex: clamp(msg.ex, -1050, 1050, 0),
            ey: clamp(msg.ey, -20, 160, 1.5),
            ez: clamp(msg.ez, -1050, 1050, 0),
          },
          player.id
        );
      } else if (type === 'hit') {
        if (room.status !== 'live' || !player.alive) return;
        const targetId = String(msg.targetId || '');
        const target = room.players.get(targetId);
        if (!target || !target.alive || target.team === player.team) return;

        const dmg = clamp(msg.damage, 1, 260, 20);
        const headshot = Boolean(msg.headshot);
        const wallSlideKill = Boolean(msg.wallSlideKill);
        const wName = String(msg.weaponName || 'Rifle').slice(0, 24);

        target.hp -= dmg;
        if (target.hp <= 0) {
          target.hp = 0;
          target.alive = false;
          target.deaths += 1;
          target.respawnAt = Date.now() + 2600;

          player.kills += 1;
          if (headshot) player.headshots += 1;
          player.score += (headshot ? 150 : 100) + (wallSlideKill ? 100 : 0);

          if (player.team === 'alpha') room.alphaKills += 1;
          else room.bravoKills += 1;

          broadcast(room, {
            type: 'kill_event',
            killerId: player.id,
            killerName: player.name,
            killerTeam: player.team,
            victimId: target.id,
            victimName: target.name,
            weaponName: wName,
            headshot,
            wallSlideKill,
          });
          sendRoomSnapshot(room);
        } else {
          sendJson(target.ws, {
            type: 'damaged',
            hp: Math.round(target.hp),
            fromX: player.x,
            fromZ: player.z,
          });
        }
      } else if (type === 'zombie_hit') {
        if (room.matchType !== 'survival' || room.status !== 'live' || !player.alive) return;
        const zombieId = String(msg.zombieId || '');
        const zm = room.zombies.get(zombieId);
        if (!zm) return;

        const dmg = clamp(msg.damage, 1, 350, 20);
        const headshot = Boolean(msg.headshot);
        const wallSlideKill = Boolean(msg.wallSlideKill);
        const wName = String(msg.weaponName || 'Rifle').slice(0, 24);

        zm.hp -= dmg;
        if (zm.hp <= 0) {
          room.zombies.delete(zombieId);
          player.kills += 1;
          if (headshot) player.headshots += 1;
          const basePts = zm.kind === 'brute' ? 250 : zm.kind === 'runner' ? 125 : 100;
          player.score += basePts + (headshot ? 50 : 0) + (wallSlideKill ? 75 : 0);
          room.alphaKills += 1;

          broadcast(room, {
            type: 'kill_event',
            killerId: player.id,
            killerName: player.name,
            killerTeam: player.team,
            victimId: zm.id,
            victimName:
              zm.kind === 'brute'
                ? 'Brute Zombie'
                : zm.kind === 'runner'
                ? 'Runner Zombie'
                : 'Zombie',
            weaponName: wName,
            headshot,
            wallSlideKill,
          });
          sendRoomSnapshot(room);
        }
      } else if (type === 'rematch') {
        if (room.status === 'ended') {
          resetRoomMatch(room);
        }
      } else if (type === 'leave') {
        leaveCurrentRoom(ws);
      }
    });

    ws.on('close', () => leaveCurrentRoom(ws));
    ws.on('error', () => leaveCurrentRoom(ws));
  });

  function leaveCurrentRoom(ws: WebSocket): void {
    const binding = clientRoom.get(ws);
    if (!binding) return;
    clientRoom.delete(ws);
    const room = rooms.get(binding.roomCode);
    if (!room) return;
    room.players.delete(binding.playerId);
    if (room.players.size === 0) {
      rooms.delete(binding.roomCode);
    } else {
      sendRoomSnapshot(room);
    }
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Strikepoint server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
