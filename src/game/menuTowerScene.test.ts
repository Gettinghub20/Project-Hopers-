import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMenuCameraPose,
  MAIN_MENU_ITEMS,
  MENU_TOWER,
  stepMenuSelectionIndex,
} from './menuTowerScene';

describe('MENU_TOWER specification & camera framing', () => {
  it('defines MENU_TOWER at 120m rooftop height with 1.2s camera transition', () => {
    assert.equal(MENU_TOWER.name, 'MENU_TOWER');
    assert.equal(MENU_TOWER.rooftopElevationM, 120);
    assert.equal(MENU_TOWER.transitionDurationSec, 1.2);
    assert.ok(MENU_TOWER.menuFovDeg <= 50, 'menu camera uses cinematic close-up lens instead of wide fisheye');
  });

  it('orders top-level menu items as CAMPAIGN, MULTIPLAYER, SETTINGS, EXTRAS', () => {
    assert.deepEqual(
      MAIN_MENU_ITEMS.map((item) => item.label),
      ['CAMPAIGN', 'MULTIPLAYER', 'SETTINGS', 'EXTRAS'],
    );
  });

  it('smoothly glides camera from title overlook into cinematic close-up menu pose over transition', () => {
    const titlePose = evaluateMenuCameraPose(0, 0, 0);
    const midPose = evaluateMenuCameraPose(0.5, 0, 0);
    const menuPose = evaluateMenuCameraPose(1, 0, 0);

    // Camera ends in a tight upper-angle cinema close-up targeting chest/head (~1.8m away)
    assert.ok(menuPose.position.y > MENU_TOWER.rooftopElevationM + 1.9);
    assert.ok(menuPose.target.y >= MENU_TOWER.rooftopElevationM + 1.25);
    const camToTargetDist = Math.hypot(
      menuPose.position.x - menuPose.target.x,
      menuPose.position.y - menuPose.target.y,
      menuPose.position.z - menuPose.target.z,
    );
    assert.ok(camToTargetDist < 2.1, `Expected tight close-up camera distance, got ${camToTargetDist}`);

    // Mid-point sits smoothly between title and final menu coordinates
    const minX = Math.min(titlePose.position.x, menuPose.position.x);
    const maxX = Math.max(titlePose.position.x, menuPose.position.x);
    assert.ok(midPose.position.x > minX && midPose.position.x < maxX);
    assert.ok(midPose.fov < titlePose.fov && midPose.fov > menuPose.fov);
  });

  it('applies subtle AR camera parallax when cursor or gyro input tilts', () => {
    const neutral = evaluateMenuCameraPose(1, 0, 0, 120, { x: 0, y: 0 });
    const tilted = evaluateMenuCameraPose(1, 0, 0, 120, { x: 1, y: -0.5 });
    assert.ok(tilted.position.x > neutral.position.x + 0.1);
    assert.ok(tilted.position.y > neutral.position.y + 0.03);
    assert.notEqual(tilted.roll, neutral.roll);
  });

  it('nudges camera subtly when switching selected items without dizzy swings', () => {
    const poseA = evaluateMenuCameraPose(1, 0, 0);
    const poseB = evaluateMenuCameraPose(1, 1, 0);
    const dist = Math.hypot(
      poseB.position.x - poseA.position.x,
      poseB.position.y - poseA.position.y,
      poseB.position.z - poseA.position.z,
    );
    assert.ok(dist > 0.05 && dist < 0.35, `Expected subtle camera nudge, got ${dist}`);
  });

  it('wraps menu selection cleanly with up/down navigation', () => {
    assert.equal(stepMenuSelectionIndex(0, -1), 3);
    assert.equal(stepMenuSelectionIndex(3, 1), 0);
    assert.equal(stepMenuSelectionIndex(1, 1), 2);
  });
});
