import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPreset,
  computeEffectiveRenderPixelRatio,
  detectMobileHardwareProfile,
  getDefaultSettings,
  PRESET_CONFIGS,
} from './settings';

test('detectMobileHardwareProfile identifies Oppo A92 UA, CPH2059, and Adreno 610 GPU', () => {
  assert.equal(
    detectMobileHardwareProfile({
      userAgent:
        'Mozilla/5.0 (Linux; Android 11; CPH2059) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
      devicePixelRatio: 2.625,
      maxTouchPoints: 5,
    }),
    'oppo_a92',
  );

  assert.equal(
    detectMobileHardwareProfile({
      userAgent: 'Mozilla/5.0 (Linux; Android 10; OPPO A92)',
      devicePixelRatio: 2.625,
      maxTouchPoints: 5,
    }),
    'oppo_a92',
  );

  assert.equal(
    detectMobileHardwareProfile({
      userAgent: 'Mozilla/5.0 (Linux; Android 11; K)',
      gpuRenderer: 'ANGLE (Qualcomm, Adreno (TM) 610, OpenGL ES 3.2)',
      devicePixelRatio: 2.0,
      maxTouchPoints: 5,
    }),
    'oppo_a92',
  );

  // Android 10+ reduced UA with touch + high DPR falls back to Oppo A92 mobile profile
  assert.equal(
    detectMobileHardwareProfile({
      userAgent:
        'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      devicePixelRatio: 2.625,
      maxTouchPoints: 5,
    }),
    'oppo_a92',
  );

  // Desktop stays ps2_atmospheric
  assert.equal(
    detectMobileHardwareProfile({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
      devicePixelRatio: 1.0,
      maxTouchPoints: 0,
    }),
    'ps2_atmospheric',
  );
});

test('computeEffectiveRenderPixelRatio caps high-DPR Oppo A92 displays for 60 FPS fill-rate', () => {
  // On Oppo A92 (DPR ~ 2.625, renderScale = 0.52), caps base DPR to 1.35 -> ~0.702 effective DPR
  const oppoScale = computeEffectiveRenderPixelRatio(
    2.625,
    PRESET_CONFIGS.oppo_a92.renderScale,
    'oppo_a92',
    false,
  );
  assert.ok(oppoScale > 0.65 && oppoScale < 0.76, `unexpected scale: ${oppoScale}`);

  // Software GL always forces 1.0
  assert.equal(
    computeEffectiveRenderPixelRatio(2.625, 0.52, 'oppo_a92', true),
    1,
  );

  // Desktop 1x DPR with 0.6 renderScale stays crisp (>= 0.45)
  const desktopScale = computeEffectiveRenderPixelRatio(
    1,
    0.6,
    'ps2_atmospheric',
    false,
  );
  assert.equal(Number(desktopScale.toFixed(2)), 0.6);
});

test('applyPreset applies Oppo A92 60 FPS GPU-friendly defaults without losing audio/cycle fields', () => {
  const base = getDefaultSettings('ps2_atmospheric');
  base.muted = true;
  base.timeOfDay = 5.2;

  const next = applyPreset(base, 'oppo_a92');
  assert.equal(next.preset, 'oppo_a92');
  assert.equal(next.ps2Filter, 'off');
  assert.equal(next.cloudQuality, 'low');
  assert.equal(next.shadowQuality, 'off');
  assert.equal(next.motionBlur, 0);
  assert.equal(next.lightingBudget, 'minimal');
  assert.equal(next.muted, true);
  assert.equal(next.timeOfDay, 5.2);
});

test('vertical FOV defaults to 60 across all hardware profiles', () => {
  for (const preset of Object.values(PRESET_CONFIGS)) {
    assert.equal(preset.fov, 60);
  }
  assert.equal(getDefaultSettings('ps2_atmospheric').fov, 60);
  assert.equal(getDefaultSettings('oppo_a92').fov, 60);
});
