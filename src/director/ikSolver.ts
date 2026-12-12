import * as THREE from 'three';
import {
  BUILTIN_DIRECTOR_POSES,
} from './poseLibrary';
import type { DirectorAnyBoneName, DirectorBonePose, DirectorNamedPose } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const _upperPos = new THREE.Vector3();
const _midPos = new THREE.Vector3();
const _endPos = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _bendAxis = new THREE.Vector3();
const _desiredUpperDir = new THREE.Vector3();
const _desiredLowerDir = new THREE.Vector3();
const _curDir = new THREE.Vector3();
const _parentWorldQ = new THREE.Quaternion();
const _parentInvQ = new THREE.Quaternion();
const _deltaWorldQ = new THREE.Quaternion();
const _localAxis = new THREE.Vector3();
const _forwardWorld = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _headInvParentQ = new THREE.Quaternion();
const _localDir = new THREE.Vector3();

function rotateBoneTowardsWorldDirection(
  bone: THREE.Bone,
  curWorldDir: THREE.Vector3,
  desiredWorldDir: THREE.Vector3,
): void {
  const c = curWorldDir.clone().normalize();
  const d = desiredWorldDir.clone().normalize();
  const dot = clamp(c.dot(d), -1, 1);
  if (dot > 0.99995) return;

  if (dot < -0.9995) {
    const ortho = Math.abs(c.x) < 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const axis = new THREE.Vector3().crossVectors(c, ortho).normalize();
    _deltaWorldQ.setFromAxisAngle(axis, Math.PI);
  } else {
    _deltaWorldQ.setFromUnitVectors(c, d);
  }

  if (bone.parent) {
    bone.parent.updateWorldMatrix(true, false);
    bone.parent.getWorldQuaternion(_parentWorldQ);
    _parentInvQ.copy(_parentWorldQ).invert();
    // Convert world delta rotation into bone-parent local delta: q_local_delta = q_parent^-1 * q_delta_world * q_parent
    _parentInvQ.multiply(_deltaWorldQ).multiply(_parentWorldQ);
    bone.quaternion.premultiply(_parentInvQ);
  } else {
    bone.quaternion.premultiply(_deltaWorldQ);
  }
}

/**
 * Analytic 2-bone IK solver operating on live Three.js Bone matrices.
 * Aims `endBone` toward `worldTarget` with pole direction `poleWorldDir` rotated
 * around the limb axis by `swivelAngle` (for intuitive elbow / knee control).
 */
export function solveTwoBoneIK(
  upperBone: THREE.Bone,
  midBone: THREE.Bone,
  endBone: THREE.Bone,
  worldTarget: THREE.Vector3,
  poleWorldDir: THREE.Vector3,
  swivelAngle = 0,
): { reached: boolean; clampedDist: number } {
  upperBone.updateWorldMatrix(true, true);
  upperBone.getWorldPosition(_upperPos);
  midBone.getWorldPosition(_midPos);
  endBone.getWorldPosition(_endPos);

  const len1 = Math.max(0.02, _upperPos.distanceTo(_midPos));
  const len2 = Math.max(0.02, _midPos.distanceTo(_endPos));
  const maxReach = len1 + len2 - 0.004;
  const minReach = Math.max(0.02, Math.abs(len1 - len2) + 0.006);

  _dir.copy(worldTarget).sub(_upperPos);
  const rawDist = _dir.length();
  if (rawDist < 1e-5) {
    _dir.set(0, -1, 0);
  } else {
    _dir.multiplyScalar(1 / rawDist);
  }
  const d = clamp(rawDist, minReach, maxReach);

  // Build orthonormal pole vector perpendicular to limb target axis
  _pole.copy(poleWorldDir);
  if (_pole.lengthSq() < 1e-5) {
    _pole.set(0, 0, 1);
  } else {
    _pole.normalize();
  }
  // Remove component parallel to _dir
  const dotPole = _pole.dot(_dir);
  _pole.addScaledVector(_dir, -dotPole);
  if (_pole.lengthSq() < 1e-5) {
    _pole.set(Math.abs(_dir.x) < 0.8 ? 1 : 0, 0, Math.abs(_dir.x) < 0.8 ? 0 : 1);
    _pole.addScaledVector(_dir, -_pole.dot(_dir));
  }
  _pole.normalize();
  if (Math.abs(swivelAngle) > 1e-4) {
    _pole.applyAxisAngle(_dir, swivelAngle);
  }

  // Law of cosines for angle at shoulder/hip
  const cosAlpha = clamp(
    (len1 * len1 + d * d - len2 * len2) / (2 * len1 * d),
    -1,
    1,
  );
  const alpha = Math.acos(cosAlpha);

  _bendAxis.crossVectors(_dir, _pole);
  if (_bendAxis.lengthSq() < 1e-6) {
    _bendAxis.set(1, 0, 0);
  } else {
    _bendAxis.normalize();
  }

  // Rotating _dir by +alpha around (_dir x _pole) moves upper limb toward +_pole
  _desiredUpperDir.copy(_dir).applyAxisAngle(_bendAxis, alpha).normalize();

  _curDir.copy(_midPos).sub(_upperPos);
  if (_curDir.lengthSq() > 1e-6) {
    rotateBoneTowardsWorldDirection(upperBone, _curDir, _desiredUpperDir);
  }

  upperBone.updateWorldMatrix(true, true);
  midBone.getWorldPosition(_midPos);
  endBone.getWorldPosition(_endPos);

  _desiredLowerDir.copy(worldTarget).sub(_midPos);
  if (_desiredLowerDir.lengthSq() > 1e-6) {
    _curDir.copy(_endPos).sub(_midPos);
    if (_curDir.lengthSq() > 1e-6) {
      rotateBoneTowardsWorldDirection(midBone, _curDir, _desiredLowerDir);
    }
  }

  endBone.updateWorldMatrix(true, false);
  return {
    reached: rawDist <= maxReach + 0.01 && rawDist >= minReach - 0.01,
    clampedDist: d,
  };
}

/**
 * Aims neck, head, and left/right eyes toward a world target (e.g., active camera)
 * with anatomically clamped yaw/pitch plus optional expressive head tilt.
 */
export function applyHeadAndEyeLookAt(
  neckBone: THREE.Bone | undefined,
  headBone: THREE.Bone | undefined,
  eyeLBone: THREE.Bone | undefined,
  eyeRBone: THREE.Bone | undefined,
  worldTarget: THREE.Vector3,
  eyeWeight = 0.72,
  headTilt = 0,
): { yaw: number; pitch: number } {
  const refBone = headBone ?? neckBone;
  if (!refBone) return { yaw: 0, pitch: 0 };

  refBone.updateWorldMatrix(true, false);
  refBone.getWorldPosition(_endPos);

  // Measure target direction in spine_03 (neck parent) local space
  const basisNode = neckBone?.parent ?? headBone?.parent;
  if (basisNode) {
    basisNode.updateWorldMatrix(true, false);
    basisNode.getWorldQuaternion(_headInvParentQ).invert();
  } else {
    _headInvParentQ.identity();
  }

  _toTarget.copy(worldTarget).sub(_endPos);
  if (_toTarget.lengthSq() < 1e-5) return { yaw: 0, pitch: 0 };
  _toTarget.normalize();
  _localDir.copy(_toTarget).applyQuaternion(_headInvParentQ).normalize();

  // Character faces -Z locally; +Y is up, +X is right.
  // Rotation around Y by yaw sends (0,0,-1) to (-sin(yaw), 0, -cos(yaw)).
  const rawYaw = Math.atan2(-_localDir.x, -_localDir.z);
  const horiz = Math.max(1e-4, Math.hypot(_localDir.x, _localDir.z));
  // Positive X rotation lifts -Z nose UP (+Y) in right-hand rule? Wait:
  // Rotate (0, 0, -1) around +X by +theta: y' = -z*sin(theta)? No:
  // y' = y*cos - z*sin = -(-1)*sin = +sin(theta)! So +X rotation tilts nose UP (+Y)!
  const rawPitch = Math.atan2(_localDir.y, horiz);

  const yaw = clamp(rawYaw, -1.05, 1.05);
  const pitch = clamp(rawPitch, -0.68, 0.72);

  if (neckBone) {
    neckBone.rotation.y += yaw * 0.36;
    neckBone.rotation.x += pitch * 0.34;
    neckBone.rotation.z += headTilt * 0.35;
  }
  if (headBone) {
    headBone.rotation.y += yaw * 0.56;
    headBone.rotation.x += pitch * 0.56;
    headBone.rotation.z += headTilt * 0.65;
  }

  // Subtle eye tracking for the remaining residual angle
  const eyeScale = clamp(eyeWeight, 0, 1) * 0.38;
  const eyeYaw = clamp((rawYaw - yaw * 0.92) * eyeScale + yaw * 0.14 * eyeScale, -0.34, 0.34);
  const eyePitch = clamp(
    (rawPitch - pitch * 0.92) * eyeScale + pitch * 0.14 * eyeScale,
    -0.26,
    0.26,
  );
  if (eyeLBone) {
    eyeLBone.rotation.y += eyeYaw;
    eyeLBone.rotation.x += eyePitch;
  }
  if (eyeRBone) {
    eyeRBone.rotation.y += eyeYaw;
    eyeRBone.rotation.x += eyePitch;
  }

  return { yaw, pitch };
}

export interface BreathingOverlaySample {
  chestPitch: number;
  chestScaleZ: number;
  pelvisPosY: number;
  pelvisPosX: number;
  pelvisRotZ: number;
  headPitch: number;
  clavicleZ: number;
}

/**
 * Computes alive breathing + subtle weight-shift motion layered on top of static hero poses.
 */
export function evaluateBreathingWeightShiftOverlay(
  elapsedSec: number,
  intensity = 1.0,
  weightShift = 0.85,
): BreathingOverlaySample {
  const amp = clamp(intensity, 0, 2);
  const ws = clamp(weightShift, 0, 2);
  const breath = Math.sin(elapsedSec * 1.45);
  const shift = Math.sin(elapsedSec * 0.42);
  return {
    chestPitch: breath * 0.022 * amp,
    chestScaleZ: 1,
    pelvisPosY: breath * 0.004 * amp,
    pelvisPosX: shift * 0.014 * ws,
    pelvisRotZ: shift * 0.018 * ws,
    headPitch: -breath * 0.010 * amp,
    clavicleZ: breath * 0.014 * amp,
  };
}

const MIRROR_STD_BONE_MAP: Record<string, string> = {
  leftShoulder: 'rightShoulder',
  rightShoulder: 'leftShoulder',
  leftUpperArm: 'rightUpperArm',
  rightUpperArm: 'leftUpperArm',
  leftForearm: 'rightForearm',
  rightForearm: 'leftForearm',
  leftHand: 'rightHand',
  rightHand: 'leftHand',
  leftThigh: 'rightThigh',
  rightThigh: 'leftThigh',
  leftShin: 'rightShin',
  rightShin: 'leftShin',
  leftFoot: 'rightFoot',
  rightFoot: 'leftFoot',
  leftToe: 'rightToe',
  rightToe: 'leftToe',
};

export function mirrorBoneName(name: DirectorAnyBoneName): DirectorAnyBoneName {
  if (name in MIRROR_STD_BONE_MAP) {
    return MIRROR_STD_BONE_MAP[name] as DirectorAnyBoneName;
  }
  if (name.endsWith('_l')) {
    return `${name.slice(0, -2)}_r` as DirectorAnyBoneName;
  }
  if (name.endsWith('_r')) {
    return `${name.slice(0, -2)}_l` as DirectorAnyBoneName;
  }
  return name;
}

/**
 * Mirrors all bone rotations Left <-> Right across the X=0 sagittal plane (`[rx, -ry, -rz]`).
 */
export function mirrorPoseLeftRight(pose: DirectorBonePose): DirectorBonePose {
  const out: DirectorBonePose = {};
  for (const [k, rot] of Object.entries(pose)) {
    if (!rot) continue;
    const targetKey = mirrorBoneName(k as DirectorAnyBoneName);
    out[targetKey] = [rot[0], -rot[1], -rot[2]];
  }
  return out;
}

export function getStarterPose(
  presetId: 'a_pose' | 'idle' | 'walk' | 'rooftop',
): DirectorNamedPose {
  const lookupId =
    presetId === 'idle'
      ? 'idle_relaxed'
      : presetId === 'walk'
        ? 'walk_stride'
        : presetId === 'rooftop'
          ? 'rooftop_confident'
          : 'a_pose';
  const found =
    BUILTIN_DIRECTOR_POSES.find((p) => p.id === lookupId) ??
    BUILTIN_DIRECTOR_POSES[0];
  return JSON.parse(JSON.stringify(found)) as DirectorNamedPose;
}
