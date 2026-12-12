import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pause,
  Play,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import type {
  DirectorCameraKeyframe,
  DirectorEasing,
  DirectorScene,
  DirectorTrackId,
} from '../types';

interface BottomTimelineSheetProps {
  scene: DirectorScene;
  t: number;
  playing: boolean;
  loop: boolean;
  speedMultiplier: number;
  selectedTrack: DirectorTrackId;
  selectedItemId: string | null;
  onSelectTrack: (track: DirectorTrackId) => void;
  onSelectItem: (id: string | null) => void;
  onScrub: (nextT: number) => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onStepFrame: (dir: -1 | 1) => void;
  onSetSpeed: (speed: number) => void;
  onAddCameraKey: () => void;
  onUpdateCameraKey: (id: string, patch: Partial<DirectorCameraKeyframe>) => void;
  onUpdateCameraFromFreeCam: (id: string) => void;
  onDeleteCameraKey: (id: string) => void;
  onClearCameraKeys: () => void;
  onApplyCameraPreset?: (keyId: string, preset: 'hero' | 'wide' | 'sketch' | 'eye' | 'low') => void;
  onUpdateSceneDrift?: (drift: { enabled: boolean; amp: number; speed: number }) => void;
  expanded?: boolean;
  onToggleExpanded?: () => void;
  onHeightChange?: (px: number) => void;
  renderExtraTrackInspector?: () => React.ReactNode;
}

const SPEED_OPTIONS = [0.25, 0.5, 1.0, 1.5] as const;
const EASING_OPTIONS: DirectorEasing[] = ['linear', 'easeIn', 'easeOut', 'easeInOut'];

const TRACK_TABS: { id: DirectorTrackId; label: string }[] = [
  { id: 'camera', label: 'Cam' },
  { id: 'characterActions', label: 'Cast / Pose' },
  { id: 'lights', label: 'Look' },
  { id: 'timeOfDay', label: 'Time' },
  { id: 'weather', label: 'Wx' },
  { id: 'subtitles', label: 'Subs' },
  { id: 'letterbox', label: 'Bars' },
  { id: 'fade', label: 'Fade' },
  { id: 'soundCues', label: 'SFX' },
];

export function BottomTimelineSheet({
  scene,
  t,
  playing,
  loop,
  speedMultiplier,
  selectedTrack,
  selectedItemId,
  onSelectTrack,
  onSelectItem,
  onScrub,
  onTogglePlay,
  onToggleLoop,
  onStepFrame,
  onSetSpeed,
  onAddCameraKey,
  onUpdateCameraKey,
  onUpdateCameraFromFreeCam,
  onDeleteCameraKey,
  onClearCameraKeys,
  onApplyCameraPreset,
  onUpdateSceneDrift,
  expanded: controlledExpanded,
  onToggleExpanded,
  onHeightChange,
  renderExtraTrackInspector,
}: BottomTimelineSheetProps) {
  const [internalExpanded, setInternalExpanded] = useState(true);
  const expanded = controlledExpanded ?? internalExpanded;
  const toggleExpanded = onToggleExpanded ?? (() => setInternalExpanded((v) => !v));
  const sheetRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el || !onHeightChange) return;
    const notify = () => onHeightChange(el.offsetHeight);
    notify();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(notify);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, [expanded, selectedTrack, selectedItemId, onHeightChange]);

  const selectedCamKey =
    selectedTrack === 'camera'
      ? scene.tracks.camera.find((k) => k.id === selectedItemId) ??
        scene.tracks.camera[0] ??
        null
      : null;

  const trackMarkers = (() => {
    switch (selectedTrack) {
      case 'camera':
        return scene.tracks.camera.map((k) => ({ id: k.id, t: k.t, label: `FOV ${k.fov}` }));
      case 'subtitles':
        return scene.tracks.subtitles.map((s) => ({ id: s.id, t: s.start, label: s.speaker }));
      case 'timeOfDay':
        return scene.tracks.timeOfDay.map((k) => ({ id: k.id, t: k.t, label: `${k.timeOfDay.toFixed(1)}h` }));
      case 'weather':
        return scene.tracks.weather.map((k) => ({ id: k.id, t: k.t, label: k.lightning > 0 ? '⚡' : 'Wx' }));
      case 'letterbox':
        return scene.tracks.letterbox.map((k) => ({ id: k.id, t: k.t, label: `${Math.round(k.value * 100)}%` }));
      case 'fade':
        return scene.tracks.fade.map((k) => ({ id: k.id, t: k.t, label: `${Math.round(k.value * 100)}%` }));
      case 'soundCues':
        return scene.tracks.soundCues.map((c) => ({ id: c.id, t: c.t, label: c.type }));
      case 'characterActions':
        return scene.tracks.characterActions.map((a) => ({ id: a.id, t: a.t, label: a.label }));
      default:
        return [];
    }
  })();

  return (
    <section
      ref={sheetRef}
      aria-label="Director Timeline Bottom Sheet"
      data-testid="director-bottom-sheet"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#0b070a]/[0.97] border-t border-[#4a2033] text-[#ede5ea] rounded-t-2xl shadow-[0_-10px_35px_rgba(0,0,0,0.82)] pointer-events-auto"
      style={{
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
      }}
    >
      {/* Drag Handle & Transport Bar */}
      <div className="px-3 pt-1.5 pb-2 border-b border-[#2b1420]">
        <div className="w-10 h-1 bg-[#4a2033] rounded-full mx-auto mb-2" />

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {/* Primary Transport Buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="director-play-btn"
              aria-label={playing ? 'Pause timeline' : 'Play timeline'}
              onClick={onTogglePlay}
              className="min-h-[44px] min-w-[44px] px-3 flex items-center justify-center bg-[#e02458] hover:bg-[#ff366d] text-white font-semibold cursor-pointer"
            >
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
            <button
              type="button"
              aria-label="Step back one frame"
              onClick={() => onStepFrame(-1)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#180d13] hover:bg-[#2a1520] border border-[#3d1c2b] text-[#e5cfd7] cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="Step forward one frame"
              onClick={() => onStepFrame(1)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#180d13] hover:bg-[#2a1520] border border-[#3d1c2b] text-[#e5cfd7] cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label={loop ? 'Disable loop' : 'Enable loop'}
              onClick={onToggleLoop}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center border cursor-pointer ${
                loop
                  ? 'bg-[#2c121e] border-[#ff477e] text-[#ff84a8]'
                  : 'bg-[#180d13] border-[#3d1c2b] text-[#9b8a91]'
              }`}
            >
              <Repeat className="w-4 h-4" />
            </button>
          </div>

          {/* Timecode Readout */}
          <div className="font-mono-tabular text-xs sm:text-sm tracking-[0.08em] text-[#f3ebf0] px-1">
            <span className="text-[#ff5d8f] font-semibold">{t.toFixed(2)}s</span>
            <span className="text-[#78656d]"> / {scene.duration.toFixed(1)}s</span>
          </div>

          {/* Slow-Mo Speed Pills & Expand Toggle */}
          <div className="flex items-center gap-1">
            {SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                type="button"
                aria-label={`Set playback speed ${spd}x`}
                onClick={() => onSetSpeed(spd)}
                className={`min-h-[44px] px-2 font-mono-tabular text-xs border cursor-pointer ${
                  Math.abs(speedMultiplier - spd) < 0.01
                    ? 'bg-[#2c121e] border-[#ff477e] text-white'
                    : 'bg-[#150b10] border-[#351825] text-[#9e8c94]'
                }`}
              >
                {spd}x
              </button>
            ))}
            <button
              type="button"
              aria-label={expanded ? 'Collapse timeline drawer' : 'Expand timeline drawer'}
              onClick={toggleExpanded}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#180d13] border border-[#3d1c2b] text-[#e5cfd7] cursor-pointer"
            >
              {expanded ? <ChevronDown className="w-5 h-5" /> : <ChevronUp className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Scrubber + Keyframe Markers */}
        <div className="mt-2.5 relative px-1">
          <div className="relative h-4 mb-1">
            {trackMarkers.map((m) => {
              const pct = Math.max(0, Math.min(100, (m.t / Math.max(0.1, scene.duration)) * 100));
              const active = m.id === selectedItemId;
              return (
                <button
                  key={m.id}
                  type="button"
                  title={`${m.label} @ ${m.t.toFixed(2)}s`}
                  aria-label={`Select keyframe ${m.label} at ${m.t.toFixed(2)}s`}
                  onClick={() => {
                    onSelectItem(m.id);
                    onScrub(m.t);
                  }}
                  style={{ left: `${pct}%` }}
                  className={`absolute top-0 -translate-x-1/2 w-3.5 h-3.5 rotate-45 border cursor-pointer transition-transform ${
                    active
                      ? 'bg-[#ff477e] border-white scale-125 z-10'
                      : 'bg-[#94294a] border-[#f59cb7] hover:scale-110'
                  }`}
                />
              );
            })}
          </div>
          <input
            type="range"
            aria-label="Timeline scrubber"
            data-testid="director-timeline-scrubber"
            min={0}
            max={scene.duration}
            step={0.02}
            value={t}
            onChange={(e) => onScrub(parseFloat(e.target.value))}
            className="w-full h-8 accent-[#e02458] cursor-pointer"
          />
        </div>
      </div>

      {/* Expandable Multi-Track Selector & Active Track Inspector */}
      {expanded && (
        <div className="max-h-[25vh] sm:max-h-[34vh] overflow-y-auto px-3 pt-2 pb-1 space-y-2.5">
          {/* Track Selector Strip */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {TRACK_TABS.map((tab) => {
              const active = selectedTrack === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`director-track-${tab.id}`}
                  onClick={() => onSelectTrack(tab.id)}
                  className={`min-h-[44px] px-3 shrink-0 font-mono-tabular text-xs uppercase tracking-[0.12em] border cursor-pointer ${
                    active
                      ? 'bg-[#e02458] border-[#ff7aa2] text-white font-semibold'
                      : 'bg-[#170c12] border-[#3d1c2b] text-[#baa6af]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Camera Track Controls */}
          {selectedTrack === 'camera' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="director-add-cam-key"
                  onClick={onAddCameraKey}
                  className="min-h-[46px] px-4 flex items-center gap-2 bg-[#e02458] hover:bg-[#ff366d] text-white text-xs font-mono-tabular uppercase tracking-[0.14em] font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Cam Keyframe @ {t.toFixed(2)}s
                </button>
                {scene.tracks.camera.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearCameraKeys}
                    className="min-h-[44px] px-3 bg-[#1b0e14] border border-[#4a2033] text-xs font-mono-tabular text-[#d7bfc9] hover:text-white cursor-pointer"
                  >
                    Revert to Scripted Shots ({scene.tracks.camera.length} keys)
                  </button>
                )}
              </div>

              {scene.tracks.camera.length === 0 ? (
                <p className="text-xs text-[#a9949d] font-mono-tabular">
                  Using original scripted shots. Switch to Free Cam, fly into position, and tap &ldquo;Add Cam Keyframe&rdquo; to take full camera control.
                </p>
              ) : (
                selectedCamKey && (
                  <div className="p-2.5 bg-[#150b10] border border-[#3a1a29] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-mono-tabular text-[#ff7aa2]">
                        Key @ {selectedCamKey.t.toFixed(2)}s · ({selectedCamKey.px.toFixed(1)}, {selectedCamKey.py.toFixed(1)}, {selectedCamKey.pz.toFixed(1)})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateCameraFromFreeCam(selectedCamKey.id)}
                          className="min-h-[44px] px-3 bg-[#26111b] border border-[#612741] text-xs font-mono-tabular text-[#f0dde4] cursor-pointer"
                        >
                          Set to Current Cam
                        </button>
                        <button
                          type="button"
                          aria-label="Delete camera keyframe"
                          onClick={() => onDeleteCameraKey(selectedCamKey.id)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#281016] border border-[#722238] text-[#ff7d9d] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                        Cam X (m)
                        <input
                          type="number"
                          step={0.1}
                          value={selectedCamKey.px}
                          onChange={(e) =>
                            onUpdateCameraKey(selectedCamKey.id, { px: parseFloat(e.target.value) || 0 })
                          }
                          className="min-h-[38px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
                        />
                      </label>
                      <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                        Cam Y (m)
                        <input
                          type="number"
                          step={0.1}
                          value={selectedCamKey.py}
                          onChange={(e) =>
                            onUpdateCameraKey(selectedCamKey.id, { py: parseFloat(e.target.value) || 0 })
                          }
                          className="min-h-[38px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
                        />
                      </label>
                      <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                        Cam Z (m)
                        <input
                          type="number"
                          step={0.1}
                          value={selectedCamKey.pz}
                          onChange={(e) =>
                            onUpdateCameraKey(selectedCamKey.id, { pz: parseFloat(e.target.value) || 0 })
                          }
                          className="min-h-[38px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
                        />
                      </label>
                      <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                        Yaw ({((selectedCamKey.yaw * 180) / Math.PI).toFixed(0)}°)
                        <input
                          type="range"
                          min={-3.14}
                          max={3.14}
                          step={0.02}
                          value={selectedCamKey.yaw}
                          onChange={(e) =>
                            onUpdateCameraKey(selectedCamKey.id, { yaw: parseFloat(e.target.value) })
                          }
                          className="h-8 accent-[#e02458]"
                        />
                      </label>
                      <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                        Pitch ({((selectedCamKey.pitch * 180) / Math.PI).toFixed(0)}°)
                        <input
                          type="range"
                          min={-1.35}
                          max={1.35}
                          step={0.02}
                          value={selectedCamKey.pitch}
                          onChange={(e) =>
                            onUpdateCameraKey(selectedCamKey.id, { pitch: parseFloat(e.target.value) })
                          }
                          className="h-8 accent-[#e02458]"
                        />
                      </label>
                    </div>

                    {onApplyCameraPreset && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-mono-tabular text-[#9c8791] mr-1">
                          Framing:
                        </span>
                        {(
                          [
                            { id: 'hero', label: 'Preset 1 · Hero OTS' },
                            { id: 'wide', label: 'Preset 2 · Wide Overlook' },
                            { id: 'sketch', label: 'Sketch Angle' },
                            { id: 'eye', label: 'Eye Level' },
                            { id: 'low', label: 'Low Heroic' },
                          ] as const
                        ).map((fp) => (
                          <button
                            key={fp.id}
                            type="button"
                            onClick={() => onApplyCameraPreset(selectedCamKey.id, fp.id)}
                            className="min-h-[38px] px-2.5 bg-[#1d0f16] hover:bg-[#e02458] border border-[#431e2e] text-xs font-mono-tabular text-[#e5cfd7] cursor-pointer"
                          >
                            {fp.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <label className="flex flex-col gap-1 text-xs font-mono-tabular text-[#cbb9c1]">
                        <span>FOV: {selectedCamKey.fov.toFixed(0)}°</span>
                        <input
                          type="range"
                          min={25}
                          max={105}
                          step={1}
                          value={selectedCamKey.fov}
                          onChange={(e) =>
                            onUpdateCameraKey(selectedCamKey.id, {
                              fov: parseFloat(e.target.value),
                            })
                          }
                          className="h-7 accent-[#e02458]"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-mono-tabular text-[#cbb9c1]">
                        <span>Roll: {selectedCamKey.roll.toFixed(2)} rad</span>
                        <input
                          type="range"
                          min={-0.8}
                          max={0.8}
                          step={0.02}
                          value={selectedCamKey.roll}
                          onChange={(e) =>
                            onUpdateCameraKey(selectedCamKey.id, {
                              roll: parseFloat(e.target.value),
                            })
                          }
                          className="h-7 accent-[#e02458]"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-mono-tabular text-[#cbb9c1]">
                        <span>Shake: {selectedCamKey.shake.toFixed(3)}</span>
                        <input
                          type="range"
                          min={0}
                          max={0.12}
                          step={0.004}
                          value={selectedCamKey.shake}
                          onChange={(e) =>
                            onUpdateCameraKey(selectedCamKey.id, {
                              shake: parseFloat(e.target.value),
                            })
                          }
                          className="h-7 accent-[#e02458]"
                        />
                      </label>
                    </div>

                    {onUpdateSceneDrift && (
                      <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[#2c1520]">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSceneDrift({
                              enabled: !(scene.cameraDrift?.enabled ?? false),
                              amp: scene.cameraDrift?.amp ?? 0.045,
                              speed: scene.cameraDrift?.speed ?? 0.24,
                            })
                          }
                          className={`min-h-[38px] px-2.5 text-xs font-mono-tabular border cursor-pointer ${
                            scene.cameraDrift?.enabled
                              ? 'bg-[#2a1530] border-[#82baff] text-[#cbe4ff]'
                              : 'bg-[#1a0d13] border-[#431e2e] text-[#baa6af]'
                          }`}
                        >
                          Slow Drift: {scene.cameraDrift?.enabled ? 'ON' : 'OFF'}
                        </button>
                        {scene.cameraDrift?.enabled && (
                          <>
                            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex items-center gap-2">
                              Amp {(scene.cameraDrift.amp ?? 0.045).toFixed(3)}
                              <input
                                type="range"
                                min={0.01}
                                max={0.2}
                                step={0.005}
                                value={scene.cameraDrift.amp ?? 0.045}
                                onChange={(e) =>
                                  onUpdateSceneDrift({
                                    enabled: true,
                                    amp: parseFloat(e.target.value),
                                    speed: scene.cameraDrift?.speed ?? 0.24,
                                  })
                                }
                                className="h-7 w-24 accent-[#64b0ff]"
                              />
                            </label>
                            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex items-center gap-2">
                              Speed {(scene.cameraDrift.speed ?? 0.24).toFixed(2)}
                              <input
                                type="range"
                                min={0.05}
                                max={1.0}
                                step={0.02}
                                value={scene.cameraDrift.speed ?? 0.24}
                                onChange={(e) =>
                                  onUpdateSceneDrift({
                                    enabled: true,
                                    amp: scene.cameraDrift?.amp ?? 0.045,
                                    speed: parseFloat(e.target.value),
                                  })
                                }
                                className="h-7 w-24 accent-[#64b0ff]"
                              />
                            </label>
                          </>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-mono-tabular text-[#9c8791] mr-1">
                        Easing:
                      </span>
                      {EASING_OPTIONS.map((ez) => (
                        <button
                          key={ez}
                          type="button"
                          onClick={() => onUpdateCameraKey(selectedCamKey.id, { easing: ez })}
                          className={`min-h-[44px] px-2.5 text-xs font-mono-tabular border cursor-pointer ${
                            selectedCamKey.easing === ez
                              ? 'bg-[#e02458] border-[#ff8aad] text-white'
                              : 'bg-[#1d0f16] border-[#431e2e] text-[#c4b1b9]'
                          }`}
                        >
                          {ez}
                        </button>
                      ))}
                    </div>

                    <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                      Note for AI (prefix NEEDS: to add to DIRECTOR_TODO.md)
                      <input
                        type="text"
                        placeholder="NEEDS: slow zoom onto roof doorway"
                        value={selectedCamKey.note ?? ''}
                        onChange={(e) =>
                          onUpdateCameraKey(selectedCamKey.id, { note: e.target.value })
                        }
                        className="min-h-[40px] px-2.5 bg-[#0c0609] border border-[#4a2033] text-white"
                      />
                    </label>
                  </div>
                )
              )}
            </div>
          )}

          {selectedTrack !== 'camera' && renderExtraTrackInspector?.()}
        </div>
      )}
    </section>
  );
}
