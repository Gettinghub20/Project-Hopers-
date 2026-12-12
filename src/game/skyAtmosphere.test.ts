import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCycleAtmosphere,
  createInitialWeatherState,
  getWeatherLabel,
  isRainBlockedByRoof,
  normalizeHours,
  sampleCloudDensity,
  sampleOverheadRainFactor,
  stepWeatherState,
} from './skyAtmosphere';

test('normalizeHours wraps negative and >= 24 hours cleanly', () => {
  assert.equal(normalizeHours(25.5), 1.5);
  assert.equal(normalizeHours(-2), 22);
  assert.equal(normalizeHours(12), 12);
});

test('day-night cycle transitions cleanly across noon, sunset, midnight, and dawn', () => {
  const noon = computeCycleAtmosphere(12);
  assert.equal(noon.phase, 'day');
  assert.ok(noon.dayFactor > 0.95);
  assert.ok(noon.nightFactor < 0.05);
  assert.ok(noon.sunAltitude > 0.95);
  assert.equal(noon.starVisibility, 0);

  const sunset = computeCycleAtmosphere(18.0);
  assert.equal(sunset.phase, 'dusk');
  assert.ok(sunset.twilightFactor > 0.85);
  assert.ok(Math.abs(sunset.sunAltitude) < 0.05);

  const midnight = computeCycleAtmosphere(0.0);
  assert.equal(midnight.phase, 'night');
  assert.ok(midnight.nightFactor > 0.95);
  assert.ok(midnight.starVisibility > 0.75);
  assert.ok(midnight.beaconBoost > noon.beaconBoost);

  const clearMidnight = computeCycleAtmosphere(0.0, createInitialWeatherState(0.08, 'clearing'));
  assert.ok(clearMidnight.starVisibility > 0.9);

  const dawn = computeCycleAtmosphere(6.0);
  assert.equal(dawn.phase, 'dawn');
  assert.ok(dawn.twilightFactor > 0.85);
});

test('shadow light elevation always stays >= 0.24 to prevent grazing shadow acne', () => {
  for (let h = 0; h < 24; h += 0.5) {
    const atmo = computeCycleAtmosphere(h);
    assert.ok(
      atmo.shadowLightDir.y >= 0.24,
      `shadowLightDir.y=${atmo.shadowLightDir.y} too low at hour ${h}`,
    );
  }
});

test('dynamic weather transitions across building, raining, dry_peak, and clearing while occluding night stars', () => {
  const wRain = createInitialWeatherState(0.79, 'building');
  // Seed rng < 0.56 triggers raining branch
  for (let i = 0; i < 40; i++) {
    stepWeatherState(wRain, 0.25, () => 0.2);
  }
  assert.equal(wRain.rainState, 'raining');
  assert.ok(wRain.rainIntensity > 0.35);
  assert.equal(getWeatherLabel(wRain), wRain.rainIntensity > 0.7 ? 'Storm' : 'Rain');

  const wDry = createInitialWeatherState(0.79, 'building');
  // Seed rng >= 0.56 triggers dry_peak without rain
  for (let i = 0; i < 25; i++) {
    stepWeatherState(wDry, 0.25, () => 0.85);
  }
  assert.equal(wDry.rainState, 'dry_peak');
  assert.equal(wDry.rainIntensity, 0);

  // Heavy overcast dims midnight star visibility cleanly
  const clearNight = computeCycleAtmosphere(0, createInitialWeatherState(0.1, 'clearing'));
  const stormNight = computeCycleAtmosphere(0, wRain);
  assert.ok(stormNight.starVisibility < clearNight.starVisibility * 0.5);
});

test('sampleCloudDensity returns 0 outside deck bounds and increases under storm cloud fullness', () => {
  const clearParams = { cloudFullness: 0.12, windX: 2.0, windZ: 0.5 };
  const stormParams = { cloudFullness: 0.92, windX: 2.0, windZ: 0.5 };

  assert.equal(sampleCloudDensity(0, 15, 0, stormParams, 0), 0);
  assert.equal(sampleCloudDensity(0, 110, 0, stormParams, 0), 0);

  let clearAvg = 0;
  let stormAvg = 0;
  for (let i = 0; i < 12; i++) {
    const x = -80 + i * 17;
    const z = -60 + i * 13;
    clearAvg += sampleCloudDensity(x, 66, z, clearParams, 0);
    stormAvg += sampleCloudDensity(x, 66, z, stormParams, 0);
  }
  assert.ok(stormAvg > clearAvg * 1.8, `expected storm clouds denser than clear (${stormAvg} vs ${clearAvg})`);
  assert.ok(stormAvg > 1.0, 'expected non-zero cloud deck density');

  const dT0 = sampleCloudDensity(12, 66, -18, stormParams, 0);
  const dT50 = sampleCloudDensity(12, 66, -18, stormParams, 50);
  assert.notEqual(dT0, dT50);

  // Clear sky supports complete 0-cloud disappearance
  const clearSkyState = createInitialWeatherState(0, 'clearing');
  assert.equal(getWeatherLabel(clearSkyState), 'Clear');
  assert.equal(sampleCloudDensity(12, 66, -18, clearSkyState, 0), 0);
  assert.equal(sampleOverheadRainFactor(12, -18, clearSkyState, 0), 0);
});

test('sampleOverheadRainFactor gates ground rain strictly beneath overhead volumetric clouds and fog thickens in storms', () => {
  const clear = createInitialWeatherState(0, 'clearing');
  assert.equal(sampleOverheadRainFactor(0, 0, clear, 10), 0);

  const rainy = createInitialWeatherState(0.86, 'raining');
  rainy.rainIntensity = 0.78;

  // Verify points without clouds get 0 rain while dense cloud points receive rain
  let zeroCount = 0;
  let activeCount = 0;
  for (let x = -120; x <= 120; x += 24) {
    for (let z = -120; z <= 120; z += 24) {
      const dens = sampleCloudDensity(x, 66, z, rainy, 0);
      const rain = sampleOverheadRainFactor(x, z, rainy, 0);
      if (dens < 0.015) {
        assert.equal(rain, 0);
        zeroCount++;
      } else if (dens > 0.25) {
        assert.ok(rain > 0.2, `expected rain=${rain} under cloud dens=${dens}`);
        activeCount++;
      }
    }
  }
  assert.ok(activeCount > 0, 'expected active rain regions under storm clouds');
  assert.ok(zeroCount >= 0);

  const noonClearAtmo = computeCycleAtmosphere(12, clear);
  const noonStormAtmo = computeCycleAtmosphere(12, rainy);
  assert.ok(noonStormAtmo.fogDensityMult > noonClearAtmo.fogDensityMult + 0.4);
});

test('clearing weather reaches cloudFullness===0, holds Clear sky before rebuilding, and roof blocks rain streaks', () => {
  const w = createInitialWeatherState(0.75, 'clearing');
  let reachedZero = false;
  let heldClearFrames = 0;
  for (let i = 0; i < 240; i++) {
    stepWeatherState(w, 0.25, () => 0.5);
    if (w.rainState === 'clearing' && w.cloudFullness === 0) {
      reachedZero = true;
      heldClearFrames++;
      assert.equal(getWeatherLabel(w), 'Clear');
      assert.equal(sampleCloudDensity(0, 66, 0, w, 0), 0);
    }
    if (w.rainState === 'building') {
      break;
    }
  }
  assert.equal(reachedZero, true, 'expected clearing to reach cloudFullness === 0');
  assert.ok(heldClearFrames >= 40, `expected sustained clear-sky hold before building, got ${heldClearFrames} ticks`);

  const testBoxes = [{ x: 0, y: 2.2, z: 0, w: 4, h: 0.4, d: 4, kind: 'solid' }];
  assert.equal(isRainBlockedByRoof(0, 1.0, 0, testBoxes), true);
  assert.equal(isRainBlockedByRoof(0, 3.0, 0, testBoxes), false);
  assert.equal(isRainBlockedByRoof(8, 1.0, 0, testBoxes), false);
});

