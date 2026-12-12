import { useMemo, useState } from 'react';
import {
  Bone,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal,
  Grid,
  Hand,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  UserPlus,
} from 'lucide-react';
import { CHARACTER_CLIP_NAMES, type CharacterClipName } from '../../game/characterClips';
import type { CharacterVariant } from '../../game/characterRig';
import { ELIAS_60_BONE_NAMES, type Elias60BoneName } from '../../game/eliasModel';
import type { FreeCamPose } from '../freeCamPhysics';
import type { IkEndEffectorId } from '../directorActors';
import { getStarterPose, mirrorBoneName, mirrorPoseLeftRight } from '../ikSolver';
import {
  getAllAvailablePoses,
  loadUserPoseLibrary,
  parseNamedPoseJson,
  saveUserPoseLibrary,
  serializeNamedPose,
} from '../poseLibrary';
import type {
  DirectorAnyBoneName,
  DirectorBonePose,
  DirectorCharacterAction,
  DirectorCharacterIK,
  DirectorEasing,
  DirectorNamedPose,
  DirectorScene,
} from '../types';

interface CharacterPoseInspectorProps {
  scene: DirectorScene;
  t: number;
  currentCamPose: FreeCamPose;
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
  getEffectorWorldPosition?: (characterId: string, effector: IkEndEffectorId) => [number, number, number] | null;
}

const CHARACTER_PRESETS: {
  characterId: string;
  label: string;
  variant: CharacterVariant;
}[] = [
  { characterId: 'elias', label: 'Elias', variant: 'elias' },
  { characterId: 'escort_1', label: 'Escort', variant: 'escort' },
  { characterId: 'pilot_1', label: 'Pilot', variant: 'pilot' },
  { characterId: 'runner_1', label: 'Runner', variant: 'runner' },
];

type BoneGroupId = 'core' | 'arm_l' | 'arm_r' | 'legs' | 'fingers' | 'all';

const BONE_GROUPS: Record<BoneGroupId, { label: string; bones: readonly Elias60BoneName[] }> = {
  core: {
    label: 'Core / Head',
    bones: ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck', 'head', 'jaw', 'eye_l', 'eye_r'],
  },
  arm_l: {
    label: 'L Arm',
    bones: ['clavicle_l', 'arm_l', 'forearm_l', 'hand_l', 'wrist_led_l'],
  },
  arm_r: {
    label: 'R Arm',
    bones: ['clavicle_r', 'arm_r', 'forearm_r', 'hand_r'],
  },
  legs: {
    label: 'Legs',
    bones: ['thigh_l', 'shin_l', 'foot_l', 'ball_l', 'toe_l', 'thigh_r', 'shin_r', 'foot_r', 'ball_r', 'toe_r'],
  },
  fingers: {
    label: 'Fingers',
    bones: ELIAS_60_BONE_NAMES.filter(
      (b) => b.includes('thumb') || b.includes('index') || b.includes('middle') || b.includes('ring') || b.includes('pinky'),
    ),
  },
  all: {
    label: 'All 60',
    bones: ELIAS_60_BONE_NAMES,
  },
};

const EASING_OPTIONS: DirectorEasing[] = ['linear', 'easeIn', 'easeOut', 'easeInOut'];

export function computePoseFrontOfCamera(cam: FreeCamPose, fallbackOrigin: { x: number; y: number; z: number }) {
  const dist = 2.8;
  const x = cam.px - Math.sin(cam.yaw) * dist;
  const z = cam.pz - Math.cos(cam.yaw) * dist;
  const y = Math.abs(cam.py - fallbackOrigin.y) < 6 ? fallbackOrigin.y : Math.round((cam.py - 1.55) * 100) / 100;
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    z: Math.round(z * 100) / 100,
    yaw: Math.round((cam.yaw + Math.PI) * 1000) / 1000,
  };
}

export function CharacterPoseInspector({
  scene,
  t,
  currentCamPose,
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
  getEffectorWorldPosition,
}: CharacterPoseInspectorProps) {
  const [boneGroup, setBoneGroup] = useState<BoneGroupId>('core');
  const [poseNameInput, setPoseNameInput] = useState('');
  const [poseJsonText, setPoseJsonText] = useState('');
  const [showPoseJsonBox, setShowPoseJsonBox] = useState(false);
  const [poseStatus, setPoseStatus] = useState<string | null>(null);
  const [libraryVersion, setLibraryVersion] = useState(0);

  const availablePoses = useMemo(() => {
    void libraryVersion;
    return getAllAvailablePoses();
  }, [libraryVersion]);

  const actions = scene.tracks.characterActions;
  const active =
    actions.find((a) => a.id === selectedItemId) ??
    [...actions].sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0] ??
    null;

  const spawnOrKeyCharacter = (preset: {
    characterId: string;
    label: string;
    variant: CharacterVariant;
  }) => {
    const existingForChar = [...actions]
      .filter((a) => a.characterId === preset.characterId)
      .sort((a, b) => a.t - b.t);
    const prevLatest = existingForChar[existingForChar.length - 1];
    const id = `act_${Date.now().toString(36)}`;
    const front = computePoseFrontOfCamera(currentCamPose, scene.dropOrigin);

    const newAction: DirectorCharacterAction = prevLatest
      ? {
          ...JSON.parse(JSON.stringify(prevLatest)),
          id,
          t: Math.round(t * 100) / 100,
        }
      : {
          id,
          t: Math.round(t * 100) / 100,
          characterId: preset.characterId,
          label: preset.label,
          variant: preset.variant,
          x: front.x,
          y: front.y,
          z: front.z,
          yaw: front.yaw,
          clip: 'idle',
          visible: true,
          easing: 'easeInOut',
          fingerCurl: { left: 0.25, right: 0.25 },
          headLookAt: { enabled: false, target: 'camera', eyeWeight: 0.72, headTilt: 0 },
          breathing: { enabled: true, intensity: 0.85, weightShift: 0.6 },
          pose: {},
        };

    onCommitScene(
      (prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          characterActions: [...prev.tracks.characterActions, newAction].sort((a, b) => a.t - b.t),
        },
      }),
      true,
    );
    onSelectItem(id);
  };

  const patchAction = (
    id: string,
    patch: Partial<DirectorCharacterAction>,
    pushUndo = true,
  ) => {
    onCommitScene(
      (prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          characterActions: prev.tracks.characterActions
            .map((a) => (a.id === id ? { ...a, ...patch } : a))
            .sort((a, b) => a.t - b.t),
        },
      }),
      pushUndo,
    );
  };

  const deleteAction = (id: string) => {
    onCommitScene(
      (prev) => ({
        ...prev,
        tracks: {
          ...prev.tracks,
          characterActions: prev.tracks.characterActions.filter((a) => a.id !== id),
        },
      }),
      true,
    );
    onSelectItem(null);
  };

  const setJointAxisDeg = (
    action: DirectorCharacterAction,
    bone: DirectorAnyBoneName,
    axisIndex: 0 | 1 | 2,
    degrees: number,
  ) => {
    const rad = Math.max(-2.6, Math.min(2.6, (degrees * Math.PI) / 180));
    const prevRot = action.pose?.[bone] ?? [0, 0, 0];
    const nextRot: [number, number, number] = [prevRot[0], prevRot[1], prevRot[2]];
    nextRot[axisIndex] = Math.round(rad * 1000) / 1000;
    patchAction(action.id, {
      pose: {
        ...(action.pose ?? {}),
        [bone]: nextRot,
      },
    });
  };

  const applyNamedPoseToAction = (action: DirectorCharacterAction, named: DirectorNamedPose) => {
    patchAction(action.id, {
      pose: { ...(named.pose ?? {}) },
      fingerCurl: named.fingerCurl ? { ...named.fingerCurl } : action.fingerCurl,
      headLookAt: named.headLookAt
        ? { ...named.headLookAt }
        : named.headTilt !== undefined
          ? {
              enabled: action.headLookAt?.enabled ?? false,
              target: action.headLookAt?.target ?? 'camera',
              eyeWeight: action.headLookAt?.eyeWeight ?? 0.72,
              headTilt: named.headTilt,
            }
          : action.headLookAt,
      breathing: named.breathing ? { ...named.breathing } : action.breathing,
      ik: named.ik ? (JSON.parse(JSON.stringify(named.ik)) as DirectorCharacterIK) : undefined,
    });
    setPoseStatus(`Applied pose: ${named.name}`);
  };

  const handleSavePoseToLibrary = (action: DirectorCharacterAction) => {
    const label = poseNameInput.trim() || `Pose ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '_') || `pose_${Date.now()}`;
    const poseEntry: DirectorNamedPose = {
      schemaVersion: 1,
      id,
      name: label,
      pose: { ...(action.pose ?? {}) },
      fingerCurl: action.fingerCurl,
      headTilt: action.headLookAt?.headTilt,
      headLookAt: action.headLookAt,
      breathing: action.breathing,
      ik: action.ik,
    };
    const existing = loadUserPoseLibrary().filter((p) => p.id !== id);
    saveUserPoseLibrary([...existing, poseEntry]);
    setPoseNameInput('');
    setPoseJsonText(serializeNamedPose(poseEntry));
    setLibraryVersion((v) => v + 1);
    setPoseStatus(`Saved "${label}" to Pose Library (JSON ready below).`);
  };

  const activeJointRot = active?.pose?.[selectedBone] ?? [0, 0, 0];
  const activeJointDeg: [number, number, number] = [
    Math.round((activeJointRot[0] * 180) / Math.PI),
    Math.round((activeJointRot[1] * 180) / Math.PI),
    Math.round((activeJointRot[2] * 180) / Math.PI),
  ];

  const fingerLeft = active?.fingerCurl?.left ?? 0.25;
  const fingerRight = active?.fingerCurl?.right ?? 0.25;
  const headTiltDeg = Math.round(((active?.headLookAt?.headTilt ?? 0) * 180) / Math.PI);

  return (
    <div className="space-y-2.5" data-testid="inspector-characterActions">
      {/* Pose Mode, Layout Guides, Undo/Redo & Character Spawn Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-testid="director-pose-mode-toggle"
          onClick={onTogglePoseMode}
          className={`min-h-[44px] px-3 flex items-center gap-1.5 text-xs font-mono-tabular uppercase font-semibold border cursor-pointer ${
            poseModeEnabled
              ? 'bg-[#e02458] border-[#ff8aad] text-white'
              : 'bg-[#180d13] border-[#4a2033] text-[#f0dde4]'
          }`}
        >
          <Bone className="w-4 h-4" />
          {poseModeEnabled ? 'Pose Mode ON' : 'Pose Mode'}
        </button>

        <button
          type="button"
          data-testid="director-layout-guides-toggle"
          onClick={onToggleLayoutGuides}
          className={`min-h-[44px] px-2.5 flex items-center gap-1 text-xs font-mono-tabular uppercase border cursor-pointer ${
            showLayoutGuides
              ? 'bg-[#2a1530] border-[#82baff] text-[#cbe4ff]'
              : 'bg-[#180d13] border-[#4a2033] text-[#cbb9c1]'
          }`}
        >
          <Grid className="w-4 h-4" /> Guides
        </button>

        <button
          type="button"
          aria-label="Undo pose edit"
          disabled={!canUndo}
          onClick={onUndo}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#180d13] border border-[#4a2033] text-[#f0dde4] disabled:opacity-35 cursor-pointer"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Redo pose edit"
          disabled={!canRedo}
          onClick={onRedo}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#180d13] border border-[#4a2033] text-[#f0dde4] disabled:opacity-35 cursor-pointer"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        {CHARACTER_PRESETS.map((preset) => (
          <button
            key={preset.characterId}
            type="button"
            data-testid={`director-add-char-${preset.variant}`}
            onClick={() => spawnOrKeyCharacter(preset)}
            className="min-h-[44px] px-2.5 flex items-center gap-1 bg-[#25111b] hover:bg-[#e02458] border border-[#5a253c] text-white text-xs font-mono-tabular uppercase cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {preset.label}
          </button>
        ))}
      </div>

      {/* Keyframe List Pills */}
      {actions.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {actions.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => onSelectItem(act.id)}
              className={`min-h-[38px] px-2.5 shrink-0 text-xs font-mono-tabular border cursor-pointer ${
                active?.id === act.id
                  ? 'bg-[#2c121e] border-[#ff477e] text-white'
                  : 'bg-[#160c11] border-[#3d1c2b] text-[#baa6af]'
              }`}
            >
              {act.label} · {act.clip} @ {act.t.toFixed(2)}s
            </button>
          ))}
        </div>
      )}

      {!active ? (
        <p className="text-xs font-mono-tabular text-[#a9949d]">
          Tap Elias, Escort, Pilot, or Runner above to spawn a character keyframe at {t.toFixed(2)}s.
        </p>
      ) : (
        <div className="p-2.5 bg-[#150b10] border border-[#3a1a29] space-y-3">
          {/* Actor Header Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono-tabular text-[#ff7aa2] font-semibold">
              {active.label} ({active.variant === 'elias' ? '60-bone Elias' : active.variant}) @ {active.t.toFixed(2)}s
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => patchAction(active.id, computePoseFrontOfCamera(currentCamPose, scene.dropOrigin))}
                className="min-h-[42px] px-2.5 flex items-center gap-1 bg-[#1e0f17] border border-[#4a2033] text-xs font-mono-tabular text-[#f0dde4] cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" /> Move to Cam
              </button>
              <button
                type="button"
                onClick={() =>
                  spawnOrKeyCharacter({
                    characterId: active.characterId,
                    label: active.label,
                    variant: active.variant,
                  })
                }
                className="min-h-[42px] px-2.5 flex items-center gap-1 bg-[#1e0f17] border border-[#4a2033] text-xs font-mono-tabular text-[#f0dde4] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Key Here
              </button>
              <button
                type="button"
                aria-label={active.visible ? 'Hide actor' : 'Show actor'}
                onClick={() => patchAction(active.id, { visible: !active.visible })}
                className="min-h-[42px] min-w-[42px] flex items-center justify-center bg-[#1e0f17] border border-[#4a2033] text-[#f0dde4] cursor-pointer"
              >
                {active.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
              <button
                type="button"
                aria-label="Delete character keyframe"
                onClick={() => deleteAction(active.id)}
                className="min-h-[42px] min-w-[42px] flex items-center justify-center bg-[#281016] border border-[#722238] text-[#ff7d9d] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Transform, Clip & Keyframe Easing Row */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              X (m)
              <input
                type="number"
                step={0.1}
                value={active.x}
                onChange={(e) => patchAction(active.id, { x: parseFloat(e.target.value) || 0 })}
                className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Y (m)
              <input
                type="number"
                step={0.1}
                value={active.y}
                onChange={(e) => patchAction(active.id, { y: parseFloat(e.target.value) || 0 })}
                className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Z (m)
              <input
                type="number"
                step={0.1}
                value={active.z}
                onChange={(e) => patchAction(active.id, { z: parseFloat(e.target.value) || 0 })}
                className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Yaw ({((active.yaw * 180) / Math.PI).toFixed(0)}°)
              <input
                type="range"
                min={-3.14}
                max={3.14}
                step={0.04}
                value={active.yaw}
                onChange={(e) => patchAction(active.id, { yaw: parseFloat(e.target.value) })}
                className="h-9 accent-[#e02458]"
              />
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Clip
              <select
                value={active.clip}
                onChange={(e) => patchAction(active.id, { clip: e.target.value as CharacterClipName })}
                className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              >
                {CHARACTER_CLIP_NAMES.map((clipName) => (
                  <option key={clipName} value={clipName}>
                    {clipName}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
              Pose Easing
              <select
                value={active.easing ?? 'easeInOut'}
                onChange={(e) => patchAction(active.id, { easing: e.target.value as DirectorEasing })}
                className="min-h-[40px] px-2 bg-[#0c0609] border border-[#4a2033] text-white"
              >
                {EASING_OPTIONS.map((ez) => (
                  <option key={ez} value={ez}>
                    {ez}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Starter Poses + Mirror + Reset */}
          <div className="pt-2 border-t border-[#2d1420] flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#ff9bb8] mr-1">
              Start From:
            </span>
            {(['a_pose', 'idle', 'walk', 'rooftop'] as const).map((presetKey) => (
              <button
                key={presetKey}
                type="button"
                data-testid={`pose-starter-${presetKey}`}
                onClick={() => applyNamedPoseToAction(active, getStarterPose(presetKey))}
                className="min-h-[40px] px-2.5 bg-[#1e0f17] hover:bg-[#311624] border border-[#4a2033] text-xs font-mono-tabular text-[#f0dde4] cursor-pointer"
              >
                {presetKey === 'a_pose'
                  ? 'A-Pose'
                  : presetKey === 'idle'
                    ? 'Idle'
                    : presetKey === 'walk'
                      ? 'Walk'
                      : 'Rooftop'}
              </button>
            ))}
            <button
              type="button"
              data-testid="pose-mirror-btn"
              onClick={() =>
                patchAction(active.id, {
                  pose: mirrorPoseLeftRight(active.pose ?? {}),
                  fingerCurl: active.fingerCurl
                    ? { left: active.fingerCurl.right, right: active.fingerCurl.left }
                    : undefined,
                })
              }
              className="min-h-[40px] px-2.5 flex items-center gap-1 bg-[#1d1428] border border-[#5f3d85] text-xs font-mono-tabular text-[#e8d9ff] cursor-pointer"
            >
              <FlipHorizontal className="w-3.5 h-3.5" /> Mirror L↔R
            </button>
            <button
              type="button"
              onClick={() => {
                const nextPose = { ...(active.pose ?? {}) };
                delete nextPose[selectedBone];
                delete nextPose[mirrorBoneName(selectedBone)];
                patchAction(active.id, { pose: nextPose });
              }}
              className="min-h-[40px] px-2.5 bg-[#1e0f17] border border-[#4a2033] text-xs font-mono-tabular text-[#dfd1d8] cursor-pointer"
            >
              Reset Bone
            </button>
            <button
              type="button"
              onClick={() => patchAction(active.id, { pose: {}, ik: undefined })}
              className="min-h-[40px] px-2.5 flex items-center gap-1 bg-[#281016] border border-[#722238] text-xs font-mono-tabular text-[#ff9db5] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Pose
            </button>
          </div>

          {/* 60-Bone Group Tabs & Picker */}
          <div className="space-y-2">
            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {(Object.keys(BONE_GROUPS) as BoneGroupId[]).map((gId) => (
                <button
                  key={gId}
                  type="button"
                  onClick={() => setBoneGroup(gId)}
                  className={`min-h-[38px] px-2.5 shrink-0 text-xs font-mono-tabular border cursor-pointer ${
                    boneGroup === gId
                      ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                      : 'bg-[#170c12] border-[#3d1c2b] text-[#baa6af]'
                  }`}
                >
                  {BONE_GROUPS[gId].label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {BONE_GROUPS[boneGroup].bones.map((boneName) => {
                const rot = active.pose?.[boneName];
                const edited =
                  Boolean(rot) &&
                  (Math.abs(rot![0]) > 0.01 || Math.abs(rot![1]) > 0.01 || Math.abs(rot![2]) > 0.01);
                return (
                  <button
                    key={boneName}
                    type="button"
                    onClick={() => onSelectBone(boneName)}
                    className={`min-h-[40px] px-2.5 shrink-0 text-xs font-mono-tabular border cursor-pointer ${
                      selectedBone === boneName
                        ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                        : edited
                          ? 'bg-[#2a1320] border-[#8c2c4d] text-[#ffd4e2]'
                          : 'bg-[#170c12] border-[#3d1c2b] text-[#baa6af]'
                    }`}
                  >
                    {boneName}
                  </button>
                );
              })}
            </div>

            {/* Big X/Y/Z Sliders + Fine (1°) & Coarse (10°) Step Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['X (Pitch)', 'Y (Yaw)', 'Z (Roll)'] as const).map((axisLabel, idx) => {
                const ax = idx as 0 | 1 | 2;
                const deg = activeJointDeg[ax];
                return (
                  <div
                    key={axisLabel}
                    className="p-2 bg-[#10080c] border border-[#3a1a29] space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-mono-tabular">
                      <span className="text-[#f0dde4] font-semibold">
                        {selectedBone} · {axisLabel}
                      </span>
                      <span className="text-[#ff7aa2]">{deg}°</span>
                    </div>
                    <input
                      type="range"
                      aria-label={`${selectedBone} ${axisLabel}`}
                      min={-135}
                      max={135}
                      step={1}
                      value={deg}
                      onChange={(e) =>
                        setJointAxisDeg(active, selectedBone, ax, parseFloat(e.target.value))
                      }
                      className="w-full h-9 accent-[#e02458]"
                    />
                    <div className="grid grid-cols-4 gap-1">
                      {[-10, -1, 1, 10].map((delta) => (
                        <button
                          key={delta}
                          type="button"
                          onClick={() => setJointAxisDeg(active, selectedBone, ax, deg + delta)}
                          className="min-h-[36px] bg-[#1e0f17] hover:bg-[#341626] border border-[#4a2033] text-[11px] font-mono-tabular text-[#e6d5dc] cursor-pointer"
                        >
                          {delta > 0 ? `+${delta}°` : `${delta}°`}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Finger Curl L/R + Head Tilt + Head/Eye Look-At + Breathing/Weight Shift */}
          <div className="pt-2 border-t border-[#2d1420] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-2 bg-[#10080c] border border-[#3a1a29] space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#ff9bb8]">
                <Hand className="w-3.5 h-3.5" /> Hands &amp; Head Expression
              </div>
              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                <span>L Finger Curl: {Math.round(fingerLeft * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={fingerLeft}
                  onChange={(e) =>
                    patchAction(active.id, {
                      fingerCurl: { left: parseFloat(e.target.value), right: fingerRight },
                    })
                  }
                  className="h-8 accent-[#e02458]"
                />
              </label>
              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                <span>R Finger Curl: {Math.round(fingerRight * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={fingerRight}
                  onChange={(e) =>
                    patchAction(active.id, {
                      fingerCurl: { left: fingerLeft, right: parseFloat(e.target.value) },
                    })
                  }
                  className="h-8 accent-[#e02458]"
                />
              </label>
              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                <span>Head Tilt: {headTiltDeg}°</span>
                <input
                  type="range"
                  min={-30}
                  max={30}
                  step={1}
                  value={headTiltDeg}
                  onChange={(e) =>
                    patchAction(active.id, {
                      headLookAt: {
                        enabled: active.headLookAt?.enabled ?? false,
                        target: active.headLookAt?.target ?? 'camera',
                        eyeWeight: active.headLookAt?.eyeWeight ?? 0.72,
                        headTilt: (parseFloat(e.target.value) * Math.PI) / 180,
                      },
                    })
                  }
                  className="h-8 accent-[#e02458]"
                />
              </label>
            </div>

            <div className="p-2 bg-[#10080c] border border-[#3a1a29] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    patchAction(active.id, {
                      headLookAt: {
                        enabled: !(active.headLookAt?.enabled ?? false),
                        target: active.headLookAt?.target ?? 'camera',
                        eyeWeight: active.headLookAt?.eyeWeight ?? 0.72,
                        headTilt: active.headLookAt?.headTilt ?? 0,
                      },
                    })
                  }
                  className={`min-h-[40px] px-3 text-xs font-mono-tabular border cursor-pointer ${
                    active.headLookAt?.enabled
                      ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                      : 'bg-[#1b0e14] border-[#4a2033] text-[#d6c2cb]'
                  }`}
                >
                  Look-At Camera {active.headLookAt?.enabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    patchAction(active.id, {
                      breathing: {
                        enabled: !(active.breathing?.enabled ?? false),
                        intensity: active.breathing?.intensity ?? 1.0,
                        weightShift: active.breathing?.weightShift ?? 0.85,
                      },
                    })
                  }
                  className={`min-h-[40px] px-3 text-xs font-mono-tabular border cursor-pointer ${
                    active.breathing?.enabled
                      ? 'bg-[#2a1530] border-[#82baff] text-[#cbe4ff] font-semibold'
                      : 'bg-[#1b0e14] border-[#4a2033] text-[#d6c2cb]'
                  }`}
                >
                  Breathing + Shift {active.breathing?.enabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                <span>
                  Breathing Intensity: {Math.round((active.breathing?.intensity ?? 1.0) * 100)}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={active.breathing?.intensity ?? 1.0}
                  onChange={(e) =>
                    patchAction(active.id, {
                      breathing: {
                        enabled: true,
                        intensity: parseFloat(e.target.value),
                        weightShift: active.breathing?.weightShift ?? 0.85,
                      },
                    })
                  }
                  className="h-8 accent-[#64b0ff]"
                />
              </label>

              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                <span>
                  Weight Shift: {Math.round((active.breathing?.weightShift ?? 0.85) * 100)}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={active.breathing?.weightShift ?? 0.85}
                  onChange={(e) =>
                    patchAction(active.id, {
                      breathing: {
                        enabled: true,
                        intensity: active.breathing?.intensity ?? 1.0,
                        weightShift: parseFloat(e.target.value),
                      },
                    })
                  }
                  className="h-8 accent-[#64b0ff]"
                />
              </label>
            </div>
          </div>

          {/* 2-Bone IK Handles Controls (Hands & Feet) */}
          <div className="pt-2 border-t border-[#2d1420] space-y-2">
            <span className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#ffb84d] block">
              2-Bone IK Handles (Drag Amber Diamonds in Pose Mode or Adjust Swivel)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {([
                { id: 'leftHand', label: 'L Hand IK' },
                { id: 'rightHand', label: 'R Hand IK' },
                { id: 'leftFoot', label: 'L Foot IK' },
                { id: 'rightFoot', label: 'R Foot IK' },
              ] as { id: IkEndEffectorId; label: string }[]).map((eff) => {
                const handle = active.ik?.[eff.id];
                const enabled = Boolean(handle?.enabled);
                const swivelDeg = Math.round(((handle?.swivel ?? 0) * 180) / Math.PI);
                return (
                  <div
                    key={eff.id}
                    className="p-2 bg-[#10080c] border border-[#3a1a29] space-y-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const livePos =
                          getEffectorWorldPosition?.(active.characterId, eff.id) ??
                          [active.x, active.y + (eff.id.includes('Hand') ? 1.0 : 0.1), active.z];
                        patchAction(active.id, {
                          ik: {
                            ...(active.ik ?? {}),
                            [eff.id]: {
                              enabled: !enabled,
                              target: handle?.target ?? livePos,
                              swivel: handle?.swivel ?? 0,
                            },
                          },
                        });
                      }}
                      className={`w-full min-h-[38px] px-2 text-xs font-mono-tabular border cursor-pointer ${
                        enabled
                          ? 'bg-[#ffb340] border-white text-black font-bold'
                          : 'bg-[#1a0d13] border-[#4a2033] text-[#d6c2cb]'
                      }`}
                    >
                      {eff.label}: {enabled ? 'ON' : 'OFF'}
                    </button>
                    {enabled && (
                      <label className="text-[11px] font-mono-tabular text-[#cbb9c1] flex flex-col gap-0.5">
                        Swivel: {swivelDeg}°
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={5}
                          value={swivelDeg}
                          onChange={(e) =>
                            patchAction(active.id, {
                              ik: {
                                ...(active.ik ?? {}),
                                [eff.id]: {
                                  enabled: true,
                                  target: handle?.target ?? [active.x, active.y + 1, active.z],
                                  swivel: (parseFloat(e.target.value) * Math.PI) / 180,
                                },
                              },
                            })
                          }
                          className="h-7 accent-[#ffb340]"
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Named Pose Library (.pose.json) */}
          <div className="pt-2 border-t border-[#2d1420] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#ff9bb8]">
                Pose Library (src/director/poses/*.pose.json)
              </span>
              <button
                type="button"
                onClick={() => {
                  const poseObj: DirectorNamedPose = {
                    schemaVersion: 1,
                    id: poseNameInput.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'custom_pose',
                    name: poseNameInput.trim() || `${active.label} Pose`,
                    pose: { ...(active.pose ?? {}) },
                    fingerCurl: active.fingerCurl,
                    headTilt: active.headLookAt?.headTilt,
                    headLookAt: active.headLookAt,
                    breathing: active.breathing,
                    ik: active.ik,
                  };
                  setPoseJsonText(serializeNamedPose(poseObj));
                  setShowPoseJsonBox((v) => !v);
                }}
                className="min-h-[38px] px-2.5 flex items-center gap-1 bg-[#1e0f17] border border-[#4a2033] text-xs font-mono-tabular text-[#f0dde4] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> {showPoseJsonBox ? 'Hide JSON' : 'Pose JSON'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {availablePoses.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyNamedPoseToAction(active, p)}
                  className="min-h-[38px] px-2.5 bg-[#1b0e15] hover:bg-[#e02458] border border-[#4a2033] text-xs font-mono-tabular text-[#f1e5eb] cursor-pointer"
                >
                  {p.name}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                placeholder="New pose name..."
                value={poseNameInput}
                onChange={(e) => setPoseNameInput(e.target.value)}
                className="min-h-[40px] flex-1 min-w-[160px] px-2.5 bg-[#0c0609] border border-[#4a2033] text-xs font-mono-tabular text-white"
              />
              <button
                type="button"
                onClick={() => handleSavePoseToLibrary(active)}
                className="min-h-[40px] px-3 flex items-center gap-1 bg-[#e02458] hover:bg-[#ff366d] text-white text-xs font-mono-tabular uppercase font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save Pose
              </button>
            </div>

            {showPoseJsonBox && (
              <div className="space-y-1.5">
                <textarea
                  rows={5}
                  value={poseJsonText}
                  onChange={(e) => setPoseJsonText(e.target.value)}
                  className="w-full p-2 bg-[#080406] border border-[#4a2033] font-mono-tabular text-[11px] text-[#e7dae0]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const parsed = parseNamedPoseJson(poseJsonText);
                    if (!parsed.ok) {
                      setPoseStatus(parsed.error);
                      return;
                    }
                    applyNamedPoseToAction(active, parsed.pose);
                  }}
                  className="min-h-[38px] px-3 bg-[#24121b] border border-[#ff477e] text-xs font-mono-tabular text-white cursor-pointer"
                >
                  Apply Pasted Pose JSON
                </button>
              </div>
            )}

            {poseStatus && (
              <p className="text-[11px] font-mono-tabular text-[#ff9bb8]">{poseStatus}</p>
            )}
          </div>

          <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
            Note for AI (prefix NEEDS: for DIRECTOR_TODO.md)
            <input
              type="text"
              placeholder="NEEDS: new animation, Elias slowly looks up at the helicopter, 3 seconds"
              value={active.note ?? ''}
              onChange={(e) => patchAction(active.id, { note: e.target.value })}
              className="min-h-[40px] px-2.5 bg-[#0c0609] border border-[#4a2033] text-white"
            />
          </label>
        </div>
      )}
    </div>
  );
}
