import * as THREE from 'three';
import {
  getBuiltinClipDataMap,
  getClipDataMap,
} from '../director/clipLibrary';
import { DIRECTOR_MODE_ENABLED } from '../director/config';
import type { MovementState } from './types';

export type StandardBoneName =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'leftShoulder'
  | 'leftUpperArm'
  | 'leftForearm'
  | 'leftHand'
  | 'rightShoulder'
  | 'rightUpperArm'
  | 'rightForearm'
  | 'rightHand'
  | 'leftThigh'
  | 'leftShin'
  | 'leftFoot'
  | 'leftToe'
  | 'rightThigh'
  | 'rightShin'
  | 'rightFoot'
  | 'rightToe';

export const STANDARD_BONE_NAMES: readonly StandardBoneName[] = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'leftShoulder',
  'leftUpperArm',
  'leftForearm',
  'leftHand',
  'rightShoulder',
  'rightUpperArm',
  'rightForearm',
  'rightHand',
  'leftThigh',
  'leftShin',
  'leftFoot',
  'leftToe',
  'rightThigh',
  'rightShin',
  'rightFoot',
  'rightToe',
] as const;

export type CharacterClipName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'skidStop'
  | 'crouchIdle'
  | 'crouchWalk'
  | 'jump'
  | 'jumpShort'
  | 'fall'
  | 'land'
  | 'landHard'
  | 'roll'
  | 'diveRoll'
  | 'vault'
  | 'speedVault'
  | 'lazyVault'
  | 'kongVault'
  | 'mantle'
  | 'mantleSlow'
  | 'balanceCrouch'
  | 'hang'
  | 'ledgeCatch'
  | 'braceHang'
  | 'ledgeHop'
  | 'dropToHang'
  | 'shimmy'
  | 'pipeClimb'
  | 'ladderClimb'
  | 'ladderSlide'
  | 'fenceClimb'
  | 'collapsed'
  | 'getUp'
  | 'deadSplat';

export const CHARACTER_CLIP_NAMES: readonly CharacterClipName[] = [
  'idle',
  'walk',
  'run',
  'sprint',
  'skidStop',
  'crouchIdle',
  'crouchWalk',
  'jump',
  'jumpShort',
  'fall',
  'land',
  'landHard',
  'roll',
  'diveRoll',
  'vault',
  'speedVault',
  'lazyVault',
  'kongVault',
  'mantle',
  'mantleSlow',
  'balanceCrouch',
  'hang',
  'ledgeCatch',
  'braceHang',
  'ledgeHop',
  'dropToHang',
  'shimmy',
  'pipeClimb',
  'ladderClimb',
  'ladderSlide',
  'fenceClimb',
  'collapsed',
  'getUp',
  'deadSplat',
] as const;

export interface BoneTrackData {
  /** Keyframes of [timeSec, rx, ry, rz] Euler XYZ radians */
  rot?: ReadonlyArray<readonly [number, number, number, number]>;
  /** Optional local bone position offset keyframes [timeSec, dx, dy, dz] added to rest position */
  posOffset?: ReadonlyArray<readonly [number, number, number, number]>;
}

export interface EditableClipDef {
  duration: number;
  loop: boolean;
  bones: Partial<Record<StandardBoneName, BoneTrackData>>;
}

export interface ClipSelectionContext {
  isSkidStopping?: boolean;
  landingRecoveryTimer?: number;
  landingKind?: 'none' | 'light' | 'hard';
  jumpKind?: 'run' | 'short';
  mantleVariant?: 'fast' | 'slow';
  balanceCrouchTimer?: number;
}

/**
 * Editable keyframe animation library loaded directly from `src/director/clips/*.clip.json`.
 * Rotations are local YXZ Euler radians relative to the anatomical T/A-down bind pose
 * (arms hang straight down along -Y in bind pose, legs straight down along -Y, facing -Z).
 */
export const CHARACTER_CLIP_DATA: Record<CharacterClipName, EditableClipDef> =
  getBuiltinClipDataMap();

export function getActiveCharacterClipData(): Record<
  CharacterClipName,
  EditableClipDef
> {
  return DIRECTOR_MODE_ENABLED ? getClipDataMap(true) : CHARACTER_CLIP_DATA;
}

const _tmpEuler = new THREE.Euler();
const _tmpQuat = new THREE.Quaternion();

/**
 * Builds Three.js AnimationClips from the editable keyframe tables, binding optional
 * position offsets relative to each bone's rest position.
 */
export function buildCharacterAnimationClips(
  restBonePositions?: Partial<
    Record<StandardBoneName, readonly [number, number, number]>
  >,
  boneNameMap?: Partial<Record<StandardBoneName, string>>,
  clipTable?: Record<CharacterClipName, EditableClipDef>,
): Record<CharacterClipName, THREE.AnimationClip> {
  const clips = {} as Record<CharacterClipName, THREE.AnimationClip>;
  const sourceData = clipTable ?? getActiveCharacterClipData();

  for (const clipName of CHARACTER_CLIP_NAMES) {
    const def = sourceData[clipName] ?? CHARACTER_CLIP_DATA[clipName];
    const tracks: THREE.KeyframeTrack[] = [];

    for (const [boneKey, trackData] of Object.entries(def.bones) as [
      StandardBoneName,
      BoneTrackData,
    ][]) {
      const targetName = boneNameMap?.[boneKey] ?? boneKey;
      if (trackData.rot && trackData.rot.length > 0) {
        const times: number[] = [];
        const values: number[] = [];
        for (const [t, rx, ry, rz] of trackData.rot) {
          times.push(t);
          _tmpEuler.set(rx, ry, rz, 'YXZ');
          _tmpQuat.setFromEuler(_tmpEuler);
          values.push(_tmpQuat.x, _tmpQuat.y, _tmpQuat.z, _tmpQuat.w);
        }
        tracks.push(
          new THREE.QuaternionKeyframeTrack(
            `${targetName}.quaternion`,
            times,
            values,
          ),
        );
      }
      if (trackData.posOffset && trackData.posOffset.length > 0) {
        const rest = restBonePositions?.[boneKey] ?? [0, 0, 0];
        const times: number[] = [];
        const values: number[] = [];
        for (const [t, dx, dy, dz] of trackData.posOffset) {
          times.push(t);
          values.push(rest[0] + dx, rest[1] + dy, rest[2] + dz);
        }
        tracks.push(
          new THREE.VectorKeyframeTrack(
            `${targetName}.position`,
            times,
            values,
          ),
        );
      }
    }

    clips[clipName] = new THREE.AnimationClip(clipName, def.duration, tracks);
  }

  return clips;
}

/**
 * Pure AnimationMixer state selector mapping gameplay simulation states to clip names.
 */
export function mapMovementStateToClip(
  moveState: MovementState,
  horizSpeed: number,
  sprintBlend: number,
  vy: number,
  ctx?: ClipSelectionContext,
): CharacterClipName {
  switch (moveState) {
    case 'dead_splat':
      return 'deadSplat';
    case 'collapsed':
      return 'collapsed';
    case 'getting_up':
      return 'getUp';
    case 'rolling':
      return 'roll';
    case 'diveRoll':
      return 'diveRoll';
    case 'speedVault':
      return 'speedVault';
    case 'lazyVault':
      return 'lazyVault';
    case 'kongVault':
      return 'kongVault';
    case 'vaulting':
    case 'fenceSwingOver':
      return 'vault';
    case 'mantling':
      return ctx?.mantleVariant === 'slow' ? 'mantleSlow' : 'mantle';
    case 'ledgeCatch':
      return 'ledgeCatch';
    case 'ledgeHop':
      return 'ledgeHop';
    case 'dropToHang':
      return 'dropToHang';
    case 'braceHang':
      return horizSpeed > 0.12 ? 'shimmy' : 'braceHang';
    case 'hanging':
      return horizSpeed > 0.12 ? 'shimmy' : 'hang';
    case 'pipeClimbing':
    case 'pipeSliding':
      return 'pipeClimb';
    case 'ladderClimbing':
      return 'ladderClimb';
    case 'ladderSliding':
      return 'ladderSlide';
    case 'fenceClimbing':
      return 'fenceClimb';
    case 'sliding':
      return 'land';
    case 'crouching':
      return horizSpeed > 0.14 ? 'crouchWalk' : 'crouchIdle';
    case 'airborne':
      return vy > 1.2
        ? ctx?.jumpKind === 'short'
          ? 'jumpShort'
          : 'jump'
        : 'fall';
    case 'grounded':
    default:
      if (ctx?.isSkidStopping) return 'skidStop';
      if ((ctx?.balanceCrouchTimer ?? 0) > 0) return 'balanceCrouch';
      if ((ctx?.landingRecoveryTimer ?? 0) > 0) {
        return ctx?.landingKind === 'hard' ? 'landHard' : 'land';
      }
      if (horizSpeed < 0.16) return 'idle';
      if (sprintBlend > 0.58) return 'sprint';
      if (horizSpeed > 4.1) return 'run';
      return 'walk';
  }
}
