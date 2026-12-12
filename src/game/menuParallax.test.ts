import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapOrientationDeltaToParallax,
  mapRotationRateToScreenDelta,
  normalizeCursorToParallax,
  shortestAngleDeltaDeg,
} from './menuParallax';

describe('menuParallax cursor and gyro normalization', () => {
  it('maps cursor center to (0,0) and viewport corners to [-1,1]', () => {
    const center = normalizeCursorToParallax(500, 400, 1000, 800);
    assert.equal(center.x, 0);
    assert.equal(center.y, 0);

    const topLeft = normalizeCursorToParallax(0, 0, 1000, 800);
    assert.equal(topLeft.x, -1);
    assert.equal(topLeft.y, -1);

    const bottomRight = normalizeCursorToParallax(1200, 900, 1000, 800);
    assert.equal(bottomRight.x, 1);
    assert.equal(bottomRight.y, 1);
  });

  it('maps portrait and landscape device orientation tilts + yaw cleanly to [-1, 1]', () => {
    const neutral = mapOrientationDeltaToParallax(0, 0, 0);
    assert.equal(neutral.x, 0);
    assert.equal(neutral.y, 0);

    // Portrait: +gamma tilts right (+x), +beta tilts forward/down (+y)
    const portraitRight = mapOrientationDeltaToParallax(0, 10, 0);
    assert.ok(portraitRight.x > 0.8 && portraitRight.x <= 1);
    assert.equal(portraitRight.y, 0);

    // Upright yaw pan (alpha) moves horizontal X even when gamma is zero
    const yawLeft = mapOrientationDeltaToParallax(0, 0, 0, 10, -12);
    assert.ok(yawLeft.x > 0.7 && yawLeft.x <= 1);

    // Landscape 90deg: tilting left/right maps -deltaBeta -> +x
    const landscapeTilt = mapOrientationDeltaToParallax(-10, 0, 90);
    assert.ok(landscapeTilt.x > 0.8 && landscapeTilt.x <= 1);
  });

  it('maps DeviceMotion gyro rotationRate across portrait and landscape screen orientations', () => {
    // Portrait: yaw around Y (beta) drives X, pitch around X (alpha) drives Y
    const p = mapRotationRateToScreenDelta(-20, -30, 0, 0);
    assert.ok(p.x > 0 && p.y > 0);

    // Landscape 90deg: pitch around device X (alpha) swaps to horizontal screen X
    const l = mapRotationRateToScreenDelta(30, -20, 0, 90);
    assert.ok(l.x > 0 && l.y > 0);
  });

  it('computes shortest wrapped angle delta across +/-180 deg seam', () => {
    assert.equal(shortestAngleDeltaDeg(-175, 175), 10);
    assert.equal(shortestAngleDeltaDeg(175, -175), -10);
  });
});
