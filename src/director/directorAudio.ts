import {
  computeHelicopterMixEnvelope,
  ensureCutsceneAudioAssets,
  pickNextRadioClipIndex,
  type DecodedCutsceneAudioBank,
} from '../game/cutsceneAudioLogic';
import type { DirectorSoundCueType } from './types';

class DirectorAudioBank {
  private ctx: AudioContext | null = null;
  private bank: DecodedCutsceneAudioBank | null = null;
  private lastRadioIdx = -1;
  private activeRadioSrc: AudioBufferSourceNode | null = null;
  private ambientSrc: AudioBufferSourceNode | null = null;
  private ambientLp: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      if (!this.bank) {
        this.bank = ensureCutsceneAudioAssets(this.ctx);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public preload(): void {
    this.ensureContext();
  }

  public updateAmbientHeli(params: {
    playing: boolean;
    hasHeli: boolean;
    muted: boolean;
    masterVol: number;
    t: number;
    cabinEndTime: number;
    heliExitTime: number;
    doorOpen: number;
    inCabin: boolean;
    isCockpitShot: boolean;
    distFromCamera: number;
    subActive: boolean;
    timeScale: number;
  }): void {
    if (!params.playing || !params.hasHeli || params.muted || params.masterVol <= 0.01) {
      this.stopAmbientHeli();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.bank?.helicopterLoop) return;

    if (!this.ambientSrc) {
      try {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 420;
        const g = ctx.createGain();
        g.gain.value = 0;
        lp.connect(g);
        g.connect(ctx.destination);

        const src = ctx.createBufferSource();
        src.buffer = this.bank.helicopterLoop;
        src.loop = true;
        src.connect(lp);
        src.start(ctx.currentTime + 0.01);

        this.ambientLp = lp;
        this.ambientGain = g;
        this.ambientSrc = src;
      } catch {
        return;
      }
    }

    if (this.ambientLp && this.ambientGain && this.ambientSrc) {
      const env = computeHelicopterMixEnvelope(params);
      const now = ctx.currentTime;
      const masterScale = Math.min(0.72, params.masterVol * 0.72);
      this.ambientGain.gain.setTargetAtTime(env.rotorGain * masterScale, now, 0.09);
      this.ambientLp.frequency.setTargetAtTime(env.lowpassHz, now, 0.1);
      this.ambientSrc.playbackRate.setTargetAtTime(env.playbackRate, now, 0.12);
    }
  }

  public stopAmbientHeli(): void {
    if (this.ambientGain && this.ctx) {
      try {
        this.ambientGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      } catch {
        // Ignore
      }
    }
    if (this.ambientSrc) {
      try {
        this.ambientSrc.stop();
        this.ambientSrc.disconnect();
      } catch {
        // Ignore
      }
      this.ambientSrc = null;
    }
    try {
      this.ambientLp?.disconnect();
      this.ambientGain?.disconnect();
    } catch {
      // Ignore
    }
    this.ambientLp = null;
    this.ambientGain = null;
  }

  public playCue(type: DirectorSoundCueType, muted = false, masterVol = 0.78): void {
    if (muted || masterVol <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    const vol = Math.min(0.85, masterVol * 0.75);
    gain.connect(ctx.destination);

    try {
      if (type === 'radio_squelch') {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1480, now);
        osc.frequency.exponentialRampToValueAtTime(920, now + 0.065);
        gain.gain.setValueAtTime(0.11 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.085);

        const bank = this.bank;
        const ready = bank?.radioClips.filter((b): b is AudioBuffer => Boolean(b)) ?? [];
        if (bank && ready.length > 0) {
          const nextIdx = pickNextRadioClipIndex(
            this.lastRadioIdx,
            bank.radioClips.length,
            Date.now(),
          );
          const clip = bank.radioClips[nextIdx] ?? ready[0];
          if (clip) {
            this.lastRadioIdx = nextIdx;
            try {
              this.activeRadioSrc?.stop();
            } catch {
              // Ignore
            }
            const src = ctx.createBufferSource();
            src.buffer = clip;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.value = 1650;
            bp.Q.value = 0.45;
            const rGain = ctx.createGain();
            rGain.gain.value = 0.56 * vol;
            src.connect(bp);
            bp.connect(rGain);
            rGain.connect(ctx.destination);
            src.onended = () => {
              if (this.activeRadioSrc === src) this.activeRadioSrc = null;
            };
            src.start(now + 0.055);
            this.activeRadioSrc = src;
          }
        }
      } else if (type === 'thunder') {
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.4), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.55));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(220, now);
        lp.frequency.exponentialRampToValueAtTime(55, now + 1.3);
        gain.gain.setValueAtTime(0.65 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
        src.connect(lp);
        lp.connect(gain);
        src.start(now);
      } else if (type === 'zip_tie_snap') {
        // Ratchet clicks + sharp plastic cable snap transient
        for (let r = 0; r < 3; r++) {
          const ct = now + r * 0.022;
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'square';
          o.frequency.setValueAtTime(1950 + r * 320, ct);
          g.gain.setValueAtTime(0.08 * vol, ct);
          g.gain.exponentialRampToValueAtTime(0.001, ct + 0.014);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(ct);
          o.stop(ct + 0.016);
        }
        const st = now + 0.068;
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.09), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.014));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2400, st);
        bp.Q.value = 1.6;
        const snapGain = ctx.createGain();
        snapGain.gain.setValueAtTime(0.55 * vol, st);
        snapGain.gain.exponentialRampToValueAtTime(0.001, st + 0.085);
        src.connect(bp);
        bp.connect(snapGain);
        snapGain.connect(ctx.destination);
        src.start(st);
      } else if (type === 'sack_scrape') {
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.45), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          const env = Math.sin((i / data.length) * Math.PI);
          data[i] = (Math.random() * 2 - 1) * env;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(950, now);
        bp.frequency.linearRampToValueAtTime(1450, now + 0.35);
        bp.Q.value = 1.1;
        gain.gain.setValueAtTime(0.26 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
        src.connect(bp);
        bp.connect(gain);
        src.start(now);
      } else if (type === 'muffled_grunt') {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(340, now);
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.linearRampToValueAtTime(182, now + 0.08);
        osc.frequency.exponentialRampToValueAtTime(102, now + 0.24);
        gain.gain.setValueAtTime(0.24 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(lp);
        lp.connect(gain);
        osc.start(now);
        osc.stop(now + 0.27);
      } else {
        const heavy = type === 'deck_impact';
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(heavy ? 115 : 150, now);
        osc.frequency.exponentialRampToValueAtTime(heavy ? 34 : 48, now + 0.22);
        gain.gain.setValueAtTime((heavy ? 0.5 : 0.32) * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.28);
      }
    } catch {
      // Ignore audio errors
    }
  }
}

export const directorAudioBank = new DirectorAudioBank();
