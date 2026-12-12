import {
  CHARACTER_CLIP_NAMES,
  type CharacterClipName,
} from '../game/characterClips';
import type { CharacterVariant } from '../game/characterRig';
import type {
  CinematicAudioCue,
  CinematicSceneDef,
  CinematicShotDef,
  CinematicSubtitleDef,
  CinematicWeatherKey,
} from '../game/openingCutscene';
import { DIRECTOR_DEFAULT_FOV } from './config';
import type {
  DirectorBonePose,
  DirectorBreathingConfig,
  DirectorCameraKeyframe,
  DirectorCharacterAction,
  DirectorCharacterIK,
  DirectorEasing,
  DirectorHeadLookAtConfig,
  DirectorIKHandleTarget,
  DirectorScalarKeyframe,
  DirectorScene,
  DirectorSceneLightsConfig,
  DirectorScenePostFxConfig,
  DirectorSoundCue,
  DirectorSubtitleDef,
  DirectorTimeOfDayKeyframe,
  DirectorWeatherKeyframe,
  SampledDirectorActorState,
  SampledDirectorCamera,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

export function applyEasing(u: number, easing: DirectorEasing = 'linear'): number {
  const x = clamp01(u);
  switch (easing) {
    case 'easeIn':
      return x * x * (2.2 - 1.2 * x);
    case 'easeOut':
      return 1 - Math.pow(1 - x, 2.2);
    case 'easeInOut':
      return x * x * (3 - 2 * x);
    case 'linear':
    default:
      return x;
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function cloneDirectorScene(scene: DirectorScene): DirectorScene {
  return JSON.parse(JSON.stringify(scene)) as DirectorScene;
}

export function serializeDirectorScene(scene: DirectorScene): string {
  return JSON.stringify(scene, null, 2);
}

export function sampleTimeOfDayTrack(
  keys: readonly DirectorTimeOfDayKeyframe[],
  t: number,
  fallback = 5.0,
): number {
  if (keys.length === 0) return fallback;
  const sorted = [...keys].sort((a, b) => a.t - b.t);
  if (t <= sorted[0].t) return sorted[0].timeOfDay;
  if (t >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1].timeOfDay;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t <= b.t) {
      if (Math.abs(t - a.t) < 1e-6) return a.timeOfDay;
      if (Math.abs(t - b.t) < 1e-6) return b.timeOfDay;
      const u = applyEasing(
        (t - a.t) / Math.max(0.001, b.t - a.t),
        'easeInOut',
      );
      return a.timeOfDay + (b.timeOfDay - a.timeOfDay) * u;
    }
  }
  return sorted[sorted.length - 1].timeOfDay;
}

export function sampleWeatherTrack(
  keys: readonly DirectorWeatherKeyframe[],
  t: number,
): { cloudFullness: number; rainIntensity: number; lightningFlash: number } {
  if (keys.length === 0) {
    return { cloudFullness: 0.45, rainIntensity: 0, lightningFlash: 0 };
  }
  const sorted = [...keys].sort((a, b) => a.t - b.t);

  // Evaluate lightning strikes (sharp decay within 0.65s after keyframe timestamp)
  let lightningFlash = 0;
  for (const k of sorted) {
    if (k.lightning > 0.01 && t >= k.t && t < k.t + 0.65) {
      const decay = 1 - clamp01((t - k.t) / 0.65);
      const pulse = Math.pow(decay, 1.8) * k.lightning;
      if (pulse > lightningFlash) lightningFlash = pulse;
    }
  }

  if (t <= sorted[0].t) {
    return {
      cloudFullness: sorted[0].cloudFullness,
      rainIntensity: sorted[0].rainIntensity,
      lightningFlash,
    };
  }
  if (t >= sorted[sorted.length - 1].t) {
    const last = sorted[sorted.length - 1];
    return {
      cloudFullness: last.cloudFullness,
      rainIntensity: last.rainIntensity,
      lightningFlash,
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t <= b.t) {
      if (Math.abs(t - a.t) < 1e-6) {
        return {
          cloudFullness: a.cloudFullness,
          rainIntensity: a.rainIntensity,
          lightningFlash,
        };
      }
      if (Math.abs(t - b.t) < 1e-6) {
        return {
          cloudFullness: b.cloudFullness,
          rainIntensity: b.rainIntensity,
          lightningFlash,
        };
      }
      const u = applyEasing(
        (t - a.t) / Math.max(0.001, b.t - a.t),
        'easeInOut',
      );
      return {
        cloudFullness: a.cloudFullness + (b.cloudFullness - a.cloudFullness) * u,
        rainIntensity: a.rainIntensity + (b.rainIntensity - a.rainIntensity) * u,
        lightningFlash,
      };
    }
  }
  const last = sorted[sorted.length - 1];
  return {
    cloudFullness: last.cloudFullness,
    rainIntensity: last.rainIntensity,
    lightningFlash,
  };
}

export function sampleScalarTrack(
  keys: readonly DirectorScalarKeyframe[],
  t: number,
): number | null {
  if (keys.length === 0) return null;
  const sorted = [...keys].sort((a, b) => a.t - b.t);
  if (t <= sorted[0].t) return clamp01(sorted[0].value);
  if (t >= sorted[sorted.length - 1].t) return clamp01(sorted[sorted.length - 1].value);

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t <= b.t) {
      const u = applyEasing(
        (t - a.t) / Math.max(0.001, b.t - a.t),
        'easeInOut',
      );
      return clamp01(a.value + (b.value - a.value) * u);
    }
  }
  return clamp01(sorted[sorted.length - 1].value);
}

export function sampleDirectorCameraKeys(
  keys: readonly DirectorCameraKeyframe[],
  t: number,
): SampledDirectorCamera | null {
  if (keys.length === 0) return null;
  const sorted = [...keys].sort((a, b) => a.t - b.t);

  const applyShake = (cam: SampledDirectorCamera): SampledDirectorCamera => {
    if (cam.shake <= 0.0001) return cam;
    return {
      ...cam,
      px: cam.px + Math.sin(t * 19.3) * cam.shake,
      py: cam.py + Math.cos(t * 23.7) * cam.shake * 0.7,
    };
  };

  if (t <= sorted[0].t) {
    const k = sorted[0];
    return applyShake({
      px: k.px,
      py: k.py,
      pz: k.pz,
      yaw: k.yaw,
      pitch: k.pitch,
      roll: k.roll,
      fov: k.fov,
      shake: k.shake,
    });
  }
  const last = sorted[sorted.length - 1];
  if (t >= last.t) {
    return applyShake({
      px: last.px,
      py: last.py,
      pz: last.pz,
      yaw: last.yaw,
      pitch: last.pitch,
      roll: last.roll,
      fov: last.fov,
      shake: last.shake,
    });
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t <= b.t) {
      const rawU = (t - a.t) / Math.max(0.001, b.t - a.t);
      const u = applyEasing(rawU, b.easing ?? 'easeInOut');
      return applyShake({
        px: a.px + (b.px - a.px) * u,
        py: a.py + (b.py - a.py) * u,
        pz: a.pz + (b.pz - a.pz) * u,
        yaw: lerpAngle(a.yaw, b.yaw, u),
        pitch: a.pitch + (b.pitch - a.pitch) * u,
        roll: a.roll + (b.roll - a.roll) * u,
        fov: a.fov + (b.fov - a.fov) * u,
        shake: a.shake + (b.shake - a.shake) * u,
      });
    }
  }
  return null;
}

function lerpIkTarget(
  a: DirectorIKHandleTarget | undefined,
  b: DirectorIKHandleTarget | undefined,
  u: number,
): DirectorIKHandleTarget | undefined {
  if (!a?.enabled && !b?.enabled) return undefined;
  const src = a?.enabled ? a : b!;
  const dst = b?.enabled ? b : a!;
  return {
    enabled: true,
    target: [
      src.target[0] + (dst.target[0] - src.target[0]) * u,
      src.target[1] + (dst.target[1] - src.target[1]) * u,
      src.target[2] + (dst.target[2] - src.target[2]) * u,
    ],
    swivel: src.swivel + (dst.swivel - src.swivel) * u,
  };
}

export function sampleDirectorCharacterActors(
  actions: readonly DirectorCharacterAction[],
  t: number,
): SampledDirectorActorState[] {
  if (actions.length === 0) return [];
  const byChar = new Map<string, DirectorCharacterAction[]>();
  for (const act of actions) {
    const list = byChar.get(act.characterId);
    if (list) list.push(act);
    else byChar.set(act.characterId, [act]);
  }

  const out: SampledDirectorActorState[] = [];
  for (const [characterId, rawList] of byChar.entries()) {
    const list = [...rawList].sort((a, b) => a.t - b.t);
    let idx = 0;
    while (idx < list.length - 1 && t >= list[idx + 1].t) idx++;
    const a = list[idx];
    const b = idx < list.length - 1 ? list[idx + 1] : null;

    if (!b || t <= a.t) {
      out.push({
        characterId,
        label: a.label,
        variant: a.variant,
        x: a.x,
        y: a.y,
        z: a.z,
        yaw: a.yaw,
        clip: a.clip,
        visible: a.visible,
        pose: { ...(a.pose ?? {}) },
        fingerCurl: a.fingerCurl ? { ...a.fingerCurl } : undefined,
        headLookAt: a.headLookAt ? { ...a.headLookAt } : undefined,
        breathing: a.breathing ? { ...a.breathing } : undefined,
        ik: a.ik ? (JSON.parse(JSON.stringify(a.ik)) as DirectorCharacterIK) : undefined,
      });
      continue;
    }

    const u = applyEasing(
      (t - a.t) / Math.max(0.001, b.t - a.t),
      b.easing ?? 'easeInOut',
    );
    const mergedPose: DirectorBonePose = {};
    const boneKeys = new Set([
      ...Object.keys(a.pose ?? {}),
      ...Object.keys(b.pose ?? {}),
    ]) as Set<keyof DirectorBonePose>;
    for (const bk of boneKeys) {
      const pa = a.pose?.[bk] ?? [0, 0, 0];
      const pb = b.pose?.[bk] ?? [0, 0, 0];
      mergedPose[bk] = [
        pa[0] + (pb[0] - pa[0]) * u,
        pa[1] + (pb[1] - pa[1]) * u,
        pa[2] + (pb[2] - pa[2]) * u,
      ];
    }

    const fingerCurl =
      a.fingerCurl || b.fingerCurl
        ? {
            left:
              (a.fingerCurl?.left ?? 0.18) +
              ((b.fingerCurl?.left ?? a.fingerCurl?.left ?? 0.18) -
                (a.fingerCurl?.left ?? 0.18)) *
                u,
            right:
              (a.fingerCurl?.right ?? 0.18) +
              ((b.fingerCurl?.right ?? a.fingerCurl?.right ?? 0.18) -
                (a.fingerCurl?.right ?? 0.18)) *
                u,
          }
        : undefined;

    const headLookAt: DirectorHeadLookAtConfig | undefined =
      a.headLookAt?.enabled || b.headLookAt?.enabled
        ? {
            enabled: u < 0.5 ? Boolean(a.headLookAt?.enabled) : Boolean(b.headLookAt?.enabled ?? a.headLookAt?.enabled),
            target: b.headLookAt?.target ?? a.headLookAt?.target ?? 'camera',
            eyeWeight:
              (a.headLookAt?.eyeWeight ?? 0.7) +
              ((b.headLookAt?.eyeWeight ?? a.headLookAt?.eyeWeight ?? 0.7) -
                (a.headLookAt?.eyeWeight ?? 0.7)) *
                u,
            headTilt:
              (a.headLookAt?.headTilt ?? 0) +
              ((b.headLookAt?.headTilt ?? a.headLookAt?.headTilt ?? 0) -
                (a.headLookAt?.headTilt ?? 0)) *
                u,
          }
        : a.headLookAt || b.headLookAt
          ? {
              enabled: false,
              headTilt:
                (a.headLookAt?.headTilt ?? 0) +
                ((b.headLookAt?.headTilt ?? a.headLookAt?.headTilt ?? 0) -
                  (a.headLookAt?.headTilt ?? 0)) *
                  u,
            }
          : undefined;

    const breathing: DirectorBreathingConfig | undefined =
      a.breathing || b.breathing
        ? {
            enabled: Boolean(a.breathing?.enabled ?? b.breathing?.enabled),
            intensity:
              (a.breathing?.intensity ?? 1) +
              ((b.breathing?.intensity ?? a.breathing?.intensity ?? 1) -
                (a.breathing?.intensity ?? 1)) *
                u,
            weightShift:
              (a.breathing?.weightShift ?? 0.8) +
              ((b.breathing?.weightShift ?? a.breathing?.weightShift ?? 0.8) -
                (a.breathing?.weightShift ?? 0.8)) *
                u,
          }
        : undefined;

    const ik: DirectorCharacterIK | undefined =
      a.ik || b.ik
        ? {
            leftHand: lerpIkTarget(a.ik?.leftHand, b.ik?.leftHand, u),
            rightHand: lerpIkTarget(a.ik?.rightHand, b.ik?.rightHand, u),
            leftFoot: lerpIkTarget(a.ik?.leftFoot, b.ik?.leftFoot, u),
            rightFoot: lerpIkTarget(a.ik?.rightFoot, b.ik?.rightFoot, u),
          }
        : undefined;

    out.push({
      characterId,
      label: a.label,
      variant: a.variant,
      x: a.x + (b.x - a.x) * u,
      y: a.y + (b.y - a.y) * u,
      z: a.z + (b.z - a.z) * u,
      yaw: lerpAngle(a.yaw, b.yaw, u),
      clip: a.clip,
      visible: a.visible,
      pose: mergedPose,
      fingerCurl,
      headLookAt,
      breathing,
      ik,
    });
  }
  return out;
}

/**
 * Converts a plain-text DirectorScene (.scene.json) into the engine's CinematicSceneDef
 * so the game's existing CinematicDirector plays it natively and identically.
 */
export function directorSceneToCinematicDef(scene: DirectorScene): CinematicSceneDef {
  const shots: CinematicShotDef[] = scene.shots.map((s) => ({
    start: s.start,
    end: s.end,
    px: s.px,
    py: s.py,
    pz: s.pz,
    driftX: s.driftX,
    driftZ: s.driftZ,
    pushZ: s.pushZ,
    target: s.target,
    tx: s.tx,
    ty: s.ty,
    tz: s.tz,
    fovOffset: s.fovOffset,
    shake: s.shake,
  }));

  const subtitles: CinematicSubtitleDef[] = scene.tracks.subtitles.map((sb) => ({
    start: sb.start,
    end: sb.end,
    speaker: sb.speaker,
    text: sb.text,
  }));

  const timeStampsSet = new Set<number>();
  for (const k of scene.tracks.timeOfDay) timeStampsSet.add(k.t);
  for (const k of scene.tracks.weather) timeStampsSet.add(k.t);
  const timeStamps = Array.from(timeStampsSet).sort((a, b) => a - b);

  const weatherKeys: CinematicWeatherKey[] =
    timeStamps.length > 0
      ? timeStamps.map((t) => {
          const tod = sampleTimeOfDayTrack(scene.tracks.timeOfDay, t, 5.0);
          const wx = sampleWeatherTrack(scene.tracks.weather, t);
          return {
            t,
            timeOfDay: tod,
            cloudFullness: wx.cloudFullness,
            rainIntensity: wx.rainIntensity,
          };
        })
      : [{ t: 0, timeOfDay: 5.0, cloudFullness: 0.45, rainIntensity: 0 }];

  const audioCues: CinematicAudioCue[] = scene.tracks.soundCues
    .filter(
      (c): c is DirectorSoundCue & { type: CinematicAudioCue['type'] } =>
        c.type === 'radio_squelch' ||
        c.type === 'cabin_hit' ||
        c.type === 'deck_impact' ||
        c.type === 'pack_thud' ||
        c.type === 'muffled_grunt' ||
        c.type === 'sack_scrape' ||
        c.type === 'zip_tie_snap',
    )
    .map((c) => ({
      t: c.t,
      type: c.type,
    }));

  return {
    id: scene.id,
    duration: scene.duration,
    cabinEndTime: scene.cabinEndTime,
    heliExitTime: scene.heliExitTime,
    sackOffTime: scene.sackOffTime,
    hasHeli: scene.hasHeli,
    initialYaw: scene.initialYaw,
    dropOrigin: { ...scene.dropOrigin },
    packStart: { ...scene.packStart },
    packEnd: { ...scene.packEnd },
    packWindow: { ...scene.packWindow },
    ragdollDrop: scene.ragdollDrop
      ? {
          startTime: scene.ragdollDrop.startTime,
          endTime: scene.ragdollDrop.endTime,
          walkEndTime: scene.ragdollDrop.walkEndTime,
          config: {
            ...scene.ragdollDrop.config,
            startPos: { ...scene.ragdollDrop.config.startPos },
            startVel: { ...scene.ragdollDrop.config.startVel },
            targetLandPos: { ...scene.ragdollDrop.config.targetLandPos },
          },
        }
      : undefined,
    shots,
    lookKeys: scene.lookKeys.map((row) => [...row]),
    heliKeys: scene.heliKeys.map((row) => [...row]),
    timeScaleKeys: scene.timeScaleKeys.map((row) => [...row]),
    weatherKeys,
    subtitles,
    titleCards: scene.titleCards.map((tc) => ({ ...tc })),
    missionStamps: scene.missionStamps.map((ms) => ({
      ...ms,
      lines: [...ms.lines] as [string, string, string],
    })),
    audioCues,
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

export function validateDirectorScene(
  raw: unknown,
): { ok: true; scene: DirectorScene } | { ok: false; error: string } {
  if (!isObject(raw)) {
    return { ok: false, error: 'Scene JSON must be a top-level object.' };
  }
  const id = str(raw.id).trim();
  if (!id) {
    return { ok: false, error: 'Scene requires a non-empty string "id".' };
  }
  const duration = num(raw.duration, NaN);
  if (!Number.isFinite(duration) || duration <= 0.1) {
    return { ok: false, error: 'Scene requires a positive numeric "duration".' };
  }
  if (!isObject(raw.tracks)) {
    return { ok: false, error: 'Scene requires a "tracks" object.' };
  }

  const rawTracks = raw.tracks;
  const vec3 = (
    v: unknown,
    def: { x: number; y: number; z: number },
  ): { x: number; y: number; z: number } =>
    isObject(v)
      ? { x: num(v.x, def.x), y: num(v.y, def.y), z: num(v.z, def.z) }
      : { ...def };

  const dropOrigin = vec3(raw.dropOrigin, { x: 2.65, y: 15, z: 12.5 });
  const packStart = vec3(raw.packStart, { x: 2.48, y: 18.55, z: 12.85 });
  const packEnd = vec3(raw.packEnd, { x: 1.3, y: 15.15, z: 11.75 });
  const packWindow = isObject(raw.packWindow)
    ? {
        start: num(raw.packWindow.start, 42.0),
        duration: num(raw.packWindow.duration, 1.05),
      }
    : { start: 42.0, duration: 1.05 };

  const camera: DirectorCameraKeyframe[] = Array.isArray(rawTracks.camera)
    ? rawTracks.camera.filter(isObject).map((k, i) => ({
        id: str(k.id, `cam_${i + 1}`),
        t: clamp(num(k.t, 0), 0, duration),
        px: num(k.px, 0),
        py: num(k.py, 16.5),
        pz: num(k.pz, 15),
        yaw: num(k.yaw, 0),
        pitch: num(k.pitch, 0),
        roll: num(k.roll, 0),
        fov: clamp(num(k.fov, DIRECTOR_DEFAULT_FOV), 25, 105),
        easing: (['linear', 'easeIn', 'easeOut', 'easeInOut'].includes(
          str(k.easing),
        )
          ? str(k.easing)
          : 'easeInOut') as DirectorEasing,
        shake: clamp(num(k.shake, 0), 0, 0.25),
        note: typeof k.note === 'string' ? k.note : undefined,
      }))
    : [];

  const subtitles: DirectorSubtitleDef[] = Array.isArray(rawTracks.subtitles)
    ? rawTracks.subtitles.filter(isObject).map((s, i) => ({
        id: str(s.id, `sub_${i + 1}`),
        start: clamp(num(s.start, 0), 0, duration),
        end: clamp(num(s.end, num(s.start, 0) + 2.5), 0, duration),
        speaker: str(s.speaker, 'ELIAS VEGA'),
        text: str(s.text, ''),
        note: typeof s.note === 'string' ? s.note : undefined,
      }))
    : [];

  const timeOfDay: DirectorTimeOfDayKeyframe[] = Array.isArray(rawTracks.timeOfDay)
    ? rawTracks.timeOfDay.filter(isObject).map((k, i) => {
        const rawTod = num(k.timeOfDay, 5.0);
        const normalized = rawTod >= 0 && rawTod < 24 ? rawTod : ((rawTod % 24) + 24) % 24;
        return {
          id: str(k.id, `tod_${i + 1}`),
          t: clamp(num(k.t, 0), 0, duration),
          timeOfDay: normalized,
          note: typeof k.note === 'string' ? k.note : undefined,
        };
      })
    : [{ id: 'tod_01', t: 0, timeOfDay: 5.0 }];

  const weather: DirectorWeatherKeyframe[] = Array.isArray(rawTracks.weather)
    ? rawTracks.weather.filter(isObject).map((k, i) => ({
        id: str(k.id, `wx_${i + 1}`),
        t: clamp(num(k.t, 0), 0, duration),
        cloudFullness: clamp(num(k.cloudFullness, 0.5), 0, 0.98),
        rainIntensity: clamp(num(k.rainIntensity, 0), 0, 1),
        lightning: clamp(num(k.lightning, 0), 0, 1),
        note: typeof k.note === 'string' ? k.note : undefined,
      }))
    : [{ id: 'wx_01', t: 0, cloudFullness: 0.5, rainIntensity: 0, lightning: 0 }];

  const letterbox: DirectorScalarKeyframe[] = Array.isArray(rawTracks.letterbox)
    ? rawTracks.letterbox.filter(isObject).map((k, i) => ({
        id: str(k.id, `lb_${i + 1}`),
        t: clamp(num(k.t, 0), 0, duration),
        value: clamp01(num(k.value, 1)),
        note: typeof k.note === 'string' ? k.note : undefined,
      }))
    : [];

  const fade: DirectorScalarKeyframe[] = Array.isArray(rawTracks.fade)
    ? rawTracks.fade.filter(isObject).map((k, i) => ({
        id: str(k.id, `fade_${i + 1}`),
        t: clamp(num(k.t, 0), 0, duration),
        value: clamp01(num(k.value, 0)),
        note: typeof k.note === 'string' ? k.note : undefined,
      }))
    : [];

  const soundCues: DirectorSoundCue[] = Array.isArray(rawTracks.soundCues)
    ? rawTracks.soundCues.filter(isObject).map((c, i) => ({
        id: str(c.id, `sfx_${i + 1}`),
        t: clamp(num(c.t, 0), 0, duration),
        type: ([
          'radio_squelch',
          'cabin_hit',
          'deck_impact',
          'pack_thud',
          'thunder',
          'muffled_grunt',
          'sack_scrape',
          'zip_tie_snap',
        ].includes(str(c.type))
          ? str(c.type)
          : 'radio_squelch') as DirectorSoundCue['type'],
        label: typeof c.label === 'string' ? c.label : undefined,
        note: typeof c.note === 'string' ? c.note : undefined,
      }))
    : [];

  const validClips = new Set<string>(CHARACTER_CLIP_NAMES);
  const validVariants = new Set<string>(['elias', 'escort', 'pilot', 'runner']);

  const parseIkHandle = (v: unknown): DirectorIKHandleTarget | undefined => {
    if (!isObject(v)) return undefined;
    const tgt = Array.isArray(v.target) ? v.target : [0, 0, 0];
    return {
      enabled: Boolean(v.enabled),
      target: [num(tgt[0], 0), num(tgt[1], 0), num(tgt[2], 0)],
      swivel: clamp(num(v.swivel, 0), -Math.PI, Math.PI),
    };
  };

  const characterActions: DirectorCharacterAction[] = Array.isArray(
    rawTracks.characterActions,
  )
    ? rawTracks.characterActions.filter(isObject).map((a, i) => {
        const variantStr = str(a.variant, 'elias');
        const clipStr = str(a.clip, 'idle');
        const pose: DirectorBonePose = {};
        if (isObject(a.pose)) {
          for (const [bk, val] of Object.entries(a.pose)) {
            if (Array.isArray(val) && val.length >= 3) {
              pose[bk as keyof DirectorBonePose] = [
                num(val[0], 0),
                num(val[1], 0),
                num(val[2], 0),
              ];
            }
          }
        }
        const easing = (['linear', 'easeIn', 'easeOut', 'easeInOut'].includes(
          str(a.easing),
        )
          ? str(a.easing)
          : undefined) as DirectorEasing | undefined;

        const fingerCurl = isObject(a.fingerCurl)
          ? {
              left: clamp01(num(a.fingerCurl.left, 0.25)),
              right: clamp01(num(a.fingerCurl.right, 0.25)),
            }
          : undefined;

        const headLookAt: DirectorHeadLookAtConfig | undefined = isObject(a.headLookAt)
          ? {
              enabled: Boolean(a.headLookAt.enabled),
              target:
                Array.isArray(a.headLookAt.target) && a.headLookAt.target.length >= 3
                  ? [
                      num(a.headLookAt.target[0], 0),
                      num(a.headLookAt.target[1], 0),
                      num(a.headLookAt.target[2], 0),
                    ]
                  : 'camera',
              eyeWeight: clamp01(num(a.headLookAt.eyeWeight, 0.72)),
              headTilt: clamp(num(a.headLookAt.headTilt, 0), -0.65, 0.65),
            }
          : undefined;

        const breathing: DirectorBreathingConfig | undefined = isObject(a.breathing)
          ? {
              enabled: Boolean(a.breathing.enabled),
              intensity: clamp(num(a.breathing.intensity, 1.0), 0, 2),
              weightShift: clamp(num(a.breathing.weightShift, 0.8), 0, 2),
            }
          : undefined;

        const ik: DirectorCharacterIK | undefined = isObject(a.ik)
          ? {
              leftHand: parseIkHandle(a.ik.leftHand),
              rightHand: parseIkHandle(a.ik.rightHand),
              leftFoot: parseIkHandle(a.ik.leftFoot),
              rightFoot: parseIkHandle(a.ik.rightFoot),
            }
          : undefined;

        return {
          id: str(a.id, `act_${i + 1}`),
          t: clamp(num(a.t, 0), 0, duration),
          characterId: str(a.characterId, 'elias'),
          label: str(a.label, str(a.characterId, 'Elias')),
          variant: (validVariants.has(variantStr) ? variantStr : 'elias') as CharacterVariant,
          x: num(a.x, dropOrigin.x),
          y: num(a.y, dropOrigin.y),
          z: num(a.z, dropOrigin.z),
          yaw: num(a.yaw, 0),
          clip: (validClips.has(clipStr) ? clipStr : 'idle') as CharacterClipName,
          visible: typeof a.visible === 'boolean' ? a.visible : true,
          easing,
          pose,
          fingerCurl,
          headLookAt,
          breathing,
          ik,
          note: typeof a.note === 'string' ? a.note : undefined,
        };
      })
    : [];

  const shots = Array.isArray(raw.shots)
    ? raw.shots.filter(isObject).map((s, i) => ({
        id: str(s.id, `shot_${i + 1}`),
        start: num(s.start, 0),
        end: num(s.end, duration),
        px: num(s.px, 0),
        py: num(s.py, 0),
        pz: num(s.pz, 0),
        driftX: typeof s.driftX === 'number' ? s.driftX : undefined,
        driftZ: typeof s.driftZ === 'number' ? s.driftZ : undefined,
        pushZ: typeof s.pushZ === 'number' ? s.pushZ : undefined,
        target: (['cabin', 'heli', 'elias'].includes(str(s.target))
          ? str(s.target)
          : 'elias') as 'cabin' | 'heli' | 'elias',
        tx: typeof s.tx === 'number' ? s.tx : undefined,
        ty: typeof s.ty === 'number' ? s.ty : undefined,
        tz: typeof s.tz === 'number' ? s.tz : undefined,
        fovOffset: typeof s.fovOffset === 'number' ? s.fovOffset : undefined,
        shake: typeof s.shake === 'number' ? s.shake : undefined,
        note: typeof s.note === 'string' ? s.note : undefined,
      }))
    : [];

  const lookKeys = Array.isArray(raw.lookKeys)
    ? (raw.lookKeys.filter(Array.isArray) as number[][])
    : [[0, 0, 0, 0, 0, 0], [duration, 0, 0, 0, 0, 0]];
  const heliKeys = Array.isArray(raw.heliKeys)
    ? (raw.heliKeys.filter(Array.isArray) as number[][])
    : [[0, 0, 30, 0, 0, 0, 0], [duration, 0, 30, 0, 0, 0, 0]];
  const timeScaleKeys = Array.isArray(raw.timeScaleKeys)
    ? (raw.timeScaleKeys.filter(Array.isArray) as number[][])
    : [[0, 1], [duration, 1]];

  const sceneKindStr = str(raw.sceneKind, 'cutscene');
  const sceneKind = (
    sceneKindStr === 'menu' || sceneKindStr === 'title' ? sceneKindStr : 'cutscene'
  ) as DirectorScene['sceneKind'];

  const location = isObject(raw.location)
    ? {
        x: num(raw.location.x, dropOrigin.x),
        y: num(raw.location.y, dropOrigin.y),
        z: num(raw.location.z, dropOrigin.z),
        label: typeof raw.location.label === 'string' ? raw.location.label : undefined,
      }
    : undefined;

  const cameraDrift = isObject(raw.cameraDrift)
    ? {
        enabled: Boolean(raw.cameraDrift.enabled),
        amp: clamp(num(raw.cameraDrift.amp, 0.045), 0, 0.35),
        speed: clamp(num(raw.cameraDrift.speed, 0.24), 0.02, 2),
      }
    : undefined;

  const lights: DirectorSceneLightsConfig | undefined = isObject(raw.lights)
    ? {
        sunIntensity: clamp(num(raw.lights.sunIntensity, 2.5), 0, 6),
        sunColor: str(raw.lights.sunColor, '#ffb06e'),
        sunAzimuth: num(raw.lights.sunAzimuth, 245),
        sunElevation: clamp(num(raw.lights.sunElevation, 16), 2, 85),
        rimIntensity: clamp(num(raw.lights.rimIntensity, 0), 0, 5),
        rimColor: str(raw.lights.rimColor, '#589cff'),
        rimAzimuth: num(raw.lights.rimAzimuth, 32),
        hemiIntensity: clamp(num(raw.lights.hemiIntensity, 1.4), 0, 4),
      }
    : undefined;

  const filterStr = isObject(raw.postFx) ? str(raw.postFx.ps2Filter, 'auto') : 'auto';
  const postFx: DirectorScenePostFxConfig | undefined = isObject(raw.postFx)
    ? {
        ps2Filter: (['auto', 'full', 'light', 'off'].includes(filterStr)
          ? filterStr
          : 'auto') as DirectorScenePostFxConfig['ps2Filter'],
        fogDensityMult: clamp(num(raw.postFx.fogDensityMult, 1.0), 0.1, 4.0),
        vignette: clamp(num(raw.postFx.vignette, 0.48), 0, 1.2),
        exposure: clamp(num(raw.postFx.exposure, 1.0), 0.4, 2.2),
      }
    : undefined;

  const scene: DirectorScene = {
    schemaVersion: 1,
    id,
    title: str(raw.title, id),
    sceneKind,
    note: typeof raw.note === 'string' ? raw.note : undefined,
    duration,
    baseFov: clamp(num(raw.baseFov, DIRECTOR_DEFAULT_FOV), 30, 105),
    cabinEndTime: num(raw.cabinEndTime, 0),
    heliExitTime: num(raw.heliExitTime, duration),
    sackOffTime: num(raw.sackOffTime, 0),
    hasHeli: typeof raw.hasHeli === 'boolean' ? raw.hasHeli : true,
    initialYaw: typeof raw.initialYaw === 'number' ? raw.initialYaw : undefined,
    location,
    cameraDrift,
    lights,
    postFx,
    dropOrigin,
    packStart,
    packEnd,
    packWindow,
    ragdollDrop: isObject(raw.ragdollDrop)
      ? (raw.ragdollDrop as unknown as DirectorScene['ragdollDrop'])
      : undefined,
    shots,
    lookKeys,
    heliKeys,
    timeScaleKeys,
    titleCards: Array.isArray(raw.titleCards)
      ? (raw.titleCards as DirectorScene['titleCards'])
      : [],
    missionStamps: Array.isArray(raw.missionStamps)
      ? (raw.missionStamps as DirectorScene['missionStamps'])
      : [],
    tracks: {
      camera,
      subtitles,
      timeOfDay,
      weather,
      letterbox,
      fade,
      soundCues,
      characterActions,
    },
  };

  return { ok: true, scene };
}

export function parseDirectorSceneJson(
  jsonText: string,
): { ok: true; scene: DirectorScene } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    return validateDirectorScene(parsed);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON text.',
    };
  }
}

export interface DirectorTodoEntry {
  sceneId: string;
  sceneTitle: string;
  source: string;
  t?: number;
  note: string;
}

export function collectDirectorTodoEntries(
  scenes: readonly DirectorScene[],
): DirectorTodoEntry[] {
  const entries: DirectorTodoEntry[] = [];
  const checkNote = (
    scene: DirectorScene,
    source: string,
    note?: string,
    t?: number,
  ) => {
    if (!note) return;
    const trimmed = note.trim();
    if (/^NEEDS:/i.test(trimmed)) {
      entries.push({
        sceneId: scene.id,
        sceneTitle: scene.title,
        source,
        t,
        note: trimmed,
      });
    }
  };

  for (const scene of scenes) {
    checkNote(scene, 'Scene', scene.note);
    for (const sh of scene.shots) {
      checkNote(scene, `Shot (${sh.id ?? sh.target})`, sh.note, sh.start);
    }
    for (const k of scene.tracks.camera) {
      checkNote(scene, `Camera Key (${k.id})`, k.note, k.t);
    }
    for (const s of scene.tracks.subtitles) {
      checkNote(scene, `Subtitle (${s.speaker || 'LINE'})`, s.note, s.start);
    }
    for (const k of scene.tracks.timeOfDay) {
      checkNote(scene, `Time of Day (${k.id})`, k.note, k.t);
    }
    for (const k of scene.tracks.weather) {
      checkNote(scene, `Weather (${k.id})`, k.note, k.t);
    }
    for (const k of scene.tracks.letterbox) {
      checkNote(scene, `Letterbox (${k.id})`, k.note, k.t);
    }
    for (const k of scene.tracks.fade) {
      checkNote(scene, `Fade (${k.id})`, k.note, k.t);
    }
    for (const c of scene.tracks.soundCues) {
      checkNote(scene, `Sound Cue (${c.type})`, c.note, c.t);
    }
    for (const a of scene.tracks.characterActions) {
      checkNote(scene, `Character (${a.label} · ${a.clip})`, a.note, a.t);
    }
  }
  return entries;
}

export function generateDirectorTodoMarkdown(
  scenes: readonly DirectorScene[],
): string {
  const entries = collectDirectorTodoEntries(scenes);
  const lines: string[] = [
    '# DIRECTOR_TODO.md',
    '',
    'Generated by Director Mode from all `NEEDS:` notes on scenes and keyframes.',
    '',
  ];
  if (entries.length === 0) {
    lines.push('_No `NEEDS:` notes recorded yet._');
    return lines.join('\n');
  }

  for (const entry of entries) {
    const timeTag =
      entry.t !== undefined ? ` @ \`${entry.t.toFixed(2)}s\`` : '';
    lines.push(
      `- [ ] **[${entry.sceneId}]** ${entry.source}${timeTag}: ${entry.note}`,
    );
  }
  return lines.join('\n');
}
