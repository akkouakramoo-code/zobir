import { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Play,
  Grid3X3,
  RotateCcw,
  Globe,
  Users,
  RefreshCw,
  Plus,
  List,
  Settings,
  Loader2,
  AlertCircle,
  X,
  Skull,
  Crosshair,
  Maximize2,
  Minimize2,
  Copy,
  Check,
} from 'lucide-react';
import { BuyMenu } from './components/BuyMenu';
import { CreateRoomModal } from './components/CreateRoomModal';
import { Hud } from './components/Hud';
import { Scoreboard } from './components/Scoreboard';
import { SettingsModal } from './components/SettingsModal';
import { ShooterEngine } from './game/engine';
import { fetchRooms } from './game/network';
import {
  BotDifficulty,
  GameSnapshot,
  MatchType,
  PreferredTeam,
  RoomSummary,
  TEAM_FORMATS,
  TeamFormat,
  getTeamSize,
} from './game/types';

function formatShortTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ShooterEngine | null>(null);
  const joinTimerRef = useRef<number | null>(null);
  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [joinCode, setJoinCode] = useState('');
  const [netError, setNetError] = useState<string | null>(null);
  const [joiningLabel, setJoiningLabel] = useState<string | null>(null);
  const [refreshingRooms, setRefreshingRooms] = useState(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);

  const clearJoinTimer = () => {
    if (joinTimerRef.current !== null) {
      window.clearTimeout(joinTimerRef.current);
      joinTimerRef.current = null;
    }
  };

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new ShooterEngine(
      el,
      (next) => setSnap(next),
      (err) => {
        clearJoinTimer();
        setJoiningLabel(null);
        setNetError(err);
      }
    );
    engineRef.current = engine;
    try {
      const invite = new URLSearchParams(window.location.search).get('room');
      if (invite) {
        const cleaned = invite.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10);
        if (cleaned.length >= 4) {
          setJoinCode(cleaned);
          engine.setPlayStyle('online');
        }
      }
    } catch {
      // ignore invalid URL params
    }
    return () => {
      clearJoinTimer();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Clear joining state once we enter the match or connect
  useEffect(() => {
    if (snap?.phase === 'playing' || snap?.onlineConnected) {
      clearJoinTimer();
      setJoiningLabel(null);
    }
  }, [snap?.phase, snap?.onlineConnected]);

  // Poll live online rooms while on title menu
  useEffect(() => {
    if (snap?.phase !== 'title') return;
    let active = true;
    const load = async () => {
      const list = await fetchRooms();
      if (active) setRooms(list);
    };
    load();
    const id = window.setInterval(load, 4000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [snap?.phase]);

  // Tab toggles scoreboard, O toggles FPS & Graphics Settings
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Tab' && snap?.phase === 'playing') {
        e.preventDefault();
        setShowScoreboard((v) => !v);
      } else if (e.code === 'KeyO') {
        e.preventDefault();
        setShowSettings((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snap?.phase]);

  const startOnlineAction = (
    label: string,
    opts: {
      action: 'quick' | 'create' | 'join';
      format: TeamFormat;
      matchType?: MatchType;
      roomCode?: string;
      fillBots: boolean;
      durationSec?: number;
      preferredTeam?: PreferredTeam;
    }
  ) => {
    if (joiningLabel) return;
    setNetError(null);
    setJoiningLabel(label);
    clearJoinTimer();
    joinTimerRef.current = window.setTimeout(() => {
      setJoiningLabel(null);
    }, 9000);
    engineRef.current?.joinOnlineMatch(opts);
  };

  const handleJoinByCode = () => {
    if (!snap) return;
    const code = joinCode.trim().toUpperCase();
    if (!code) {
      setNetError('Enter a room code first (for example DS-AB12).');
      return;
    }
    startOnlineAction(`Joining ${code}...`, {
      action: 'join',
      format: snap.teamFormat,
      roomCode: code,
      fillBots: snap.fillBots,
    });
  };

  const handleRefreshRooms = async () => {
    setRefreshingRooms(true);
    setRooms(await fetchRooms());
    window.setTimeout(() => setRefreshingRooms(false), 250);
  };

  const selectFormat = (f: TeamFormat) => {
    engineRef.current?.setTeamFormat(f);
  };

  const openRoomCount = rooms.filter((r) => r.status === 'live' && r.humanCount < r.maxPlayers).length;
  const presetLabel =
    snap?.graphics.preset === 'mx940'
      ? '940MX'
      : snap?.graphics.preset === 'ultra_boost'
      ? 'Boost'
      : snap?.graphics.preset === 'balanced'
      ? 'Balanced'
      : snap?.graphics.preset === 'realistic'
      ? 'Realistic'
      : 'Cinema';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c0f14] text-slate-100">
      {/* Isolated WebGL canvas */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full" />

      {/* Active HUD */}
      {snap && snap.phase === 'playing' && (
        <Hud
          snap={snap}
          onOpenArsenal={() => engineRef.current?.openBuyMenu()}
          onOpenScoreboard={() => setShowScoreboard(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {/* Upgraded Tactical Lobby Menu */}
      {snap && snap.phase === 'title' && (
        <div className="fixed inset-0 z-30 flex flex-col justify-between p-5 md:p-8">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <div className="font-display text-2xl font-extrabold tracking-widest text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
                STRIKEPOINT
              </div>
              <span className="text-xs font-medium text-amber-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                Dustline · 5:00 Matches
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="flex cursor-pointer items-center gap-2 rounded-sm border border-white/20 bg-[#0b0f14]/86 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-500 hover:text-slate-950"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>FPS & Shaders</span>
                <span className="font-mono-nums text-[10px] text-amber-300">
                  {presetLabel} · {Math.round(snap.fps)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openBuyMenu()}
                className="flex cursor-pointer items-center gap-2 rounded-sm border border-white/20 bg-[#0b0f14]/86 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-500 hover:text-slate-950"
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                31 Weapons
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleFullscreen()}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm border border-white/20 bg-[#0b0f14]/86 text-white transition-colors hover:bg-amber-500 hover:text-slate-950"
                title={snap.isFullscreen ? 'Switch to windowed mode' : 'Switch to fullscreen mode'}
                aria-label={snap.isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              >
                {snap.isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm border border-white/20 bg-[#0b0f14]/86 text-white transition-colors hover:bg-amber-500 hover:text-slate-950"
                aria-label={snap.muted ? 'Unmute audio' : 'Mute audio'}
              >
                {snap.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Center Tactical Lobby Split */}
          <div className="grid max-w-5xl grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Main Setup Card */}
            <div className="rounded-sm border border-white/15 bg-[#0b0f14]/88 p-6 shadow-2xl lg:col-span-7">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="font-display text-5xl font-extrabold leading-none tracking-tight text-white">
                    PLAY MATCH
                  </h1>
                  <p className="mt-1 text-xs text-slate-400">
                    {snap.playStyle === 'online'
                      ? 'Jump into a live match in one click or share a room code with friends.'
                      : 'Fight smart tactical squads offline with adjustable bot difficulty.'}
                  </p>
                </div>
                <div className="w-40">
                  <label className="mb-1 block text-[10px] font-medium text-slate-400">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={snap.playerName}
                    maxLength={16}
                    onChange={(e) => engineRef.current?.setPlayerName(e.target.value)}
                    className="w-full rounded-sm border border-white/15 bg-black/55 px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:border-amber-400"
                    placeholder="Operator"
                  />
                </div>
              </div>

              {/* Online vs Solo Switch */}
              <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-sm bg-black/50 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setNetError(null);
                    engineRef.current?.setPlayStyle('online');
                  }}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-sm py-2.5 text-xs font-bold transition-colors ${
                    snap.playStyle === 'online'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  Online Multiplayer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNetError(null);
                    setJoiningLabel(null);
                    clearJoinTimer();
                    engineRef.current?.setPlayStyle('solo');
                  }}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-sm py-2.5 text-xs font-bold transition-colors ${
                    snap.playStyle === 'solo'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Solo vs Bots
                </button>
              </div>

              {/* Match Type Switch: PvP vs Survival Zombies */}
              <div className="mt-3 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.setMatchType('pvp')}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-sm border py-2 text-xs font-bold transition-colors ${
                    snap.matchType === 'pvp'
                      ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30 hover:text-white'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  PvP Teams (5:00)
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.setMatchType('survival')}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-sm border py-2 text-xs font-bold transition-colors ${
                    snap.matchType === 'survival'
                      ? 'border-lime-400 bg-lime-500/20 text-lime-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30 hover:text-white'
                  }`}
                >
                  <Skull className="h-3.5 w-3.5" />
                  Survival vs Zombies
                </button>
              </div>

              {/* 6 Match Format Sizes (PvP) OR Co-op Survival info */}
              {snap.matchType === 'pvp' ? (
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">Team Size</span>
                    <span className="font-mono-nums text-amber-400">
                      {getTeamSize(snap.teamFormat) * 2} players · 5:00 Timer
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                    {TEAM_FORMATS.map((f) => {
                      const active = snap.teamFormat === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => selectFormat(f.id)}
                          className={`cursor-pointer rounded-sm border py-2 text-center transition-colors ${
                            active
                              ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                              : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30 hover:text-white'
                          }`}
                        >
                          <div className="font-display text-xl font-bold leading-none">
                            {f.label}
                          </div>
                          <div className="mt-0.5 font-mono-nums text-[10px] text-slate-400">
                            {getTeamSize(f.id) * 2}P
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-sm border border-lime-400/25 bg-lime-500/10 px-3.5 py-2.5 text-xs text-lime-100">
                  <span className="font-bold text-lime-300">Co-op Survival:</span>{' '}
                  {snap.playStyle === 'online'
                    ? 'Team up with up to 8 real players against endless waves of Shamblers, Runners, and Brutes. Every player name and health bar stays visible on screen.'
                    : 'Fight escalating waves of Shamblers, Runners, and Brutes solo. Clear a wave for +35 HP!'}
                </div>
              )}

              {/* Mode-Specific Controls */}
              {snap.playStyle === 'solo' ? (
                <div className="mt-4">
                  {snap.matchType === 'pvp' && (
                    <>
                      <div className="mb-2 text-xs font-medium text-slate-300">
                        Bot Difficulty
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['easy', 'normal', 'pro'] as BotDifficulty[]).map((diff) => (
                          <button
                            key={diff}
                            type="button"
                            onClick={() => engineRef.current?.setBotDifficulty(diff)}
                            className={`cursor-pointer rounded-sm border py-2 text-xs font-semibold capitalize transition-colors ${
                              snap.botDifficulty === diff
                                ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
                            }`}
                          >
                            {diff}
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      snap.matchType === 'survival'
                        ? engineRef.current?.startSoloSurvival()
                        : engineRef.current?.startSoloGame(snap.teamFormat)
                    }
                    className={`mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-sm px-5 py-3.5 text-sm font-bold text-slate-950 transition-colors ${
                      snap.matchType === 'survival'
                        ? 'bg-lime-400 hover:bg-lime-300'
                        : 'bg-amber-500 hover:bg-amber-400'
                    }`}
                  >
                    {snap.matchType === 'survival' ? (
                      <>
                        <Skull className="h-4 w-4" />
                        Start Zombies Survival (Solo)
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current" />
                        Start {snap.teamFormat.toUpperCase()} Solo Match
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {/* Primary 1-Click Play Online Button */}
                  <button
                    type="button"
                    disabled={Boolean(joiningLabel)}
                    onClick={() =>
                      startOnlineAction(
                        snap.matchType === 'survival'
                          ? 'Joining Zombies Survival...'
                          : `Finding ${snap.teamFormat.toUpperCase()} match...`,
                        {
                          action: 'quick',
                          format: snap.teamFormat,
                          matchType: snap.matchType,
                          fillBots: snap.fillBots,
                        }
                      )
                    }
                    className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-sm px-5 py-3.5 text-sm font-bold text-slate-950 transition-colors disabled:cursor-wait disabled:opacity-70 ${
                      snap.matchType === 'survival'
                        ? 'bg-lime-400 hover:bg-lime-300'
                        : 'bg-amber-500 hover:bg-amber-400'
                    }`}
                  >
                    {joiningLabel ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {joiningLabel}
                      </>
                    ) : snap.matchType === 'survival' ? (
                      <>
                        <Skull className="h-4 w-4" />
                        Play Zombies Survival Online
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current" />
                        Play Online Now ({snap.teamFormat.toUpperCase()})
                      </>
                    )}
                  </button>

                  {/* Secondary: Create Room or Join by Code */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <button
                      type="button"
                      disabled={Boolean(joiningLabel)}
                      onClick={() => setShowCreateRoom(true)}
                      className="flex cursor-pointer items-center justify-center gap-2 rounded-sm border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15 disabled:cursor-wait disabled:opacity-60 sm:col-span-5"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {snap.matchType === 'survival' ? 'Create Zombie Room' : 'Create Room'}
                    </button>

                    <div className="flex gap-1.5 sm:col-span-7">
                      <input
                        type="text"
                        value={joinCode}
                        maxLength={10}
                        onChange={(e) => {
                          setJoinCode(e.target.value.toUpperCase());
                          if (netError) setNetError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleJoinByCode();
                        }}
                        placeholder="Room code (DS-AB12)"
                        className="min-w-0 flex-1 rounded-sm border border-white/15 bg-black/55 px-3 py-2 font-mono-nums text-xs text-white outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        disabled={Boolean(joiningLabel)}
                        onClick={handleJoinByCode}
                        className="cursor-pointer rounded-sm border border-amber-500/60 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-300 transition-colors hover:bg-amber-500 hover:text-slate-950 disabled:cursor-wait disabled:opacity-60"
                      >
                        JOIN
                      </button>
                    </div>
                  </div>

                  {/* Fill empty slots toggle */}
                  <div className="flex items-center justify-between pt-0.5 text-xs text-slate-300">
                    <label className="flex cursor-pointer items-center gap-2 select-none">
                      <input
                        type="checkbox"
                        checked={snap.fillBots}
                        onChange={(e) => engineRef.current?.setFillBots(e.target.checked)}
                        className="h-3.5 w-3.5 cursor-pointer accent-amber-500"
                      />
                      <span>Fill empty spots with bots</span>
                    </label>
                    <span className="font-mono-nums text-[11px] text-slate-400">
                      {openRoomCount} open {openRoomCount === 1 ? 'room' : 'rooms'}
                    </span>
                  </div>

                  {netError && (
                    <div className="flex items-center justify-between gap-2 rounded-sm border border-rose-500/45 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                        <span>{netError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setNetError(null)}
                        className="cursor-pointer text-rose-300 hover:text-white"
                        aria-label="Dismiss error"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Panel: Live Online Rooms & Loadout */}
            <div className="flex flex-col justify-between rounded-sm border border-white/15 bg-[#0b0f14]/88 p-5 shadow-2xl lg:col-span-5">
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <div className="flex items-baseline gap-2">
                    <div className="font-display text-xl font-bold tracking-wide text-white">
                      LIVE ROOMS
                    </div>
                    <span className="font-mono-nums text-[11px] text-slate-400">
                      {rooms.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshRooms}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white"
                    aria-label="Refresh rooms"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshingRooms ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <div className="arsenal-scroll mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                  {rooms.length === 0 ? (
                    <div className="rounded-sm border border-dashed border-white/10 bg-white/[0.02] px-4 py-7 text-center">
                      <div className="text-xs font-medium text-slate-300">
                        No open rooms yet
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">
                        Click Play Online Now or Create Room to start a match and share the code.
                      </div>
                    </div>
                  ) : (
                    rooms.map((r) => {
                      const isFull = r.humanCount >= r.maxPlayers;
                      const isEnded = r.status === 'ended';
                      const canJoin = !isFull && !isEnded && !joiningLabel;
                      const fillPct = Math.min(100, Math.round((r.humanCount / Math.max(1, r.maxPlayers)) * 100));

                      return (
                        <div
                          key={r.code}
                          className="rounded-sm border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs transition-colors hover:border-white/25"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 font-mono-nums">
                                <span className="font-bold text-white">{r.code}</span>
                                <span
                                  className={`font-semibold ${
                                    r.matchType === 'survival'
                                      ? 'text-lime-400'
                                      : 'text-amber-400'
                                  }`}
                                >
                                  {r.matchType === 'survival'
                                    ? 'ZOMBIES'
                                    : r.format.toUpperCase()}
                                </span>
                                <span
                                  className={`text-[10px] font-bold ${
                                    isEnded
                                      ? 'text-slate-500'
                                      : isFull
                                      ? 'text-rose-400'
                                      : 'text-emerald-400'
                                  }`}
                                >
                                  {isEnded ? 'ENDED' : isFull ? 'FULL' : 'LIVE'}
                                </span>
                              </div>
                              <div className="mt-0.5 font-mono-nums text-[10px] text-slate-400">
                                {r.matchType === 'survival'
                                  ? `Wave ${r.wave ?? 1} · ${r.alphaKills} kills · ${formatShortTime(r.timeLeft)}`
                                  : `${r.alphaKills}:${r.bravoKills} · ${formatShortTime(r.timeLeft)} left${r.fillBots ? ' · Bots' : ''}`}
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <div className="text-right font-mono-nums">
                                <div className="text-xs font-semibold text-slate-200">
                                  {r.humanCount}/{r.maxPlayers}
                                </div>
                                <div className="mt-0.5 h-1 w-10 overflow-hidden rounded-full bg-white/10">
                                  <div
                                    className={`h-full ${
                                      isFull ? 'bg-rose-400' : 'bg-emerald-400'
                                    }`}
                                    style={{ width: `${fillPct}%` }}
                                  />
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={!canJoin}
                                onClick={() =>
                                  startOnlineAction(`Joining ${r.code}...`, {
                                    action: 'join',
                                    format: r.format,
                                    matchType: r.matchType,
                                    roomCode: r.code,
                                    fillBots: r.fillBots,
                                  })
                                }
                                className="cursor-pointer rounded-sm bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-500"
                              >
                                {isEnded ? 'Done' : isFull ? 'Full' : 'JOIN'}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="mt-4 border-t border-white/10 pt-3">
                <div className="text-[10px] text-slate-400">Equipped Weapon</div>
                <div className="mt-1 flex items-center justify-between">
                  <span className="font-display text-2xl font-bold text-white">
                    {snap.activeWeapon.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.openBuyMenu()}
                    className="cursor-pointer rounded-sm border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-amber-400 transition-colors hover:bg-amber-500 hover:text-slate-950"
                  >
                    Change
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            <span>WASD Move</span>
            <span aria-hidden="true">·</span>
            <span>Shift Sprint</span>
            <span aria-hidden="true">·</span>
            <span>Space ×2 Double Jump</span>
            <span aria-hidden="true">·</span>
            <span>Wall-Slide on Amber Walls</span>
            <span aria-hidden="true">·</span>
            <span>R 360° Spin Reload</span>
            <span aria-hidden="true">·</span>
            <span>O FPS Settings</span>
            <span aria-hidden="true">·</span>
            <span>Tab Scoreboard</span>
          </div>
        </div>
      )}

      {/* Match End / Summary Scoreboard */}
      {snap && snap.phase === 'gameOver' && (
        <Scoreboard
          alphaKills={snap.alphaKills}
          bravoKills={snap.bravoKills}
          matchTimeLeft={snap.matchTimeLeft}
          teamFormat={snap.teamFormat}
          matchType={snap.matchType}
          wave={snap.wave}
          roomCode={snap.roomCode}
          playStyle={snap.playStyle}
          entries={snap.scoreboard}
          winner={snap.matchWinner}
          isEndScreen
          onRematch={() => engineRef.current?.rematch()}
          onMenu={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Live Tab Scoreboard */}
      {snap && snap.phase === 'playing' && showScoreboard && (
        <Scoreboard
          alphaKills={snap.alphaKills}
          bravoKills={snap.bravoKills}
          matchTimeLeft={snap.matchTimeLeft}
          teamFormat={snap.teamFormat}
          matchType={snap.matchType}
          wave={snap.wave}
          roomCode={snap.roomCode}
          playStyle={snap.playStyle}
          entries={snap.scoreboard}
          onClose={() => setShowScoreboard(false)}
        />
      )}

      {/* Pause Overlay */}
      {snap && snap.phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090c11]/72 p-4">
          <div className="w-full max-w-sm rounded-sm border border-white/15 bg-[#10151c] p-6 shadow-2xl">
            <h2 className="font-display text-4xl font-bold text-white">Paused</h2>
            <div className="mt-1 flex flex-wrap items-center gap-3 font-mono-nums text-xs text-slate-400">
              <span>Kills {snap.kills}</span>
              <span aria-hidden="true">·</span>
              <span>HS {snap.headshots}</span>
              <span aria-hidden="true">·</span>
              <span>{formatShortTime(snap.matchTimeLeft)} left</span>
            </div>

            {snap.playStyle === 'online' && snap.roomCode && (
              <div className="mt-3 flex items-center justify-between rounded-sm border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs">
                <div>
                  <span className="text-[10px] font-medium text-amber-300">Room Code </span>
                  <span className="font-mono-nums font-bold tracking-wider text-white">
                    {snap.roomCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!snap.roomCode) return;
                    navigator.clipboard?.writeText(snap.roomCode).catch(() => {});
                    setCopiedRoomCode(true);
                    window.setTimeout(() => setCopiedRoomCode(false), 1600);
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded-sm bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                >
                  {copiedRoomCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedRoomCode ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}

            <div className="mt-5 space-y-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-slate-300">Mouse Sensitivity</span>
                  <span className="font-mono-nums text-amber-400">
                    {(snap.sensitivity * 1000).toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.0006}
                  max={0.008}
                  step={0.0002}
                  value={snap.sensitivity}
                  onChange={(e) =>
                    engineRef.current?.setSensitivity(parseFloat(e.target.value))
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-slate-300">Smooth Mouse</span>
                  <span className="font-mono-nums text-emerald-400">
                    {Math.round(snap.mouseSmoothing * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={snap.mouseSmoothing}
                  onChange={(e) =>
                    engineRef.current?.setMouseSmoothing(parseFloat(e.target.value))
                  }
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-sm bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openBuyMenu()}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-sm border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <Grid3X3 className="h-4 w-4" />
                Arsenal (31 Weapons)
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowSettings(true)}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleFullscreen()}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
                >
                  {snap.isFullscreen ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" /> Windowed
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" /> Fullscreen
                    </>
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowScoreboard(true)}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-sm border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <List className="h-4 w-4" />
                Scoreboard
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
                >
                  {snap.muted ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5" /> Muted
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" /> Audio On
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowScoreboard(false);
                    engineRef.current?.returnToTitle();
                  }}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Lobby
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Scoreboard opened from pause menu */}
      {snap && snap.phase === 'paused' && showScoreboard && (
        <Scoreboard
          alphaKills={snap.alphaKills}
          bravoKills={snap.bravoKills}
          matchTimeLeft={snap.matchTimeLeft}
          teamFormat={snap.teamFormat}
          matchType={snap.matchType}
          wave={snap.wave}
          roomCode={snap.roomCode}
          playStyle={snap.playStyle}
          entries={snap.scoreboard}
          onClose={() => setShowScoreboard(false)}
        />
      )}

      {/* 31-Weapon Arsenal */}
      {snap && snap.phase === 'buy' && (
        <BuyMenu
          mode="arsenal"
          money={snap.money}
          activeWeaponId={snap.activeWeapon.id}
          loadout={snap.loadout}
          onEquip={(id) => engineRef.current?.equipWeapon(id)}
          onClose={() => engineRef.current?.closeBuyMenu()}
        />
      )}

      {/* Create Room Menu (Match Time & Starting Team) */}
      {snap && showCreateRoom && (
        <CreateRoomModal
          initialMatchType={snap.matchType}
          initialFormat={snap.teamFormat}
          initialFillBots={snap.fillBots}
          onClose={() => setShowCreateRoom(false)}
          onCreate={(opts) => {
            setShowCreateRoom(false);
            startOnlineAction(
              opts.matchType === 'survival'
                ? `Creating zombie room ${opts.roomCode}...`
                : `Creating room ${opts.roomCode}...`,
              {
                action: 'create',
                format: opts.format,
                matchType: opts.matchType,
                roomCode: opts.roomCode,
                fillBots: opts.fillBots,
                durationSec: opts.durationSec,
                preferredTeam: opts.preferredTeam,
              }
            );
          }}
        />
      )}

      {/* FPS Boost, Shader, Sensitivity, Smooth Mouse & Fullscreen Settings */}
      {snap && showSettings && (
        <SettingsModal
          graphics={snap.graphics}
          sensitivity={snap.sensitivity}
          mouseSmoothing={snap.mouseSmoothing}
          isFullscreen={snap.isFullscreen}
          fps={snap.fps}
          frameMs={snap.frameMs}
          onChangeGraphics={(partial) => engineRef.current?.setGraphics(partial)}
          onApplyPreset={(preset) => engineRef.current?.applyBoostPreset(preset)}
          onChangeSensitivity={(sens) => engineRef.current?.setSensitivity(sens)}
          onChangeMouseSmoothing={(sm) => engineRef.current?.setMouseSmoothing(sm)}
          onToggleFullscreen={() => engineRef.current?.toggleFullscreen()}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
