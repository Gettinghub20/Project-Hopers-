import type { CharacterClipName, StandardBoneName } from '../game/characterClips';
import type { CharacterVariant } from '../game/characterRig';
import type { Elias60BoneName } from '../game/eliasModel';

export type DirectorEasing = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut';

export type DirectorSoundCueType =
  | 'radio_squelch'
  | 'cabin_hit'
  | 'deck_impact'
  | 'pack_thud'
  | 'thunder'
  | 'muffled_grunt'
  | 'sack_scrape'
  | 'zip_tie_snap';

export type DirectorTrackId =
  | 'camera'
  | 'subtitles'
  | 'timeOfDay'
  | 'weather'
  | 'letterbox'
  | 'fade'
  | 'soundCues'
  | 'characterActions'
  | 'lights';

export interface DirectorCameraKeyframe {
  id: string;
  t: number;
  px: number;
  py: number;
  pz: number;
  yaw: number;
  pitch: number;
  roll: number;
  fov: number;
  easing: DirectorEasing;
  shake: number;
  note?: string;
}

export interface DirectorLegacyShotDef {
  id?: string;
  start: number;
  end: number;
  px: number;
  py: number;
  pz: number;
  driftX?: number;
  driftZ?: number;
  pushZ?: number;
  target: 'cabin' | 'heli' | 'elias';
  tx?: number;
  ty?: number;
  tz?: number;
  fovOffset?: number;
  shake?: number;
  note?: string;
}

export interface DirectorSubtitleDef {
  id: string;
  start: number;
  end: number;
  speaker: string;
  text: string;
  note?: string;
}

export interface DirectorTitleCardDef {
  start: number;
  end: number;
  eyebrow: string;
  title: string;
  subtitle: string;
}

export interface DirectorMissionStampDef {
  start: number;
  end: number;
  header: string;
  lines: [string, string, string];
}

export interface DirectorTimeOfDayKeyframe {
  id: string;
  t: number;
  timeOfDay: number; // 0..24 hours
  note?: string;
}

export interface DirectorWeatherKeyframe {
  id: string;
  t: number;
  cloudFullness: number; // 0..0.98
  rainIntensity: number; // 0..1
  lightning: number; // 0..1 strike pulse at this keyframe
  note?: string;
}

export interface DirectorScalarKeyframe {
  id: string;
  t: number;
  value: number; // 0..1
  note?: string;
}

export interface DirectorSoundCue {
  id: string;
  t: number;
  type: DirectorSoundCueType;
  label?: string;
  note?: string;
}

export type DirectorAnyBoneName = Elias60BoneName | StandardBoneName;

export type DirectorBonePose = Partial<
  Record<DirectorAnyBoneName, [number, number, number]>
>;

export interface DirectorIKHandleTarget {
  enabled: boolean;
  target: [number, number, number];
  swivel: number;
}

export interface DirectorCharacterIK {
  leftHand?: DirectorIKHandleTarget;
  rightHand?: DirectorIKHandleTarget;
  leftFoot?: DirectorIKHandleTarget;
  rightFoot?: DirectorIKHandleTarget;
}

export interface DirectorHeadLookAtConfig {
  enabled: boolean;
  target?: [number, number, number] | 'camera';
  eyeWeight?: number; // 0..1
  headTilt?: number; // radians Z-roll tilt
}

export interface DirectorBreathingConfig {
  enabled: boolean;
  intensity: number; // 0..2
  weightShift: number; // 0..2
}

export interface DirectorSceneLightsConfig {
  sunIntensity: number;
  sunColor: string;
  sunAzimuth: number; // degrees
  sunElevation: number; // degrees
  rimIntensity: number;
  rimColor: string;
  rimAzimuth: number; // degrees
  hemiIntensity: number;
}

export interface DirectorScenePostFxConfig {
  ps2Filter: 'auto' | 'full' | 'light' | 'off';
  fogDensityMult: number;
  vignette: number;
  exposure: number;
}

export interface DirectorNamedPose {
  schemaVersion: 1;
  id: string;
  name: string;
  description?: string;
  pose: DirectorBonePose;
  fingerCurl?: { left: number; right: number };
  headTilt?: number;
  headLookAt?: DirectorHeadLookAtConfig;
  breathing?: DirectorBreathingConfig;
  ik?: DirectorCharacterIK;
}

export interface DirectorCharacterAction {
  id: string;
  t: number;
  characterId: string;
  label: string;
  variant: CharacterVariant;
  x: number;
  y: number;
  z: number;
  yaw: number;
  clip: CharacterClipName;
  visible: boolean;
  easing?: DirectorEasing;
  pose?: DirectorBonePose;
  fingerCurl?: { left: number; right: number };
  headLookAt?: DirectorHeadLookAtConfig;
  breathing?: DirectorBreathingConfig;
  ik?: DirectorCharacterIK;
  note?: string;
}

export interface DirectorRagdollConfig {
  startTime: number;
  endTime: number;
  walkEndTime?: number;
  config: {
    startPos: { x: number; y: number; z: number };
    startVel: { x: number; y: number; z: number };
    targetLandPos: { x: number; y: number; z: number };
    groundY: number;
    duration: number;
    recoveryStartLocal: number;
    finalYaw: number;
    seed: number;
  };
}

export interface DirectorScene {
  schemaVersion: 1;
  id: string;
  title: string;
  sceneKind?: 'cutscene' | 'menu' | 'title';
  note?: string;
  duration: number;
  baseFov: number;
  cabinEndTime: number;
  heliExitTime: number;
  sackOffTime: number;
  hasHeli: boolean;
  initialYaw?: number;
  location?: { x: number; y: number; z: number; label?: string };
  cameraDrift?: { enabled: boolean; amp: number; speed: number };
  lights?: DirectorSceneLightsConfig;
  postFx?: DirectorScenePostFxConfig;
  dropOrigin: { x: number; y: number; z: number };
  packStart: { x: number; y: number; z: number };
  packEnd: { x: number; y: number; z: number };
  packWindow: { start: number; duration: number };
  ragdollDrop?: DirectorRagdollConfig;
  // Legacy/baseline shot + look tracks preserved for exact Act 1 playback parity
  shots: DirectorLegacyShotDef[];
  lookKeys: number[][];
  heliKeys: number[][];
  timeScaleKeys: number[][];
  titleCards: DirectorTitleCardDef[];
  missionStamps: DirectorMissionStampDef[];
  // Director timeline tracks
  tracks: {
    camera: DirectorCameraKeyframe[];
    subtitles: DirectorSubtitleDef[];
    timeOfDay: DirectorTimeOfDayKeyframe[];
    weather: DirectorWeatherKeyframe[];
    letterbox: DirectorScalarKeyframe[];
    fade: DirectorScalarKeyframe[];
    soundCues: DirectorSoundCue[];
    characterActions: DirectorCharacterAction[];
  };
}

export interface SampledDirectorCamera {
  px: number;
  py: number;
  pz: number;
  yaw: number;
  pitch: number;
  roll: number;
  fov: number;
  shake: number;
}

export interface SampledDirectorActorState {
  characterId: string;
  label: string;
  variant: CharacterVariant;
  x: number;
  y: number;
  z: number;
  yaw: number;
  clip: CharacterClipName;
  visible: boolean;
  pose: DirectorBonePose;
  fingerCurl?: { left: number; right: number };
  headLookAt?: DirectorHeadLookAtConfig;
  breathing?: DirectorBreathingConfig;
  ik?: DirectorCharacterIK;
}
