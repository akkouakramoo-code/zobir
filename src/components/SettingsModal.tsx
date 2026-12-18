import { X, Zap, Gauge, Sliders, Maximize2, Minimize2 } from 'lucide-react';
import {
  BoostPreset,
  FpsLimit,
  GraphicsSettings,
  ShaderPreset,
} from '../game/types';

interface SettingsModalProps {
  graphics: GraphicsSettings;
  sensitivity: number;
  mouseSmoothing: number;
  isFullscreen: boolean;
  fps: number;
  frameMs: number;
  onChangeGraphics: (partial: Partial<GraphicsSettings>) => void;
  onApplyPreset: (preset: BoostPreset) => void;
  onChangeSensitivity: (sens: number) => void;
  onChangeMouseSmoothing: (smooth: number) => void;
  onToggleFullscreen: () => void;
  onClose: () => void;
}

const BOOST_PRESETS: { id: BoostPreset; label: string; desc: string }[] = [
  { id: 'mx940', label: '940MX 60 FPS', desc: '2GB VRAM tuned' },
  { id: 'ultra_boost', label: 'Ultra Boost', desc: 'Max FPS' },
  { id: 'balanced', label: 'Balanced', desc: 'Fast & sharp' },
  { id: 'realistic', label: 'Realistic', desc: 'Golden shader' },
  { id: 'cinema', label: 'Cinema', desc: 'Dusk reflections' },
];

const FPS_LIMITS: { id: FpsLimit; label: string }[] = [
  { id: 'unlimited', label: 'Unlimited' },
  { id: 240, label: '240' },
  { id: 144, label: '144' },
  { id: 120, label: '120' },
  { id: 60, label: '60' },
];

const SHADERS: { id: ShaderPreset; label: string }[] = [
  { id: 'golden', label: 'Golden Hour' },
  { id: 'daylight', label: 'Crisp Daylight' },
  { id: 'dusk', label: 'Tactical Dusk' },
  { id: 'flat', label: 'Fast (Off)' },
];

export function SettingsModal({
  graphics,
  sensitivity,
  mouseSmoothing,
  isFullscreen,
  fps,
  frameMs,
  onChangeGraphics,
  onApplyPreset,
  onChangeSensitivity,
  onChangeMouseSmoothing,
  onToggleFullscreen,
  onClose,
}: SettingsModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090c11]/82 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-sm border border-white/15 bg-[#10151c] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0b0f14] px-6 py-4">
          <div className="flex items-center gap-3">
            <Sliders className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-3xl font-bold leading-none text-white">
                Video, FPS Boost & Controls
              </h2>
              <div className="mt-1 font-mono-nums text-xs text-emerald-400">
                Live: {fps} FPS · {frameMs.toFixed(1)} ms
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-sm border border-white/15 bg-white/5 text-slate-200 hover:bg-amber-500 hover:text-slate-950"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="arsenal-scroll flex-1 space-y-5 overflow-y-auto p-6 text-xs">
          {/* Quick FPS Boost Presets */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 font-semibold text-white">
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              FPS Boost & Realism Presets
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {BOOST_PRESETS.map((p) => {
                const active = graphics.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onApplyPreset(p.id)}
                    className={`cursor-pointer rounded-sm border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-500/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/30'
                    }`}
                  >
                    <div className="font-bold">{p.label}</div>
                    <div className="mt-0.5 text-[10px] text-slate-400">
                      {p.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* FPS Cap (Unlimited default!) */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 font-semibold text-white">
              <Gauge className="h-3.5 w-3.5 text-emerald-400" />
              FPS Limit
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {FPS_LIMITS.map((l) => (
                <button
                  key={String(l.id)}
                  type="button"
                  onClick={() => onChangeGraphics({ fpsLimit: l.id })}
                  className={`cursor-pointer rounded-sm border py-2 font-mono-nums font-semibold transition-colors ${
                    graphics.fpsLimit === l.id
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Realistic Atmospheric Sky Shader */}
          <div>
            <div className="mb-2 font-semibold text-white">
              Realistic Sky & Lighting Shader
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {SHADERS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChangeGraphics({ shader: s.id })}
                  className={`cursor-pointer rounded-sm border py-2 font-semibold transition-colors ${
                    graphics.shader === s.id
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Shadows */}
          <div>
            <div className="mb-2 font-semibold text-white">Shadow Quality</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['off', 'fast', 'soft'] as const).map((sh) => (
                <button
                  key={sh}
                  type="button"
                  onClick={() => onChangeGraphics({ shadows: sh })}
                  className={`cursor-pointer rounded-sm border py-2 capitalize font-semibold transition-colors ${
                    graphics.shadows === sh
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
                  }`}
                >
                  {sh === 'off' ? 'Off (FPS Boost)' : sh}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-slate-300">Render Scale (FPS Boost)</span>
                <span className="font-mono-nums font-bold text-amber-400">
                  {Math.round(graphics.renderScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.5}
                step={0.05}
                value={graphics.renderScale}
                onChange={(e) =>
                  onChangeGraphics({ renderScale: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-slate-300">Mouse Sensitivity</span>
                <span className="font-mono-nums font-bold text-amber-400">
                  {(sensitivity * 1000).toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0.0006}
                max={0.008}
                step={0.0002}
                value={sensitivity}
                onChange={(e) => onChangeSensitivity(parseFloat(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-slate-300">Field of View (FOV)</span>
                <span className="font-mono-nums font-bold text-amber-400">
                  {graphics.fov}°
                </span>
              </div>
              <input
                type="range"
                min={65}
                max={110}
                step={1}
                value={graphics.fov}
                onChange={(e) =>
                  onChangeGraphics({ fov: parseInt(e.target.value, 10) })
                }
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-slate-300">Shader Exposure</span>
                <span className="font-mono-nums font-bold text-amber-400">
                  {graphics.exposure.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.4}
                step={0.02}
                value={graphics.exposure}
                onChange={(e) =>
                  onChangeGraphics({ exposure: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-500"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-slate-300">Smooth Mouse Movement</span>
                <span className="font-mono-nums font-bold text-emerald-400">
                  {Math.round(mouseSmoothing * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={mouseSmoothing}
                onChange={(e) => onChangeMouseSmoothing(parseFloat(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-slate-300">Display Mode</span>
                <span className="font-mono-nums font-bold text-sky-400">
                  {isFullscreen ? 'Fullscreen' : 'Windowed'}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-sm border border-white/20 bg-white/5 px-3 py-1.5 font-semibold text-white transition-colors hover:bg-amber-500 hover:text-slate-950"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    Switch to Windowed
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    Switch to Fullscreen
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <ToggleRow
              label="FPS Counter"
              checked={graphics.showFps}
              onToggle={() => onChangeGraphics({ showFps: !graphics.showFps })}
            />
            <ToggleRow
              label="Bullet Tracers"
              checked={graphics.tracers}
              onToggle={() => onChangeGraphics({ tracers: !graphics.tracers })}
            />
            <ToggleRow
              label="Bullet Decals"
              checked={graphics.bulletDecals}
              onToggle={() =>
                onChangeGraphics({ bulletDecals: !graphics.bulletDecals })
              }
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#0b0f14] px-6 py-3">
          <span className="text-[11px] text-slate-400">
            Settings save automatically · Press O anytime
          </span>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-sm bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`flex cursor-pointer items-center justify-between rounded-sm border px-3 py-2 font-semibold transition-colors ${
        checked
          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
          : 'border-white/10 bg-white/[0.03] text-slate-400'
      }`}
    >
      <span>{label}</span>
      <span className="font-mono-nums text-[10px]">
        {checked ? 'ON' : 'OFF'}
      </span>
    </button>
  );
}
