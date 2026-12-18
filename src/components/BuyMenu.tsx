import { useMemo, useState } from 'react';
import { X, Check, Lock } from 'lucide-react';
import { GameMode, WeaponCategory, WeaponDef } from '../game/types';
import { WEAPON_CATEGORIES, WEAPONS } from '../game/weapons';

interface BuyMenuProps {
  mode: GameMode;
  money: number;
  activeWeaponId: string;
  loadout: { primaryId: string; secondaryId: string; specialId: string };
  onEquip: (weaponId: string) => void;
  onClose: () => void;
}

function statPct(val: number, max: number): number {
  return Math.max(6, Math.min(100, Math.round((val / max) * 100)));
}

export function BuyMenu({
  mode,
  money,
  activeWeaponId,
  loadout,
  onEquip,
  onClose,
}: BuyMenuProps) {
  const [category, setCategory] = useState<WeaponCategory | 'all'>('all');
  const [hovered, setHovered] = useState<WeaponDef | null>(null);

  const filtered = useMemo(() => {
    if (category === 'all') return WEAPONS;
    return WEAPONS.filter((w) => w.category === category);
  }, [category]);

  const preview =
    hovered ??
    WEAPONS.find((w) => w.id === activeWeaponId) ??
    WEAPONS[12];

  const isOwned = (w: WeaponDef) =>
    mode === 'arsenal' ||
    loadout.primaryId === w.id ||
    loadout.secondaryId === w.id ||
    loadout.specialId === w.id;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090c11]/86 p-4 md:p-6">
      <div className="flex h-full max-h-[680px] w-full max-w-[1160px] flex-col overflow-hidden rounded-sm border border-white/15 bg-[#10151c] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-baseline gap-4">
            <h2 className="font-display text-3xl font-bold tracking-wide text-white">
              Arsenal
            </h2>
            <span className="text-xs text-slate-400">
              31 Weapons · Click any weapon to equip
            </span>
          </div>
          <div className="flex items-center gap-5">
            <div className="font-mono-nums text-lg font-bold text-emerald-400">
              {mode === 'arsenal' ? 'All Unlocked' : `$${money.toLocaleString()}`}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm border border-white/15 bg-white/5 text-slate-200 transition-colors hover:bg-amber-500 hover:text-slate-950"
              aria-label="Close Arsenal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-[#0c1016] px-5 py-2.5">
          {WEAPON_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded-sm px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Content Split: 30-Weapon Grid + Stat Inspector */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="arsenal-scroll grid flex-1 grid-cols-2 gap-2 overflow-y-auto p-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {filtered.map((w, idx) => {
              const equipped = w.id === activeWeaponId;
              const owned = isOwned(w);
              const canAfford = owned || money >= w.price;
              const hex = `#${w.primaryColor.toString(16).padStart(6, '0')}`;
              const acc = `#${w.accentColor.toString(16).padStart(6, '0')}`;

              return (
                <button
                  key={w.id}
                  type="button"
                  onMouseEnter={() => setHovered(w)}
                  onFocus={() => setHovered(w)}
                  onClick={() => {
                    onEquip(w.id);
                    onClose();
                  }}
                  disabled={!canAfford}
                  className={`group flex cursor-pointer flex-col justify-between rounded-sm border p-3 text-left transition-colors ${
                    equipped
                      ? 'border-amber-500 bg-amber-500/15'
                      : canAfford
                      ? 'border-white/10 bg-white/[0.03] hover:border-amber-400/60 hover:bg-white/[0.08]'
                      : 'cursor-not-allowed border-white/5 bg-white/[0.01] opacity-45'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-mono-nums text-[10px] text-slate-500">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {equipped ? (
                      <Check className="h-3.5 w-3.5 text-amber-400" />
                    ) : !canAfford ? (
                      <Lock className="h-3 w-3 text-slate-500" />
                    ) : null}
                  </div>

                  {/* Clean silhouette color swatch */}
                  <div className="my-2.5 flex h-10 items-center justify-center rounded-sm bg-[#0b0f14] px-2">
                    <div className="flex w-full items-center justify-center gap-0.5">
                      <span
                        className="h-3 rounded-[1px]"
                        style={{
                          width: `${Math.min(62, Math.max(22, w.bodyLength * 85))}%`,
                          backgroundColor: hex,
                          border: '1px solid rgba(255,255,255,0.18)',
                        }}
                      />
                      <span
                        className="h-1.5 rounded-[1px]"
                        style={{
                          width: `${Math.min(34, Math.max(8, w.barrelLength * 42))}%`,
                          backgroundColor: acc,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="truncate text-sm font-semibold text-white">
                      {w.name}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">{w.categoryLabel}</span>
                      <span
                        className={`font-mono-nums font-medium ${
                          mode === 'arsenal' || owned
                            ? 'text-emerald-400'
                            : canAfford
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {mode === 'arsenal'
                          ? 'Free'
                          : owned
                          ? 'Owned'
                          : `$${w.price}`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Stat Inspector */}
          <div className="flex w-full shrink-0 flex-col justify-between border-t border-white/10 bg-[#0b0f14] p-5 lg:w-72 lg:border-l lg:border-t-0">
            <div>
              <div className="text-xs text-amber-400">{preview.categoryLabel}</div>
              <div className="font-display text-3xl font-bold leading-tight text-white">
                {preview.name}
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                <span>{preview.fireMode === 'melee' ? 'Melee' : preview.fireMode === 'auto' ? 'Full-Auto' : preview.fireMode === 'burst' ? '3-Round Burst' : 'Semi-Auto'}</span>
                {preview.suppressed ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Suppressed</span>
                  </>
                ) : null}
                {preview.scopeFov ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Scoped</span>
                  </>
                ) : null}
              </div>

              <div className="mt-5 space-y-3 text-xs">
                <StatRow
                  label="Damage"
                  value={`${preview.damage}${preview.pellets ? ` ×${preview.pellets}` : ''}`}
                  pct={statPct(preview.damage * (preview.pellets ?? 1), 160)}
                  color="bg-amber-500"
                />
                <StatRow
                  label="Fire Rate"
                  value={`${preview.rpm} RPM`}
                  pct={statPct(preview.rpm, 900)}
                  color="bg-sky-400"
                />
                <StatRow
                  label="Armor Pen."
                  value={`${Math.round(preview.armorPen * 100)}%`}
                  pct={Math.round(preview.armorPen * 100)}
                  color="bg-emerald-400"
                />
                <StatRow
                  label="Mobility"
                  value={`${Math.round(preview.moveSpeed * 100)}%`}
                  pct={statPct(preview.moveSpeed, 1.25)}
                  color="bg-slate-200"
                />
                <StatRow
                  label="Magazine"
                  value={preview.fireMode === 'melee' ? '∞' : `${preview.magSize} / ${preview.reserveAmmo}`}
                  pct={preview.fireMode === 'melee' ? 100 : statPct(preview.magSize, 150)}
                  color="bg-amber-400/80"
                />
              </div>
            </div>

            <div className="mt-5 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => {
                  onEquip(preview.id);
                  onClose();
                }}
                className="w-full cursor-pointer rounded-sm bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
              >
                Equip {preview.shortName}
              </button>
              <div className="mt-2.5 text-center text-[11px] text-slate-500">
                Press B or Esc to return to combat
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatRow({
  label,
  value,
  pct,
  color,
}: {
  label: string;
  value: string;
  pct: number;
  color: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono-nums font-semibold text-white">{value}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-[1px] bg-white/10">
        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
