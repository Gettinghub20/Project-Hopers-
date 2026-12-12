import { useEffect, useState } from 'react';
import {
  Bone,
  Camera,
  Clapperboard,
  Crosshair,
  Disc2,
  FileText,
  Film,
  Image as ImageIcon,
  Square,
  X,
} from 'lucide-react';
import { computeSubtitleWords, type CutsceneFrame } from '../../game/openingCutscene';
import type { DirectorRenderCaptureOptions, DirectorRuntimeBridge } from '../directorStore';
import {
  DIRECTOR_SCENE_CATALOG,
  getFactoryDirectorSceneById,
  makeCameraKeyframeFromPose,
  pushBridgeUndoSnapshot,
  saveDirectorAutosave,
  switchBridgeScene,
} from '../directorStore';
import { collectDirectorTodoEntries, cloneDirectorScene } from '../sceneSerializer';
import { mergeTakeKeyframes } from '../takeRecorder';
import type {
  DirectorCameraKeyframe,
  DirectorScene,
  DirectorSoundCueType,
  DirectorTrackId,
} from '../types';
import { BottomTimelineSheet } from './BottomTimelineSheet';
import { ClipEditorModal } from './ClipEditorModal';
import { FreeCamJoysticks } from './FreeCamJoysticks';
import { ProjectExportModal } from './ProjectExportModal';
import { SkeletonOverlay } from './SkeletonOverlay';
import { TrackInspectors } from './TrackInspectors';

interface DirectorOverlayProps {
  bridgeRef: React.MutableRefObject<DirectorRuntimeBridge>;
  frame: CutsceneFrame | null;
  onClose: () => void;
  isTouchViewport: boolean;
  onRecordingChange?: (recording: boolean) => void;
}

export function DirectorOverlay({
  bridgeRef,
  frame,
  onClose,
  isTouchViewport,
  onRecordingChange,
}: DirectorOverlayProps) {
  const [, setTick] = useState(0);
  const [sheetExpanded, setSheetExpanded] = useState(true);
  const [sheetHeight, setSheetHeight] = useState(240);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [clipEditorOpen, setClipEditorOpen] = useState(false);
  const [renderMenuOpen, setRenderMenuOpen] = useState(false);
  const [renderStatus, setRenderStatus] = useState<string | null>(null);
  const bump = () => setTick((v) => v + 1);

  useEffect(() => {
    const id = window.setInterval(() => {
      const br = bridgeRef.current;
      onRecordingChange?.(br.recordingTake);
      if (br.playing || br.recordingTake) {
        bump();
      }
    }, 66);
    return () => window.clearInterval(id);
  }, [bridgeRef, onRecordingChange]);

  const b = bridgeRef.current;
  const scene = b.scene;

  const commitScene = (
    updater: (prev: DirectorScene) => DirectorScene,
    recordUndo = true,
  ) => {
    if (recordUndo) {
      pushBridgeUndoSnapshot(bridgeRef.current);
    }
    const next = updater(bridgeRef.current.scene);
    bridgeRef.current.scene = next;
    saveDirectorAutosave(next);
    bump();
  };

  const handleUndo = () => {
    const br = bridgeRef.current;
    const prev = br.undoStack.pop();
    if (!prev) return;
    br.redoStack.push(cloneDirectorScene(br.scene));
    br.scene = prev;
    saveDirectorAutosave(prev);
    bump();
  };

  const handleRedo = () => {
    const br = bridgeRef.current;
    const next = br.redoStack.pop();
    if (!next) return;
    br.undoStack.push(cloneDirectorScene(br.scene));
    br.scene = next;
    saveDirectorAutosave(next);
    bump();
  };

  const handleSwitchScene = (sceneId: string) => {
    switchBridgeScene(bridgeRef.current, sceneId);
    bump();
  };

  const handleScrub = (nextT: number) => {
    bridgeRef.current.t = Math.max(0, Math.min(scene.duration, nextT));
    bridgeRef.current.lastPlayedCueIds.clear();
    bump();
  };

  const handleStepFrame = (dir: -1 | 1) => {
    bridgeRef.current.playing = false;
    const step = 1 / 30;
    handleScrub(bridgeRef.current.t + dir * step);
  };

  const handleToggleFreeCam = () => {
    const next = !bridgeRef.current.freeCamEnabled;
    bridgeRef.current.freeCamEnabled = next;
    if (next) {
      bridgeRef.current.freeCamPose = { ...bridgeRef.current.evaluatedSceneCam };
    }
    bump();
  };

  const handleSnapFreeCam = () => {
    bridgeRef.current.freeCamEnabled = true;
    bridgeRef.current.freeCamPose = { ...bridgeRef.current.evaluatedSceneCam };
    bump();
  };

  const handleTogglePoseMode = () => {
    const br = bridgeRef.current;
    br.poseModeEnabled = !br.poseModeEnabled;
    if (br.poseModeEnabled) {
      br.selectedTrack = 'characterActions';
    }
    bump();
  };

  const handleRunRenderCapture = async (opts: DirectorRenderCaptureOptions) => {
    const fn = bridgeRef.current.renderCaptureFn;
    if (!fn) {
      setRenderStatus('Renderer not ready yet.');
      return;
    }
    setRenderStatus(
      opts.mode === 'turntable'
        ? 'Capturing 360° turntable clip...'
        : `Rendering ${opts.width}x${opts.height} PNG...`,
    );
    const res = await fn(opts);
    setRenderStatus(res.note);
    window.setTimeout(() => setRenderStatus(null), 4000);
  };

  const handleToggleRecordTake = () => {
    const br = bridgeRef.current;
    if (br.recordingTake) {
      br.recordingTake = false;
      br.playing = false;
      document.exitPointerLock?.();
      if (br.recordedTakeKeys.length > 0) {
        const minT = br.recordedTakeKeys[0].t;
        const maxT = br.recordedTakeKeys[br.recordedTakeKeys.length - 1].t;
        commitScene((prev) => ({
          ...prev,
          tracks: {
            ...prev.tracks,
            characterActions: mergeTakeKeyframes(
              prev.tracks.characterActions,
              br.recordedTakeKeys,
              minT,
              maxT,
            ),
          },
        }));
      }
      br.recordedTakeKeys = [];
      br.selectedTrack = 'characterActions';
      onRecordingChange?.(false);
      bump();
      return;
    }

    br.freeCamEnabled = false;
    br.recordingTake = true;
    br.playing = true;
    br.recordStartT = br.t;
    br.recordLastSampleT = -1;
    br.recordLastClip = null;
    br.recordInitialPlaced = false;
    br.recordedTakeKeys = [];
    br.selectedTrack = 'characterActions';
    onRecordingChange?.(true);
    bump();
  };

  const handleAddCameraKey = () => {
    const pose = bridgeRef.current.freeCamEnabled
      ? bridgeRef.current.freeCamPose
      : bridgeRef.current.evaluatedSceneCam;
    const kf = makeCameraKeyframeFromPose(bridgeRef.current.t, pose);
    commitScene((prev) => ({
      ...prev,
      tracks: {
        ...prev.tracks,
        camera: [...prev.tracks.camera, kf].sort((a, c) => a.t - c.t),
      },
    }));
    bridgeRef.current.selectedTrack = 'camera';
    bridgeRef.current.selectedItemId = kf.id;
    bump();
  };

  const handleUpdateCameraKey = (id: string, patch: Partial<DirectorCameraKeyframe>) => {
    commitScene((prev) => ({
      ...prev,
      tracks: {
        ...prev.tracks,
        camera: prev.tracks.camera
          .map((k) => (k.id === id ? { ...k, ...patch } : k))
          .sort((a, c) => a.t - c.t),
      },
    }));
  };

  const handleUpdateCameraFromFreeCam = (id: string) => {
    const pose = bridgeRef.current.freeCamEnabled
      ? bridgeRef.current.freeCamPose
      : bridgeRef.current.evaluatedSceneCam;
    handleUpdateCameraKey(id, {
      px: Math.round(pose.px * 1000) / 1000,
      py: Math.round(pose.py * 1000) / 1000,
      pz: Math.round(pose.pz * 1000) / 1000,
      yaw: Math.round(pose.yaw * 10000) / 10000,
      pitch: Math.round(pose.pitch * 10000) / 10000,
      roll: Math.round(pose.roll * 10000) / 10000,
      fov: Math.round(pose.fov * 10) / 10,
    });
  };

  const handleApplyCameraPreset = (
    keyId: string,
    preset: 'hero' | 'wide' | 'sketch' | 'eye' | 'low',
  ) => {
    if (preset === 'hero') {
      handleUpdateCameraKey(keyId, {
        px: -32.56,
        py: 25.38,
        pz: 21.92,
        yaw: -0.27,
        pitch: -0.02,
        roll: 0,
        fov: 50,
      });
      return;
    }
    if (preset === 'wide') {
      const p2 = scene.shots.find((s) => s.id === 'preset_2_wide_overlook');
      handleUpdateCameraKey(keyId, {
        px: p2?.px ?? -34.65,
        py: p2?.py ?? 26.08,
        pz: p2?.pz ?? 24.65,
        yaw: -0.452,
        pitch: -0.307,
        roll: 0,
        fov: 56,
      });
      return;
    }

    const actor = scene.tracks.characterActions[0];
    const ax = actor?.x ?? scene.dropOrigin.x;
    const ay = actor?.y ?? scene.dropOrigin.y;
    const az = actor?.z ?? scene.dropOrigin.z;
    const yaw = actor?.yaw ?? 0.50;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    let camX = ax + fwdX * 3.45 - rightX * 0.65;
    let camY = ay + 2.08;
    let camZ = az + fwdZ * 3.45 - rightZ * 0.65;
    let lookX = ax - rightX * 0.95;
    let lookY = ay + 0.92;
    let lookZ = az - rightZ * 0.95;
    let fov = 56;

    if (preset === 'eye') {
      camX = ax + fwdX * 2.5 - rightX * 0.45;
      camY = ay + 1.56;
      camZ = az + fwdZ * 2.5 - rightZ * 0.45;
      lookX = ax - rightX * 0.65;
      lookY = ay + 1.38;
      lookZ = az - rightZ * 0.65;
      fov = 52;
    } else if (preset === 'low') {
      camX = ax + fwdX * 2.75 + rightX * 0.5;
      camY = ay + 0.68;
      camZ = az + fwdZ * 2.75 + rightZ * 0.5;
      lookX = ax - rightX * 0.45;
      lookY = ay + 1.18;
      lookZ = az - rightZ * 0.45;
      fov = 58;
    }

    const dx = lookX - camX;
    const dy = lookY - camY;
    const dz = lookZ - camZ;
    const horiz = Math.max(0.01, Math.hypot(dx, dz));
    const camYaw = Math.atan2(-dx, -dz);
    const camPitch = Math.atan2(dy, horiz);

    handleUpdateCameraKey(keyId, {
      px: Math.round(camX * 100) / 100,
      py: Math.round(camY * 100) / 100,
      pz: Math.round(camZ * 100) / 100,
      yaw: Math.round(camYaw * 1000) / 1000,
      pitch: Math.round(camPitch * 1000) / 1000,
      roll: 0,
      fov,
    });
  };

  const handleDeleteCameraKey = (id: string) => {
    commitScene((prev) => ({
      ...prev,
      tracks: {
        ...prev.tracks,
        camera: prev.tracks.camera.filter((k) => k.id !== id),
      },
    }));
    if (bridgeRef.current.selectedItemId === id) {
      bridgeRef.current.selectedItemId = null;
    }
    bump();
  };

  const handleClearCameraKeys = () => {
    commitScene((prev) => ({
      ...prev,
      tracks: {
        ...prev.tracks,
        camera: [],
      },
    }));
    bridgeRef.current.selectedItemId = null;
    bump();
  };

  const barHeight = frame ? `${(frame.bars * 9).toFixed(2)}vh` : '0vh';
  const words =
    frame && frame.sub && frame.subA > 0.01
      ? computeSubtitleWords(frame.sub, frame.subElapsed, frame.subDuration)
      : [];

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-none select-none overflow-hidden"
      data-testid="director-overlay"
      style={
        {
          '--director-sheet-offset': `${sheetHeight + 10}px`,
        } as React.CSSProperties
      }
    >
      {/* Live Cutscene Visual Preview Layer */}
      {frame && (
        <>
          <div
            className="fixed inset-0 bg-black pointer-events-none"
            style={{ opacity: frame.fade }}
          />
          <div
            className="fixed top-0 left-0 right-0 bg-[#050608] pointer-events-none z-10"
            style={{ height: barHeight }}
          />
          <div
            className="fixed bottom-0 left-0 right-0 bg-[#050608] pointer-events-none z-10"
            style={{ height: barHeight }}
          />
          {frame.titleA > 0.01 && (
            <div
              className="fixed inset-0 flex flex-col items-center justify-center z-20 pointer-events-none px-4 sm:px-8 text-center"
              style={{ opacity: frame.titleA }}
            >
              {frame.titleEyebrow && (
                <span className="font-mono-tabular text-xs sm:text-sm uppercase tracking-[0.44em] text-[#ff477e] mb-3">
                  {frame.titleEyebrow}
                </span>
              )}
              <h1 className="font-display text-[clamp(2.6rem,9.5vw,6.25rem)] leading-none font-bold uppercase tracking-[0.24em] sm:tracking-[0.42em] text-[#ece7de] max-w-full">
                {frame.titleMain}
              </h1>
              {frame.titleSub && (
                <span className="mt-2 font-mono-tabular text-[11px] tracking-[0.22em] text-[#9aa1ab] uppercase">
                  {frame.titleSub}
                </span>
              )}
            </div>
          )}
          {frame.sub && frame.subA > 0.01 && (
            <div
              className="fixed left-0 right-0 top-[68px] z-20 px-4 flex flex-col items-center pointer-events-none"
              style={{ opacity: frame.subA }}
            >
              {frame.speaker && (
                <span className="mb-1 font-mono-tabular text-[10px] uppercase tracking-[0.26em] text-[#ff5c8f] drop-shadow">
                  {frame.speaker}
                </span>
              )}
              <p className="max-w-xl text-center text-sm sm:text-base text-[#f0ebe2] bg-[#080508]/65 px-3 py-1 border border-[#3e1c2b]/70">
                {words.map((w, idx) => (
                  <span key={`${frame.sub}-${idx}`} style={{ opacity: Math.max(0.25, w.reveal) }}>
                    {w.word}
                    {w.trailingSpace}
                  </span>
                ))}
              </p>
            </div>
          )}
        </>
      )}

      {/* 60-Bone Interactive Skeleton Overlay + Layout Guides */}
      <SkeletonOverlay
        bridgeRef={bridgeRef}
        onCommitScene={(updater) => commitScene(updater, false)}
        onSelectBone={(bone) => {
          bridgeRef.current.selectedBone = bone;
          bridgeRef.current.selectedTrack = 'characterActions';
          bump();
        }}
      />

      {/* Top Director Toolbar */}
      <header
        data-testid="director-top-bar"
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        style={{
          paddingTop: 'max(8px, env(safe-area-inset-top))',
        }}
        className="fixed top-0 left-0 right-0 z-40 px-2 sm:px-3 pb-2 flex items-center justify-between gap-1.5 bg-gradient-to-b from-[#0b070a]/95 to-transparent pointer-events-auto"
      >
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#160b11]/90 border border-[#4a2033] text-[#ff5c8f]">
            <Clapperboard className="w-4 h-4" />
          </div>
          <label className="sr-only" htmlFor="director-scene-select">
            Active Director Scene
          </label>
          <select
            id="director-scene-select"
            data-testid="director-scene-select"
            value={b.activeSceneId}
            onChange={(e) => handleSwitchScene(e.target.value)}
            className="min-h-[40px] sm:min-h-[44px] max-w-[122px] sm:max-w-[230px] px-2 bg-[#160b11]/95 border border-[#4a2033] text-[11px] sm:text-xs font-mono-tabular uppercase tracking-[0.04em] text-[#f2eaee] cursor-pointer"
          >
            {DIRECTOR_SCENE_CATALOG.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-nowrap items-center justify-end gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar shrink">
          <button
            type="button"
            data-testid="director-pose-topbar-toggle"
            onClick={handleTogglePoseMode}
            className={`min-h-[44px] px-2.5 flex items-center gap-1 text-xs font-mono-tabular uppercase border cursor-pointer ${
              b.poseModeEnabled
                ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                : 'bg-[#160b11]/90 border-[#4a2033] text-[#dfd1d8]'
            }`}
          >
            <Bone className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Pose</span>
          </button>

          <button
            type="button"
            data-testid="director-freecam-toggle"
            onClick={handleToggleFreeCam}
            className={`min-h-[44px] px-2.5 sm:px-3 flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.08em] border cursor-pointer ${
              b.freeCamEnabled
                ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                : 'bg-[#160b11]/90 border-[#4a2033] text-[#dfd1d8]'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>{b.freeCamEnabled ? 'Free Cam' : 'Scene'}</span>
          </button>

          <button
            type="button"
            aria-label="Snap free camera to current shot"
            onClick={handleSnapFreeCam}
            className="min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center gap-1 bg-[#160b11]/90 border border-[#4a2033] text-xs font-mono-tabular text-[#dfd1d8] cursor-pointer"
          >
            <Crosshair className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Snap</span>
          </button>

          <button
            type="button"
            data-testid="director-clips-btn"
            onClick={() => setClipEditorOpen(true)}
            className={`min-h-[44px] px-2.5 flex items-center gap-1 text-xs font-mono-tabular uppercase border cursor-pointer ${
              clipEditorOpen
                ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                : 'bg-[#160b11]/90 border-[#4a2033] text-[#dfd1d8]'
            }`}
          >
            <Film className="w-4 h-4 shrink-0 text-[#ff9bb8]" />
            <span className="hidden sm:inline">Clips</span>
          </button>

          <button
            type="button"
            data-testid="director-render-menu-btn"
            onClick={() => setRenderMenuOpen((v) => !v)}
            className={`min-h-[44px] px-2.5 flex items-center gap-1 text-xs font-mono-tabular uppercase border cursor-pointer ${
              renderMenuOpen
                ? 'bg-[#2a1530] border-[#82baff] text-[#cbe4ff]'
                : 'bg-[#160b11]/90 border-[#4a2033] text-[#dfd1d8]'
            }`}
          >
            <ImageIcon className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Render</span>
          </button>

          <button
            type="button"
            data-testid="director-record-take"
            onClick={handleToggleRecordTake}
            className={`min-h-[44px] px-2.5 flex items-center gap-1.5 text-xs font-mono-tabular uppercase tracking-[0.08em] border cursor-pointer ${
              b.recordingTake
                ? 'bg-[#d91b42] border-white text-white font-bold animate-pulse'
                : 'bg-[#160b11]/90 border-[#4a2033] hover:border-[#ff477e] text-[#dfd1d8]'
            }`}
          >
            {b.recordingTake ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>Stop ({b.recordedTakeKeys.length})</span>
              </>
            ) : (
              <>
                <Disc2 className="w-4 h-4 text-[#ff477e] shrink-0" />
                <span className="hidden sm:inline">Rec</span>
              </>
            )}
          </button>

          {(() => {
            const todoCount = collectDirectorTodoEntries([scene]).length;
            return (
              <button
                type="button"
                data-testid="director-export-btn"
                onClick={() => setExportModalOpen(true)}
                className="min-h-[44px] px-2.5 sm:px-3 flex items-center gap-1.5 bg-[#160b11]/90 border border-[#4a2033] hover:border-[#ff477e] text-xs font-mono-tabular uppercase text-[#f3e8ed] cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#ff6d98] shrink-0" />
                <span>Save</span>
                {todoCount > 0 && (
                  <span className="px-1.5 py-0.5 bg-[#e02458] text-white text-[10px] font-bold">
                    {todoCount}
                  </span>
                )}
              </button>
            );
          })()}

          <button
            type="button"
            data-testid="director-close-btn"
            aria-label="Exit Director Mode"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center gap-1 bg-[#160b11]/90 border border-[#4a2033] hover:border-[#ff477e] text-xs font-mono-tabular uppercase text-[#f3e8ed] cursor-pointer"
          >
            <X className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">F2</span>
          </button>
        </div>
      </header>

      {/* Render Tools Popover */}
      {renderMenuOpen && (
        <div
          data-testid="director-render-popover"
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="fixed top-[60px] right-2 sm:right-4 z-50 w-[268px] p-3 bg-[#0f080d]/[0.97] border border-[#54243a] text-[#ede5ea] shadow-2xl space-y-2 pointer-events-auto"
        >
          <div className="flex items-center justify-between border-b border-[#341724] pb-1.5">
            <span className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-[#ff9bb8]">
              Render Still / Turntable
            </span>
            <button
              type="button"
              aria-label="Close render menu"
              onClick={() => setRenderMenuOpen(false)}
              className="w-7 h-7 flex items-center justify-center bg-[#1b0e14] border border-[#4a2033] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() =>
                handleRunRenderCapture({ width: 1920, height: 1080, ps2Filter: 'full', mode: 'still' })
              }
              className="w-full min-h-[38px] px-2.5 flex items-center justify-between bg-[#1c0f16] hover:bg-[#e02458] border border-[#431e2e] text-xs font-mono-tabular cursor-pointer"
            >
              <span>1920×1080 Desktop PNG</span>
              <span className="text-[10px] opacity-80">PS2 ON</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleRunRenderCapture({ width: 1920, height: 1080, ps2Filter: 'off', mode: 'still' })
              }
              className="w-full min-h-[38px] px-2.5 flex items-center justify-between bg-[#1c0f16] hover:bg-[#e02458] border border-[#431e2e] text-xs font-mono-tabular cursor-pointer"
            >
              <span>1920×1080 Desktop PNG</span>
              <span className="text-[10px] opacity-80">PS2 OFF</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleRunRenderCapture({ width: 1080, height: 1920, ps2Filter: 'full', mode: 'still' })
              }
              className="w-full min-h-[38px] px-2.5 flex items-center justify-between bg-[#1c0f16] hover:bg-[#e02458] border border-[#431e2e] text-xs font-mono-tabular cursor-pointer"
            >
              <span>1080×1920 Phone PNG</span>
              <span className="text-[10px] opacity-80">PS2 ON</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleRunRenderCapture({ width: 1080, height: 1920, ps2Filter: 'off', mode: 'still' })
              }
              className="w-full min-h-[38px] px-2.5 flex items-center justify-between bg-[#1c0f16] hover:bg-[#e02458] border border-[#431e2e] text-xs font-mono-tabular cursor-pointer"
            >
              <span>1080×1920 Phone PNG</span>
              <span className="text-[10px] opacity-80">PS2 OFF</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleRunRenderCapture({
                  width: 1280,
                  height: 720,
                  ps2Filter: 'full',
                  mode: 'turntable',
                  durationSec: 4,
                })
              }
              className="w-full min-h-[40px] px-2.5 flex items-center justify-center gap-1.5 bg-[#2a1530] hover:bg-[#e02458] border border-[#82baff] text-xs font-mono-tabular text-[#cbe4ff] cursor-pointer"
            >
              <Film className="w-3.5 h-3.5" /> Capture 360° Turntable
            </button>
          </div>
          {renderStatus && (
            <p className="text-[11px] font-mono-tabular text-[#ffb8d0]">{renderStatus}</p>
          )}
        </div>
      )}

      {/* Status Badges / Touch Joysticks */}
      {b.recordingTake && (
        <div
          data-testid="director-recording-banner"
          className="fixed top-16 left-3 z-30 px-3 py-1.5 bg-[#91152c]/90 border border-[#ff7092] font-mono-tabular text-xs text-white pointer-events-none"
        >
          REC TAKE @ {b.t.toFixed(2)}s · Play Elias ({isTouchViewport ? 'Touch Controls' : 'WASD + Mouse'}) · Tap Stop when done
        </div>
      )}
      {b.freeCamEnabled && !b.recordingTake && !isTouchViewport && (
        <div className="fixed top-16 right-3 z-30 px-2.5 py-1.5 bg-[#0c070a]/85 border border-[#3d1c2b] font-mono-tabular text-[11px] text-[#ccb8c2] pointer-events-none">
          WASD Fly · Q/E Down/Up · Shift Fast · Drag Look
        </div>
      )}
      {b.freeCamEnabled && !b.recordingTake && isTouchViewport && (
        <FreeCamJoysticks
          inputRef={{
            get current() {
              return bridgeRef.current.freeCamInput;
            },
            set current(v) {
              bridgeRef.current.freeCamInput = v;
            },
          }}
        />
      )}

      {/* Mobile-First Bottom Sheet Timeline */}
      {!b.recordingTake && (
        <BottomTimelineSheet
          scene={scene}
          t={b.t}
          playing={b.playing}
          loop={b.loop}
          speedMultiplier={b.speedMultiplier}
          selectedTrack={b.selectedTrack}
          selectedItemId={b.selectedItemId}
          expanded={sheetExpanded}
          onToggleExpanded={() => setSheetExpanded((v) => !v)}
          onHeightChange={setSheetHeight}
          onSelectTrack={(track: DirectorTrackId) => {
            bridgeRef.current.selectedTrack = track;
            bridgeRef.current.selectedItemId = null;
            bump();
          }}
          onSelectItem={(id) => {
            bridgeRef.current.selectedItemId = id;
            bump();
          }}
          onScrub={handleScrub}
          onTogglePlay={() => {
            bridgeRef.current.playing = !bridgeRef.current.playing;
            bump();
          }}
          onToggleLoop={() => {
            bridgeRef.current.loop = !bridgeRef.current.loop;
            bump();
          }}
          onStepFrame={handleStepFrame}
          onSetSpeed={(spd) => {
            bridgeRef.current.speedMultiplier = spd;
            bump();
          }}
          onAddCameraKey={handleAddCameraKey}
          onUpdateCameraKey={handleUpdateCameraKey}
          onUpdateCameraFromFreeCam={handleUpdateCameraFromFreeCam}
          onDeleteCameraKey={handleDeleteCameraKey}
          onClearCameraKeys={handleClearCameraKeys}
          onApplyCameraPreset={handleApplyCameraPreset}
          onUpdateSceneDrift={(drift) =>
            commitScene((prev) => ({
              ...prev,
              cameraDrift: drift,
            }))
          }
          renderExtraTrackInspector={() => (
            <TrackInspectors
              scene={scene}
              t={b.t}
              currentCamPose={b.freeCamEnabled ? b.freeCamPose : b.evaluatedSceneCam}
              selectedTrack={b.selectedTrack}
              selectedItemId={b.selectedItemId}
              selectedBone={b.selectedBone}
              poseModeEnabled={b.poseModeEnabled}
              showLayoutGuides={b.showLayoutGuides}
              canUndo={b.undoStack.length > 0}
              canRedo={b.redoStack.length > 0}
              onSelectBone={(bone) => {
                bridgeRef.current.selectedBone = bone;
                bump();
              }}
              onTogglePoseMode={handleTogglePoseMode}
              onToggleLayoutGuides={() => {
                bridgeRef.current.showLayoutGuides = !bridgeRef.current.showLayoutGuides;
                bump();
              }}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onSelectItem={(id) => {
                bridgeRef.current.selectedItemId = id;
                bump();
              }}
              onCommitScene={commitScene}
              onAuditionSound={(cue: DirectorSoundCueType) => {
                bridgeRef.current.pendingAuditionCue = cue;
              }}
              getEffectorWorldPosition={(charId, eff) =>
                bridgeRef.current.actorPoolRef?.getEffectorWorldPosition(charId, eff) ?? null
              }
            />
          )}
        />
      )}

      {exportModalOpen && (
        <ProjectExportModal
          scene={scene}
          onImportScene={(imported) => {
            bridgeRef.current.scene = imported;
            bridgeRef.current.activeSceneId = imported.id;
            bridgeRef.current.t = 0;
            bridgeRef.current.playing = false;
            bridgeRef.current.selectedItemId = null;
            bridgeRef.current.lastPlayedCueIds.clear();
            saveDirectorAutosave(imported);
            setExportModalOpen(false);
            bump();
          }}
          onResetToAct1={() => {
            const fresh = getFactoryDirectorSceneById(scene.id);
            bridgeRef.current.scene = fresh;
            bridgeRef.current.t = 0;
            bridgeRef.current.playing = false;
            bridgeRef.current.selectedItemId = null;
            bridgeRef.current.lastPlayedCueIds.clear();
            saveDirectorAutosave(fresh);
            setExportModalOpen(false);
            bump();
          }}
          onUpdateSceneMeta={(patch) => {
            commitScene((prev) => ({
              ...prev,
              ...patch,
            }));
          }}
          onClose={() => setExportModalOpen(false)}
        />
      )}

      {clipEditorOpen && (
        <ClipEditorModal
          onReloadClips={() => bridgeRef.current.reloadClipsFn?.()}
          onClose={() => setClipEditorOpen(false)}
        />
      )}
    </div>
  );
}
