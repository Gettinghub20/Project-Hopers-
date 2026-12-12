import { isHangingMoveState, type MovementState, type SurfaceMaterial } from './types';

export type ClimbAudioMaterial = 'metal_pipe' | 'wood_pole' | 'ladder_iron' | 'chain_fence';

interface SurfaceAcousticSpec {
  heelHz: number;
  heelDecayHz: number;
  toeHz: number;
  slapBandHz: number;
  gritBandHz: number;
  ringHz: number;
  ringMix: number;
  gritMix: number;
}

const SURFACE_SPECS: Record<SurfaceMaterial, SurfaceAcousticSpec> = {
  concrete: {
    heelHz: 86,
    heelDecayHz: 42,
    toeHz: 112,
    slapBandHz: 940,
    gritBandHz: 3800,
    ringHz: 0,
    ringMix: 0,
    gritMix: 0.72,
  },
  plaster: {
    heelHz: 74,
    heelDecayHz: 36,
    toeHz: 98,
    slapBandHz: 760,
    gritBandHz: 3100,
    ringHz: 0,
    ringMix: 0,
    gritMix: 0.58,
  },
  rust: {
    heelHz: 122,
    heelDecayHz: 62,
    toeHz: 146,
    slapBandHz: 1320,
    gritBandHz: 4100,
    ringHz: 268,
    ringMix: 0.24,
    gritMix: 0.62,
  },
  darkIron: {
    heelHz: 114,
    heelDecayHz: 56,
    toeHz: 138,
    slapBandHz: 1220,
    gritBandHz: 3900,
    ringHz: 215,
    ringMix: 0.28,
    gritMix: 0.54,
  },
  hazard: {
    heelHz: 102,
    heelDecayHz: 50,
    toeHz: 124,
    slapBandHz: 1080,
    gritBandHz: 3600,
    ringHz: 192,
    ringMix: 0.14,
    gritMix: 0.65,
  },
  ledgeRail: {
    heelHz: 128,
    heelDecayHz: 68,
    toeHz: 152,
    slapBandHz: 1360,
    gritBandHz: 4300,
    ringHz: 315,
    ringMix: 0.26,
    gritMix: 0.48,
  },
};

export interface TensionAudioParams {
  staminaStress: number;
  speedIntensity: number;
  tensionLevel: number;
  tensionDroneGain: number;
  tensionFilterHz: number;
  tensionDetuneCents: number;
  shimmerGain: number;
  shimmerFilterHz: number;
}

export interface FootstepAcousticParams {
  heelGain: number;
  toeDelaySec: number;
  toeGain: number;
  gritGain: number;
  clothGain: number;
  ringGain: number;
  heelHz: number;
  toeHz: number;
  gritBandHz: number;
  slapScale: number;
}

export interface StormWeatherAcousticParams {
  rainMistGain: number;
  rainPatterGain: number;
  rainMistHz: number;
  rainPatterHz: number;
  stormRumbleGain: number;
  stormWindGain: number;
  stormWindHz: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function jitter(amount = 0.08): number {
  return 1 + (Math.random() * 2 - 1) * amount;
}

/**
 * Pure acoustic parameter solver for walking, crouching, and sprinting footsteps.
 */
export function computeFootstepAcousticParams(
  intensity: number,
  isSprinting: boolean,
  isCrouching: boolean,
  surface: SurfaceMaterial,
): FootstepAcousticParams {
  const spec = SURFACE_SPECS[surface] ?? SURFACE_SPECS.concrete;
  const clamped = Math.max(0.2, Math.min(1.5, intensity));
  const crouchScale = isCrouching ? 0.28 : 1.0;
  const sprintBoost = isSprinting ? 1.28 : 1.0;

  return {
    heelGain: 0.26 * clamped * crouchScale * sprintBoost,
    toeDelaySec: isSprinting ? 0.042 : isCrouching ? 0.088 : 0.058,
    toeGain: 0.15 * clamped * crouchScale * (isSprinting ? 1.22 : 0.92),
    gritGain: 0.12 * clamped * spec.gritMix * crouchScale * (isSprinting ? 1.35 : 1.0),
    clothGain: (isSprinting ? 0.085 : isCrouching ? 0.018 : 0.036) * clamped,
    ringGain: spec.ringMix * 0.1 * clamped * crouchScale,
    heelHz: spec.heelHz * (isSprinting ? 1.08 : isCrouching ? 0.82 : 1.0),
    toeHz: spec.toeHz * (isSprinting ? 1.06 : isCrouching ? 0.84 : 1.0),
    gritBandHz: spec.gritBandHz * (isSprinting ? 1.12 : isCrouching ? 0.68 : 1.0),
    slapScale: isCrouching ? 0.62 : isSprinting ? 1.08 : 1.0,
  };
}

/**
 * Pure acoustic mix curves for multi-layered rainfall and cloud-storm wind/rumble.
 */
export function computeStormWeatherAudioParams(
  rainIntensity: number,
  cloudFullness: number,
  windSpeed: number,
  moveAirSpeed: number,
  altitude: number,
): StormWeatherAcousticParams {
  const rain = clamp01(rainIntensity);
  const cloud = clamp01(cloudFullness);
  const gust = clamp01(windSpeed / 12);
  const airRatio = clamp01(moveAirSpeed / 8.5);
  const altBoost = clamp01(altitude / 18);

  const rainCurve = Math.pow(rain, 1.15);
  return {
    rainMistGain: rainCurve * 0.2,
    rainPatterGain: rain * (0.12 + rainCurve * 0.16),
    rainMistHz: 2900 + rain * 2600,
    rainPatterHz: 1350 + rain * 1150,
    stormRumbleGain: clamp01(cloud * 0.55 + rain * 0.45) * 0.11,
    stormWindGain:
      0.015 + gust * 0.055 + cloud * 0.028 + airRatio * 0.095 + altBoost * 0.03,
    stormWindHz: 200 + gust * 310 + airRatio * 510 + altBoost * 140,
  };
}

/**
 * Computes continuous horror tension audio layer parameters from stamina,
 * movement speed, state, and night darkness (no heartbeat or breathing SFX).
 */
export function computeTensionAudioParams(
  staminaRatio: number,
  horizSpeed: number,
  verticalSpeed: number,
  moveState: MovementState,
  nightFactor = 0,
): TensionAudioParams {
  const stam = clamp01(staminaRatio);
  const baseFatigue = clamp01((0.75 - stam) / 0.75);
  let staminaStress = Math.pow(baseFatigue, 1.3);

  if (moveState === 'collapsed' || moveState === 'dead_splat') {
    staminaStress = Math.max(staminaStress, 0.94);
  } else if (
    (isHangingMoveState(moveState) ||
      moveState === 'pipeClimbing' ||
      moveState === 'ladderClimbing' ||
      moveState === 'fenceClimbing') &&
    stam < 0.48
  ) {
    staminaStress = Math.min(1, staminaStress + 0.16);
  }

  const airDrop = Math.max(0, -verticalSpeed - 2.6) / 10.5;
  const speedRatio = clamp01(horizSpeed / 6.8);
  const speedIntensity = clamp01(
    moveState === 'crouching'
      ? speedRatio * 0.24
      : Math.max(speedRatio, airDrop * 0.9),
  );

  const tensionLevel = clamp01(
    staminaStress * 0.66 + speedIntensity * 0.42 + clamp01(nightFactor) * 0.14,
  );

  const tensionDroneGain =
    0.005 +
    staminaStress * 0.075 +
    speedIntensity * 0.038 +
    clamp01(nightFactor) * 0.014;
  const tensionFilterHz = 88 + tensionLevel * 320 + speedIntensity * 120;
  const tensionDetuneCents = 8 + staminaStress * 32 + speedIntensity * 14;

  const shimmerGain =
    tensionLevel > 0.22
      ? (tensionLevel - 0.22) * (0.03 + speedIntensity * 0.022)
      : 0;
  const shimmerFilterHz = 580 + speedIntensity * 900 + staminaStress * 400;

  return {
    staminaStress,
    speedIntensity,
    tensionLevel,
    tensionDroneGain,
    tensionFilterHz,
    tensionDetuneCents,
    shimmerGain,
    shimmerFilterHz,
  };
}

function crossfadeLoopBuffer(data: Float32Array, fadeSamples = 2400): void {
  const len = data.length;
  const n = Math.min(fadeSamples, Math.floor(len * 0.15));
  if (n <= 1) return;
  const tail = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    tail[i] = data[len - n + i];
  }
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const fadeIn = Math.sin(t * Math.PI * 0.5);
    const fadeOut = Math.cos(t * Math.PI * 0.5);
    data[i] = data[i] * fadeIn + tail[i] * fadeOut;
    data[len - n + i] *= fadeOut;
  }
}

const MAX_ACTIVE_VOICES = 20;

export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;

  // Multi-layered weather & storm buses
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private stormRumbleGain: GainNode | null = null;
  private rainMistGain: GainNode | null = null;
  private rainMistFilter: BiquadFilterNode | null = null;
  private rainPatterGain: GainNode | null = null;
  private rainPatterFilter: BiquadFilterNode | null = null;
  private nightAirGain: GainNode | null = null;

  // Stamina/speed tension bus (ambient drone + airy shimmer only; zero breathing/heartbeat)
  private tensionDroneGain: GainNode | null = null;
  private tensionFilter: BiquadFilterNode | null = null;
  private tensionOscDetune: OscillatorNode | null = null;
  private shimmerGain: GainNode | null = null;
  private shimmerFilter: BiquadFilterNode | null = null;

  // Textured seamless loop buffers
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private dropletNoiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private masterVolume = 0.78;
  private paused = true;
  private footSide = -1;
  private climbHandSide = -1;
  private activeVoices = 0;
  private lastWeatherAudioMs = 0;
  private lastTensionAudioMs = 0;

  // Weather tracking (updated seamlessly from world state)
  private currentRainIntensity = 0;
  private currentCloudFullness = 0.2;
  private currentWindSpeed = 2.0;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    this.syncMasterGain();
  }

  public setActive(active: boolean): void {
    this.paused = !active;
    if (active) {
      this.ensureInitialized();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
    this.syncMasterGain();
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : this.masterVolume;
    this.masterGain.gain.setTargetAtTime(target, now, 0.05);

    if (this.muted || this.paused) {
      this.windGain?.gain.setTargetAtTime(0, now, 0.14);
      this.stormRumbleGain?.gain.setTargetAtTime(0, now, 0.16);
      this.rainMistGain?.gain.setTargetAtTime(0, now, 0.14);
      this.rainPatterGain?.gain.setTargetAtTime(0, now, 0.14);
      this.nightAirGain?.gain.setTargetAtTime(0, now, 0.18);
      this.tensionDroneGain?.gain.setTargetAtTime(0, now, 0.12);
      this.shimmerGain?.gain.setTargetAtTime(0, now, 0.1);
    }
  }

  public setRainIntensity(intensity: number): void {
    this.currentRainIntensity = clamp01(intensity);
    this.applyWeatherMix(0, 0);
  }

  public setStormConditions(cloudFullness: number, windSpeed: number): void {
    this.currentCloudFullness = clamp01(cloudFullness);
    this.currentWindSpeed = Math.max(0, windSpeed);
  }

  private applyWeatherMix(moveAirSpeed: number, altitude: number): void {
    if (
      !this.ctx ||
      !this.rainMistGain ||
      !this.rainMistFilter ||
      !this.rainPatterGain ||
      !this.rainPatterFilter ||
      !this.stormRumbleGain ||
      !this.windGain ||
      !this.windFilter
    ) {
      return;
    }
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastWeatherAudioMs < 40) return;
    this.lastWeatherAudioMs = nowMs;

    const now = this.ctx.currentTime;
    if (this.muted || this.paused) {
      this.rainMistGain.gain.setTargetAtTime(0, now, 0.2);
      this.rainPatterGain.gain.setTargetAtTime(0, now, 0.2);
      this.stormRumbleGain.gain.setTargetAtTime(0, now, 0.2);
      return;
    }
    const mix = computeStormWeatherAudioParams(
      this.currentRainIntensity,
      this.currentCloudFullness,
      this.currentWindSpeed,
      moveAirSpeed,
      altitude,
    );
    this.rainMistGain.gain.setTargetAtTime(mix.rainMistGain, now, 0.24);
    this.rainMistFilter.frequency.setTargetAtTime(mix.rainMistHz, now, 0.24);
    this.rainPatterGain.gain.setTargetAtTime(mix.rainPatterGain, now, 0.22);
    this.rainPatterFilter.frequency.setTargetAtTime(mix.rainPatterHz, now, 0.22);
    this.stormRumbleGain.gain.setTargetAtTime(mix.stormRumbleGain, now, 0.35);
    this.windGain.gain.setTargetAtTime(mix.stormWindGain, now, 0.16);
    this.windFilter.frequency.setTargetAtTime(mix.stormWindHz, now, 0.16);
  }

  public updateAmbience(
    horizSpeed: number,
    verticalSpeed: number,
    altitude: number,
    nightFactor: number,
  ): void {
    if (this.muted || this.paused || !this.ctx || !this.nightAirGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const airSpeed = Math.hypot(horizSpeed, verticalSpeed * 0.85);
    this.applyWeatherMix(airSpeed, altitude);

    const targetNight = 0.01 + clamp01(nightFactor) * 0.022;
    this.nightAirGain.gain.setTargetAtTime(targetNight, now, 0.35);
  }

  public updateTensionLayer(
    _dt: number,
    staminaRatio: number,
    horizSpeed: number,
    verticalSpeed: number,
    moveState: MovementState,
    nightFactor = 0,
  ): TensionAudioParams {
    const params = computeTensionAudioParams(
      staminaRatio,
      horizSpeed,
      verticalSpeed,
      moveState,
      nightFactor,
    );
    if (
      this.muted ||
      this.paused ||
      !this.ctx ||
      !this.tensionDroneGain ||
      !this.tensionFilter ||
      !this.tensionOscDetune ||
      !this.shimmerGain ||
      !this.shimmerFilter
    ) {
      return params;
    }
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastTensionAudioMs < 40) return params;
    this.lastTensionAudioMs = nowMs;

    const now = this.ctx.currentTime;
    this.tensionDroneGain.gain.setTargetAtTime(params.tensionDroneGain, now, 0.16);
    this.tensionFilter.frequency.setTargetAtTime(params.tensionFilterHz, now, 0.14);
    this.tensionOscDetune.detune.setTargetAtTime(
      params.tensionDetuneCents,
      now,
      0.16,
    );

    this.shimmerGain.gain.setTargetAtTime(params.shimmerGain, now, 0.14);
    this.shimmerFilter.frequency.setTargetAtTime(params.shimmerFilterHz, now, 0.14);

    return params;
  }

  private ensureInitialized(): void {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext;
    try {
      ctx = new AudioCtx({ latencyHint: 'playback' });
    } catch {
      ctx = new AudioCtx();
    }

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : this.masterVolume;

    const dcBlocker = ctx.createBiquadFilter();
    dcBlocker.type = 'highpass';
    dcBlocker.frequency.value = 26;
    dcBlocker.Q.value = 0.7;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 5.5;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.16;

    master.connect(dcBlocker);
    dcBlocker.connect(compressor);
    compressor.connect(ctx.destination);

    const dryBus = ctx.createGain();
    dryBus.gain.value = 0.92;
    dryBus.connect(master);

    // Smooth concrete courtyard early-reflection reverb (band-limited so low mud never clips)
    const wetBus = ctx.createGain();
    wetBus.gain.value = 0.18;
    const irLen = Math.floor(ctx.sampleRate * 0.68);
    const irBuf = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const chData = irBuf.getChannelData(ch);
      for (let i = 0; i < irLen; i++) {
        const t = i / irLen;
        const env = Math.pow(1 - t, 3.0) * Math.min(1, i / 180);
        chData[i] = (Math.random() * 2 - 1) * env * 0.24;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.normalize = true;
    convolver.buffer = irBuf;
    const wetHighPass = ctx.createBiquadFilter();
    wetHighPass.type = 'highpass';
    wetHighPass.frequency.value = 150;
    const wetFilter = ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.value = 2800;
    wetBus.connect(wetHighPass);
    wetHighPass.connect(convolver);
    convolver.connect(wetFilter);
    wetFilter.connect(master);

    // Build 3 seamless crossfaded 3.2s noise textures (zero 3s loop clicks & zero single-sample spikes)
    const bufSize = Math.floor(ctx.sampleRate * 3.2);
    const pinkNoiseBuffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const whiteNoiseBuffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const dropletNoiseBuffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);

    const pinkData = pinkNoiseBuffer.getChannelData(0);
    const whiteData = whiteNoiseBuffer.getChannelData(0);
    const dropData = dropletNoiseBuffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      whiteData[i] = white * 0.72;

      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const pink = Math.max(-0.95, Math.min(0.95, (b0 + b1 + b2 + white * 0.16) * 1.65));
      pinkData[i] = pink;
      dropData[i] = pink * 0.35;
    }

    // Add smooth raised-cosine windowed micro-droplets (2–5ms grains, zero harsh 1-sample clicks)
    const dropletCount = 460;
    for (let d = 0; d < dropletCount; d++) {
      const grainLen = Math.floor(ctx.sampleRate * (0.002 + Math.random() * 0.0032));
      const startIdx = Math.floor(Math.random() * (bufSize - grainLen - 1));
      const freq = 900 + Math.random() * 2200;
      const amp = 0.25 + Math.random() * 0.38;
      for (let j = 0; j < grainLen; j++) {
        const w = 0.5 * (1 - Math.cos((2 * Math.PI * j) / Math.max(1, grainLen - 1)));
        const tone = Math.sin((2 * Math.PI * freq * j) / ctx.sampleRate);
        const s = dropData[startIdx + j] + tone * w * amp;
        dropData[startIdx + j] = Math.max(-0.95, Math.min(0.95, s));
      }
    }

    crossfadeLoopBuffer(pinkData);
    crossfadeLoopBuffer(whiteData);
    crossfadeLoopBuffer(dropData);

    // 1) Storm wind & altitude air rush
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = pinkNoiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 260;
    windFilter.Q.value = 0.8;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(dryBus);
    windSrc.start();

    // 2) Cloud-storm heavy low rumble bed
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = pinkNoiseBuffer;
    rumbleSrc.loop = true;
    const rumbleLp = ctx.createBiquadFilter();
    rumbleLp.type = 'lowpass';
    rumbleLp.frequency.value = 135;
    const stormRumbleGain = ctx.createGain();
    stormRumbleGain.gain.value = 0;
    rumbleSrc.connect(rumbleLp);
    rumbleLp.connect(stormRumbleGain);
    stormRumbleGain.connect(dryBus);
    rumbleSrc.start();

    // 3) Rainfall layer A: Open-air high droplet mist
    const rainMistSrc = ctx.createBufferSource();
    rainMistSrc.buffer = pinkNoiseBuffer;
    rainMistSrc.loop = true;
    const rainMistFilter = ctx.createBiquadFilter();
    rainMistFilter.type = 'bandpass';
    rainMistFilter.frequency.value = 3400;
    rainMistFilter.Q.value = 0.5;
    const rainMistGain = ctx.createGain();
    rainMistGain.gain.value = 0;
    rainMistSrc.connect(rainMistFilter);
    rainMistFilter.connect(rainMistGain);
    rainMistGain.connect(dryBus);
    rainMistSrc.start();

    // 4) Rainfall layer B: Smooth windowed concrete & iron rain patter
    const rainPatterSrc = ctx.createBufferSource();
    rainPatterSrc.buffer = dropletNoiseBuffer;
    rainPatterSrc.loop = true;
    const rainPatterFilter = ctx.createBiquadFilter();
    rainPatterFilter.type = 'bandpass';
    rainPatterFilter.frequency.value = 1650;
    rainPatterFilter.Q.value = 0.75;
    const rainPatterGain = ctx.createGain();
    rainPatterGain.gain.value = 0;
    rainPatterSrc.connect(rainPatterFilter);
    rainPatterFilter.connect(rainPatterGain);
    rainPatterGain.connect(dryBus);
    rainPatterGain.connect(wetBus);
    rainPatterSrc.start();

    // Subtle night ambient air
    const nightAirGain = ctx.createGain();
    nightAirGain.gain.value = 0;
    const nightLp = ctx.createBiquadFilter();
    nightLp.type = 'lowpass';
    nightLp.frequency.value = 84;
    const nightOsc = ctx.createOscillator();
    nightOsc.type = 'sine';
    nightOsc.frequency.value = 43.65;
    nightOsc.connect(nightLp);
    nightLp.connect(nightAirGain);
    nightAirGain.connect(dryBus);
    nightOsc.start();

    // Dynamic horror tension drone (warm low-pass drone + soft air shimmer; zero heartbeat/breathing)
    const tensionFilter = ctx.createBiquadFilter();
    tensionFilter.type = 'lowpass';
    tensionFilter.frequency.value = 115;
    tensionFilter.Q.value = 1.1;
    const tensionDroneGain = ctx.createGain();
    tensionDroneGain.gain.value = 0;

    const tensionOscLow = ctx.createOscillator();
    tensionOscLow.type = 'triangle';
    tensionOscLow.frequency.value = 36.71;
    const tensionOscDetune = ctx.createOscillator();
    tensionOscDetune.type = 'triangle';
    tensionOscDetune.frequency.value = 55.0;
    tensionOscDetune.detune.value = 12;
    const subOscGain = ctx.createGain();
    subOscGain.gain.value = 0.62;
    tensionOscLow.connect(subOscGain);
    subOscGain.connect(tensionFilter);
    tensionOscDetune.connect(tensionFilter);
    tensionFilter.connect(tensionDroneGain);
    tensionDroneGain.connect(dryBus);
    tensionOscLow.start();
    tensionOscDetune.start();

    const shimmerSrc = ctx.createBufferSource();
    shimmerSrc.buffer = pinkNoiseBuffer;
    shimmerSrc.loop = true;
    const shimmerFilter = ctx.createBiquadFilter();
    shimmerFilter.type = 'bandpass';
    shimmerFilter.frequency.value = 680;
    shimmerFilter.Q.value = 1.35;
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0;
    shimmerSrc.connect(shimmerFilter);
    shimmerFilter.connect(shimmerGain);
    shimmerGain.connect(wetBus);
    shimmerGain.connect(dryBus);
    shimmerSrc.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.dryBus = dryBus;
    this.wetBus = wetBus;
    this.windGain = windGain;
    this.windFilter = windFilter;
    this.stormRumbleGain = stormRumbleGain;
    this.rainMistGain = rainMistGain;
    this.rainMistFilter = rainMistFilter;
    this.rainPatterGain = rainPatterGain;
    this.rainPatterFilter = rainPatterFilter;
    this.nightAirGain = nightAirGain;
    this.tensionDroneGain = tensionDroneGain;
    this.tensionFilter = tensionFilter;
    this.tensionOscDetune = tensionOscDetune;
    this.shimmerGain = shimmerGain;
    this.shimmerFilter = shimmerFilter;
    this.pinkNoiseBuffer = pinkNoiseBuffer;
    this.whiteNoiseBuffer = whiteNoiseBuffer;
    this.dropletNoiseBuffer = dropletNoiseBuffer;
    this.syncMasterGain();
  }

  private connectOutput(node: AudioNode, wetAmount = 0.24, pan = 0): AudioNode[] {
    if (!this.dryBus || !this.wetBus || !this.ctx) return [];
    const created: AudioNode[] = [];
    let out: AudioNode = node;
    if (
      Math.abs(pan) > 0.01 &&
      typeof this.ctx.createStereoPanner === 'function'
    ) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      out = panner;
      created.push(panner);
    }
    out.connect(this.dryBus);
    if (wetAmount > 0.01) {
      const send = this.ctx.createGain();
      send.gain.value = Math.min(0.65, wetAmount);
      out.connect(send);
      send.connect(this.wetBus);
      created.push(send);
    }
    return created;
  }

  private playFilteredBurst(params: {
    startTime: number;
    duration: number;
    buffer: AudioBuffer;
    filterType: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    gainPeak: number;
    attack?: number;
    wet?: number;
    pan?: number;
  }): void {
    if (!this.ctx || this.activeVoices >= MAX_ACTIVE_VOICES) return;
    const peak = Math.max(0.001, Math.min(0.65, params.gainPeak));
    if (peak <= 0.0015) return;

    const start = Math.max(this.ctx.currentTime + 0.005, params.startTime);
    const dur = Math.max(0.02, params.duration);
    const atk = Math.min(dur * 0.45, Math.max(0.004, params.attack ?? 0.008));

    const src = this.ctx.createBufferSource();
    src.buffer = params.buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = params.filterType;
    filter.Q.value = Math.min(2.4, Math.max(0.3, params.q ?? 1.1));
    const fStart = Math.max(40, Math.min(12000, params.freqStart));
    filter.frequency.setValueAtTime(fStart, start);
    if (params.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, Math.min(12000, params.freqEnd)),
        start + dur,
      );
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + atk);
    gain.gain.exponentialRampToValueAtTime(0.0004, start + dur);
    gain.gain.linearRampToValueAtTime(0, start + dur + 0.006);

    src.connect(filter);
    filter.connect(gain);
    const extraNodes = this.connectOutput(gain, params.wet ?? 0.2, params.pan ?? 0);

    this.activeVoices += 1;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
        extraNodes.forEach((n) => n.disconnect());
      } catch {
        // already disconnected
      }
    };

    const maxOffset = Math.max(0.05, params.buffer.duration - dur - 0.1);
    src.start(start, Math.random() * maxOffset, dur + 0.012);
  }

  private playDampedBody(params: {
    startTime: number;
    duration: number;
    freqStart: number;
    freqEnd: number;
    gainPeak: number;
    type?: OscillatorType;
    wet?: number;
    pan?: number;
  }): void {
    if (!this.ctx || this.activeVoices >= MAX_ACTIVE_VOICES) return;
    const peak = Math.max(0.001, Math.min(0.65, params.gainPeak));
    if (peak <= 0.0015) return;

    const start = Math.max(this.ctx.currentTime + 0.005, params.startTime);
    const dur = Math.max(0.025, params.duration);
    const fStart = Math.max(22, Math.min(8000, params.freqStart));
    const fEnd = Math.max(20, Math.min(8000, params.freqEnd));

    const osc = this.ctx.createOscillator();
    osc.type = params.type ?? 'sine';
    osc.frequency.setValueAtTime(fStart, start);
    osc.frequency.exponentialRampToValueAtTime(fEnd, start + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0004, start + dur);
    g.gain.linearRampToValueAtTime(0, start + dur + 0.006);

    osc.connect(g);
    const extraNodes = this.connectOutput(g, params.wet ?? 0.14, params.pan ?? 0);

    this.activeVoices += 1;
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        osc.disconnect();
        g.disconnect();
        extraNodes.forEach((n) => n.disconnect());
      } catch {
        // already disconnected
      }
    };

    osc.start(start);
    osc.stop(start + dur + 0.012);
  }

  // === 1. REALISTIC WALKING, STEALTH CROUCH & SPRINTING FOOTSTEPS ===

  public playFootstep(
    intensity = 1.0,
    isSprinting = false,
    isCrouching = false,
    surface: SurfaceMaterial = 'concrete',
  ): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.pinkNoiseBuffer ||
      !this.dropletNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const spec = SURFACE_SPECS[surface] ?? SURFACE_SPECS.concrete;
    const ac = computeFootstepAcousticParams(
      intensity,
      isSprinting,
      isCrouching,
      surface,
    );

    this.footSide *= -1;
    const pan = this.footSide * (isSprinting ? 0.14 : 0.08);

    // Stage A: Heel boot impact (low body thump + rubber/leather sole contact)
    this.playDampedBody({
      startTime: now,
      duration: isCrouching ? 0.095 : 0.085,
      freqStart: ac.heelHz * jitter(0.07),
      freqEnd: spec.heelDecayHz,
      gainPeak: ac.heelGain,
      type: 'sine',
      wet: isCrouching ? 0.06 : 0.14,
      pan,
    });
    this.playFilteredBurst({
      startTime: now,
      duration: isCrouching ? 0.065 : 0.052,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: spec.slapBandHz * ac.slapScale * jitter(0.1),
      freqEnd: spec.slapBandHz * ac.slapScale * 0.52,
      q: 1.2,
      gainPeak: ac.heelGain * (isCrouching ? 0.48 : 0.75),
      attack: isCrouching ? 0.012 : 0.004,
      wet: isCrouching ? 0.08 : 0.22,
      pan,
    });

    // Stage B: Forefoot / toe push-off (staggered 42-88ms later + surface grit crunch)
    const toeTime = now + ac.toeDelaySec;
    this.playDampedBody({
      startTime: toeTime,
      duration: 0.068,
      freqStart: ac.toeHz * jitter(0.08),
      freqEnd: spec.heelDecayHz * 1.12,
      gainPeak: ac.toeGain,
      type: 'triangle',
      wet: isCrouching ? 0.05 : 0.12,
      pan,
    });
    this.playFilteredBurst({
      startTime: toeTime,
      duration: isSprinting ? 0.075 : 0.062,
      buffer: this.dropletNoiseBuffer,
      filterType: 'bandpass',
      freqStart: ac.gritBandHz * jitter(0.12),
      freqEnd: ac.gritBandHz * 0.72,
      q: 1.35,
      gainPeak: ac.gritGain,
      attack: isCrouching ? 0.01 : 0.005,
      wet: isCrouching ? 0.1 : 0.24,
      pan,
    });

    // Metallic structure ring on iron/rust/rail surfaces
    if (spec.ringHz > 0 && ac.ringGain > 0.004) {
      this.playDampedBody({
        startTime: now,
        duration: 0.19,
        freqStart: spec.ringHz * jitter(0.05),
        freqEnd: spec.ringHz * 0.94,
        gainPeak: ac.ringGain,
        type: 'triangle',
        wet: 0.34,
        pan,
      });
    }

    // Trouser/jacket fabric swish between strides
    this.playFilteredBurst({
      startTime: now + (isSprinting ? 0.025 : 0.045),
      duration: isSprinting ? 0.11 : 0.085,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: isSprinting ? 1450 : 980,
      freqEnd: 580,
      q: 1.1,
      gainPeak: ac.clothGain,
      attack: 0.014,
      wet: 0.05,
      pan: pan * 0.6,
    });
  }

  // === 2. PARKOUR MOVEMENTS (JUMP, LANDING, SLIDE, ROLL, LEDGE, VAULT) ===

  public playJump(isLedgeKick = false): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer || !this.dropletNoiseBuffer) {
      return;
    }
    const now = this.ctx.currentTime;
    // Boot push-off crunch + low muscular snap + upward cloth brush
    this.playDampedBody({
      startTime: now,
      duration: 0.095,
      freqStart: isLedgeKick ? 132 : 108,
      freqEnd: 46,
      gainPeak: isLedgeKick ? 0.26 : 0.2,
      wet: 0.18,
    });
    this.playFilteredBurst({
      startTime: now,
      duration: 0.14,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: isLedgeKick ? 680 : 520,
      freqEnd: 1580,
      q: 0.95,
      gainPeak: isLedgeKick ? 0.14 : 0.1,
      attack: 0.012,
      wet: 0.16,
    });
    if (isLedgeKick) {
      this.playFilteredBurst({
        startTime: now + 0.012,
        duration: 0.09,
        buffer: this.dropletNoiseBuffer,
        filterType: 'bandpass',
        freqStart: 2800,
        freqEnd: 1400,
        q: 1.4,
        gainPeak: 0.11,
        wet: 0.3,
      });
    }
  }

  public playLanding(
    severity: number,
    surface: SurfaceMaterial = 'concrete',
    isHardLanding = false,
  ): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.pinkNoiseBuffer ||
      !this.dropletNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const sev = clamp01(severity);
    const spec = SURFACE_SPECS[surface] ?? SURFACE_SPECS.concrete;

    // Two-foot staggered landing slap + deep weight thud + pebble scatter + cloth puff
    [0, 0.026].forEach((offset, idx) => {
      const t = now + offset;
      const scale = idx === 0 ? 1.0 : 0.72;
      this.playDampedBody({
        startTime: t,
        duration: 0.18 + sev * 0.14,
        freqStart: (spec.heelHz + sev * 26) * (idx === 0 ? 1 : 0.9),
        freqEnd: 27,
        gainPeak: (0.22 + sev * 0.36) * scale,
        wet: 0.22,
        pan: idx === 0 ? -0.07 : 0.07,
      });
      this.playFilteredBurst({
        startTime: t,
        duration: 0.08 + sev * 0.09,
        buffer: this.pinkNoiseBuffer!,
        filterType: 'bandpass',
        freqStart: spec.slapBandHz * (1 - sev * 0.25),
        freqEnd: 340,
        q: 1.1,
        gainPeak: (0.14 + sev * 0.22) * scale,
        attack: 0.004,
        wet: 0.3,
        pan: idx === 0 ? -0.08 : 0.08,
      });
    });

    // Palm-on-surface touch thud during hard crouch landings
    if (isHardLanding) {
      this.playFilteredBurst({
        startTime: now + 0.068,
        duration: 0.09,
        buffer: this.pinkNoiseBuffer,
        filterType: 'bandpass',
        freqStart: spec.slapBandHz * 0.92,
        freqEnd: 420,
        q: 1.25,
        gainPeak: 0.16,
        attack: 0.004,
        wet: 0.24,
        pan: 0.18,
      });
    }

    // Loose gravel / dust scatter after heavier drops
    if (sev > 0.2) {
      this.playFilteredBurst({
        startTime: now + 0.045,
        duration: 0.18 + sev * 0.18,
        buffer: this.dropletNoiseBuffer,
        filterType: 'bandpass',
        freqStart: 3200,
        freqEnd: 1650,
        q: 1.3,
        gainPeak: 0.08 + sev * 0.12,
        attack: 0.015,
        wet: 0.35,
      });
    }
  }

  public playSkidStop(surface: SurfaceMaterial = 'concrete'): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.pinkNoiseBuffer ||
      !this.dropletNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const spec = SURFACE_SPECS[surface] ?? SURFACE_SPECS.concrete;
    [0, 0.095].forEach((offset, idx) => {
      const t = now + offset;
      this.playFilteredBurst({
        startTime: t,
        duration: 0.11,
        buffer: this.dropletNoiseBuffer!,
        filterType: 'bandpass',
        freqStart: spec.gritBandHz * (idx === 0 ? 0.9 : 0.72),
        freqEnd: spec.slapBandHz * 0.65,
        q: 1.4,
        gainPeak: idx === 0 ? 0.15 : 0.11,
        attack: 0.008,
        wet: 0.2,
        pan: idx === 0 ? -0.1 : 0.1,
      });
      this.playDampedBody({
        startTime: t,
        duration: 0.075,
        freqStart: spec.heelHz * (idx === 0 ? 1.04 : 0.92),
        freqEnd: spec.heelDecayHz,
        gainPeak: idx === 0 ? 0.16 : 0.12,
        wet: 0.14,
        pan: idx === 0 ? -0.08 : 0.08,
      });
    });
  }

  public playExertionBreath(intensity = 0.6): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const lvl = clamp01(intensity);
    this.playFilteredBurst({
      startTime: now,
      duration: 0.16 + lvl * 0.08,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 640 + lvl * 180,
      freqEnd: 340,
      q: 1.8,
      gainPeak: 0.055 + lvl * 0.05,
      attack: 0.018,
      wet: 0.06,
    });
  }

  public playSlide(): void {
    if (!this.muted && this.ctx && this.pinkNoiseBuffer && this.dropletNoiseBuffer) {
      const now = this.ctx.currentTime;
      // Knee-pad ground drop + sustained concrete/fabric friction sweep
      this.playDampedBody({
        startTime: now,
        duration: 0.12,
        freqStart: 96,
        freqEnd: 36,
        gainPeak: 0.24,
        wet: 0.16,
      });
      this.playFilteredBurst({
        startTime: now + 0.02,
        duration: 0.56,
        buffer: this.pinkNoiseBuffer,
        filterType: 'bandpass',
        freqStart: 1280,
        freqEnd: 340,
        q: 0.9,
        gainPeak: 0.18,
        attack: 0.025,
        wet: 0.28,
      });
      this.playFilteredBurst({
        startTime: now + 0.03,
        duration: 0.48,
        buffer: this.dropletNoiseBuffer,
        filterType: 'bandpass',
        freqStart: 3100,
        freqEnd: 1450,
        q: 1.2,
        gainPeak: 0.11,
        attack: 0.03,
        wet: 0.32,
      });
    }
  }

  public playRoll(isDive = false): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    if (isDive) {
      // Brisk forward dive air rush before hands catch ground
      this.playFilteredBurst({
        startTime: now,
        duration: 0.14,
        buffer: this.pinkNoiseBuffer,
        filterType: 'bandpass',
        freqStart: 420,
        freqEnd: 980,
        q: 0.9,
        gainPeak: 0.13,
        attack: 0.015,
        wet: 0.14,
      });
    }
    const touchOffset = isDive ? 0.065 : 0;
    // Palm catch -> shoulder-back ground roll -> fabric tumble -> boot plant
    this.playFilteredBurst({
      startTime: now + touchOffset,
      duration: 0.08,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: isDive ? 1120 : 950,
      freqEnd: 460,
      q: 1.3,
      gainPeak: isDive ? 0.19 : 0.16,
      wet: 0.18,
    });
    this.playDampedBody({
      startTime: now + touchOffset + 0.07,
      duration: 0.19,
      freqStart: isDive ? 96 : 88,
      freqEnd: 30,
      gainPeak: isDive ? 0.36 : 0.32,
      wet: 0.2,
    });
    this.playFilteredBurst({
      startTime: now + touchOffset + 0.055,
      duration: 0.44,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 460,
      freqEnd: 920,
      q: 1.0,
      gainPeak: 0.16,
      attack: 0.04,
      wet: 0.12,
    });
    this.playDampedBody({
      startTime: now + touchOffset + 0.36,
      duration: 0.1,
      freqStart: 94,
      freqEnd: 42,
      gainPeak: 0.18,
      wet: 0.16,
    });
  }

  public playLedgeGrab(): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.pinkNoiseBuffer ||
      !this.dropletNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    // Left & right gloved hands slamming onto concrete/iron ledge
    [0, 0.032].forEach((offset, idx) => {
      const t = now + offset;
      const pan = idx === 0 ? -0.22 : 0.22;
      this.playDampedBody({
        startTime: t,
        duration: 0.12,
        freqStart: 138 * jitter(0.06),
        freqEnd: 52,
        gainPeak: 0.24 * (idx === 0 ? 1 : 0.85),
        wet: 0.26,
        pan,
      });
      this.playFilteredBurst({
        startTime: t,
        duration: 0.09,
        buffer: this.dropletNoiseBuffer!,
        filterType: 'bandpass',
        freqStart: 2250,
        freqEnd: 1100,
        q: 1.4,
        gainPeak: 0.14,
        attack: 0.004,
        wet: 0.3,
        pan,
      });
    });
  }

  public playBraceScrape(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.playFilteredBurst({
      startTime: now,
      duration: 0.13,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 780 * jitter(0.08),
      freqEnd: 420,
      q: 1.5,
      gainPeak: 0.11,
      attack: 0.012,
      wet: 0.22,
    });
  }

  public playLedgeHopWindup(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.playFilteredBurst({
      startTime: now,
      duration: 0.11,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 560 * jitter(0.08),
      freqEnd: 920,
      q: 1.3,
      gainPeak: 0.09,
      attack: 0.015,
      wet: 0.18,
    });
    this.playDampedBody({
      startTime: now + 0.14,
      duration: 0.09,
      freqStart: 142 * jitter(0.06),
      freqEnd: 74,
      gainPeak: 0.16,
      wet: 0.18,
    });
  }

  public playDropToHang(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.playFilteredBurst({
      startTime: now + 0.04,
      duration: 0.14,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 920 * jitter(0.08),
      freqEnd: 510,
      q: 1.2,
      gainPeak: 0.095,
      attack: 0.012,
      wet: 0.2,
    });
    this.playDampedBody({
      startTime: now + 0.06,
      duration: 0.1,
      freqStart: 118 * jitter(0.05),
      freqEnd: 56,
      gainPeak: 0.14,
      wet: 0.2,
    });
  }

  public playShimmy(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.climbHandSide *= -1;
    const pan = this.climbHandSide * 0.26;
    this.playDampedBody({
      startTime: now,
      duration: 0.08,
      freqStart: 126 * jitter(0.08),
      freqEnd: 58,
      gainPeak: 0.15,
      wet: 0.22,
      pan,
    });
    this.playFilteredBurst({
      startTime: now,
      duration: 0.095,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 1480 * jitter(0.1),
      freqEnd: 820,
      q: 1.5,
      gainPeak: 0.11,
      attack: 0.006,
      wet: 0.25,
      pan,
    });
  }

  public playMantle(variant: 'fast' | 'slow' = 'fast'): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    // Forearm plant -> jacket chest brush -> top push-down & boot step
    this.playDampedBody({
      startTime: now,
      duration: 0.11,
      freqStart: 116,
      freqEnd: 46,
      gainPeak: 0.22,
      wet: 0.18,
    });
    this.playFilteredBurst({
      startTime: now + 0.04,
      duration: variant === 'slow' ? 0.42 : 0.26,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 780,
      freqEnd: 420,
      q: 1.1,
      gainPeak: variant === 'slow' ? 0.16 : 0.14,
      attack: 0.02,
      wet: 0.12,
    });
    this.playDampedBody({
      startTime: now + (variant === 'slow' ? 0.68 : 0.24),
      duration: 0.11,
      freqStart: 96,
      freqEnd: 40,
      gainPeak: 0.2,
      wet: 0.2,
    });
    if (variant === 'slow') {
      this.playExertionBreath(0.52);
    }
  }

  public playVault(
    variant: 'speedVault' | 'lazyVault' | 'kongVault' = 'speedVault',
  ): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    if (variant === 'kongVault') {
      // Twin-palm explosive slap + push-off air burst
      this.playDampedBody({
        startTime: now,
        duration: 0.11,
        freqStart: 158,
        freqEnd: 56,
        gainPeak: 0.28,
        wet: 0.24,
      });
      this.playDampedBody({
        startTime: now + 0.022,
        duration: 0.095,
        freqStart: 144,
        freqEnd: 52,
        gainPeak: 0.22,
        wet: 0.22,
      });
      this.playFilteredBurst({
        startTime: now + 0.04,
        duration: 0.32,
        buffer: this.pinkNoiseBuffer,
        filterType: 'bandpass',
        freqStart: 620,
        freqEnd: 1420,
        q: 0.85,
        gainPeak: 0.18,
        attack: 0.02,
        wet: 0.2,
      });
      return;
    }

    if (variant === 'lazyVault') {
      // Sequential two-hand plant & gentle slide rustle
      this.playDampedBody({
        startTime: now,
        duration: 0.085,
        freqStart: 122,
        freqEnd: 50,
        gainPeak: 0.2,
        wet: 0.2,
      });
      this.playDampedBody({
        startTime: now + 0.16,
        duration: 0.085,
        freqStart: 128,
        freqEnd: 54,
        gainPeak: 0.18,
        wet: 0.2,
      });
      this.playFilteredBurst({
        startTime: now + 0.04,
        duration: 0.34,
        buffer: this.pinkNoiseBuffer,
        filterType: 'bandpass',
        freqStart: 480,
        freqEnd: 920,
        q: 0.95,
        gainPeak: 0.13,
        attack: 0.02,
        wet: 0.18,
      });
      return;
    }

    this.playDampedBody({
      startTime: now,
      duration: 0.095,
      freqStart: 136,
      freqEnd: 54,
      gainPeak: 0.24,
      wet: 0.22,
    });
    this.playFilteredBurst({
      startTime: now + 0.03,
      duration: 0.28,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 540,
      freqEnd: 1240,
      q: 0.9,
      gainPeak: 0.15,
      attack: 0.02,
      wet: 0.18,
    });
  }

  // === 3. PIPE, ELECTRIC UTILITY POLE, LADDER & CHAIN-LINK FENCE FOLEY ===

  public playPipeGrab(kind: 'pipe' | 'utility_pole' = 'pipe'): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const isMetal = kind === 'pipe';
    this.playDampedBody({
      startTime: now,
      duration: isMetal ? 0.22 : 0.13,
      freqStart: isMetal ? 245 : 132,
      freqEnd: isMetal ? 165 : 64,
      gainPeak: 0.22,
      type: 'triangle',
      wet: 0.28,
    });
    this.playFilteredBurst({
      startTime: now,
      duration: 0.09,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: isMetal ? 1850 : 940,
      freqEnd: isMetal ? 980 : 480,
      q: isMetal ? 2.2 : 1.2,
      gainPeak: 0.14,
      wet: 0.26,
    });
  }

  public playPipeReach(kind: 'pipe' | 'utility_pole' = 'pipe'): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.climbHandSide *= -1;
    const pan = this.climbHandSide * 0.2;
    const isMetal = kind === 'pipe';

    // Alternating hand grip + cloth sleeve pull + subtle boot brace
    this.playDampedBody({
      startTime: now,
      duration: isMetal ? 0.16 : 0.11,
      freqStart: (isMetal ? 235 : 118) * jitter(0.08),
      freqEnd: isMetal ? 160 : 58,
      gainPeak: 0.17,
      type: 'triangle',
      wet: 0.25,
      pan,
    });
    this.playFilteredBurst({
      startTime: now,
      duration: 0.095,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: (isMetal ? 1680 : 880) * jitter(0.1),
      freqEnd: isMetal ? 900 : 460,
      q: isMetal ? 2.0 : 1.3,
      gainPeak: 0.11,
      attack: 0.008,
      wet: 0.22,
      pan,
    });
  }

  public playPipeSlideStep(
    speedNorm = 0.8,
    kind: 'pipe' | 'utility_pole' = 'pipe',
  ): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.25, Math.min(1.2, speedNorm));
    const isMetal = kind === 'pipe';
    this.playFilteredBurst({
      startTime: now,
      duration: 0.14,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: (isMetal ? 2250 : 1240) * jitter(0.09),
      freqEnd: isMetal ? 1620 : 840,
      q: isMetal ? 2.4 : 1.5,
      gainPeak: 0.11 * s,
      attack: 0.015,
      wet: 0.22,
    });
  }

  public playLadderStep(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.climbHandSide *= -1;
    const pan = this.climbHandSide * 0.18;

    // Boot sole tapping iron rung + gloved hand grip 30ms offset
    this.playDampedBody({
      startTime: now,
      duration: 0.14,
      freqStart: 280 * jitter(0.08),
      freqEnd: 175,
      gainPeak: 0.16,
      type: 'triangle',
      wet: 0.28,
      pan,
    });
    this.playFilteredBurst({
      startTime: now,
      duration: 0.055,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 1920 * jitter(0.1),
      freqEnd: 1120,
      q: 2.2,
      gainPeak: 0.1,
      attack: 0.003,
      wet: 0.25,
      pan,
    });
  }

  public playLadderSlidePulse(speedNorm = 0.85): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.3, Math.min(1.2, speedNorm));
    this.playFilteredBurst({
      startTime: now,
      duration: 0.13,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 2600 * jitter(0.08),
      freqEnd: 1950,
      q: 2.3,
      gainPeak: 0.12 * s,
      attack: 0.012,
      wet: 0.24,
    });
    this.playDampedBody({
      startTime: now + 0.02,
      duration: 0.055,
      freqStart: 320 * jitter(0.12),
      freqEnd: 210,
      gainPeak: 0.07 * s,
      type: 'triangle',
      wet: 0.2,
    });
  }

  public playFenceGrab(): void {
    this.playFenceRattle(1.0);
  }

  public playFenceStep(): void {
    this.playFenceRattle(0.68);
  }

  public playFenceSwingOver(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    this.playFenceRattle(1.1);
    this.playFilteredBurst({
      startTime: this.ctx.currentTime + 0.04,
      duration: 0.28,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 640,
      freqEnd: 1180,
      q: 1.0,
      gainPeak: 0.14,
      attack: 0.02,
      wet: 0.16,
    });
  }

  public playElectricShock(): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.whiteNoiseBuffer ||
      !this.dropletNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    // 60Hz/120Hz AC mains transformer hum + harsh arc crackle snap
    this.playDampedBody({
      startTime: now,
      duration: 0.22,
      freqStart: 120,
      freqEnd: 60,
      gainPeak: 0.26,
      type: 'sawtooth',
      wet: 0.22,
    });
    this.playDampedBody({
      startTime: now + 0.015,
      duration: 0.14,
      freqStart: 240 * jitter(0.08),
      freqEnd: 118,
      gainPeak: 0.16,
      type: 'square',
      wet: 0.24,
    });
    this.playFilteredBurst({
      startTime: now,
      duration: 0.18,
      buffer: this.whiteNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 4200 * jitter(0.1),
      freqEnd: 1650,
      q: 2.1,
      gainPeak: 0.28,
      attack: 0.002,
      wet: 0.3,
    });
    this.playFilteredBurst({
      startTime: now + 0.04,
      duration: 0.16,
      buffer: this.dropletNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 3600,
      freqEnd: 2100,
      q: 2.3,
      gainPeak: 0.2,
      attack: 0.004,
      wet: 0.34,
    });
  }

  private playFenceRattle(strength: number): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.dropletNoiseBuffer ||
      !this.pinkNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    this.climbHandSide *= -1;
    const pan = this.climbHandSide * 0.2;
    const lvl = Math.max(0.3, Math.min(1.3, strength));

    // Inharmonic galvanized wire mesh clinks + metallic rattle tail
    [495, 790, 1240].forEach((hz, idx) => {
      this.playDampedBody({
        startTime: now + idx * 0.014,
        duration: 0.18 - idx * 0.025,
        freqStart: hz * jitter(0.09),
        freqEnd: hz * 0.92,
        gainPeak: 0.055 * lvl * (1 - idx * 0.2),
        type: 'triangle',
        wet: 0.34,
        pan,
      });
    });
    this.playFilteredBurst({
      startTime: now,
      duration: 0.14 * lvl,
      buffer: this.dropletNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 2950 * jitter(0.1),
      freqEnd: 1850,
      q: 1.9,
      gainPeak: 0.12 * lvl,
      attack: 0.005,
      wet: 0.32,
      pan,
    });
  }

  // === 4. COLLAPSE, SPLAT, FLASHLIGHT & HUMAN LIFE SOUNDS ===

  public playCollapseSplat(): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.pinkNoiseBuffer ||
      !this.dropletNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    this.playDampedBody({
      startTime: now,
      duration: 0.26,
      freqStart: 92,
      freqEnd: 24,
      gainPeak: 0.44,
      wet: 0.26,
    });
    this.playFilteredBurst({
      startTime: now,
      duration: 0.24,
      buffer: this.pinkNoiseBuffer,
      filterType: 'lowpass',
      freqStart: 1200,
      freqEnd: 220,
      q: 0.9,
      gainPeak: 0.28,
      attack: 0.005,
      wet: 0.3,
    });
    this.playFilteredBurst({
      startTime: now + 0.04,
      duration: 0.26,
      buffer: this.dropletNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 2700,
      freqEnd: 1100,
      q: 1.2,
      gainPeak: 0.15,
      attack: 0.01,
      wet: 0.34,
    });
  }

  public playDeadSplat(): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.pinkNoiseBuffer ||
      !this.dropletNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    this.playDampedBody({
      startTime: now,
      duration: 0.36,
      freqStart: 105,
      freqEnd: 20,
      gainPeak: 0.56,
      wet: 0.32,
    });
    this.playFilteredBurst({
      startTime: now,
      duration: 0.32,
      buffer: this.pinkNoiseBuffer,
      filterType: 'lowpass',
      freqStart: 1550,
      freqEnd: 180,
      q: 0.9,
      gainPeak: 0.35,
      attack: 0.004,
      wet: 0.36,
    });
    this.playFilteredBurst({
      startTime: now + 0.03,
      duration: 0.34,
      buffer: this.dropletNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 3100,
      freqEnd: 950,
      q: 1.1,
      gainPeak: 0.22,
      attack: 0.008,
      wet: 0.38,
    });
  }

  public playGetUp(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.playFilteredBurst({
      startTime: now,
      duration: 0.28,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 780,
      q: 1.1,
      gainPeak: 0.12,
      attack: 0.03,
      wet: 0.14,
    });
    this.playDampedBody({
      startTime: now + 0.18,
      duration: 0.09,
      freqStart: 88,
      freqEnd: 42,
      gainPeak: 0.14,
      wet: 0.15,
    });
  }

  public playSlipExhausted(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.playFilteredBurst({
      startTime: now,
      duration: 0.22,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 2200,
      freqEnd: 720,
      q: 1.5,
      gainPeak: 0.18,
      attack: 0.008,
      wet: 0.28,
    });
  }

  public playFlashlightClick(turningOn: boolean): void {
    if (this.muted || !this.ctx || !this.whiteNoiseBuffer) return;
    const now = this.ctx.currentTime;
    // Crisp tactile micro-switch click (metal spring snap + plastic housing clack)
    this.playFilteredBurst({
      startTime: now,
      duration: 0.022,
      buffer: this.whiteNoiseBuffer,
      filterType: 'bandpass',
      freqStart: turningOn ? 3600 : 2800,
      freqEnd: 1600,
      q: 3.2,
      gainPeak: 0.16,
      attack: 0.001,
      wet: 0.05,
    });
    this.playDampedBody({
      startTime: now + 0.008,
      duration: 0.028,
      freqStart: turningOn ? 940 : 720,
      freqEnd: 380,
      gainPeak: 0.06,
      type: 'triangle',
      wet: 0.04,
    });
  }

  public playCough(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    [0, 0.22].forEach((offset, idx) => {
      if (!this.ctx || !this.pinkNoiseBuffer) return;
      const t = now + offset;
      this.playFilteredBurst({
        startTime: t,
        duration: 0.14,
        buffer: this.pinkNoiseBuffer,
        filterType: 'bandpass',
        freqStart: idx === 0 ? 590 : 510,
        freqEnd: 310,
        q: 2.3,
        gainPeak: 0.17 * (idx === 0 ? 1 : 0.8),
        attack: 0.012,
        wet: 0.14,
      });
    });
  }

  public playSniffle(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.playFilteredBurst({
      startTime: now,
      duration: 0.15,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 1380,
      freqEnd: 2050,
      q: 3.2,
      gainPeak: 0.085,
      attack: 0.015,
      wet: 0.05,
    });
  }

  // === 5. ATMOSPHERIC WORLD & REALISTIC CLOUD THUNDER ===

  public playThunder(distNorm = 0.4): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.pinkNoiseBuffer ||
      !this.whiteNoiseBuffer
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const d = clamp01(distNorm);
    const vol = 0.48 * (1 - d * 0.5);

    // 1) Initial multi-leader lightning snap / sharp atmospheric crack (for nearby strikes)
    if (d < 0.72) {
      [0, 0.085].forEach((offset, idx) => {
        this.playFilteredBurst({
          startTime: now + offset,
          duration: 0.22 - idx * 0.06,
          buffer: this.whiteNoiseBuffer!,
          filterType: 'bandpass',
          freqStart: (1450 - d * 800) * (idx === 0 ? 1 : 0.75),
          freqEnd: 240,
          q: 0.8,
          gainPeak: vol * (0.55 - d * 0.35) * (idx === 0 ? 1 : 0.6),
          attack: 0.008,
          wet: 0.55,
        });
      });
    }

    // 2) Rolling sky/ruin acoustic thunder tail with secondary swell peaks
    [0, 0.42, 1.05].forEach((offset, idx) => {
      const len = (2.6 + d * 1.4) * (idx === 0 ? 1 : idx === 1 ? 0.85 : 0.7);
      this.playFilteredBurst({
        startTime: now + offset,
        duration: len,
        buffer: this.pinkNoiseBuffer!,
        filterType: 'lowpass',
        freqStart: (520 - d * 240) * (1 - idx * 0.22),
        freqEnd: 68,
        q: 0.7,
        gainPeak: vol * (idx === 0 ? 0.92 : idx === 1 ? 0.62 : 0.42),
        attack: 0.07 + idx * 0.05,
        wet: 0.65,
      });
    });

    // 3) Sub-pressure concussion wave
    this.playDampedBody({
      startTime: now + 0.02,
      duration: 1.75 + d * 0.6,
      freqStart: 48 - d * 12,
      freqEnd: 21,
      gainPeak: vol * 0.75,
      type: 'sine',
      wet: 0.45,
    });
  }

  public playPortalWarp(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.playFilteredBurst({
      startTime: now,
      duration: 0.55,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 220,
      freqEnd: 880,
      q: 1.8,
      gainPeak: 0.18,
      attack: 0.06,
      wet: 0.55,
    });
    this.playDampedBody({
      startTime: now,
      duration: 0.48,
      freqStart: 140,
      freqEnd: 62,
      gainPeak: 0.2,
      wet: 0.45,
    });
  }

  public playCheckpoint(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [220, 277.18, 329.63].forEach((freq, idx) => {
      this.playDampedBody({
        startTime: now + idx * 0.07,
        duration: 0.55,
        freqStart: freq,
        freqEnd: freq * 0.995,
        gainPeak: 0.09,
        type: 'triangle',
        wet: 0.45,
      });
    });
  }

  public playAbyssFall(): void {
    if (this.muted || !this.ctx || !this.pinkNoiseBuffer) return;
    const now = this.ctx.currentTime;
    this.playFilteredBurst({
      startTime: now,
      duration: 0.62,
      buffer: this.pinkNoiseBuffer,
      filterType: 'bandpass',
      freqStart: 620,
      freqEnd: 160,
      q: 0.9,
      gainPeak: 0.24,
      attack: 0.04,
      wet: 0.45,
    });
  }

  public playVictory(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [196, 293.66, 392, 493.88].forEach((freq, idx) => {
      this.playDampedBody({
        startTime: now + idx * 0.1,
        duration: 1.15,
        freqStart: freq,
        freqEnd: freq,
        gainPeak: 0.12,
        type: 'sine',
        wet: 0.55,
      });
    });
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
