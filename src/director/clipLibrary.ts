import type {
  BoneTrackData,
  CharacterClipName,
  EditableClipDef,
  StandardBoneName,
} from '../game/characterClips';

import idleJson from './clips/idle.clip.json';
import walkJson from './clips/walk.clip.json';
import runJson from './clips/run.clip.json';
import sprintJson from './clips/sprint.clip.json';
import skidStopJson from './clips/skidStop.clip.json';
import crouchIdleJson from './clips/crouchIdle.clip.json';
import crouchWalkJson from './clips/crouchWalk.clip.json';
import jumpJson from './clips/jump.clip.json';
import jumpShortJson from './clips/jumpShort.clip.json';
import fallJson from './clips/fall.clip.json';
import landJson from './clips/land.clip.json';
import landHardJson from './clips/landHard.clip.json';
import rollJson from './clips/roll.clip.json';
import diveRollJson from './clips/diveRoll.clip.json';
import vaultJson from './clips/vault.clip.json';
import speedVaultJson from './clips/speedVault.clip.json';
import lazyVaultJson from './clips/lazyVault.clip.json';
import kongVaultJson from './clips/kongVault.clip.json';
import mantleJson from './clips/mantle.clip.json';
import mantleSlowJson from './clips/mantleSlow.clip.json';
import balanceCrouchJson from './clips/balanceCrouch.clip.json';
import hangJson from './clips/hang.clip.json';
import ledgeCatchJson from './clips/ledgeCatch.clip.json';
import braceHangJson from './clips/braceHang.clip.json';
import ledgeHopJson from './clips/ledgeHop.clip.json';
import dropToHangJson from './clips/dropToHang.clip.json';
import shimmyJson from './clips/shimmy.clip.json';
import pipeClimbJson from './clips/pipeClimb.clip.json';
import ladderClimbJson from './clips/ladderClimb.clip.json';
import ladderSlideJson from './clips/ladderSlide.clip.json';
import fenceClimbJson from './clips/fenceClimb.clip.json';
import collapsedJson from './clips/collapsed.clip.json';
import getUpJson from './clips/getUp.clip.json';
import deadSplatJson from './clips/deadSplat.clip.json';

export interface DirectorNamedClip {
  schemaVersion: 1;
  id: CharacterClipName;
  name: string;
  description?: string;
  duration: number;
  loop: boolean;
  bones: Partial<Record<StandardBoneName, BoneTrackData>>;
}

const USER_CLIPS_STORAGE_KEY = 'hopper_director_user_clips_v1';

const VALID_STANDARD_BONES = new Set<string>([
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'leftShoulder',
  'leftUpperArm',
  'leftForearm',
  'leftHand',
  'rightShoulder',
  'rightUpperArm',
  'rightForearm',
  'rightHand',
  'leftThigh',
  'leftShin',
  'leftFoot',
  'leftToe',
  'rightThigh',
  'rightShin',
  'rightFoot',
  'rightToe',
]);

export const BUILTIN_DIRECTOR_CLIPS: readonly DirectorNamedClip[] = [
  idleJson as unknown as DirectorNamedClip,
  walkJson as unknown as DirectorNamedClip,
  runJson as unknown as DirectorNamedClip,
  sprintJson as unknown as DirectorNamedClip,
  skidStopJson as unknown as DirectorNamedClip,
  crouchIdleJson as unknown as DirectorNamedClip,
  crouchWalkJson as unknown as DirectorNamedClip,
  jumpJson as unknown as DirectorNamedClip,
  jumpShortJson as unknown as DirectorNamedClip,
  fallJson as unknown as DirectorNamedClip,
  landJson as unknown as DirectorNamedClip,
  landHardJson as unknown as DirectorNamedClip,
  rollJson as unknown as DirectorNamedClip,
  diveRollJson as unknown as DirectorNamedClip,
  vaultJson as unknown as DirectorNamedClip,
  speedVaultJson as unknown as DirectorNamedClip,
  lazyVaultJson as unknown as DirectorNamedClip,
  kongVaultJson as unknown as DirectorNamedClip,
  mantleJson as unknown as DirectorNamedClip,
  mantleSlowJson as unknown as DirectorNamedClip,
  balanceCrouchJson as unknown as DirectorNamedClip,
  hangJson as unknown as DirectorNamedClip,
  ledgeCatchJson as unknown as DirectorNamedClip,
  braceHangJson as unknown as DirectorNamedClip,
  ledgeHopJson as unknown as DirectorNamedClip,
  dropToHangJson as unknown as DirectorNamedClip,
  shimmyJson as unknown as DirectorNamedClip,
  pipeClimbJson as unknown as DirectorNamedClip,
  ladderClimbJson as unknown as DirectorNamedClip,
  ladderSlideJson as unknown as DirectorNamedClip,
  fenceClimbJson as unknown as DirectorNamedClip,
  collapsedJson as unknown as DirectorNamedClip,
  getUpJson as unknown as DirectorNamedClip,
  deadSplatJson as unknown as DirectorNamedClip,
];

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function parseKeyframeTuples(
  raw: unknown,
  duration: number,
): ReadonlyArray<readonly [number, number, number, number]> | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows: [number, number, number, number][] = [];
  for (const item of raw) {
    if (!Array.isArray(item) || item.length < 4) continue;
    const t = Math.max(0, Math.min(duration, num(item[0], 0)));
    rows.push([t, num(item[1], 0), num(item[2], 0), num(item[3], 0)]);
  }
  if (rows.length === 0) return undefined;
  rows.sort((a, b) => a[0] - b[0]);
  return rows;
}

export function validateNamedClip(
  raw: unknown,
): { ok: true; clip: DirectorNamedClip } | { ok: false; error: string } {
  if (!isObject(raw)) {
    return { ok: false, error: 'Clip JSON must be an object.' };
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) {
    return { ok: false, error: 'Clip JSON requires a non-empty "id".' };
  }
  const name =
    typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id;
  const duration = num(raw.duration, -1);
  if (!(duration > 0)) {
    return { ok: false, error: 'Clip JSON requires a positive "duration".' };
  }
  const loop = Boolean(raw.loop);
  if (!isObject(raw.bones)) {
    return { ok: false, error: 'Clip JSON requires a "bones" map.' };
  }

  const bones: Partial<Record<StandardBoneName, BoneTrackData>> = {};
  for (const [boneKey, rawTrack] of Object.entries(raw.bones)) {
    if (!VALID_STANDARD_BONES.has(boneKey) || !isObject(rawTrack)) continue;
    const rot = parseKeyframeTuples(rawTrack.rot, duration);
    const posOffset = parseKeyframeTuples(rawTrack.posOffset, duration);
    if (rot || posOffset) {
      bones[boneKey as StandardBoneName] = {
        ...(rot ? { rot } : {}),
        ...(posOffset ? { posOffset } : {}),
      };
    }
  }

  return {
    ok: true,
    clip: {
      schemaVersion: 1,
      id: id as CharacterClipName,
      name,
      description:
        typeof raw.description === 'string' ? raw.description : undefined,
      duration,
      loop,
      bones,
    },
  };
}

export function parseNamedClipJson(
  jsonText: string,
): { ok: true; clip: DirectorNamedClip } | { ok: false; error: string } {
  try {
    return validateNamedClip(JSON.parse(jsonText));
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid clip JSON.',
    };
  }
}

export function serializeNamedClip(clip: DirectorNamedClip): string {
  return JSON.stringify(clip, null, 2);
}

export function loadUserClipOverrides(): Partial<
  Record<CharacterClipName, DirectorNamedClip>
> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(USER_CLIPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!isObject(parsed)) return {};
    const out: Partial<Record<CharacterClipName, DirectorNamedClip>> = {};
    for (const [k, val] of Object.entries(parsed)) {
      const res = validateNamedClip(val);
      if (res.ok) {
        out[k as CharacterClipName] = res.clip;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveUserClipOverride(clip: DirectorNamedClip): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const current = loadUserClipOverrides();
    current[clip.id] = clip;
    window.localStorage.setItem(USER_CLIPS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetUserClipOverride(clipId: CharacterClipName): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const current = loadUserClipOverrides();
    delete current[clipId];
    window.localStorage.setItem(USER_CLIPS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

export function getBuiltinClipDataMap(): Record<
  CharacterClipName,
  EditableClipDef
> {
  const map = {} as Record<CharacterClipName, EditableClipDef>;
  for (const clip of BUILTIN_DIRECTOR_CLIPS) {
    map[clip.id] = {
      duration: clip.duration,
      loop: clip.loop,
      bones: clip.bones,
    };
  }
  return map;
}

export function getClipDataMap(
  includeUserOverrides = true,
): Record<CharacterClipName, EditableClipDef> {
  const map = getBuiltinClipDataMap();
  if (!includeUserOverrides) return map;
  const overrides = loadUserClipOverrides();
  for (const [id, clip] of Object.entries(overrides) as [
    CharacterClipName,
    DirectorNamedClip | undefined,
  ][]) {
    if (!clip) continue;
    map[id] = {
      duration: clip.duration,
      loop: clip.loop,
      bones: clip.bones,
    };
  }
  return map;
}

export function getAllAvailableClips(): DirectorNamedClip[] {
  const overrides = loadUserClipOverrides();
  return BUILTIN_DIRECTOR_CLIPS.map((builtin) => overrides[builtin.id] ?? builtin);
}
