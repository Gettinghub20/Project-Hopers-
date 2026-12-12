import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyFingerCurlToBones,
  createElias60Skeleton,
  ELIAS_60_BONE_NAMES,
  ELIAS_60_BONE_PARENTS,
  resolveRigBone,
  rotateBoneWorldAxis,
  STANDARD_TO_60_BONE,
} from './eliasModel';
import { STANDARD_BONE_NAMES } from './characterClips';

test('ELIAS_60_BONE_NAMES contains 60 valid bones with a single root & complete parent map', () => {
  assert.equal(ELIAS_60_BONE_NAMES.length, 60);
  const unique = new Set(ELIAS_60_BONE_NAMES);
  assert.equal(unique.size, 60);

  assert.equal(ELIAS_60_BONE_PARENTS.root, null);
  for (const name of ELIAS_60_BONE_NAMES) {
    const p = ELIAS_60_BONE_PARENTS[name];
    if (name !== 'root') {
      assert.ok(p && unique.has(p), `invalid parent ${String(p)} for ${name}`);
    }
  }

  for (const std of STANDARD_BONE_NAMES) {
    const mapped = STANDARD_TO_60_BONE[std];
    assert.ok(unique.has(mapped), `missing 60-bone mapping for ${std}`);
  }
});

test('createElias60Skeleton creates 60 bones and applyFingerCurlToBones curls fingers smoothly', () => {
  const rig = createElias60Skeleton();

  assert.equal(rig.skeleton.bones.length, 60);
  assert.equal(rig.bones60.pelvis.parent, rig.bones60.root);
  assert.equal(rig.bones60.wrist_led_l.parent, rig.bones60.forearm_l);

  const resolvedHand = resolveRigBone(rig, 'rightHand');
  assert.equal(resolvedHand, rig.bones60.hand_r);
  const resolvedFinger = resolveRigBone(rig, 'index_02_r');
  assert.equal(resolvedFinger, rig.bones60.index_02_r);

  applyFingerCurlToBones(rig.bones60, 'l', 0.85);
  applyFingerCurlToBones(rig.bones60, 'r', 0.1);
  assert.ok(rig.bones60.index_01_l.rotation.z > 0);
  assert.ok(rig.bones60.index_01_r.rotation.z < 0);
  assert.ok(
    Math.abs(rig.bones60.index_01_l.rotation.z) >
      Math.abs(rig.bones60.index_01_r.rotation.z),
  );
});

test('rotateBoneWorldAxis rotates child bones cleanly around world axes even with rotated parents, and resolveRigBone handles GLB aliases', () => {
  const rig = createElias60Skeleton();
  // Rotate shoulder 90deg so child arm local axes no longer align with world axes
  rig.bones60.clavicle_l.rotation.z = Math.PI * 0.5;
  rig.root.updateMatrixWorld(true);

  const before = new THREE.Vector3();
  const after = new THREE.Vector3();
  rig.bones60.forearm_l.getWorldPosition(before);

  // Rotate arm_l around world +Y axis by +90deg so forearm moves orthogonally regardless of parent Z rotation
  rotateBoneWorldAxis(rig.bones60.arm_l, new THREE.Vector3(0, 1, 0), Math.PI * 0.5);
  rig.root.updateMatrixWorld(true);
  rig.bones60.forearm_l.getWorldPosition(after);

  assert.ok(Number.isFinite(after.x) && Number.isFinite(after.y) && Number.isFinite(after.z));
  assert.ok(before.distanceTo(after) > 0.1, 'expected world-axis rotation to move forearm');

  assert.equal(resolveRigBone(rig, 'calf_l'), rig.bones60.shin_l);
  assert.equal(resolveRigBone(rig, 'calf_r'), rig.bones60.shin_r);
  assert.equal(resolveRigBone(rig, 'fingers_01_l'), rig.bones60.middle_01_l);
});
