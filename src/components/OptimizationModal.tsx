import { X } from 'lucide-react';
import { applyPreset, getDefaultSettings } from '../game/settings';
import type {
  CloudQuality,
  LightingBudget,
  OptimizationPreset,
  OptimizationSettings,
  Ps2FilterMode,
  ShadowQuality,
  TouchControlsMode,
} from '../game/types';

interface OptimizationModalProps {
  settings: OptimizationSettings;
  onChange: (next: OptimizationSettings) => void;
  onClose: () => void;
}

const PRESETS: { id: Exclude<OptimizationPreset, 'custom'>; label: string }[] = [
  { id: 'ps2_atmospheric', label: 'PS2 Atmospheric' },
  { id: 'ps2_standard', label: 'PS2 Standard' },
  { id: 'ps2_low', label: 'PS2 Low-End' },
  { id: 'oppo_a92', label: 'Oppo A92 (60 FPS)' },
];

const PS2_FILTER_OPTIONS: { id: Ps2FilterMode; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'light', label: 'Light' },
  { id: 'full', label: 'Full' },
];

const CLOUD_QUALITY_OPTIONS: { id: CloudQuality; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
];

const SHADOW_OPTIONS: { id: ShadowQuality; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
];

const LIGHTING_OPTIONS: { id: LightingBudget; label: string }[] = [
  { id: 'minimal', label: 'Minimal' },
  { id: 'balanced', label: 'Standard' },
  { id: 'atmospheric', label: 'Full' },
];

const TOUCH_OPTIONS: { id: TouchControlsMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'on', label: 'Always On' },
  { id: 'off', label: 'Off' },
];

export function OptimizationModal({
  settings,
  onChange,
  onClose,
}: OptimizationModalProps) {
  const updateField = <K extends keyof OptimizationSettings>(
    key: K,
    value: OptimizationSettings[K],
  ) => {
    onChange({
      ...settings,
      preset: 'custom',
      [key]: value,
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 7, 10, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="opt-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-[#0f1217] border border-[#323842] p-4 sm:p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#252a32] pb-3 mb-4">
          <div>
            <h2
              id="opt-modal-title"
              className="font-display text-xl sm:text-2xl font-bold tracking-wide text-[#ece7de]"
            >
              PS2 Optimization &amp; Mobile Settings
            </h2>
            <p className="text-xs text-[#9d988e] mt-0.5">
              Tune PS2 vertex jitter, atmospheric shadows, motion blur, and Oppo A92 / mobile presets.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close optimization settings"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center border border-[#2d333c] hover:border-[#ff3b74] text-[#c8c3b8] hover:text-[#ece7de] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* PS2 Hardware Profiles */}
        <div className="mb-4">
          <span className="block text-xs uppercase tracking-wider text-[#9d988e] mb-2">
            Hardware &amp; Atmosphere Profile
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PRESETS.map((p) => {
              const active = settings.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-preset={p.id}
                  onClick={() => onChange(applyPreset(settings, p.id))}
                  className={`min-h-[42px] px-2.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#e02458] text-[#fff4f7] border-[#ff7aa2] font-semibold'
                      : 'bg-[#151920] text-[#d4cfc5] border-[#2d333c] hover:border-[#707885]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Performance & Visual Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 mb-4">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-render-scale" className="text-[#d4cfc5]">
                PS2 Render Resolution
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {Math.round(settings.renderScale * 100)}%
              </span>
            </div>
            <input
              id="opt-render-scale"
              type="range"
              min={0.35}
              max={1.0}
              step={0.05}
              value={settings.renderScale}
              onChange={(e) =>
                updateField('renderScale', parseFloat(e.target.value))
              }
              className="w-full ps2-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-vertex-jitter" className="text-[#d4cfc5]">
                PS2 Vertex Jitter
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {Math.round(settings.vertexJitter * 100)}%
              </span>
            </div>
            <input
              id="opt-vertex-jitter"
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={settings.vertexJitter}
              onChange={(e) =>
                updateField('vertexJitter', parseFloat(e.target.value))
              }
              className="w-full ps2-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-motion-blur" className="text-[#d4cfc5]">
                Motion Blur Intensity
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {Math.round(settings.motionBlur * 100)}%
              </span>
            </div>
            <input
              id="opt-motion-blur"
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={settings.motionBlur}
              onChange={(e) =>
                updateField('motionBlur', parseFloat(e.target.value))
              }
              className="w-full ps2-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-screen-shake" className="text-[#d4cfc5]">
                Dynamic Screen Shake
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {Math.round(settings.screenShake * 100)}%
              </span>
            </div>
            <input
              id="opt-screen-shake"
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={settings.screenShake}
              onChange={(e) =>
                updateField('screenShake', parseFloat(e.target.value))
              }
              className="w-full ps2-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-draw-distance" className="text-[#d4cfc5]">
                Draw Distance
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {Math.round(settings.drawDistance)}m
              </span>
            </div>
            <input
              id="opt-draw-distance"
              type="range"
              min={40}
              max={100}
              step={2}
              value={settings.drawDistance}
              onChange={(e) =>
                updateField('drawDistance', parseFloat(e.target.value))
              }
              className="w-full ps2-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-fog-density" className="text-[#d4cfc5]">
                Atmospheric Fog Density
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {(settings.fogDensity * 100).toFixed(1)}%
              </span>
            </div>
            <input
              id="opt-fog-density"
              type="range"
              min={0.012}
              max={0.06}
              step={0.002}
              value={settings.fogDensity}
              onChange={(e) =>
                updateField('fogDensity', parseFloat(e.target.value))
              }
              className="w-full ps2-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-fov" className="text-[#d4cfc5]">
                Camera Field of View (FOV)
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {Math.round(settings.fov)}°
              </span>
            </div>
            <input
              id="opt-fov"
              type="range"
              min={50}
              max={110}
              step={1}
              value={settings.fov}
              onChange={(e) => updateField('fov', parseFloat(e.target.value))}
              className="w-full ps2-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-mouse-sens" className="text-[#d4cfc5]">
                Look Sensitivity
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {settings.mouseSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              id="opt-mouse-sens"
              type="range"
              min={0.3}
              max={2.5}
              step={0.1}
              value={settings.mouseSensitivity}
              onChange={(e) =>
                updateField('mouseSensitivity', parseFloat(e.target.value))
              }
              className="w-full ps2-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-time-of-day" className="text-[#d4cfc5]">
                Time of Day
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {String(Math.floor(settings.timeOfDay) % 24).padStart(2, '0')}:
                {String(Math.floor((settings.timeOfDay % 1) * 60)).padStart(2, '0')}
              </span>
            </div>
            <input
              id="opt-time-of-day"
              type="range"
              min={0}
              max={23.75}
              step={0.25}
              value={settings.timeOfDay}
              onChange={(e) =>
                onChange({ ...settings, timeOfDay: parseFloat(e.target.value) })
              }
              className="w-full ps2-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-cycle-speed" className="text-[#d4cfc5]">
                Day-Night Cycle Speed
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {settings.dayNightSpeed === 0
                  ? 'Paused'
                  : `${settings.dayNightSpeed.toFixed(1)}x`}
              </span>
            </div>
            <input
              id="opt-cycle-speed"
              type="range"
              min={0}
              max={8}
              step={0.5}
              value={settings.dayNightSpeed}
              onChange={(e) =>
                onChange({ ...settings, dayNightSpeed: parseFloat(e.target.value) })
              }
              className="w-full ps2-slider"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="opt-master-volume" className="text-[#d4cfc5]">
                Master Audio Volume
              </label>
              <span className="font-mono-tabular text-[#ff477e]">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
            <input
              id="opt-master-volume"
              type="range"
              min={0}
              max={1.0}
              step={0.02}
              value={settings.masterVolume}
              onChange={(e) =>
                onChange({ ...settings, masterVolume: parseFloat(e.target.value) })
              }
              className="w-full ps2-slider"
            />
          </div>
        </div>

        {/* Quality & Mobile Controls Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 border-t border-[#252a32] pt-3.5 mb-4">
          <div>
            <span className="block text-xs uppercase tracking-wider text-[#9d988e] mb-2">
              PS2 Filter
            </span>
            <div className="grid grid-cols-3 gap-1">
              {PS2_FILTER_OPTIONS.map((opt) => {
                const active = settings.ps2Filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-ps2-filter={opt.id}
                    onClick={() => updateField('ps2Filter', opt.id)}
                    className={`min-h-[40px] py-1.5 text-xs border cursor-pointer ${
                      active
                        ? 'bg-[#e02458] text-[#fff4f7] border-[#ff7aa2] font-semibold'
                        : 'bg-[#151920] text-[#c8c3b8] border-[#2d333c] hover:border-[#6e7785]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs uppercase tracking-wider text-[#9d988e] mb-2">
              Volumetric Clouds
            </span>
            <div className="grid grid-cols-3 gap-1">
              {CLOUD_QUALITY_OPTIONS.map((opt) => {
                const active = settings.cloudQuality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-cloud-quality={opt.id}
                    onClick={() => updateField('cloudQuality', opt.id)}
                    className={`min-h-[40px] py-1.5 text-xs border cursor-pointer ${
                      active
                        ? 'bg-[#e02458] text-[#fff4f7] border-[#ff7aa2] font-semibold'
                        : 'bg-[#151920] text-[#c8c3b8] border-[#2d333c] hover:border-[#6e7785]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs uppercase tracking-wider text-[#9d988e] mb-2">
              Shadow Quality
            </span>
            <div className="grid grid-cols-4 gap-1">
              {SHADOW_OPTIONS.map((opt) => {
                const active = settings.shadowQuality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('shadowQuality', opt.id)}
                    className={`min-h-[40px] py-1.5 text-xs border cursor-pointer ${
                      active
                        ? 'bg-[#e02458] text-[#fff4f7] border-[#ff7aa2] font-semibold'
                        : 'bg-[#151920] text-[#c8c3b8] border-[#2d333c] hover:border-[#6e7785]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs uppercase tracking-wider text-[#9d988e] mb-2">
              Atmosphere &amp; Ash
            </span>
            <div className="grid grid-cols-3 gap-1">
              {LIGHTING_OPTIONS.map((opt) => {
                const active = settings.lightingBudget === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('lightingBudget', opt.id)}
                    className={`min-h-[40px] py-1.5 text-xs border cursor-pointer ${
                      active
                        ? 'bg-[#e02458] text-[#fff4f7] border-[#ff7aa2] font-semibold'
                        : 'bg-[#151920] text-[#c8c3b8] border-[#2d333c] hover:border-[#6e7785]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs uppercase tracking-wider text-[#9d988e] mb-2">
              Mobile Touch Controls
            </span>
            <div className="grid grid-cols-3 gap-1">
              {TOUCH_OPTIONS.map((opt) => {
                const active = settings.touchControls === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChange({ ...settings, touchControls: opt.id })
                    }
                    className={`min-h-[40px] py-1.5 text-xs border cursor-pointer ${
                      active
                        ? 'bg-[#e02458] text-[#fff4f7] border-[#ff7aa2] font-semibold'
                        : 'bg-[#151920] text-[#c8c3b8] border-[#2d333c] hover:border-[#6e7785]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#252a32] pt-3">
          <label className="flex items-center gap-2.5 text-xs text-[#d4cfc5] cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={settings.muted}
              onChange={(e) =>
                onChange({ ...settings, muted: e.target.checked })
              }
              className="accent-[#e02458] w-4 h-4"
            />
            <span>Mute Ambient Drone &amp; Foley Audio</span>
          </label>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onChange(getDefaultSettings())}
              className="min-h-[44px] px-4 py-2 bg-[#151920] hover:bg-[#1d222b] text-[#c8c3b8] border border-[#2d333c] text-xs font-medium cursor-pointer"
            >
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 bg-[#e02458] hover:bg-[#ff3b74] text-[#fff4f7] font-display font-bold text-sm uppercase tracking-wider cursor-pointer"
            >
              Apply &amp; Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
