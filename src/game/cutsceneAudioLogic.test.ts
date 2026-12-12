import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  HELICOPTER_LOOP_URL,
  POLICE_RADIO_CLIP_URLS,
  computeHelicopterMixEnvelope,
  pickNextRadioClipIndex,
} from './cutsceneAudioLogic';

test('Item 5 real audio asset files exist in public/audio and are non-empty', () => {
  const heliRel = HELICOPTER_LOOP_URL.replace(/^\.\//, 'public/');
  assert.ok(fs.existsSync(path.resolve(heliRel)), `Missing ${heliRel}`);
  assert.ok(fs.statSync(path.resolve(heliRel)).size > 50_000);

  assert.equal(POLICE_RADIO_CLIP_URLS.length, 6);
  for (const url of POLICE_RADIO_CLIP_URLS) {
    const rel = url.replace(/^\.\//, 'public/');
    assert.ok(fs.existsSync(path.resolve(rel)), `Missing ${rel}`);
    assert.ok(fs.statSync(path.resolve(rel)).size > 10_000);
  }
});

test('pickNextRadioClipIndex rotates through sliced clips without repeating back-to-back', () => {
  let prev = -1;
  const seen = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const next = pickNextRadioClipIndex(prev, POLICE_RADIO_CLIP_URLS.length, 1);
    assert.notEqual(next, prev, `repeated clip ${next} back-to-back`);
    assert.ok(next >= 0 && next < POLICE_RADIO_CLIP_URLS.length);
    seen.add(next);
    prev = next;
  }
  assert.equal(seen.size, POLICE_RADIO_CLIP_URLS.length);
});

test('computeHelicopterMixEnvelope brightens when cabin door opens and ducks under subtitles', () => {
  const closedQuiet = computeHelicopterMixEnvelope({
    hasHeli: true,
    t: 14,
    cabinEndTime: 40,
    heliExitTime: 56,
    doorOpen: 0,
    inCabin: true,
    isCockpitShot: false,
    distFromCamera: 1.5,
    subActive: false,
    timeScale: 1,
  });

  const openDoor = computeHelicopterMixEnvelope({
    hasHeli: true,
    t: 39.2,
    cabinEndTime: 40,
    heliExitTime: 56,
    doorOpen: 1,
    inCabin: true,
    isCockpitShot: false,
    distFromCamera: 1.5,
    subActive: false,
    timeScale: 1,
  });

  const openDoorDucked = computeHelicopterMixEnvelope({
    hasHeli: true,
    t: 39.2,
    cabinEndTime: 40,
    heliExitTime: 56,
    doorOpen: 1,
    inCabin: true,
    isCockpitShot: false,
    distFromCamera: 1.5,
    subActive: true,
    timeScale: 1,
  });

  assert.ok(openDoor.lowpassHz > closedQuiet.lowpassHz * 3, 'open door should dramatically open lowpass cutoff');
  assert.ok(openDoor.rotorGain > closedQuiet.rotorGain, 'open door should swell rotor presence');
  assert.ok(openDoorDucked.rotorGain < openDoor.rotorGain * 0.7, 'subtitles should duck rotor gain');
  assert.ok(openDoorDucked.radioGain < openDoor.radioGain * 0.5, 'subtitles should duck background radio gain');

  const farExit = computeHelicopterMixEnvelope({
    hasHeli: true,
    t: 64,
    cabinEndTime: 40,
    heliExitTime: 56,
    doorOpen: 1,
    inCabin: false,
    isCockpitShot: false,
    distFromCamera: 72,
    subActive: false,
    timeScale: 1,
  });
  assert.equal(farExit.rotorGain, 0);
});
