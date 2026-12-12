import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Film,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  STANDARD_BONE_NAMES,
  type BoneTrackData,
  type CharacterClipName,
  type StandardBoneName,
} from '../../game/characterClips';
import {
  BUILTIN_DIRECTOR_CLIPS,
  getAllAvailableClips,
  loadUserClipOverrides,
  parseNamedClipJson,
  resetUserClipOverride,
  serializeNamedClip,
  saveUserClipOverride,
  type DirectorNamedClip,
} from '../clipLibrary';

interface ClipEditorModalProps {
  onReloadClips: () => void;
  onClose: () => void;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function ClipEditorModal({
  onReloadClips,
  onClose,
}: ClipEditorModalProps) {
  const [clips, setClips] = useState<DirectorNamedClip[]>(() =>
    getAllAvailableClips(),
  );
  const [overrides, setOverrides] = useState(() => loadUserClipOverrides());
  const [selectedId, setSelectedId] = useState<CharacterClipName>(
    clips[0]?.id ?? 'idle',
  );
  const [draft, setDraft] = useState<DirectorNamedClip>(
    () => clips[0] ?? BUILTIN_DIRECTOR_CLIPS[0],
  );
  const [selectedBone, setSelectedBone] = useState<StandardBoneName>('hips');
  const [tab, setTab] = useState<'bones' | 'json'>('bones');
  const [jsonText, setJsonText] = useState<string>('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const selectClipById = (id: CharacterClipName, sourceList = clips) => {
    const found =
      sourceList.find((c) => c.id === id) ?? BUILTIN_DIRECTOR_CLIPS[0];
    const cloned = JSON.parse(JSON.stringify(found)) as DirectorNamedClip;
    setSelectedId(cloned.id);
    setDraft(cloned);
    const boneKeys = Object.keys(cloned.bones) as StandardBoneName[];
    setSelectedBone(boneKeys[0] ?? 'hips');
    setJsonText(serializeNamedClip(cloned));
    setJsonError(null);
  };

  useEffect(() => {
    selectClipById(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeBoneTrack: BoneTrackData | undefined = draft.bones[selectedBone];
  const rotRows = useMemo(
    () => activeBoneTrack?.rot ?? [],
    [activeBoneTrack],
  );

  const updateDraft = (updater: (prev: DirectorNamedClip) => DirectorNamedClip) => {
    setDraft((prev) => {
      const next = updater(prev);
      setJsonText(serializeNamedClip(next));
      return next;
    });
  };

  const handleSave = () => {
    let clipToSave = draft;
    if (tab === 'json') {
      const parsed = parseNamedClipJson(jsonText);
      if (!parsed.ok) {
        setJsonError(parsed.error);
        return;
      }
      clipToSave = parsed.clip;
      setDraft(clipToSave);
      setJsonError(null);
    }
    saveUserClipOverride(clipToSave);
    const refreshed = getAllAvailableClips();
    setClips(refreshed);
    setOverrides(loadUserClipOverrides());
    onReloadClips();
    setStatusMsg(`Saved "${clipToSave.id}" override & reloaded Elias rig.`);
    window.setTimeout(() => setStatusMsg(null), 2600);
  };

  const handleReset = () => {
    resetUserClipOverride(draft.id);
    const refreshed = getAllAvailableClips();
    setClips(refreshed);
    setOverrides(loadUserClipOverrides());
    selectClipById(draft.id, refreshed);
    onReloadClips();
    setStatusMsg(`Reset "${draft.id}" to built-in .clip.json.`);
    window.setTimeout(() => setStatusMsg(null), 2600);
  };

  const handleCopyJson = async () => {
    const text = serializeNamedClip(draft);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard permission errors in sandboxed iframes
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleUpdateRotValue = (
    rowIdx: number,
    colIdx: 0 | 1 | 2 | 3,
    val: number,
  ) => {
    updateDraft((prev) => {
      const prevTrack = prev.bones[selectedBone] ?? {};
      const nextRot = (prevTrack.rot ?? []).map((r) => [...r] as [number, number, number, number]);
      if (!nextRot[rowIdx]) return prev;
      nextRot[rowIdx][colIdx] =
        colIdx === 0
          ? Math.max(0, Math.min(prev.duration, round3(val)))
          : round3(val);
      nextRot.sort((a, b) => a[0] - b[0]);
      return {
        ...prev,
        bones: {
          ...prev.bones,
          [selectedBone]: {
            ...prevTrack,
            rot: nextRot,
          },
        },
      };
    });
  };

  const handleAddKeyframe = () => {
    updateDraft((prev) => {
      const prevTrack = prev.bones[selectedBone] ?? {};
      const existing = prevTrack.rot ?? [];
      const last = existing[existing.length - 1] ?? [0, 0, 0, 0];
      const nextT = existing.length === 0 ? 0 : round3(Math.min(prev.duration, last[0] + 0.1));
      const nextRot = [
        ...existing,
        [nextT, last[1], last[2], last[3]] as [number, number, number, number],
      ].sort((a, b) => a[0] - b[0]);
      return {
        ...prev,
        bones: {
          ...prev.bones,
          [selectedBone]: {
            ...prevTrack,
            rot: nextRot,
          },
        },
      };
    });
  };

  const handleDeleteKeyframe = (rowIdx: number) => {
    updateDraft((prev) => {
      const prevTrack = prev.bones[selectedBone];
      if (!prevTrack?.rot || prevTrack.rot.length <= 1) return prev;
      const nextRot = prevTrack.rot.filter((_, i) => i !== rowIdx);
      return {
        ...prev,
        bones: {
          ...prev.bones,
          [selectedBone]: {
            ...prevTrack,
            rot: nextRot,
          },
        },
      };
    });
  };

  const isOverridden = Boolean(overrides[draft.id]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Parkour Clip Keyframe Editor"
      data-testid="director-clip-editor-modal"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 bg-[#050306]/[0.94] flex items-center justify-center p-2 sm:p-5 pointer-events-auto"
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-[#0e080c] border border-[#54243a] text-[#ede5ea] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#341724] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Film className="w-4 h-4 text-[#ff477e] shrink-0" />
            <h2 className="font-mono-tabular text-xs sm:text-sm uppercase tracking-[0.14em] font-semibold truncate">
              Parkour Clip Editor ({clips.length} Editable Clips)
            </h2>
            {isOverridden && (
              <span className="px-1.5 py-0.5 bg-[#e02458] text-white font-mono-tabular text-[10px] uppercase">
                Modified
              </span>
            )}
          </div>
          <button
            type="button"
            data-testid="director-clip-editor-close"
            aria-label="Close clip editor"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#1b0e14] border border-[#4a2033] text-[#f0dde4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {/* Clip selector & metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3 bg-[#150b10] border border-[#3a1a29]">
            <label className="sm:col-span-2 text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Animation Clip (.clip.json)
              <select
                data-testid="director-clip-select"
                value={draft.id}
                onChange={(e) => selectClipById(e.target.value as CharacterClipName)}
                className="min-h-[44px] px-2.5 bg-[#0b0609] border border-[#4a2033] text-white font-mono-tabular text-xs"
              >
                {clips.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} {overrides[c.id] ? '(modified)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Duration (s)
              <input
                type="number"
                step="0.05"
                min="0.05"
                value={draft.duration}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v > 0) {
                    updateDraft((p) => ({ ...p, duration: round3(v) }));
                  }
                }}
                className="min-h-[44px] px-2.5 bg-[#0b0609] border border-[#4a2033] text-white"
              />
            </label>

            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col justify-end">
              <span className="mb-1">Loop Clip</span>
              <button
                type="button"
                onClick={() => updateDraft((p) => ({ ...p, loop: !p.loop }))}
                className={`min-h-[44px] px-3 border font-mono-tabular text-xs uppercase cursor-pointer ${
                  draft.loop
                    ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                    : 'bg-[#0b0609] border-[#4a2033] text-[#cbb9c1]'
                }`}
              >
                {draft.loop ? 'Loop: ON' : 'Loop: OFF'}
              </button>
            </label>
          </div>

          {/* Mode Tabs + Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#341724] pb-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="director-clip-tab-bones"
                onClick={() => setTab('bones')}
                className={`min-h-[44px] px-3.5 text-xs font-mono-tabular uppercase border cursor-pointer ${
                  tab === 'bones'
                    ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                    : 'bg-[#170c12] border-[#3d1c2b] text-[#baa6af]'
                }`}
              >
                Bone Keyframes
              </button>
              <button
                type="button"
                data-testid="director-clip-tab-json"
                onClick={() => {
                  setJsonText(serializeNamedClip(draft));
                  setTab('json');
                }}
                className={`min-h-[44px] px-3.5 text-xs font-mono-tabular uppercase border cursor-pointer ${
                  tab === 'json'
                    ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                    : 'bg-[#170c12] border-[#3d1c2b] text-[#baa6af]'
                }`}
              >
                Raw .clip.json
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="director-clip-save-btn"
                onClick={handleSave}
                className="min-h-[44px] px-3.5 flex items-center gap-1.5 bg-[#e02458] text-white text-xs font-mono-tabular uppercase font-semibold cursor-pointer"
              >
                <Save className="w-4 h-4" /> Save &amp; Reload
              </button>
              <button
                type="button"
                data-testid="director-clip-reset-btn"
                onClick={handleReset}
                className="min-h-[44px] px-3 flex items-center gap-1.5 bg-[#1b0e14] border border-[#4a2033] text-xs font-mono-tabular text-[#e5cfd7] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Reset
              </button>
              <button
                type="button"
                onClick={handleCopyJson}
                className="min-h-[44px] px-3 flex items-center gap-1.5 bg-[#1b0e14] border border-[#4a2033] text-xs font-mono-tabular text-[#e5cfd7] cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied' : 'Copy JSON'}</span>
              </button>
            </div>
          </div>

          {statusMsg && (
            <p
              data-testid="director-clip-status"
              className="px-3 py-2 bg-[#1e2e1c] border border-[#4ca65a] text-[#d5ffdb] text-xs font-mono-tabular"
            >
              {statusMsg}
            </p>
          )}

          {tab === 'bones' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Bone Track Picker */}
              <div className="p-2.5 bg-[#12090e] border border-[#3a1a29] space-y-1.5 max-h-[340px] overflow-y-auto">
                <div className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#cbb9c1] pb-1 border-b border-[#2e1421]">
                  Bone Tracks
                </div>
                {STANDARD_BONE_NAMES.map((bone) => {
                  const hasKeys = Boolean(draft.bones[bone]?.rot?.length);
                  const active = selectedBone === bone;
                  return (
                    <button
                      key={bone}
                      type="button"
                      onClick={() => setSelectedBone(bone)}
                      className={`w-full min-h-[36px] px-2.5 flex items-center justify-between text-xs font-mono-tabular border cursor-pointer ${
                        active
                          ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                          : hasKeys
                            ? 'bg-[#1a0d14] border-[#431e2e] text-[#f0dde4]'
                            : 'bg-[#0b0609] border-[#26111b] text-[#7a646e]'
                      }`}
                    >
                      <span>{bone}</span>
                      <span className="text-[10px]">
                        {hasKeys ? `${draft.bones[bone]?.rot?.length ?? 0} keys` : 'empty'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Rotation Keyframe Rows */}
              <div className="md:col-span-2 p-3 bg-[#12090e] border border-[#3a1a29] space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#2e1421]">
                  <span className="text-xs font-mono-tabular uppercase text-[#ff9bb8]">
                    {selectedBone} · Euler X / Y / Z (rad)
                  </span>
                  <button
                    type="button"
                    data-testid="director-clip-add-keyframe"
                    onClick={handleAddKeyframe}
                    className="min-h-[40px] px-3 flex items-center gap-1 bg-[#23111a] border border-[#ff477e] text-xs font-mono-tabular text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Keyframe
                  </button>
                </div>

                {rotRows.length === 0 ? (
                  <p className="text-xs font-mono-tabular text-[#9c8791] py-4">
                    No rotation track on {selectedBone} yet. Tap &ldquo;Add Keyframe&rdquo; to key this bone.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                    {rotRows.map((row, idx) => (
                      <div
                        key={`${selectedBone}-${idx}`}
                        className="p-2.5 bg-[#0b0609] border border-[#341724] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs font-mono-tabular text-[#cbb9c1]">
                            <span>Time (s)</span>
                            <input
                              type="number"
                              step="0.02"
                              min="0"
                              max={draft.duration}
                              value={row[0]}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (Number.isFinite(v)) handleUpdateRotValue(idx, 0, v);
                              }}
                              className="w-20 min-h-[34px] px-2 bg-[#160b11] border border-[#4a2033] text-white"
                            />
                          </label>
                          <button
                            type="button"
                            aria-label="Delete keyframe"
                            disabled={rotRows.length <= 1}
                            onClick={() => handleDeleteKeyframe(idx)}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center bg-[#1b0e14] border border-[#4a2033] text-[#e08ca4] disabled:opacity-35 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {(['X', 'Y', 'Z'] as const).map((axis, axisIdx) => {
                            const col = (axisIdx + 1) as 1 | 2 | 3;
                            const val = row[col];
                            return (
                              <label
                                key={axis}
                                className="flex flex-col gap-1 text-[11px] font-mono-tabular text-[#cbb9c1]"
                              >
                                <div className="flex items-center justify-between">
                                  <span>Rot {axis}</span>
                                  <span className="text-white">{val.toFixed(2)}</span>
                                </div>
                                <input
                                  type="range"
                                  min={-3.14}
                                  max={3.14}
                                  step={0.02}
                                  value={val}
                                  onChange={(e) =>
                                    handleUpdateRotValue(idx, col, Number(e.target.value))
                                  }
                                  className="w-full accent-[#e02458]"
                                />
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-mono-tabular text-[#cbb9c1]">
                Paste or edit the full clip JSON, then tap &ldquo;Save &amp; Reload&rdquo; (or paste permanently into{' '}
                <code className="px-1 py-0.5 bg-black/50 text-[#ffe08a]">
                  src/director/clips/{draft.id}.clip.json
                </code>
                ).
              </p>
              <textarea
                data-testid="director-clip-json-textarea"
                rows={13}
                value={jsonText}
                onChange={(e) => {
                  setJsonText(e.target.value);
                  if (jsonError) setJsonError(null);
                }}
                className="w-full p-3 bg-[#080406] border border-[#4a2033] font-mono-tabular text-xs text-white"
              />
              {jsonError && (
                <p className="text-xs font-mono-tabular text-[#ff7396]">
                  Clip JSON error: {jsonError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
