import * as THREE from 'three';
import type { CloudQuality } from './types';

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';
export type RainPhase = 'building' | 'raining' | 'dry_peak' | 'clearing';

export interface CloudCell {
  id: number;
  x: number;
  z: number;
  baseAltitude: number;
  radiusXZ: number;
  height: number;
  density: number;
  anvilSpread: number;
  speedMult: number;
  seed: number;
  isRaining: boolean;
  rainStrength: number;
  rainCooldown: number;
}

export interface WeatherState {
  rainState: RainPhase;
  cloudFullness: number; // 0.0..0.98
  overcast: number; // 0.0..0.98
  rainIntensity: number; // 0..1 local precipitation
  distantRainIntensity: number; // 0..1 distant cloud rain shafts
  phaseTimer: number;
  phaseTargetDuration: number;
  windX: number;
  windZ: number;
  windAngleTimer: number;
  lightningFlash: number;
  lightningCooldown: number;
  fullCyclesTested: number;
  rainEventsTriggered: number;
  dryPeaksSkipped: number;
  cells: CloudCell[];
}

export interface CycleAtmosphere {
  timeOfDayHours: number; // 0..24
  phase: DayPhase;
  sunDir: { x: number; y: number; z: number };
  moonDir: { x: number; y: number; z: number };
  shadowLightDir: { x: number; y: number; z: number };
  sunAltitude: number; // -1..1
  dayFactor: number; // 0..1
  twilightFactor: number; // 0..1 (peaks at dawn & dusk)
  nightFactor: number; // 0..1
  starVisibility: number; // 0..1 (occluded by overcast clouds)
  zenithColor: number;
  horizonColor: number;
  fogColor: number;
  keyLightColor: number;
  keyLightIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  cloudTopColor: number;
  cloudShadowColor: number;
  cloudRimColor: number;
  beaconBoost: number;
  exposure: number;
  fogDensityMult: number;
  weatherLabel: string;
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _cOut = new THREE.Color();

function lerpHex(hexA: number, hexB: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  _cA.setHex(hexA);
  _cB.setHex(hexB);
  _cOut.copy(_cA).lerp(_cB, clamped);
  return _cOut.getHex();
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function wrapCoord(v: number, bound: number): number {
  const span = bound * 2;
  let r = (v + bound) % span;
  if (r < 0) r += span;
  return r - bound;
}

export function normalizeHours(hours: number): number {
  const mod = hours % 24;
  return mod < 0 ? mod + 24 : mod;
}

function hash3(ix: number, iy: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = lerp(c000, c100, ux);
  const x10 = lerp(c010, c110, ux);
  const x01 = lerp(c001, c101, ux);
  const x11 = lerp(c011, c111, ux);
  const y0 = lerp(x00, x10, uy);
  const y1 = lerp(x01, x11, uy);
  return lerp(y0, y1, uz);
}

function fbm3D(x: number, y: number, z: number): number {
  let sum = 0;
  let amp = 0.54;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < 3; i++) {
    sum += amp * valueNoise3D(px, py, pz);
    px = px * 2.04 + 5.7;
    py = py * 2.04 + 3.1;
    pz = pz * 2.04 + 8.3;
    amp *= 0.48;
  }
  return sum;
}

export interface CloudSampleParams {
  cloudFullness?: number;
  overcast?: number;
  windX?: number;
  windZ?: number;
  cells?: CloudCell[];
  cloudBaseY?: number;
  cloudTopY?: number;
}

/**
 * Continuous world-space 3D volumetric cloud density function (0..1).
 * Ready for both volumetric shader matching and atmospheric flight systems
 * (altitude fog, dimming, turbulence, and windshield moisture).
 */
export function sampleCloudDensity(
  x: number,
  y: number,
  z: number,
  weather: WeatherState | CloudSampleParams,
  elapsed = 0,
): number {
  const baseY = 'cloudBaseY' in weather && weather.cloudBaseY !== undefined ? weather.cloudBaseY : 48;
  const topY = 'cloudTopY' in weather && weather.cloudTopY !== undefined ? weather.cloudTopY : 92;
  if (y <= baseY || y >= topY) return 0;

  const hNorm = (y - baseY) / Math.max(1, topY - baseY);
  const heightEnvelope =
    smoothstep(0.0, 0.2, hNorm) * (1 - smoothstep(0.55, 1.0, hNorm));
  if (heightEnvelope <= 0.001) return 0;

  const fullness = clamp(weather.cloudFullness ?? 0.36, 0.0, 0.99);
  const clearMask = smoothstep(0.02, 0.16, fullness);
  if (clearMask <= 0.001) return 0;

  const windX = weather.windX ?? 2.0;
  const windZ = weather.windZ ?? 0.8;

  const sx = (x - windX * elapsed * 0.42) * 0.014;
  const sy = (y - baseY) * 0.038;
  const sz = (z - windZ * elapsed * 0.42) * 0.014;

  const baseNoise = fbm3D(sx, sy, sz);
  const detailNoise = valueNoise3D(sx * 2.4 + 13.2, sy * 2.1, sz * 2.4 - 7.4);
  const sculpted = baseNoise * 0.78 + detailNoise * 0.22;

  let cellBoost = 0;
  const cells = weather.cells;
  if (cells && cells.length > 0) {
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const dx = x - c.x;
      const dz = z - c.z;
      const rad = c.radiusXZ * 1.45;
      const dSq = dx * dx + dz * dz;
      if (dSq < rad * rad) {
        const horizW = 1 - Math.sqrt(dSq) / rad;
        const vertW =
          1 - Math.min(1, Math.abs(y - (c.baseAltitude + c.height * 0.4)) / (c.height * 1.6));
        cellBoost = Math.max(cellBoost, horizW * vertW * c.density * 0.32);
      }
    }
  }

  const threshold = lerp(0.62, 0.24, fullness);
  const raw = clamp((sculpted + cellBoost - threshold) / 0.36, 0, 1);
  return clamp(raw * heightEnvelope * (0.65 + fullness * 0.45) * clearMask, 0, 1);
}

/**
 * Gates localized ground precipitation (0..1) strictly by overhead 3D volumetric cloud density
 * so rain & puddle splashes only appear beneath active rain-bearing clouds.
 */
export function sampleOverheadRainFactor(
  x: number,
  z: number,
  weather: WeatherState | undefined,
  elapsed: number,
): number {
  if (!weather || weather.rainIntensity <= 0.04 || weather.cloudFullness <= 0.02) {
    return 0;
  }
  const cloudDens = sampleCloudDensity(x, 66, z, weather, elapsed);
  return clamp(smoothstep(0.02, 0.26, cloudDens) * weather.rainIntensity, 0, 1);
}

/**
 * Checks whether an overhead solid/overhang box shields `(x, y, z)` from falling rain.
 */
export function isRainBlockedByRoof(
  x: number,
  y: number,
  z: number,
  boxes: ReadonlyArray<{ x: number; y: number; z: number; w: number; h: number; d: number; kind?: string }>,
): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.kind === 'vaultable') continue;
    const minX = b.x - b.w * 0.5;
    const maxX = b.x + b.w * 0.5;
    if (x < minX || x > maxX) continue;
    const minZ = b.z - b.d * 0.5;
    const maxZ = b.z + b.d * 0.5;
    if (z < minZ || z > maxZ) continue;
    const bottomY = b.y - b.h * 0.5;
    if (y < bottomY + 0.05) {
      return true;
    }
  }
  return false;
}

/**
 * Dynamic volumetric weather & 3D anvil cloud cell generator (Bleak Ascent cloud physics).
 * Cycles organically through building -> raining (or dry_peak without rain) -> clearing (down to 0 clouds),
 * with drifting cells, distant localized rain shafts, overhead darkening, and storm lightning.
 */
export function createInitialWeatherState(
  initialCloudFullness = 0.34,
  initialRainState: RainPhase = 'building',
): WeatherState {
  const fullness = clamp(initialCloudFullness, 0.0, 0.96);
  const cells: CloudCell[] = [];
  for (let i = 0; i < 14; i++) {
    const dist = i < 4 ? 88 : i < 9 ? 142 : 196;
    const angle = i === 5 ? -Math.PI * 0.42 : (i / 14) * Math.PI * 2 + (i % 3) * 0.31;
    const seed = ((i * 73 + 19) % 97) / 97;
    const baseDensity = fullness <= 0.02 ? 0 : clamp(fullness * (0.65 + seed * 0.55), 0.0, 1.0);
    const stormCell = initialRainState === 'building' && (i === 5 || i === 10);
    cells.push({
      id: i,
      x: Math.cos(angle) * dist + (seed - 0.5) * 34,
      z: Math.sin(angle) * dist - 18 + ((i % 3) - 1) * 26,
      baseAltitude: 58 + (i % 4) * 6.5,
      radiusXZ: 24 + (i % 3) * 12 + seed * 14,
      height: 12 + (i % 3) * 4.5,
      density: stormCell ? 0.86 : baseDensity,
      anvilSpread: 0.92 + baseDensity * 0.65,
      speedMult: 0.72 + (i % 4) * 0.14,
      seed,
      isRaining: initialRainState === 'raining' ? i % 2 === 0 : stormCell,
      rainStrength: initialRainState === 'raining' ? 0.65 : stormCell ? 0.72 : 0,
      rainCooldown: 6 + (i % 5) * 4,
    });
  }

  return {
    rainState: initialRainState,
    cloudFullness: fullness,
    overcast: fullness <= 0.02 ? 0 : clamp(fullness * 0.85, 0.08, 0.96),
    rainIntensity: initialRainState === 'raining' ? 0.58 : 0,
    distantRainIntensity: initialRainState === 'raining' ? 0.65 : 0.45,
    phaseTimer: 0,
    phaseTargetDuration: initialRainState === 'dry_peak' ? 12 : initialRainState === 'clearing' ? 14 : 15,
    windX: 2.15,
    windZ: 0.88,
    windAngleTimer: 0,
    lightningFlash: 0,
    lightningCooldown: 5.5,
    fullCyclesTested: 0,
    rainEventsTriggered: initialRainState === 'raining' ? 1 : 0,
    dryPeaksSkipped: initialRainState === 'dry_peak' ? 1 : 0,
    cells,
  };
}

export function stepWeatherState(
  weather: WeatherState,
  dt: number,
  rng: () => number = Math.random,
  playerX = 0,
  playerZ = 0,
): WeatherState {
  const stepDt = clamp(dt, 0, 0.25);
  if (stepDt <= 0) return weather;

  weather.windAngleTimer += stepDt * 0.04;
  const targetWindX = 2.0 + Math.cos(weather.windAngleTimer) * 1.25;
  const targetWindZ = 0.7 + Math.sin(weather.windAngleTimer * 0.8) * 0.9;
  weather.windX = lerp(weather.windX, targetWindX, Math.min(1, stepDt * 0.5));
  weather.windZ = lerp(weather.windZ, targetWindZ, Math.min(1, stepDt * 0.5));
  weather.phaseTimer += stepDt;

  if (weather.rainState === 'building') {
    const rate = 0.0115 + Math.sin(weather.windAngleTimer * 1.9) * 0.002;
    weather.cloudFullness = clamp(weather.cloudFullness + rate * stepDt, 0.0, 0.98);
    if (weather.cloudFullness >= 0.8) {
      weather.fullCyclesTested += 1;
      weather.phaseTimer = 0;
      if (rng() < 0.56) {
        weather.rainState = 'raining';
        weather.rainEventsTriggered += 1;
        weather.phaseTargetDuration = 16 + rng() * 11;
      } else {
        weather.rainState = 'dry_peak';
        weather.dryPeaksSkipped += 1;
        weather.phaseTargetDuration = 11 + rng() * 6;
      }
    }
  } else if (weather.rainState === 'dry_peak') {
    weather.cloudFullness = clamp(
      weather.cloudFullness + (0.85 - weather.cloudFullness) * stepDt * 0.35,
      0.68,
      0.94,
    );
    if (weather.phaseTimer >= weather.phaseTargetDuration) {
      weather.rainState = 'clearing';
      weather.phaseTimer = 0;
      weather.phaseTargetDuration = 14;
    }
  } else if (weather.rainState === 'raining') {
    const rate = 0.02 + weather.rainIntensity * 0.009;
    weather.cloudFullness = clamp(weather.cloudFullness - rate * stepDt, 0.1, 1.0);
    if (
      weather.cloudFullness <= 0.24 ||
      weather.phaseTimer >= weather.phaseTargetDuration + 8
    ) {
      weather.rainState = 'clearing';
      weather.phaseTimer = 0;
      weather.phaseTargetDuration = 14;
    }
  } else {
    weather.cloudFullness = clamp(weather.cloudFullness - 0.032 * stepDt, 0.0, 0.95);
    if (weather.cloudFullness > 0.002) {
      // Wait until clouds actually finish dissipating to zero before counting clear-sky hold
      weather.phaseTimer = 0;
    } else {
      weather.cloudFullness = 0;
      if (weather.phaseTimer >= weather.phaseTargetDuration) {
        weather.rainState = 'building';
        weather.phaseTimer = 0;
      }
    }
  }

  let overheadShadow = 0;
  let maxDistRain = 0;
  for (let i = 0; i < weather.cells.length; i++) {
    const cell = weather.cells[i];
    cell.x = wrapCoord(cell.x + weather.windX * cell.speedMult * stepDt, 225);
    cell.z = wrapCoord(cell.z + weather.windZ * cell.speedMult * stepDt, 225);

    const pulse =
      0.72 + 0.45 * Math.sin(weather.windAngleTimer * 2.1 + cell.seed * Math.PI * 2);
    const targetDensity = clamp(weather.cloudFullness * pulse, 0.0, 1.0);
    cell.density = lerp(cell.density, targetDensity, Math.min(1, stepDt * 1.1));
    cell.anvilSpread = lerp(
      cell.anvilSpread,
      0.92 + cell.density * 0.65,
      Math.min(1, stepDt * 0.9),
    );

    cell.rainCooldown -= stepDt;
    if (weather.rainState === 'raining') {
      if (cell.density > 0.56) cell.isRaining = true;
    } else if (weather.rainState === 'dry_peak' || weather.rainState === 'clearing') {
      if (
        Math.hypot(cell.x - playerX, cell.z - playerZ) < 95 ||
        weather.rainState === 'clearing'
      ) {
        cell.isRaining = false;
      }
    } else if (cell.rainCooldown <= 0) {
      if (
        Math.hypot(cell.x - playerX, cell.z - playerZ) > 82 &&
        cell.density > 0.62 &&
        rng() < 0.38
      ) {
        cell.isRaining = true;
        cell.rainCooldown = 14 + rng() * 14;
      } else {
        cell.isRaining = false;
        cell.rainCooldown = 9 + rng() * 10;
      }
    }

    cell.rainStrength = lerp(
      cell.rainStrength,
      cell.isRaining ? clamp(0.45 + cell.density * 0.55, 0.35, 0.98) : 0,
      Math.min(1, stepDt * 1.4),
    );
    if (cell.rainStrength < 0.015 && !cell.isRaining) cell.rainStrength = 0;
    if (cell.rainStrength > maxDistRain) maxDistRain = cell.rainStrength;

    const dx = cell.x - playerX;
    const dz = cell.z - playerZ;
    const dist = Math.hypot(dx, dz);
    const radius = cell.radiusXZ * 1.65;
    if (dist < radius) {
      const weight = (1 - dist / radius) ** 1.35;
      overheadShadow += weight * cell.density;
    }
  }

  weather.distantRainIntensity = maxDistRain;

  const targetRain =
    weather.rainState === 'raining'
      ? clamp(0.42 + (weather.cloudFullness - 0.2) * 0.72, 0.3, 0.96)
      : 0;
  weather.rainIntensity = lerp(weather.rainIntensity, targetRain, Math.min(1, stepDt * 1.15));
  if (weather.rainIntensity < 0.015 && weather.rainState !== 'raining') {
    weather.rainIntensity = 0;
  }

  const stateOvercastBoost =
    weather.rainState === 'dry_peak'
      ? 0.14
      : weather.rainState === 'raining'
        ? 0.18
        : 0;
  const targetOvercast = clamp(
    weather.cloudFullness * 0.62 + overheadShadow * 0.36 + stateOvercastBoost,
    0.0,
    0.98,
  );
  weather.overcast = lerp(weather.overcast, targetOvercast, Math.min(1, stepDt * 1.0));

  if (weather.lightningFlash > 0) {
    weather.lightningFlash = Math.max(0, weather.lightningFlash - stepDt * 3.8);
  }
  weather.lightningCooldown -= stepDt;
  if (
    weather.lightningCooldown <= 0 &&
    (weather.rainIntensity > 0.35 ||
      weather.distantRainIntensity > 0.55 ||
      (weather.rainState === 'dry_peak' && weather.cloudFullness > 0.78))
  ) {
    if (rng() < 0.42) {
      weather.lightningFlash = 0.5 + rng() * 0.5;
    }
    weather.lightningCooldown = 5 + rng() * 8;
  }

  return weather;
}

export function getWeatherLabel(weather: WeatherState): string {
  if (weather.rainState === 'raining') {
    return weather.rainIntensity > 0.7 ? 'Storm' : 'Rain';
  }
  if (weather.cloudFullness < 0.12) return 'Clear';
  if (weather.rainState === 'dry_peak') return 'Overcast';
  if (weather.cloudFullness > 0.52) return 'Clouding';
  return 'Mist';
}

/**
 * Pure deterministic solar/lunar & atmospheric lighting computation for a 24h cycle.
 * Incorporates volumetric overcast, rain darkening, and storm lightning flash.
 */
export function computeCycleAtmosphere(
  rawHours: number,
  weather?: WeatherState,
): CycleAtmosphere {
  const h = normalizeHours(rawHours);
  const theta = ((h - 12) / 24) * Math.PI * 2;
  const sunAltitude = Math.cos(theta);
  const sunAzimuthX = Math.sin(theta);
  const sunTiltZ = -0.34;

  const sLen = Math.hypot(sunAzimuthX, sunAltitude, sunTiltZ) || 1;
  const sunDir = {
    x: sunAzimuthX / sLen,
    y: sunAltitude / sLen,
    z: sunTiltZ / sLen,
  };

  const moonRawY = -sunAltitude;
  const moonRawX = -sunAzimuthX * 0.85;
  const moonRawZ = 0.36;
  const mLen = Math.hypot(moonRawX, moonRawY, moonRawZ) || 1;
  const moonDir = {
    x: moonRawX / mLen,
    y: moonRawY / mLen,
    z: moonRawZ / mLen,
  };

  const dayFactor = smoothstep(-0.08, 0.28, sunAltitude);
  const nightFactor = smoothstep(0.06, -0.26, sunAltitude);
  const twilightFactor = Math.max(
    0,
    Math.min(1, 1 - Math.abs(sunAltitude) / 0.26),
  );

  const overcast = weather ? weather.overcast : 0.16;
  const rainAmt = weather ? weather.rainIntensity : 0;
  const flash = weather ? weather.lightningFlash : 0;

  // Stars shine clearly in night sky openings and vanish under heavy cloud cover
  const starVisibility =
    smoothstep(-0.02, -0.32, sunAltitude) * Math.max(0, 1 - overcast * 1.15);

  let phase: DayPhase = 'day';
  if (nightFactor > 0.65) phase = 'night';
  else if (twilightFactor > 0.35) phase = h < 12 ? 'dawn' : 'dusk';

  const activeIsSun = sunAltitude >= -0.05;
  const rawLight = activeIsSun ? sunDir : moonDir;
  const clampedY = Math.max(0.28, Math.abs(rawLight.y));
  const lNorm = Math.hypot(rawLight.x, clampedY, rawLight.z) || 1;
  const shadowLightDir = {
    x: rawLight.x / lNorm,
    y: clampedY / lNorm,
    z: rawLight.z / lNorm,
  };

  let zenithColor = lerpHex(0x4a495c, 0x456382, dayFactor);
  zenithColor = lerpHex(zenithColor, 0x0b1220, nightFactor);
  const stormZenith = lerpHex(0x161d28, 0x2f3b49, dayFactor);
  zenithColor = lerpHex(zenithColor, stormZenith, overcast * 0.65);

  let horizonColor = lerpHex(0xe8a85c, 0x94a8b8, dayFactor);
  horizonColor = lerpHex(horizonColor, 0x162236, nightFactor);
  const stormHorizon = lerpHex(0x202834, 0x566472, dayFactor);
  horizonColor = lerpHex(horizonColor, stormHorizon, overcast * 0.58 + rainAmt * 0.2);

  const fogColor = lerpHex(horizonColor, zenithColor, 0.2);

  let keyLightColor = lerpHex(0xffc878, 0xf4f6fa, dayFactor);
  keyLightColor = lerpHex(keyLightColor, 0x93b1de, nightFactor);
  keyLightColor = lerpHex(keyLightColor, 0xb8c6d6, overcast * 0.38);

  const stormDim = 1 - overcast * 0.34 - rainAmt * 0.2;
  const keyLightIntensity =
    (dayFactor * 2.5 + twilightFactor * 1.65 + nightFactor * 1.25) *
      Math.max(0.45, stormDim) +
    flash * 0.55;

  let hemiSkyColor = lerpHex(0xc4956e, 0x9fb8d0, dayFactor);
  hemiSkyColor = lerpHex(hemiSkyColor, 0x42577a, nightFactor);
  hemiSkyColor = lerpHex(hemiSkyColor, 0x627080, overcast * 0.45);

  let hemiGroundColor = lerpHex(0x362a24, 0x353c46, dayFactor);
  hemiGroundColor = lerpHex(hemiGroundColor, 0x111722, nightFactor);

  const hemiIntensity =
    1.0 + dayFactor * 0.55 + twilightFactor * 0.2 - rainAmt * 0.14;

  const cloudMass = smoothstep(0.38, 0.92, overcast);
  let cloudTopColor = lerpHex(0xfade9e, 0xf8fcff, dayFactor);
  cloudTopColor = lerpHex(cloudTopColor, 0x5e7496, nightFactor);
  const stormCloudTop = lerpHex(0x435166, 0x98a7b6, dayFactor);
  cloudTopColor = lerpHex(cloudTopColor, stormCloudTop, cloudMass * 0.7);

  let cloudShadowColor = lerpHex(0x8c705e, 0x8fa1b6, dayFactor);
  cloudShadowColor = lerpHex(cloudShadowColor, 0x26344d, nightFactor);
  const stormCloudShadow = lerpHex(0x1f2836, 0x3f4c5c, dayFactor);
  cloudShadowColor = lerpHex(
    cloudShadowColor,
    stormCloudShadow,
    cloudMass * 0.78 + rainAmt * 0.16,
  );

  let cloudRimColor = lerpHex(0xf6d38b, 0xffffff, dayFactor);
  cloudRimColor = lerpHex(cloudRimColor, 0x9ec4f5, nightFactor);
  if (flash > 0.05) {
    cloudRimColor = lerpHex(cloudRimColor, 0xdbeeff, Math.min(1, flash));
  }

  const beaconBoost = 0.85 + nightFactor * 1.15 + twilightFactor * 0.45 + overcast * 0.35;
  const exposure = 0.96 + dayFactor * 0.12 + nightFactor * 0.08 - rainAmt * 0.05;
  const fogDensityMult = 1.0 + overcast * 0.44 + rainAmt * 0.56;

  return {
    timeOfDayHours: h,
    phase,
    sunDir,
    moonDir,
    shadowLightDir,
    sunAltitude,
    dayFactor,
    twilightFactor,
    nightFactor,
    starVisibility,
    zenithColor,
    horizonColor,
    fogColor,
    keyLightColor,
    keyLightIntensity,
    hemiSkyColor,
    hemiGroundColor,
    hemiIntensity,
    cloudTopColor,
    cloudShadowColor,
    cloudRimColor,
    beaconBoost,
    exposure,
    fogDensityMult,
    weatherLabel: weather ? getWeatherLabel(weather) : 'Mist',
  };
}

export interface SkyWeatherOverrides {
  forcedWeather?: RainPhase | null;
  cloudFullnessOverride?: number | null;
  rainIntensityOverride?: number | null;
  lightningFlashOverride?: number | null;
}

export interface SkyAndCloudsHandle {
  update: (
    dt: number,
    elapsed: number,
    timeOfDayHours: number,
    playerX: number,
    playerZ: number,
    cloudBudget: 'minimal' | 'balanced' | 'atmospheric',
    forcedWeather?: RainPhase | null,
    cloudQuality?: CloudQuality,
    weatherOverrides?: SkyWeatherOverrides,
  ) => { atmo: CycleAtmosphere; weather: WeatherState };
  dispose: () => void;
}

export function createSkyAndClouds(
  scene: THREE.Scene,
  initialForcedWeather?: RainPhase | null,
): SkyAndCloudsHandle {
  const weather = createInitialWeatherState(
    initialForcedWeather === 'raining'
      ? 0.82
      : initialForcedWeather === 'dry_peak'
        ? 0.84
        : initialForcedWeather === 'clearing'
          ? 0.0
          : 0.36,
    initialForcedWeather === 'raining'
      ? 'raining'
      : initialForcedWeather === 'dry_peak'
        ? 'dry_peak'
        : initialForcedWeather === 'clearing'
          ? 'clearing'
          : 'building',
  );

  // === 1. VOLUMETRIC 3D-NOISE RAYMARCHED CLOUDS + BEER-LAMBERT SKY DOME ===
  const skyGeo = new THREE.SphereGeometry(240, 32, 20);
  const skyUniforms = {
    uZenithColor: { value: new THREE.Color(0x45607c) },
    uHorizonColor: { value: new THREE.Color(0x8ea2b3) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.5, -0.3).normalize() },
    uMoonDir: { value: new THREE.Vector3(-0.4, -0.5, 0.3).normalize() },
    uCloudTopColor: { value: new THREE.Color(0xf4f8fc) },
    uCloudShadowColor: { value: new THREE.Color(0x7c8ea2) },
    uCloudRimColor: { value: new THREE.Color(0xffb470) },
    uTwilight: { value: 0.2 },
    uStarVis: { value: 0.0 },
    uWindOffset: { value: new THREE.Vector2(0, 0) },
    uCameraPosXZ: { value: new THREE.Vector2(0, 0) },
    uTime: { value: 0 },
    uCloudFullness: { value: weather.cloudFullness },
    uOvercast: { value: weather.overcast },
    uRainIntensity: { value: weather.rainIntensity },
    uLightning: { value: 0 },
    uCloudSteps: { value: 12 },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = position;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform vec3 uCloudTopColor;
      uniform vec3 uCloudShadowColor;
      uniform vec3 uCloudRimColor;
      uniform float uTwilight;
      uniform float uStarVis;
      uniform vec2 uWindOffset;
      uniform vec2 uCameraPosXZ;
      uniform float uTime;
      uniform float uCloudFullness;
      uniform float uOvercast;
      uniform float uRainIntensity;
      uniform float uLightning;
      uniform int uCloudSteps;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash31(i + vec3(0, 0, 0)), hash31(i + vec3(1, 0, 0)), f.x),
            mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x),
            f.y
          ),
          mix(
            mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x),
            mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x),
            f.y
          ),
          f.z
        );
      }

      float fbm3D(vec3 p) {
        float v = 0.0;
        float a = 0.54;
        for (int i = 0; i < 3; i++) {
          v += a * noise3(p);
          p = p * 2.04 + vec3(5.7, 3.1, 8.3);
          a *= 0.48;
        }
        return v;
      }

      float fbm3DFast(vec3 p) {
        return 0.62 * noise3(p) + 0.34 * noise3(p * 2.04 + vec3(5.7, 3.1, 8.3));
      }

      float evalCloudDensity3D(vec3 worldPos, bool highDetail) {
        float clearMask = smoothstep(0.02, 0.16, uCloudFullness);
        if (clearMask <= 0.001) return 0.0;
        const float baseY = 48.0;
        const float topY = 92.0;
        float hNorm = clamp((worldPos.y - baseY) / (topY - baseY), 0.0, 1.0);
        float hEnv = smoothstep(0.0, 0.2, hNorm) * (1.0 - smoothstep(0.55, 1.0, hNorm));
        if (hEnv <= 0.001) return 0.0;

        vec3 sampleP = vec3(
          (worldPos.x - uWindOffset.x * 1.5) * 0.014,
          (worldPos.y - baseY) * 0.038,
          (worldPos.z - uWindOffset.y * 1.5) * 0.014
        );
        float sculpted;
        if (highDetail) {
          float nBase = fbm3D(sampleP);
          float nDetail = noise3(sampleP * 2.35 + vec3(13.2, 0.0, -7.4));
          sculpted = nBase * 0.78 + nDetail * 0.22;
        } else {
          sculpted = fbm3DFast(sampleP);
        }
        float threshold = mix(0.62, 0.24, clamp(uCloudFullness, 0.0, 1.0));
        float raw = clamp((sculpted - threshold) / 0.36, 0.0, 1.0);
        return raw * hEnv * (0.68 + uCloudFullness * 0.42) * clearMask;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, 0.0, 1.0);
        float horizonBlend = pow(1.0 - elev, 2.1);
        vec3 col = mix(uZenithColor, uHorizonColor, horizonBlend);

        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float cloudScreen = 1.0 - uOvercast * 0.55;
        col += uCloudRimColor * pow(sunDot, 14.0) * (0.28 + uTwilight * 0.48) * cloudScreen;
        col += vec3(1.0, 0.94, 0.85) * smoothstep(0.9982, 0.9994, sunDot) * 1.15 * (1.0 - uOvercast * 0.72);

        float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
        col += vec3(0.55, 0.72, 0.95) * pow(moonDot, 42.0) * uStarVis * 0.35;
        col += vec3(0.82, 0.9, 1.0) * smoothstep(0.9988, 0.9996, moonDot) * uStarVis;

        // 3D Volumetric Cloud Raymarch between y=48..92m
        float transmittance = 1.0;
        vec3 cloudAccum = vec3(0.0);
        float horizonFade = smoothstep(0.025, 0.2, dir.y);
        bool highCloudDetail = uCloudSteps > 6;
        if (dir.y > 0.025) {
          float dy = max(0.085, dir.y);
          float tStart = 48.0 / dy;
          float tEnd = min(460.0, 92.0 / dy);
          int steps = clamp(uCloudSteps, 4, 24);
          float dtRay = (tEnd - tStart) / float(steps);
          vec3 lightDir = normalize(mix(uMoonDir, uSunDir, step(-0.08, uSunDir.y)));
          float cosTheta = max(dot(dir, lightDir), 0.0);
          float hgForward = pow(cosTheta, 5.0);
          float ditherStart = hash21(gl_FragCoord.xy + fract(uTime) * 17.0) * 0.65;
          vec3 camOrigin = vec3(uCameraPosXZ.x * 0.25, 0.0, uCameraPosXZ.y * 0.25);

          for (int i = 0; i < 24; i++) {
            if (i >= steps || transmittance < 0.04) break;
            float tRay = tStart + (float(i) + ditherStart) * dtRay;
            vec3 pos = camOrigin + dir * tRay;
            float dens = evalCloudDensity3D(pos, highCloudDetail);
            if (dens > 0.008) {
              float lightAcc;
              if (highCloudDetail) {
                // 2-tap directional sun/moon transmittance for silver-lit tops & dark bases
                lightAcc = evalCloudDensity3D(pos + lightDir * 11.0, true) * 0.65
                         + evalCloudDensity3D(pos + lightDir * 24.0, true) * 0.45;
              } else {
                // Fast single-tap transmittance on mobile / Adreno 610 Low profile
                lightAcc = evalCloudDensity3D(pos + lightDir * 14.0, false) * 1.05;
              }
              float beer = exp(-lightAcc * (1.25 + uOvercast * 0.95));
              float powder = 1.0 - exp(-dens * 2.8);
              float lightEnergy = clamp(beer * (0.45 + 0.55 * powder) + 0.16, 0.0, 1.0);
              float hMix = clamp((pos.y - 48.0) / 44.0, 0.0, 1.0);

              vec3 sampleCol = mix(uCloudShadowColor, uCloudTopColor, clamp(lightEnergy * 0.72 + hMix * 0.34, 0.0, 1.0));
              sampleCol += uCloudRimColor * hgForward * beer * (0.42 + (1.0 - uOvercast * 0.45) * 0.45);
              if (uLightning > 0.01) {
                float stormCore = smoothstep(0.38, 0.84, dens) * smoothstep(0.45, 0.9, uCloudFullness);
                sampleCol += vec3(0.78, 0.9, 1.0) * uLightning * stormCore * 1.3;
              }
              sampleCol = mix(sampleCol, uCloudShadowColor * 0.72, uRainIntensity * (1.0 - hMix * 0.6) * 0.48);

              float stepAlpha = 1.0 - exp(-dens * dtRay * 0.055 * (0.72 + uCloudFullness * 0.65));
              cloudAccum += sampleCol * stepAlpha * transmittance;
              transmittance *= (1.0 - stepAlpha);
            }
          }
        }

        float totalAlpha = clamp((1.0 - transmittance) * horizonFade, 0.0, 0.97);

        // Crisp starfield shines only in clear pockets between volumetric clouds
        float starOcclusion = clamp(1.0 - totalAlpha * 1.9, 0.0, 1.0);
        if (uStarVis * starOcclusion > 0.04 && dir.y > 0.05) {
          vec2 starUv = (dir.xz / (dir.y + 0.45)) * 115.0;
          vec2 starCell = floor(starUv);
          vec2 starFract = fract(starUv);
          float starSeed = hash21(starCell);
          if (starSeed > 0.964) {
            vec2 starCenter = vec2(hash21(starCell + 13.7), hash21(starCell + 29.3)) * 0.6 + 0.2;
            float d = length(starFract - starCenter);
            float point = smoothstep(0.14, 0.015, d);
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + starSeed * 90.0);
            col += vec3(0.84, 0.91, 1.0) * point * uStarVis * starOcclusion * twinkle * smoothstep(0.05, 0.38, dir.y);
          }
        }

        if (totalAlpha > 0.002 && dir.y > 0.025) {
          vec3 finalCloud = cloudAccum / max(0.001, (1.0 - transmittance));
          col = mix(col, finalCloud, totalAlpha);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  const windOffset = new THREE.Vector2(0, 0);

  const update: SkyAndCloudsHandle['update'] = (
    dt,
    elapsed,
    timeOfDayHours,
    playerX,
    playerZ,
    _cloudBudget,
    forcedWeather,
    cloudQuality = 'medium',
    weatherOverrides,
  ) => {
    const effectiveForced = weatherOverrides?.forcedWeather ?? forcedWeather;
    if (effectiveForced) {
      weather.rainState = effectiveForced;
      if (effectiveForced === 'raining') {
        weather.cloudFullness = 0.86;
        weather.rainIntensity = 0.72;
      } else if (effectiveForced === 'dry_peak') {
        weather.cloudFullness = 0.84;
        weather.rainIntensity = 0;
      } else if (effectiveForced === 'clearing') {
        weather.cloudFullness = 0.0;
        weather.overcast = 0.0;
        weather.rainIntensity = 0;
        weather.distantRainIntensity = 0;
      } else if (effectiveForced === 'building') {
        weather.cloudFullness = 0.24;
        weather.rainIntensity = 0;
      }
    }

    stepWeatherState(weather, dt, Math.random, playerX, playerZ);

    if (effectiveForced === 'clearing') {
      weather.rainState = 'clearing';
      weather.cloudFullness = 0.0;
      weather.overcast = 0.0;
      weather.rainIntensity = 0;
      weather.distantRainIntensity = 0;
      for (let c = 0; c < weather.cells.length; c++) {
        weather.cells[c].isRaining = false;
        weather.cells[c].rainStrength = 0;
        weather.cells[c].density = 0;
      }
    }

    if (
      weatherOverrides?.cloudFullnessOverride !== undefined &&
      weatherOverrides.cloudFullnessOverride !== null
    ) {
      weather.cloudFullness = clamp(weatherOverrides.cloudFullnessOverride, 0.0, 0.98);
      weather.overcast = clamp(weather.cloudFullness * 0.85, 0.0, 0.98);
    }
    if (
      weatherOverrides?.rainIntensityOverride !== undefined &&
      weatherOverrides.rainIntensityOverride !== null
    ) {
      weather.rainIntensity = clamp(weatherOverrides.rainIntensityOverride, 0, 1);
      weather.rainState = weather.rainIntensity > 0.08 ? 'raining' : weather.rainState;
    }
    if (
      weatherOverrides?.lightningFlashOverride !== undefined &&
      weatherOverrides.lightningFlashOverride !== null
    ) {
      weather.lightningFlash = clamp(weatherOverrides.lightningFlashOverride, 0, 1);
    }

    const atmo = computeCycleAtmosphere(timeOfDayHours, weather);

    windOffset.x += weather.windX * dt * 0.28;
    windOffset.y += weather.windZ * dt * 0.28;
    skyMesh.position.set(playerX, 0, playerZ);

    const raymarchSteps = cloudQuality === 'low' ? 5 : cloudQuality === 'medium' ? 12 : 20;

    skyUniforms.uZenithColor.value.setHex(atmo.zenithColor);
    skyUniforms.uHorizonColor.value.setHex(atmo.horizonColor);
    skyUniforms.uSunDir.value.set(atmo.sunDir.x, atmo.sunDir.y, atmo.sunDir.z);
    skyUniforms.uMoonDir.value.set(atmo.moonDir.x, atmo.moonDir.y, atmo.moonDir.z);
    skyUniforms.uCloudTopColor.value.setHex(atmo.cloudTopColor);
    skyUniforms.uCloudShadowColor.value.setHex(atmo.cloudShadowColor);
    skyUniforms.uCloudRimColor.value.setHex(atmo.cloudRimColor);
    skyUniforms.uTwilight.value = atmo.twilightFactor;
    skyUniforms.uStarVis.value = atmo.starVisibility;
    skyUniforms.uWindOffset.value.copy(windOffset);
    skyUniforms.uCameraPosXZ.value.set(playerX, playerZ);
    skyUniforms.uTime.value = elapsed;
    skyUniforms.uCloudFullness.value = weather.cloudFullness;
    skyUniforms.uOvercast.value = weather.overcast;
    skyUniforms.uRainIntensity.value = weather.rainIntensity;
    skyUniforms.uLightning.value = weather.lightningFlash;
    skyUniforms.uCloudSteps.value = raymarchSteps;

    return { atmo, weather };
  };

  return {
    update,
    dispose: () => {
      skyMesh.removeFromParent();
      skyGeo.dispose();
      skyMat.dispose();
    },
  };
}
