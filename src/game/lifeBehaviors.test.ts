import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LifeBehaviorDirector,
  computeColdFactor,
  computeFingerCurlTarget,
  createSpring,
  stepSpring,
  type IdleActionType,
} from './lifeBehaviors';

test('computeColdFactor peaks around 05:00 AM and drops to 0 by warm afternoon', () => {
  const cold5am = computeColdFactor(5.0);
  const cold430 = computeColdFactor(4.5);
  const midDay = computeColdFactor(14.0);
  const dusk = computeColdFactor(18.0);

  assert.equal(cold5am, 1);
  assert.ok(cold430 > 0.9);
  assert.equal(midDay, 0);
  assert.equal(dusk, 0);
});

test('critically damped spring converges smoothly toward target without NaN', () => {
  const s = createSpring(0);
  for (let i = 0; i < 90; i++) {
    stepSpring(s, 1.5, 160, 22, 1 / 60);
  }
  assert.ok(Math.abs(s.val - 1.5) < 0.02);
});

test('computeFingerCurlTarget distinguishes splaying for grabs vs tight ledge grip vs loose sprint fingers', () => {
  const airReach = computeFingerCurlTarget({
    moveState: 'airborne',
    sprintBlend: 0,
    nearGrab: true,
    behaviorCurl: 0.26,
  });
  const ledgeGrip = computeFingerCurlTarget({
    moveState: 'hanging',
    sprintBlend: 0,
    nearGrab: true,
    behaviorCurl: 0.26,
  });
  const sprintLoose = computeFingerCurlTarget({
    moveState: 'grounded',
    sprintBlend: 1,
    nearGrab: false,
    behaviorCurl: 0.22,
  });

  assert.ok(airReach < 0.2, `expected splayed open hand near grab, got ${airReach}`);
  assert.ok(ledgeGrip > 0.9, `expected tight ledge fist grip, got ${ledgeGrip}`);
  assert.ok(sprintLoose < 0.28, `expected loose sprint fingers, got ${sprintLoose}`);
});

test('LifeBehaviorDirector triggers lifelike idle & mid-walk micro-animations and cold breath puffs', () => {
  const director = new LifeBehaviorDirector();
  const seenActions = new Set<IdleActionType>();
  let maxPuff = 0;
  let sawCoughOrSniffle = false;

  // Simulate standing idle in cold 05:00 AM morning for ~28 seconds
  for (let i = 0; i < 1680; i++) {
    const out = director.update({
      dt: 1 / 60,
      moveState: 'grounded',
      horizSpeed: 0,
      staminaRatio: 0.95,
      idleTime: 2.0 + i / 60,
      coldFactor: 1.0,
      rainIntensity: 0,
    });
    if (out.activeAction !== 'none') {
      seenActions.add(out.activeAction);
    }
    if (out.puffStrength > maxPuff) maxPuff = out.puffStrength;
    if (out.coughTriggered || out.sniffleTriggered) sawCoughOrSniffle = true;
  }

  assert.ok(seenActions.size >= 3, `expected varied idle actions, saw: ${[...seenActions].join(', ')}`);
  assert.ok(maxPuff > 0.45, 'expected strong respiratory breath puff window');

  // Simulate slow walking with fatigue to verify mid-walk micro-behaviors (chestHurt / cough / sniffle)
  const walkSeen = new Set<IdleActionType>();
  for (let i = 0; i < 1200; i++) {
    const out = director.update({
      dt: 1 / 60,
      moveState: 'grounded',
      horizSpeed: 2.8,
      staminaRatio: 0.45,
      idleTime: 0,
      coldFactor: 0.9,
      rainIntensity: 0,
    });
    if (out.activeAction !== 'none') {
      walkSeen.add(out.activeAction);
    }
    if (out.coughTriggered || out.sniffleTriggered) sawCoughOrSniffle = true;
  }

  assert.ok(walkSeen.size >= 1, 'expected mid-walk micro-behaviors (chestHurt, cough, or sniffle)');
  assert.ok(sawCoughOrSniffle || walkSeen.has('chestHurt'));
});
