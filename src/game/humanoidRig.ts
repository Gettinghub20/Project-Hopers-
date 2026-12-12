import * as THREE from 'three';
import {
  buildCharacterSkinnedRig,
  type CharacterRigBuildOptions,
  type CharacterRigHandles,
  type CharacterVariant,
} from './characterRig';
import {
  buildCharacterAnimationClips,
  CHARACTER_CLIP_NAMES,
  mapMovementStateToClip,
  type CharacterClipName,
  type ClipSelectionContext,
  type EditableClipDef,
} from './characterClips';
import { STANDARD_TO_60_BONE } from './eliasModel';
import type { MovementState } from './types';

export type HumanoidVariant = CharacterVariant;
export type HumanoidBuildOptions = CharacterRigBuildOptions;
export type HumanoidRigHandles = CharacterRigHandles;

const NON_LOOPING_CLIPS = new Set<CharacterClipName>([
  'jump',
  'jumpShort',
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
  'ledgeCatch',
  'ledgeHop',
  'dropToHang',
  'skidStop',
  'getUp',
  'deadSplat',
]);

const QUICK_FADE_CLIPS = new Set<CharacterClipName>([
  'roll',
  'diveRoll',
  'vault',
  'speedVault',
  'lazyVault',
  'kongVault',
  'mantle',
  'mantleSlow',
  'hang',
  'braceHang',
  'ledgeCatch',
  'ledgeHop',
  'dropToHang',
  'landHard',
  'skidStop',
  'deadSplat',
]);

/**
 * Builds a low-poly PS2-era humanoid SkinnedMesh (1,500-3,000 triangles) with a 21-bone Skeleton
 * backed by the canonical skeleton & SkinnedMesh system in `characterRig.ts`.
 */
export function buildHumanoidSkinnedRig(
  options: HumanoidBuildOptions = {},
): HumanoidRigHandles {
  return buildCharacterSkinnedRig(options);
}

/**
 * AnimationMixer state machine driving all 34 character clips with smooth crossfading,
 * locomotion speed blending, and support for post-mixer IK/procedural layering.
 */
export class HumanoidAnimationController {
  public readonly rig: HumanoidRigHandles;
  public readonly mixer: THREE.AnimationMixer;
  public clips: Record<CharacterClipName, THREE.AnimationClip>;
  public actions: Record<CharacterClipName, THREE.AnimationAction>;
  public currentClip: CharacterClipName = 'idle';

  constructor(rig: HumanoidRigHandles) {
    this.rig = rig;
    this.mixer = new THREE.AnimationMixer(rig.root);
    this.clips = buildCharacterAnimationClips(
      rig.restPositions,
      rig.isElias60 ? STANDARD_TO_60_BONE : undefined,
    );
    this.actions = {} as Record<CharacterClipName, THREE.AnimationAction>;
    this.bindActions();
  }

  private bindActions(): void {
    for (const name of CHARACTER_CLIP_NAMES) {
      const clip = this.clips[name];
      const action = this.mixer.clipAction(clip);
      const isLoop = !NON_LOOPING_CLIPS.has(name);
      action.loop = isLoop ? THREE.LoopRepeat : THREE.LoopOnce;
      action.clampWhenFinished = !isLoop;
      action.enabled = true;
      action.setEffectiveWeight(name === this.currentClip ? 1 : 0);
      action.play();
      this.actions[name] = action;
    }
  }

  public reloadClips(customClips?: Record<CharacterClipName, EditableClipDef>): void {
    this.mixer.stopAllAction();
    for (const name of CHARACTER_CLIP_NAMES) {
      if (this.clips[name]) {
        this.mixer.uncacheClip(this.clips[name]);
      }
    }
    this.clips = buildCharacterAnimationClips(
      this.rig.restPositions,
      this.rig.isElias60 ? STANDARD_TO_60_BONE : undefined,
      customClips,
    );
    this.actions = {} as Record<CharacterClipName, THREE.AnimationAction>;
    this.bindActions();
  }

  public update(
    dt: number,
    moveState: MovementState,
    horizSpeed: number,
    sprintBlend: number,
    vy: number,
    timeScale = 1.0,
    clipCtx?: ClipSelectionContext,
  ): CharacterClipName {
    const targetClip = mapMovementStateToClip(
      moveState,
      horizSpeed,
      sprintBlend,
      vy,
      clipCtx,
    );

    if (targetClip !== this.currentClip) {
      const prev = this.actions[this.currentClip];
      const next = this.actions[targetClip];
      const fadeDuration = QUICK_FADE_CLIPS.has(targetClip) ? 0.08 : 0.16;
      next.reset();
      next.setEffectiveWeight(1);
      next.play();
      prev.crossFadeTo(next, fadeDuration, false);
      this.currentClip = targetClip;
    }

    // Scale playback rate smoothly with movement cadence
    const activeAction = this.actions[this.currentClip];
    if (this.currentClip === 'walk') {
      activeAction.timeScale = THREE.MathUtils.clamp(horizSpeed / 3.2, 0.55, 1.35) * timeScale;
    } else if (this.currentClip === 'run' || this.currentClip === 'sprint') {
      activeAction.timeScale = THREE.MathUtils.clamp(horizSpeed / 5.4, 0.75, 1.35) * timeScale;
    } else if (this.currentClip === 'crouchWalk') {
      activeAction.timeScale = THREE.MathUtils.clamp(horizSpeed / 1.9, 0.5, 1.25) * timeScale;
    } else {
      activeAction.timeScale = timeScale;
    }

    this.mixer.update(Math.max(0.0001, dt));
    return this.currentClip;
  }

  public playClipDirect(name: CharacterClipName, timeScale = 1.0, dt = 0.016): void {
    if (name !== this.currentClip) {
      const prev = this.actions[this.currentClip];
      const next = this.actions[name];
      next.reset();
      next.setEffectiveWeight(1);
      next.play();
      prev.crossFadeTo(next, 0.16, false);
      this.currentClip = name;
    }
    this.actions[name].timeScale = timeScale;
    this.mixer.update(Math.max(0.0001, dt));
  }
}
