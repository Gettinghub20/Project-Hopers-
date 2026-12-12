import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyHeadAndEyeLookAt,
  evaluateBreathingWeightShiftOverlay,
  getStarterPose,
  mirrorBoneName,
  mirrorPoseLeftRight,
  solveTwoBoneIK,
} from './ikSolver';

function makeThreeBoneChain(): {
  root: THREE.Group;
  upper: THREE.Bone;
  mid: THREE.Bone;
  end: THREE.Bone;
} {
  const root = new THREE.Group();
  const upper = new THREE.Bone();
  const mid = new THREE.Bone();
  const end = new THREE.Bone();
  upper.position.set(0, 1.5, 0);
  mid.position.set(0, -0.32, 0);
  end.position.set(0, -0.30, 0);
  root.add(upper);
  upper.add(mid);
  mid.add(end);
  root.updateWorldMatrix(true, true);
  return { root, upper, mid, end };
}

test('solveTwoBoneIK places hand/foot end effector accurately on reachable world target', () => {
  const { root, upper, mid, end } = makeThreeBoneChain();
  const target = new THREE.Vector3(0.24, 1.18, -0.28);
  const pole = new THREE.Vector3(0, 0, 1);

  const res = solveTwoBoneIK(upper, mid, end, target, pole, 0);
  assert.equal(res.reached, true);

  root.updateWorldMatrix(true, true);
  const actual = new THREE.Vector3();
  end.getWorldPosition(actual);
  const err = actual.distanceTo(target);
  assert.ok(err < 0.02, `expected IK end effector within 2cm, got ${err.toFixed(4)}m`);

  // Beyond max reach clamps cleanly instead of returning NaN
  const farTarget = new THREE.Vector3(0, 1.5, -3.5);
  const farRes = solveTwoBoneIK(upper, mid, end, farTarget, pole, 0.35);
  assert.equal(farRes.reached, false);
  assert.ok(Number.isFinite(farRes.clampedDist));
});

test('applyHeadAndEyeLookAt aims neck, head, and eyes toward world target with head tilt', () => {
  const torso = new THREE.Bone();
  const neck = new THREE.Bone();
  const head = new THREE.Bone();
  const eyeL = new THREE.Bone();
  const eyeR = new THREE.Bone();
  neck.position.set(0, 0.5, 0);
  head.position.set(0, 0.12, 0);
  eyeL.position.set(-0.032, 0.06, -0.07);
  eyeR.position.set(0.032, 0.06, -0.07);
  torso.add(neck);
  neck.add(head);
  head.add(eyeL);
  head.add(eyeR);
  torso.updateWorldMatrix(true, true);

  // Target to Elias's left (+X rotated / facing -Z): local X negative -> positive yaw
  const target = new THREE.Vector3(-1.4, 0.85, -1.8);
  const aim = applyHeadAndEyeLookAt(neck, head, eyeL, eyeR, target, 0.85, 0.12);
  assert.ok(aim.yaw > 0.3, `expected positive yaw toward -X target, got ${aim.yaw}`);
  assert.ok(head.rotation.y > 0.15);
  assert.ok(eyeL.rotation.y > 0.01);
  assert.ok(Math.abs(head.rotation.z - 0.12 * 0.65) < 0.001);
});

test('mirrorPoseLeftRight swaps _l/_r & standard bones with X-plane sign inversion, breathing oscillates smoothly', () => {
  assert.equal(mirrorBoneName('arm_l'), 'arm_r');
  assert.equal(mirrorBoneName('index_02_r'), 'index_02_l');
  assert.equal(mirrorBoneName('leftUpperArm'), 'rightUpperArm');
  assert.equal(mirrorBoneName('spine_02'), 'spine_02');

  const mirrored = mirrorPoseLeftRight({
    arm_l: [0.3, 0.25, -0.4],
    spine_02: [0.1, 0.15, -0.05],
  });
  assert.deepEqual(mirrored.arm_r, [0.3, -0.25, 0.4]);
  assert.deepEqual(mirrored.spine_02, [0.1, -0.15, 0.05]);

  const b0 = evaluateBreathingWeightShiftOverlay(0, 1.0, 1.0);
  const b1 = evaluateBreathingWeightShiftOverlay(1.1, 1.0, 1.0);
  assert.notEqual(b0.chestPitch, b1.chestPitch);
  assert.ok(b1.chestScaleZ > 0.95 && b1.chestScaleZ < 1.05);

  const rooftop = getStarterPose('rooftop');
  assert.equal(rooftop.id, 'rooftop_confident');
  assert.equal(rooftop.headLookAt?.target, 'camera');
});
