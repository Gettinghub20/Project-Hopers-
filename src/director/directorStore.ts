import act1DropSceneJson from './scenes/act1_scene1_drop.scene.json';
import mainMenuSceneJson from './scenes/main-menu.scene.json';
import titleSceneJson from './scenes/title.scene.json';
import {
  DIRECTOR_AUTOSAVE_STORAGE_KEY,
  DIRECTOR_DEFAULT_FOV,
  DIRECTOR_TIMELINE_FPS,
} from './config';
import type { DirectorActorPool } from './directorActors';
import type { FreeCamInput, FreeCamPose } from './freeCamPhysics';
import { createEmptyFreeCamInput } from './freeCamPhysics';
import {
  cloneDirectorScene,
  parseDirectorSceneJson,
  sampleDirectorCameraKeys,
  sampleScalarTrack,
  sampleTimeOfDayTrack,
  sampleWeatherTrack,
  serializeDirectorScene,
  validateDirectorScene,
} from './sceneSerializer';
import type { CharacterClipName } from '../game/characterClips';
import type {
  DirectorAnyBoneName,
  DirectorCameraKeyframe,
  DirectorCharacterAction,
  DirectorScene,
  DirectorSoundCueType,
  DirectorTrackId,
} from './types';

export interface DirectorSceneCatalogEntry {
  id: 'act1_scene1_drop' | 'main-menu' | 'title';
  label: string;
  factory: unknown;
}

export const DIRECTOR_SCENE_CATALOG: readonly DirectorSceneCatalogEntry[] = [
  {
    id: 'act1_scene1_drop',
    label: 'Act 1 · Heli Drop',
    factory: act1DropSceneJson,
  },
  {
    id: 'main-menu',
    label: 'Main Menu · Rooftop',
    factory: mainMenuSceneJson,
  },
  {
    id: 'title',
    label: 'Title Screen · Rooftop',
    factory: titleSceneJson,
  },
];

export type DirectorSceneId = DirectorSceneCatalogEntry['id'];

function getAutosaveKeyForScene(sceneId: string): string {
  return sceneId === 'act1_scene1_drop'
    ? DIRECTOR_AUTOSAVE_STORAGE_KEY
    : `${DIRECTOR_AUTOSAVE_STORAGE_KEY}:${sceneId}`;
}

export interface DirectorRenderCaptureOptions {
  width: number;
  height: number;
  ps2Filter: 'full' | 'off';
  mode: 'still' | 'turntable';
  durationSec?: number;
}

export interface DirectorRuntimeBridge {
  open: boolean;
  activeSceneId: string;
  scene: DirectorScene;
  t: number;
  playing: boolean;
  loop: boolean;
  speedMultiplier: number;
  freeCamEnabled: boolean;
  freeCamPose: FreeCamPose;
  freeCamInput: FreeCamInput;
  selectedTrack: DirectorTrackId;
  selectedItemId: string | null;
  poseModeEnabled: boolean;
  selectedBone: DirectorAnyBoneName;
  showLayoutGuides: boolean;
  undoStack: DirectorScene[];
  redoStack: DirectorScene[];
  recordingTake: boolean;
  recordSampleAccum: number;
  recordStartT: number;
  recordLastSampleT: number;
  recordLastClip: CharacterClipName | null;
  recordInitialPlaced: boolean;
  recordedTakeKeys: DirectorCharacterAction[];
  pendingAuditionCue: DirectorSoundCueType | null;
  lastPlayedCueIds: Set<string>;
  snapFreeCamRequested: boolean;
  evaluatedSceneCam: FreeCamPose;
  actorPoolRef: DirectorActorPool | null;
  viewportSize: { width: number; height: number };
  activeCameraRef: unknown;
  renderCaptureFn:
    | ((opts: DirectorRenderCaptureOptions) => Promise<{ ok: boolean; note: string }>)
    | null;
  reloadClipsFn?: (() => void) | null;
  onSceneChangedCallback?: (() => void) | null;
}

export function getFactoryDirectorSceneById(sceneId: string): DirectorScene {
  const entry =
    DIRECTOR_SCENE_CATALOG.find((e) => e.id === sceneId) ??
    DIRECTOR_SCENE_CATALOG[0];
  const validated = validateDirectorScene(entry.factory);
  if (validated.ok) return validated.scene;
  return cloneDirectorScene(entry.factory as DirectorScene);
}

export function loadDirectorSceneById(sceneId: string): DirectorScene {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(getAutosaveKeyForScene(sceneId));
      if (saved) {
        const parsed = parseDirectorSceneJson(saved);
        if (parsed.ok) return parsed.scene;
      }
    }
  } catch {
    // Ignore storage issues
  }
  return getFactoryDirectorSceneById(sceneId);
}

export function loadInitialDirectorScene(): DirectorScene {
  return loadDirectorSceneById('act1_scene1_drop');
}

export function getFactoryAct1DirectorScene(): DirectorScene {
  return getFactoryDirectorSceneById('act1_scene1_drop');
}

export function saveDirectorAutosave(scene: DirectorScene): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        getAutosaveKeyForScene(scene.id),
        serializeDirectorScene(scene),
      );
    }
  } catch {
    // Ignore quota errors
  }
}

export function switchBridgeScene(
  bridge: DirectorRuntimeBridge,
  sceneId: string,
): DirectorScene {
  const next = loadDirectorSceneById(sceneId);
  bridge.activeSceneId = next.id;
  bridge.scene = next;
  bridge.t = 0;
  bridge.playing = false;
  bridge.undoStack = [];
  bridge.redoStack = [];
  bridge.lastPlayedCueIds.clear();
  const cam0 = next.tracks.camera[0];
  bridge.freeCamPose = cam0
    ? {
        px: cam0.px,
        py: cam0.py,
        pz: cam0.pz,
        yaw: cam0.yaw,
        pitch: cam0.pitch,
        roll: cam0.roll,
        fov: cam0.fov,
      }
    : {
        px: next.dropOrigin.x + 2.6,
        py: next.dropOrigin.y + 2.0,
        pz: next.dropOrigin.z + 2.8,
        yaw: 0.5,
        pitch: -0.25,
        roll: 0,
        fov: next.baseFov || DIRECTOR_DEFAULT_FOV,
      };
  const firstAction = next.tracks.characterActions[0];
  if (firstAction) {
    bridge.selectedItemId = firstAction.id;
  } else {
    bridge.selectedItemId = cam0?.id ?? null;
  }
  return next;
}

export function pushBridgeUndoSnapshot(
  bridge: DirectorRuntimeBridge,
  maxDepth = 24,
): void {
  bridge.undoStack.push(cloneDirectorScene(bridge.scene));
  if (bridge.undoStack.length > maxDepth) {
    bridge.undoStack.shift();
  }
  bridge.redoStack = [];
}

export function createDirectorBridge(): DirectorRuntimeBridge {
  const scene = loadInitialDirectorScene();
  return {
    open: false,
    activeSceneId: scene.id,
    scene,
    t: 0,
    playing: false,
    loop: true,
    speedMultiplier: 1.0,
    freeCamEnabled: false,
    freeCamPose: {
      px: scene.dropOrigin.x + 4.5,
      py: scene.dropOrigin.y + 3.2,
      pz: scene.dropOrigin.z + 6.0,
      yaw: 0.45,
      pitch: -0.22,
      roll: 0,
      fov: scene.baseFov || DIRECTOR_DEFAULT_FOV,
    },
    freeCamInput: createEmptyFreeCamInput(),
    selectedTrack: 'camera',
    selectedItemId: null,
    poseModeEnabled: false,
    selectedBone: 'spine_03',
    showLayoutGuides: false,
    undoStack: [],
    redoStack: [],
    recordingTake: false,
    recordSampleAccum: 0,
    recordStartT: 0,
    recordLastSampleT: -1,
    recordLastClip: null,
    recordInitialPlaced: false,
    recordedTakeKeys: [],
    pendingAuditionCue: null,
    lastPlayedCueIds: new Set<string>(),
    snapFreeCamRequested: false,
    evaluatedSceneCam: {
      px: scene.dropOrigin.x,
      py: scene.dropOrigin.y + 1.6,
      pz: scene.dropOrigin.z,
      yaw: 0,
      pitch: 0,
      roll: 0,
      fov: scene.baseFov || DIRECTOR_DEFAULT_FOV,
    },
    actorPoolRef: null,
    viewportSize: { width: 1280, height: 720 },
    activeCameraRef: null,
    renderCaptureFn: null,
    onSceneChangedCallback: null,
  };
}

export function stepTimelineTime(
  currentT: number,
  dt: number,
  duration: number,
  speedMultiplier: number,
  loop: boolean,
): { nextT: number; stillPlaying: boolean; wrapped: boolean } {
  const safeDur = Math.max(0.1, duration);
  let nextT = currentT + dt * speedMultiplier;
  if (nextT >= safeDur) {
    if (loop) {
      return { nextT: nextT % safeDur, stillPlaying: true, wrapped: true };
    }
    return { nextT: safeDur, stillPlaying: false, wrapped: false };
  }
  if (nextT < 0) nextT = 0;
  return { nextT, stillPlaying: true, wrapped: false };
}

export function stepOneFrameTime(
  currentT: number,
  direction: 1 | -1,
  duration: number,
  fps = DIRECTOR_TIMELINE_FPS,
): number {
  const step = 1 / Math.max(1, fps);
  return Math.max(0, Math.min(duration, Math.round((currentT + direction * step) * 1000) / 1000));
}

export function makeCameraKeyframeFromPose(
  t: number,
  pose: FreeCamPose,
  id = `cam_${Date.now().toString(36)}`,
): DirectorCameraKeyframe {
  return {
    id,
    t: Math.round(t * 1000) / 1000,
    px: Math.round(pose.px * 1000) / 1000,
    py: Math.round(pose.py * 1000) / 1000,
    pz: Math.round(pose.pz * 1000) / 1000,
    yaw: Math.round(pose.yaw * 10000) / 10000,
    pitch: Math.round(pose.pitch * 10000) / 10000,
    roll: Math.round(pose.roll * 10000) / 10000,
    fov: Math.round(pose.fov * 10) / 10,
    easing: 'easeInOut',
    shake: 0,
  };
}

export function evaluateDirectorOverridesAtTime(
  scene: DirectorScene,
  t: number,
) {
  const cam = sampleDirectorCameraKeys(scene.tracks.camera, t);
  const timeOfDay = sampleTimeOfDayTrack(scene.tracks.timeOfDay, t, 5.0);
  const wx = sampleWeatherTrack(scene.tracks.weather, t);
  const letterbox = sampleScalarTrack(scene.tracks.letterbox, t);
  const fade = sampleScalarTrack(scene.tracks.fade, t);
  return {
    cam,
    timeOfDay,
    weather: wx,
    letterbox,
    fade,
  };
}
