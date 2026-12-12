import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CHARACTER_CLIP_NAMES,
  mapMovementStateToClip,
  STANDARD_BONE_NAMES,
} from './characterClips';
import { ELIAS_60_BONE_NAMES } from './eliasModel';
import {
  buildHumanoidSkinnedRig,
  HumanoidAnimationController,
} from './humanoidRig';

test('buildHumanoidSkinnedRig constructs 60-bone PS2 Elias rig with standard semantic adapters & hand sockets', () => {
  const rig = buildHumanoidSkinnedRig({ variant: 'elias', firstPerson: true });

  assert.equal(rig.skinnedMesh.isSkinnedMesh, true);
  assert.equal(rig.isElias60, true);
  assert.ok(
    rig.triangleCount >= 1500 && rig.triangleCount <= 3500,
    `expected 1500..3500 triangles per character, got ${rig.triangleCount}`,
  );
  assert.equal(rig.skeleton.bones.length, ELIAS_60_BONE_NAMES.length);
  for (const boneName of STANDARD_BONE_NAMES) {
    assert.ok(rig.bones[boneName], `missing semantic adapter bone ${boneName}`);
  }
  for (const boneName of ELIAS_60_BONE_NAMES) {
    assert.ok(rig.bones60?.[boneName], `missing 60-bone entry ${boneName}`);
  }

  // Palm item sockets parented cleanly onto leftHand / rightHand bones (hand_l / hand_r)
  assert.equal(rig.leftHandSocket.parent, rig.bones.leftHand);
  assert.equal(rig.rightHandSocket.parent, rig.bones.rightHand);
  assert.equal(rig.headSocket.parent, rig.bones.head);

  // First-person mode collapses neck/head while keeping torso/limbs full scale
  assert.ok(rig.bones.neck.scale.x < 0.01);
  assert.equal(rig.bones.chest.scale.x, 1);

  rig.dispose();
});

test('buildHumanoidSkinnedRig constructs 21-bone PS2 SkinnedMesh for escort & binds all 21 clips', () => {
  const rig = buildHumanoidSkinnedRig({ variant: 'escort', firstPerson: false });
  assert.equal(rig.skeleton.bones.length, STANDARD_BONE_NAMES.length);
  for (const boneName of STANDARD_BONE_NAMES) {
    assert.ok(rig.bones[boneName], `missing bone ${boneName}`);
    assert.equal(rig.bones[boneName].name, boneName);
  }

  const ctrl = new HumanoidAnimationController(rig);

  for (const clipName of CHARACTER_CLIP_NAMES) {
    assert.ok(ctrl.clips[clipName], `missing clip ${clipName}`);
    assert.ok(ctrl.actions[clipName], `missing action ${clipName}`);
  }

  assert.equal(mapMovementStateToClip('grounded', 0, 0, 0), 'idle');
  assert.equal(mapMovementStateToClip('grounded', 3.2, 0.1, 0), 'walk');
  assert.equal(mapMovementStateToClip('grounded', 4.6, 0.4, 0), 'run');
  assert.equal(mapMovementStateToClip('grounded', 6.4, 0.9, 0), 'sprint');
  assert.equal(mapMovementStateToClip('crouching', 0, 0, 0), 'crouchIdle');
  assert.equal(mapMovementStateToClip('crouching', 1.8, 0, 0), 'crouchWalk');
  assert.equal(mapMovementStateToClip('hanging', 0, 0, 0), 'hang');
  assert.equal(mapMovementStateToClip('hanging', 0.75, 0, 0), 'shimmy');

  const c1 = ctrl.update(1 / 60, 'grounded', 6.4, 0.9, 0);
  assert.equal(c1, 'sprint');
  const c2 = ctrl.update(1 / 60, 'hanging', 0, 0, 0);
  assert.equal(c2, 'hang');
  const c3 = ctrl.update(1 / 60, 'mantling', 0, 0, 0);
  assert.equal(c3, 'mantle');

  rig.dispose();
});

test('Elias 60-bone SkinnedMesh binds torso/arms/legs vertices to real bones (0 vertices stuck on root 0) and steps core clips cleanly', () => {
  const rig = buildHumanoidSkinnedRig({ variant: 'elias', firstPerson: false });

  const skinIndexAttr = rig.skinnedMesh.geometry.getAttribute('skinIndex');
  const skinWeightAttr = rig.skinnedMesh.geometry.getAttribute('skinWeight');
  assert.ok(skinIndexAttr && skinWeightAttr);

  const boundBoneIndices = new Set<number>();
  let rootBoundVerts = 0;
  for (let i = 0; i < skinIndexAttr.count; i++) {
    const b0 = skinIndexAttr.getX(i);
    const b1 = skinIndexAttr.getY(i);
    const w0 = skinWeightAttr.getX(i);
    const w1 = skinWeightAttr.getY(i);
    assert.ok(Math.abs(w0 + w1 - 1) < 0.01, `vertex ${i} skin weights do not sum to 1`);
    if (w0 > 0) {
      if (b0 === 0) rootBoundVerts++;
      boundBoneIndices.add(b0);
    }
    if (w1 > 0) {
      if (b1 === 0) rootBoundVerts++;
      boundBoneIndices.add(b1);
    }
  }

  assert.equal(
    rootBoundVerts,
    0,
    `expected 0 vertices bound to root bone 0, found ${rootBoundVerts} (broken skinning map)`,
  );
  // Must span pelvis(1), chest(4), head(6), arm_l, arm_r, thigh_l, thigh_r
  const idxOf = (bone: THREE.Bone) => rig.skeleton.bones.indexOf(bone);
  for (const requiredBone of [
    rig.bones.hips,
    rig.bones.spine,
    rig.bones.chest,
    rig.bones.head,
    rig.bones.leftUpperArm,
    rig.bones.rightUpperArm,
    rig.bones.leftThigh,
    rig.bones.rightThigh,
  ]) {
    const idx = idxOf(requiredBone);
    assert.ok(idx > 0 && boundBoneIndices.has(idx), `expected vertices bound to ${requiredBone.name}`);
  }

  const ctrl = new HumanoidAnimationController(rig);
  const headPos = new THREE.Vector3();
  const pelvisPos = new THREE.Vector3();
  for (const clip of ['idle', 'walk', 'run', 'vault', 'hang', 'roll'] as const) {
    for (let step = 0; step < 5; step++) {
      ctrl.playClipDirect(clip, 1.0, 0.12);
    }
    rig.root.updateMatrixWorld(true);
    rig.bones.head.getWorldPosition(headPos);
    rig.bones.hips.getWorldPosition(pelvisPos);
    assert.ok(Number.isFinite(headPos.y) && Number.isFinite(pelvisPos.y), `NaN on clip ${clip}`);
    assert.equal(rig.bones.chest.scale.x, 1);
    assert.equal(rig.bones.chest.scale.y, 1);
    assert.equal(rig.bones.chest.scale.z, 1);
    if (clip !== 'roll') {
      assert.ok(headPos.y > pelvisPos.y, `expected head above pelvis in clip ${clip}`);
    }
  }

  rig.dispose();
});
