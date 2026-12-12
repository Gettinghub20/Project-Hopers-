import * as THREE from 'three';
import type { CharacterVariant } from '../game/characterRig';
import {
  applyFingerCurlToBones,
  ELIAS_60_BONE_NAMES,
  ELIAS_60_BONE_PARENTS,
  resolveRigBone,
  type Elias60BoneName,
} from '../game/eliasModel';
import {
  buildHumanoidSkinnedRig,
  HumanoidAnimationController,
  type HumanoidRigHandles,
} from '../game/humanoidRig';
import {
  applyHeadAndEyeLookAt,
  evaluateBreathingWeightShiftOverlay,
  solveTwoBoneIK,
} from './ikSolver';
import type { DirectorAnyBoneName, SampledDirectorActorState } from './types';

interface PooledDirectorActor {
  characterId: string;
  variant: CharacterVariant;
  rig: HumanoidRigHandles;
  anim: HumanoidAnimationController;
}

export type IkEndEffectorId = 'leftHand' | 'rightHand' | 'leftFoot' | 'rightFoot';

export interface ProjectedSkeletonJoint {
  name: Elias60BoneName;
  parent: Elias60BoneName | null;
  x: number;
  y: number;
  visible: boolean;
  worldPos: [number, number, number];
}

export interface ProjectedIkHandle {
  id: IkEndEffectorId;
  label: string;
  x: number;
  y: number;
  visible: boolean;
  worldPos: [number, number, number];
}

export interface ProjectedActorSkeleton {
  characterId: string;
  joints: ProjectedSkeletonJoint[];
  ikHandles: ProjectedIkHandle[];
}

export interface DirectorActorPool {
  readonly group: THREE.Group;
  updateActors: (
    actors: readonly SampledDirectorActorState[],
    dt: number,
    speedMultiplier: number,
    cameraWorldPos?: THREE.Vector3,
    elapsedSec?: number,
  ) => void;
  getProjectedSkeleton: (
    characterId: string,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
  ) => ProjectedActorSkeleton | null;
  getEffectorWorldPosition: (
    characterId: string,
    effector: IkEndEffectorId,
  ) => [number, number, number] | null;
  hideAll: () => void;
  dispose: () => void;
}

const _poleDir = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _actorQuat = new THREE.Quaternion();
const _projVec = new THREE.Vector3();
const _worldPosTmp = new THREE.Vector3();

const IK_JOINT_BONE_MAP: Record<
  IkEndEffectorId,
  { upper: Elias60BoneName; mid: Elias60BoneName; end: Elias60BoneName; defaultPole: [number, number, number]; label: string }
> = {
  leftHand: {
    upper: 'arm_l',
    mid: 'forearm_l',
    end: 'hand_l',
    defaultPole: [-0.25, 0, 1],
    label: 'L Hand IK',
  },
  rightHand: {
    upper: 'arm_r',
    mid: 'forearm_r',
    end: 'hand_r',
    defaultPole: [0.25, 0, 1],
    label: 'R Hand IK',
  },
  leftFoot: {
    upper: 'thigh_l',
    mid: 'shin_l',
    end: 'foot_l',
    defaultPole: [-0.12, 0, -1],
    label: 'L Foot IK',
  },
  rightFoot: {
    upper: 'thigh_r',
    mid: 'shin_r',
    end: 'foot_r',
    defaultPole: [0.12, 0, -1],
    label: 'R Foot IK',
  },
};

export function createDirectorActorPool(scene: THREE.Scene): DirectorActorPool {
  const group = new THREE.Group();
  group.name = 'DIRECTOR_ACTOR_POOL';
  group.visible = false;
  scene.add(group);

  const pool = new Map<string, PooledDirectorActor>();

  const getOrCreate = (
    characterId: string,
    variant: CharacterVariant,
  ): PooledDirectorActor => {
    const existing = pool.get(characterId);
    if (existing && existing.variant === variant) {
      return existing;
    }
    if (existing) {
      group.remove(existing.rig.root);
      existing.rig.dispose();
      pool.delete(characterId);
    }
    const rig = buildHumanoidSkinnedRig({
      variant,
      firstPerson: false,
    });
    const anim = new HumanoidAnimationController(rig);
    group.add(rig.root);
    const created: PooledDirectorActor = { characterId, variant, rig, anim };
    pool.set(characterId, created);
    return created;
  };

  const updateActors = (
    actors: readonly SampledDirectorActorState[],
    dt: number,
    speedMultiplier: number,
    cameraWorldPos?: THREE.Vector3,
    elapsedSec = 0,
  ) => {
    if (actors.length === 0) {
      group.visible = false;
      for (const item of pool.values()) {
        item.rig.root.visible = false;
      }
      return;
    }

    group.visible = true;
    const activeIds = new Set<string>();

    for (const st of actors) {
      activeIds.add(st.characterId);
      const entry = getOrCreate(st.characterId, st.variant);
      entry.rig.root.visible = st.visible;
      if (!st.visible) continue;

      entry.rig.root.position.set(st.x, st.y, st.z);
      entry.rig.root.rotation.y = st.yaw;

      const hasManualPose =
        Object.keys(st.pose).length > 0 ||
        Boolean(st.ik?.leftHand?.enabled) ||
        Boolean(st.ik?.rightHand?.enabled) ||
        Boolean(st.ik?.leftFoot?.enabled) ||
        Boolean(st.ik?.rightFoot?.enabled);

      const resetAllBonesToRest = () => {
        for (const [bName, rest] of Object.entries(entry.rig.restPositions)) {
          const bone = entry.rig.bones[bName as keyof typeof entry.rig.bones];
          if (bone && rest) {
            bone.position.set(rest[0], rest[1], rest[2]);
            bone.rotation.set(0, 0, 0);
            bone.scale.set(1, 1, 1);
          }
        }
        if (entry.rig.bones60 && entry.rig.restPositions60) {
          for (const bName of ELIAS_60_BONE_NAMES) {
            const b = entry.rig.bones60[bName];
            const r = entry.rig.restPositions60[bName];
            if (b) {
              if (r) b.position.set(r[0], r[1], r[2]);
              b.rotation.set(0, 0, 0);
              b.scale.set(1, 1, 1);
            }
          }
        }
      };

      // Reset untracked bones cleanly before sampling mixer so breathing/headLookAt never accumulate
      resetAllBonesToRest();

      // When posing manually, sample base rest/clip gently so manual pose & IK stay deterministic
      entry.anim.playClipDirect(
        st.clip,
        hasManualPose ? 0.001 : Math.max(0.001, speedMultiplier),
        hasManualPose ? 0.001 : Math.max(0.001, dt),
      );
      if (hasManualPose) {
        resetAllBonesToRest();
      }

      // Apply additive Euler bone pose overrides across all 60 (or 21) bones
      for (const [boneKey, rot] of Object.entries(st.pose)) {
        if (!rot) continue;
        const bone = resolveRigBone(entry.rig, boneKey as DirectorAnyBoneName);
        if (!bone) continue;
        bone.rotation.x += rot[0];
        bone.rotation.y += rot[1];
        bone.rotation.z += rot[2];
      }

      // Apply subtle rotational/positional breathing & weight shift overlay (no non-uniform bone scaling)
      if (st.breathing?.enabled) {
        const bw = evaluateBreathingWeightShiftOverlay(
          elapsedSec,
          st.breathing.intensity,
          st.breathing.weightShift,
        );
        const pelvis = resolveRigBone(entry.rig, 'pelvis');
        const spine03 = resolveRigBone(entry.rig, 'spine_03');
        const head = resolveRigBone(entry.rig, 'head');
        const clavL = resolveRigBone(entry.rig, 'clavicle_l');
        const clavR = resolveRigBone(entry.rig, 'clavicle_r');
        if (pelvis) {
          pelvis.position.x += bw.pelvisPosX;
          pelvis.position.y += bw.pelvisPosY;
          pelvis.rotation.z += bw.pelvisRotZ;
        }
        if (spine03) {
          spine03.rotation.x += bw.chestPitch;
          spine03.scale.set(1, 1, 1);
        }
        if (head) head.rotation.x += bw.headPitch;
        if (clavL) clavL.rotation.z -= bw.clavicleZ;
        if (clavR) clavR.rotation.z += bw.clavicleZ;
      }

      // Apply finger curl across all 30 finger bones on Elias 60-bone skeleton
      if (entry.rig.isElias60 && entry.rig.bones60 && st.fingerCurl) {
        applyFingerCurlToBones(entry.rig.bones60, 'l', st.fingerCurl.left, false);
        applyFingerCurlToBones(entry.rig.bones60, 'r', st.fingerCurl.right, false);
      }

      entry.rig.root.updateMatrixWorld(true);

      // Apply 2-bone IK handles for hands and feet
      if (st.ik) {
        _actorQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), st.yaw);
        (['leftHand', 'rightHand', 'leftFoot', 'rightFoot'] as IkEndEffectorId[]).forEach(
          (effId) => {
            const handle = st.ik?.[effId];
            if (!handle?.enabled) return;
            const cfg = IK_JOINT_BONE_MAP[effId];
            const upper = resolveRigBone(entry.rig, cfg.upper);
            const mid = resolveRigBone(entry.rig, cfg.mid);
            const end = resolveRigBone(entry.rig, cfg.end);
            if (!upper || !mid || !end) return;
            _targetVec.set(handle.target[0], handle.target[1], handle.target[2]);
            _poleDir
              .set(cfg.defaultPole[0], cfg.defaultPole[1], cfg.defaultPole[2])
              .applyQuaternion(_actorQuat);
            solveTwoBoneIK(upper, mid, end, _targetVec, _poleDir, handle.swivel ?? 0);
          },
        );
      }

      // Apply Head + Eye Look-At (toward camera or custom target) + head tilt
      if (st.headLookAt) {
        const neck = resolveRigBone(entry.rig, 'neck');
        const head = resolveRigBone(entry.rig, 'head');
        const eyeL = resolveRigBone(entry.rig, 'eye_l');
        const eyeR = resolveRigBone(entry.rig, 'eye_r');
        if (st.headLookAt.enabled) {
          let tgt: THREE.Vector3 | null = null;
          if (st.headLookAt.target === 'camera' && cameraWorldPos) {
            tgt = cameraWorldPos;
          } else if (Array.isArray(st.headLookAt.target)) {
            _targetVec.set(
              st.headLookAt.target[0],
              st.headLookAt.target[1],
              st.headLookAt.target[2],
            );
            tgt = _targetVec;
          }
          if (tgt) {
            applyHeadAndEyeLookAt(
              neck ?? undefined,
              head ?? undefined,
              eyeL ?? undefined,
              eyeR ?? undefined,
              tgt,
              st.headLookAt.eyeWeight ?? 0.72,
              st.headLookAt.headTilt ?? 0,
            );
          }
        } else if (typeof st.headLookAt.headTilt === 'number' && Math.abs(st.headLookAt.headTilt) > 1e-4) {
          if (head) head.rotation.z += st.headLookAt.headTilt;
        }
      }

      entry.rig.root.updateMatrixWorld(true);
    }

    for (const [id, entry] of pool.entries()) {
      if (!activeIds.has(id)) {
        entry.rig.root.visible = false;
      }
    }
  };

  const projectPoint = (
    world: THREE.Vector3,
    camera: THREE.Camera,
    vw: number,
    vh: number,
  ): { x: number; y: number; visible: boolean } => {
    _projVec.copy(world).project(camera);
    const visible = _projVec.z >= -1 && _projVec.z <= 1;
    const x = (_projVec.x * 0.5 + 0.5) * vw;
    const y = (-_projVec.y * 0.5 + 0.5) * vh;
    return { x, y, visible };
  };

  const getProjectedSkeleton = (
    characterId: string,
    camera: THREE.Camera,
    vw: number,
    vh: number,
  ): ProjectedActorSkeleton | null => {
    const entry = pool.get(characterId);
    if (!entry || !entry.rig.root.visible || vw <= 1 || vh <= 1) return null;
    entry.rig.root.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);

    const joints: ProjectedSkeletonJoint[] = [];
    for (const name of ELIAS_60_BONE_NAMES) {
      const bone = resolveRigBone(entry.rig, name);
      if (!bone) continue;
      bone.getWorldPosition(_worldPosTmp);
      const screen = projectPoint(_worldPosTmp, camera, vw, vh);
      joints.push({
        name,
        parent: ELIAS_60_BONE_PARENTS[name],
        x: screen.x,
        y: screen.y,
        visible: screen.visible,
        worldPos: [_worldPosTmp.x, _worldPosTmp.y, _worldPosTmp.z],
      });
    }

    const ikHandles: ProjectedIkHandle[] = (
      ['leftHand', 'rightHand', 'leftFoot', 'rightFoot'] as IkEndEffectorId[]
    ).map((effId) => {
      const cfg = IK_JOINT_BONE_MAP[effId];
      const bone = resolveRigBone(entry.rig, cfg.end);
      if (bone) bone.getWorldPosition(_worldPosTmp);
      else _worldPosTmp.copy(entry.rig.root.position);
      const screen = projectPoint(_worldPosTmp, camera, vw, vh);
      return {
        id: effId,
        label: cfg.label,
        x: screen.x,
        y: screen.y,
        visible: screen.visible,
        worldPos: [_worldPosTmp.x, _worldPosTmp.y, _worldPosTmp.z],
      };
    });

    return { characterId, joints, ikHandles };
  };

  const getEffectorWorldPosition = (
    characterId: string,
    effector: IkEndEffectorId,
  ): [number, number, number] | null => {
    const entry = pool.get(characterId);
    if (!entry) return null;
    entry.rig.root.updateMatrixWorld(true);
    const bone = resolveRigBone(entry.rig, IK_JOINT_BONE_MAP[effector].end);
    if (!bone) return null;
    bone.getWorldPosition(_worldPosTmp);
    return [_worldPosTmp.x, _worldPosTmp.y, _worldPosTmp.z];
  };

  const hideAll = () => {
    group.visible = false;
    for (const entry of pool.values()) {
      entry.rig.root.visible = false;
    }
  };

  const dispose = () => {
    for (const entry of pool.values()) {
      group.remove(entry.rig.root);
      entry.rig.dispose();
    }
    pool.clear();
    scene.remove(group);
  };

  return {
    group,
    updateActors,
    getProjectedSkeleton,
    getEffectorWorldPosition,
    hideAll,
    dispose,
  };
}
