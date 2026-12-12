import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ACT1_SCENE1_DROP,
  CinematicDirector,
  CUTSCENE_TOTAL_DURATION,
  DROP_PLATFORM_Y,
  ELIAS_DROP_POS,
  OpeningCutsceneController,
  buildCutsceneProps,
  computeSubtitleWords,
  createExtractionIntroScene,
  updateCutsceneProps,
} from './openingCutscene';

test('CinematicDirector runs Act 1 CoD-style sequence at +15m with slow-mo, midair ragdoll drop, natural-paced dialogue, weather, skip, and replay', () => {
  const director = new CinematicDirector(ACT1_SCENE1_DROP);
  assert.equal(DROP_PLATFORM_Y, 15.0);
  assert.equal(ELIAS_DROP_POS.y, 15.0);

  director.start(true, 0.75);
  assert.equal(director.active, true);

  // Cabin infiltration dialogue: Elias at 10.4s, Warden at 13.4s, beatdown hits at 18.2s/22.1s
  const eliasLine = director.sample(10.4, 60);
  assert.equal(eliasLine.hands, false);
  assert.equal(eliasLine.speaker, 'ELIAS VEGA');
  assert.equal(eliasLine.missionA, 0); // mission stamps removed: scenes show only dialogue + title card
  assert.equal(eliasLine.missionHeader, '');
  assert.equal(eliasLine.shot?.target, 'cabin');
  assert.ok(eliasLine.subDuration >= 2.2, 'expected slower natural speaking window for Elias line');

  const escortLine = director.sample(13.4, 60);
  assert.equal(escortLine.speaker, 'WARDEN');
  assert.match(escortLine.sub, /exactly what you did/);

  // Helicopter keeps nose forward (yaw = 0) through approach -> descent -> flare without 180 spin
  for (const probeT of [2.0, 18.0, 26.0, 34.0, 39.0]) {
    const f = director.sample(probeT, 60);
    assert.ok(Math.abs(f.heli.yaw) < 0.05, `expected zero landing spin at t=${probeT}, got yaw=${f.heli.yaw}`);
  }

  // Doorway shove & midair ragdoll ejection (t = 39.65s): slow-mo < 0.7, UH-44 hovering realistically +4m above +15m, Elias midair!
  const midairDrop = director.sample(39.65, 60);
  assert.ok(midairDrop.timeScale < 0.7, `expected slow-mo timeScale during drop, got ${midairDrop.timeScale}`);
  assert.ok(midairDrop.heli.y > 18.5, `expected helicopter hovering realistically clear above +15m deck, got y=${midairDrop.heli.y}`);
  assert.ok(midairDrop.ragdoll, 'expected active ragdoll simulation during doorway ejection');
  assert.equal(midairDrop.ragdoll.grounded, false);
  assert.ok(midairDrop.ragdoll.pos.y > DROP_PLATFORM_Y + 0.5);

  // Exterior +15m drop deck wakeup (t = 58.0s) shows hands & zero mission stamp
  const wakeup = director.sample(58.0, 60);
  assert.equal(wakeup.hands, true);
  assert.equal(wakeup.shot, null);
  assert.ok(wakeup.cameraPos.y >= 16.4, `expected first-person wakeup camera on +15m platform`);
  assert.equal(wakeup.missionA, 0);
  assert.equal(wakeup.missionHeader, '');

  // Skip cleanly stops director, replay restarts from t=0
  director.skip();
  assert.equal(director.active, false);
  director.replay();
  assert.equal(director.active, true);
  assert.equal(director.t, 0);

  // Completion past CUTSCENE_TOTAL_DURATION terminates cleanly
  director.t = CUTSCENE_TOTAL_DURATION + 0.2;
  const done = director.step(0.016, 60);
  assert.equal(done, null);
  assert.equal(director.active, false);
});

test('OpeningCutsceneController + sculpted cutscene rigs update cleanly across cabin, ragdoll drop, and Extraction intros', () => {
  const ctrl = new OpeningCutsceneController();
  const scene = new THREE.Scene();
  const rig = buildCutsceneProps(scene);
  try {
    const cabinFrame = ctrl.sample(6.0, 60);
    updateCutsceneProps(rig, cabinFrame, 1 / 60, 0, DROP_PLATFORM_Y, 0);
    assert.equal(rig.searchBeam.visible, false);
    assert.equal(rig.washRing.visible, false);
    assert.equal(rig.elias.visible, true);
    assert.equal(rig.pack.visible, false);

    // Rifle-butt beatdown impulse inside cabin folds Elias forward at t = 18.25s
    const hitFrame = ctrl.sample(18.25, 60);
    updateCutsceneProps(rig, hitFrame, 1 / 60, 0, DROP_PLATFORM_Y, 0);
    assert.ok(rig.elias.rotation.x > 0.12, 'expected beatdown impulse to slump Elias forward');

    // Exterior ragdoll drop & pack toss over +15m deck
    const dropFrame = ctrl.sample(42.9, 60);
    updateCutsceneProps(rig, dropFrame, 1 / 60, ELIAS_DROP_POS.x, DROP_PLATFORM_Y, ELIAS_DROP_POS.z);
    assert.equal(rig.searchBeam.visible, true);
    assert.equal(rig.washRing.visible, true);
    assert.equal(rig.elias.visible, false);
    assert.equal(rig.dropEliasRig.group.visible, true);
    assert.equal(rig.pack.visible, true);
    assert.ok(rig.pack.position.y >= DROP_PLATFORM_Y);

    // Extraction short intros (heli_drop and truck_tailgate) run ~6.8s with ragdoll drop/hop and natural subtitle pacing
    const heliIntro = createExtractionIntroScene('heli_drop');
    ctrl.setScene(heliIntro);
    const heliMid = ctrl.sample(1.1, 60);
    assert.equal(heliMid.heli.visible, true);
    assert.ok(heliMid.ragdoll && !heliMid.ragdoll.grounded);
    assert.equal(heliMid.missionHeader, '');

    const truckIntro = createExtractionIntroScene('truck_tailgate');
    ctrl.setScene(truckIntro);
    const truckMid = ctrl.sample(0.6, 60);
    assert.equal(truckMid.heli.visible, false);
    assert.ok(truckMid.ragdoll);
    assert.equal(truckMid.missionHeader, '');

    // Hide cleanly turns off transient heli/sack/wash/pack props
    rig.hide();
    assert.equal(rig.heli.visible, false);
    assert.equal(rig.washRing.visible, false);
    assert.equal(rig.pack.visible, false);
  } finally {
    for (const d of rig.disposables) d.dispose();
  }
});

test('computeSubtitleWords paces word reveals naturally with punctuation pauses and holds cleanly at end', () => {
  const line = '“Streetlights. This zone has been dead thirty years.”';
  const early = computeSubtitleWords(line, 0.3, 5.0);
  assert.equal(early.map((w) => w.word + w.trailingSpace).join(''), line);
  assert.ok(early[0].reveal > 0.5, 'first word should be revealed early');
  assert.equal(early[early.length - 1].reveal, 0, 'last word should still be waiting to be spoken');

  // Sentence period after "Streetlights." creates a longer pause before "This" than between "zone" -> "has"
  const periodGap = early[1].startTime - early[0].startTime;
  const normalGap = early[3].startTime - early[2].startTime;
  assert.ok(periodGap > normalGap + 0.15, `expected natural pause after sentence punctuation (${periodGap} > ${normalGap})`);

  const mid = computeSubtitleWords(line, 1.8, 5.0);
  const revealedCount = mid.filter((w) => w.reveal > 0.5).length;
  assert.ok(revealedCount > 2 && revealedCount < mid.length, 'mid-line should progressively reveal words');

  const endHold = computeSubtitleWords(line, 4.4, 5.0);
  assert.ok(endHold.every((w) => w.reveal === 1), 'all words should hold fully visible before fade-out');
});

