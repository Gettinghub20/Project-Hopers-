export interface MenuParallaxVec {
  x: number;
  y: number;
}

const MAX_GYRO_TILT_DEG = 10;

export function clampParallax(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-1, Math.min(1, v));
}

/**
 * Maps pointer position inside the viewport to normalized spatial parallax [-1, 1].
 */
export function normalizeCursorToParallax(
  clientX: number,
  clientY: number,
  viewportWidth: number,
  viewportHeight: number,
): MenuParallaxVec {
  const w = Math.max(1, viewportWidth);
  const h = Math.max(1, viewportHeight);
  const nx = clampParallax((clientX / w) * 2 - 1);
  const ny = clampParallax((clientY / h) * 2 - 1);
  return { x: nx, y: ny };
}

/**
 * Maps DeviceMotion gyroscope angular velocity (deg/s around device local axes)
 * into screen-aligned X/Y rates across portrait and landscape screen angles.
 * Avoids Euler gimbal lock completely on all holding postures.
 */
export function mapRotationRateToScreenDelta(
  rotAlphaDegPerSec: number,
  rotBetaDegPerSec: number,
  rotGammaDegPerSec: number,
  screenAngleDeg = 0,
): MenuParallaxVec {
  const angle = ((Math.round(screenAngleDeg / 90) * 90) % 360 + 360) % 360;
  // Tiny noise gate suppresses stationary MEMS drift while staying sensitive to slow wrist turns
  const clean = (v: number) => (Math.abs(v) < 0.06 ? 0 : v);
  const a = clean(rotAlphaDegPerSec);
  const b = clean(rotBetaDegPerSec);
  const g = clean(rotGammaDegPerSec);

  let rateX = -b + g * 0.25;
  let rateY = -a;

  if (angle === 90) {
    // Landscape rotated CCW (top of phone is on left)
    rateX = a - g * 0.25;
    rateY = -b;
  } else if (angle === 270) {
    // Landscape rotated CW (top of phone is on right)
    rateX = -a + g * 0.25;
    rateY = b;
  } else if (angle === 180) {
    rateX = b - g * 0.25;
    rateY = a;
  }

  return { x: rateX, y: rateY };
}

/**
 * Normalizes screen angle (0, 90, 180, 270 / -90) and maps device orientation deltas
 * (combining compass yaw alpha + tilt beta/gamma) from baseline into smooth [-1, 1] parallax.
 */
export function mapOrientationDeltaToParallax(
  deltaBetaDeg: number,
  deltaGammaDeg: number,
  screenAngleDeg = 0,
  maxTiltDeg = MAX_GYRO_TILT_DEG,
  deltaAlphaDeg = 0,
): MenuParallaxVec {
  const safeMax = Math.max(4, maxTiltDeg);
  const angle = ((Math.round(screenAngleDeg / 90) * 90) % 360 + 360) % 360;

  let rawX = deltaGammaDeg - deltaAlphaDeg * 0.72;
  let rawY = deltaBetaDeg;

  if (angle === 90) {
    // Landscape rotated CCW: panning left/right turns alpha and tilts -beta
    rawX = -deltaBetaDeg - deltaAlphaDeg * 0.72;
    rawY = deltaGammaDeg;
  } else if (angle === 270) {
    // Landscape rotated CW
    rawX = deltaBetaDeg - deltaAlphaDeg * 0.72;
    rawY = -deltaGammaDeg;
  } else if (angle === 180) {
    rawX = -deltaGammaDeg - deltaAlphaDeg * 0.72;
    rawY = -deltaBetaDeg;
  }

  const normX = Math.tanh((rawX / safeMax) * 1.35);
  const normY = Math.tanh((rawY / safeMax) * 1.35);

  return {
    x: clampParallax(normX),
    y: clampParallax(normY),
  };
}

/**
 * Safely wraps signed angular delta in degrees ([-180, 180]).
 */
export function shortestAngleDeltaDeg(current: number, baseline: number): number {
  let diff = current - baseline;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  return diff;
}

/**
 * Triggers iOS 13+ DeviceOrientation & DeviceMotion permission requests inside a user gesture.
 * Returns true immediately on Android/desktop browsers without permission gates.
 */
export async function requestDeviceGyroPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  let granted = true;

  const maybeOrient =
    typeof DeviceOrientationEvent !== 'undefined'
      ? (DeviceOrientationEvent as unknown as {
          requestPermission?: () => Promise<'granted' | 'denied'>;
        })
      : null;

  if (maybeOrient && typeof maybeOrient.requestPermission === 'function') {
    try {
      granted = (await maybeOrient.requestPermission()) === 'granted';
    } catch {
      granted = false;
    }
  }

  const maybeMotion =
    typeof DeviceMotionEvent !== 'undefined'
      ? (DeviceMotionEvent as unknown as {
          requestPermission?: () => Promise<'granted' | 'denied'>;
        })
      : null;

  if (maybeMotion && typeof maybeMotion.requestPermission === 'function') {
    try {
      const mRes = await maybeMotion.requestPermission();
      granted = granted || mRes === 'granted';
    } catch {
      // ignore if orientation already granted
    }
  }

  return granted;
}

function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0;
  if (typeof window.screen?.orientation?.angle === 'number') {
    return window.screen.orientation.angle;
  }
  const legacy = (window as unknown as { orientation?: number }).orientation;
  if (typeof legacy === 'number') return legacy;
  return window.innerWidth > window.innerHeight ? 90 : 0;
}

export interface MenuParallaxTrackerHandle {
  /** Advances critically-damped spring toward cursor or gyro target and returns { x, y } in [-1, 1]. */
  step: (dt: number) => MenuParallaxVec;
  /** Current smoothed parallax without stepping. */
  getCurrent: () => MenuParallaxVec;
  /** Current active input source. */
  getSource: () => 'cursor' | 'gyro';
  /** Resets gyro resting baseline and centers integrated gyro target cleanly. */
  recalibrateGyro: () => void;
  dispose: () => void;
}

/**
 * Tracks mouse cursor parallax on desktop and dual-sensor gyro (DeviceMotion rotationRate +
 * DeviceOrientation fallback) on mobile, smoothed through a critically damped spring so X/Y
 * spatial motion feels fluid and never stiff.
 */
export function createMenuParallaxTracker(): MenuParallaxTrackerHandle {
  const target: MenuParallaxVec = { x: 0, y: 0 };
  const current: MenuParallaxVec = { x: 0, y: 0 };
  const velocity: MenuParallaxVec = { x: 0, y: 0 };

  // Integrated gimbal-free gyro accumulator for DeviceMotion rotationRate
  const gyroAccum: MenuParallaxVec = { x: 0, y: 0 };
  let lastMotionTsMs: number | null = null;
  let hasRotationRate = false;

  let source: 'cursor' | 'gyro' = 'cursor';
  let gyroActive = false;
  let baseAlpha: number | null = null;
  let baseBeta: number | null = null;
  let baseGamma: number | null = null;

  const updatePointerTarget = (clientX: number, clientY: number, isTouch: boolean) => {
    if (gyroActive && isTouch) return;
    if (!isTouch) {
      source = 'cursor';
    }
    const next = normalizeCursorToParallax(
      clientX,
      clientY,
      window.innerWidth,
      window.innerHeight,
    );
    target.x = next.x;
    target.y = next.y;
  };

  const onPointerMove = (e: PointerEvent) => {
    updatePointerTarget(e.clientX, e.clientY, e.pointerType === 'touch');
  };

  const onMouseMove = (e: MouseEvent) => {
    updatePointerTarget(e.clientX, e.clientY, false);
  };

  const onPointerLeave = () => {
    if (!gyroActive) {
      target.x = 0;
      target.y = 0;
    }
  };

  const onDeviceMotion = (e: DeviceMotionEvent) => {
    const rr = e.rotationRate;
    if (
      !rr ||
      typeof rr.alpha !== 'number' ||
      typeof rr.beta !== 'number'
    ) {
      return;
    }
    const gammaRate = typeof rr.gamma === 'number' ? rr.gamma : 0;
    const nowMs = performance.now();
    const dt =
      lastMotionTsMs === null
        ? 0.016
        : Math.min(0.05, Math.max(0.002, (nowMs - lastMotionTsMs) / 1000));
    lastMotionTsMs = nowMs;

    // Ignore bogus zero-only initial events until non-zero rotation OR orientation triggers
    if (
      !hasRotationRate &&
      Math.abs(rr.alpha) < 0.01 &&
      Math.abs(rr.beta) < 0.01 &&
      Math.abs(gammaRate) < 0.01
    ) {
      return;
    }

    hasRotationRate = true;
    gyroActive = true;
    source = 'gyro';

    const screenDelta = mapRotationRateToScreenDelta(
      rr.alpha,
      rr.beta,
      gammaRate,
      getScreenOrientationAngle(),
    );

    // ~16 deg/s integrates smoothly to full [-1, 1] excursion with gentle spring settle
    const gain = 1 / 16;
    gyroAccum.x = clampParallax(
      gyroAccum.x * Math.exp(-dt * 0.55) + screenDelta.x * gain * dt,
    );
    gyroAccum.y = clampParallax(
      gyroAccum.y * Math.exp(-dt * 0.55) + screenDelta.y * gain * dt,
    );

    target.x = Math.tanh(gyroAccum.x * 1.4);
    target.y = Math.tanh(gyroAccum.y * 1.4);
  };

  const onDeviceOrientation = (e: DeviceOrientationEvent) => {
    if (typeof e.beta !== 'number' || typeof e.gamma !== 'number') return;
    if (hasRotationRate) return; // DeviceMotion gyroscope provides smoother gimbal-free tracking

    const alphaVal = typeof e.alpha === 'number' ? e.alpha : 0;
    if (baseBeta === null || baseGamma === null || baseAlpha === null) {
      baseAlpha = alphaVal;
      baseBeta = e.beta;
      baseGamma = e.gamma;
    }
    gyroActive = true;
    source = 'gyro';

    const dAlpha = shortestAngleDeltaDeg(alphaVal, baseAlpha);
    const dBeta = shortestAngleDeltaDeg(e.beta, baseBeta);
    const dGamma = shortestAngleDeltaDeg(e.gamma, baseGamma);

    // Ultra-gentle baseline washout (only drifts slowly over ~12s so sustained tilt stays crisp)
    baseAlpha += dAlpha * 0.0014;
    baseBeta += dBeta * 0.0014;
    baseGamma += dGamma * 0.0014;

    const mapped = mapOrientationDeltaToParallax(
      dBeta,
      dGamma,
      getScreenOrientationAngle(),
      MAX_GYRO_TILT_DEG,
      dAlpha,
    );
    target.x = mapped.x;
    target.y = mapped.y;
  };

  const recalibrateGyro = () => {
    baseAlpha = null;
    baseBeta = null;
    baseGamma = null;
    gyroAccum.x = 0;
    gyroAccum.y = 0;
    lastMotionTsMs = null;
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('devicemotion', onDeviceMotion, { passive: true });
    window.addEventListener('deviceorientation', onDeviceOrientation, { passive: true });
    window.addEventListener('orientationchange', recalibrateGyro, { passive: true });
  }

  return {
    step: (dt: number) => {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
      // Critically damped spring (omega = 15 rad/s): super responsive & silky without overshoot or stiffness
      const omega = 15;
      const damp = 2 * omega;

      const ax = (target.x - current.x) * (omega * omega) - velocity.x * damp;
      const ay = (target.y - current.y) * (omega * omega) - velocity.y * damp;

      velocity.x += ax * safeDt;
      velocity.y += ay * safeDt;

      current.x = clampParallax(current.x + velocity.x * safeDt);
      current.y = clampParallax(current.y + velocity.y * safeDt);
      return { x: current.x, y: current.y };
    },
    getCurrent: () => ({ x: current.x, y: current.y }),
    getSource: () => source,
    recalibrateGyro,
    dispose: () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('pointerleave', onPointerLeave);
        window.removeEventListener('devicemotion', onDeviceMotion);
        window.removeEventListener('deviceorientation', onDeviceOrientation);
        window.removeEventListener('orientationchange', recalibrateGyro);
      }
    },
  };
}
