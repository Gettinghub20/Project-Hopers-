import {
  isHangingMoveState,
  isRollingMoveState,
  isVaultingMoveState,
  type MovementState,
} from './types';

export interface SpringVar {
  val: number;
  vel: number;
}

export function createSpring(initial = 0): SpringVar {
  return { val: initial, vel: 0 };
}

export function stepSpring(
  s: SpringVar,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): number {
  const stepDt = Math.min(Math.max(dt, 0), 0.045);
  const force = (target - s.val) * stiffness - s.vel * damping;
  s.vel += force * stepDt;
  s.val += s.vel * stepDt;
  return s.val;
}

export function stepSpringAngle(
  s: SpringVar,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): number {
  let diff = target - s.val;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return stepSpring(s, s.val + diff, stiffness, damping, dt);
}

/**
 * Computes physiological ambient cold factor [0..1] over the 24-hour cycle.
 * 05:00 AM is coldest (~1.0), triggering visible breath vapor puffs & hand-warming/shivering.
 */
export function computeColdFactor(timeOfDayHours: number): number {
  const h = ((timeOfDayHours % 24) + 24) % 24;
  // Angular distance around 05:00 AM peak
  let diff = Math.abs(h - 5.0);
  if (diff > 12) diff = 24 - diff;
  // Smooth chill band from ~23:30 through 08:30, peaking sharply at 05:00
  const raw = Math.max(0, 1 - diff / 5.2);
  return raw * raw * (3 - 2 * raw);
}

export type IdleActionType =
  | 'none'
  | 'scratchChest'
  | 'scratchGroinBelt'
  | 'scratchArm'
  | 'inspectWristImplant'
  | 'rubNeck'
  | 'stretchShoulders'
  | 'checkGripGloves'
  | 'glanceOverShoulder'
  | 'cough'
  | 'sniffle'
  | 'lookAround'
  | 'blowHands'
  | 'chestHurt'
  | 'shieldEyesRain'
  | 'checkRainPalm'
  | 'wipeRainFace'
  | 'shakeRainHands'
  | 'hunchRainCollar';

export interface LifeBehaviorOutput {
  activeAction: IdleActionType;
  actionProgress: number; // 0..1
  /** Left & right arm sculptural pose deltas in camera/shoulder space */
  lArmPos: [number, number, number];
  lArmRot: [number, number, number];
  lElbowX: number;
  rArmPos: [number, number, number];
  rArmRot: [number, number, number];
  rElbowX: number;
  /** Finger curl [0 = splayed open, 0.38 = natural relaxed, 1.0 = closed fist/grip] */
  lFingerCurl: number;
  rFingerCurl: number;
  /** Forearm pronation / supination twist in radians */
  lWristTwist: number;
  rWristTwist: number;
  /** Subtle head / chest reaction impulses */
  camPitch: number;
  camRoll: number;
  camYaw: number;
  camY: number;
  chestPitch: number;
  chestYaw: number;
  chestScalePulse: number;
  /** Respiratory exhale intensity for cold-breath vapor emission */
  puffStrength: number;
  /** Rising edge triggers for HD SFX */
  coughTriggered: boolean;
  sniffleTriggered: boolean;
  shiverFactor: number;
}

export function computeFingerCurlTarget(params: {
  moveState: MovementState;
  sprintBlend: number;
  nearGrab: boolean;
  behaviorCurl: number;
}): number {
  const { moveState, sprintBlend, nearGrab, behaviorCurl } = params;
  if (
    isHangingMoveState(moveState) ||
    moveState === 'mantling' ||
    moveState === 'dropToHang'
  ) {
    return 0.96;
  }
  if (moveState === 'pipeClimbing' || moveState === 'ladderClimbing' || moveState === 'fenceClimbing') {
    return 0.86;
  }
  if (moveState === 'pipeSliding' || moveState === 'ladderSliding') return 0.38;
  if (moveState === 'fenceSwingOver') return 0.45;
  if (isVaultingMoveState(moveState)) return 0.25;
  if ((moveState === 'airborne' || moveState === 'ledgeHop') && nearGrab) return 0.14;
  if (moveState === 'collapsed' || moveState === 'dead_splat' || moveState === 'getting_up') {
    return 0.22;
  }
  if (isRollingMoveState(moveState)) return 0.88;
  const locomotionCurl = 0.26 - sprintBlend * 0.08;
  return Math.max(0.08, Math.min(1, Math.max(locomotionCurl, behaviorCurl * 0.65)));
}

export class LifeBehaviorDirector {
  public currentAction: IdleActionType = 'none';
  private actionTimer = 0;
  private actionDuration = 0;
  private nextIdleCooldown = 2.6;
  private nextWalkMicroCooldown = 5.4;
  private breathPhase = 0;
  private seed = 1337;

  private nextRand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private bell(t: number): number {
    if (t <= 0 || t >= 1) return 0;
    const x = Math.sin(t * Math.PI);
    return x * x * (1.25 - 0.25 * x);
  }

  public reset(): void {
    this.currentAction = 'none';
    this.actionTimer = 0;
    this.actionDuration = 0;
    this.nextIdleCooldown = 2.4;
    this.nextWalkMicroCooldown = 5.0;
  }

  public update(params: {
    dt: number;
    moveState: MovementState;
    horizSpeed: number;
    staminaRatio: number;
    idleTime: number;
    coldFactor: number;
    rainIntensity: number;
  }): LifeBehaviorOutput {
    const {
      dt,
      moveState,
      horizSpeed,
      staminaRatio,
      idleTime,
      coldFactor,
      rainIntensity,
    } = params;

    const isStandingIdle =
      (moveState === 'grounded' || moveState === 'crouching') &&
      horizSpeed < 0.22;
    const isWalkingSlow =
      (moveState === 'grounded' || moveState === 'crouching') &&
      horizSpeed >= 0.35 &&
      horizSpeed < 4.4;
    const isIncapacitated =
      isHangingMoveState(moveState) ||
      moveState === 'ledgeHop' ||
      moveState === 'dropToHang' ||
      moveState === 'mantling' ||
      isVaultingMoveState(moveState) ||
      moveState === 'sliding' ||
      isRollingMoveState(moveState) ||
      moveState === 'collapsed' ||
      moveState === 'dead_splat' ||
      moveState === 'getting_up';

    if (isIncapacitated) {
      this.currentAction = 'none';
      this.actionTimer = 0;
      this.actionDuration = 0;
    }

    // Advance respiratory phase continuously so breath puffs sync even mid-movement
    const fatigue = Math.max(0, 1 - staminaRatio);
    const breathHz =
      moveState === 'collapsed'
        ? 0.92
        : horizSpeed > 4.2
          ? 0.65 + fatigue * 0.2
          : isWalkingSlow
            ? 0.36 + fatigue * 0.2
            : 0.24 + fatigue * 0.32;
    this.breathPhase = (this.breathPhase + dt * breathHz) % 1;

    let coughTriggered = false;
    let sniffleTriggered = false;

    // Trigger next organic micro-behavior when idle or walking slowly
    if (this.currentAction === 'none' && !isIncapacitated) {
      if (isStandingIdle && idleTime > 1.1) {
        this.nextIdleCooldown -= dt;
        if (this.nextIdleCooldown <= 0) {
          const picked = this.pickIdleAction(coldFactor, rainIntensity, fatigue);
          this.startAction(picked.action, picked.duration);
          coughTriggered = picked.action === 'cough';
          sniffleTriggered = picked.action === 'sniffle';
          this.nextIdleCooldown = 2.8 + this.nextRand() * 3.6;
        }
      } else if (isWalkingSlow) {
        this.nextWalkMicroCooldown -= dt;
        if (this.nextWalkMicroCooldown <= 0) {
          const picked = this.pickWalkMicroAction(
            coldFactor,
            rainIntensity,
            fatigue,
          );
          this.startAction(picked.action, picked.duration);
          coughTriggered = picked.action === 'cough';
          sniffleTriggered = picked.action === 'sniffle';
          this.nextWalkMicroCooldown = 5.8 + this.nextRand() * 6.5;
        }
      }
    } else if (this.currentAction !== 'none') {
      // Cancel full-hand idle fiddling immediately if player sprints, vaults, or grabs a ledge
      if (horizSpeed > 4.6 && this.currentAction !== 'chestHurt') {
        this.currentAction = 'none';
      } else {
        this.actionTimer += dt;
        if (this.actionTimer >= this.actionDuration) {
          this.currentAction = 'none';
          this.actionTimer = 0;
        }
      }
    }

    const p =
      this.currentAction !== 'none' && this.actionDuration > 0
        ? Math.min(1, this.actionTimer / this.actionDuration)
        : 0;
    const w = this.bell(p);

    const out: LifeBehaviorOutput = {
      activeAction: this.currentAction,
      actionProgress: p,
      lArmPos: [0, 0, 0],
      lArmRot: [0, 0, 0],
      lElbowX: 0,
      rArmPos: [0, 0, 0],
      rArmRot: [0, 0, 0],
      rElbowX: 0,
      lFingerCurl: 0.38,
      rFingerCurl: 0.38,
      lWristTwist: 0,
      rWristTwist: 0,
      camPitch: 0,
      camRoll: 0,
      camYaw: 0,
      camY: 0,
      chestPitch: 0,
      chestYaw: 0,
      chestScalePulse: 0,
      puffStrength: 0,
      coughTriggered,
      sniffleTriggered,
      shiverFactor: coldFactor * (isStandingIdle ? 1.0 : 0.45),
    };

    // Regular respiratory exhale puff window
    if (this.breathPhase >= 0.46 && this.breathPhase <= 0.86) {
      const ex = Math.sin(((this.breathPhase - 0.46) / 0.4) * Math.PI);
      out.puffStrength = Math.max(out.puffStrength, ex * (0.45 + fatigue * 0.55));
    }

    // Apply bespoke lifelike kinematics per active micro-behavior
    const micro = Math.sin(p * Math.PI * 5.0);
    const scrub = Math.sin(p * Math.PI * 7.0);

    switch (this.currentAction) {
      case 'inspectWristImplant': {
        // Bring left forearm up & supinate wrist to inspect glowing ANINO implant node
        out.lArmPos = [0.16 * w, 0.22 * w, -0.18 * w];
        out.lArmRot = [0.46 * w, 0.72 * w, -0.68 * w];
        out.lElbowX = 0.72 * w;
        out.lWristTwist = 0.65 * w;
        out.lFingerCurl = 0.28;
        out.camPitch = -0.06 * w;
        out.camYaw = 0.05 * w;
        out.chestYaw = -0.08 * w;
        break;
      }
      case 'scratchChest': {
        out.rArmPos = [-0.22 * w, 0.14 * w, -0.04 * w + scrub * 0.018 * w];
        out.rArmRot = [0.45 * w, -0.92 * w, 0.44 * w];
        out.rElbowX = 1.15 * w + scrub * 0.12 * w;
        out.rWristTwist = -0.35 * w;
        out.rFingerCurl = 0.62 + scrub * 0.12;
        out.camPitch = -0.03 * w;
        break;
      }
      case 'scratchGroinBelt': {
        out.rArmPos = [-0.14 * w, -0.10 * w, 0.04 * w];
        out.rArmRot = [-0.18 * w, -0.62 * w, 0.34 * w + scrub * 0.08 * w];
        out.rElbowX = 0.35 * w;
        out.rFingerCurl = 0.58 + scrub * 0.1;
        out.camPitch = -0.025 * w;
        out.camRoll = 0.018 * w;
        break;
      }
      case 'scratchArm': {
        out.lArmPos = [0.06 * w, 0.05 * w, -0.06 * w];
        out.lArmRot = [0.12 * w, 0.28 * w, 0.08 * w];
        out.rArmPos = [-0.28 * w, 0.08 * w + scrub * 0.02 * w, -0.10 * w];
        out.rArmRot = [0.35 * w, -0.82 * w, 0.25 * w];
        out.rElbowX = 0.92 * w;
        out.rFingerCurl = 0.64;
        out.camYaw = 0.04 * w;
        break;
      }
      case 'rubNeck': {
        out.rArmPos = [-0.08 * w, 0.28 * w, 0.06 * w];
        out.rArmRot = [1.05 * w, -0.45 * w, -0.32 * w + micro * 0.06 * w];
        out.rElbowX = 1.25 * w;
        out.rFingerCurl = 0.55;
        out.camPitch = 0.03 * w;
        out.camRoll = -0.045 * w;
        break;
      }
      case 'stretchShoulders': {
        const lift = Math.sin(p * Math.PI);
        out.lArmPos = [-0.05 * lift, 0.14 * lift, 0.04 * lift];
        out.rArmPos = [0.05 * lift, 0.14 * lift, 0.04 * lift];
        out.lArmRot = [-0.28 * lift, -0.15 * lift, -0.22 * lift];
        out.rArmRot = [-0.28 * lift, 0.15 * lift, 0.22 * lift];
        out.lElbowX = -0.25 * lift;
        out.rElbowX = -0.25 * lift;
        out.lFingerCurl = 0.14;
        out.rFingerCurl = 0.14;
        out.chestPitch = 0.09 * lift;
        out.camPitch = 0.045 * lift;
        out.chestScalePulse = 0.028 * lift;
        break;
      }
      case 'checkGripGloves': {
        out.lArmPos = [0.11 * w, 0.14 * w, -0.15 * w];
        out.rArmPos = [-0.11 * w, 0.14 * w, -0.15 * w];
        out.lArmRot = [0.38 * w, 0.42 * w, -0.35 * w];
        out.rArmRot = [0.38 * w, -0.42 * w, 0.35 * w];
        out.lElbowX = 0.52 * w + micro * 0.12 * w;
        out.rElbowX = 0.52 * w - micro * 0.12 * w;
        const flex = 0.5 + 0.45 * Math.sin(p * Math.PI * 4.0);
        out.lFingerCurl = flex;
        out.rFingerCurl = flex;
        out.lWristTwist = 0.45 * w;
        out.rWristTwist = -0.45 * w;
        out.camPitch = -0.05 * w;
        break;
      }
      case 'glanceOverShoulder': {
        const dir = p < 0.5 ? 1 : 0.7;
        out.camYaw = 0.26 * w * dir;
        out.camRoll = -0.025 * w;
        out.chestYaw = 0.16 * w;
        break;
      }
      case 'lookAround': {
        const sweep = Math.sin(p * Math.PI * 2);
        out.camYaw = sweep * 0.22 * w;
        out.camPitch = Math.cos(p * Math.PI * 2) * 0.03 * w;
        break;
      }
      case 'cough': {
        const spasm = Math.max(0, Math.sin(p * Math.PI * 4.0));
        out.rArmPos = [-0.16 * w, 0.25 * w - spasm * 0.02, -0.10 * w];
        out.rArmRot = [0.68 * w, -0.64 * w, 0.26 * w];
        out.rElbowX = 1.12 * w;
        out.rFingerCurl = 0.88;
        out.camPitch = -0.08 * w - spasm * 0.045;
        out.camY = -0.035 * spasm;
        out.chestPitch = -0.18 * w - spasm * 0.08;
        out.chestScalePulse = -0.02 * spasm;
        out.puffStrength = Math.max(out.puffStrength, spasm * 1.15);
        break;
      }
      case 'sniffle': {
        out.lArmPos = [0.13 * w, 0.24 * w, -0.12 * w];
        out.lArmRot = [0.64 * w, 0.56 * w, -0.32 * w];
        out.lElbowX = 1.04 * w;
        out.lFingerCurl = 0.72;
        out.camPitch = -0.03 * w + Math.sin(p * Math.PI * 2) * 0.015;
        break;
      }
      case 'blowHands': {
        const exhalePulse = Math.max(0, Math.sin(p * Math.PI * 2.5));
        out.lArmPos = [0.16 * w, 0.22 * w, -0.14 * w];
        out.rArmPos = [-0.16 * w, 0.22 * w, -0.14 * w];
        out.lArmRot = [0.58 * w, 0.48 * w, -0.38 * w];
        out.rArmRot = [0.58 * w, -0.48 * w, 0.38 * w];
        out.lElbowX = 0.96 * w;
        out.rElbowX = 0.96 * w;
        out.lWristTwist = 0.55 * w;
        out.rWristTwist = -0.55 * w;
        out.lFingerCurl = 0.48;
        out.rFingerCurl = 0.48;
        out.camPitch = -0.06 * w;
        out.puffStrength = Math.max(out.puffStrength, exhalePulse * 1.25);
        break;
      }
      case 'chestHurt': {
        out.lArmPos = [0.20 * w, 0.12 * w, -0.05 * w];
        out.lArmRot = [0.42 * w, 0.88 * w, -0.45 * w];
        out.lElbowX = 1.08 * w;
        out.lFingerCurl = 0.76;
        out.camPitch = -0.07 * w;
        out.camRoll = -0.042 * w;
        out.camY = -0.028 * w;
        out.chestPitch = -0.14 * w;
        out.puffStrength = Math.max(out.puffStrength, w * 0.9);
        break;
      }
      case 'shieldEyesRain': {
        out.lArmPos = [0.14 * w, 0.30 * w, -0.12 * w];
        out.lArmRot = [0.85 * w, 0.42 * w, -0.58 * w];
        out.lElbowX = 0.85 * w;
        out.lFingerCurl = 0.18;
        out.camPitch = 0.04 * w;
        break;
      }
      case 'checkRainPalm': {
        out.rArmPos = [-0.04 * w, 0.14 * w, -0.22 * w];
        out.rArmRot = [0.35 * w, -0.18 * w, 0.55 * w];
        out.rElbowX = -0.25 * w;
        out.rWristTwist = -0.95 * w;
        out.rFingerCurl = 0.12;
        out.camPitch = -0.03 * w;
        out.camYaw = -0.06 * w;
        break;
      }
      case 'wipeRainFace': {
        const swipe = Math.sin(p * Math.PI * 3.0);
        out.rArmPos = [-0.14 * w + swipe * 0.05 * w, 0.28 * w, -0.12 * w];
        out.rArmRot = [0.82 * w, -0.45 * w + swipe * 0.18 * w, 0.32 * w];
        out.rElbowX = 0.98 * w;
        out.rFingerCurl = 0.24;
        out.camPitch = -0.03 * w;
        break;
      }
      case 'shakeRainHands': {
        const shake = Math.sin(p * Math.PI * 8.0);
        out.lArmPos = [0.02 * w, 0.04 * w + shake * 0.035 * w, -0.14 * w];
        out.rArmPos = [-0.02 * w, 0.04 * w - shake * 0.035 * w, -0.14 * w];
        out.lArmRot = [-0.15 * w, 0.1 * w, -0.25 * w];
        out.rArmRot = [-0.15 * w, -0.1 * w, 0.25 * w];
        out.lElbowX = 0.2 * w;
        out.rElbowX = 0.2 * w;
        out.lFingerCurl = 0.16;
        out.rFingerCurl = 0.16;
        break;
      }
      case 'hunchRainCollar': {
        out.lArmPos = [0.10 * w, 0.18 * w, -0.03 * w];
        out.rArmPos = [-0.10 * w, 0.18 * w, -0.03 * w];
        out.lArmRot = [0.48 * w, 0.65 * w, -0.22 * w];
        out.rArmRot = [0.48 * w, -0.65 * w, 0.22 * w];
        out.lElbowX = 0.9 * w;
        out.rElbowX = 0.9 * w;
        out.lFingerCurl = 0.85;
        out.rFingerCurl = 0.85;
        out.camPitch = -0.06 * w;
        out.chestPitch = -0.12 * w;
        break;
      }
      case 'none':
      default:
        break;
    }

    // Add freezing shiver tremor when coldFactor is elevated
    if (coldFactor > 0.28 && this.currentAction === 'none') {
      const shiver = Math.sin(this.breathPhase * Math.PI * 32.0) * (coldFactor - 0.28) * 0.012;
      out.lArmPos[0] += shiver;
      out.rArmPos[0] -= shiver;
    }

    return out;
  }

  private startAction(action: IdleActionType, duration: number): void {
    this.currentAction = action;
    this.actionTimer = 0;
    this.actionDuration = duration;
  }

  private pickIdleAction(
    coldFactor: number,
    rainIntensity: number,
    fatigue: number,
  ): { action: IdleActionType; duration: number } {
    const r = this.nextRand();
    if (rainIntensity > 0.35 && r < 0.42) {
      const rainPool: { action: IdleActionType; duration: number }[] = [
        { action: 'shieldEyesRain', duration: 2.6 },
        { action: 'checkRainPalm', duration: 2.4 },
        { action: 'wipeRainFace', duration: 2.1 },
        { action: 'shakeRainHands', duration: 1.8 },
        { action: 'hunchRainCollar', duration: 2.8 },
      ];
      return rainPool[Math.floor(this.nextRand() * rainPool.length)];
    }

    if (coldFactor > 0.32 && r < 0.36) {
      return this.nextRand() < 0.65
        ? { action: 'blowHands', duration: 2.9 }
        : { action: 'sniffle', duration: 1.7 };
    }

    if (fatigue > 0.45 && r < 0.35) {
      return this.nextRand() < 0.5
        ? { action: 'chestHurt', duration: 2.7 }
        : { action: 'cough', duration: 2.1 };
    }

    const pool: { action: IdleActionType; duration: number }[] = [
      { action: 'inspectWristImplant', duration: 2.7 },
      { action: 'scratchChest', duration: 2.3 },
      { action: 'scratchGroinBelt', duration: 2.1 },
      { action: 'scratchArm', duration: 2.2 },
      { action: 'rubNeck', duration: 2.4 },
      { action: 'stretchShoulders', duration: 2.5 },
      { action: 'checkGripGloves', duration: 2.3 },
      { action: 'glanceOverShoulder', duration: 2.2 },
      { action: 'cough', duration: 2.0 },
      { action: 'sniffle', duration: 1.7 },
      { action: 'lookAround', duration: 2.6 },
      { action: 'chestHurt', duration: 2.5 },
    ];
    return pool[Math.floor(this.nextRand() * pool.length)];
  }

  private pickWalkMicroAction(
    coldFactor: number,
    rainIntensity: number,
    fatigue: number,
  ): { action: IdleActionType; duration: number } {
    const r = this.nextRand();
    if (rainIntensity > 0.4 && r < 0.45) {
      return this.nextRand() < 0.5
        ? { action: 'wipeRainFace', duration: 1.8 }
        : { action: 'shieldEyesRain', duration: 2.1 };
    }
    if (coldFactor > 0.38 && r < 0.45) {
      return this.nextRand() < 0.55
        ? { action: 'sniffle', duration: 1.5 }
        : { action: 'cough', duration: 1.9 };
    }
    if (fatigue > 0.35 || r < 0.42) {
      return { action: 'chestHurt', duration: 2.3 };
    }
    return this.nextRand() < 0.55
      ? { action: 'cough', duration: 1.9 }
      : { action: 'sniffle', duration: 1.5 };
  }
}
