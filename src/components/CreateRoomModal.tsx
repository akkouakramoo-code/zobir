import { useState } from 'react';
import {
  X,
  Crosshair,
  Skull,
  Clock,
  Users,
  Plus,
  Copy,
  Check,
  RefreshCw,
  Link2,
} from 'lucide-react';
import {
  MATCH_DURATION_OPTIONS,
  MatchType,
  PreferredTeam,
  TEAM_FORMATS,
  TeamFormat,
  getTeamSize,
} from '../game/types';

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `DS-${suffix}`;
}

interface CreateRoomModalProps {
  initialMatchType: MatchType;
  initialFormat: TeamFormat;
  initialFillBots: boolean;
  onCreate: (opts: {
    matchType: MatchType;
    format: TeamFormat;
    durationSec: number;
    preferredTeam: PreferredTeam;
    fillBots: boolean;
    roomCode: string;
  }) => void;
  onClose: () => void;
}

export function CreateRoomModal({
  initialMatchType,
  initialFormat,
  initialFillBots,
  onCreate,
  onClose,
}: CreateRoomModalProps) {
  const [matchType, setMatchType] = useState<MatchType>(initialMatchType);
  const [format, setFormat] = useState<TeamFormat>(initialFormat);
  const [durationSec, setDurationSec] = useState<number>(300);
  const [preferredTeam, setPreferredTeam] = useState<PreferredTeam>('alpha');
  const [fillBots, setFillBots] = useState<boolean>(initialFillBots);
  const [roomCode, setRoomCode] = useState<string>(() => makeRoomCode());
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const isSurvival = matchType === 'survival';
  const cleanCode = roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10);

  const handleCopyCode = () => {
    const code = cleanCode || makeRoomCode();
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    setCopiedLink(false);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyLink = () => {
    const code = cleanCode || makeRoomCode();
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setCopiedCode(false);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090c11]/82 p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-sm border border-white/15 bg-[#10151c] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0b0f14] px-6 py-4">
          <div>
            <h2 className="font-display text-3xl font-extrabold leading-none text-white">
              CREATE ROOM
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Share the room code with your friends so they can join your match.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm border border-white/15 bg-white/5 text-slate-200 transition-colors hover:bg-amber-500 hover:text-slate-950"
            aria-label="Close create room menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="arsenal-scroll flex-1 space-y-5 overflow-y-auto p-6 text-xs">
          {/* Room Code to Share */}
          <div className="rounded-sm border border-amber-500/40 bg-amber-500/10 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-amber-300">Room Code (Send to Friends)</span>
              <button
                type="button"
                onClick={() => setRoomCode(makeRoomCode())}
                className="flex cursor-pointer items-center gap-1 rounded-sm border border-white/15 bg-black/35 px-2 py-1 text-[10px] font-semibold text-slate-200 transition-colors hover:bg-white/10"
              >
                <RefreshCw className="h-3 w-3" />
                New Code
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={cleanCode}
                maxLength={10}
                onChange={(e) =>
                  setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10))
                }
                aria-label="Room code"
                className="min-w-0 flex-1 rounded-sm border border-amber-400/50 bg-[#0b0f14] px-3 py-2 font-mono-nums text-lg font-extrabold tracking-widest text-white outline-none focus:border-amber-300"
              />
              <button
                type="button"
                onClick={handleCopyCode}
                className="flex cursor-pointer items-center gap-1.5 rounded-sm bg-amber-500 px-3.5 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCode ? 'Copied!' : 'Copy Code'}
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex cursor-pointer items-center gap-1.5 rounded-sm border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
                {copiedLink ? 'Link Copied!' : 'Invite Link'}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-amber-100/80">
              Your friend can paste this code into the Online menu and click <span className="font-bold text-white">JOIN</span>, or open the Invite Link.
            </p>
          </div>

          {/* Match Mode */}
          <div>
            <div className="mb-2 font-semibold text-white">Game Mode</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMatchType('pvp')}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-sm border py-2.5 font-bold transition-colors ${
                  !isSurvival
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30'
                }`}
              >
                <Crosshair className="h-4 w-4" />
                PvP Teams
              </button>
              <button
                type="button"
                onClick={() => setMatchType('survival')}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-sm border py-2.5 font-bold transition-colors ${
                  isSurvival
                    ? 'border-lime-400 bg-lime-500/20 text-lime-300'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30'
                }`}
              >
                <Skull className="h-4 w-4" />
                Survival vs Zombies
              </button>
            </div>
          </div>

          {/* Match Time */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 font-semibold text-white">
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              Match Time
            </div>
            {isSurvival ? (
              <div className="rounded-sm border border-lime-400/25 bg-lime-500/10 px-3.5 py-2.5 text-lime-200">
                <span className="font-bold text-lime-300">Endless Waves:</span> Survive as long as your squad stays alive. Time counts upward each wave.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {MATCH_DURATION_OPTIONS.map((opt) => {
                  const active = durationSec === opt.sec;
                  return (
                    <button
                      key={opt.sec}
                      type="button"
                      onClick={() => setDurationSec(opt.sec)}
                      className={`cursor-pointer rounded-sm border py-2 font-mono-nums font-bold transition-colors ${
                        active
                          ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Starting Team */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 font-semibold text-white">
              <Users className="h-3.5 w-3.5 text-sky-400" />
              Your Starting Team
            </div>
            {isSurvival ? (
              <div className="rounded-sm border border-sky-400/30 bg-sky-500/10 px-3.5 py-2.5 font-semibold text-sky-200">
                Team Alpha (Survivors) — All players cooperate against the zombies.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPreferredTeam('alpha')}
                  className={`cursor-pointer rounded-sm border py-2.5 text-center font-bold transition-colors ${
                    preferredTeam === 'alpha'
                      ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30'
                  }`}
                >
                  <div>Team Alpha</div>
                  <div className="mt-0.5 text-[10px] font-normal text-slate-400">Blue Side</div>
                </button>
                <button
                  type="button"
                  onClick={() => setPreferredTeam('bravo')}
                  className={`cursor-pointer rounded-sm border py-2.5 text-center font-bold transition-colors ${
                    preferredTeam === 'bravo'
                      ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30'
                  }`}
                >
                  <div>Team Bravo</div>
                  <div className="mt-0.5 text-[10px] font-normal text-slate-400">Red Side</div>
                </button>
                <button
                  type="button"
                  onClick={() => setPreferredTeam('auto')}
                  className={`cursor-pointer rounded-sm border py-2.5 text-center font-bold transition-colors ${
                    preferredTeam === 'auto'
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30'
                  }`}
                >
                  <div>Auto</div>
                  <div className="mt-0.5 text-[10px] font-normal text-slate-400">Balanced</div>
                </button>
              </div>
            )}
          </div>

          {/* Team Size (PvP only) */}
          {!isSurvival && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-white">Team Size</span>
                <span className="font-mono-nums text-amber-400">
                  {getTeamSize(format) * 2} max players
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {TEAM_FORMATS.map((f) => {
                  const active = format === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFormat(f.id)}
                      className={`cursor-pointer rounded-sm border py-2 text-center transition-colors ${
                        active
                          ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      <div className="font-display text-lg font-bold leading-none">
                        {f.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Fill empty slots toggle */}
          {!isSurvival && (
            <label className="flex cursor-pointer items-center justify-between rounded-sm border border-white/10 bg-white/[0.03] px-3.5 py-2.5 select-none">
              <span className="font-medium text-slate-200">Fill empty spots with bots</span>
              <input
                type="checkbox"
                checked={fillBots}
                onChange={(e) => setFillBots(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-amber-500"
              />
            </label>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-white/10 bg-[#0b0f14] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-sm border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              onCreate({
                matchType,
                format,
                durationSec,
                preferredTeam: isSurvival ? 'alpha' : preferredTeam,
                fillBots,
                roomCode: cleanCode.length >= 4 ? cleanCode : makeRoomCode(),
              })
            }
            className={`flex cursor-pointer items-center gap-2 rounded-sm px-5 py-2 text-xs font-bold text-slate-950 transition-colors ${
              isSurvival
                ? 'bg-lime-400 hover:bg-lime-300'
                : 'bg-amber-500 hover:bg-amber-400'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            {isSurvival ? 'Create Zombie Room' : 'Create & Start Room'}
          </button>
        </div>
      </div>
    </div>
  );
}
