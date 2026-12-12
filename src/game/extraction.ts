import type {
  ExtractionBackpackItem,
  ExtractionEndingOutcome,
  ExtractionEvacType,
  ExtractionHudSnapshot,
  ExtractionSpawnVariant,
  LootRarity,
} from './types';

export const EXTRACTION_DURATION_SEC = 20 * 60; // 20:00 nuke countdown
export const EXTRACTION_QUOTA = 5000;
export const BASE_BACKPACK_SLOTS = 6;
export const BASE_BACKPACK_MAX_KG = 14.0;

export type ExtractionPrepKit = 'standard' | 'light_rig' | 'adrenaline_pack';

export interface WorldLootItem {
  id: string;
  name: string;
  rarity: LootRarity;
  value: number; // 0 for unknown until evac reveal
  weightKg: number;
  isUnknown: boolean;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface EvacZoneDef {
  type: ExtractionEvacType;
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  holdSeconds: number;
}

export interface ExtractionRunState {
  timeLeftSeconds: number;
  elapsedSeconds: number;
  quotaTarget: number;
  maxSlots: number;
  maxWeightKg: number;
  staminaCapacityMult: number;
  spawnVariant: ExtractionSpawnVariant;
  evacZone: EvacZoneDef;
  evacCalling: boolean;
  evacProgress: number;
  evacHoldTimer: number;
  endingOutcome: ExtractionEndingOutcome | null;
  endingMessage: string | null;
  whiteoutAlpha: number;
  nukeAlertText: string | null;
  triggered10mAlert: boolean;
  triggered5mAlert: boolean;
  triggered1mAlert: boolean;
  alertBannerTimer: number;
  backpack: ExtractionBackpackItem[];
  worldLoot: WorldLootItem[];
}

export const RARITY_CONFIG: Record<
  LootRarity,
  { label: string; colorHex: number; uiColor: string; value: number }
> = {
  common: { label: 'COMMON', colorHex: 0x9aa4b0, uiColor: '#9aa4b0', value: 100 },
  rare: { label: 'RARE', colorHex: 0x4cc4b0, uiColor: '#4cc4b0', value: 400 },
  epic: { label: 'EPIC', colorHex: 0x9d6ee8, uiColor: '#b38cff', value: 1000 },
  legendary: { label: 'LEGENDARY', colorHex: 0xe6a635, uiColor: '#f0b84a', value: 2500 },
  mythic: { label: 'MYTHIC', colorHex: 0xe04848, uiColor: '#ff6961', value: 5000 },
  unknown: { label: 'UNKNOWN', colorHex: 0xd9e8ff, uiColor: '#d9e8ff', value: 0 },
};

export const EVAC_ZONES: Record<ExtractionEvacType, EvacZoneDef> = {
  heli_flare: {
    type: 'heli_flare',
    label: 'Heli Flare Pad (Summit Deck)',
    x: -2.0,
    y: 4.5,
    z: -48.5,
    radius: 3.1,
    holdSeconds: 8.0,
  },
  road_truck: {
    type: 'road_truck',
    label: 'Armored Evac Truck (NW Gate)',
    x: -14.0,
    y: 0.0,
    z: -39.5,
    radius: 3.2,
    holdSeconds: 4.5,
  },
};

export function createExtractionLootTable(): WorldLootItem[] {
  return [
    {
      id: 'loot_common_1',
      name: 'Field Radio Cell',
      rarity: 'common',
      value: 100,
      weightKg: 1.1,
      isUnknown: false,
      x: 1.4,
      y: 0.0,
      z: 3.2,
      collected: false,
    },
    {
      id: 'loot_common_2',
      name: 'Copper Relay Coil',
      rarity: 'common',
      value: 100,
      weightKg: 1.2,
      isUnknown: false,
      x: -5.4,
      y: 0.0,
      z: -3.2,
      collected: false,
    },
    {
      id: 'loot_rare_1',
      name: 'Decryption Module',
      rarity: 'rare',
      value: 400,
      weightKg: 1.6,
      isUnknown: false,
      x: -2.1,
      y: 0.0,
      z: -8.6,
      collected: false,
    },
    {
      id: 'loot_rare_2',
      name: 'Filter Canister MK-II',
      rarity: 'rare',
      value: 400,
      weightKg: 1.7,
      isUnknown: false,
      x: 15.6,
      y: 2.68,
      z: -6.8,
      collected: false,
    },
    {
      id: 'loot_rare_3',
      name: 'Transformer Core',
      rarity: 'rare',
      value: 400,
      weightKg: 1.8,
      isUnknown: false,
      x: 7.4,
      y: 0.0,
      z: -14.5,
      collected: false,
    },
    {
      id: 'loot_epic_1',
      name: 'Blackbox Recorder',
      rarity: 'epic',
      value: 1000,
      weightKg: 2.3,
      isUnknown: false,
      x: -13.0,
      y: 3.2,
      z: -33.2,
      collected: false,
    },
    {
      id: 'loot_epic_2',
      name: 'Encrypted Hardline',
      rarity: 'epic',
      value: 1000,
      weightKg: 2.4,
      isUnknown: false,
      x: 4.0,
      y: 2.6,
      z: -17.0,
      collected: false,
    },
    {
      id: 'loot_epic_3',
      name: 'Grid Capacitor',
      rarity: 'epic',
      value: 1000,
      weightKg: 2.2,
      isUnknown: false,
      x: -10.5,
      y: 0.0,
      z: -24.5,
      collected: false,
    },
    {
      id: 'loot_legendary_1',
      name: 'Grey Veil Dossier',
      rarity: 'legendary',
      value: 2500,
      weightKg: 3.0,
      isUnknown: false,
      x: 11.2,
      y: 3.2,
      z: -29.0,
      collected: false,
    },
    {
      id: 'loot_legendary_2',
      name: 'Substation Keycard',
      rarity: 'legendary',
      value: 2500,
      weightKg: 2.9,
      isUnknown: false,
      x: -2.0,
      y: 4.5,
      z: -41.5,
      collected: false,
    },
    {
      id: 'loot_mythic_1',
      name: 'Project Hoppers Vial',
      rarity: 'mythic',
      value: 5000,
      weightKg: 3.6,
      isUnknown: false,
      x: -2.0,
      y: 4.5,
      z: -54.0,
      collected: false,
    },
    {
      id: 'loot_unknown_1',
      name: 'Sealed Anomaly Case',
      rarity: 'unknown',
      value: 0,
      weightKg: 2.6,
      isUnknown: true,
      x: 1.05,
      y: 15.0,
      z: 10.2,
      collected: false,
    },
    {
      id: 'loot_unknown_2',
      name: 'Unmarked Lead Cylinder',
      rarity: 'unknown',
      value: 0,
      weightKg: 2.7,
      isUnknown: true,
      x: -6.8,
      y: 2.65,
      z: -16.5,
      collected: false,
    },
  ];
}

export function createExtractionRun(
  rng: () => number = Math.random,
  prepKit: ExtractionPrepKit = 'standard',
): ExtractionRunState {
  const spawnVariant: ExtractionSpawnVariant =
    rng() < 0.5 ? 'heli_drop' : 'truck_tailgate';
  const evacType: ExtractionEvacType =
    rng() < 0.5 ? 'heli_flare' : 'road_truck';

  const maxSlots = prepKit === 'light_rig' ? BASE_BACKPACK_SLOTS + 2 : BASE_BACKPACK_SLOTS;
  const maxWeightKg = prepKit === 'light_rig' ? BASE_BACKPACK_MAX_KG + 3.0 : BASE_BACKPACK_MAX_KG;
  const staminaCapacityMult = prepKit === 'adrenaline_pack' ? 1.25 : 1.0;

  return {
    timeLeftSeconds: EXTRACTION_DURATION_SEC,
    elapsedSeconds: 0,
    quotaTarget: EXTRACTION_QUOTA,
    maxSlots,
    maxWeightKg,
    staminaCapacityMult,
    spawnVariant,
    evacZone: EVAC_ZONES[evacType],
    evacCalling: false,
    evacProgress: 0,
    evacHoldTimer: 0,
    endingOutcome: null,
    endingMessage: null,
    whiteoutAlpha: 0,
    nukeAlertText: null,
    triggered10mAlert: false,
    triggered5mAlert: false,
    triggered1mAlert: false,
    alertBannerTimer: 0,
    backpack: [],
    worldLoot: createExtractionLootTable(),
  };
}

export function getExtractionSpawnPoint(variant: ExtractionSpawnVariant): {
  x: number;
  y: number;
  z: number;
  yaw: number;
} {
  if (variant === 'heli_drop') {
    return { x: 2.65, y: 15.0, z: 12.5, yaw: 0 };
  }
  return { x: -3.2, y: 0.0, z: 10.6, yaw: 0.15 };
}

export function getBackpackWeightKg(backpack: ReadonlyArray<ExtractionBackpackItem>): number {
  let sum = 0;
  for (let i = 0; i < backpack.length; i++) {
    sum += backpack[i].weightKg;
  }
  return Math.round(sum * 10) / 10;
}

export function getCarriedKnownValue(backpack: ReadonlyArray<ExtractionBackpackItem>): number {
  let sum = 0;
  for (let i = 0; i < backpack.length; i++) {
    sum += backpack[i].isUnknown ? 0 : backpack[i].value;
  }
  return sum;
}

export function computeEncumbrance(
  weightKg: number,
  maxWeightKg: number,
): { speedMult: number; staminaDrainMult: number; loadRatio: number } {
  const ratio = Math.max(0, Math.min(1, weightKg / Math.max(1, maxWeightKg)));
  return {
    loadRatio: ratio,
    speedMult: 1.0 - ratio * 0.22,
    staminaDrainMult: 1.0 + ratio * 0.42,
  };
}

export function findNearestLootItem(
  x: number,
  y: number,
  z: number,
  loot: ReadonlyArray<WorldLootItem>,
  maxDist = 2.25,
): WorldLootItem | null {
  let best: WorldLootItem | null = null;
  let bestD = Infinity;
  for (let i = 0; i < loot.length; i++) {
    const item = loot[i];
    if (item.collected) continue;
    const horiz = Math.hypot(item.x - x, item.z - z);
    const vert = Math.abs(item.y - y);
    if (horiz <= maxDist && vert <= 1.85) {
      const d = horiz + vert * 0.5;
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
  }
  return best;
}

export function tryPickupLoot(
  run: ExtractionRunState,
  lootId: string,
): { ok: boolean; reason?: 'full_slots' | 'overweight' | 'not_found' } {
  const item = run.worldLoot.find((l) => l.id === lootId && !l.collected);
  if (!item) return { ok: false, reason: 'not_found' };
  if (run.backpack.length >= run.maxSlots) {
    return { ok: false, reason: 'full_slots' };
  }
  const curWeight = getBackpackWeightKg(run.backpack);
  if (curWeight + item.weightKg > run.maxWeightKg + 0.001) {
    return { ok: false, reason: 'overweight' };
  }
  item.collected = true;
  run.backpack.push({
    id: item.id,
    name: item.name,
    rarity: item.rarity,
    value: item.value,
    weightKg: item.weightKg,
    isUnknown: item.isUnknown,
  });
  return { ok: true };
}

export function dropBackpackItem(
  run: ExtractionRunState,
  index: number,
  dropX: number,
  dropY: number,
  dropZ: number,
): boolean {
  if (index < 0 || index >= run.backpack.length) return false;
  const [removed] = run.backpack.splice(index, 1);
  const existing = run.worldLoot.find((w) => w.id === removed.id);
  if (existing) {
    existing.collected = false;
    existing.x = dropX;
    existing.y = dropY;
    existing.z = dropZ;
  }
  return true;
}

export function revealUnknownItems(
  backpack: ExtractionBackpackItem[],
  rng: () => number = Math.random,
): number {
  let total = 0;
  for (let i = 0; i < backpack.length; i++) {
    const item = backpack[i];
    if (item.isUnknown) {
      const pool = [1200, 1800, 2600, 3800, 5500, 7500];
      const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
      const val = pool[idx];
      item.revealedValue = val;
      total += val;
    } else {
      total += item.value;
    }
  }
  return total;
}

export function resolveExtractionOutcome(
  run: ExtractionRunState,
  rng: () => number = Math.random,
): { outcome: ExtractionEndingOutcome; totalValue: number; message: string } {
  if (run.backpack.length === 0) {
    run.endingOutcome = 'empty_hands';
    run.endingMessage = "Evac won't take empty hands.";
    return {
      outcome: 'empty_hands',
      totalValue: 0,
      message: run.endingMessage,
    };
  }
  const totalValue = revealUnknownItems(run.backpack, rng);
  if (totalValue >= run.quotaTarget) {
    run.endingOutcome = 'freedom';
    run.endingMessage = `Quota cleared ($${totalValue.toLocaleString()}). Freedom secured.`;
    return {
      outcome: 'freedom',
      totalValue,
      message: run.endingMessage,
    };
  }
  run.endingOutcome = 'quota_short';
  run.endingMessage = `Failed Evac — short of $${run.quotaTarget.toLocaleString()} quota ($${totalValue.toLocaleString()}).`;
  return {
    outcome: 'quota_short',
    totalValue,
    message: run.endingMessage,
  };
}

export function stepExtractionRun(
  run: ExtractionRunState,
  dt: number,
  playerPos: { x: number; y: number; z: number },
  holdingOrTriggeredEvac: boolean,
  rng: () => number = Math.random,
): {
  finished: boolean;
  nukeAlertTriggered: string | null;
  outcome: ExtractionEndingOutcome | null;
} {
  if (run.endingOutcome) {
    return { finished: true, nukeAlertTriggered: null, outcome: run.endingOutcome };
  }

  run.elapsedSeconds += dt;
  run.timeLeftSeconds = Math.max(0, run.timeLeftSeconds - dt);

  let nukeAlertTriggered: string | null = null;
  if (!run.triggered10mAlert && run.timeLeftSeconds <= 600 && run.timeLeftSeconds > 300) {
    run.triggered10mAlert = true;
    nukeAlertTriggered = 'RADIO // 10:00 TO DETONATION';
  } else if (!run.triggered5mAlert && run.timeLeftSeconds <= 300 && run.timeLeftSeconds > 60) {
    run.triggered5mAlert = true;
    nukeAlertTriggered = 'RADIO // 05:00 TO DETONATION';
  } else if (!run.triggered1mAlert && run.timeLeftSeconds <= 60 && run.timeLeftSeconds > 0) {
    run.triggered1mAlert = true;
    nukeAlertTriggered = 'RADIO // 01:00 — EVAC IMMINENT';
  }
  if (nukeAlertTriggered) {
    run.nukeAlertText = nukeAlertTriggered;
    run.alertBannerTimer = 6.0;
  } else if (run.alertBannerTimer > 0) {
    run.alertBannerTimer = Math.max(0, run.alertBannerTimer - dt);
    if (run.alertBannerTimer === 0) run.nukeAlertText = null;
  }

  if (run.timeLeftSeconds <= 6.0) {
    run.whiteoutAlpha = Math.max(0, Math.min(1, (6.0 - run.timeLeftSeconds) / 6.0));
  }

  if (run.timeLeftSeconds <= 0) {
    run.endingOutcome = 'nuke_whiteout';
    run.endingMessage = 'Thermal whiteout — failed to extract before detonation.';
    run.whiteoutAlpha = 1;
    return { finished: true, nukeAlertTriggered, outcome: 'nuke_whiteout' };
  }

  const ez = run.evacZone;
  const distToEvac = Math.hypot(playerPos.x - ez.x, playerPos.z - ez.z);
  const inZone = distToEvac <= ez.radius && Math.abs(playerPos.y - ez.y) <= 2.4;

  if (inZone && holdingOrTriggeredEvac) {
    run.evacCalling = true;
  }

  if (run.evacCalling) {
    if (inZone) {
      run.evacHoldTimer += dt;
      run.evacProgress = Math.min(1, run.evacHoldTimer / Math.max(0.5, ez.holdSeconds));
      if (run.evacHoldTimer >= ez.holdSeconds) {
        const res = resolveExtractionOutcome(run, rng);
        return { finished: true, nukeAlertTriggered, outcome: res.outcome };
      }
    } else {
      // Stepping out slows or resets boarding gently
      run.evacHoldTimer = Math.max(0, run.evacHoldTimer - dt * 1.4);
      run.evacProgress = Math.min(1, run.evacHoldTimer / Math.max(0.5, ez.holdSeconds));
      if (run.evacHoldTimer <= 0) run.evacCalling = false;
    }
  }

  return { finished: false, nukeAlertTriggered, outcome: null };
}

export function buildExtractionHudSnapshot(
  run: ExtractionRunState,
  playerPos: { x: number; y: number; z: number },
): ExtractionHudSnapshot {
  const nearestLoot = findNearestLootItem(
    playerPos.x,
    playerPos.y,
    playerPos.z,
    run.worldLoot,
  );
  const ez = run.evacZone;
  const inEvac =
    Math.hypot(playerPos.x - ez.x, playerPos.z - ez.z) <= ez.radius &&
    Math.abs(playerPos.y - ez.y) <= 2.4;

  let unknownCount = 0;
  let revealedTotal = 0;
  for (const item of run.backpack) {
    if (item.isUnknown) unknownCount++;
    revealedTotal += item.revealedValue ?? item.value;
  }

  return {
    timeLeftSeconds: run.timeLeftSeconds,
    nukeAlertText: run.nukeAlertText,
    quotaTarget: run.quotaTarget,
    carriedValue: getCarriedKnownValue(run.backpack),
    unknownCount,
    revealedTotal,
    slotsUsed: run.backpack.length,
    maxSlots: run.maxSlots,
    weightKg: getBackpackWeightKg(run.backpack),
    maxWeightKg: run.maxWeightKg,
    spawnVariant: run.spawnVariant,
    evacType: ez.type,
    evacZoneLabel: ez.label,
    evacActive: run.evacCalling,
    evacProgress: run.evacProgress,
    nearLootPrompt: nearestLoot
      ? `${nearestLoot.name} (${nearestLoot.isUnknown ? '???' : `$${nearestLoot.value}`})`
      : null,
    nearEvacPrompt: inEvac
      ? run.evacCalling
        ? `Hold Evac Zone (${Math.round(run.evacProgress * 100)}%)`
        : ez.type === 'heli_flare'
          ? 'Call Heli Flare'
          : 'Board Armored Truck'
      : null,
    endingOutcome: run.endingOutcome,
    endingMessage: run.endingMessage,
    whiteoutAlpha: run.whiteoutAlpha,
    backpack: run.backpack.map((b) => ({ ...b })),
  };
}
