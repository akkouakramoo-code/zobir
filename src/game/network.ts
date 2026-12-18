import {
  MatchType,
  PreferredTeam,
  RemotePlayerState,
  RoomSummary,
  TeamFormat,
  TeamId,
} from './types';

export interface JoinedPayload {
  playerId: string;
  code: string;
  team: TeamId;
  format: TeamFormat;
  matchType: MatchType;
  fillBots: boolean;
  spawn: [number, number, number];
}

export interface RoomStatePayload {
  code: string;
  format: TeamFormat;
  matchType: MatchType;
  fillBots: boolean;
  timeLeft: number;
  status: 'live' | 'ended';
  winner: TeamId | 'draw' | null;
  alphaKills: number;
  bravoKills: number;
  wave?: number;
  zombiesRemaining?: number;
  wavePause?: number;
  players: RemotePlayerState[];
}

export interface ZombieStatePayload {
  wave: number;
  zombiesRemaining: number;
  wavePause: number;
  totalZombieKills: number;
  z: [string, number, number, number, number, number, number, number][];
}

export interface KillEventPayload {
  killerId: string;
  killerName: string;
  killerTeam: TeamId;
  victimId: string;
  victimName: string;
  weaponName: string;
  headshot: boolean;
  wallSlideKill: boolean;
}

export interface NetCallbacks {
  onJoined: (data: JoinedPayload) => void;
  onRoomState: (data: RoomStatePayload) => void;
  onPeerState: (p: RemotePlayerState) => void;
  onPeerShoot: (data: {
    playerId: string;
    weaponId: string;
    ex: number;
    ey: number;
    ez: number;
  }) => void;
  onKillEvent: (data: KillEventPayload) => void;
  onZombieState: (data: ZombieStatePayload) => void;
  onDamaged: (data: { hp: number; fromX: number; fromZ: number }) => void;
  onError: (message: string) => void;
  onConnectionChange: (connected: boolean) => void;
}

export async function fetchRooms(): Promise<RoomSummary[]> {
  try {
    const res = await fetch('/api/rooms');
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: RoomSummary[] };
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

export class GameNetwork {
  private ws: WebSocket | null = null;
  private cb: NetCallbacks;
  private connected = false;
  private connectTimer: number | null = null;

  constructor(cb: NetCallbacks) {
    this.cb = cb;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  public connectAndJoin(opts: {
    action: 'quick' | 'create' | 'join';
    format: TeamFormat;
    matchType: MatchType;
    name: string;
    weaponId: string;
    roomCode?: string;
    fillBots: boolean;
    durationSec?: number;
    preferredTeam?: PreferredTeam;
  }): void {
    this.disconnect();
    let opened = false;
    let reportedError = false;
    const reportOnce = (message: string) => {
      if (reportedError) return;
      reportedError = true;
      this.cb.onError(message);
    };

    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      this.connectTimer = window.setTimeout(() => {
        if (this.ws !== ws || opened) return;
        reportOnce('Connection timed out. Please try again.');
        this.disconnect();
      }, 8000);

      ws.addEventListener('open', () => {
        if (this.ws !== ws) return;
        opened = true;
        this.clearConnectTimer();
        this.connected = true;
        this.cb.onConnectionChange(true);
        ws.send(
          JSON.stringify({
            type: 'join_or_create',
            ...opts,
          })
        );
      });

      ws.addEventListener('message', (event) => {
        if (this.ws !== ws) return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        switch (msg.type) {
          case 'joined':
            this.cb.onJoined(msg as unknown as JoinedPayload);
            break;
          case 'room_state':
            this.cb.onRoomState(msg as unknown as RoomStatePayload);
            break;
          case 'peer_state':
            this.cb.onPeerState(msg.p as RemotePlayerState);
            break;
          case 'peer_shoot':
            this.cb.onPeerShoot(
              msg as unknown as {
                playerId: string;
                weaponId: string;
                ex: number;
                ey: number;
                ez: number;
              }
            );
            break;
          case 'kill_event':
            this.cb.onKillEvent(msg as unknown as KillEventPayload);
            break;
          case 'zombie_state':
            this.cb.onZombieState(msg as unknown as ZombieStatePayload);
            break;
          case 'damaged':
            this.cb.onDamaged(
              msg as unknown as { hp: number; fromX: number; fromZ: number }
            );
            break;
          case 'error':
            reportOnce(String(msg.message || 'Connection error'));
            break;
        }
      });

      ws.addEventListener('close', () => {
        if (this.ws !== ws) return;
        this.clearConnectTimer();
        this.ws = null;
        this.connected = false;
        this.cb.onConnectionChange(false);
        if (!opened) {
          reportOnce('Could not connect to multiplayer server. Check your connection and try again.');
        }
      });

      ws.addEventListener('error', () => {
        if (this.ws !== ws) return;
        this.clearConnectTimer();
        this.connected = false;
        this.cb.onConnectionChange(false);
        reportOnce('Could not connect to multiplayer server. Check your connection and try again.');
      });
    } catch {
      this.clearConnectTimer();
      this.connected = false;
      this.cb.onConnectionChange(false);
      reportOnce('Could not connect to multiplayer server. Check your connection and try again.');
    }
  }

  public sendState(state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    weaponId: string;
    sprinting: boolean;
    crouching: boolean;
    wallSliding: boolean;
  }): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'state', ...state }));
  }

  public sendShoot(data: {
    weaponId: string;
    ex: number;
    ey: number;
    ez: number;
  }): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'shoot', ...data }));
  }

  public sendHit(data: {
    targetId: string;
    damage: number;
    headshot: boolean;
    wallSlideKill: boolean;
    weaponName: string;
  }): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'hit', ...data }));
  }

  public sendZombieHit(data: {
    zombieId: string;
    damage: number;
    headshot: boolean;
    wallSlideKill: boolean;
    weaponName: string;
  }): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'zombie_hit', ...data }));
  }

  public sendRematch(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'rematch' }));
  }

  public disconnect(): void {
    this.clearConnectTimer();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'leave' }));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
    this.cb.onConnectionChange(false);
  }
}
