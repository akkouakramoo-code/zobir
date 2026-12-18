import { Shield, Heart, Crosshair, List, Settings } from 'lucide-react';
import { GameSnapshot } from '../game/types';
import { Radar } from './Radar';

interface HudProps {
  snap: GameSnapshot;
  onOpenArsenal: () => void;
  onOpenScoreboard: () => void;
  onOpenSettings: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function Hud({
  snap,
  onOpenArsenal,
  onOpenScoreboard,
  onOpenSettings,
}: HudProps) {
  const gap = Math.round(4 + snap.crosshairSpread * 380);
  const showSniperScope = snap.scoped && snap.scopeType === 'sniper';
  const showAugScope = snap.scoped && snap.scopeType === 'aug';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none">
      {/* Damage vignette */}
      {snap.damageFlash > 0.02 && (
        <div
          className="fixed inset-0"
          style={{
            background: `radial-gradient(circle at center, transparent 42%, rgba(220, 38, 38, ${
              snap.damageFlash * 0.58
            }) 100%)`,
          }}
        />
      )}

      {/* Heal pickup vignette */}
      {snap.healFlash > 0.02 && (
        <div
          className="fixed inset-0"
          style={{
            background: `radial-gradient(circle at center, transparent 48%, rgba(16, 185, 129, ${
              snap.healFlash * 0.42
            }) 100%)`,
          }}
        />
      )}

      {/* Map border warning when pressed against perimeter */}
      {snap.borderWarning && (
        <div className="fixed left-1/2 top-20 -translate-x-1/2 rounded-sm border border-amber-500/50 bg-[#0b0f14]/88 px-3.5 py-1 font-display text-sm font-bold tracking-wider text-amber-400">
          MAP BORDER — TURN BACK
        </div>
      )}

      {/* Wall-Slide edge indicator */}
      {snap.wallSliding && (
        <div
          className="fixed top-1/2 -translate-y-1/2 flex flex-col gap-3 text-amber-400"
          style={{
            left: snap.wallSlideSide === -1 ? '18px' : undefined,
            right: snap.wallSlideSide === 1 ? '18px' : undefined,
          }}
        >
          <div className="h-28 w-1 rounded-full bg-amber-400/80" />
          <div className="font-display text-sm font-bold tracking-wider">
            WALL SLIDE
          </div>
        </div>
      )}

      {/* Sniper Scope */}
      {showSniperScope && (
        <div className="fixed inset-0 z-20 flex items-center justify-center">
          <div
            className="fixed inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 0%, transparent 34%, rgba(5,7,10,0.98) 36%, rgba(5,7,10,1) 100%)',
            }}
          />
          <div className="relative h-[72vh] w-[72vh] rounded-full border-2 border-slate-500/60">
            <div className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-black/90" />
            <div className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-black/90" />
            <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500" />
          </div>
        </div>
      )}

      {showAugScope && (
        <div className="fixed inset-0 z-20 flex items-center justify-center">
          <div className="h-6 w-6 rounded-full border-2 border-emerald-400/80" />
          <div className="absolute h-1.5 w-1.5 rounded-full bg-emerald-400" />
        </div>
      )}

      {/* Dynamic Crosshair */}
      {!showSniperScope && !showAugScope && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div
            className="absolute left-1/2 top-1/2 h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              backgroundColor:
                snap.hitMarker > 0.1
                  ? snap.hitHeadshot
                    ? '#fbbf24'
                    : '#ef4444'
                  : '#f8fafc',
            }}
          />
          <div
            className="absolute left-1/2 h-2.5 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]"
            style={{ bottom: `${gap}px` }}
          />
          <div
            className="absolute left-1/2 h-2.5 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]"
            style={{ top: `${gap}px` }}
          />
          <div
            className="absolute top-1/2 h-[2px] w-2.5 -translate-y-1/2 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]"
            style={{ right: `${gap}px` }}
          />
          <div
            className="absolute top-1/2 h-[2px] w-2.5 -translate-y-1/2 bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]"
            style={{ left: `${gap}px` }}
          />

          {snap.hitMarker > 0.05 && (
            <div
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{ opacity: snap.hitMarker }}
            >
              {[45, 135, 225, 315].map((deg) => (
                <div
                  key={deg}
                  className="absolute left-1/2 top-1/2 h-2.5 w-[2px]"
                  style={{
                    backgroundColor: snap.hitHeadshot ? '#fbbf24' : '#ef4444',
                    transform: `translate(-50%, -50%) rotate(${deg}deg) translateY(-12px)`,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Top-Left Live FPS Counter & Killfeed */}
      <div className="fixed left-4 top-4 flex flex-col gap-1.5">
        {snap.graphics.showFps && (
          <div className="flex items-center gap-2 self-start rounded-sm border border-white/12 bg-[#0b0f14]/82 px-2.5 py-1 font-mono-nums text-xs">
            <span
              className={`font-bold ${
                snap.fps >= 90
                  ? 'text-emerald-400'
                  : snap.fps >= 45
                  ? 'text-amber-400'
                  : 'text-rose-400'
              }`}
            >
              {snap.fps} FPS
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-300">{snap.frameMs.toFixed(1)} ms</span>
            {snap.graphics.fpsLimit === 'unlimited' && (
              <>
                <span className="text-slate-600">·</span>
                <span className="text-[10px] text-amber-400">UNLIM</span>
              </>
            )}
          </div>
        )}
        {snap.killFeed.map((entry) => (
          <div
            key={entry.id}
            className="flex items-center gap-2 rounded-sm border border-white/10 bg-[#0b0f14]/82 px-2.5 py-1 text-xs"
          >
            <span
              className={
                entry.killerTeam === 'alpha'
                  ? 'font-semibold text-sky-400'
                  : 'font-semibold text-rose-400'
              }
            >
              {entry.killer}
            </span>
            <span className="font-mono-nums text-[10px] text-slate-400">
              [{entry.weapon}]
            </span>
            {entry.headshot && <Crosshair className="h-3 w-3 text-amber-400" />}
            <span className="text-slate-200">{entry.victim}</span>
            {entry.wallSlideKill && (
              <span className="text-[10px] font-semibold text-amber-400">
                Wall
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Top-Center Match Status Bar (Survival Waves OR PvP 5:00 Timer) */}
      <div className="fixed left-1/2 top-3 -translate-x-1/2">
        {snap.matchType === 'survival' ? (
          <div className="flex items-center gap-4 rounded-sm border border-lime-400/35 bg-[#0b0f14]/88 px-5 py-1.5">
            <div className="text-center min-w-[46px]">
              <div className="text-[10px] font-semibold text-lime-400">Wave</div>
              <div className="font-display font-mono-nums text-2xl font-extrabold leading-none text-white">
                {snap.wave}
              </div>
            </div>

            <div className="h-7 w-px bg-white/15" />

            <div className="text-center min-w-[104px]">
              <div className="font-display font-mono-nums text-2xl font-extrabold leading-none text-amber-400">
                {snap.zombieWavePause > 0
                  ? `NEXT ${snap.zombieWavePause}s`
                  : `${snap.zombiesRemaining} LEFT`}
              </div>
              <div className="text-[10px] text-slate-400 font-mono-nums uppercase">
                {snap.playStyle === 'online'
                  ? `${snap.realPlayerCount} Real · ${snap.roomCode ?? 'Online'}`
                  : `Solo · ${formatTime(snap.matchTimeLeft)}`}
              </div>
            </div>

            <div className="h-7 w-px bg-white/15" />

            <div className="text-center min-w-[46px]">
              <div className="text-[10px] font-semibold text-emerald-400">Kills</div>
              <div className="font-display font-mono-nums text-2xl font-bold leading-none text-white">
                {snap.alphaKills}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-4 rounded-sm border border-white/14 bg-[#0b0f14]/86 px-5 py-1.5">
            <div className="text-center min-w-[38px]">
              <div className="text-[10px] text-sky-400 font-medium">Alpha</div>
              <div className="font-display font-mono-nums text-2xl font-bold leading-none text-white">
                {snap.alphaKills}
              </div>
            </div>

            <div className="h-7 w-px bg-white/15" />

            <div className="text-center min-w-[96px]">
              <div
                className={`font-display font-mono-nums text-2xl font-extrabold leading-none ${
                  snap.matchTimeLeft <= 30 ? 'text-rose-400' : 'text-amber-400'
                }`}
              >
                {formatTime(snap.matchTimeLeft)}
              </div>
              <div className="text-[10px] text-slate-400 font-mono-nums uppercase">
                {snap.playStyle === 'online'
                  ? `${snap.teamFormat} · ${snap.realPlayerCount} Real · ${snap.roomCode ?? ''}`
                  : `${snap.teamFormat} · Solo`}
              </div>
            </div>

            <div className="h-7 w-px bg-white/15" />

            <div className="text-center min-w-[38px]">
              <div className="text-[10px] text-rose-400 font-medium">Bravo</div>
              <div className="font-display font-mono-nums text-2xl font-bold leading-none text-white">
                {snap.bravoKills}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Top-Right Tactical Radar */}
      <div className="fixed right-4 top-4">
        <Radar {...snap.radar} />
      </div>

      {/* Center Kill Banner */}
      {snap.killBanner && (
        <div
          className="fixed left-1/2 top-[22%] -translate-x-1/2 text-center"
          style={{ opacity: Math.min(1, snap.killBanner.timer * 1.4) }}
        >
          <div className="font-display text-3xl font-extrabold tracking-wider text-amber-400 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
            {snap.killBanner.text}
          </div>
          <div className="font-mono-nums text-xs font-semibold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            {snap.killBanner.sub}
          </div>
        </div>
      )}

      {/* Heal Toast */}
      {snap.healBanner && (
        <div
          className="fixed left-1/2 bottom-24 -translate-x-1/2 rounded-sm border border-emerald-400/40 bg-[#0b0f14]/85 px-3 py-1 font-mono-nums text-xs font-bold text-emerald-400"
          style={{ opacity: Math.min(1, snap.healBanner.timer * 1.5) }}
        >
          {snap.healBanner.text}
        </div>
      )}

      {/* Bottom-Left Health, Armor & Movement */}
      <div className="fixed bottom-4 left-4 flex flex-col gap-2">
        <div className="flex items-center gap-3 rounded-sm border border-white/12 bg-[#0b0f14]/82 px-3 py-1.5 text-xs">
          <span
            className={`font-display font-bold tracking-wider ${
              snap.wallSliding
                ? 'text-amber-400'
                : snap.sprinting
                ? 'text-emerald-400'
                : !snap.grounded
                ? 'text-sky-400'
                : 'text-slate-200'
            }`}
          >
            {snap.wallSliding
              ? 'WALL SLIDE'
              : snap.sprinting
              ? 'SPRINT'
              : snap.crouching
              ? 'CROUCH'
              : !snap.grounded
              ? 'AIRBORNE'
              : 'READY'}
          </span>
          <span className="h-3 w-px bg-white/15" />
          <span className="font-mono-nums text-[11px] text-slate-300">
            Jump {snap.jumpsLeft}/2
          </span>
          <span className="h-3 w-px bg-white/15" />
          <span className="font-mono-nums text-[11px] text-amber-400">
            Kills {snap.kills}
          </span>
        </div>

        <div className="flex items-center gap-4 rounded-sm border border-white/12 bg-[#0b0f14]/82 px-4 py-2">
          <div className="flex items-center gap-2">
            <Heart
              className={`h-4 w-4 ${
                snap.health <= 30 ? 'text-rose-500' : 'text-emerald-400'
              }`}
            />
            <span
              className={`font-display font-mono-nums text-3xl font-bold leading-none ${
                snap.health <= 30 ? 'text-rose-400' : 'text-white'
              }`}
            >
              {snap.health}
            </span>
          </div>
          <div className="h-6 w-px bg-white/15" />
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-sky-400" />
            <span className="font-display font-mono-nums text-2xl font-bold leading-none text-slate-200">
              {snap.armor}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom-Right Weapon, Ammo & Quick Controls */}
      <div className="fixed bottom-4 right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="pointer-events-auto flex cursor-pointer items-center gap-1 rounded-sm border border-white/20 bg-[#0b0f14]/82 px-2.5 py-1 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/15"
            aria-label="Open FPS & Graphics Settings"
          >
            <Settings className="h-3.5 w-3.5" />
            FPS
          </button>
          <button
            type="button"
            onClick={onOpenScoreboard}
            className="pointer-events-auto flex cursor-pointer items-center gap-1.5 rounded-sm border border-white/20 bg-[#0b0f14]/82 px-3 py-1 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/15"
          >
            <List className="h-3.5 w-3.5" />
            Kills
          </button>
          <button
            type="button"
            onClick={onOpenArsenal}
            className="pointer-events-auto cursor-pointer rounded-sm border border-amber-500/40 bg-[#0b0f14]/82 px-3 py-1 text-xs font-semibold text-amber-400 transition-colors hover:bg-amber-500 hover:text-slate-950"
          >
            Arsenal (31) · B
          </button>
        </div>

        <div className="flex items-center gap-4 rounded-sm border border-white/12 bg-[#0b0f14]/82 px-4 py-2">
          <div className="text-right">
            <div className="font-display text-lg font-bold leading-tight text-white">
              {snap.activeWeapon.name}
            </div>
            <div className="text-[11px] text-emerald-400">
              {snap.activeWeapon.categoryLabel}
            </div>
          </div>

          <div className="h-8 w-px bg-white/15" />

          <div className="text-right">
            {snap.activeWeapon.fireMode === 'melee' ? (
              <div className="font-display text-3xl font-bold leading-none text-slate-200">
                ∞
              </div>
            ) : (
              <div className="flex items-baseline gap-1">
                <span
                  className={`font-display font-mono-nums text-4xl font-bold leading-none ${
                    snap.ammo === 0 ? 'text-rose-400' : 'text-white'
                  }`}
                >
                  {snap.ammo}
                </span>
                <span className="font-mono-nums text-sm text-slate-400">
                  / {snap.reserve}
                </span>
              </div>
            )}
            {snap.reloading && (
              <div className="mt-1 h-1 w-20 overflow-hidden rounded-[1px] bg-white/15">
                <div
                  className="h-full bg-amber-400"
                  style={{ width: `${Math.round(snap.reloadProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom-center keybind strip */}
      <div className="fixed bottom-4 left-1/2 hidden -translate-x-1/2 items-center gap-3 rounded-sm bg-[#0b0f14]/70 px-3.5 py-1 text-[11px] text-slate-300/90 xl:flex">
        <span>WASD Move</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>Shift Sprint</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>Space ×2 Jump / Wall</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>R Spin Reload</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>RMB Scope</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>B Arsenal</span>
      </div>
    </div>
  );
}
