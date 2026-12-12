import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXTRACTION_DURATION_SEC,
  EXTRACTION_QUOTA,
  computeEncumbrance,
  createExtractionRun,
  dropBackpackItem,
  findNearestLootItem,
  getBackpackWeightKg,
  resolveExtractionOutcome,
  stepExtractionRun,
  tryPickupLoot,
} from './extraction';

test('extraction initializes 20:00 timer, $5,000 quota, 6 loot rarities, and randomized spawn/evac', () => {
  const heliRun = createExtractionRun(() => 0.1, 'standard');
  assert.equal(heliRun.timeLeftSeconds, EXTRACTION_DURATION_SEC);
  assert.equal(heliRun.quotaTarget, EXTRACTION_QUOTA);
  assert.equal(heliRun.spawnVariant, 'heli_drop');
  assert.equal(heliRun.evacZone.type, 'heli_flare');

  const truckRun = createExtractionRun(() => 0.9, 'light_rig');
  assert.equal(truckRun.spawnVariant, 'truck_tailgate');
  assert.equal(truckRun.evacZone.type, 'road_truck');
  assert.equal(truckRun.maxSlots, 8);
  assert.ok(truckRun.maxWeightKg > 14);

  const rarities = new Set(heliRun.worldLoot.map((l) => l.rarity));
  assert.deepEqual(
    ['common', 'rare', 'epic', 'legendary', 'mythic', 'unknown'].every((r) => rarities.has(r as never)),
    true,
  );
});

test('backpack loot pickup respects slot/weight limits, encumbrance slows movement, and drop restores item to world', () => {
  const run = createExtractionRun(() => 0.1, 'standard');
  const mythic = run.worldLoot.find((l) => l.rarity === 'mythic')!;
  const near = findNearestLootItem(mythic.x, mythic.y, mythic.z, run.worldLoot);
  assert.equal(near?.id, mythic.id);

  const pick = tryPickupLoot(run, mythic.id);
  assert.equal(pick.ok, true);
  assert.equal(run.backpack.length, 1);
  assert.equal(getBackpackWeightKg(run.backpack), mythic.weightKg);

  const enc = computeEncumbrance(getBackpackWeightKg(run.backpack), run.maxWeightKg);
  assert.ok(enc.speedMult < 1.0 && enc.speedMult > 0.75);
  assert.ok(enc.staminaDrainMult > 1.0);

  // Drop item back at player coordinates
  const dropped = dropBackpackItem(run, 0, 1.0, 0.0, 2.0);
  assert.equal(dropped, true);
  assert.equal(run.backpack.length, 0);
  assert.equal(mythic.collected, false);
  assert.equal(mythic.x, 1.0);
  assert.equal(mythic.z, 2.0);
});

test('extraction resolves all 3 endings: Freedom ($5000+), Failed Quota Short, and Empty Hands', () => {
  // 1) Empty hands ending
  const emptyRun = createExtractionRun(() => 0.1);
  const emptyRes = resolveExtractionOutcome(emptyRun);
  assert.equal(emptyRes.outcome, 'empty_hands');
  assert.equal(emptyRes.message, "Evac won't take empty hands.");

  // 2) Quota short ending
  const shortRun = createExtractionRun(() => 0.1);
  const rare = shortRun.worldLoot.find((l) => l.rarity === 'rare')!;
  tryPickupLoot(shortRun, rare.id);
  const shortRes = resolveExtractionOutcome(shortRun);
  assert.equal(shortRes.outcome, 'quota_short');
  assert.equal(shortRes.totalValue, 400);

  // 3) Unknown item revealed + Freedom when >= $5000
  const winRun = createExtractionRun(() => 0.1);
  const mythic = winRun.worldLoot.find((l) => l.rarity === 'mythic')!;
  const unknown = winRun.worldLoot.find((l) => l.rarity === 'unknown')!;
  tryPickupLoot(winRun, mythic.id);
  tryPickupLoot(winRun, unknown.id);
  const winRes = resolveExtractionOutcome(winRun, () => 0.5);
  assert.equal(winRes.outcome, 'freedom');
  assert.ok(winRes.totalValue > 5000);
  assert.ok((winRun.backpack[1].revealedValue ?? 0) >= 1200);
});

test('nuke countdown fires 10m, 5m, 1m alerts and whiteout at 0:00, and holding evac completes extraction', () => {
  const run = createExtractionRun(() => 0.1);
  run.timeLeftSeconds = 600.5;
  const r10 = stepExtractionRun(run, 1.0, { x: 0, y: 0, z: 0 }, false);
  assert.equal(r10.nukeAlertTriggered, 'RADIO // 10:00 TO DETONATION');

  run.timeLeftSeconds = 300.5;
  const r5 = stepExtractionRun(run, 1.0, { x: 0, y: 0, z: 0 }, false);
  assert.equal(r5.nukeAlertTriggered, 'RADIO // 05:00 TO DETONATION');

  run.timeLeftSeconds = 60.5;
  const r1 = stepExtractionRun(run, 1.0, { x: 0, y: 0, z: 0 }, false);
  assert.equal(r1.nukeAlertTriggered, 'RADIO // 01:00 — EVAC IMMINENT');

  run.timeLeftSeconds = 0.5;
  const rNuke = stepExtractionRun(run, 1.0, { x: 0, y: 0, z: 0 }, false);
  assert.equal(rNuke.finished, true);
  assert.equal(rNuke.outcome, 'nuke_whiteout');
  assert.equal(run.whiteoutAlpha, 1);

  // Successful hold inside evac zone
  const ezRun = createExtractionRun(() => 0.1);
  const mythic = ezRun.worldLoot.find((l) => l.rarity === 'mythic')!;
  tryPickupLoot(ezRun, mythic.id);
  const ez = ezRun.evacZone;
  let finalOutcome = null;
  for (let i = 0; i < 60; i++) {
    const res = stepExtractionRun(ezRun, 0.25, { x: ez.x, y: ez.y, z: ez.z }, true);
    if (res.finished) {
      finalOutcome = res.outcome;
      break;
    }
  }
  assert.equal(finalOutcome, 'freedom');
});
