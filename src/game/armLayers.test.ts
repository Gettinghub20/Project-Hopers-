import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyItemLayerOverlay,
  computeGroundedArmLocomotion,
} from './armLayers';

test('idle, walk, and sprint arm poses obey low-frame Mirror\'s Edge posture and loose fingers', () => {
  const idle = computeGroundedArmLocomotion({
    horizSpeed: 0,
    stridePhase: 0,
    sprintBlend: 0,
    breathWave: 0.2,
    idleBlend: 1,
    crouchBlend: 0,
  });
  const walk = computeGroundedArmLocomotion({
    horizSpeed: 3.3,
    stridePhase: Math.PI * 0.5,
    sprintBlend: 0,
    breathWave: 0,
    idleBlend: 0,
    crouchBlend: 0,
  });
  const sprint = computeGroundedArmLocomotion({
    horizSpeed: 6.4,
    stridePhase: Math.PI * 0.5,
    sprintBlend: 1,
    breathWave: 0,
    idleBlend: 0,
    crouchBlend: 0,
  });

  // Standing still: arms hang nearly straight down (-1.46 rad) with small elbow curve
  assert.ok(idle.left.rotX < -1.4);
  assert.ok(idle.left.elbowX < 0.3);
  assert.ok(idle.left.fingerCurl < 0.32);

  // Walking: left & right swing opposite directions around low hang
  assert.ok(Math.abs(walk.left.rotX - walk.right.rotX) > 0.25);
  assert.ok(walk.left.fingerCurl < 0.3);

  // Sprinting: arms stay low (negative rotX), forearms swing opposite, fingers stay loose (< 0.25)
  assert.ok(sprint.left.rotX < -0.82 && sprint.right.rotX < -0.82);
  assert.ok(Math.abs(sprint.left.rotX - sprint.right.rotX) > 0.5);
  assert.ok(sprint.left.fingerCurl <= 0.22);
  assert.ok(sprint.right.fingerCurl <= 0.22);
  assert.ok(sprint.right.posY < -0.015);
});

test('applyItemLayerOverlay allows future per-arm weapon/gadget overrides cleanly', () => {
  const base = computeGroundedArmLocomotion({
    horizSpeed: 3.0,
    stridePhase: 0,
    sprintBlend: 0,
    breathWave: 0,
    idleBlend: 0,
    crouchBlend: 0,
  });

  const inactive = applyItemLayerOverlay(base, {
    leftWeight: 0,
    rightWeight: 0,
    rightPose: { rotX: -0.25, elbowX: 1.4, fingerCurl: 0.92 },
  });
  assert.equal(inactive.right.rotX, base.right.rotX);

  const equippedRight = applyItemLayerOverlay(base, {
    leftWeight: 0,
    rightWeight: 1,
    rightPose: { rotX: -0.25, elbowX: 1.4, fingerCurl: 0.92 },
  });
  assert.equal(equippedRight.left.rotX, base.left.rotX);
  assert.equal(equippedRight.right.rotX, -0.25);
  assert.equal(equippedRight.right.fingerCurl, 0.92);
});

test('stealth crouch idle and crouch-walk keep arms tucked cleanly with valid finite poses', () => {
  const crouchIdle = computeGroundedArmLocomotion({
    horizSpeed: 0,
    stridePhase: 0,
    sprintBlend: 0,
    breathWave: 0.25,
    idleBlend: 1,
    crouchBlend: 1,
  });
  const crouchWalk = computeGroundedArmLocomotion({
    horizSpeed: 2.3,
    stridePhase: Math.PI * 0.5,
    sprintBlend: 1,
    breathWave: 0,
    idleBlend: 0,
    crouchBlend: 1,
  });

  assert.ok(Number.isFinite(crouchIdle.left.rotX) && Number.isFinite(crouchIdle.right.rotX));
  assert.ok(crouchIdle.left.elbowX > 0.45 && crouchIdle.right.elbowX > 0.45);
  assert.ok(crouchIdle.left.fingerCurl >= 0.28);
  assert.ok(Math.abs(crouchWalk.left.rotX - crouchWalk.right.rotX) > 0.05);
  assert.ok(crouchWalk.right.posY < 0.02);
});

