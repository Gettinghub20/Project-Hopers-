import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyRagdollPoseToBones,
  BASE_HUMANOID_BONES,
  buildCharacterSkinnedRig,
  CHARACTER_PALETTES,
  createHumanoidSkeleton,
  simulateRagdollDrop,
  UV_ATLAS,
} from './characterRig';

test('createHumanoidSkeleton defines all 21 base bones with anatomical parent-child hierarchy and sockets', () => {
  const skel = createHumanoidSkeleton();

  assert.equal(BASE_HUMANOID_BONES.length, 21);
  assert.equal(skel.boneList.length, 21);

  for (const name of BASE_HUMANOID_BONES) {
    assert.ok(skel.bones[name], `missing bone ${name}`);
    assert.equal(skel.bones[name].name, name);
  }

  // Spine chain
  assert.equal(skel.bones.spine.parent, skel.bones.hips);
  assert.equal(skel.bones.chest.parent, skel.bones.spine);
  assert.equal(skel.bones.neck.parent, skel.bones.chest);
  assert.equal(skel.bones.head.parent, skel.bones.neck);

  // Arm chains
  assert.equal(skel.bones.leftShoulder.parent, skel.bones.chest);
  assert.equal(skel.bones.leftUpperArm.parent, skel.bones.leftShoulder);
  assert.equal(skel.bones.leftForearm.parent, skel.bones.leftUpperArm);
  assert.equal(skel.bones.leftHand.parent, skel.bones.leftForearm);

  assert.equal(skel.bones.rightShoulder.parent, skel.bones.chest);
  assert.equal(skel.bones.rightUpperArm.parent, skel.bones.rightShoulder);
  assert.equal(skel.bones.rightForearm.parent, skel.bones.rightUpperArm);
  assert.equal(skel.bones.rightHand.parent, skel.bones.rightForearm);

  // Leg chains
  assert.equal(skel.bones.leftThigh.parent, skel.bones.hips);
  assert.equal(skel.bones.leftShin.parent, skel.bones.leftThigh);
  assert.equal(skel.bones.leftFoot.parent, skel.bones.leftShin);
  assert.equal(skel.bones.leftToe.parent, skel.bones.leftFoot);

  assert.equal(skel.bones.rightThigh.parent, skel.bones.hips);
  assert.equal(skel.bones.rightShin.parent, skel.bones.rightThigh);
  assert.equal(skel.bones.rightFoot.parent, skel.bones.rightShin);
  assert.equal(skel.bones.rightToe.parent, skel.bones.rightFoot);

  skel.skeleton.dispose();
});

test('buildCharacterSkinnedRig binds a valid Three.js SkinnedMesh with normalized skin weights', () => {
  const rig = buildCharacterSkinnedRig({ variant: 'elias', firstPerson: false });

  assert.equal(rig.skinnedMesh.isSkinnedMesh, true);
  assert.equal(rig.skinnedMesh.skeleton, rig.skeleton);
  assert.ok(rig.triangleCount >= 1500 && rig.triangleCount <= 3000);

  const skinWeight = rig.skinnedMesh.geometry.getAttribute('skinWeight');
  const skinIndex = rig.skinnedMesh.geometry.getAttribute('skinIndex');
  assert.ok(skinWeight && skinIndex);

  for (let i = 0; i < skinWeight.count; i++) {
    const sum =
      skinWeight.getX(i) +
      skinWeight.getY(i) +
      skinWeight.getZ(i) +
      skinWeight.getW(i);
    assert.ok(Math.abs(sum - 1.0) < 0.001, `vertex ${i} skin weight sum ${sum} != 1`);
  }

  const posAttr = rig.skinnedMesh.geometry.getAttribute('position');
  const uvAttr = rig.skinnedMesh.geometry.getAttribute('uv');
  assert.ok(uvAttr, 'merged geometry must include uv attribute');
  assert.equal(uvAttr.count, posAttr.count);
  assert.equal(CHARACTER_PALETTES.elias.jacket, 0x911d22);
  assert.equal(CHARACTER_PALETTES.elias.skin, 0xc29379);

  const boxes = Object.entries(UV_ATLAS);
  for (let i = 0; i < boxes.length; i++) {
    const [nameA, a] = boxes[i];
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 512 && a.y + a.h <= 512, `UV box ${nameA} out of bounds`);
    for (let j = i + 1; j < boxes.length; j++) {
      const [nameB, b] = boxes[j];
      const overlaps =
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.h &&
        a.y + a.h > b.y;
      assert.equal(overlaps, false, `UV_ATLAS boxes ${nameA} and ${nameB} overlap`);
    }
  }

  rig.setFirstPerson(true);
  assert.ok(rig.bones.head.scale.x < 0.01);
  rig.setFirstPerson(false);
  assert.equal(rig.bones.head.scale.x, 1);

  rig.dispose();
});

test('simulateRagdollDrop simulates midair fall, +15m ground impact without tunneling, and smooth recovery blend', () => {
  const rig = buildCharacterSkinnedRig({ variant: 'elias', firstPerson: false });
  const sim = simulateRagdollDrop({
    startPos: { x: 2.38, y: 18.6, z: 12.95 },
    startVel: { x: 1.55, y: -0.65, z: -0.58 },
    targetLandPos: { x: 2.65, y: 15.0, z: 12.5 },
    groundY: 15.0,
    duration: 5.0,
    recoveryStartLocal: 2.4,
    finalYaw: Math.PI * 1.12,
  });

  const air = sim.sampleAt(0.25);
  assert.equal(air.grounded, false);
  assert.ok(air.pos.y > 15.0 && air.pos.y < 18.6, `expected midair height, got ${air.pos.y}`);
  assert.equal(air.ragdollWeight, 1);

  // Verify no frame ever tunnels below groundY
  for (const s of sim.samples) {
    assert.ok(s.pos.y >= 15.0 - 1e-4, `ragdoll tunneled below groundY at t=${s.time}: ${s.pos.y}`);
  }

  const settled = sim.sampleAt(2.2);
  assert.equal(settled.grounded, true);
  assert.ok(Math.abs(settled.pos.y - 15.0) < 0.01, `expected settled on +15m ground, got ${settled.pos.y}`);
  assert.ok(Math.hypot(settled.pos.x - 2.65, settled.pos.z - 12.5) < 0.2);

  // Recovery phase blends ragdollWeight smoothly from 1 toward 0
  const recovered = sim.sampleAt(5.0);
  assert.ok(recovered.ragdollWeight < 0.02);

  // Applying ragdoll pose mutates bones cleanly within anatomical limits
  const beforeChestX = rig.bones.chest.rotation.x;
  applyRagdollPoseToBones(rig.bones, rig.restPositions, settled);
  assert.notEqual(rig.bones.chest.rotation.x, beforeChestX);
  assert.ok(rig.bones.leftShin.rotation.x <= 0, 'knee must bend anatomically backward');

  rig.dispose();
});
