import aPoseJson from './poses/a_pose.pose.json';
import idleRelaxedJson from './poses/idle_relaxed.pose.json';
import walkStrideJson from './poses/walk_stride.pose.json';
import rooftopConfidentJson from './poses/rooftop_confident.pose.json';
import type { DirectorBonePose, DirectorNamedPose } from './types';

const USER_POSES_STORAGE_KEY = 'hopper_director_user_poses_v1';

export const BUILTIN_DIRECTOR_POSES: readonly DirectorNamedPose[] = [
  rooftopConfidentJson as unknown as DirectorNamedPose,
  aPoseJson as unknown as DirectorNamedPose,
  idleRelaxedJson as unknown as DirectorNamedPose,
  walkStrideJson as unknown as DirectorNamedPose,
];

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function validateNamedPose(
  raw: unknown,
): { ok: true; pose: DirectorNamedPose } | { ok: false; error: string } {
  if (!isObject(raw)) {
    return { ok: false, error: 'Pose JSON must be an object.' };
  }
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || `pose_${Date.now()}`;
  if (!name) {
    return { ok: false, error: 'Pose JSON requires a non-empty "name".' };
  }
  const poseMap: DirectorBonePose = {};
  if (isObject(raw.pose)) {
    for (const [k, val] of Object.entries(raw.pose)) {
      if (Array.isArray(val) && val.length >= 3) {
        poseMap[k as keyof DirectorBonePose] = [
          num(val[0], 0),
          num(val[1], 0),
          num(val[2], 0),
        ];
      }
    }
  }
  const fingerCurl = isObject(raw.fingerCurl)
    ? {
        left: Math.max(0, Math.min(1, num(raw.fingerCurl.left, 0.25))),
        right: Math.max(0, Math.min(1, num(raw.fingerCurl.right, 0.25))),
      }
    : undefined;
  const headTilt =
    typeof raw.headTilt === 'number' && Number.isFinite(raw.headTilt)
      ? Math.max(-0.65, Math.min(0.65, raw.headTilt))
      : undefined;

  return {
    ok: true,
    pose: {
      schemaVersion: 1,
      id,
      name,
      description:
        typeof raw.description === 'string' ? raw.description : undefined,
      pose: poseMap,
      fingerCurl,
      headTilt,
      headLookAt: isObject(raw.headLookAt)
        ? {
            enabled: Boolean(raw.headLookAt.enabled),
            target:
              Array.isArray(raw.headLookAt.target) &&
              raw.headLookAt.target.length >= 3
                ? [
                    num(raw.headLookAt.target[0], 0),
                    num(raw.headLookAt.target[1], 0),
                    num(raw.headLookAt.target[2], 0),
                  ]
                : 'camera',
            eyeWeight: num(raw.headLookAt.eyeWeight, 0.72),
            headTilt: num(raw.headLookAt.headTilt, headTilt ?? 0),
          }
        : undefined,
      breathing: isObject(raw.breathing)
        ? {
            enabled: Boolean(raw.breathing.enabled),
            intensity: num(raw.breathing.intensity, 1.0),
            weightShift: num(raw.breathing.weightShift, 0.8),
          }
        : undefined,
      ik: isObject(raw.ik)
        ? (raw.ik as DirectorNamedPose['ik'])
        : undefined,
    },
  };
}

export function parseNamedPoseJson(
  jsonText: string,
): { ok: true; pose: DirectorNamedPose } | { ok: false; error: string } {
  try {
    return validateNamedPose(JSON.parse(jsonText));
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid pose JSON.',
    };
  }
}

export function serializeNamedPose(pose: DirectorNamedPose): string {
  return JSON.stringify(pose, null, 2);
}

export function loadUserPoseLibrary(): DirectorNamedPose[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(USER_POSES_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const valid: DirectorNamedPose[] = [];
    for (const item of arr) {
      const res = validateNamedPose(item);
      if (res.ok) valid.push(res.pose);
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveUserPoseLibrary(poses: readonly DirectorNamedPose[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(USER_POSES_STORAGE_KEY, JSON.stringify(poses));
  } catch {
    // Ignore storage quota errors
  }
}

export function getAllAvailablePoses(): DirectorNamedPose[] {
  const userPoses = loadUserPoseLibrary();
  const byId = new Map<string, DirectorNamedPose>();
  for (const p of BUILTIN_DIRECTOR_POSES) byId.set(p.id, p);
  for (const p of userPoses) byId.set(p.id, p);
  return Array.from(byId.values());
}
