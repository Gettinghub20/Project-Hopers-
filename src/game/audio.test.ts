import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFootstepAcousticParams,
  computeStormWeatherAudioParams,
  computeTensionAudioParams,
} from './audio';

test('computeTensionAudioParams scales drone filter and shimmer with stamina and speed without heartbeat or tinnitus ring', () => {
  const calm = computeTensionAudioParams(1.0, 0, 0, 'grounded', 0);
  const sprinting = computeTensionAudioParams(0.95, 6.6, 0, 'grounded', 0);
  const lowStaminaSprint = computeTensionAudioParams(0.18, 6.6, 0, 'grounded', 0.4);
  const collapsed = computeTensionAudioParams(0.0, 0, 0, 'collapsed', 0.5);

  assert.equal('heartbeatGain' in calm, false);
  assert.equal('heartbeatBpm' in calm, false);
  assert.equal('ringGain' in calm, false);

  assert.ok(calm.tensionLevel < 0.1, 'calm idle at full stamina should have very low tension');
  assert.equal(calm.shimmerGain, 0);

  assert.ok(sprinting.speedIntensity > calm.speedIntensity + 0.8);
  assert.ok(sprinting.tensionLevel > calm.tensionLevel + 0.3);
  assert.ok(sprinting.tensionFilterHz > calm.tensionFilterHz + 150);

  assert.ok(lowStaminaSprint.tensionLevel > sprinting.tensionLevel + 0.25);
  assert.ok(lowStaminaSprint.shimmerGain > sprinting.shimmerGain);
  assert.ok(lowStaminaSprint.tensionDroneGain > sprinting.tensionDroneGain);

  assert.ok(collapsed.staminaStress >= 0.9);
  assert.ok(collapsed.tensionDroneGain > calm.tensionDroneGain + 0.05);
});

test('computeTensionAudioParams keeps crouch movement subdued compared to upright sprint', () => {
  const crouching = computeTensionAudioParams(0.9, 2.2, 0, 'crouching', 0);
  const sprinting = computeTensionAudioParams(0.9, 6.2, 0, 'grounded', 0);

  assert.ok(crouching.speedIntensity < sprinting.speedIntensity * 0.3);
  assert.ok(crouching.tensionDroneGain < sprinting.tensionDroneGain);
});

test('computeFootstepAcousticParams differentiates walk, sprint, stealth crouch, and metallic vs concrete surfaces', () => {
  const walkConcrete = computeFootstepAcousticParams(0.85, false, false, 'concrete');
  const sprintConcrete = computeFootstepAcousticParams(1.25, true, false, 'concrete');
  const crouchConcrete = computeFootstepAcousticParams(0.45, false, true, 'concrete');
  const walkIron = computeFootstepAcousticParams(0.85, false, false, 'darkIron');

  assert.ok(sprintConcrete.heelGain > walkConcrete.heelGain);
  assert.ok(sprintConcrete.toeDelaySec < walkConcrete.toeDelaySec);
  assert.ok(sprintConcrete.clothGain > walkConcrete.clothGain * 2);

  assert.ok(crouchConcrete.heelGain < walkConcrete.heelGain * 0.3);
  assert.ok(crouchConcrete.toeDelaySec > walkConcrete.toeDelaySec);

  assert.equal(walkConcrete.ringGain, 0);
  assert.ok(walkIron.ringGain > 0.015);
  assert.ok(walkIron.heelHz > walkConcrete.heelHz);
});

test('computeStormWeatherAudioParams layers rainfall mist, droplet patter, and cloud storm gusts', () => {
  const dryCalm = computeStormWeatherAudioParams(0, 0.15, 1.5, 0, 0);
  const stormPeak = computeStormWeatherAudioParams(0.92, 0.95, 10.5, 6.4, 15);

  assert.equal(dryCalm.rainMistGain, 0);
  assert.equal(dryCalm.rainPatterGain, 0);
  assert.ok(dryCalm.stormWindGain < 0.05);

  assert.ok(stormPeak.rainMistGain > 0.18);
  assert.ok(stormPeak.rainPatterGain > 0.22);
  assert.ok(stormPeak.stormRumbleGain > dryCalm.stormRumbleGain + 0.08);
  assert.ok(stormPeak.stormWindGain > dryCalm.stormWindGain * 3);
  assert.ok(stormPeak.stormWindHz > dryCalm.stormWindHz + 300);
});
