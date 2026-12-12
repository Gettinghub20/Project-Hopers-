export interface ArmSidePose {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotYOffset: number;
  rotZ: number;
  elbowX: number;
  wristTwist: number;
  fingerCurl: number;
}

export interface UpperBodyItemOverlay {
  leftWeight: number; // 0..1 future held-item override for left handSocket
  rightWeight: number; // 0..1 future held-item override for right handSocket
  leftPose?: Partial<ArmSidePose>;
  rightPose?: Partial<ArmSidePose>;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function blendArmSidePose(
  base: ArmSidePose,
  target: Partial<ArmSidePose>,
  weight: number,
): ArmSidePose {
  const w = clamp01(weight);
  if (w <= 0.0001) return base;
  return {
    posX: target.posX !== undefined ? lerp(base.posX, target.posX, w) : base.posX,
    posY: target.posY !== undefined ? lerp(base.posY, target.posY, w) : base.posY,
    posZ: target.posZ !== undefined ? lerp(base.posZ, target.posZ, w) : base.posZ,
    rotX: target.rotX !== undefined ? lerp(base.rotX, target.rotX, w) : base.rotX,
    rotYOffset:
      target.rotYOffset !== undefined
        ? lerp(base.rotYOffset, target.rotYOffset, w)
        : base.rotYOffset,
    rotZ: target.rotZ !== undefined ? lerp(base.rotZ, target.rotZ, w) : base.rotZ,
    elbowX: target.elbowX !== undefined ? lerp(base.elbowX, target.elbowX, w) : base.elbowX,
    wristTwist:
      target.wristTwist !== undefined
        ? lerp(base.wristTwist, target.wristTwist, w)
        : base.wristTwist,
    fingerCurl:
      target.fingerCurl !== undefined
        ? lerp(base.fingerCurl, target.fingerCurl, w)
        : base.fingerCurl,
  };
}

/**
 * Layer 1: Grounded first-person arm locomotion (Idle <-> Walk <-> Mirror's Edge Sprint).
 * Coordinate convention:
 *   rotX = -PI/2 (-1.57) hangs straight down along -Y from the shoulder socket.
 *   Positive elbowX bends the forearm upward toward horizontal/chest.
 */
export function computeGroundedArmLocomotion(params: {
  horizSpeed: number;
  stridePhase: number;
  sprintBlend: number;
  breathWave: number;
  idleBlend: number;
  crouchBlend: number;
  turnLean?: number;
  skidBlend?: number;
  lightLandBlend?: number;
  hardLandBlend?: number;
}): { left: ArmSidePose; right: ArmSidePose; walkWeight: number; sprintWeight: number } {
  const {
    horizSpeed,
    stridePhase,
    sprintBlend,
    breathWave,
    idleBlend,
    crouchBlend,
    turnLean = 0,
    skidBlend = 0,
    lightLandBlend = 0,
    hardLandBlend = 0,
  } = params;

  // Smooth continuous weights between idle, walk, and sprint (zero popping)
  const moveWeight = clamp01((horizSpeed - 0.12) / 1.45) * (1 - clamp01(idleBlend) * 0.65);
  const crouch = clamp01(crouchBlend);
  const sprintWeight =
    clamp01(sprintBlend) * clamp01((horizSpeed - 2.6) / 2.4) * (1 - crouch);
  const walkWeight = moveWeight * (1 - sprintWeight);

  // Opposite-to-leg phase (when left leg swings forward +sin, left arm swings back -sin)
  const legSwingL = Math.sin(stridePhase);
  const armSwingL = -legSwingL;
  const armSwingR = legSwingL;

  const makeSide = (side: -1 | 1, swing: number): ArmSidePose => {
    const fwdPeak = Math.max(0, swing);
    // Turning at speed: outside arm swings wider for counterbalance
    const outsideBoost = side * turnLean > 0 ? Math.min(1, Math.abs(turnLean)) : 0;

    // 1) STANDING STILL: arms hang relaxed at sides, hands below frame edge, subtle breathing only
    const standIdlePose: ArmSidePose = {
      posX: side * 0.014,
      posY: -0.022 + breathWave * 0.004,
      posZ: 0.01,
      rotX: -1.46 + breathWave * 0.012,
      rotYOffset: -side * 0.06,
      rotZ: -side * 0.08,
      elbowX: 0.22 + Math.max(0, breathWave) * 0.02,
      wristTwist: -side * 0.08,
      fingerCurl: 0.26,
    };

    // 1B) KNEELING STEALTH IDLE: elbows slightly flexed, hands low/tucked ready near knees
    const stealthIdlePose: ArmSidePose = {
      posX: side * 0.008,
      posY: -0.042 + breathWave * 0.003,
      posZ: -0.024,
      rotX: -1.36 + breathWave * 0.008,
      rotYOffset: -side * 0.18,
      rotZ: -side * 0.13,
      elbowX: 0.52 + Math.max(0, breathWave) * 0.015,
      wristTwist: -side * 0.15,
      fingerCurl: 0.34,
    };

    const idlePose = blendArmSidePose(standIdlePose, stealthIdlePose, crouch);

    // 2) WALKING: natural gentle opposite-to-leg swing, low in frame, relaxed fingers
    const standWalkPose: ArmSidePose = {
      posX: side * (0.012 + outsideBoost * 0.01),
      posY: -0.028 + fwdPeak * 0.012,
      posZ: -0.01 - swing * 0.014,
      rotX: -1.4 + swing * (0.24 + outsideBoost * 0.12),
      rotYOffset: -side * 0.1 + swing * -side * 0.05,
      rotZ: -side * (0.1 + outsideBoost * 0.05),
      elbowX: 0.36 + fwdPeak * 0.16,
      wristTwist: -side * 0.12,
      fingerCurl: 0.24,
    };

    // 2B) STEALTH CROUCH-WALK: compact low creeping counter-balance, elbows tucked, zero noisy flail
    const stealthWalkPose: ArmSidePose = {
      posX: side * 0.006,
      posY: -0.048 + fwdPeak * 0.01,
      posZ: -0.028 - swing * 0.012,
      rotX: -1.34 + swing * 0.16,
      rotYOffset: -side * 0.22 + swing * -side * 0.04,
      rotZ: -side * 0.15,
      elbowX: 0.64 + fwdPeak * 0.12,
      wristTwist: -side * 0.18,
      fingerCurl: 0.32,
    };

    const walkPose = blendArmSidePose(standWalkPose, stealthWalkPose, crouch);

    // 3) SPRINTING: arms bent ~90 deg, elbows close, loose hands; outside arm pumps wider on turns
    const sprintPose: ArmSidePose = {
      posX: side * (0.018 - fwdPeak * 0.012 + outsideBoost * 0.018),
      posY: -0.055 + fwdPeak * 0.032 + outsideBoost * 0.012,
      posZ: -0.038 - fwdPeak * 0.028,
      rotX: -1.32 + swing * (0.44 + outsideBoost * 0.22),
      rotYOffset: -side * (0.16 + fwdPeak * 0.14),
      rotZ: -side * (0.16 + outsideBoost * 0.08),
      elbowX: 0.84 + fwdPeak * 0.34,
      wristTwist: -side * 0.22,
      fingerCurl: 0.18, // loose fingers on sprint
    };

    const idleToWalk = blendArmSidePose(idlePose, walkPose, walkWeight + sprintWeight);
    let result = blendArmSidePose(idleToWalk, sprintPose, sprintWeight);

    // 4) SKID STOP OVERLAY: arms spread out and slightly back for braking balance
    if (skidBlend > 0.001) {
      result = blendArmSidePose(
        result,
        {
          posX: side * 0.048,
          posY: -0.02,
          posZ: -0.018,
          rotX: -1.12,
          rotYOffset: -side * 0.26,
          rotZ: -side * 0.34,
          elbowX: 0.65,
          fingerCurl: 0.14,
        },
        skidBlend,
      );
    }

    // 5) LIGHT LANDING OVERLAY: arms pitch forward to absorb momentum over 0.2s
    if (lightLandBlend > 0.001) {
      result = blendArmSidePose(
        result,
        {
          posX: side * 0.014,
          posY: -0.038,
          posZ: -0.036,
          rotX: -1.16,
          rotYOffset: -side * 0.18,
          rotZ: -side * 0.12,
          elbowX: 0.72,
          fingerCurl: 0.2,
        },
        lightLandBlend,
      );
    }

    // 6) HARD LANDING OVERLAY: deep crouch, right palm touches ground, left flares out for balance
    if (hardLandBlend > 0.001) {
      result = blendArmSidePose(
        result,
        side === 1
          ? {
              posX: 0.022,
              posY: -0.095,
              posZ: -0.056,
              rotX: -0.78,
              rotYOffset: -0.2,
              rotZ: -0.18,
              elbowX: 0.24,
              wristTwist: -0.1,
              fingerCurl: 0.1,
            }
          : {
              posX: -0.044,
              posY: -0.032,
              posZ: -0.024,
              rotX: -1.06,
              rotYOffset: 0.24,
              rotZ: 0.28,
              elbowX: 0.78,
              wristTwist: 0.14,
              fingerCurl: 0.18,
            },
        hardLandBlend,
      );
    }

    return result;
  };

  return {
    left: makeSide(-1, armSwingL),
    right: makeSide(1, armSwingR),
    walkWeight,
    sprintWeight,
  };
}

/**
 * Layer 3 Hook (Reserved for future weapons/gadgets):
 * Cleanly blends an optional equipped-item arm overlay without modifying locomotion or parkour layers.
 */
export function applyItemLayerOverlay(
  current: { left: ArmSidePose; right: ArmSidePose },
  overlay?: UpperBodyItemOverlay | null,
): { left: ArmSidePose; right: ArmSidePose } {
  if (!overlay) return current;
  return {
    left: overlay.leftPose
      ? blendArmSidePose(current.left, overlay.leftPose, overlay.leftWeight)
      : current.left,
    right: overlay.rightPose
      ? blendArmSidePose(current.right, overlay.rightPose, overlay.rightWeight)
      : current.right,
  };
}
