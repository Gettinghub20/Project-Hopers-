import { Plus, Sun, Trash2, Volume2, Zap } from 'lucide-react';
import type { IkEndEffectorId } from '../directorActors';
import type { FreeCamPose } from '../freeCamPhysics';
import type {
  DirectorAnyBoneName,
  DirectorScalarKeyframe,
  DirectorScene,
  DirectorSceneLightsConfig,
  DirectorScenePostFxConfig,
  DirectorSoundCue,
  DirectorSoundCueType,
  DirectorSubtitleDef,
  DirectorTimeOfDayKeyframe,
  DirectorTrackId,
  DirectorWeatherKeyframe,
} from '../types';
import { CharacterPoseInspector } from './CharacterPoseInspector';

interface TrackInspectorsProps {
  scene: DirectorScene;
  t: number;
  currentCamPose: FreeCamPose;
  selectedTrack: DirectorTrackId;
  selectedItemId: string | null;
  selectedBone: DirectorAnyBoneName;
  poseModeEnabled: boolean;
  showLayoutGuides: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSelectBone: (bone: DirectorAnyBoneName) => void;
  onTogglePoseMode: () => void;
  onToggleLayoutGuides: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSelectItem: (id: string | null) => void;
  onCommitScene: (updater: (prev: DirectorScene) => DirectorScene, pushUndo?: boolean) => void;
  onAuditionSound: (cue: DirectorSoundCueType) => void;
  getEffectorWorldPosition?: (characterId: string, effector: IkEndEffectorId) => [number, number, number] | null;
}

const SPEAKER_PRESETS = [
  'ELIAS VEGA',
  'PILOT',
  'WARDEN',
  'TALLY',
  'CONTROL (RADIO)',
] as const;

const SOUND_CUE_TYPES: { type: DirectorSoundCueType; label: string }[] = [
  { type: 'radio_squelch', label: 'Radio Squelch' },
  { type: 'cabin_hit', label: 'Cabin Hit' },
  { type: 'deck_impact', label: 'Deck Impact' },
  { type: 'pack_thud', label: 'Pack Thud' },
  { type: 'muffled_grunt', label: 'Muffled Shout' },
  { type: 'sack_scrape', label: 'Sack Scrape' },
  { type: 'zip_tie_snap', label: 'Zip-Tie Snap' },
  { type: 'thunder', label: 'Thunder' },
];

export function TrackInspectors({
  scene,
  t,
  currentCamPose,
  selectedTrack,
  selectedItemId,
  selectedBone,
  poseModeEnabled,
  showLayoutGuides,
  canUndo,
  canRedo,
  onSelectBone,
  onTogglePoseMode,
  onToggleLayoutGuides,
  onUndo,
  onRedo,
  onSelectItem,
  onCommitScene,
  onAuditionSound,
  getEffectorWorldPosition,
}: TrackInspectorsProps) {
  if (selectedTrack === 'subtitles') {
    const subs = scene.tracks.subtitles;
    const active =
      subs.find((s) => s.id === selectedItemId) ??
      subs.find((s) => t >= s.start && t <= s.end) ??
      subs[0] ??
      null;

    const addSub = () => {
      const id = `sub_${Date.now().toString(36)}`;
      const item: DirectorSubtitleDef = {
        id,
        start: Math.round(t * 100) / 100,
        end: Math.min(scene.duration, Math.round((t + 3.5) * 100) / 100),
        speaker: 'ELIAS VEGA',
        text: '“New dialogue line.”',
      };
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          subtitles: [...prev.tracks.subtitles, item].sort((a, b) => a.start - b.start),
        },
      }));
      onSelectItem(id);
    };

    const patchSub = (id: string, patch: Partial<DirectorSubtitleDef>) => {
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          subtitles: prev.tracks.subtitles
            .map((s) => (s.id === id ? { ...s, ...patch } : s))
            .sort((a, b) => a.start - b.start),
        },
      }));
    };

    const delSub = (id: string) => {
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          subtitles: prev.tracks.subtitles.filter((s) => s.id !== id),
        },
      }));
      onSelectItem(null);
    };

    return (
      <div className="space-y-2.5" data-testid="inspector-subtitles">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="director-add-subtitle"
            onClick={addSub}
            className="min-h-[44px] px-3.5 flex items-center gap-1.5 bg-[#e02458] text-white text-xs font-mono-tabular uppercase font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Subtitle @ {t.toFixed(2)}s
          </button>
        </div>
        {active && (
          <div className="p-2.5 bg-[#150b10] border border-[#3a1a29] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {SPEAKER_PRESETS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => patchSub(active.id, { speaker: sp })}
                    className={`min-h-[38px] px-2 text-[11px] font-mono-tabular border cursor-pointer ${
                      active.speaker === sp
                        ? 'bg-[#e02458] border-[#ff8aad] text-white'
                        : 'bg-[#1c0f16] border-[#431e2e] text-[#cbb7c0]'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label="Delete subtitle"
                onClick={() => delSub(active.id)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#281016] border border-[#722238] text-[#ff7d9d] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                Speaker
                <input
                  type="text"
                  value={active.speaker}
                  onChange={(e) => patchSub(active.id, { speaker: e.target.value })}
                  className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
                />
              </label>
              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                Start (s)
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={scene.duration}
                  value={active.start}
                  onChange={(e) =>
                    patchSub(active.id, {
                      start: Math.max(0, Math.min(scene.duration, parseFloat(e.target.value) || 0)),
                    })
                  }
                  className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
                />
              </label>
              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                End (s)
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={scene.duration}
                  value={active.end}
                  onChange={(e) =>
                    patchSub(active.id, {
                      end: Math.max(active.start + 0.2, Math.min(scene.duration, parseFloat(e.target.value) || 0)),
                    })
                  }
                  className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
                />
              </label>
            </div>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Line
              <textarea
                rows={2}
                value={active.text}
                onChange={(e) => patchSub(active.id, { text: e.target.value })}
                className="w-full p-2 bg-[#0c0609] border border-[#4a2033] text-white text-sm"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Note for AI (prefix NEEDS: for DIRECTOR_TODO.md)
              <input
                type="text"
                placeholder="NEEDS: echoey radio filter on this line"
                value={active.note ?? ''}
                onChange={(e) => patchSub(active.id, { note: e.target.value })}
                className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              />
            </label>
          </div>
        )}
      </div>
    );
  }

  if (selectedTrack === 'timeOfDay') {
    const keys = scene.tracks.timeOfDay;
    const active = keys.find((k) => k.id === selectedItemId) ?? keys[0] ?? null;
    const addTod = () => {
      const id = `tod_${Date.now().toString(36)}`;
      const k: DirectorTimeOfDayKeyframe = {
        id,
        t: Math.round(t * 100) / 100,
        timeOfDay: 5.0,
      };
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          timeOfDay: [...prev.tracks.timeOfDay, k].sort((a, b) => a.t - b.t),
        },
      }));
      onSelectItem(id);
    };
    const patchTod = (id: string, patch: Partial<DirectorTimeOfDayKeyframe>) => {
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          timeOfDay: prev.tracks.timeOfDay
            .map((k) => (k.id === id ? { ...k, ...patch } : k))
            .sort((a, b) => a.t - b.t),
        },
      }));
    };
    const delTod = (id: string) => {
      if (keys.length <= 1) return;
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          timeOfDay: prev.tracks.timeOfDay.filter((k) => k.id !== id),
        },
      }));
      onSelectItem(null);
    };
    return (
      <div className="space-y-2.5" data-testid="inspector-timeofday">
        <button
          type="button"
          onClick={addTod}
          className="min-h-[44px] px-3.5 flex items-center gap-1.5 bg-[#e02458] text-white text-xs font-mono-tabular uppercase font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Time Key @ {t.toFixed(2)}s
        </button>
        {active && (
          <div className="p-2.5 bg-[#150b10] border border-[#3a1a29] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono-tabular text-[#ff7aa2]">
                {active.t.toFixed(2)}s · Hour {active.timeOfDay.toFixed(2)}h
              </span>
              {keys.length > 1 && (
                <button
                  type="button"
                  aria-label="Delete time key"
                  onClick={() => delTod(active.id)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#281016] border border-[#722238] text-[#ff7d9d] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <input
              type="range"
              min={0}
              max={23.95}
              step={0.05}
              value={active.timeOfDay}
              onChange={(e) => patchTod(active.id, { timeOfDay: parseFloat(e.target.value) })}
              className="w-full h-8 accent-[#e02458]"
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Dawn 05:00', h: 5.0 },
                { label: 'Afternoon 15:30', h: 15.5 },
                { label: 'Dusk 19:00', h: 19.0 },
                { label: 'Midnight 00:00', h: 0.0 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => patchTod(active.id, { timeOfDay: p.h })}
                  className="min-h-[40px] px-2.5 text-xs font-mono-tabular bg-[#1d0f16] border border-[#431e2e] text-[#dfd1d8] cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Note for AI (prefix NEEDS: for DIRECTOR_TODO.md)
              <input
                type="text"
                placeholder="NEEDS: golden sun shafts at dawn transition"
                value={active.note ?? ''}
                onChange={(e) => patchTod(active.id, { note: e.target.value })}
                className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              />
            </label>
          </div>
        )}
      </div>
    );
  }

  if (selectedTrack === 'weather') {
    const keys = scene.tracks.weather;
    const active = keys.find((k) => k.id === selectedItemId) ?? keys[0] ?? null;
    const addWx = () => {
      const id = `wx_${Date.now().toString(36)}`;
      const k: DirectorWeatherKeyframe = {
        id,
        t: Math.round(t * 100) / 100,
        cloudFullness: 0.65,
        rainIntensity: 0.45,
        lightning: 0,
      };
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          weather: [...prev.tracks.weather, k].sort((a, b) => a.t - b.t),
        },
      }));
      onSelectItem(id);
    };
    const patchWx = (id: string, patch: Partial<DirectorWeatherKeyframe>) => {
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          weather: prev.tracks.weather
            .map((k) => (k.id === id ? { ...k, ...patch } : k))
            .sort((a, b) => a.t - b.t),
        },
      }));
    };
    const delWx = (id: string) => {
      if (keys.length <= 1) return;
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          weather: prev.tracks.weather.filter((k) => k.id !== id),
        },
      }));
      onSelectItem(null);
    };
    return (
      <div className="space-y-2.5" data-testid="inspector-weather">
        <button
          type="button"
          onClick={addWx}
          className="min-h-[44px] px-3.5 flex items-center gap-1.5 bg-[#e02458] text-white text-xs font-mono-tabular uppercase font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Weather Key @ {t.toFixed(2)}s
        </button>
        {active && (
          <div className="p-2.5 bg-[#150b10] border border-[#3a1a29] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono-tabular text-[#ff7aa2]">
                Wx @ {active.t.toFixed(2)}s
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    patchWx(active.id, { lightning: active.lightning > 0.1 ? 0 : 1 });
                    if (active.lightning <= 0.1) onAuditionSound('thunder');
                  }}
                  className={`min-h-[44px] px-3 flex items-center gap-1 text-xs font-mono-tabular border cursor-pointer ${
                    active.lightning > 0.1
                      ? 'bg-[#e02458] border-[#ff8aad] text-white'
                      : 'bg-[#1d0f16] border-[#431e2e] text-[#dfd1d8]'
                  }`}
                >
                  <Zap className="w-4 h-4" /> Lightning {active.lightning > 0.1 ? 'ON' : 'OFF'}
                </button>
                {keys.length > 1 && (
                  <button
                    type="button"
                    aria-label="Delete weather key"
                    onClick={() => delWx(active.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#281016] border border-[#722238] text-[#ff7d9d] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                Cloud Cover: {Math.round(active.cloudFullness * 100)}%
                <input
                  type="range"
                  min={0}
                  max={0.98}
                  step={0.02}
                  value={active.cloudFullness}
                  onChange={(e) =>
                    patchWx(active.id, { cloudFullness: parseFloat(e.target.value) })
                  }
                  className="h-7 accent-[#e02458]"
                />
              </label>
              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                Rain Intensity: {Math.round(active.rainIntensity * 100)}%
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={active.rainIntensity}
                  onChange={(e) =>
                    patchWx(active.id, { rainIntensity: parseFloat(e.target.value) })
                  }
                  className="h-7 accent-[#e02458]"
                />
              </label>
            </div>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Note for AI (prefix NEEDS: for DIRECTOR_TODO.md)
              <input
                type="text"
                placeholder="NEEDS: lightning bolt streak in northern sky"
                value={active.note ?? ''}
                onChange={(e) => patchWx(active.id, { note: e.target.value })}
                className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              />
            </label>
          </div>
        )}
      </div>
    );
  }

  if (selectedTrack === 'letterbox' || selectedTrack === 'fade') {
    const isBars = selectedTrack === 'letterbox';
    const keys = isBars ? scene.tracks.letterbox : scene.tracks.fade;
    const active = keys.find((k) => k.id === selectedItemId) ?? keys[0] ?? null;

    const addScalar = () => {
      const id = `${isBars ? 'lb' : 'fade'}_${Date.now().toString(36)}`;
      const item: DirectorScalarKeyframe = {
        id,
        t: Math.round(t * 100) / 100,
        value: isBars ? 1 : 0.8,
      };
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          [selectedTrack]: [...(isBars ? prev.tracks.letterbox : prev.tracks.fade), item].sort(
            (a, b) => a.t - b.t,
          ),
        },
      }));
      onSelectItem(id);
    };

    const patchScalar = (id: string, value: number) => {
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          [selectedTrack]: (isBars ? prev.tracks.letterbox : prev.tracks.fade).map((k) =>
            k.id === id ? { ...k, value } : k,
          ),
        },
      }));
    };

    const delScalar = (id: string) => {
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          [selectedTrack]: (isBars ? prev.tracks.letterbox : prev.tracks.fade).filter(
            (k) => k.id !== id,
          ),
        },
      }));
      onSelectItem(null);
    };

    const clearScalar = () => {
      onCommitScene((prev) => ({
        ...prev,
        tracks: { ...prev.tracks, [selectedTrack]: [] },
      }));
      onSelectItem(null);
    };

    return (
      <div className="space-y-2.5" data-testid={`inspector-${selectedTrack}`}>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={addScalar}
            className="min-h-[44px] px-3.5 flex items-center gap-1.5 bg-[#e02458] text-white text-xs font-mono-tabular uppercase font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add {isBars ? 'Letterbox' : 'Fade'} Key @ {t.toFixed(2)}s
          </button>
          {keys.length > 0 && (
            <button
              type="button"
              onClick={clearScalar}
              className="min-h-[44px] px-3 bg-[#1b0e14] border border-[#4a2033] text-xs font-mono-tabular text-[#d7bfc9] cursor-pointer"
            >
              Revert to Default Curve
            </button>
          )}
        </div>
        {active ? (
          <div className="p-2.5 bg-[#150b10] border border-[#3a1a29] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono-tabular text-[#ff7aa2]">
                {isBars ? 'Letterbox' : 'Black Fade'} @ {active.t.toFixed(2)}s:{' '}
                {Math.round(active.value * 100)}%
              </span>
              <button
                type="button"
                aria-label="Delete keyframe"
                onClick={() => delScalar(active.id)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#281016] border border-[#722238] text-[#ff7d9d] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={active.value}
              onChange={(e) => patchScalar(active.id, parseFloat(e.target.value))}
              className="w-full h-8 accent-[#e02458]"
            />
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Note for AI (prefix NEEDS: for DIRECTOR_TODO.md)
              <input
                type="text"
                placeholder="NEEDS: smooth film burn on fade out"
                value={active.note ?? ''}
                onChange={(e) => {
                  onCommitScene((prev) => ({
                    ...prev,
                    tracks: {
                      ...prev.tracks,
                      [selectedTrack]: (isBars ? prev.tracks.letterbox : prev.tracks.fade).map(
                        (k) => (k.id === active.id ? { ...k, note: e.target.value } : k),
                      ),
                    },
                  }));
                }}
                className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              />
            </label>
          </div>
        ) : (
          <p className="text-xs font-mono-tabular text-[#a9949d]">
            Using scene default {isBars ? 'letterbox' : 'fade'} envelope. Add a key to override.
          </p>
        )}
      </div>
    );
  }

  if (selectedTrack === 'soundCues') {
    const cues = scene.tracks.soundCues;
    const active = cues.find((c) => c.id === selectedItemId) ?? cues[0] ?? null;

    const addCue = (type: DirectorSoundCueType) => {
      const id = `sfx_${Date.now().toString(36)}`;
      const item: DirectorSoundCue = {
        id,
        t: Math.round(t * 100) / 100,
        type,
      };
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          soundCues: [...prev.tracks.soundCues, item].sort((a, b) => a.t - b.t),
        },
      }));
      onSelectItem(id);
      onAuditionSound(type);
    };

    const patchCue = (id: string, patch: Partial<DirectorSoundCue>) => {
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          soundCues: prev.tracks.soundCues
            .map((c) => (c.id === id ? { ...c, ...patch } : c))
            .sort((a, b) => a.t - b.t),
        },
      }));
    };

    const delCue = (id: string) => {
      onCommitScene((prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          soundCues: prev.tracks.soundCues.filter((c) => c.id !== id),
        },
      }));
      onSelectItem(null);
    };

    return (
      <div className="space-y-2.5" data-testid="inspector-soundcues">
        <div className="flex flex-wrap gap-1.5">
          {SOUND_CUE_TYPES.map((sc) => (
            <button
              key={sc.type}
              type="button"
              onClick={() => addCue(sc.type)}
              className="min-h-[44px] px-2.5 flex items-center gap-1 bg-[#1e0f17] hover:bg-[#e02458] border border-[#4a2033] text-xs font-mono-tabular text-[#f1e5eb] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> {sc.label}
            </button>
          ))}
        </div>
        {active && (
          <div className="p-2.5 bg-[#150b10] border border-[#3a1a29] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono-tabular text-[#ff7aa2]">
                {active.type} @ {active.t.toFixed(2)}s
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => patchCue(active.id, { t: Math.round(t * 100) / 100 })}
                  className="min-h-[44px] px-3 bg-[#1d0f16] border border-[#431e2e] text-xs font-mono-tabular text-[#dfd1d8] cursor-pointer"
                >
                  Move to {t.toFixed(2)}s
                </button>
                <button
                  type="button"
                  aria-label="Test sound cue"
                  onClick={() => onAuditionSound(active.type)}
                  className="min-h-[44px] px-3 flex items-center gap-1 bg-[#2b1420] border border-[#ff477e] text-xs font-mono-tabular text-white cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" /> Play
                </button>
                <button
                  type="button"
                  aria-label="Delete sound cue"
                  onClick={() => delCue(active.id)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#281016] border border-[#722238] text-[#ff7d9d] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Note for AI (prefix NEEDS: for DIRECTOR_TODO.md)
              <input
                type="text"
                placeholder="NEEDS: custom helicopter turbine whine SFX"
                value={active.note ?? ''}
                onChange={(e) => patchCue(active.id, { note: e.target.value })}
                className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              />
            </label>
          </div>
        )}
      </div>
    );
  }

  if (selectedTrack === 'characterActions') {
    return (
      <CharacterPoseInspector
        scene={scene}
        t={t}
        currentCamPose={currentCamPose}
        selectedItemId={selectedItemId}
        selectedBone={selectedBone}
        poseModeEnabled={poseModeEnabled}
        showLayoutGuides={showLayoutGuides}
        canUndo={canUndo}
        canRedo={canRedo}
        onSelectBone={onSelectBone}
        onTogglePoseMode={onTogglePoseMode}
        onToggleLayoutGuides={onToggleLayoutGuides}
        onUndo={onUndo}
        onRedo={onRedo}
        onSelectItem={onSelectItem}
        onCommitScene={onCommitScene}
        getEffectorWorldPosition={getEffectorWorldPosition}
      />
    );
  }

  if (selectedTrack === 'lights') {
    const lights: DirectorSceneLightsConfig = scene.lights ?? {
      sunIntensity: 2.5,
      sunColor: '#ffb06e',
      sunAzimuth: 245,
      sunElevation: 16,
      rimIntensity: 1.4,
      rimColor: '#589cff',
      rimAzimuth: 32,
      hemiIntensity: 1.35,
    };
    const postFx: DirectorScenePostFxConfig = scene.postFx ?? {
      ps2Filter: 'auto',
      fogDensityMult: 1.0,
      vignette: 0.48,
      exposure: 1.0,
    };

    const patchLights = (patch: Partial<DirectorSceneLightsConfig>) => {
      onCommitScene((prev) => ({
        ...prev,
        lights: {
          ...lights,
          ...patch,
        },
      }));
    };

    const patchPostFx = (patch: Partial<DirectorScenePostFxConfig>) => {
      onCommitScene((prev) => ({
        ...prev,
        postFx: {
          ...postFx,
          ...patch,
        },
      }));
    };

    return (
      <div className="space-y-2.5" data-testid="inspector-lights">
        <div className="p-2.5 bg-[#150b10] border border-[#3a1a29] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.12em] text-[#ffb668]">
              <Sun className="w-4 h-4" /> Scene Lighting &amp; Rim
            </span>
            <div className="flex flex-wrap gap-1">
              {[
                { label: 'Warm Sunset', sunColor: '#ffb06e', sunIntensity: 2.65, rimColor: '#589cff', rimIntensity: 1.75 },
                { label: 'Cold Storm', sunColor: '#a6c4e6', sunIntensity: 1.4, rimColor: '#76b5ff', rimIntensity: 2.1 },
                { label: 'Clear Auto', clear: true },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    if ('clear' in preset && preset.clear) {
                      onCommitScene((prev) => ({ ...prev, lights: undefined, postFx: undefined }));
                    } else {
                      patchLights({
                        sunColor: preset.sunColor,
                        sunIntensity: preset.sunIntensity,
                        rimColor: preset.rimColor,
                        rimIntensity: preset.rimIntensity,
                      });
                    }
                  }}
                  className="min-h-[36px] px-2.5 bg-[#1e0f17] border border-[#4a2033] text-[11px] font-mono-tabular text-[#e6d5dc] cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Sun Color
              <input
                type="color"
                value={lights.sunColor}
                onChange={(e) => patchLights({ sunColor: e.target.value })}
                className="h-9 w-full bg-[#0c0609] border border-[#4a2033] cursor-pointer"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Sun Intensity: {lights.sunIntensity.toFixed(2)}
              <input
                type="range"
                min={0}
                max={5}
                step={0.05}
                value={lights.sunIntensity}
                onChange={(e) => patchLights({ sunIntensity: parseFloat(e.target.value) })}
                className="h-8 accent-[#ffb06e]"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Sun Azimuth: {Math.round(lights.sunAzimuth)}°
              <input
                type="range"
                min={0}
                max={360}
                step={2}
                value={lights.sunAzimuth}
                onChange={(e) => patchLights({ sunAzimuth: parseFloat(e.target.value) })}
                className="h-8 accent-[#ffb06e]"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Sun Elevation: {Math.round(lights.sunElevation)}°
              <input
                type="range"
                min={2}
                max={80}
                step={1}
                value={lights.sunElevation}
                onChange={(e) => patchLights({ sunElevation: parseFloat(e.target.value) })}
                className="h-8 accent-[#ffb06e]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Rim Light Color
              <input
                type="color"
                value={lights.rimColor}
                onChange={(e) => patchLights({ rimColor: e.target.value })}
                className="h-9 w-full bg-[#0c0609] border border-[#4a2033] cursor-pointer"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Rim Intensity: {lights.rimIntensity.toFixed(2)}
              <input
                type="range"
                min={0}
                max={4.5}
                step={0.05}
                value={lights.rimIntensity}
                onChange={(e) => patchLights({ rimIntensity: parseFloat(e.target.value) })}
                className="h-8 accent-[#589cff]"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Rim Azimuth: {Math.round(lights.rimAzimuth)}°
              <input
                type="range"
                min={0}
                max={360}
                step={2}
                value={lights.rimAzimuth}
                onChange={(e) => patchLights({ rimAzimuth: parseFloat(e.target.value) })}
                className="h-8 accent-[#589cff]"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Hemi Fill: {lights.hemiIntensity.toFixed(2)}
              <input
                type="range"
                min={0}
                max={3}
                step={0.05}
                value={lights.hemiIntensity}
                onChange={(e) => patchLights({ hemiIntensity: parseFloat(e.target.value) })}
                className="h-8 accent-[#e02458]"
              />
            </label>
          </div>
        </div>

        {/* PostFX & Fog Card */}
        <div className="p-2.5 bg-[#150b10] border border-[#3a1a29] space-y-2">
          <span className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#ff9bb8] block">
            Atmosphere &amp; Post Effects
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Fog Mult: {postFx.fogDensityMult.toFixed(2)}x
              <input
                type="range"
                min={0.2}
                max={3.0}
                step={0.05}
                value={postFx.fogDensityMult}
                onChange={(e) => patchPostFx({ fogDensityMult: parseFloat(e.target.value) })}
                className="h-8 accent-[#e02458]"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Exposure: {postFx.exposure.toFixed(2)}
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.02}
                value={postFx.exposure}
                onChange={(e) => patchPostFx({ exposure: parseFloat(e.target.value) })}
                className="h-8 accent-[#e02458]"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Vignette: {postFx.vignette.toFixed(2)}
              <input
                type="range"
                min={0}
                max={1.0}
                step={0.02}
                value={postFx.vignette}
                onChange={(e) => patchPostFx({ vignette: parseFloat(e.target.value) })}
                className="h-8 accent-[#e02458]"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              PS2 Filter
              <select
                value={postFx.ps2Filter}
                onChange={(e) =>
                  patchPostFx({
                    ps2Filter: e.target.value as DirectorScenePostFxConfig['ps2Filter'],
                  })
                }
                className="min-h-[38px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              >
                <option value="auto">Auto (Settings)</option>
                <option value="full">PS2 Full</option>
                <option value="light">PS2 Light</option>
                <option value="off">Off (Clean)</option>
              </select>
            </label>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
