import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { simulateRagdollDrop } from './characterRig';
import { buildHumanoidSkinnedRig } from './humanoidRig';
import {
  ACT1_SCENE1_DROP,
  buildCutsceneProps,
  DROP_PLATFORM_Y,
  OpeningCutsceneController,
  updateCutsceneProps,
} from './openingCutscene';
import {
  applyTiedHandsPose,
  buildWristZipTieProp,
  evaluateEliasStruggle,
  updateWristZipTieProp,
} from './struggleAnimation';

test('evaluateEliasStruggle drives periodic bursts, exhaustion slumps, hit stuns, and doorway peak panic', () => {
  const quiet = evaluateEliasStruggle(-1);
  assert.equal(quiet.intensity, 0);

  // Sample across one 2.45s burst + exhaustion cycle around t = 12..14.4s
  const samples = [];
  for (let i = 0; i <= 24; i++) {
    samples.push(evaluateEliasStruggle(12.25 + i * 0.1));
  }
  const maxBurst = Math.max(...samples.map((s) => s.burstPhase));
  const maxExhaustion = Math.max(...samples.map((s) => s.exhaustion));
  assert.ok(maxBurst > 0.85, `expected strong effort burst spike, got ${maxBurst}`);
  assert.ok(maxExhaustion > 0.85, `expected exhaustion slump recovery phase, got ${maxExhaustion}`);

  // Guard rifle-butt strike at 18.2s briefly stuns struggle
  const preHit = evaluateEliasStruggle(17.7);
  const stunned = evaluateEliasStruggle(18.6);
  assert.ok(stunned.intensity < preHit.intensity, 'expected guard hit to stun struggle intensity');

  // Doorway haul at 39.1s reaches maximum frantic panic
  const haul = evaluateEliasStruggle(39.1);
  assert.ok(haul.intensity > 0.9, `expected peak doorway panic, got ${haul.intensity}`);

  // Muffled shout windows align with Elias sack dialogue
  const speaking = evaluateEliasStruggle(10.5);
  assert.ok(speaking.muffledShoutEnv > 0.5);
});

test('applyTiedHandsPose pins wrists behind lower spine with spanning zip tie and snaps free cleanly', () => {
  const rig = buildHumanoidSkinnedRig({ variant: 'elias', firstPerson: false });
  const zip = buildWristZipTieProp();
  rig.root.add(zip.group);
  try {
    applyTiedHandsPose(rig.bones, 0, 0.7, 10.5);
    rig.root.updateMatrixWorld(true);

    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();
    const pelvis = new THREE.Vector3();
    rig.bones.leftHand.getWorldPosition(pL);
    rig.bones.rightHand.getWorldPosition(pR);
    rig.bones.hips.getWorldPosition(pelvis);

    assert.ok(pL.z > pelvis.z + 0.08, `expected left wrist behind back (z=${pL.z} > pelvis ${pelvis.z})`);
    assert.ok(pR.z > pelvis.z + 0.08, `expected right wrist behind back (z=${pR.z} > pelvis ${pelvis.z})`);
    const wristGap = pL.distanceTo(pR);
    assert.ok(wristGap < 0.28, `expected wrists closely bound behind back, got gap=${wristGap}`);

    updateWristZipTieProp(zip, rig.bones.leftHand, rig.bones.rightHand, false);
    assert.equal(zip.bridge.visible, true);

    // Snap apart recoils wrists wider and breaks zip-tie bridge
    applyTiedHandsPose(rig.bones, 1, 0, 55.6);
    rig.root.updateMatrixWorld(true);
    rig.bones.leftHand.getWorldPosition(pL);
    rig.bones.rightHand.getWorldPosition(pR);
    updateWristZipTieProp(zip, rig.bones.leftHand, rig.bones.rightHand, true);
    assert.equal(zip.bridge.visible, false);
    assert.ok(pL.distanceTo(pR) > wristGap + 0.15, 'expected arms to recoil apart when zip tie snaps');
  } finally {
    rig.dispose();
    for (const d of zip.disposables) d.dispose();
  }
});

test('Item 2 sack is parented to head bone and tied Act 1 ragdoll falls shoulder/face-first then unbinds by broken wall', () => {
  const timeline = simulateRagdollDrop(ACT1_SCENE1_DROP.ragdollDrop!.config);
  const atImpact = timeline.sampleAt(timeline.impactTime + 0.08);
  assert.ok(atImpact.handsTied);
  assert.ok(atImpact.rootRot.x < -0.7, `expected forward face/shoulder impact pitch, got rootRx=${atImpact.rootRot.x}`);
  assert.ok((atImpact.boneRotations.leftUpperArm?.y ?? 0) < -0.7, 'expected left arm pinned behind back during drop');

  // Stunned prone lie on +15m deck without underground sinking
  const stunned = timeline.sampleAt(timeline.impactTime + 3.5);
  assert.equal(stunned.grounded, true);
  assert.ok(stunned.pos.y >= DROP_PLATFORM_Y, `expected above deck floor, got y=${stunned.pos.y}`);
  assert.ok(stunned.rootRot.x < -1.0, `expected prone stunned torso tilt, got rootRx=${stunned.rootRot.x}`);

  const ctrl = new OpeningCutsceneController();
  const scene = new THREE.Scene();
  const rig = buildCutsceneProps(scene);
  try {
    assert.equal(rig.cabinSack.parent, rig.eliasRig.headGroup);
    assert.equal(rig.dropSack.parent, rig.dropEliasRig.headGroup);

    // Cabin struggle keeps sack & zip tie visible
    const cabin = ctrl.sample(11.0, 60);
    updateCutsceneProps(rig, cabin, 1 / 60, 0, DROP_PLATFORM_Y, 0);
    assert.equal(rig.cabinSack.visible, true);
    assert.equal(rig.cabinZipTie.group.visible, true);

    // Scrape against broken wall slides sack off head onto concrete by 54.6s
    const scrapeMid = ctrl.sample(54.35, 60);
    updateCutsceneProps(rig, scrapeMid, 1 / 60, 2.65, DROP_PLATFORM_Y, 12.5);
    assert.equal(rig.dropEliasRig.group.visible, true);
    assert.equal(rig.dropSack.visible, true);
    assert.ok(rig.dropSack.position.y > 0.05, 'expected sack sliding upward off head');

    // Snapped zip-tie recoil at 55.65s shows bare head + fallen sack + broken bridge before first-person hands at 56.0s
    const snapFrame = ctrl.sample(55.65, 60);
    assert.equal(snapFrame.hands, false);
    updateCutsceneProps(rig, snapFrame, 1 / 60, 2.65, DROP_PLATFORM_Y, 12.5);
    assert.equal(rig.dropSack.visible, false);
    assert.equal(rig.fallenSack.visible, true);
    assert.equal(rig.dropZipTie.bridge.visible, false);

    const fpStart = ctrl.sample(56.05, 60);
    assert.equal(fpStart.hands, true);
    updateCutsceneProps(rig, fpStart, 1 / 60, 2.65, DROP_PLATFORM_Y, 12.5);
    assert.equal(rig.dropEliasRig.group.visible, false);
  } finally {
    for (const d of rig.disposables) d.dispose();
  }
});

test('Item 3 escorts actively restrain Elias via IK, execute strike/shove/doorway haul, and spawn wind streaks', () => {
  const ctrl = new OpeningCutsceneController();
  const scene = new THREE.Scene();
  const rig = buildCutsceneProps(scene);
  try {
    // 11.0s: Guard L right hand grips Elias left shoulder; Guard R left hand grips Elias right shoulder
    const fRestrain = ctrl.sample(11.0, 60);
    updateCutsceneProps(rig, fRestrain, 1 / 60, 0, DROP_PLATFORM_Y, 0);
    rig.heli.updateMatrixWorld(true);
    const guardRHandPos = new THREE.Vector3();
    const eliasLShoulderPos = new THREE.Vector3();
    rig.guardLRig.skinnedRig.bones.rightHand!.getWorldPosition(guardRHandPos);
    rig.eliasRig.skinnedRig.bones.leftUpperArm!.getWorldPosition(eliasLShoulderPos);
    assert.ok(
      guardRHandPos.distanceTo(eliasLShoulderPos) < 0.24,
      `expected Warden right hand IK restraining Elias left shoulder (<0.24m), got ${guardRHandPos.distanceTo(eliasLShoulderPos).toFixed(3)}m`,
    );
    assert.equal(rig.doorWindGroup.visible, false);

    // 18.26s: Rifle-butt rib strike & pilot glance check
    const fHit = ctrl.sample(18.26, 60);
    updateCutsceneProps(rig, fHit, 1 / 60, 0, DROP_PLATFORM_Y, 0);
    rig.heli.updateMatrixWorld(true);
    const hitHandPos = new THREE.Vector3();
    const eliasChestPos = new THREE.Vector3();
    rig.guardLRig.skinnedRig.bones.rightHand!.getWorldPosition(hitHandPos);
    rig.eliasRig.chestGroup.getWorldPosition(eliasChestPos);
    assert.ok(hitHandPos.distanceTo(eliasChestPos) < 0.30, 'expected Warden right hand driving toward Elias ribs at 18.26s');
    assert.ok(rig.pilotRig.headGroup.rotation.y < -0.25, 'expected Pilot glancing back toward cabin commotion');

    // 22.18s: Tally left hand shoves Elias head
    const fShove = ctrl.sample(22.18, 60);
    updateCutsceneProps(rig, fShove, 1 / 60, 0, DROP_PLATFORM_Y, 0);
    rig.heli.updateMatrixWorld(true);
    const tallyLHand = new THREE.Vector3();
    const eliasHead = new THREE.Vector3();
    rig.guardRRig.skinnedRig.bones.leftHand!.getWorldPosition(tallyLHand);
    rig.eliasRig.headGroup.getWorldPosition(eliasHead);
    assert.ok(tallyLHand.distanceTo(eliasHead) < 0.30, 'expected Tally left hand shoving Elias head at 22.18s');

    // 39.15s: Doorway breach activates wind streaks, slow-mo beat (<0.6), and both guards stand out of seats
    const fBreach = ctrl.sample(39.15, 60);
    updateCutsceneProps(rig, fBreach, 1 / 60, 0, DROP_PLATFORM_Y, 0);
    assert.equal(rig.doorWindGroup.visible, true);
    assert.ok(fBreach.timeScale < 0.6, `expected doorway slow-mo beat, got timeScale=${fBreach.timeScale}`);
    assert.ok(rig.guardLRig.hips.position.y > 0.65, 'expected Warden standing out of seat during doorway haul');
    assert.ok(rig.guardRRig.hips.position.y > 0.65, 'expected Tally standing out of seat during doorway throw');
  } finally {
    for (const d of rig.disposables) d.dispose();
  }
});

