import { useState } from 'react';
import { X, Trophy, Copy, Check } from 'lucide-react';
import { MatchType, ScoreboardEntry, TeamFormat, TeamId } from '../game/types';

interface ScoreboardProps {
  alphaKills: number;
  bravoKills: number;
  matchTimeLeft: number;
  teamFormat: TeamFormat;
  matchType?: MatchType;
  wave?: number;
  roomCode: string | null;
  playStyle: 'online' | 'solo';
  entries: ScoreboardEntry[];
  winner?: TeamId | 'draw' | null;
  onClose?: () => void;
  onRematch?: () => void;
  onMenu?: () => void;
  isEndScreen?: boolean;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function Scoreboard({
  alphaKills,
  bravoKills,
  matchTimeLeft,
  teamFormat,
  matchType = 'pvp',
  wave = 1,
  roomCode,
  playStyle,
  entries,
  winner,
  onClose,
  onRematch,
  onMenu,
  isEndScreen,
}: ScoreboardProps) {
  const [copied, setCopied] = useState(false);
  const isSurvival = matchType === 'survival';
  const alpha = entries.filter((e) => e.team === 'alpha');
  const bravo = entries.filter((e) => e.team === 'bravo');

  const copyRoomCode = () => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090c11]/82 p-4">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-sm border border-white/15 bg-[#10151c] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0b0f14] px-6 py-4">
          <div className="flex items-center gap-3">
            {isEndScreen && <Trophy className="h-6 w-6 text-amber-400" />}
            <div>
              <h2 className="font-display text-3xl font-extrabold leading-none text-white">
                {isSurvival
                  ? isEndScreen
                    ? `OVERRUN ON WAVE ${wave}`
                    : `SURVIVAL · WAVE ${wave}`
                  : isEndScreen
                  ? winner === 'alpha'
                    ? 'TEAM ALPHA WINS'
                    : winner === 'bravo'
                    ? 'TEAM BRAVO WINS'
                    : 'MATCH DRAW'
                  : 'SCOREBOARD'}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono-nums">
                <span className="uppercase">{isSurvival ? 'ZOMBIES' : teamFormat}</span>
                <span aria-hidden="true">·</span>
                <span>{playStyle === 'online' ? `Room ${roomCode ?? ''}` : 'Solo'}</span>
                {playStyle === 'online' && roomCode && (
                  <button
                    type="button"
                    onClick={copyRoomCode}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-sm border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 transition-colors hover:bg-amber-500 hover:text-slate-950"
                    title="Copy room code"
                  >
                    {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                )}
                <span aria-hidden="true">·</span>
                <span className="text-amber-400">
                  {isSurvival ? `${formatTime(matchTimeLeft)} survived` : formatTime(matchTimeLeft)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-5">
            {isSurvival ? (
              <div className="text-right font-mono-nums">
                <div className="text-[10px] text-lime-400 font-semibold">ZOMBIES KILLED</div>
                <div className="font-display text-3xl font-extrabold leading-none text-white">
                  {alphaKills}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 font-display text-3xl font-extrabold font-mono-nums">
                <span className="text-sky-400">{alphaKills}</span>
                <span className="text-slate-600">:</span>
                <span className="text-rose-400">{bravoKills}</span>
              </div>
            )}
            {!isEndScreen && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm border border-white/15 bg-white/5 text-slate-200 transition-colors hover:bg-amber-500 hover:text-slate-950"
                aria-label="Close scoreboard"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Team Kill Table(s) */}
        <div
          className={`arsenal-scroll grid flex-1 gap-4 overflow-y-auto p-5 ${
            isSurvival ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
          }`}
        >
          <TeamTable title={isSurvival ? 'Survivors' : 'Team Alpha'} accent="sky" rows={alpha} />
          {!isSurvival && <TeamTable title="Team Bravo" accent="rose" rows={bravo} />}
        </div>

        {/* Footer actions on Match End */}
        {isEndScreen && (
          <div className="flex items-center justify-end gap-3 border-t border-white/10 bg-[#0b0f14] px-6 py-4">
            {onMenu && (
              <button
                type="button"
                onClick={onMenu}
                className="cursor-pointer rounded-sm border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                Back to Lobby
              </button>
            )}
            {onRematch && (
              <button
                type="button"
                onClick={onRematch}
                className="cursor-pointer rounded-sm bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
              >
                {isSurvival ? 'Play Again (Wave 1)' : 'Play Again (5:00)'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TeamTable({
  title,
  accent,
  rows,
}: {
  title: string;
  accent: 'sky' | 'rose';
  rows: ScoreboardEntry[];
}) {
  return (
    <div className="rounded-sm border border-white/10 bg-[#0b0f14]">
      <div
        className={`flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-sm font-bold ${
          accent === 'sky' ? 'text-sky-400' : 'text-rose-400'
        }`}
      >
        <span className="font-display text-xl tracking-wide">{title}</span>
        <span className="font-mono-nums text-xs text-slate-400">
          {rows.length} {rows.length === 1 ? 'Player' : 'Players'}
        </span>
      </div>
      <table className="w-full text-left text-xs">
        <thead className="border-b border-white/5 text-[10px] text-slate-500">
          <tr>
            <th className="px-4 py-2 font-medium">Player</th>
            <th className="px-2 py-2 text-right font-medium">K</th>
            <th className="px-2 py-2 text-right font-medium">D</th>
            <th className="px-2 py-2 text-right font-medium">HS</th>
            <th className="px-4 py-2 text-right font-medium">Score</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5 font-mono-nums">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                Waiting for players
              </td>
            </tr>
          ) : (
            rows.map((p) => (
              <tr
                key={p.id}
                className={
                  p.isSelf ? 'bg-amber-500/12 text-amber-300' : 'text-slate-200'
                }
              >
                <td className="px-4 py-2 font-sans font-semibold">
                  <span className="truncate">{p.name}</span>
                  {p.isBot ? (
                    <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                      BOT
                    </span>
                  ) : p.isSelf ? (
                    <span className="ml-1.5 text-[10px] font-bold text-amber-400">
                      YOU
                    </span>
                  ) : (
                    <span className="ml-1.5 text-[10px] font-bold text-emerald-400">
                      REAL
                    </span>
                  )}
                </td>
                <td className="px-2 py-2 text-right font-bold text-white">
                  {p.kills}
                </td>
                <td className="px-2 py-2 text-right text-slate-400">{p.deaths}</td>
                <td className="px-2 py-2 text-right text-amber-400/90">
                  {p.headshots}
                </td>
                <td className="px-4 py-2 text-right text-slate-300">
                  {p.score}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
