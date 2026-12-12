import * as THREE from 'three';
import {
  applyRagdollPoseToBones,
  simulateRagdollDrop,
  type RagdollDropConfig,
  type RagdollDropTimeline,
  type RagdollSample,
} from './characterRig';
import { applyFingerCurlToBones } from './eliasModel';
import {
  computeHelicopterMixEnvelope,
  ensureCutsceneAudioAssets,
  pickNextRadioClipIndex,
  type DecodedCutsceneAudioBank,
} from './cutsceneAudioLogic';
import { solveTwoBoneIK } from '../director/ikSolver';
import {
  buildHumanoidSkinnedRig,
  HumanoidAnimationController,
  type HumanoidRigHandles,
  type HumanoidVariant,
} from './humanoidRig';
import {
  applyPs2HelicopterDoorOpen,
  createPs2HelicopterInstance,
  DEFAULT_HELI_ANCHORS,
  loadPs2HelicopterAsset,
  stepPs2HelicopterRotors,
  type HeliAnchors,
  type Ps2HelicopterInstance,
} from './ps2HelicopterModel';
import {
  applyTiedHandsPose,
  buildWristZipTieProp,
  evaluateEliasStruggle,
  updateWristZipTieProp,
  type WristZipTieRig,
} from './struggleAnimation';
import type { ExtractionSpawnVariant } from './types';
import act1DropSceneJson from '../director/scenes/act1_scene1_drop.scene.json';
import { directorSceneToCinematicDef } from '../director/sceneSerializer';
import type { DirectorScene } from '../director/types';

export interface CutsceneShot {
  px: number;
  py: number;
  pz: number;
  target: 'cabin' | 'heli' | 'elias';
  tx?: number;
  ty?: number;
  tz?: number;
  fovOffset?: number;
  shake?: number;
}

export interface CinematicShotDef extends CutsceneShot {
  start: number;
  end: number;
  driftX?: number;
  driftZ?: number;
  pushZ?: number;
}

export type ShotSpec = CinematicShotDef;

export interface CinematicSubtitleDef {
  start: number;
  end: number;
  speaker?: string;
  text: string;
}

export interface CinematicTitleCardDef {
  start: number;
  end: number;
  eyebrow: string;
  title: string;
  subtitle: string;
}

export interface CinematicMissionStampDef {
  start: number;
  end: number;
  header: string;
  lines: [string, string, string];
}

export interface CinematicWeatherKey {
  t: number;
  timeOfDay: number;
  cloudFullness: number;
  rainIntensity: number;
}

export interface CinematicAudioCue {
  t: number;
  type:
    | 'radio_squelch'
    | 'deck_impact'
    | 'pack_thud'
    | 'cabin_hit'
    | 'muffled_grunt'
    | 'sack_scrape'
    | 'zip_tie_snap';
}

export interface CinematicRagdollTrack {
  startTime: number;
  endTime: number;
  /** Optional post-landing walk-out after recovery before handover */
  walkEndTime?: number;
  config: RagdollDropConfig;
}

export interface CinematicSceneDef {
  id: string;
  duration: number;
  cabinEndTime: number;
  heliExitTime: number;
  sackOffTime: number;
  hasHeli?: boolean;
  initialYaw?: number;
  dropOrigin: { x: number; y: number; z: number };
  packStart: { x: number; y: number; z: number };
  packEnd: { x: number; y: number; z: number };
  packWindow: { start: number; duration: number };
  ragdollDrop?: CinematicRagdollTrack;
  shots: CinematicShotDef[];
  lookKeys: number[][];
  heliKeys: number[][];
  timeScaleKeys: number[][];
  weatherKeys: CinematicWeatherKey[];
  subtitles: CinematicSubtitleDef[];
  titleCards: CinematicTitleCardDef[];
  missionStamps: CinematicMissionStampDef[];
  audioCues: CinematicAudioCue[];
}

export interface CutsceneFrame {
  sceneId: string;
  t: number;
  timeScale: number;
  yaw: number;
  pitch: number;
  roll: number;
  fovOffset: number;
  fov: number;
  fade: number;
  bars: number;
  hands: boolean;
  walk: boolean;
  sack: boolean;
  speaker: string;
  sub: string;
  subA: number;
  subElapsed: number;
  subDuration: number;
  titleA: number;
  titleEyebrow: string;
  titleMain: string;
  titleSub: string;
  missionA: number;
  missionHeader: string;
  missionLines: [string, string, string];
  shot: CutsceneShot | null;
  cameraPos: { x: number; y: number; z: number };
  ragdoll: RagdollSample | null;
  weather: {
    timeOfDay: number;
    cloudFullness: number;
    rainIntensity: number;
    lightningFlash?: number;
  };
  heli: {
    visible: boolean;
    x: number;
    y: number;
    z: number;
    yaw: number;
    roll: number;
    pitch: number;
  };
  pack: {
    visible: boolean;
    x: number;
    y: number;
    z: number;
    spin: number;
  };
}

export interface CutsceneHumanRig {
  group: THREE.Group;
  skinnedRig: HumanoidRigHandles;
  anim: HumanoidAnimationController;
  hips: THREE.Bone;
  chestGroup: THREE.Bone;
  headGroup: THREE.Bone;
  leftArm: THREE.Bone;
  leftForearm: THREE.Bone;
  rightArm: THREE.Bone;
  rightForearm: THREE.Bone;
  leftLeg: THREE.Bone;
  leftKnee: THREE.Bone;
  rightLeg: THREE.Bone;
  rightKnee: THREE.Bone;
}

export interface CutscenePropsRig {
  root: THREE.Group;
  heli: THREE.Group;
  proceduralExterior: THREE.Group;
  cabin: THREE.Group;
  proceduralCabinShell: THREE.Group;
  crewGroup: THREE.Group;
  ps2HeliRig: Ps2HelicopterInstance | null;
  heliAnchors: HeliAnchors;
  door: THREE.Mesh;
  doorTrackGroup: THREE.Group;
  doorTrackTop: THREE.Mesh;
  doorTrackBot: THREE.Mesh;
  doorLight: THREE.PointLight;
  cabinLight: THREE.PointLight;
  cockpitGlow: THREE.PointLight;
  cabinFrontFill: THREE.PointLight;
  domeRed: THREE.PointLight;
  extFill: THREE.PointLight;
  rotor: THREE.Group;
  tailRotor: THREE.Group;
  searchBeam: THREE.Mesh;
  searchSpot: THREE.SpotLight;
  searchLens: THREE.Mesh;
  navPortMesh: THREE.Mesh;
  navStarboardMesh: THREE.Mesh;
  navPortLight: THREE.PointLight;
  navStarboardLight: THREE.PointLight;
  tailStrobeMesh: THREE.Mesh;
  washRing: THREE.Mesh;
  washMat: THREE.MeshBasicMaterial;
  doorWindGroup: THREE.Group;
  doorWindStreaks: THREE.Mesh[];
  doorWindMat: THREE.MeshBasicMaterial;
  strobeMat: THREE.MeshBasicMaterial;
  tailStrobeMat: THREE.MeshBasicMaterial;
  elias: THREE.Group;
  guardL: THREE.Group;
  guardR: THREE.Group;
  eliasRig: CutsceneHumanRig;
  dropEliasRig: CutsceneHumanRig;
  guardLRig: CutsceneHumanRig;
  guardRRig: CutsceneHumanRig;
  pilotRig: CutsceneHumanRig;
  sack: THREE.Mesh;
  cabinSack: THREE.Mesh;
  dropSack: THREE.Mesh;
  fallenSack: THREE.Mesh;
  cabinZipTie: WristZipTieRig;
  dropZipTie: WristZipTieRig;
  pack: THREE.Group;
  look: THREE.Vector3;
  hide: () => void;
  disposables: { dispose: () => void }[];
}

export const DROP_PLATFORM_Y = 15.0;
export const HELI_CABIN_END_TIME = 4.4;
export const HELI_EXIT_TIME = 56.0;
export const SACK_OFF_TIME = 56.0;
export const CUTSCENE_TOTAL_DURATION = 79.5;
export const ELIAS_DROP_POS = { x: 2.65, y: DROP_PLATFORM_Y, z: 12.5 };

export const ACT1_SCENE1_DROP: CinematicSceneDef = directorSceneToCinematicDef(
  act1DropSceneJson as unknown as DirectorScene,
);

// Short skippable CoD-style insertion intros for Runner Extraction Mode (6.8s)
export const EXTRACTION_HELI_INTRO: CinematicSceneDef = {
  id: 'extraction_heli_intro',
  duration: 6.8,
  cabinEndTime: 0.0,
  heliExitTime: 4.1,
  sackOffTime: 4.1,
  hasHeli: true,
  initialYaw: 0,
  dropOrigin: ELIAS_DROP_POS,
  packStart: { x: 2.52, y: DROP_PLATFORM_Y + 3.4, z: 12.8 },
  packEnd: { x: 1.55, y: DROP_PLATFORM_Y + 0.15, z: 11.8 },
  packWindow: { start: 2.35, duration: 0.9 },
  ragdollDrop: {
    startTime: 0.35,
    endTime: 4.1,
    config: {
      startPos: { x: 2.52, y: DROP_PLATFORM_Y + 3.45, z: 13.0 },
      startVel: { x: 1.65, y: -0.75, z: -0.6 },
      targetLandPos: ELIAS_DROP_POS,
      groundY: DROP_PLATFORM_Y,
      duration: 3.75,
      recoveryStartLocal: 1.95,
      finalYaw: Math.PI,
      seed: 4.1,
    },
  },
  shots: [
    {
      start: 0.0,
      end: 1.25,
      px: 7.4,
      py: DROP_PLATFORM_Y + 4.9,
      pz: 18.4,
      driftX: -0.22,
      driftZ: -0.25,
      target: 'elias',
      fovOffset: -3,
      shake: 0.014,
    },
    {
      start: 1.25,
      end: 3.2,
      px: 5.5,
      py: DROP_PLATFORM_Y + 2.2,
      pz: 15.8,
      driftX: -0.06,
      driftZ: -0.08,
      target: 'elias',
      fovOffset: -4,
      shake: 0.016,
    },
    {
      start: 3.2,
      end: 4.1,
      px: 4.0,
      py: DROP_PLATFORM_Y + 1.4,
      pz: 14.0,
      target: 'heli',
      fovOffset: -1,
      shake: 0.012,
    },
  ],
  lookKeys: [
    [0.0, 0.0, -0.22, 0.0, -3.0, 0.25],
    [0.35, 0.0, -0.2, 0.0, -3.0, 0.0],
    [4.1, 0.0, -0.28, 0.04, -4.0, 0.0],
    [5.2, 0.0, -0.08, 0.0, -1.0, 0.0],
    [6.8, 0.0, 0.0, 0.0, 0.0, 0.0],
  ],
  heliKeys: [
    [0.0, 1.15, DROP_PLATFORM_Y + 4.2, 13.6, 0.0, 0.05, 0.02],
    [0.85, 1.15, DROP_PLATFORM_Y + 4.0, 12.6, 0.0, 0.05, 0.0],
    [2.8, 1.15, DROP_PLATFORM_Y + 4.2, 12.6, 0.0, 0.04, 0.0],
    [4.1, -9.5, DROP_PLATFORM_Y + 13.5, -16.0, 0.65, 0.25, -0.08],
    [6.8, -24.0, DROP_PLATFORM_Y + 26.0, -36.0, 1.1, 0.35, -0.1],
  ],
  timeScaleKeys: [
    [0.0, 1.0],
    [0.65, 0.68],
    [1.45, 0.72],
    [1.95, 1.0],
    [6.8, 1.0],
  ],
  weatherKeys: [
    { t: 0.0, timeOfDay: 4.96, cloudFullness: 0.54, rainIntensity: 0.04 },
    { t: 6.8, timeOfDay: 5.0, cloudFullness: 0.48, rainIntensity: 0.02 },
  ],
  subtitles: [
    {
      start: 0.15,
      end: 6.1,
      speaker: 'DISPATCH',
      text: '“Hot drop confirmed. Twenty minutes to detonation — hit five grand and make evac.”',
    },
  ],
  titleCards: [],
  missionStamps: [],
  audioCues: [
    { t: 0.15, type: 'radio_squelch' },
    { t: 1.25, type: 'deck_impact' },
    { t: 3.1, type: 'pack_thud' },
  ],
};

export const EXTRACTION_TRUCK_INTRO: CinematicSceneDef = {
  id: 'extraction_truck_intro',
  duration: 6.8,
  cabinEndTime: 0.0,
  heliExitTime: 4.1,
  sackOffTime: 4.1,
  hasHeli: false,
  initialYaw: 0.15,
  dropOrigin: { x: -3.2, y: 0.0, z: 10.6 },
  packStart: { x: -3.2, y: 1.15, z: 11.4 },
  packEnd: { x: -3.2, y: 1.15, z: 11.4 },
  packWindow: { start: 99, duration: 1 },
  ragdollDrop: {
    startTime: 0.1,
    endTime: 4.1,
    config: {
      // Hop off rotated armored truck open rear tailgate (z=11.30) onto wet courtyard asphalt
      startPos: { x: -3.2, y: 1.05, z: 11.28 },
      startVel: { x: -0.1, y: 0.9, z: -1.45 },
      targetLandPos: { x: -3.2, y: 0.0, z: 10.6 },
      groundY: 0.0,
      duration: 4.0,
      recoveryStartLocal: 1.35,
      finalYaw: 0.15,
      seed: 6.4,
    },
  },
  shots: [
    {
      start: 0.0,
      end: 4.1,
      px: -0.25,
      py: 1.65,
      pz: 7.1,
      driftX: -0.12,
      driftZ: 0.08,
      target: 'elias',
      fovOffset: -4,
      shake: 0.008,
    },
  ],
  lookKeys: [
    [0.0, 0.15, -0.18, 0.0, -3.0, 0.25],
    [0.35, 0.15, -0.16, 0.0, -3.0, 0.0],
    [4.1, 0.15, -0.14, 0.02, -3.0, 0.0],
    [5.2, 0.15, -0.05, 0.0, -1.0, 0.0],
    [6.8, 0.15, 0.0, 0.0, 0.0, 0.0],
  ],
  heliKeys: [
    [0.0, -40, 60, 60, 0, 0, 0],
    [6.8, -40, 60, 60, 0, 0, 0],
  ],
  timeScaleKeys: [
    [0.0, 1.0],
    [6.8, 1.0],
  ],
  weatherKeys: [
    { t: 0.0, timeOfDay: 4.96, cloudFullness: 0.54, rainIntensity: 0.04 },
    { t: 6.8, timeOfDay: 5.0, cloudFullness: 0.48, rainIntensity: 0.02 },
  ],
  subtitles: [
    {
      start: 0.15,
      end: 6.1,
      speaker: 'DISPATCH',
      text: '“Tailgate is down. Twenty minutes until strike — fill your pack and get out.”',
    },
  ],
  titleCards: [],
  missionStamps: [],
  audioCues: [
    { t: 0.15, type: 'radio_squelch' },
    { t: 1.05, type: 'deck_impact' },
  ],
};

export function createExtractionIntroScene(
  variant: ExtractionSpawnVariant,
): CinematicSceneDef {
  return variant === 'heli_drop' ? EXTRACTION_HELI_INTRO : EXTRACTION_TRUCK_INTRO;
}

// Backwards-compatible exports for existing callers/tests
export const HELI_KEYS = ACT1_SCENE1_DROP.heliKeys;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep01 = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};

function bellFade(t: number, start: number, end: number): number {
  const inDur = start <= 0.05 ? 0.18 : 0.6;
  return clamp01((t - start) / inDur) * (1 - clamp01((t - (end - 0.6)) / 0.6));
}

function subtitleContainerFade(t: number, start: number, end: number): number {
  const span = Math.max(0.2, end - start);
  const inDur = Math.min(0.16, span * 0.25);
  const outDur = Math.min(0.42, span * 0.3);
  return clamp01((t - start) / inDur) * (1 - clamp01((t - (end - outDur)) / outDur));
}

export interface SubtitleWordState {
  word: string;
  trailingSpace: string;
  startTime: number;
  reveal: number;
  justSpoken: number;
}

/**
 * Computes natural, conversational word-by-word reveal states for a spoken subtitle.
 * Paces words by syllable/letter length and adds realistic pauses at commas, dashes,
 * ellipses, and sentence-ending punctuation while keeping a clear reading hold at the end.
 */
export function computeSubtitleWords(
  text: string,
  elapsed: number,
  duration: number,
): SubtitleWordState[] {
  const tokens: { word: string; trailingSpace: string }[] = [];
  const regex = /(\S+)(\s*)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    tokens.push({ word: match[1], trailingSpace: match[2] });
  }
  if (tokens.length === 0) return [];

  const safeDur = Math.max(0.2, duration);
  const steps: { start: number; dur: number }[] = [];
  let cursor = 0.06;

  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i].word;
    const clean = w.replace(/[^a-zA-Z0-9]/g, '');
    const isLast = i === tokens.length - 1;

    // Hesitation pause when a line begins with "..."
    if (i === 0 && /^\W*\.\.\./.test(w)) {
      cursor += 0.26;
    }

    const baseSpeak =
      clean.length === 0
        ? 0.09
        : (0.145 + Math.min(clean.length, 11) * 0.028) *
          (clean.length <= 2 ? 0.82 : 1.0);

    let pauseAfter = 0;
    if (!isLast) {
      if (/\.\.\./.test(w)) pauseAfter = 0.36;
      else if (/[.?!][”"']*$/.test(w)) pauseAfter = 0.34;
      else if (/[,;:][”"']*$/.test(w)) pauseAfter = 0.2;
      else if (/—[”"']*$/.test(w)) pauseAfter = 0.24;
    }

    steps.push({ start: cursor, dur: baseSpeak });
    cursor += baseSpeak + pauseAfter;
  }

  const rawEnd = cursor;
  const minHold = Math.min(0.95, safeDur * 0.32);
  const maxSpeakWindow = Math.max(0.25, safeDur - minHold);
  const scale = rawEnd > maxSpeakWindow ? maxSpeakWindow / rawEnd : 1.0;

  return tokens.map((tok, i) => {
    const startTime = steps[i].start * scale;
    const fadeIn = Math.max(0.11, Math.min(0.17, steps[i].dur * scale * 0.72));
    const dt = elapsed - startTime;
    const reveal = smoothstep01(clamp01(dt / fadeIn));
    const justSpoken =
      dt >= 0 && dt <= 0.26 ? 1 - smoothstep01(clamp01(dt / 0.26)) : 0;
    return {
      word: tok.word,
      trailingSpace: tok.trailingSpace,
      startTime,
      reveal,
      justSpoken,
    };
  });
}

function sampleKeys(keys: number[][], t: number, dim: number): number[] {
  let idx = 0;
  while (idx < keys.length - 2 && t > keys[idx + 1][0]) idx++;
  const a = keys[idx];
  const b = keys[idx + 1];
  const u = smoothstep01(clamp01((t - a[0]) / Math.max(0.001, b[0] - a[0])));
  return Array.from({ length: dim }, (_, j) => a[j + 1] + (b[j + 1] - a[j + 1]) * u);
}

function sampleWeatherKeys(
  keys: CinematicWeatherKey[],
  t: number,
): { timeOfDay: number; cloudFullness: number; rainIntensity: number } {
  if (keys.length === 0) {
    return { timeOfDay: 5.0, cloudFullness: 0.45, rainIntensity: 0 };
  }
  let idx = 0;
  while (idx < keys.length - 2 && t > keys[idx + 1].t) idx++;
  const a = keys[idx];
  const b = keys[Math.min(keys.length - 1, idx + 1)];
  const u =
    a === b ? 0 : smoothstep01(clamp01((t - a.t) / Math.max(0.001, b.t - a.t)));
  return {
    timeOfDay: a.timeOfDay + (b.timeOfDay - a.timeOfDay) * u,
    cloudFullness: a.cloudFullness + (b.cloudFullness - a.cloudFullness) * u,
    rainIntensity: a.rainIntensity + (b.rainIntensity - a.rainIntensity) * u,
  };
}

class RotorAudioEngine {
  private ctx: AudioContext | null = null;
  private lfo: OscillatorNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  private turbine: OscillatorNode | null = null;
  private synthRotorGain: GainNode | null = null;
  private realHeliSrc: AudioBufferSourceNode | null = null;
  private realHeliGain: GainNode | null = null;
  private lp: BiquadFilterNode | null = null;
  private rotorGain: GainNode | null = null;
  private radioBus: GainNode | null = null;
  private radioFilter: BiquadFilterNode | null = null;
  private activeRadioSrc: AudioBufferSourceNode | null = null;
  private masterGain: GainNode | null = null;
  private audioBank: DecodedCutsceneAudioBank | null = null;
  private lastRadioClipIdx = -1;
  private radioClipEndMs = 0;
  private nextAmbientRadioAt = 3.2;
  private muted = false;
  private masterVol = 0.78;
  private triggeredCueIdx = new Set<number>();

  private startRealHelicopterSource(): void {
    const ctx = this.ctx;
    const bank = this.audioBank;
    const realHeliGain = this.realHeliGain;
    if (!ctx || !bank?.helicopterLoop || !realHeliGain || this.realHeliSrc) {
      return;
    }
    try {
      const node = ctx.createBufferSource();
      node.buffer = bank.helicopterLoop;
      node.loop = true;
      node.connect(realHeliGain);
      node.start(ctx.currentTime + 0.01);
      this.realHeliSrc = node;

      const now = ctx.currentTime;
      realHeliGain.gain.setTargetAtTime(0.85, now, 0.25);
      this.synthRotorGain?.gain.setTargetAtTime(0.14, now, 0.25);
    } catch {
      // Ignore if context already closed
    }
  }

  public start(muted: boolean, masterVol: number): void {
    this.stop();
    this.muted = muted;
    this.masterVol = masterVol;
    this.triggeredCueIdx.clear();
    this.lastRadioClipIdx = -1;
    this.radioClipEndMs = 0;
    this.nextAmbientRadioAt = 3.2;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      ctx.resume().catch(() => {});
      this.ctx = ctx;

      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 460;

      const bladeGain = ctx.createGain();
      bladeGain.gain.value = 0.5;

      const lfo = ctx.createOscillator();
      lfo.type = 'sawtooth';
      lfo.frequency.value = 13;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.45;
      lfo.connect(lfoDepth);
      lfoDepth.connect(bladeGain.gain);

      const turbine = ctx.createOscillator();
      turbine.frequency.value = 46;
      const tGain = ctx.createGain();
      tGain.gain.value = 0.3;
      turbine.connect(tGain);

      const synthRotorGain = ctx.createGain();
      synthRotorGain.gain.value = 0.88;

      const realHeliGain = ctx.createGain();
      realHeliGain.gain.value = 0;

      const rotorGain = ctx.createGain();
      rotorGain.gain.value = 0;

      const radioFilter = ctx.createBiquadFilter();
      radioFilter.type = 'bandpass';
      radioFilter.frequency.value = 1650;
      radioFilter.Q.value = 0.45;

      const radioBus = ctx.createGain();
      radioBus.gain.value = 0.48;

      const master = ctx.createGain();
      master.gain.value = muted ? 0 : Math.min(0.78, masterVol * 0.82);

      // Both real helicopter loop and synth rotor flow through the cabin-door lowpass filter
      src.connect(bladeGain);
      bladeGain.connect(synthRotorGain);
      tGain.connect(synthRotorGain);
      synthRotorGain.connect(lp);
      realHeliGain.connect(lp);
      lp.connect(rotorGain);

      radioFilter.connect(radioBus);
      radioBus.connect(master);
      rotorGain.connect(master);
      master.connect(ctx.destination);

      src.start();
      lfo.start();
      turbine.start();

      this.src = src;
      this.lfo = lfo;
      this.turbine = turbine;
      this.synthRotorGain = synthRotorGain;
      this.realHeliGain = realHeliGain;
      this.lp = lp;
      this.rotorGain = rotorGain;
      this.radioFilter = radioFilter;
      this.radioBus = radioBus;
      this.masterGain = master;

      this.audioBank = ensureCutsceneAudioAssets(ctx, (bank) => {
        if (this.ctx === ctx && bank.helicopterLoop) {
          this.startRealHelicopterSource();
        }
      });
      if (this.audioBank.helicopterLoop) {
        this.startRealHelicopterSource();
      }
    } catch {
      // Ignore WebAudio blocks
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : Math.min(0.78, this.masterVol * 0.82),
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public setMasterVolume(vol: number): void {
    this.masterVol = vol;
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(
        Math.min(0.78, vol * 0.82),
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  private playSlicedRadioTransmission(volumeScale = 1.0): boolean {
    const ctx = this.ctx;
    const bank = this.audioBank;
    const radioFilter = this.radioFilter;
    if (!ctx || !bank || !radioFilter || this.muted) return false;

    const ready = bank.radioClips.filter((b): b is AudioBuffer => Boolean(b));
    if (ready.length === 0) return false;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs < this.radioClipEndMs - 200) return true;

    const nextIdx = pickNextRadioClipIndex(
      this.lastRadioClipIdx,
      bank.radioClips.length,
      Math.floor(nowMs / 137) + 1,
    );
    const clipBuf = bank.radioClips[nextIdx] ?? ready[0];
    if (!clipBuf) return false;

    this.lastRadioClipIdx = nextIdx;
    try {
      this.activeRadioSrc?.stop();
    } catch {
      // Ignore
    }

    try {
      const node = ctx.createBufferSource();
      node.buffer = clipBuf;
      const trimGain = ctx.createGain();
      trimGain.gain.value = volumeScale;
      node.connect(trimGain);
      trimGain.connect(radioFilter);
      node.onended = () => {
        if (this.activeRadioSrc === node) {
          this.activeRadioSrc = null;
        }
        try {
          node.disconnect();
          trimGain.disconnect();
        } catch {
          // Ignore
        }
      };
      node.start(ctx.currentTime + 0.055);
      this.activeRadioSrc = node;
      this.radioClipEndMs = nowMs + clipBuf.duration * 1000;
      return true;
    } catch {
      return false;
    }
  }

  private playRadioSquelch(withTransmission = true): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1480, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.065);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.08);
      if (withTransmission) {
        this.playSlicedRadioTransmission(0.92);
      }
    } catch {
      // Ignore
    }
  }

  private playDeckImpact(heavy: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(heavy ? 115 : 150, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 34 : 48, now + 0.22);
      gain.gain.setValueAtTime(heavy ? 0.45 : 0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.27);
    } catch {
      // Ignore
    }
  }

  private playMuffledGrunt(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const lpf = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(102, now + 0.24);
      lpf.type = 'lowpass';
      lpf.frequency.value = 340; // burlap sack muffling
      lpf.Q.value = 2.4;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(lpf);
      lpf.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.29);
    } catch {
      // Ignore
    }
  }

  private playSackScrape(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.42);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * (0.4 + 0.6 * Math.sin((i / len) * Math.PI));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100, now);
      bp.frequency.linearRampToValueAtTime(1750, now + 0.35);
      bp.Q.value = 1.6;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.41);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
    } catch {
      // Ignore
    }
  }

  private playZipTieSnap(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      // Sharp plastic ratchet ticks leading into final break crack
      for (let k = 0; k < 3; k++) {
        const tickAt = now + k * 0.032;
        const clickOsc = this.ctx.createOscillator();
        const clickGain = this.ctx.createGain();
        clickOsc.type = 'square';
        clickOsc.frequency.setValueAtTime(1600 + k * 240, tickAt);
        clickGain.gain.setValueAtTime(0.11, tickAt);
        clickGain.gain.exponentialRampToValueAtTime(0.001, tickAt + 0.018);
        clickOsc.connect(clickGain);
        clickGain.connect(this.masterGain);
        clickOsc.start(tickAt);
        clickOsc.stop(tickAt + 0.02);
      }
      const snapAt = now + 0.11;
      const snapLen = Math.floor(this.ctx.sampleRate * 0.11);
      const buf = this.ctx.createBuffer(1, snapLen, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < snapLen; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp((-i / snapLen) * 8);
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1850;
      const snapGain = this.ctx.createGain();
      snapGain.gain.setValueAtTime(0.55, snapAt);
      snapGain.gain.exponentialRampToValueAtTime(0.001, snapAt + 0.1);
      noise.connect(hp);
      hp.connect(snapGain);
      snapGain.connect(this.masterGain);
      noise.start(snapAt);
    } catch {
      // Ignore
    }
  }

  public update(
    t: number,
    frame: CutsceneFrame,
    sceneDef: CinematicSceneDef,
  ): void {
    if (!this.ctx || !this.rotorGain || !this.lp || !this.lfo) return;

    sceneDef.audioCues.forEach((cue, idx) => {
      if (t >= cue.t && !this.triggeredCueIdx.has(idx)) {
        this.triggeredCueIdx.add(idx);
        if (cue.type === 'radio_squelch') this.playRadioSquelch(true);
        else if (cue.type === 'cabin_hit') this.playDeckImpact(false);
        else if (cue.type === 'deck_impact') this.playDeckImpact(true);
        else if (cue.type === 'pack_thud') this.playDeckImpact(false);
        else if (cue.type === 'muffled_grunt') this.playMuffledGrunt();
        else if (cue.type === 'sack_scrape') this.playSackScrape();
        else if (cue.type === 'zip_tie_snap') this.playZipTieSnap();
      }
    });

    const hasHeli = sceneDef.hasHeli !== false;
    const h = frame.heli;
    const dist = Math.hypot(
      frame.cameraPos.x - h.x,
      frame.cameraPos.y - h.y,
      frame.cameraPos.z - h.z,
    );
    const inCabin =
      t < sceneDef.cabinEndTime || frame.shot?.target === 'cabin';
    const isCockpitShot =
      frame.shot?.target === 'cabin' && (frame.shot?.tz ?? 0) < -1.2;
    const doorOpen = sceneDef.id === 'act1_scene1_drop' ? clamp01((t - 38.6) / 0.55) : 1;
    const subActive = Boolean(frame.sub && frame.subA > 0.12);

    const mix = computeHelicopterMixEnvelope({
      hasHeli,
      t,
      cabinEndTime: sceneDef.cabinEndTime,
      heliExitTime: sceneDef.heliExitTime,
      doorOpen,
      inCabin,
      isCockpitShot,
      distFromCamera: dist,
      subActive,
      timeScale: frame.timeScale,
    });

    const now = this.ctx.currentTime;
    this.lfo.frequency.value = (13 - 4 * clamp01((t - 20) / 12)) * frame.timeScale;
    this.rotorGain.gain.setTargetAtTime(mix.rotorGain, now, 0.08);
    this.lp.frequency.setTargetAtTime(mix.lowpassHz, now, 0.1);
    if (this.realHeliSrc) {
      this.realHeliSrc.playbackRate.setTargetAtTime(mix.playbackRate, now, 0.12);
      // Keep real helicopter bed dominant once decoded
      this.synthRotorGain?.gain.setTargetAtTime(0.12, now, 0.25);
    }
    this.radioBus?.gain.setTargetAtTime(mix.radioGain, now, 0.09);

    // Subtle non-repetitive tactical radio chatter during quiet cabin/cockpit gaps
    if (
      hasHeli &&
      !this.muted &&
      inCabin &&
      !subActive &&
      t >= this.nextAmbientRadioAt &&
      t < sceneDef.heliExitTime - 4
    ) {
      this.nextAmbientRadioAt = t + 9.2;
      this.playSlicedRadioTransmission(0.55);
    }
  }

  public stop(): void {
    try {
      this.src?.stop();
      this.lfo?.stop();
      this.turbine?.stop();
      this.realHeliSrc?.stop();
      this.activeRadioSrc?.stop();
    } catch {
      // Already stopped
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.src = null;
      this.lfo = null;
      this.turbine = null;
      this.synthRotorGain = null;
      this.realHeliSrc = null;
      this.realHeliGain = null;
      this.lp = null;
      this.rotorGain = null;
      this.radioBus = null;
      this.radioFilter = null;
      this.activeRadioSrc = null;
      this.masterGain = null;
      this.audioBank = null;
    }
  }
}

/**
 * Reusable Call-of-Duty-style data-driven campaign director.
 * Supports multi-camera cuts, slow-mo timeScale keyframes, weather/time-of-day tracks,
 * speaker subtitles, title cards, mission stamps, audio cues, skip(), and replay().
 */
export class CinematicDirector {
  public sceneDef: CinematicSceneDef;
  public active = false;
  public t = 0;
  public needsPlace = false;
  public rotorAudio = new RotorAudioEngine();
  public frame: CutsceneFrame;
  private ragdollTimeline: RagdollDropTimeline | null = null;
  private lastMuted = false;
  private lastMasterVol = 0.78;

  constructor(sceneDef: CinematicSceneDef = ACT1_SCENE1_DROP) {
    this.sceneDef = sceneDef;
    this.ragdollTimeline = sceneDef.ragdollDrop
      ? simulateRagdollDrop(sceneDef.ragdollDrop.config)
      : null;
    this.frame = this.sample(0, 60);
  }

  public setScene(sceneDef: CinematicSceneDef): void {
    this.sceneDef = sceneDef;
    this.ragdollTimeline = sceneDef.ragdollDrop
      ? simulateRagdollDrop(sceneDef.ragdollDrop.config)
      : null;
  }

  public start(muted: boolean, masterVol: number, sceneDef?: CinematicSceneDef): void {
    if (sceneDef) {
      this.setScene(sceneDef);
    }
    this.lastMuted = muted;
    this.lastMasterVol = masterVol;
    this.t = 0;
    this.active = true;
    this.needsPlace = true;
    this.frame = this.sample(0, 60);
    this.rotorAudio.start(muted, masterVol);
  }

  public replay(): void {
    this.start(this.lastMuted, this.lastMasterVol);
  }

  public skip(): void {
    this.active = false;
    this.needsPlace = false;
    this.rotorAudio.stop();
  }

  public sample(t: number, baseFov = 60): CutsceneFrame {
    const def = this.sceneDef;
    const clampedT = Math.max(0, Math.min(def.duration, t));
    const look = sampleKeys(def.lookKeys, clampedT, 5);
    const tsArr = sampleKeys(def.timeScaleKeys, clampedT, 1);
    const timeScale = tsArr[0] ?? 1.0;
    const hasCabin = def.cabinEndTime > 0.01;
    const hasHeli = def.hasHeli !== false;

    const inHeliOrExt =
      clampedT >= def.cabinEndTime && clampedT < def.heliExitTime;
    const fade = hasCabin
      ? clampedT < 0.4
        ? 0.96 - 0.16 * (clampedT / 0.4)
        : clampedT < 4.2
          ? 0.8
          : clampedT < 5.0
            ? 0.8 * (1 - smoothstep01((clampedT - 4.2) / 0.8))
            : inHeliOrExt
              ? 0
              : look[4]
      : look[4];

    const h = sampleKeys(def.heliKeys, clampedT, 6);
    const activeShotDef = inHeliOrExt
      ? def.shots.find((s) => clampedT >= s.start && clampedT < s.end) ??
        def.shots[def.shots.length - 1] ??
        null
      : null;

    let shot: CutsceneShot | null = null;
    let fovOffset = look[3];

    if (activeShotDef) {
      const localDt = clampedT - activeShotDef.start;
      const shakeAmp = activeShotDef.shake ?? 0;
      const shakeOffsetX = Math.sin(clampedT * 19.3) * shakeAmp;
      const shakeOffsetY = Math.cos(clampedT * 23.7) * shakeAmp * 0.7;
      shot = {
        px: activeShotDef.px + (activeShotDef.driftX ?? 0) * localDt + shakeOffsetX,
        py: activeShotDef.py + shakeOffsetY,
        pz:
          activeShotDef.pz +
          (activeShotDef.pushZ ?? 0) * localDt +
          (activeShotDef.driftZ ?? 0) * localDt,
        target: activeShotDef.target,
        tx: activeShotDef.tx,
        ty: activeShotDef.ty,
        tz: activeShotDef.tz,
        fovOffset: activeShotDef.fovOffset,
        shake: activeShotDef.shake,
      };
      if (activeShotDef.fovOffset !== undefined) {
        fovOffset = activeShotDef.fovOffset;
      }
    }

    // Wakeup first-person walk steps Elias subtly forward toward platform lip (or forward from spawn)
    const walkStart = def.sackOffTime + (hasCabin ? 1.2 : 0.1);
    const walkSpan = hasCabin ? 13.0 : Math.max(0.8, def.duration - walkStart);
    const walkProgress = clamp01((clampedT - walkStart) / walkSpan);
    const walkScale = hasCabin ? 1.0 : 0.35;
    const initYaw = def.initialYaw ?? 0;
    const fpX = def.dropOrigin.x - Math.sin(initYaw) * walkProgress * 0.72 * walkScale - (hasCabin ? walkProgress * 0.42 : 0);
    const fpZ = def.dropOrigin.z - Math.cos(initYaw) * walkProgress * 0.72 * walkScale;
    const fpY = def.dropOrigin.y + 1.58;

    const cameraPos = shot
      ? shot.target === 'cabin'
        ? { x: h[0] + shot.px, y: h[1] + shot.py, z: h[2] + shot.pz }
        : { x: shot.px, y: shot.py, z: shot.pz }
      : { x: fpX, y: fpY, z: fpZ };

    // Sample ragdoll simulation when active
    let ragdoll: RagdollSample | null = null;
    if (
      this.ragdollTimeline &&
      def.ragdollDrop &&
      clampedT >= def.ragdollDrop.startTime &&
      clampedT < def.ragdollDrop.endTime
    ) {
      ragdoll = this.ragdollTimeline.sampleAt(clampedT - def.ragdollDrop.startTime);
    }

    // Ballistic gravity drop + small bounce for backpack from open helicopter bay
    const packProgress = clamp01(
      (clampedT - def.packWindow.start) / Math.max(0.1, def.packWindow.duration),
    );
    const dropFrac = Math.min(1, packProgress / 0.84);
    const gravityFrac = dropFrac * dropFrac;
    const bounceOffset =
      packProgress > 0.84
        ? Math.sin(((packProgress - 0.84) / 0.16) * Math.PI) * 0.16
        : 0;
    const packY =
      def.packStart.y +
      (def.packEnd.y - def.packStart.y) * gravityFrac +
      Math.sin(dropFrac * Math.PI) * 0.22 +
      bounceOffset;

    const barsFadeOutStart = Math.max(def.duration * 0.6, def.duration - (hasCabin ? 2.6 : 1.1));
    const bars =
      smoothstep01(clamp01(clampedT / (hasCabin ? 1.2 : 0.35))) *
      (1 - smoothstep01(clamp01((clampedT - barsFadeOutStart) / (hasCabin ? 2.5 : 1.0))));

    const activeTitle = def.titleCards.find(
      (tc) => clampedT >= tc.start && clampedT <= tc.end,
    );
    const activeStamp = def.missionStamps.find(
      (ms) => clampedT >= ms.start && clampedT <= ms.end,
    );
    const activeSub = def.subtitles.find(
      (sb) => clampedT >= sb.start && clampedT <= sb.end,
    );
    const weather = sampleWeatherKeys(def.weatherKeys, clampedT);

    const ragStart = def.ragdollDrop?.startTime ?? 39.45;
    return {
      sceneId: def.id,
      t: clampedT,
      timeScale,
      yaw: look[0],
      pitch: look[1],
      roll: look[2],
      fovOffset,
      fov: baseFov + fovOffset,
      fade: clamp01(fade),
      bars,
      hands: clampedT >= def.sackOffTime,
      walk: clampedT >= ragStart && clampedT <= ragStart + 1.9,
      sack: hasCabin && clampedT < Math.max(0, def.sackOffTime - 1.45),
      speaker: activeSub?.speaker ?? '',
      sub: activeSub ? activeSub.text : '',
      subA: activeSub ? subtitleContainerFade(clampedT, activeSub.start, activeSub.end) : 0,
      subElapsed: activeSub ? Math.max(0, clampedT - activeSub.start) : 0,
      subDuration: activeSub ? Math.max(0.2, activeSub.end - activeSub.start) : 0,
      titleA: activeTitle
        ? bellFade(clampedT, activeTitle.start, activeTitle.end)
        : 0,
      titleEyebrow: activeTitle?.eyebrow ?? 'ACT 1',
      titleMain: activeTitle?.title ?? 'THE DROP',
      titleSub: activeTitle?.subtitle ?? '',
      missionA: activeStamp
        ? bellFade(clampedT, activeStamp.start, activeStamp.end)
        : 0,
      missionHeader: activeStamp?.header ?? '',
      missionLines: activeStamp?.lines ?? ['', '', ''],
      shot,
      cameraPos,
      ragdoll,
      weather,
      heli: {
        visible: hasHeli && clampedT < def.heliExitTime + 0.4,
        x: h[0],
        y: h[1],
        z: h[2],
        yaw: h[3],
        roll: h[4],
        pitch: h[5],
      },
      pack: {
        visible: clampedT >= def.packWindow.start && def.packWindow.start < def.duration,
        x: def.packStart.x + (def.packEnd.x - def.packStart.x) * dropFrac,
        y: packY,
        z: def.packStart.z + (def.packEnd.z - def.packStart.z) * dropFrac,
        spin: packProgress * 8.5,
      },
    };
  }

  public step(rawDt: number, baseFov = 60): CutsceneFrame | null {
    if (!this.active) return null;
    const clampedDt = Math.min(Math.max(rawDt, 0.001), 0.12);
    const curScale = sampleKeys(this.sceneDef.timeScaleKeys, this.t, 1)[0] ?? 1.0;
    this.t += clampedDt * curScale;

    if (this.t >= this.sceneDef.duration) {
      this.skip();
      return null;
    }

    const t = Math.min(this.t, this.sceneDef.duration);
    this.frame = this.sample(t, baseFov);
    this.rotorAudio.update(t, this.frame, this.sceneDef);
    return this.frame;
  }
}

export class OpeningCutsceneController extends CinematicDirector {
  constructor() {
    super(ACT1_SCENE1_DROP);
  }
}

/**
 * Helper: Creates an extruded swept aerodynamic airfoil/stabilizer shape without box silhouettes.
 */
function createSweptFinGeometry(
  rootChord: number,
  tipChord: number,
  span: number,
  sweep: number,
  thickness: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -rootChord * 0.5);
  shape.lineTo(0, rootChord * 0.5);
  shape.lineTo(span, sweep + tipChord * 0.5);
  shape.lineTo(span, sweep - tipChord * 0.5);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.25,
    bevelSize: thickness * 0.25,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

/**
 * Helper: Applies baked PS2 vertical/radial vertex color shading to faceted low-poly geometry.
 */
function applyPs2VertexShading(
  geo: THREE.BufferGeometry,
  topHex: number,
  botHex: number,
  jitterAmt = 0.05,
): void {
  geo.computeBoundingBox();
  const pos = geo.attributes.position;
  if (!pos) return;
  const minY = geo.boundingBox ? geo.boundingBox.min.y : -1;
  const spanY = Math.max(0.001, (geo.boundingBox ? geo.boundingBox.max.y : 1) - minY);
  const cTop = new THREE.Color(topHex);
  const cBot = new THREE.Color(botHex);
  const cTmp = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, (y - minY) / spanY));
    cTmp.copy(cBot).lerp(cTop, t);
    const n = (Math.sin(i * 12.9898 + pos.getX(i) * 31.7) * 43758.5453) % 1;
    const j = 1 + (Math.abs(n) - 0.5) * jitterAmt;
    colors[i * 3] = Math.min(1, cTmp.r * j);
    colors[i * 3 + 1] = Math.min(1, cTmp.g * j);
    colors[i * 3 + 2] = Math.min(1, cTmp.b * j);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function createPs2MiniTexture(
  drawFn: (ctx: CanvasRenderingContext2D, size: number) => void,
  size = 64,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds sculpted low-poly PS2 meshes facing -Z (matching UH-44 flight path)
 * using faceted triangle geometry, vertex colors, and crisp small canvas textures.
 */
export function buildCutsceneProps(scene: THREE.Scene): CutscenePropsRig {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  root.visible = true;
  scene.add(root);

  const hullTex = createPs2MiniTexture((ctx, s) => {
    ctx.fillStyle = '#adb4bc';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(28, 34, 42, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, s - 1, s - 1);
    ctx.beginPath();
    ctx.moveTo(0, s * 0.5);
    ctx.lineTo(s, s * 0.5);
    ctx.moveTo(s * 0.5, 0);
    ctx.lineTo(s * 0.5, s);
    ctx.stroke();
    ctx.fillStyle = 'rgba(32, 38, 45, 0.72)';
    for (let y = 4; y < s; y += 16) {
      for (let x = 4; x < s; x += 16) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
  });
  const clothTex = createPs2MiniTexture((ctx, s) => {
    ctx.fillStyle = '#c2bab0';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(40,35,28,0.18)' : 'rgba(255,250,240,0.08)';
      ctx.fillRect(0, y, s, 1);
    }
    for (let x = 0; x < s; x += 4) {
      ctx.fillStyle = 'rgba(35,30,24,0.12)';
      ctx.fillRect(x, 0, 1, s);
    }
  });
  if (hullTex) disposables.push(hullTex);
  if (clothTex) disposables.push(clothTex);

  const hullMat = new THREE.MeshStandardMaterial({
    color: hullTex ? 0x707b87 : 0x3b444e,
    map: hullTex ?? null,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.18,
    flatShading: true,
  });
  const hullDoubleMat = new THREE.MeshStandardMaterial({
    color: hullTex ? 0x6c7783 : 0x38414a,
    map: hullTex ?? null,
    vertexColors: true,
    roughness: 0.64,
    metalness: 0.16,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3d444c,
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.24,
    flatShading: true,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x203542,
    roughness: 0.18,
    metalness: 0.35,
    flatShading: true,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x282d32,
    roughness: 0.74,
    metalness: 0.15,
    flatShading: true,
  });
  const benchMat = new THREE.MeshStandardMaterial({
    color: 0x32373c,
    roughness: 0.78,
    metalness: 0.12,
    flatShading: true,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: clothTex ? 0x8d8272 : 0x3b352c,
    map: clothTex ?? null,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
  const guardArmorMat = new THREE.MeshStandardMaterial({
    color: 0x4b514e,
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.24,
    flatShading: true,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0x252a2e,
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.34,
    flatShading: true,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x10242c,
    emissive: 0x0a1a20,
    roughness: 0.18,
    metalness: 0.85,
    flatShading: true,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x32373e,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.06,
    flatShading: true,
  });
  const hoodMat = new THREE.MeshStandardMaterial({
    color: clothTex ? 0xbaa88c : 0x8a7a62,
    map: clothTex ?? null,
    vertexColors: true,
    roughness: 0.95,
    metalness: 0,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xc9732b,
    roughness: 0.56,
    metalness: 0.16,
    flatShading: true,
  });
  const doorGlowMat = new THREE.MeshStandardMaterial({
    color: 0x1a1612,
    emissive: 0x3a2a18,
    roughness: 0.7,
    metalness: 0.2,
  });
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
  const packMat = new THREE.MeshStandardMaterial({
    color: clothTex ? 0x5c6e55 : 0x2e3a2a,
    map: clothTex ?? null,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });

  disposables.push(
    hullMat,
    hullDoubleMat,
    ironMat,
    glassMat,
    floorMat,
    benchMat,
    jacketMat,
    guardArmorMat,
    helmetMat,
    visorMat,
    pantsMat,
    hoodMat,
    stripeMat,
    doorGlowMat,
    strobeMat,
    packMat,
  );

  const buildSkinnedActor = (
    variant: HumanoidVariant,
    withRifle = false,
  ): CutsceneHumanRig => {
    const skinnedRig = buildHumanoidSkinnedRig({
      variant,
      firstPerson: false,
    });
    const anim = new HumanoidAnimationController(skinnedRig);
    disposables.push(skinnedRig);

    const b = skinnedRig.bones;

    if (withRifle) {
      const rifleGroup = new THREE.Group();
      const receiverGeo = new THREE.CylinderGeometry(0.03, 0.034, 0.42, 6);
      const barrelGeo = new THREE.CylinderGeometry(0.014, 0.016, 0.3, 6);
      const magGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.14, 5);
      applyPs2VertexShading(receiverGeo, 0x454a52, 0x1a1e22);
      applyPs2VertexShading(barrelGeo, 0x525860, 0x202428);
      applyPs2VertexShading(magGeo, 0x353940, 0x16181c);
      disposables.push(receiverGeo, barrelGeo, magGeo);

      const receiver = new THREE.Mesh(receiverGeo, ironMat);
      receiver.rotation.z = Math.PI / 2;
      rifleGroup.add(receiver);

      const barrel = new THREE.Mesh(barrelGeo, ironMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(0.34, 0.008, 0);
      rifleGroup.add(barrel);

      const mag = new THREE.Mesh(magGeo, ironMat);
      mag.rotation.z = -0.25;
      mag.position.set(0.06, -0.075, 0);
      rifleGroup.add(mag);

      // Slung compactly across lower chest vest (-Z in humanoidRig bind pose) so ends never jut past collar/shoulders
      rifleGroup.scale.setScalar(0.62);
      rifleGroup.rotation.set(0.04, 0.08, -1.05);
      rifleGroup.position.set(0.04, 0.0, -0.145);
      b.chest.add(rifleGroup);
    }

    return {
      group: skinnedRig.root,
      skinnedRig,
      anim,
      hips: b.hips,
      chestGroup: b.chest,
      headGroup: b.head,
      leftArm: b.leftUpperArm,
      leftForearm: b.leftForearm,
      rightArm: b.rightUpperArm,
      rightForearm: b.rightForearm,
      leftLeg: b.leftThigh,
      leftKnee: b.leftShin,
      rightLeg: b.rightThigh,
      rightKnee: b.rightShin,
    };
  };

  // === SCULPTED LOW-POLY PS2 UH-44 HELICOPTER BUILT FACING -Z (NOSE = -Z, TAIL = +Z) ===
  const heli = new THREE.Group();
  heli.visible = false;
  heli.rotation.order = 'YXZ';

  // Low-poly angular fuselage with carved starboard cabin doorway cutout
  const rawBodyGeo = new THREE.SphereGeometry(1, 14, 9).toNonIndexed();
  const rawPos = rawBodyGeo.getAttribute('position');
  const rawUv = rawBodyGeo.getAttribute('uv');
  const keptPos: number[] = [];
  const keptUv: number[] = [];
  for (let i = 0; i < rawPos.count; i += 3) {
    const cx = (rawPos.getX(i) + rawPos.getX(i + 1) + rawPos.getX(i + 2)) / 3;
    const cy = (rawPos.getY(i) + rawPos.getY(i + 1) + rawPos.getY(i + 2)) / 3;
    const cz = (rawPos.getZ(i) + rawPos.getZ(i + 1) + rawPos.getZ(i + 2)) / 3;
    // Starboard troop bay doorway cutout (aligned to crisp rectangular doorframe z = [-0.10, +0.86])
    if (cx > 0.66 && cy > -0.52 && cy < 0.42 && cz > -0.02 && cz < 0.32) {
      continue;
    }
    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      keptPos.push(rawPos.getX(idx), rawPos.getY(idx), rawPos.getZ(idx));
      if (rawUv) keptUv.push(rawUv.getX(idx), rawUv.getY(idx));
    }
  }
  rawBodyGeo.dispose();
  const bodyGeo = new THREE.BufferGeometry();
  bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(keptPos, 3));
  if (keptUv.length > 0) {
    bodyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(keptUv, 2));
  }
  bodyGeo.computeVertexNormals();
  const radomeGeo = new THREE.ConeGeometry(0.62, 1.08, 7);
  const canopyGeo = new THREE.CylinderGeometry(0.65, 0.96, 0.9, 6);
  const tailBoomGeo = new THREE.CylinderGeometry(0.12, 0.25, 4.8, 7);
  const tailFinGeo = createSweptFinGeometry(0.78, 0.34, 1.18, 0.42, 0.08);
  const hStabGeo = createSweptFinGeometry(0.42, 0.24, 1.56, 0.14, 0.06);
  const cowlingGeo = new THREE.CylinderGeometry(0.28, 0.36, 1.95, 7);
  const exhaustGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.42, 7);
  const skidTubeGeo = new THREE.CylinderGeometry(0.038, 0.038, 3.5, 6);
  const skidTipGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.48, 6);
  const strutTubeGeo = new THREE.CylinderGeometry(0.028, 0.034, 0.88, 5);
  const mastGeo = new THREE.CylinderGeometry(0.075, 0.11, 0.42, 7);
  const hubCapGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.12, 7);
  const bladeGeo = createSweptFinGeometry(0.24, 0.16, 2.75, 0.08, 0.032);
  const tailBladeGeo = createSweptFinGeometry(0.14, 0.09, 0.68, 0.04, 0.022);

  applyPs2VertexShading(bodyGeo, 0x86929e, 0x3b424a);
  applyPs2VertexShading(radomeGeo, 0x76808a, 0x343b42);
  applyPs2VertexShading(tailBoomGeo, 0x78828d, 0x363c44);
  applyPs2VertexShading(tailFinGeo, 0x808a96, 0x3d444d);
  applyPs2VertexShading(hStabGeo, 0x7a8490, 0x3c434b);
  applyPs2VertexShading(cowlingGeo, 0x4b5159, 0x1d2126);
  applyPs2VertexShading(exhaustGeo, 0x3b4046, 0x171a1e);
  applyPs2VertexShading(skidTubeGeo, 0x4a5058, 0x20242a);
  applyPs2VertexShading(skidTipGeo, 0x4a5058, 0x20242a);
  applyPs2VertexShading(strutTubeGeo, 0x4a5058, 0x20242a);
  applyPs2VertexShading(mastGeo, 0x4f555e, 0x22262c);
  applyPs2VertexShading(hubCapGeo, 0x555b64, 0x24282e);
  applyPs2VertexShading(bladeGeo, 0x545a64, 0x22262b);
  applyPs2VertexShading(tailBladeGeo, 0x545a64, 0x22262b);

  disposables.push(
    bodyGeo,
    radomeGeo,
    canopyGeo,
    tailBoomGeo,
    tailFinGeo,
    hStabGeo,
    cowlingGeo,
    exhaustGeo,
    skidTubeGeo,
    skidTipGeo,
    strutTubeGeo,
    mastGeo,
    hubCapGeo,
    bladeGeo,
    tailBladeGeo,
  );

  const proceduralExterior = new THREE.Group();
  heli.add(proceduralExterior);

  const hull = new THREE.Mesh(bodyGeo, hullDoubleMat);
  hull.scale.set(1.15, 1.05, 2.5);
  proceduralExterior.add(hull);

  const radome = new THREE.Mesh(radomeGeo, hullMat);
  radome.rotation.x = -Math.PI / 2;
  radome.scale.set(1.05, 1.0, 0.78);
  radome.position.set(0, -0.18, -2.55);
  proceduralExterior.add(radome);

  // Faceted angular cockpit canopy facing -Z
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.scale.set(0.96, 0.78, 1.05);
  canopy.position.set(0, 0.25, -1.55);
  canopy.rotation.x = 0.65;
  proceduralExterior.add(canopy);

  // Tapered tail boom extending +Z
  const tailBoom = new THREE.Mesh(tailBoomGeo, hullMat);
  tailBoom.rotation.x = Math.PI / 2 - 0.03;
  tailBoom.position.set(0, 0.36, 4.4);
  proceduralExterior.add(tailBoom);

  const tailFin = new THREE.Mesh(tailFinGeo, hullMat);
  tailFin.rotation.y = Math.PI / 2;
  tailFin.position.set(0, 0.92, 6.55);
  proceduralExterior.add(tailFin);

  const hStab = new THREE.Mesh(hStabGeo, hullMat);
  hStab.rotation.x = Math.PI / 2;
  hStab.rotation.z = Math.PI / 2;
  hStab.position.set(0, 0.44, 6.15);
  proceduralExterior.add(hStab);

  // Sculpted turbine nacelle & twin angled exhausts
  const cowling = new THREE.Mesh(cowlingGeo, ironMat);
  cowling.rotation.x = Math.PI / 2;
  cowling.scale.set(1.05, 1.0, 0.82);
  cowling.position.set(0, 1.12, 0.12);
  proceduralExterior.add(cowling);

  for (const ex of [-0.2, 0.2]) {
    const exhaust = new THREE.Mesh(exhaustGeo, ironMat);
    exhaust.rotation.x = Math.PI / 2 + 0.15;
    exhaust.rotation.z = ex * 0.4;
    exhaust.position.set(ex, 1.1, 1.12);
    proceduralExterior.add(exhaust);
  }

  // Faceted orange NBI fuselage stripe (aft of doorway on starboard, full on port) & anti-collision beacon
  const hullStripeGeo = new THREE.CylinderGeometry(0.032, 0.032, 2.35, 6);
  const strobeGeo = new THREE.OctahedronGeometry(0.072, 0);
  disposables.push(hullStripeGeo, strobeGeo);
  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(hullStripeGeo, stripeMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.scale.set(0.7, 1.0, sx === -1 ? 1.75 : 0.48);
    stripe.position.set(sx * 1.13, -0.05, sx === -1 ? -0.1 : -1.28);
    proceduralExterior.add(stripe);
  }
  const strobe = new THREE.Mesh(strobeGeo, strobeMat);
  strobe.position.set(0, 1.52, 6.72);
  proceduralExterior.add(strobe);

  // Tubular landing skids with curved upturned nose skis joined cleanly & splayed diagonal struts
  for (const sx of [-1, 1]) {
    const skid = new THREE.Mesh(skidTubeGeo, ironMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx * 1.12, -1.25, 0.25);
    proceduralExterior.add(skid);

    const skiTip = new THREE.Mesh(skidTipGeo, ironMat);
    skiTip.rotation.x = Math.PI / 2 - 0.55;
    skiTip.position.set(sx * 1.12, -1.14, -1.56);
    proceduralExterior.add(skiTip);

    for (const sz of [-0.7, 1.05]) {
      const strut = new THREE.Mesh(strutTubeGeo, ironMat);
      strut.rotation.z = sx * 0.22;
      strut.position.set(sx * 1.02, -0.84, sz);
      proceduralExterior.add(strut);
    }
  }

  // Main 4-blade swept airfoil rotor with hub cap & safety tip bands
  const rotor = new THREE.Group();
  rotor.position.set(0, 1.52, 0.1);
  const hubCap = new THREE.Mesh(hubCapGeo, ironMat);
  rotor.add(hubCap);
  const bladeTipGeo = createSweptFinGeometry(0.18, 0.15, 0.36, 0.02, 0.036);
  disposables.push(bladeTipGeo);
  for (let b = 0; b < 4; b++) {
    const arm = new THREE.Group();
    arm.rotation.y = (b * Math.PI) / 2;
    const blade = new THREE.Mesh(bladeGeo, ironMat);
    blade.rotation.x = Math.PI / 2;
    blade.position.x = 1.42;
    arm.add(blade);
    const tip = new THREE.Mesh(bladeTipGeo, stripeMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.x = 2.66;
    arm.add(tip);
    rotor.add(arm);
  }
  const mast = new THREE.Mesh(mastGeo, ironMat);
  mast.position.set(0, 1.35, 0.1);
  proceduralExterior.add(mast, rotor);

  // Tail rotor at +Z fin
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.18, 0.92, 6.55);
  const tailHub = new THREE.Mesh(strobeGeo, ironMat);
  tailRotor.add(tailHub);
  for (let b = 0; b < 2; b++) {
    const arm = new THREE.Group();
    arm.rotation.z = b * Math.PI;
    const tBlade = new THREE.Mesh(tailBladeGeo, ironMat);
    tBlade.position.x = 0.34;
    arm.add(tBlade);
    tailRotor.add(arm);
  }
  proceduralExterior.add(tailRotor);

  // Cabin interior bay: procedural fallback shell + crew group + interior lights (aligned to HELI_ANCHORS)
  const cabin = new THREE.Group();
  const proceduralCabinShell = new THREE.Group();
  const crewGroup = new THREE.Group();
  cabin.add(proceduralCabinShell, crewGroup);

  const cFloorGeo = new THREE.CylinderGeometry(1.0, 1.02, 0.05, 8);
  const cRibGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.75, 5);
  const cBenchGeo = new THREE.CylinderGeometry(0.16, 0.19, 1.76, 6);
  const cBulkheadGeo = new THREE.CylinderGeometry(0.88, 0.96, 0.09, 8);
  const doorGlowGeo = new THREE.PlaneGeometry(0.96, 0.08);
  const doorGeo = createSweptFinGeometry(
    DEFAULT_HELI_ANCHORS.doorOpening.width,
    DEFAULT_HELI_ANCHORS.doorOpening.width,
    DEFAULT_HELI_ANCHORS.doorOpening.height,
    0.0,
    0.07,
  );
  applyPs2VertexShading(doorGeo, 0x86909c, 0x454d56);
  disposables.push(cFloorGeo, cRibGeo, cBenchGeo, cBulkheadGeo, doorGlowGeo, doorGeo);

  const cFloor = new THREE.Mesh(cFloorGeo, floorMat);
  cFloor.scale.set(0.95, 1, 1.55);
  cFloor.position.set(0, -0.95, -0.8);
  proceduralCabinShell.add(cFloor);
  for (let r = -2; r <= 2; r++) {
    const rib = new THREE.Mesh(cRibGeo, ironMat);
    rib.rotation.z = Math.PI / 2;
    rib.position.set(0, -0.92, -0.8 + r * 0.48);
    proceduralCabinShell.add(rib);
  }

  const cBench = new THREE.Mesh(cBenchGeo, benchMat);
  cBench.rotation.z = Math.PI / 2;
  cBench.scale.set(0.42, 1, 1.55);
  cBench.position.set(0, -0.58, DEFAULT_HELI_ANCHORS.aftBench.z);

  const cBulkhead = new THREE.Mesh(cBulkheadGeo, benchMat);
  cBulkhead.rotation.x = Math.PI / 2;
  cBulkhead.scale.set(1.02, 1, 0.56);
  cBulkhead.position.set(0, -0.1, 0.25);
  proceduralCabinShell.add(cBench, cBulkhead);

  // Skinned low-poly Elias, Escort L, Escort R & Pilot facing -Z inside cabin
  const initFloorY = DEFAULT_HELI_ANCHORS.cabinFloorY;
  const initBenchZ = DEFAULT_HELI_ANCHORS.aftBench.z;
  const eliasRig = buildSkinnedActor('elias', false);
  eliasRig.group.scale.setScalar(1.0);
  eliasRig.group.position.set(0, initFloorY, initBenchZ);
  eliasRig.group.rotation.y = 0;

  const guardLRig = buildSkinnedActor('escort', true);
  guardLRig.group.scale.setScalar(0.98);
  guardLRig.group.position.set(-0.48, initFloorY, initBenchZ);
  guardLRig.group.rotation.y = -0.14;

  const guardRRig = buildSkinnedActor('escort', true);
  guardRRig.group.scale.setScalar(0.98);
  guardRRig.group.position.set(0.48, initFloorY, initBenchZ);
  guardRRig.group.rotation.y = 0.16;

  const pilotRig = buildSkinnedActor('pilot', false);
  pilotRig.group.scale.setScalar(0.94);
  pilotRig.group.position.set(
    DEFAULT_HELI_ANCHORS.cockpit.x,
    DEFAULT_HELI_ANCHORS.cockpit.y,
    DEFAULT_HELI_ANCHORS.cockpit.z,
  );
  pilotRig.group.rotation.y = 0;

  // Tactical flight helmet + flip-down tinted visor + boom mic on pilotRig.headGroup
  const pilotHelmetShellGeo = new THREE.SphereGeometry(0.148, 8, 6);
  applyPs2VertexShading(pilotHelmetShellGeo, 0x384148, 0x161a1e, 0.06);
  const pilotVisorGeo = new THREE.CylinderGeometry(0.146, 0.142, 0.095, 8, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
  const pilotEarCupGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.042, 6);
  const pilotMicGeo = new THREE.CylinderGeometry(0.007, 0.009, 0.14, 5);
  disposables.push(pilotHelmetShellGeo, pilotVisorGeo, pilotEarCupGeo, pilotMicGeo);

  const pilotHelmetGroup = new THREE.Group();
  const helmetShell = new THREE.Mesh(pilotHelmetShellGeo, helmetMat);
  helmetShell.scale.set(0.96, 1.04, 1.08);
  helmetShell.position.set(0, 0.115, 0.012);
  pilotHelmetGroup.add(helmetShell);

  const visorMesh = new THREE.Mesh(pilotVisorGeo, visorMat);
  visorMesh.rotation.y = Math.PI;
  visorMesh.position.set(0, 0.105, -0.01);
  pilotHelmetGroup.add(visorMesh);

  for (const sx of [-1, 1]) {
    const earCup = new THREE.Mesh(pilotEarCupGeo, ironMat);
    earCup.rotation.z = Math.PI / 2;
    earCup.position.set(sx * 0.132, 0.088, 0.01);
    pilotHelmetGroup.add(earCup);
  }
  const boomMic = new THREE.Mesh(pilotMicGeo, ironMat);
  boomMic.rotation.x = Math.PI / 2;
  boomMic.rotation.z = -0.35;
  boomMic.position.set(-0.085, 0.032, -0.075);
  pilotHelmetGroup.add(boomMic);
  pilotRig.headGroup.add(pilotHelmetGroup);

  crewGroup.add(eliasRig.group, guardLRig.group, guardRRig.group, pilotRig.group);

  const cabinLight = new THREE.PointLight(0xffbe82, 5.8, 9.5, 1.0);
  cabinLight.position.set(0, initFloorY + 1.45, initBenchZ - 0.35);
  cabin.add(cabinLight);

  const doorGlow = new THREE.Mesh(doorGlowGeo, doorGlowMat);
  doorGlow.rotation.y = Math.PI / 2;
  doorGlow.position.set(
    DEFAULT_HELI_ANCHORS.doorOpening.maxX - 0.06,
    DEFAULT_HELI_ANCHORS.doorOpening.minY + 0.04,
    DEFAULT_HELI_ANCHORS.doorOpening.z,
  );
  const door = new THREE.Mesh(doorGeo, hullDoubleMat);
  door.rotation.y = Math.PI / 2;
  door.position.set(
    DEFAULT_HELI_ANCHORS.doorOpening.maxX,
    DEFAULT_HELI_ANCHORS.doorOpening.y,
    DEFAULT_HELI_ANCHORS.doorOpening.z,
  );
  const doorGlassGeo = new THREE.PlaneGeometry(0.54, 0.42);
  const doorGlass = new THREE.Mesh(doorGlassGeo, glassMat);
  doorGlass.position.set(0, 0.28, 0.045);
  door.add(doorGlass);
  const doorInnerGlass = new THREE.Mesh(doorGlassGeo, glassMat);
  doorInnerGlass.rotation.y = Math.PI;
  doorInnerGlass.position.set(0, 0.28, -0.045);
  door.add(doorInnerGlass);
  disposables.push(doorGlassGeo);
  const doorLight = new THREE.PointLight(0xd2e4f0, 0, 14, 1.2);
  doorLight.position.set(
    DEFAULT_HELI_ANCHORS.doorOpening.maxX + 0.55,
    DEFAULT_HELI_ANCHORS.doorOpening.y + 0.12,
    DEFAULT_HELI_ANCHORS.doorOpening.z,
  );
  proceduralCabinShell.add(doorGlow, door);
  heli.add(doorLight);

  // ── Fallback cabin & cockpit details (hidden once GLB S-97 interior/hull loads) ──
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x2b3035, roughness: 0.84, metalness: 0.08, flatShading: true });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x5b5f3a, roughness: 0.95, metalness: 0, flatShading: true });
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x0c1a14, emissive: 0x2f9a6a, emissiveIntensity: 0.9, roughness: 0.4, flatShading: true });
  const warnMat = new THREE.MeshStandardMaterial({ color: 0x1a1006, emissive: 0xd98a36, emissiveIntensity: 0.9, flatShading: true });
  disposables.push(seatMat, strapMat, screenMat, warnMat);
  const cBox = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    disposables.push(g);
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    return o;
  };
  for (const bx of [-0.58, 0, 0.58]) {
    proceduralCabinShell.add(
      cBox(0.48, 0.1, 0.44, seatMat, bx, initFloorY + 0.4, initBenchZ),
      cBox(0.48, 0.58, 0.08, seatMat, bx, initFloorY + 0.72, initBenchZ + 0.22),
      cBox(0.36, 0.035, 0.035, strapMat, bx, initFloorY + 0.48, initBenchZ - 0.08),
    );
  }
  proceduralCabinShell.add(
    cBox(1.18, 0.34, 0.12, benchMat, 0, -0.3, -3.55, -0.45),
    cBox(0.2, 0.14, 0.02, screenMat, -0.34, -0.28, -3.47, -0.45),
    cBox(0.2, 0.14, 0.02, screenMat, 0.34, -0.28, -3.47, -0.45),
  );

  // Starboard external sliding door track rails (always follows doorOpening anchors on hull!)
  const doorTrackGroup = new THREE.Group();
  const doorTrackGeo = new THREE.BoxGeometry(0.055, 0.055, 1.0);
  disposables.push(doorTrackGeo);
  const doorTrackTop = new THREE.Mesh(doorTrackGeo, ironMat);
  const doorTrackBot = new THREE.Mesh(doorTrackGeo, ironMat);
  doorTrackGroup.add(doorTrackTop, doorTrackBot);
  heli.add(doorTrackGroup);

  const doorHandleGeo = new THREE.BoxGeometry(0.2, 0.05, 0.06);
  disposables.push(doorHandleGeo);
  const doorHandle = new THREE.Mesh(doorHandleGeo, ironMat);
  doorHandle.position.set(0.38, -0.1, -0.05);
  door.add(doorHandle);

  // Cockpit glow + cool front fill + red cabin tactical dome light
  const cockpitGlow = new THREE.PointLight(0x76e0c2, 2.6, 5.2, 1.0);
  const cabinFrontFill = new THREE.PointLight(0x88acd4, 3.2, 8.2, 1.0);
  const domeRed = new THREE.PointLight(0xff5538, 1.35, 4.6, 1.1);
  cabin.add(cockpitGlow, cabinFrontFill, domeRed);

  heli.add(cabin);

  // Exterior belly/skid fill + chin spotlight under cockpit + volumetric beam cone
  const extFill = new THREE.PointLight(0x88b4d8, 4.6, 18, 1.35);
  heli.add(extFill);

  const searchSpot = new THREE.SpotLight(0xdff2ff, 95, 48, 0.52, 0.6, 1.2);
  heli.add(searchSpot, searchSpot.target);

  const searchLensGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const searchLensMat = new THREE.MeshBasicMaterial({ color: 0xeaf6ff });
  disposables.push(searchLensGeo, searchLensMat);
  const searchLens = new THREE.Mesh(searchLensGeo, searchLensMat);
  heli.add(searchLens);

  const SEARCH_BEAM_LEN = 14;
  const beamGeo = new THREE.CylinderGeometry(0.16, 2.8, SEARCH_BEAM_LEN, 10, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xd8ebff,
    transparent: true,
    opacity: 0.07,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(beamGeo, beamMat);
  const searchBeam = new THREE.Mesh(beamGeo, beamMat);
  heli.add(searchBeam);

  // Navigation lights parented to helicopter: red port on tail side, green starboard on tail side, white tail fin strobe
  const navGeo = new THREE.SphereGeometry(0.085, 8, 6);
  const navPortMat = new THREE.MeshBasicMaterial({ color: 0xff2822 });
  const navStarboardMat = new THREE.MeshBasicMaterial({ color: 0x22ff58 });
  const tailStrobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposables.push(navGeo, navPortMat, navStarboardMat, tailStrobeMat);

  const navPortMesh = new THREE.Mesh(navGeo, navPortMat);
  const navStarboardMesh = new THREE.Mesh(navGeo, navStarboardMat);
  const tailStrobeMesh = new THREE.Mesh(navGeo, tailStrobeMat);
  tailStrobeMesh.scale.setScalar(1.25);

  const navPortLight = new THREE.PointLight(0xff2822, 2.2, 5.5, 1.4);
  const navStarboardLight = new THREE.PointLight(0x22ff58, 2.2, 5.5, 1.4);
  heli.add(navPortMesh, navStarboardMesh, tailStrobeMesh, navPortLight, navStarboardLight);

  heli.scale.setScalar(1.0);
  root.add(heli);

  // Open-doorway wind/rotor-wash streak particles whipping past doorway & cabin on breach
  const doorWindGroup = new THREE.Group();
  const doorWindGeo = new THREE.BoxGeometry(0.016, 0.016, 0.34);
  const doorWindMat = new THREE.MeshBasicMaterial({
    color: 0xcbe0f2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  disposables.push(doorWindGeo, doorWindMat);
  const doorWindStreaks: THREE.Mesh[] = [];
  for (let i = 0; i < 20; i++) {
    const streak = new THREE.Mesh(doorWindGeo, doorWindMat);
    streak.rotation.y = -0.35;
    doorWindGroup.add(streak);
    doorWindStreaks.push(streak);
  }
  doorWindGroup.visible = false;
  heli.add(doorWindGroup);

  // Rotor downwash ring over +15m drop deck
  const washGeo = new THREE.RingGeometry(1.1, 4.6, 18);
  const washMat = new THREE.MeshBasicMaterial({
    color: 0xc2d0de,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(washGeo, washMat);
  const washRing = new THREE.Mesh(washGeo, washMat);
  washRing.rotation.x = -Math.PI / 2;
  washRing.position.set(ELIAS_DROP_POS.x - 0.6, DROP_PLATFORM_Y + 0.08, ELIAS_DROP_POS.z);
  washRing.visible = false;
  root.add(washRing);

  // Faceted low-poly burlap hood sack fitted around Elias head bone bounds (top-to-bottom winding for outward normals)
  const sackProfile = [
    new THREE.Vector2(0.0, 0.298),
    new THREE.Vector2(0.108, 0.292),
    new THREE.Vector2(0.084, 0.262),
    new THREE.Vector2(0.142, 0.220),
    new THREE.Vector2(0.158, 0.115),
    new THREE.Vector2(0.156, 0.015),
    new THREE.Vector2(0.104, -0.064),
    new THREE.Vector2(0.0, -0.090),
  ];
  const sackGeo = new THREE.LatheGeometry(sackProfile, 10);
  const ropeGeo = new THREE.TorusGeometry(0.100, 0.015, 5, 10);
  applyPs2VertexShading(sackGeo, 0xd4c1a1, 0x76644c, 0.1);
  disposables.push(sackGeo, ropeGeo);

  const buildHeadSackMesh = (): THREE.Mesh => {
    const m = new THREE.Mesh(sackGeo, hoodMat);
    m.scale.set(1.02, 1.0, 1.12);
    const rope = new THREE.Mesh(ropeGeo, benchMat);
    rope.rotation.x = Math.PI / 2;
    rope.position.y = -0.064;
    m.add(rope);
    return m;
  };

  // Parent sacks directly onto Elias's live head bone groups (cabin + exterior)
  const cabinSack = buildHeadSackMesh();
  cabinSack.visible = false;
  eliasRig.headGroup.add(cabinSack);

  const dropSack = buildHeadSackMesh();
  dropSack.visible = false;

  // Detached crumpled sack snagging on top edge of drop_broken_wall once scraped off head
  const fallenSack = buildHeadSackMesh();
  fallenSack.visible = false;
  fallenSack.position.set(3.72, 16.38, 12.68);
  fallenSack.rotation.set(1.22, 0.55, -0.42);
  fallenSack.scale.set(1.05, 0.85, 1.1);
  root.add(fallenSack);

  // Behind-the-back wrist zip-tie props attached cleanly in each actor's root space
  const cabinZipTie = buildWristZipTieProp();
  eliasRig.group.add(cabinZipTie.group);
  disposables.push(...cabinZipTie.disposables);

  // Sculpted low-poly runner tactical backpack (tapered main hull, domed storm flap, straps, side pouch, orange band, top handle)
  const pack = new THREE.Group();
  const packMainGeo = new THREE.CylinderGeometry(0.16, 0.21, 0.48, 7);
  const packLidGeo = new THREE.IcosahedronGeometry(0.16, 0);
  const packBandGeo = new THREE.CylinderGeometry(0.185, 0.195, 0.09, 7);
  const packPouchGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.24, 6);
  const packStrapGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.38, 5);
  const packHandleGeo = new THREE.TorusGeometry(0.055, 0.012, 4, 6, Math.PI);
  applyPs2VertexShading(packMainGeo, 0x6f8268, 0x323d2e);
  applyPs2VertexShading(packLidGeo, 0x768a6f, 0x3a4736);
  applyPs2VertexShading(packPouchGeo, 0x3b4045, 0x1a1d20);
  applyPs2VertexShading(packStrapGeo, 0x2f343a, 0x15181c);
  disposables.push(
    packMainGeo,
    packLidGeo,
    packBandGeo,
    packPouchGeo,
    packStrapGeo,
    packHandleGeo,
  );

  const packHull = new THREE.Mesh(packMainGeo, packMat);
  packHull.scale.set(1.05, 1.0, 0.68);
  const packLid = new THREE.Mesh(packLidGeo, packMat);
  packLid.scale.set(1.06, 0.62, 0.72);
  packLid.position.y = 0.22;
  const packBand = new THREE.Mesh(packBandGeo, stripeMat);
  packBand.scale.set(1.04, 1.0, 0.68);
  packBand.position.y = 0.08;
  const packPouch = new THREE.Mesh(packPouchGeo, benchMat);
  packPouch.position.set(0.19, -0.05, 0.02);
  const packHandle = new THREE.Mesh(packHandleGeo, ironMat);
  packHandle.position.set(0, 0.31, -0.04);
  pack.add(packHull, packLid, packBand, packPouch, packHandle);
  for (const sx of [-0.1, 0.1]) {
    const strap = new THREE.Mesh(packStrapGeo, ironMat);
    strap.position.set(sx, 0.02, -0.13);
    pack.add(strap);
  }
  pack.visible = false;
  root.add(pack);

  // Exterior staggered Elias on +15m drop deck after doorway throw (freefall -> stunned lie -> broken-wall unbind)
  const dropEliasRig = buildSkinnedActor('elias', false);
  dropEliasRig.group.scale.setScalar(1.02);
  dropEliasRig.group.position.set(ELIAS_DROP_POS.x, ELIAS_DROP_POS.y, ELIAS_DROP_POS.z);
  dropEliasRig.group.rotation.y = Math.PI * 1.15;
  dropEliasRig.group.visible = false;
  dropEliasRig.headGroup.add(dropSack);
  const dropZipTie = buildWristZipTieProp();
  dropEliasRig.group.add(dropZipTie.group);
  disposables.push(...dropZipTie.disposables);
  root.add(dropEliasRig.group);

  const hide = () => {
    heli.visible = false;
    cabinSack.visible = false;
    dropSack.visible = false;
    fallenSack.visible = false;
    cabinZipTie.group.visible = false;
    dropZipTie.group.visible = false;
    washRing.visible = false;
    pack.visible = false;
    dropEliasRig.group.visible = false;
    pack.position.set(
      ACT1_SCENE1_DROP.packEnd.x,
      ACT1_SCENE1_DROP.packEnd.y,
      ACT1_SCENE1_DROP.packEnd.z,
    );
    pack.rotation.set(1.3, 0.4, 0.3);
  };

  const applyAnchorsToRig = (targetRig: CutscenePropsRig, anchors: HeliAnchors) => {
    targetRig.heliAnchors = anchors;

    // Chin spotlight & forward-down volumetric beam cone anchored right under the cockpit
    const chin = anchors.chin;
    const beamTarget = new THREE.Vector3(chin.x, chin.y - 12.0, chin.z - 5.2);
    const beamDir = beamTarget.clone().sub(new THREE.Vector3(chin.x, chin.y, chin.z)).normalize();
    targetRig.searchSpot.position.set(chin.x, chin.y, chin.z);
    targetRig.searchSpot.target.position.copy(beamTarget);
    targetRig.searchLens.position.set(chin.x, chin.y, chin.z);
    targetRig.searchBeam.position
      .set(chin.x, chin.y, chin.z)
      .addScaledVector(beamDir, SEARCH_BEAM_LEN * 0.5);
    targetRig.searchBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), beamDir);

    // Belly fill light & starboard door light
    targetRig.extFill.position.set(anchors.bellyFill.x, anchors.bellyFill.y, anchors.bellyFill.z);
    targetRig.doorLight.position.set(
      anchors.doorOpening.maxX + 0.55,
      anchors.doorOpening.y + 0.12,
      anchors.doorOpening.z,
    );

    // Starboard sliding door track rails flush on outer hull
    const d = anchors.doorOpening;
    const railLen = d.width * 2.0 + 0.25;
    const railCenterZ = d.minZ + railLen * 0.5 - 0.08;
    const railX = d.maxX + 0.035;
    targetRig.doorTrackTop.scale.set(1, 1, railLen);
    targetRig.doorTrackTop.position.set(railX, d.maxY - 0.03, railCenterZ);
    targetRig.doorTrackBot.scale.set(1, 1, railLen);
    targetRig.doorTrackBot.position.set(railX, d.minY + 0.03, railCenterZ);

    // Navigation lights: red port & green starboard on tail sides + white strobe on tail fin
    targetRig.navPortMesh.position.set(anchors.navPort.x, anchors.navPort.y, anchors.navPort.z);
    targetRig.navPortLight.position.set(anchors.navPort.x, anchors.navPort.y, anchors.navPort.z);
    targetRig.navStarboardMesh.position.set(
      anchors.navStarboard.x,
      anchors.navStarboard.y,
      anchors.navStarboard.z,
    );
    targetRig.navStarboardLight.position.set(
      anchors.navStarboard.x,
      anchors.navStarboard.y,
      anchors.navStarboard.z,
    );
    targetRig.tailStrobeMesh.position.set(
      anchors.tailStrobe.x,
      anchors.tailStrobe.y,
      anchors.tailStrobe.z,
    );

    // Interior cabin & cockpit lights + pilot position aligned to GLB interior
    targetRig.cockpitGlow.position.set(0, anchors.cockpit.y + 0.68, anchors.cockpit.z - 0.15);
    targetRig.cabinFrontFill.position.set(0, anchors.cabinFloorY + 1.15, d.z);
    targetRig.cabinLight.position.set(0, anchors.cabinFloorY + 1.42, anchors.aftBench.z - 0.35);
    targetRig.domeRed.position.set(0, anchors.cabinFloorY + 1.48, anchors.aftBench.z + 0.15);
    targetRig.pilotRig.group.position.set(
      anchors.cockpit.x,
      anchors.cockpit.y,
      anchors.cockpit.z,
    );
  };

  const rig: CutscenePropsRig = {
    root,
    heli,
    proceduralExterior,
    cabin,
    proceduralCabinShell,
    crewGroup,
    ps2HeliRig: null,
    heliAnchors: DEFAULT_HELI_ANCHORS,
    door,
    doorTrackGroup,
    doorTrackTop,
    doorTrackBot,
    doorLight,
    cabinLight,
    cockpitGlow,
    cabinFrontFill,
    domeRed,
    extFill,
    rotor,
    tailRotor,
    searchBeam,
    searchSpot,
    searchLens,
    navPortMesh,
    navStarboardMesh,
    navPortLight,
    navStarboardLight,
    tailStrobeMesh,
    washRing,
    washMat,
    doorWindGroup,
    doorWindStreaks,
    doorWindMat,
    strobeMat,
    tailStrobeMat,
    elias: eliasRig.group,
    guardL: guardLRig.group,
    guardR: guardRRig.group,
    eliasRig,
    dropEliasRig,
    guardLRig,
    guardRRig,
    pilotRig,
    sack: cabinSack,
    cabinSack,
    dropSack,
    fallenSack,
    cabinZipTie,
    dropZipTie,
    pack,
    look: new THREE.Vector3(),
    hide,
    disposables,
  };

  applyAnchorsToRig(rig, DEFAULT_HELI_ANCHORS);

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    void loadPs2HelicopterAsset()
      .then((template) => {
        if (!root.parent) return;
        const ps2HeliRig = createPs2HelicopterInstance(template, {
          noseDirection: '-Z',
          scale: 1.0,
          offset: { x: 0, y: 0, z: 0 },
        });
        ps2HeliRig.group.visible = true;
        heli.add(ps2HeliRig.group);
        disposables.push(...ps2HeliRig.disposables);
        rig.ps2HeliRig = ps2HeliRig;
        applyAnchorsToRig(rig, ps2HeliRig.anchors);
      })
      .catch(() => {
        // Keep procedural helicopter fallback if asset load fails.
      });
  }

  return rig;
}

const _cutElLShoulderW = new THREE.Vector3();
const _cutElRShoulderW = new THREE.Vector3();
const _cutElChestW = new THREE.Vector3();
const _cutElHeadW = new THREE.Vector3();
const _cutElRibW = new THREE.Vector3();
const _cutTargetW = new THREE.Vector3();
const _cutAltW = new THREE.Vector3();
const _cutSlapStartW = new THREE.Vector3();
const _cutSlapEndW = new THREE.Vector3();
const _cutShoulderW = new THREE.Vector3();
const _cutReachDelta = new THREE.Vector3();
const _cutPoleL = new THREE.Vector3();
const _cutPoleR = new THREE.Vector3();
const _cutPoleLSlap = new THREE.Vector3();
const _cutHeliQuat = new THREE.Quaternion();

function clampTargetToArmReach(
  shoulderBone: THREE.Object3D,
  target: THREE.Vector3,
  maxReach = 0.45,
): void {
  shoulderBone.updateWorldMatrix(true, false);
  shoulderBone.getWorldPosition(_cutShoulderW);
  _cutReachDelta.copy(target).sub(_cutShoulderW);
  const dist = _cutReachDelta.length();
  if (dist > maxReach && dist > 1e-4) {
    target.copy(_cutShoulderW).addScaledVector(_cutReachDelta, maxReach / dist);
  }
}

export function updateCutsceneProps(
  rig: CutscenePropsRig,
  frame: CutsceneFrame,
  dt: number,
  px: number,
  py: number,
  pz: number,
): void {
  rig.root.visible = true;
  const t = frame.t;
  const h = frame.heli;
  const anchors = rig.heliAnchors;

  // Cabin beatdown hit impulses: rifle butt at 18.2s (u), open-hand slap at 22.1s (d)
  const isAct1 = frame.sceneId === 'act1_scene1_drop';
  const u = isAct1 && t >= 18.2 ? Math.exp(-(t - 18.2) * 7) : 0;
  const d = isAct1 && t >= 22.1 ? Math.exp(-(t - 22.1) * 5.8) : 0;

  // Multi-harmonic cabin turbulence gusting during approach
  const turbRoll =
    Math.sin(t * 2.9) * 0.011 + Math.sin(t * 6.3) * 0.008 + Math.sin(t * 11.4) * 0.004;
  const turbPitch = Math.sin(t * 3.7) * 0.009 + Math.cos(t * 8.1) * 0.005;

  rig.heli.visible = h.visible;
  rig.heli.position.set(h.x, h.y, h.z);
  const cabinShake = isAct1 && t < 39.5 ? 1 : 0;
  rig.heli.rotation.set(
    h.pitch + cabinShake * turbPitch,
    h.yaw,
    h.roll + cabinShake * turbRoll + (u + d) * 0.03,
    'YXZ',
  );
  rig.heli.updateMatrixWorld(true);
  rig.heli.getWorldQuaternion(_cutHeliQuat);
  _cutPoleL.set(-0.55, -0.45, 0.42).applyQuaternion(_cutHeliQuat).normalize();
  _cutPoleR.set(0.55, -0.45, 0.42).applyQuaternion(_cutHeliQuat).normalize();
  _cutPoleLSlap.set(0.28, -0.42, 0.35).applyQuaternion(_cutHeliQuat).normalize();

  const strobeBlink = Math.sin(t * 7.2) > 0.45;
  rig.strobeMat.color.setHex(strobeBlink ? 0xff4033 : 0x52120e);
  rig.tailStrobeMat.color.setHex(strobeBlink ? 0xffffff : 0x3b444f);
  rig.cabinLight.intensity = 5.8 + (strobeBlink ? 0.45 : 0) + Math.sin(t * 21) * 0.12;

  // Starboard door opens t = 38.6..39.15; guards haul and hurl Elias out doorway t = 38.45..39.45
  const doorOpen = isAct1 ? clamp01((t - 38.6) / 0.55) : 1;
  const haul = isAct1 ? smoothstep01(clamp01((t - 38.45) / 0.65)) : 0;
  const shove = isAct1 ? clamp01((t - 38.9) / 0.48) : 0;
  const hurl = shove * shove;
  const doorSlideZ = Math.max(1.12, anchors.doorOpening.width * 0.92);
  rig.door.position.set(
    anchors.doorOpening.maxX + 0.06 * doorOpen,
    anchors.doorOpening.y,
    anchors.doorOpening.z + doorSlideZ * doorOpen,
  );
  rig.doorLight.intensity = 6.8 * doorOpen;
  rig.domeRed.intensity =
    1.35 + doorOpen * 2.4 * (0.5 + 0.5 * Math.sin(t * 16.0));

  // Skinned seated struggle, shoulder twist, torso buck, leg kicking, heavy hyperventilation & tied wrists
  const struggle = evaluateEliasStruggle(t, { isAct1 });
  const benchZ = anchors.aftBench.z;
  const floorY = anchors.cabinFloorY;
  const doorwayZ = anchors.doorOpening.z;

  rig.eliasRig.anim.playClipDirect('idle', 0.4, dt);
  rig.elias.visible = isAct1 && frame.ragdoll === null && t < 39.45;
  rig.elias.position.set(
    (anchors.doorOpening.maxX + 0.22) * hurl - 0.12 * u - 0.04 * d + struggle.shoulderTwistY * 0.04,
    floorY + 0.28 * clamp01(shove * 2),
    benchZ + (doorwayZ - benchZ) * shove,
  );
  rig.elias.rotation.set(
    0.22 * (u + d) + 0.65 * shove,
    struggle.shoulderTwistY * 0.35,
    -0.28 * u + 0.16 * d - 0.55 * hurl + struggle.torsoRollZ * 0.2,
  );
  rig.eliasRig.hips.position.set(
    struggle.shoulderTwistY * 0.05,
    0.44 + struggle.breathHeave * 0.16,
    0.04 + Math.max(0, struggle.torsoBuckX) * 0.05,
  );
  rig.eliasRig.hips.rotation.set(
    struggle.torsoBuckX * 0.25,
    struggle.shoulderTwistY * 0.45,
    struggle.torsoRollZ * 0.35,
  );
  rig.eliasRig.chestGroup.scale.set(1, 1, 1);
  rig.eliasRig.chestGroup.rotation.set(
    -0.08 + struggle.breathHeave + struggle.torsoBuckX * 0.85 - 0.36 * u - 0.14 * d - 0.25 * shove,
    struggle.shoulderTwistY * 0.9 + 0.22 * d,
    struggle.torsoRollZ * 0.8 - 0.18 * u + 0.16 * d,
  );
  rig.eliasRig.headGroup.rotation.set(
    -0.1 - struggle.breathHeave * 0.5 + struggle.headWhipX - 0.32 * u + 0.22 * d,
    struggle.headWhipY + 0.52 * d,
    struggle.headWhipZ + 0.24 * d,
  );
  applyTiedHandsPose(rig.eliasRig.skinnedRig.bones, 0, struggle.wristPullStrain, t);
  rig.eliasRig.leftLeg.rotation.set(1.32 + struggle.legKickL, 0, -0.06 - struggle.torsoRollZ * 0.25);
  rig.eliasRig.leftKnee.rotation.set(-1.32 - Math.abs(struggle.legKickL) * 0.45, 0, 0);
  rig.eliasRig.rightLeg.rotation.set(1.32 + struggle.legKickR, 0, 0.06 - struggle.torsoRollZ * 0.25);
  rig.eliasRig.rightKnee.rotation.set(-1.32 - Math.abs(struggle.legKickR) * 0.45, 0, 0);
  if (rig.eliasRig.skinnedRig.isElias60 && rig.eliasRig.skinnedRig.bones60) {
    applyFingerCurlToBones(rig.eliasRig.skinnedRig.bones60, 'l', 0.90);
    applyFingerCurlToBones(rig.eliasRig.skinnedRig.bones60, 'r', 0.90);
  }
  rig.elias.updateMatrixWorld(true);
  rig.eliasRig.skinnedRig.bones.leftUpperArm?.getWorldPosition(_cutElLShoulderW);
  rig.eliasRig.skinnedRig.bones.rightUpperArm?.getWorldPosition(_cutElRShoulderW);
  rig.eliasRig.chestGroup.getWorldPosition(_cutElChestW);
  rig.eliasRig.headGroup.getWorldPosition(_cutElHeadW);
  _cutElRibW.copy(_cutElChestW).lerp(_cutElLShoulderW, 0.55);

  rig.cabinSack.visible = rig.elias.visible && isAct1;
  rig.cabinSack.position.set(0, 0, 0);
  rig.cabinSack.rotation.set(0, 0, 0);
  rig.cabinZipTie.group.visible = rig.elias.visible && isAct1;
  if (rig.cabinZipTie.group.visible) {
    updateWristZipTieProp(
      rig.cabinZipTie,
      rig.eliasRig.skinnedRig.bones.leftHand,
      rig.eliasRig.skinnedRig.bones.rightHand,
      false,
    );
  }

  // Guard L (Warden at x=-0.48: faces -Z turned slightly inward (-Y) toward Elias, smooth collar comm tap 12.1..15.1s, 18.2s rib jab, doorway haul)
  const commTap = t >= 12.1 && t <= 15.1 ? Math.sin(((t - 12.1) / 3.0) * Math.PI) : 0;
  const rifleWindup = isAct1 && t >= 17.75 && t < 18.2 ? smoothstep01((t - 17.75) / 0.38) : 0;
  const rifleStrike = isAct1 && t >= 18.12 && t < 18.85 ? Math.exp(-Math.pow((t - 18.26) * 5.2, 2)) : 0;
  const wardenSpeak = isAct1 && t >= 12.3 && t <= 15.1 ? smoothstep01((t - 12.3) / 0.3) * (1 - smoothstep01((t - 14.8) / 0.3)) : 0;
  const wardenLean = clamp01(struggle.intensity * 0.35 + rifleStrike * 0.55 + haul * 0.7);

  rig.guardLRig.anim.playClipDirect('idle', 0.35, dt);
  rig.guardL.position.set(
    -0.48 + 0.26 * haul + 0.05 * rifleStrike,
    floorY,
    benchZ + (doorwayZ - benchZ) * 0.62 * shove,
  );
  rig.guardL.rotation.set(
    -0.14 * shove - 0.08 * rifleStrike,
    -0.14 - 0.12 * wardenSpeak - 0.48 * haul,
    0,
  );
  rig.guardLRig.hips.position.set(0, 0.44 + 0.36 * haul, 0.04);
  rig.guardLRig.hips.rotation.set(-0.08 * haul, 0, 0);
  rig.guardLRig.chestGroup.rotation.set(
    -0.04 - 0.10 * wardenLean - 0.12 * rifleStrike,
    -0.08 - 0.10 * wardenSpeak - 0.14 * rifleStrike + turbRoll * 1.1,
    turbRoll * 1.4 + 0.10 * rifleWindup - 0.16 * rifleStrike,
  );
  rig.guardLRig.headGroup.rotation.set(
    -0.03 + 0.05 * wardenSpeak - 0.08 * rifleStrike,
    -0.18 - 0.14 * wardenSpeak + Math.sin(t * 1.1) * 0.05,
    turbRoll * 0.8 + 0.04 * commTap,
  );
  rig.guardLRig.leftArm.rotation.set(0.32, 0.12, -0.14);
  rig.guardLRig.leftForearm.rotation.set(0.55, 0, 0);
  rig.guardLRig.rightArm.rotation.set(0.35, -0.14, 0.14);
  rig.guardLRig.rightForearm.rotation.set(0.55, 0, 0);
  rig.guardLRig.leftLeg.rotation.set(1.3 - 1.0 * haul, 0, -0.06);
  rig.guardLRig.leftKnee.rotation.set(-1.3 + 1.0 * haul, 0, 0);
  rig.guardLRig.rightLeg.rotation.set(1.3 - 1.0 * haul, 0, 0.06);
  rig.guardLRig.rightKnee.rotation.set(-1.3 + 1.0 * haul, 0, 0);
  rig.guardL.updateMatrixWorld(true);

  if (rig.elias.visible) {
    const glb = rig.guardLRig.skinnedRig.bones;
    // Warden Right Hand: active shoulder restraint -> windup -> 18.2s rib jab -> doorway haul
    _cutTargetW.copy(_cutElLShoulderW);
    if (rifleWindup > 0.01) {
      _cutAltW.set(-0.56, floorY + 0.88, benchZ - 0.06).applyMatrix4(rig.heli.matrixWorld);
      _cutTargetW.lerp(_cutAltW, rifleWindup * (1 - rifleStrike));
    }
    if (rifleStrike > 0.01) {
      _cutTargetW.lerp(_cutElRibW, rifleStrike);
    }
    if (glb.rightUpperArm && glb.rightForearm && glb.rightHand) {
      clampTargetToArmReach(glb.rightUpperArm, _cutTargetW, 0.45);
      solveTwoBoneIK(glb.rightUpperArm, glb.rightForearm, glb.rightHand, _cutTargetW, _cutPoleR);
    }

    // Warden Left Hand: carbine foregrip -> collar comm mic tap (12.1..15.1s) -> chest collar haul at doorway
    _cutTargetW.set(-0.44, floorY + 0.78, benchZ - 0.24).applyMatrix4(rig.heli.matrixWorld);
    if (commTap > 0.01) {
      _cutAltW.set(-0.54, floorY + 0.96, benchZ - 0.18).applyMatrix4(rig.heli.matrixWorld);
      _cutTargetW.lerp(_cutAltW, commTap);
    }
    if (haul > 0.02) {
      _cutTargetW.lerp(_cutElChestW, haul * 0.92);
    }
    if (glb.leftUpperArm && glb.leftForearm && glb.leftHand) {
      clampTargetToArmReach(glb.leftUpperArm, _cutTargetW, 0.45);
      solveTwoBoneIK(glb.leftUpperArm, glb.leftForearm, glb.leftHand, _cutTargetW, _cutPoleL);
    }
  }

  // Guard R (Tally at x=+0.48: faces -Z turned slightly inward (+Y) toward Elias, unmistakable 3-beat open-hand slap at 21.35..22.65s, unlatches door & hurls out)
  const nod = t >= 18.1 && t <= 19.8 ? Math.sin((t - 18.1) * Math.PI * 2.5) * 0.12 : 0;
  const slapWindup = isAct1 && t >= 21.35 && t < 22.05
    ? smoothstep01((t - 21.35) / 0.42) * (1 - smoothstep01((t - 21.92) / 0.13))
    : 0;
  const slapSnap = isAct1 && t >= 21.90 && t < 22.65
    ? smoothstep01((t - 21.90) / 0.18) * (1 - smoothstep01((t - 22.22) / 0.43))
    : 0;
  const slapSwing = isAct1 && t >= 21.92 && t < 22.45
    ? smoothstep01((t - 21.92) / 0.22)
    : 0;
  const doorReach = isAct1 ? smoothstep01(clamp01((t - 37.7) / 0.75)) * (1 - smoothstep01(clamp01((t - 39.05) / 0.35))) : 0;

  const tallyLeanIn = clamp01(struggle.intensity * 0.35 + u * 0.45);
  rig.guardRRig.anim.playClipDirect('idle', 0.35, dt);
  rig.guardR.position.set(
    0.48 + 0.24 * haul - 0.14 * slapSnap,
    floorY,
    benchZ + (doorwayZ - benchZ) * 0.72 * shove,
  );
  rig.guardR.rotation.set(
    -0.10 * slapSnap - 0.12 * shove,
    0.16 + 0.22 * slapSnap - 0.62 * haul,
    0,
  );
  rig.guardRRig.hips.position.set(0, 0.44 + 0.38 * haul, 0.04);
  rig.guardRRig.hips.rotation.set(-0.08 * haul, 0, 0);
  rig.guardRRig.chestGroup.rotation.set(
    -0.04 - shove * 0.20 - 0.16 * slapSnap,
    0.10 - 0.18 * slapWindup + 0.26 * slapSnap - 0.22 * doorReach + turbRoll * 1.1,
    turbRoll * 1.4 + 0.08 * tallyLeanIn - 0.14 * slapWindup + 0.24 * slapSnap,
  );
  rig.guardRRig.headGroup.rotation.set(
    -0.04 - nod - 0.06 * slapSnap,
    0.18 + 0.14 * slapSnap - 0.35 * doorReach + Math.sin(t * 0.95) * 0.05,
    turbRoll * 0.8,
  );
  rig.guardRRig.leftArm.rotation.set(0.34, 0.14, -0.14);
  rig.guardRRig.leftForearm.rotation.set(0.55, 0, 0);
  rig.guardRRig.rightArm.rotation.set(0.32, -0.12, 0.14);
  rig.guardRRig.rightForearm.rotation.set(0.55, 0, 0);
  rig.guardRRig.leftLeg.rotation.set(1.3 - 1.0 * haul, 0, -0.06);
  rig.guardRRig.leftKnee.rotation.set(-1.3 + 1.0 * haul, 0, 0);
  rig.guardRRig.rightLeg.rotation.set(1.3 - 1.0 * haul, 0, 0.06);
  rig.guardRRig.rightKnee.rotation.set(-1.3 + 1.0 * haul, 0, 0);
  rig.guardR.updateMatrixWorld(true);

  if (rig.elias.visible) {
    const grb = rig.guardRRig.skinnedRig.bones;
    // Tally Left Hand: rests on Elias's right shoulder -> wide visible windup out/up -> fast open-hand slap across Elias's sacked cheek -> settles back
    _cutTargetW.copy(_cutElRShoulderW);
    if (slapWindup > 0.01) {
      _cutAltW.set(0.54, floorY + 1.15, benchZ - 0.30).applyMatrix4(rig.heli.matrixWorld);
      _cutTargetW.lerp(_cutAltW, slapWindup);
    }
    if (slapSnap > 0.01) {
      _cutSlapStartW.set(0.54, floorY + 1.15, benchZ - 0.30).applyMatrix4(rig.heli.matrixWorld);
      _cutSlapEndW.set(-0.04, floorY + 1.04, benchZ - 0.30).applyMatrix4(rig.heli.matrixWorld);
      _cutSlapEndW.lerp(_cutElHeadW, 0.65);
      _cutAltW.copy(_cutSlapStartW).lerp(_cutSlapEndW, slapSwing);
      _cutTargetW.lerp(_cutAltW, slapSnap);
    }
    const activeSlapPole = slapWindup > 0.05 || slapSnap > 0.05 ? _cutPoleLSlap : _cutPoleL;
    const slapMaxReach = slapWindup > 0.05 || slapSnap > 0.05 ? 0.54 : 0.46;
    if (grb.leftUpperArm && grb.leftForearm && grb.leftHand) {
      clampTargetToArmReach(grb.leftUpperArm, _cutTargetW, slapMaxReach);
      solveTwoBoneIK(grb.leftUpperArm, grb.leftForearm, grb.leftHand, _cutTargetW, activeSlapPole);
    }

    // Tally Right Hand: braces chest carbine -> reaches starboard door handle to slide open -> door frame brace
    _cutTargetW.set(0.44, floorY + 0.78, benchZ - 0.24).applyMatrix4(rig.heli.matrixWorld);
    if (doorReach > 0.01) {
      _cutAltW
        .set(
          anchors.doorOpening.maxX - 0.10,
          anchors.doorOpening.y - 0.04,
          rig.door.position.z - 0.18,
        )
        .applyMatrix4(rig.heli.matrixWorld);
      _cutTargetW.lerp(_cutAltW, doorReach);
    }
    if (grb.rightUpperArm && grb.rightForearm && grb.rightHand) {
      clampTargetToArmReach(grb.rightUpperArm, _cutTargetW, 0.46);
      solveTwoBoneIK(grb.rightUpperArm, grb.rightForearm, grb.rightHand, _cutTargetW, _cutPoleR);
    }
  }

  // Exterior Elias: doorway freefall/impact/stunned lie (ragdoll) + broken-wall sack scrape & wrist snap
  const rag = frame.ragdoll;
  const inWakeupUnbind = isAct1 && rag === null && !frame.hands && t >= 52.8;
  const showExteriorElias = (rag !== null || inWakeupUnbind) && !frame.hands;
  rig.dropEliasRig.group.visible = showExteriorElias;
  rig.dropZipTie.group.visible = showExteriorElias && isAct1;
  rig.fallenSack.visible = isAct1 && t >= 54.70 && !frame.hands;

  if (showExteriorElias && rag) {
    const recoveryClip = !rag.grounded
      ? 'fall'
      : frame.sceneId === 'act1_scene1_drop'
        ? 'crouchIdle'
        : 'getUp';
    rig.dropEliasRig.anim.playClipDirect(recoveryClip, 0.48, dt);

    rig.dropEliasRig.group.position.set(rag.pos.x, rag.pos.y, rag.pos.z);
    rig.dropEliasRig.group.rotation.order = 'YXZ';
    rig.dropEliasRig.group.rotation.set(rag.rootRot.x, rag.rootRot.y, rag.rootRot.z);

    applyRagdollPoseToBones(
      rig.dropEliasRig.skinnedRig.bones,
      rig.dropEliasRig.skinnedRig.restPositions,
      rag,
    );
    if (rag.handsTied) {
      applyTiedHandsPose(rig.dropEliasRig.skinnedRig.bones, 0, 0.28, t);
    }
    if (rig.dropEliasRig.skinnedRig.isElias60 && rig.dropEliasRig.skinnedRig.bones60) {
      const fingerCurl = rag.handsTied ? 0.90 : rag.grounded ? 0.36 : 0.22;
      applyFingerCurlToBones(rig.dropEliasRig.skinnedRig.bones60, 'l', fingerCurl);
      applyFingerCurlToBones(rig.dropEliasRig.skinnedRig.bones60, 'r', fingerCurl);
    }
    rig.dropSack.visible = isAct1;
    rig.dropSack.position.set(0, 0, 0);
    rig.dropSack.rotation.set(0, 0, 0);
    if (rig.dropZipTie.group.visible) {
      updateWristZipTieProp(
        rig.dropZipTie,
        rig.dropEliasRig.skinnedRig.bones.leftHand,
        rig.dropEliasRig.skinnedRig.bones.rightHand,
        false,
      );
    }
  } else if (showExteriorElias && inWakeupUnbind) {
    // 52.8..53.75 walk to broken wall -> 53.75..54.70 scrape sack off head -> 54.70..56.0 yank & snap zip tie
    const walkU = smoothstep01(clamp01((t - 52.8) / 0.95));
    const atWall = t >= 53.75;
    const scrapeU = smoothstep01(clamp01((t - 54.05) / 0.65));
    const sackDropped = t >= 54.70;
    const yankPullU = t >= 54.75 && t < 55.45 ? smoothstep01(clamp01((t - 54.75) / 0.7)) : 0;
    const handsSnapped = t >= 55.45;
    const snapRecoilU = handsSnapped ? smoothstep01(clamp01((t - 55.45) / 0.18)) : 0;

    const clipName = !atWall ? 'walk' : 'idle';
    rig.dropEliasRig.anim.playClipDirect(clipName, 0.85, dt);

    const startYaw = 3.5185837720205684;
    const wallYaw = -Math.PI * 0.48 + Math.PI * 2;
    const curYaw = startYaw + (wallYaw - startYaw) * walkU;
    rig.dropEliasRig.group.position.set(
      ELIAS_DROP_POS.x + (3.30 - ELIAS_DROP_POS.x) * walkU,
      ELIAS_DROP_POS.y,
      ELIAS_DROP_POS.z + (12.45 - ELIAS_DROP_POS.z) * walkU,
    );
    rig.dropEliasRig.group.rotation.order = 'YXZ';
    rig.dropEliasRig.group.rotation.set(0, curYaw, 0);

    const b = rig.dropEliasRig.skinnedRig.bones;
    b.hips.position.y = rig.dropEliasRig.skinnedRig.restPositions.hips[1];

    if (atWall && !sackDropped) {
      // Lean sacked head onto broken wall lip and scrape upward until burlap hood catches & peels backward off head
      const leanWall = smoothstep01(clamp01((t - 53.75) / 0.25));
      b.spine.rotation.x -= 0.16 * leanWall;
      b.chest.rotation.x -= 0.24 * leanWall;
      b.head.rotation.x = -0.32 * leanWall + 0.58 * scrapeU;
      b.head.rotation.y = -0.22 + 0.38 * scrapeU;
      b.head.rotation.z = -0.18 * Math.sin(scrapeU * Math.PI);
    } else if (sackDropped) {
      // Uncovered head catches breath & braces as wrists tug against zip tie until snap recoil
      const shake = handsSnapped ? (1 - snapRecoilU) * 0.25 : yankPullU * Math.sin(t * 22) * 0.12;
      b.spine.rotation.x -= yankPullU * 0.12;
      b.chest.rotation.x -= yankPullU * 0.18 - snapRecoilU * 0.14;
      b.chest.rotation.y += shake;
      b.head.rotation.x = 0.14 - snapRecoilU * 0.22;
      b.head.rotation.y = -0.35 + shake * 0.5;
    }

    const wristStrain = !handsSnapped ? 0.35 + yankPullU * 0.65 : 1 - snapRecoilU;
    applyTiedHandsPose(b, snapRecoilU, wristStrain, t);

    if (rig.dropEliasRig.skinnedRig.isElias60 && rig.dropEliasRig.skinnedRig.bones60) {
      const fCurl = handsSnapped ? 0.9 - snapRecoilU * 0.48 : 0.90;
      applyFingerCurlToBones(rig.dropEliasRig.skinnedRig.bones60, 'l', fCurl);
      applyFingerCurlToBones(rig.dropEliasRig.skinnedRig.bones60, 'r', fCurl);
    }

    rig.dropSack.visible = !sackDropped;
    if (!sackDropped) {
      rig.dropSack.position.set(0.06 * scrapeU, 0.14 * scrapeU, 0.12 * scrapeU);
      rig.dropSack.rotation.set(0.45 * scrapeU, 0, -0.38 * scrapeU);
    }
    updateWristZipTieProp(rig.dropZipTie, b.leftHand, b.rightHand, handsSnapped);
  } else {
    rig.dropSack.visible = false;
  }

  // Pilot (instrument scan, cyclic stick inputs & cabin shoulder check during shouts/door open)
  const pilotGlanceBack =
    isAct1 && ((t >= 15.4 && t <= 18.6) || (t >= 37.5 && t <= 39.45))
      ? smoothstep01(clamp01((t < 20 ? (t - 15.4) / 0.35 : (t - 37.5) / 0.35))) *
        (1 - smoothstep01(clamp01((t < 20 ? (t - 18.2) / 0.4 : (t - 39.1) / 0.35))))
      : 0;
  const panelScan = isAct1 && t >= 24.0 && t <= 35.0 ? Math.sin(t * 1.4) * 0.12 : 0;
  rig.pilotRig.anim.playClipDirect('idle', 0.35, dt);
  rig.pilotRig.hips.position.set(0, 0.44, 0.04);
  rig.pilotRig.hips.rotation.set(0, 0, 0);
  rig.pilotRig.chestGroup.rotation.set(
    -0.08 + panelScan * 0.35,
    Math.sin(t * 0.6) * 0.08 - 0.24 * pilotGlanceBack + turbRoll,
    turbRoll * 1.6,
  );
  rig.pilotRig.headGroup.rotation.set(
    -0.08 - 0.16 * Math.abs(panelScan),
    Math.sin(t * 1.1) * 0.16 - 0.72 * pilotGlanceBack,
    0,
  );
  rig.pilotRig.leftArm.rotation.set(0.58 + Math.sin(t * 2.1) * 0.04, 0.14, -0.14);
  rig.pilotRig.leftForearm.rotation.set(0.82, 0, 0);
  rig.pilotRig.rightArm.rotation.set(0.65 + turbPitch * 3.0, 0, 0.1 + turbRoll * 2.5);
  rig.pilotRig.rightForearm.rotation.set(0.75, 0, 0);
  rig.pilotRig.leftLeg.rotation.set(1.28, 0, -0.08);
  rig.pilotRig.leftKnee.rotation.set(-1.28, 0, 0);
  rig.pilotRig.rightLeg.rotation.set(1.28, 0, 0.08);
  rig.pilotRig.rightKnee.rotation.set(-1.28, 0, 0);

  const hasPs2Model = rig.ps2HeliRig !== null;
  rig.proceduralExterior.visible = !hasPs2Model;
  rig.proceduralCabinShell.visible = !hasPs2Model;
  rig.cabin.visible = true;
  if (rig.ps2HeliRig) {
    rig.ps2HeliRig.group.visible = true;
    stepPs2HelicopterRotors(rig.ps2HeliRig, dt, 38 * frame.timeScale, 55 * frame.timeScale);
    applyPs2HelicopterDoorOpen(rig.ps2HeliRig, doorOpen);
  }

  rig.rotor.rotation.y += dt * 38 * frame.timeScale;
  rig.tailRotor.rotation.z += dt * 55 * frame.timeScale;

  // Open-door wind & rotor-wash dust streaks whipping into cabin during breach
  const windActive = h.visible && doorOpen > 0.04 && (isAct1 ? t < 47.0 : t < 3.6);
  rig.doorWindGroup.visible = windActive;
  rig.doorWindMat.opacity = windActive ? doorOpen * 0.34 : 0;
  if (windActive) {
    for (let i = 0; i < rig.doorWindStreaks.length; i++) {
      const s = rig.doorWindStreaks[i];
      const phase = ((t * (2.8 + (i % 4) * 0.45) + i * 0.17) % 1 + 1) % 1;
      const laneZ = ((i % 5) - 2) * 0.24;
      const laneY = ((Math.floor(i / 5) % 4) - 1.5) * 0.34;
      s.position.set(
        anchors.doorOpening.maxX + 0.38 - phase * 1.55,
        anchors.doorOpening.y + laneY + Math.sin(phase * 6 + i) * 0.04,
        anchors.doorOpening.z + laneZ + phase * 0.55,
      );
    }
  }

  // Exterior searchbeam & +15m drop deck rotor downwash
  const beamOn = h.visible && (isAct1 ? t >= 24.0 : true);
  rig.searchBeam.visible = beamOn;
  rig.searchSpot.visible = beamOn;
  rig.searchLens.visible = h.visible;

  const washEnv = !h.visible
    ? 0
    : isAct1
      ? t >= 34.0 && t <= 47.7
        ? Math.sin(clamp01((t - 34.0) / 13.7) * Math.PI)
        : 0
      : t <= 3.8
        ? Math.sin(clamp01(t / 3.8) * Math.PI)
        : 0;
  rig.washRing.visible = washEnv > 0.02;
  rig.washMat.opacity = washEnv * 0.22;
  rig.washRing.scale.setScalar(0.85 + ((t * 1.6) % 1) * 0.55);

  const p = frame.pack;
  rig.pack.visible = p.visible;
  rig.pack.position.set(p.x, p.y, p.z);
  rig.pack.rotation.set(p.spin + 1.3 * Math.min(1, p.spin), 0.4, 0.3);
}
