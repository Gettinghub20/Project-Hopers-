export const HELICOPTER_LOOP_URL = './audio/helicopter_loop.mp3';

export const POLICE_RADIO_CLIP_URLS: readonly string[] = [
  './audio/radio_clip_01.mp3',
  './audio/radio_clip_02.mp3',
  './audio/radio_clip_03.mp3',
  './audio/radio_clip_04.mp3',
  './audio/radio_clip_05.mp3',
  './audio/radio_clip_06.mp3',
] as const;

export interface HelicopterMixInput {
  hasHeli: boolean;
  t: number;
  cabinEndTime: number;
  heliExitTime: number;
  doorOpen: number;
  inCabin: boolean;
  isCockpitShot: boolean;
  distFromCamera: number;
  subActive: boolean;
  timeScale: number;
}

export interface HelicopterMixEnvelope {
  rotorGain: number;
  lowpassHz: number;
  playbackRate: number;
  radioGain: number;
  synthFallbackScale: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Computes cabin muffling, door-open bright swell, distance rolloff, and
 * automatic subtitle voiceover ducking for both the real helicopter loop and radio chatter.
 */
export function computeHelicopterMixEnvelope(
  input: HelicopterMixInput,
): HelicopterMixEnvelope {
  if (!input.hasHeli) {
    return {
      rotorGain: 0,
      lowpassHz: 420,
      playbackRate: 1.0,
      radioGain: input.subActive ? 0.16 : 0.42,
      synthFallbackScale: 0,
    };
  }

  const door = clamp01(input.doorOpen);
  const distFade = 1 - clamp01(input.distFromCamera / 78);
  const exitFade =
    input.t < input.heliExitTime
      ? 1
      : 1 - clamp01((input.t - input.heliExitTime) / 4.2);

  // Inside cabin with door closed feels bassy & sealed; opening the door rushes rotor slap in
  let baseGain = input.inCabin
    ? 0.44 + door * 0.34
    : distFade * 0.82 * exitFade;

  if (input.isCockpitShot) {
    baseGain = Math.max(baseGain, 0.48 + door * 0.22);
  }

  // Smooth subtitle voiceover ducking so dialogue lines always cut cleanly above rotors & radio
  const voiceDuck = input.subActive ? 0.54 : 1.0;
  const radioDuck = input.subActive ? 0.34 : 1.0;

  let lowpassHz = input.inCabin
    ? 360 + door * 2150
    : 1450 + distFade * 2900;

  if (input.isCockpitShot) {
    lowpassHz = Math.min(lowpassHz, 620 + door * 1650);
  }

  // Subtly shift rotor pitch during slow-motion ragdoll/action keyframes
  const playbackRate = Math.max(0.55, Math.min(1.18, 0.72 + input.timeScale * 0.28));

  return {
    rotorGain: Math.max(0, baseGain * voiceDuck),
    lowpassHz: Math.max(240, Math.min(5200, lowpassHz)),
    playbackRate,
    radioGain: Math.max(0.08, (input.inCabin || input.isCockpitShot ? 0.56 : 0.36) * radioDuck * exitFade),
    synthFallbackScale: Math.max(0, baseGain * voiceDuck * 0.72),
  };
}

/**
 * Selects a varied discrete sliced police radio clip index without repeating
 * the previous clip back-to-back.
 */
export function pickNextRadioClipIndex(
  lastIndex: number,
  clipCount: number = POLICE_RADIO_CLIP_URLS.length,
  seed = 0,
): number {
  if (clipCount <= 1) return 0;
  const rawOffset = Math.max(1, Math.floor(Math.abs(seed)) % (clipCount - 1) || 1);
  if (lastIndex < 0 || lastIndex >= clipCount) {
    return Math.floor(Math.abs(seed)) % clipCount;
  }
  return (lastIndex + rawOffset) % clipCount;
}

export interface DecodedCutsceneAudioBank {
  helicopterLoop: AudioBuffer | null;
  radioClips: (AudioBuffer | null)[];
  loading: boolean;
  loaded: boolean;
}

const audioBankByCtx = new WeakMap<AudioContext, DecodedCutsceneAudioBank>();

async function fetchAndDecodeBuffer(
  ctx: AudioContext,
  url: string,
): Promise<AudioBuffer | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return await ctx.decodeAudioData(arr);
  } catch {
    return null;
  }
}

/**
 * Lazily fetches and decodes the real helicopter loop and all 6 discrete sliced
 * police radio MP3 clips for the given AudioContext (cached per AudioContext).
 */
export function ensureCutsceneAudioAssets(
  ctx: AudioContext,
  onReady?: (bank: DecodedCutsceneAudioBank) => void,
): DecodedCutsceneAudioBank {
  let entry = audioBankByCtx.get(ctx);
  if (entry) {
    if (entry.loaded && onReady) onReady(entry);
    return entry;
  }

  entry = {
    helicopterLoop: null,
    radioClips: new Array(POLICE_RADIO_CLIP_URLS.length).fill(null),
    loading: true,
    loaded: false,
  };
  audioBankByCtx.set(ctx, entry);

  void (async () => {
    const [heliBuf, ...radioBufs] = await Promise.all([
      fetchAndDecodeBuffer(ctx, HELICOPTER_LOOP_URL),
      ...POLICE_RADIO_CLIP_URLS.map((u) => fetchAndDecodeBuffer(ctx, u)),
    ]);
    entry.helicopterLoop = heliBuf;
    entry.radioClips = radioBufs;
    entry.loading = false;
    entry.loaded = true;
    onReady?.(entry);
  })();

  return entry;
}
