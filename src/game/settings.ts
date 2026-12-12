import type {
  CloudQuality,
  OptimizationPreset,
  OptimizationSettings,
  Ps2FilterMode,
  TouchControlsMode,
} from './types';

const STORAGE_KEY = 'bleak_ascent_ps2_settings_v4';

export const PRESET_CONFIGS: Record<
  Exclude<OptimizationPreset, 'custom'>,
  Omit<
    OptimizationSettings,
    'preset' | 'muted' | 'masterVolume' | 'touchControls' | 'timeOfDay' | 'dayNightSpeed'
  >
> = {
  ps2_atmospheric: {
    renderScale: 0.6,
    ps2Filter: 'full',
    cloudQuality: 'high',
    shadowQuality: 'medium',
    vertexJitter: 0.65,
    motionBlur: 0.68,
    screenShake: 0.85,
    drawDistance: 68,
    fogDensity: 0.022,
    lightingBudget: 'atmospheric',
    fov: 60,
    mouseSensitivity: 1.0,
  },
  ps2_standard: {
    renderScale: 0.55,
    ps2Filter: 'full',
    cloudQuality: 'medium',
    shadowQuality: 'low',
    vertexJitter: 0.6,
    motionBlur: 0.5,
    screenShake: 0.8,
    drawDistance: 56,
    fogDensity: 0.024,
    lightingBudget: 'balanced',
    fov: 60,
    mouseSensitivity: 1.0,
  },
  ps2_low: {
    renderScale: 0.42,
    ps2Filter: 'light',
    cloudQuality: 'low',
    shadowQuality: 'off',
    vertexJitter: 0.5,
    motionBlur: 0,
    screenShake: 0.65,
    drawDistance: 44,
    fogDensity: 0.03,
    lightingBudget: 'minimal',
    fov: 60,
    mouseSensitivity: 1.0,
  },
  oppo_a92: {
    renderScale: 0.52,
    ps2Filter: 'off',
    cloudQuality: 'low',
    shadowQuality: 'off',
    vertexJitter: 0.45,
    motionBlur: 0,
    screenShake: 0.75,
    drawDistance: 50,
    fogDensity: 0.026,
    lightingBudget: 'minimal',
    fov: 60,
    mouseSensitivity: 1.15,
  },
};

export interface HardwareProbeInfo {
  userAgent?: string;
  devicePixelRatio?: number;
  maxTouchPoints?: number;
  gpuRenderer?: string;
}

export function detectMobileHardwareProfile(
  info?: HardwareProbeInfo,
): Exclude<OptimizationPreset, 'custom'> {
  const ua =
    info?.userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const gpu = info?.gpuRenderer ?? '';
  const dpr =
    info?.devicePixelRatio ??
    (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const touchPoints =
    info?.maxTouchPoints ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0);

  if (
    /CPH2059|OPPO\s*A92|Adreno\s*\(TM\)\s*610|Adreno\s*610/i.test(
      `${ua} ${gpu}`,
    )
  ) {
    return 'oppo_a92';
  }

  // Flagship mobile GPUs don't need aggressive cutbacks unless explicitly selected
  if (/Adreno\s*(?:\(TM\)\s*)?[78]\d{2}|Apple\s*M/i.test(gpu)) {
    return 'ps2_atmospheric';
  }

  // Chrome UA reduction on Android 10+ hides model ("Android 10; K"); detect Android touch high-DPR devices
  if (/Android/i.test(ua) && touchPoints > 0 && dpr >= 2.0) {
    return 'oppo_a92';
  }

  return 'ps2_atmospheric';
}

export function computeEffectiveRenderPixelRatio(
  dpr: number,
  renderScale: number,
  preset: OptimizationPreset,
  isSoftwareGl: boolean,
): number {
  if (isSoftwareGl) return 1;
  const safeDpr = Math.max(1, Number.isFinite(dpr) ? dpr : 1);
  const safeScale = clampNum(renderScale, 0.35, 1.0, 0.6);
  const baseCap =
    preset === 'oppo_a92' || preset === 'ps2_low'
      ? Math.min(safeDpr, 1.35)
      : safeDpr >= 2.2
        ? Math.min(safeDpr, 1.55)
        : Math.min(safeDpr, 2.0);
  return Math.max(0.45, Math.min(2.0, baseCap * safeScale));
}

export function getDefaultSettings(
  presetOverride?: Exclude<OptimizationPreset, 'custom'>,
): OptimizationSettings {
  const preset = presetOverride ?? detectMobileHardwareProfile();
  return {
    preset,
    ...PRESET_CONFIGS[preset],
    touchControls: 'auto',
    timeOfDay: 15.5, // Clear afternoon transitioning gradually to dusk, night & cold 05:00 dawn
    dayNightSpeed: 1.0,
    masterVolume: 0.78,
    muted: false,
  };
}

export function applyPreset(
  current: OptimizationSettings,
  preset: Exclude<OptimizationPreset, 'custom'>,
): OptimizationSettings {
  return {
    ...current,
    preset,
    ...PRESET_CONFIGS[preset],
  };
}

export function loadSettings(): OptimizationSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<OptimizationSettings>;
    const validPreset: OptimizationPreset =
      parsed.preset === 'ps2_atmospheric' ||
      parsed.preset === 'ps2_standard' ||
      parsed.preset === 'ps2_low' ||
      parsed.preset === 'oppo_a92' ||
      parsed.preset === 'custom'
        ? parsed.preset
        : defaults.preset;
    const validTouch: TouchControlsMode =
      parsed.touchControls === 'auto' ||
      parsed.touchControls === 'on' ||
      parsed.touchControls === 'off'
        ? parsed.touchControls
        : defaults.touchControls;
    const validPs2Filter: Ps2FilterMode =
      parsed.ps2Filter === 'off' ||
      parsed.ps2Filter === 'light' ||
      parsed.ps2Filter === 'full'
        ? parsed.ps2Filter
        : defaults.ps2Filter;
    const validCloudQuality: CloudQuality =
      parsed.cloudQuality === 'low' ||
      parsed.cloudQuality === 'medium' ||
      parsed.cloudQuality === 'high'
        ? parsed.cloudQuality
        : defaults.cloudQuality;

    return {
      ...defaults,
      ...parsed,
      preset: validPreset,
      touchControls: validTouch,
      ps2Filter: validPs2Filter,
      cloudQuality: validCloudQuality,
      renderScale: clampNum(parsed.renderScale, 0.35, 1.0, defaults.renderScale),
      vertexJitter: clampNum(parsed.vertexJitter, 0, 1, defaults.vertexJitter),
      motionBlur: clampNum(parsed.motionBlur, 0, 1, defaults.motionBlur),
      screenShake: clampNum(parsed.screenShake, 0, 1, defaults.screenShake),
      drawDistance: clampNum(parsed.drawDistance, 40, 100, defaults.drawDistance),
      fogDensity: clampNum(parsed.fogDensity, 0.012, 0.06, defaults.fogDensity),
      fov: clampNum(parsed.fov, 50, 110, defaults.fov),
      mouseSensitivity: clampNum(
        parsed.mouseSensitivity,
        0.3,
        2.5,
        defaults.mouseSensitivity,
      ),
      timeOfDay: clampNum(parsed.timeOfDay, 0, 24, defaults.timeOfDay),
      dayNightSpeed: clampNum(parsed.dayNightSpeed, 0, 8, defaults.dayNightSpeed),
      masterVolume: clampNum(parsed.masterVolume, 0, 1, defaults.masterVolume),
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: OptimizationSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function clampNum(
  val: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}
