import {
  isHangingMoveState,
  isRollingMoveState,
  isVaultingMoveState,
  type ClimbFenceDef,
  type ClimbLadderDef,
  type ClimbPipeDef,
  type InputSnapshot,
  type LedgeSurface,
  type MovementState,
  type PhysicsEvents,
  type PlayerSimState,
  type WorldBox,
  type WorldSlope,
} from './types';
import { ABYSS_DEATH_Y, getSurfaceMaterialAt } from './levelData';

export interface ClimbablesSet {
  pipes: ClimbPipeDef[];
  ladders: ClimbLadderDef[];
  fences: ClimbFenceDef[];
}

const EMPTY_CLIMBABLES: ClimbablesSet = { pipes: [], ladders: [], fences: [] };

export const PLAYER_RADIUS = 0.36;
export const PLAYER_HEIGHT = 1.75;
export const CROUCH_HEIGHT = 1.02;
export const SLIDE_HEIGHT = 0.86;

export const STAND_EYE_HEIGHT = 1.56;
export const CROUCH_EYE_HEIGHT = 0.88;
export const SLIDE_EYE_HEIGHT = 0.56;
export const ROLL_EYE_HEIGHT = 0.46;
export const COLLAPSE_EYE_HEIGHT = 0.24;
export const DEAD_SPLAT_EYE_HEIGHT = 0.18;
export const HANG_EYE_HEIGHT = 1.30;
export const PLAYER_EYE_HEIGHT = STAND_EYE_HEIGHT;

export const SPLAT_DROP_HEIGHT = 1.6;
export const DEAD_SPLAT_DROP_HEIGHT = 3.1;
export const ROLL_MAX_DROP_HEIGHT = 4.5;

const GRAVITY = 22.5;
const WALK_SPEED = 3.35;
const SPRINT_SPEED = 6.5;
const CROUCH_SPEED = 2.05;
const GROUND_ACCEL = 20.5;
const AIR_ACCEL = 11.5;
const GROUND_FRICTION = 14.0;
const JUMP_SPEED = 8.15;

const ROLL_DURATION = 0.56;
const ROLL_COOLDOWN = 0.55;
const ROLL_BUFFER_DURATION = 0.24;

const SLIDE_MIN_SPEED = 4.65;
const SLIDE_COOLDOWN = 1.1;
const SLIDE_MAX_FLAT_TIME = 0.6;
const SLIDE_END_SPEED = 2.75;
const SLIDE_FLAT_DECEL = 6.8;
const SLIDE_MAX_DOWNHILL_SPEED = 12.6;

const COYOTE_DURATION = 0.11;
const JUMP_BUFFER_DURATION = 0.13;
const GRAB_BUFFER_DURATION = 0.14;

const MAX_STAMINA = 100;
const HANG_DRAIN_PER_SEC = 14.5;
const HANG_BRACE_DRAIN_PER_SEC = 7.5;
const SHIMMY_EXTRA_DRAIN_PER_SEC = 9.5;
const SPRINT_DRAIN_PER_SEC = 5.2;
export const WALL_POP_ENABLED = false;
const LEDGE_CATCH_DURATION = 0.15;
const LEDGE_HOP_WINDUP = 0.15;
const DROP_TO_HANG_DURATION = 0.44;
export const FAST_MANTLE_DURATION = 0.7;
export const SLOW_MANTLE_DURATION = 1.15;
export const BALANCE_CROUCH_DURATION = 0.3;
export const LEDGE_HOP_MAX_SIDE = 2.55;
export const LEDGE_HOP_MAX_UP = 1.22;
export const SHIMMY_SPEED = 0.75;
const LEDGE_JUMP_STAMINA_COST = 13;
const MANTLE_STAMINA_COST = 6;
const VAULT_STAMINA_COST = 5.5;
const STAMINA_REGEN_PER_SEC = 34;

const HANG_WALL_OFFSET = 0.34;
const HANG_FEET_BELOW_TOP = 1.62;

const CLIMB_EYE_HEIGHT = 1.44;
const PIPE_CLIMB_UP_SPEED = 0.72;
const PIPE_CLIMB_DOWN_SPEED = 0.92;
const PIPE_SLIDE_SPEED = 4.6;
const PIPE_REACH_CADENCE = 0.5;
const PIPE_DRAIN_HOLD = 8.5;
const PIPE_DRAIN_UP = 14.5;

const LADDER_CLIMB_SPEED = 1.2;
const LADDER_SLIDE_SPEED = 5.6;

const FENCE_CLIMB_UP_SPEED = 0.92;
const FENCE_SHIMMY_SPEED = 0.72;
const FENCE_SWING_DURATION = 0.42;

interface SlopeContact {
  slope: WorldSlope;
  surfaceY: number;
  ny: number;
  nz: number;
  downX: number;
  downZ: number;
  steepness: number;
}

export function getLedgeWorldAnchor(
  ledge: LedgeSurface,
  ledgeU: number,
): { x: number; y: number; z: number; yaw: number } {
  const clampedU = clamp(ledgeU, -ledge.halfWidth, ledge.halfWidth);
  return {
    x: ledge.cx + ledge.tx * clampedU + ledge.nx * HANG_WALL_OFFSET,
    y: ledge.topY - 0.04,
    z: ledge.cz + ledge.tz * clampedU + ledge.nz * HANG_WALL_OFFSET,
    yaw: Math.atan2(ledge.nx, ledge.nz),
  };
}

export function createInitialPlayerState(
  x: number,
  y: number,
  z: number,
  yaw: number,
): PlayerSimState {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    moveState: 'grounded',
    stamina: MAX_STAMINA,
    maxStamina: MAX_STAMINA,
    staminaRegenDelay: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    grabBufferTimer: 0,
    rollBufferTimer: 0,
    regrabCooldown: 0,
    peakFallSpeed: 0,
    fallPeakY: y,
    walkCycleDist: 0,
    shimmyCycleDist: 0,
    signedShimmyDist: 0,
    shimmyDir: 0,
    stridePhase: 0,
    sprintBlend: 0,
    idleTime: 0,
    collapseTimer: 0,
    exhaustedDrop: false,
    eyeHeight: STAND_EYE_HEIGHT,
    crouchToggled: false,
    isGrounded: true,
    isSprinting: false,
    onSlopeSteepness: 0,
    currentSurface: 'concrete',
    sprintAccelTimer: 0,
    skidTimer: 0,
    turnLean: 0,
    prevYaw: yaw,
    jumpKind: 'run',
    landingKind: 'none',
    landingRecoveryTimer: 0,
    landingRecoveryDuration: 0,
    slideTimer: 0,
    slideCooldown: 0,
    slideDirX: 0,
    slideDirZ: -1,
    slideSpeed: 0,
    rollTimer: 0,
    rollDuration: ROLL_DURATION,
    rollCooldown: 0,
    rollDirX: 0,
    rollDirZ: -1,
    rollSpeed: 0,
    rollExitSpeed: 4.4,
    diveClearBoxId: null,
    activeLedgeId: null,
    mantleLedgeId: null,
    ledgeU: 0,
    ledgeCatchTimer: 0,
    ledgeHopTargetId: null,
    ledgeHopTargetU: 0,
    ledgeHopTimer: 0,
    ledgeHopDuration: 0.28,
    ledgeHopPhase: 'windup',
    dropHangLedgeId: null,
    dropHangU: 0,
    airGrabArmed: false,
    grabbedViaJump: false,
    grabReleaseGrace: 0,
    transitionTimer: 0,
    transitionDuration: 0,
    transitionStart: { x, y, z },
    transitionEnd: { x, y, z },
    preVaultSpeed: 0,
    preCatchHorizSpeed: 0,
    mantleVariant: 'fast',
    balanceCrouchTimer: 0,
    vaultHandTarget: null,
    landingDip: 0,
    landingDipVel: 0,
    cameraRoll: 0,
    cameraPitchImpulse: 0,
    shakeTrauma: 0,
    motionBlurImpulse: 0,
    activeClimbId: null,
    activeClimbKind: null,
    climbU: 0,
    climbSideSign: 1,
    climbFacingNx: 0,
    climbFacingNz: 1,
    climbCycleDist: 0,
    climbReachClock: 0,
    climbSlideAccum: 0,
    climbSwingEnd: { x, y, z },
    onElectrifiedFence: false,
    electricShockTimer: 0,
    electricShockPulse: 0,
    isStealth: false,
    stealthNoise: 0,
    stealthVisibility: 0.72,
    crouchBlocked: false,
    nearGrabbableLedgeId: null,
    nearVaultableBoxId: null,
    nearClimbableKind: null,
    nearClimbableId: null,
  };
}

export function computeStealthMetrics(params: {
  moveState: PlayerSimState['moveState'];
  horizSpeed: number;
  landedImpact: number;
  jumped: boolean;
  startedSlide: boolean;
  startedRoll: boolean;
  grabbedNoise: boolean;
  prevNoise: number;
  dt: number;
}): { isStealth: boolean; stealthNoise: number; stealthVisibility: number } {
  const {
    moveState,
    horizSpeed,
    landedImpact,
    jumped,
    startedSlide,
    startedRoll,
    grabbedNoise,
    prevNoise,
    dt,
  } = params;

  const isStealth = moveState === 'crouching';
  let targetNoise = 0.02;
  if (moveState === 'crouching') {
    targetNoise = horizSpeed < 0.12 ? 0.02 : clamp(0.06 + (horizSpeed / CROUCH_SPEED) * 0.14, 0.04, 0.22);
  } else if (moveState === 'grounded') {
    targetNoise =
      horizSpeed < 0.12
        ? 0.04
        : horizSpeed > 4.4
          ? clamp(0.65 + ((horizSpeed - 4.4) / 2.2) * 0.25, 0.65, 0.92)
          : clamp(0.24 + (horizSpeed / WALK_SPEED) * 0.24, 0.24, 0.5);
  } else if (moveState === 'sliding') {
    targetNoise = 0.78;
  } else if (isRollingMoveState(moveState)) {
    targetNoise = 0.68;
  } else if (moveState === 'pipeSliding' || moveState === 'ladderSliding') {
    targetNoise = 0.72;
  } else if (moveState === 'pipeClimbing' || moveState === 'ladderClimbing' || moveState === 'fenceClimbing') {
    targetNoise = horizSpeed > 0.1 ? 0.42 : 0.22;
  } else if (isVaultingMoveState(moveState) || moveState === 'mantling' || moveState === 'fenceSwingOver') {
    targetNoise = 0.58;
  } else if (moveState === 'airborne') {
    targetNoise = 0.26;
  }

  let impulse = 0;
  if (landedImpact > 0.05) impulse = Math.max(impulse, clamp(0.32 + landedImpact * 0.68, 0, 1));
  if (jumped) impulse = Math.max(impulse, 0.48);
  if (startedSlide) impulse = Math.max(impulse, 0.8);
  if (startedRoll) impulse = Math.max(impulse, 0.68);
  if (grabbedNoise) impulse = Math.max(impulse, 0.56);

  const decayedPrev = Math.max(0, prevNoise - dt * 2.2);
  const stealthNoise = clamp(Math.max(targetNoise, impulse, decayedPrev), 0, 1);

  const stealthVisibility =
    moveState === 'crouching'
      ? horizSpeed < 0.12
        ? 0.28
        : 0.4
      : moveState === 'sliding' || isRollingMoveState(moveState) || moveState === 'collapsed'
        ? 0.36
        : moveState === 'grounded'
          ? horizSpeed > 4.4
            ? 0.95
            : 0.74
          : 0.88;

  return { isStealth, stealthNoise, stealthVisibility };
}

export function stepParkourPhysics(
  state: PlayerSimState,
  input: InputSnapshot,
  dt: number,
  boxes: WorldBox[],
  ledges: LedgeSurface[],
  slopes: WorldSlope[] = [],
  climbs: ClimbablesSet = EMPTY_CLIMBABLES,
): PhysicsEvents {
  const events = stepParkourPhysicsInternal(
    state,
    input,
    dt,
    boxes,
    ledges,
    slopes,
    climbs,
  );
  const horizSpeed = Math.hypot(state.vx, state.vz);
  const grabbedNoise =
    events.grabbedLedge ||
    events.grabbedLadder ||
    events.grabbedFence ||
    events.grabbedPipeKind !== null ||
    events.ledgeJumped ||
    events.vaulted;
  const metrics = computeStealthMetrics({
    moveState: state.moveState,
    horizSpeed,
    landedImpact: events.landedImpact,
    jumped: events.jumped,
    startedSlide: events.startedSlide,
    startedRoll: events.startedRoll,
    grabbedNoise,
    prevNoise: state.stealthNoise,
    dt,
  });
  state.isStealth = metrics.isStealth;
  state.stealthNoise = metrics.stealthNoise;
  state.stealthVisibility = metrics.stealthVisibility;
  state.crouchBlocked =
    state.moveState === 'crouching' && !hasHeadroomForStanding(state, boxes);
  return events;
}

function stepParkourPhysicsInternal(
  state: PlayerSimState,
  input: InputSnapshot,
  dt: number,
  boxes: WorldBox[],
  ledges: LedgeSurface[],
  slopes: WorldSlope[] = [],
  climbs: ClimbablesSet = EMPTY_CLIMBABLES,
): PhysicsEvents {
  const events: PhysicsEvents = {
    jumped: false,
    ledgeJumped: false,
    landedImpact: 0,
    grabbedLedge: false,
    braceScraped: false,
    slippedExhausted: false,
    releasedLedge: false,
    mantled: false,
    mantleVariant: null,
    vaulted: false,
    vaultedVariant: null,
    startedSlide: false,
    startedRoll: false,
    startedDiveRoll: false,
    startedSkid: false,
    startedLedgeHop: false,
    startedDropToHang: false,
    landedKind: 'none',
    collapsedSplat: false,
    deadSplat: false,
    gotUp: false,
    footstepDist: 0,
    shimmyDist: 0,
    grabbedPipeKind: null,
    pipeReachStepKind: null,
    pipeSlideDist: 0,
    pipeSlideKind: null,
    grabbedLadder: false,
    ladderStepDist: 0,
    ladderSlideDist: 0,
    grabbedFence: false,
    fenceStepDist: 0,
    fenceSwingOver: false,
    electricShock: false,
    shockDamage: 0,
    fellInAbyss: false,
  };

  state.onElectrifiedFence = false;
  if (state.electricShockPulse > 0) {
    state.electricShockPulse = Math.max(0, state.electricShockPulse - dt * 2.8);
  }
  updateCameraImpulses(state, dt);

  const yawDiff = normalizeAngle(state.yaw - state.prevYaw);
  state.prevYaw = state.yaw;
  const yawRate = dt > 0.0001 ? yawDiff / dt : 0;
  const preHorizSpeed = Math.hypot(state.vx, state.vz);
  const targetTurnLean =
    state.isGrounded && preHorizSpeed > 2.2
      ? clamp(yawRate / 2.8, -1, 1) * clamp((preHorizSpeed - 2.0) / 3.5, 0, 1)
      : 0;
  state.turnLean = lerp(state.turnLean, targetTurnLean, Math.min(1, 10 * dt));

  if (state.landingRecoveryTimer > 0) {
    state.landingRecoveryTimer = Math.max(0, state.landingRecoveryTimer - dt);
    if (state.landingRecoveryTimer === 0) {
      state.landingKind = 'none';
      state.landingRecoveryDuration = 0;
    }
  }

  if (state.regrabCooldown > 0) {
    state.regrabCooldown = Math.max(0, state.regrabCooldown - dt);
  }
  if (state.staminaRegenDelay > 0) {
    state.staminaRegenDelay = Math.max(0, state.staminaRegenDelay - dt);
  }
  if (state.slideCooldown > 0 && state.moveState !== 'sliding') {
    state.slideCooldown = Math.max(0, state.slideCooldown - dt);
  }
  if (state.rollCooldown > 0 && !isRollingMoveState(state.moveState)) {
    state.rollCooldown = Math.max(0, state.rollCooldown - dt);
  }
  if (state.balanceCrouchTimer > 0 && state.moveState === 'grounded') {
    state.balanceCrouchTimer = Math.max(0, state.balanceCrouchTimer - dt);
  }
  if (state.isGrounded) {
    state.preCatchHorizSpeed = preHorizSpeed;
  } else if (!isHangingMoveState(state.moveState) && state.moveState !== 'mantling') {
    state.preCatchHorizSpeed = Math.max(
      state.preCatchHorizSpeed * Math.max(0, 1 - 0.85 * dt),
      preHorizSpeed,
    );
  }

  if (input.jumpJustPressed) {
    state.jumpBufferTimer = JUMP_BUFFER_DURATION;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  if (input.grabJustPressed) {
    state.grabBufferTimer = GRAB_BUFFER_DURATION;
  } else if (!input.grabHeld) {
    state.grabBufferTimer = Math.max(0, state.grabBufferTimer - dt);
  }

  // Timed Roll input: Q / mobile Roll button, OR timed Crouch while descending in mid-air
  const airRollCrouch =
    !state.isGrounded && state.vy < -1.0 && Boolean(input.crouchJustPressed);
  if (input.rollJustPressed || airRollCrouch) {
    if (state.rollCooldown <= 0) {
      state.rollBufferTimer = ROLL_BUFFER_DURATION;
    }
  } else {
    state.rollBufferTimer = Math.max(0, state.rollBufferTimer - dt);
  }

  // Smooth real-life eye height interpolation
  const targetEyeHeight =
    state.moveState === 'dead_splat'
      ? DEAD_SPLAT_EYE_HEIGHT
      : state.moveState === 'collapsed'
        ? COLLAPSE_EYE_HEIGHT
        : state.moveState === 'getting_up'
          ? lerp(
              COLLAPSE_EYE_HEIGHT,
              STAND_EYE_HEIGHT,
              clamp(
                state.transitionTimer / Math.max(0.01, state.transitionDuration),
                0,
                1,
              ),
            )
          : isRollingMoveState(state.moveState)
            ? ROLL_EYE_HEIGHT
            : state.moveState === 'sliding'
              ? SLIDE_EYE_HEIGHT
              : state.moveState === 'crouching'
                ? CROUCH_EYE_HEIGHT
                : isHangingMoveState(state.moveState)
                  ? HANG_EYE_HEIGHT
                  : state.moveState === 'ledgeHop'
                    ? HANG_EYE_HEIGHT + (state.ledgeHopPhase === 'air' ? 0.06 : -0.04)
                    : state.moveState === 'dropToHang'
                      ? lerp(
                          CROUCH_EYE_HEIGHT,
                          HANG_EYE_HEIGHT,
                          clamp(
                            state.transitionTimer /
                              Math.max(0.01, state.transitionDuration),
                            0,
                            1,
                          ),
                        )
                      : state.moveState === 'pipeClimbing' ||
                      state.moveState === 'pipeSliding' ||
                      state.moveState === 'ladderClimbing' ||
                      state.moveState === 'ladderSliding' ||
                      state.moveState === 'fenceClimbing' ||
                      state.moveState === 'fenceSwingOver'
                    ? CLIMB_EYE_HEIGHT
                    : state.moveState === 'grounded' &&
                        state.balanceCrouchTimer > 0
                      ? lerp(
                          STAND_EYE_HEIGHT,
                          CROUCH_EYE_HEIGHT + 0.22,
                          clamp(state.balanceCrouchTimer / BALANCE_CROUCH_DURATION, 0, 1),
                        )
                      : state.moveState === 'grounded' &&
                          state.landingRecoveryTimer > 0 &&
                          state.landingKind === 'hard'
                        ? lerp(
                            STAND_EYE_HEIGHT,
                            CROUCH_EYE_HEIGHT + 0.14,
                            clamp(
                              (state.landingRecoveryTimer /
                                Math.max(0.01, state.landingRecoveryDuration)) *
                                1.35,
                              0,
                              1,
                            ),
                          )
                        : STAND_EYE_HEIGHT;
  state.eyeHeight = lerp(state.eyeHeight, targetEyeHeight, Math.min(1, 15 * dt));

  // === 0A. FATAL DEAD SPLAT (HIGH DROP WITHOUT BREAKFALL ROLL) ===
  if (state.moveState === 'dead_splat') {
    state.collapseTimer += dt;
    state.vx *= Math.max(0, 1 - 12 * dt);
    state.vz *= Math.max(0, 1 - 12 * dt);
    state.vy -= GRAVITY * dt;
    if (state.vy < -28) state.vy = -28;
    state.x += state.vx * dt;
    state.y += state.vy * dt;
    state.z += state.vz * dt;
    resolveWorldCollisions(state, boxes, slopes, SLIDE_HEIGHT, events, true);
    state.isSprinting = false;
    state.cameraRoll = lerp(state.cameraRoll, 0.18, Math.min(1, 10 * dt));
    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;
    if (state.y < ABYSS_DEATH_Y) {
      events.fellInAbyss = true;
    }
    return events;
  }

  // === 0B. COLLAPSED ON FLOOR (SPLAT) -> TAP JUMP TO GET UP ===
  if (state.moveState === 'collapsed') {
    state.collapseTimer += dt;
    state.idleTime += dt;
    state.isSprinting = false;
    state.sprintBlend = lerp(state.sprintBlend, 0, Math.min(1, 8 * dt));
    state.cameraRoll = lerp(state.cameraRoll, 0.09, Math.min(1, 6 * dt));
    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;

    const spd = Math.hypot(state.vx, state.vz);
    if (spd > 0.001) {
      const next = Math.max(0, spd - 14.0 * dt);
      const ratio = next / spd;
      state.vx *= ratio;
      state.vz *= ratio;
    }

    state.vy -= GRAVITY * dt;
    if (state.vy < -28) state.vy = -28;
    state.x += state.vx * dt;
    state.y += state.vy * dt;
    state.z += state.vz * dt;
    resolveWorldCollisions(state, boxes, slopes, SLIDE_HEIGHT, events, true);

    if (state.y < ABYSS_DEATH_Y) {
      events.fellInAbyss = true;
      return events;
    }

    if (
      state.collapseTimer >= 0.22 &&
      (state.jumpBufferTimer > 0 || Boolean(input.crouchJustPressed))
    ) {
      state.jumpBufferTimer = 0;
      state.moveState = 'getting_up';
      state.transitionTimer = 0;
      state.transitionDuration = 0.55;
      state.stamina = Math.max(state.stamina, 38);
      state.staminaRegenDelay = 0.35;
      state.exhaustedDrop = false;
      state.idleTime = 0;
      state.cameraPitchImpulse += 0.07;
      state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.16);
      events.gotUp = true;
    }
    return events;
  }

  // === 0C. GETTING UP FROM FLOOR ===
  if (state.moveState === 'getting_up') {
    state.transitionTimer += dt;
    state.vx = 0;
    state.vz = 0;
    state.vy = 0;
    state.isSprinting = false;
    state.cameraRoll = lerp(state.cameraRoll, 0, Math.min(1, 10 * dt));
    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;

    if (state.transitionTimer >= state.transitionDuration) {
      state.moveState = hasHeadroomForStanding(state, boxes)
        ? 'grounded'
        : 'crouching';
      state.crouchToggled = state.moveState === 'crouching';
      state.isGrounded = true;
      state.fallPeakY = state.y;
      state.idleTime = 0;
    }
    return events;
  }

  // === 0D. ACTIVE PARKOUR BREAKFALL ROLL / FORWARD DIVE ROLL ===
  if (isRollingMoveState(state.moveState)) {
    state.rollTimer += dt;
    state.idleTime = 0;
    state.isSprinting = false;
    const progress = clamp(state.rollTimer / Math.max(0.01, state.rollDuration), 0, 1);
    const speedCurve = lerp(state.rollSpeed, state.rollExitSpeed, progress * progress);
    state.vx = state.rollDirX * speedCurve;
    state.vz = state.rollDirZ * speedCurve;
    state.vy -= GRAVITY * dt;
    if (state.vy < -28) state.vy = -28;
    state.x += state.vx * dt;
    state.y += state.vy * dt;
    state.z += state.vz * dt;
    resolveWorldCollisions(state, boxes, slopes, SLIDE_HEIGHT, events, true);

    state.cameraRoll = Math.sin(progress * Math.PI) * 0.12;
    state.fallPeakY = state.y;
    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;

    if (state.y < ABYSS_DEATH_Y) {
      events.fellInAbyss = true;
      return events;
    }

    if (progress >= 1) {
      state.rollCooldown = ROLL_COOLDOWN;
      state.diveClearBoxId = null;
      if (!state.isGrounded) {
        state.moveState = 'airborne';
      } else if (!hasHeadroomForStanding(state, boxes) || input.crouchHeld) {
        state.moveState = 'crouching';
        state.crouchToggled = true;
      } else {
        state.moveState = 'grounded';
        state.crouchToggled = false;
        state.sprintBlend = Math.max(state.sprintBlend, 0.55);
      }
      state.currentSurface = getSurfaceMaterialAt(
        state.x,
        state.y,
        state.z,
        slopes,
        boxes,
      );
    }
    return events;
  }

  // === 1. ACTIVE MANTLE, VAULT, OR FENCE SWING-OVER TRANSITION ===
  if (
    state.moveState === 'mantling' ||
    isVaultingMoveState(state.moveState) ||
    state.moveState === 'fenceSwingOver'
  ) {
    state.idleTime = 0;
    state.transitionTimer += dt;
    const rawT = Math.min(1, state.transitionTimer / state.transitionDuration);
    const smoothT = rawT * rawT * (3 - 2 * rawT);
    const t =
      state.moveState === 'mantling' && state.mantleVariant === 'slow'
        ? clamp(smoothT + Math.sin(rawT * Math.PI * 2) * 0.055, 0, 1)
        : smoothT;
    const activeIsVault = isVaultingMoveState(state.moveState);
    const arcHeight =
      state.moveState === 'kongVault'
        ? 0.72
        : state.moveState === 'lazyVault'
          ? 0.56
          : activeIsVault
            ? 0.54
            : state.moveState === 'fenceSwingOver'
              ? 0.42
              : 0.16;
    const arcY = Math.sin(rawT * Math.PI) * arcHeight;
    state.x = lerp(state.transitionStart.x, state.transitionEnd.x, t);
    state.y = lerp(state.transitionStart.y, state.transitionEnd.y, t) + arcY;
    state.z = lerp(state.transitionStart.z, state.transitionEnd.z, t);
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    if (activeIsVault) {
      const vaultSign = state.vaultHandTarget?.side ?? (state.cameraRoll < 0 ? -1 : 1);
      if (state.moveState === 'kongVault') {
        state.cameraRoll = Math.sin(rawT * Math.PI) * 0.035;
      } else if (state.moveState === 'lazyVault') {
        state.cameraRoll = Math.sin(rawT * Math.PI) * vaultSign * 0.52;
      } else {
        state.cameraRoll = Math.sin(rawT * Math.PI) * vaultSign * 0.42;
      }
      state.fallPeakY = state.y;
    } else if (state.moveState === 'fenceSwingOver') {
      state.cameraRoll = Math.sin(rawT * Math.PI) * 0.14;
      state.fallPeakY = Math.max(state.transitionEnd.y + 0.15, state.y);
    } else {
      state.cameraPitchImpulse = lerp(
        state.cameraPitchImpulse,
        rawT < 0.62 ? -0.09 : 0.05,
        Math.min(1, 10 * dt),
      );
      state.fallPeakY = state.y;
    }
    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;
    state.nearClimbableKind = null;
    state.nearClimbableId = null;

    if (rawT >= 1) {
      const completedVaultKind = activeIsVault ? state.moveState : null;
      const completedMantle = state.moveState === 'mantling';
      if (activeIsVault) {
        const fwdX = -Math.sin(state.yaw);
        const fwdZ = -Math.cos(state.yaw);
        const minExit =
          state.moveState === 'kongVault'
            ? 5.6
            : state.moveState === 'lazyVault'
              ? 4.6
              : 5.4;
        const speedScale = state.moveState === 'lazyVault' ? 0.96 : 1.06;
        const exitSpeed = Math.max(
          minExit,
          Math.max(state.preVaultSpeed * speedScale, state.sprintBlend * 6.5),
        );
        state.sprintBlend = Math.max(
          state.sprintBlend,
          state.moveState === 'lazyVault' ? 0.52 : 0.78,
        );
        state.vx = fwdX * exitSpeed;
        state.vz = fwdZ * exitSpeed;
        state.vaultHandTarget = null;
      } else if (state.moveState === 'fenceSwingOver') {
        const fwdX = -Math.sin(state.yaw);
        const fwdZ = -Math.cos(state.yaw);
        state.vx = fwdX * 1.6;
        state.vz = fwdZ * 1.6;
        state.activeClimbId = null;
        state.activeClimbKind = null;
      }
      const wasSwing = state.moveState === 'fenceSwingOver';
      state.mantleLedgeId = null;
      if (completedMantle) {
        const gBelow = getGroundHeightBelow(state.x, state.y + 0.15, state.z, boxes, slopes);
        if (Number.isFinite(gBelow)) {
          state.y = gBelow;
        }
        state.isGrounded = true;
        state.moveState = hasHeadroomForStanding(state, boxes)
          ? 'grounded'
          : 'crouching';
        state.balanceCrouchTimer = BALANCE_CROUCH_DURATION;
        state.peakFallSpeed = 0;
        state.fallPeakY = state.y;
        state.cameraPitchImpulse += 0.055;
        resolveWorldCollisions(
          state,
          boxes,
          slopes,
          state.moveState === 'crouching' ? CROUCH_HEIGHT : PLAYER_HEIGHT,
          events,
          false,
          climbs,
        );
        if (Number.isFinite(gBelow) && Math.abs(state.y - gBelow) <= 0.08) {
          state.y = gBelow;
          state.vy = 0;
          state.isGrounded = true;
        }
      } else {
        state.moveState = 'airborne';
        state.isGrounded = false;
        state.peakFallSpeed = 0;
        if (!wasSwing) {
          state.fallPeakY = state.y;
        }
        resolveWorldCollisions(state, boxes, slopes, PLAYER_HEIGHT, events, false, climbs);
      }
      if (completedVaultKind === 'kongVault' && state.rollBufferTimer > 0) {
        const gBelow = getGroundHeightBelow(state.x, state.y + 0.15, state.z, boxes, slopes);
        if (state.isGrounded || (Number.isFinite(gBelow) && state.y - gBelow <= 0.12)) {
          if (Number.isFinite(gBelow) && state.y < gBelow) state.y = gBelow;
          startDiveRoll(state, events, null);
        }
      }
    }
    return events;
  }

  // === 1A-2. ACTIVE LEDGE HOP (0.15s WIND-UP + REACHING LEAP TO TARGET LEDGE) ===
  if (state.moveState === 'ledgeHop') {
    const target = ledges.find((l) => l.id === state.ledgeHopTargetId) ?? null;
    if (!target || input.crouchJustPressed) {
      state.ledgeHopTargetId = null;
      state.moveState = 'airborne';
      state.isGrounded = false;
      state.regrabCooldown = 0.18;
      state.fallPeakY = state.y;
      return events;
    }

    state.idleTime = 0;
    state.isGrounded = false;
    state.isSprinting = false;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.peakFallSpeed = 0;
    state.fallPeakY = state.y;
    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;
    state.staminaRegenDelay = 0.25;

    if (state.ledgeHopPhase === 'windup') {
      state.ledgeHopTimer += dt;
      const p = clamp(state.ledgeHopTimer / LEDGE_HOP_WINDUP, 0, 1);
      const swingOut = Math.sin(p * Math.PI) * 0.24;
      const dropDip = Math.sin(p * Math.PI) * 0.14;
      state.x = state.transitionStart.x + state.climbFacingNx * swingOut;
      state.z = state.transitionStart.z + state.climbFacingNz * swingOut;
      state.y = state.transitionStart.y - dropDip;
      state.cameraPitchImpulse = lerp(state.cameraPitchImpulse, 0.08, Math.min(1, 14 * dt));
      if (state.ledgeHopTimer >= LEDGE_HOP_WINDUP) {
        state.ledgeHopPhase = 'air';
        state.transitionTimer = 0;
        state.transitionStart = { x: state.x, y: state.y, z: state.z };
        const destX =
          target.cx + target.tx * state.ledgeHopTargetU + target.nx * HANG_WALL_OFFSET;
        const destZ =
          target.cz + target.tz * state.ledgeHopTargetU + target.nz * HANG_WALL_OFFSET;
        const destY = target.topY - HANG_FEET_BELOW_TOP;
        state.transitionEnd = { x: destX, y: destY, z: destZ };
        const dist = Math.hypot(destX - state.x, destY - state.y, destZ - state.z);
        state.ledgeHopDuration = clamp(0.24 + dist * 0.065, 0.24, 0.42);
        state.cameraPitchImpulse = -0.32;
        state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.16);
      }
    } else {
      state.transitionTimer += dt;
      const rawT = clamp(
        state.transitionTimer / Math.max(0.01, state.ledgeHopDuration),
        0,
        1,
      );
      const smoothT = rawT * rawT * (3 - 2 * rawT);
      const dy = Math.max(0, state.transitionEnd.y - state.transitionStart.y);
      const arcY = Math.sin(rawT * Math.PI) * (0.28 + dy * 0.22);
      const bowOut = Math.sin(rawT * Math.PI) * 0.14;
      state.x =
        lerp(state.transitionStart.x, state.transitionEnd.x, smoothT) +
        target.nx * bowOut;
      state.z =
        lerp(state.transitionStart.z, state.transitionEnd.z, smoothT) +
        target.nz * bowOut;
      state.y = lerp(state.transitionStart.y, state.transitionEnd.y, smoothT) + arcY;
      const rightX = Math.cos(state.yaw);
      const rightZ = -Math.sin(state.yaw);
      const hopDotRight =
        (state.transitionEnd.x - state.transitionStart.x) * rightX +
        (state.transitionEnd.z - state.transitionStart.z) * rightZ;
      const hopSign = Math.abs(hopDotRight) > 0.12 ? Math.sign(hopDotRight) : 0;
      state.cameraRoll = lerp(state.cameraRoll, hopSign * -0.11, Math.min(1, 10 * dt));

      if (rawT >= 1) {
        state.ledgeHopTargetId = null;
        state.ledgeU = state.ledgeHopTargetU;
        attachToLedge(state, target);
        state.grabbedViaJump = true;
        state.grabReleaseGrace = 0;
        events.grabbedLedge = true;
      }
    }
    return events;
  }

  // === 1A-3. ACTIVE DROP TO HANG (HANDS FIRST ON LIP -> LOWER HIPS OVER EDGE) ===
  if (state.moveState === 'dropToHang') {
    const ledge = ledges.find((l) => l.id === state.dropHangLedgeId) ?? null;
    if (!ledge) {
      state.dropHangLedgeId = null;
      state.moveState = 'airborne';
      state.isGrounded = false;
      state.fallPeakY = state.y;
      return events;
    }

    state.idleTime = 0;
    state.isGrounded = false;
    state.isSprinting = false;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.peakFallSpeed = 0;
    state.fallPeakY = state.y;
    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;

    state.transitionTimer += dt;
    const rawT = clamp(
      state.transitionTimer / Math.max(0.01, state.transitionDuration),
      0,
      1,
    );
    const smoothT = rawT * rawT * (3 - 2 * rawT);
    const vertT = Math.pow(rawT, 1.45);
    state.x = lerp(state.transitionStart.x, state.transitionEnd.x, smoothT);
    state.z = lerp(state.transitionStart.z, state.transitionEnd.z, smoothT);
    state.y = lerp(state.transitionStart.y, state.transitionEnd.y, vertT);

    const wallFaceYaw = Math.atan2(ledge.nx, ledge.nz);
    const yawDelta = normalizeAngle(wallFaceYaw - state.yaw);
    state.yaw += yawDelta * Math.min(1, 5.8 * dt);
    state.cameraPitchImpulse = lerp(
      state.cameraPitchImpulse,
      rawT < 0.42 ? 0.16 : -0.22,
      Math.min(1, 10 * dt),
    );
    state.cameraRoll = lerp(
      state.cameraRoll,
      Math.sin(rawT * Math.PI) * 0.045,
      Math.min(1, 10 * dt),
    );

    if (rawT >= 1) {
      state.dropHangLedgeId = null;
      state.ledgeU = state.dropHangU;
      attachToLedge(state, ledge);
      state.grabbedViaJump = true;
      state.grabReleaseGrace = 0;
      events.grabbedLedge = true;
    }
    return events;
  }

  // === 1B. ACTIVE PIPE / UTILITY POLE CLIMBING OR SLIDING ===
  if (state.moveState === 'pipeClimbing' || state.moveState === 'pipeSliding') {
    const pipe = climbs.pipes.find((p) => p.id === state.activeClimbId) ?? null;
    if (!pipe) {
      exitClimbToAirborne(state, 0, 0, false);
      return events;
    }

    const keyFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const keySide = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const fwdMag = keyFwd !== 0 ? keyFwd : (input.analogY ?? 0);
    const sideMag = keySide !== 0 ? keySide : (input.analogX ?? 0);

    // Optional orbit around freestanding utility poles
    if (!pipe.isWallMounted && Math.abs(sideMag) > 0.22 && state.moveState === 'pipeClimbing') {
      const angle = Math.atan2(state.climbFacingNx, state.climbFacingNz) + sideMag * 1.15 * dt;
      state.climbFacingNx = Math.sin(angle);
      state.climbFacingNz = Math.cos(angle);
      state.yaw += sideMag * 1.15 * dt;
    }

    const baseFacingYaw = Math.atan2(state.climbFacingNx, state.climbFacingNz);
    state.yaw = clampYawAround(state.yaw, baseFacingYaw, 0.78);

    const standoff = pipe.radius + 0.34;
    state.x = pipe.x + state.climbFacingNx * standoff;
    state.z = pipe.z + state.climbFacingNz * standoff;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.isGrounded = false;
    state.isSprinting = false;
    state.currentSurface = pipe.kind === 'utility_pole' ? 'plaster' : 'darkIron';
    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;
    state.nearClimbableKind = pipe.kind;
    state.nearClimbableId = pipe.id;

    // Jump backward off pipe / pole
    if (state.jumpBufferTimer > 0) {
      state.jumpBufferTimer = 0;
      state.regrabCooldown = 0.28;
      state.activeClimbId = null;
      state.activeClimbKind = null;
      state.moveState = 'airborne';
      state.vx = state.climbFacingNx * 6.0;
      state.vz = state.climbFacingNz * 6.0;
      state.vy = 6.9;
      state.peakFallSpeed = 0;
      state.fallPeakY = state.y;
      state.cameraPitchImpulse -= 0.04;
      state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.22);
      events.ledgeJumped = true;
      return events;
    }

    const wantsSlide = Boolean(input.crouchHeld);
    if (wantsSlide) {
      if (state.moveState !== 'pipeSliding') {
        state.moveState = 'pipeSliding';
        state.climbSlideAccum = 0;
        // Preserve fallPeakY from where the slide began so drop/injury/roll rules match a drop!
        state.fallPeakY = Math.max(state.fallPeakY, state.y);
      }
      state.idleTime = 0;
      const slideDy = PIPE_SLIDE_SPEED * dt;
      state.y -= slideDy;
      state.peakFallSpeed = Math.max(state.peakFallSpeed, PIPE_SLIDE_SPEED + 2.5);
      state.climbCycleDist += slideDy;
      state.climbSlideAccum += slideDy;
      events.pipeSlideDist = slideDy;
      events.pipeSlideKind = pipe.kind;
      state.shakeTrauma = Math.max(state.shakeTrauma, 0.14);
      state.cameraRoll = Math.sin(state.climbSlideAccum * 9.0) * 0.025;
      state.stamina = Math.max(0, state.stamina - 3.2 * dt);
      state.staminaRegenDelay = 0.35;

      const groundY = getGroundHeightBelow(state.x, state.y + 0.35, state.z, boxes, slopes);
      const bottomLimit = Math.max(pipe.bottomY, groundY);
      if (state.y <= bottomLimit + 0.04) {
        state.y = bottomLimit;
        state.activeClimbId = null;
        state.activeClimbKind = null;
        if (bottomLimit <= groundY + 0.12) {
          state.moveState = 'grounded';
          state.isGrounded = true;
          handleSurfaceTouchdown(state, state.peakFallSpeed, events);
          state.peakFallSpeed = 0;
        } else {
          state.moveState = 'airborne';
          state.isGrounded = false;
          state.vy = -PIPE_SLIDE_SPEED;
        }
        return events;
      }
      return events;
    }

    // Standard hand-over-hand pipe climb (braking back from a slide resets fallPeakY!)
    if (state.moveState === 'pipeSliding') {
      state.moveState = 'pipeClimbing';
      state.peakFallSpeed = 0;
    }
    state.fallPeakY = state.y;

    const climbVel =
      fwdMag > 0.15
        ? PIPE_CLIMB_UP_SPEED * Math.min(1, fwdMag)
        : fwdMag < -0.15
          ? PIPE_CLIMB_DOWN_SPEED * Math.max(-1, fwdMag)
          : 0;

    if (Math.abs(climbVel) > 0.04) {
      state.idleTime = 0;
      state.y += climbVel * dt;
      state.climbCycleDist += Math.abs(climbVel) * dt;
      state.climbReachClock += dt;
      if (state.climbReachClock >= PIPE_REACH_CADENCE) {
        state.climbReachClock -= PIPE_REACH_CADENCE;
        events.pipeReachStepKind = pipe.kind;
        state.cameraPitchImpulse += 0.018;
      }
      state.cameraRoll = lerp(
        state.cameraRoll,
        Math.sin(state.climbCycleDist * 5.2) * 0.032,
        Math.min(1, 10 * dt),
      );
    } else {
      state.idleTime += dt;
      state.cameraRoll = lerp(state.cameraRoll, 0, Math.min(1, 10 * dt));
    }

    // Stamina drain like hanging
    const drain = PIPE_DRAIN_HOLD + (climbVel > 0 ? PIPE_DRAIN_UP - PIPE_DRAIN_HOLD : 0);
    state.stamina = Math.max(0, state.stamina - drain * dt);
    state.staminaRegenDelay = 0.35;
    if (state.stamina <= 0) {
      state.activeClimbId = null;
      state.activeClimbKind = null;
      exitClimbToAirborne(state, state.climbFacingNx * 1.4, state.climbFacingNz * 1.4, true);
      events.slippedExhausted = true;
      return events;
    }

    // Bottom dismount
    if (fwdMag < -0.22 && state.y <= pipe.bottomY + 0.06) {
      state.y = pipe.bottomY;
      state.activeClimbId = null;
      state.activeClimbKind = null;
      const gY = getGroundHeightBelow(state.x, state.y + 0.3, state.z, boxes, slopes);
      if (Math.abs(gY - pipe.bottomY) <= 0.35) {
        state.y = gY;
        state.moveState = 'grounded';
        state.isGrounded = true;
      } else {
        exitClimbToAirborne(state, state.climbFacingNx * 0.8, state.climbFacingNz * 0.8, false);
      }
      return events;
    }

    // Top mantle onto roof or perch near top of freestanding pole
    const maxClimbY = pipe.topMantleTarget ? pipe.topY - 1.15 : pipe.topY - 1.25;
    if (state.y >= maxClimbY) {
      if (pipe.topMantleTarget && fwdMag > 0.25) {
        state.activeClimbId = null;
        state.activeClimbKind = null;
        state.moveState = 'mantling';
        state.transitionTimer = 0;
        state.transitionDuration = 0.36;
        state.transitionStart = { x: state.x, y: state.y, z: state.z };
        state.transitionEnd = { ...pipe.topMantleTarget };
        state.stamina = Math.max(0, state.stamina - MANTLE_STAMINA_COST);
        events.mantled = true;
        return events;
      }
      state.y = maxClimbY;
    }
    return events;
  }

  // === 1C. ACTIVE LADDER CLIMBING OR SLIDING ===
  if (state.moveState === 'ladderClimbing' || state.moveState === 'ladderSliding') {
    const ladder = climbs.ladders.find((l) => l.id === state.activeClimbId) ?? null;
    if (!ladder) {
      exitClimbToAirborne(state, 0, 0, false);
      return events;
    }

    const keyFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const fwdMag = keyFwd !== 0 ? keyFwd : (input.analogY ?? 0);
    const baseFacingYaw = Math.atan2(ladder.nx, ladder.nz);
    state.yaw = clampYawAround(state.yaw, baseFacingYaw, 0.72);

    state.x = ladder.cx + ladder.tx * state.climbU + ladder.nx * 0.44;
    state.z = ladder.cz + ladder.tz * state.climbU + ladder.nz * 0.44;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.isGrounded = false;
    state.isSprinting = false;
    state.currentSurface = 'darkIron';
    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;
    state.nearClimbableKind = 'ladder';
    state.nearClimbableId = ladder.id;

    // Jump backward off ladder
    if (state.jumpBufferTimer > 0) {
      state.jumpBufferTimer = 0;
      state.regrabCooldown = 0.28;
      state.activeClimbId = null;
      state.activeClimbKind = null;
      state.moveState = 'airborne';
      state.vx = ladder.nx * 5.6;
      state.vz = ladder.nz * 5.6;
      state.vy = 6.4;
      state.peakFallSpeed = 0;
      state.fallPeakY = state.y;
      events.ledgeJumped = true;
      return events;
    }

    if (input.crouchHeld) {
      if (state.moveState !== 'ladderSliding') {
        state.moveState = 'ladderSliding';
        state.fallPeakY = Math.max(state.fallPeakY, state.y);
      }
      state.idleTime = 0;
      const slideDy = LADDER_SLIDE_SPEED * dt;
      state.y -= slideDy;
      state.peakFallSpeed = Math.max(state.peakFallSpeed, LADDER_SLIDE_SPEED + 2.2);
      state.climbCycleDist += slideDy;
      events.ladderSlideDist = slideDy;
      state.shakeTrauma = Math.max(state.shakeTrauma, 0.12);

      const gY = getGroundHeightBelow(state.x, state.y + 0.35, state.z, boxes, slopes);
      const bottomLimit = Math.max(ladder.bottomY, gY);
      if (state.y <= bottomLimit + 0.05) {
        state.y = bottomLimit;
        state.activeClimbId = null;
        state.activeClimbKind = null;
        if (bottomLimit <= gY + 0.12) {
          state.moveState = 'grounded';
          state.isGrounded = true;
          handleSurfaceTouchdown(state, state.peakFallSpeed, events);
          state.peakFallSpeed = 0;
        } else {
          state.moveState = 'airborne';
          state.isGrounded = false;
          state.vy = -LADDER_SLIDE_SPEED;
        }
        return events;
      }
      return events;
    }

    if (state.moveState === 'ladderSliding') {
      state.moveState = 'ladderClimbing';
      state.peakFallSpeed = 0;
    }
    state.fallPeakY = state.y;

    const climbVel =
      fwdMag > 0.15
        ? LADDER_CLIMB_SPEED * Math.min(1, fwdMag)
        : fwdMag < -0.15
          ? LADDER_CLIMB_SPEED * Math.max(-1, fwdMag)
          : 0;

    if (Math.abs(climbVel) > 0.04) {
      state.idleTime = 0;
      state.y += climbVel * dt;
      const d = Math.abs(climbVel) * dt;
      state.climbCycleDist += d;
      events.ladderStepDist = d;
      state.cameraRoll = lerp(
        state.cameraRoll,
        Math.sin((state.climbCycleDist / ladder.rungSpacing) * Math.PI) * 0.02,
        Math.min(1, 12 * dt),
      );
    } else {
      state.idleTime += dt;
      state.cameraRoll = lerp(state.cameraRoll, 0, Math.min(1, 10 * dt));
    }

    // Light stamina drain on ladder
    state.stamina = Math.max(0, state.stamina - (climbVel > 0 ? 5.2 : 2.0) * dt);
    state.staminaRegenDelay = 0.3;
    if (state.stamina <= 0) {
      state.activeClimbId = null;
      state.activeClimbKind = null;
      exitClimbToAirborne(state, ladder.nx * 1.4, ladder.nz * 1.4, true);
      events.slippedExhausted = true;
      return events;
    }

    if (fwdMag < -0.2 && state.y <= ladder.bottomY + 0.06) {
      state.y = ladder.bottomY;
      state.activeClimbId = null;
      state.activeClimbKind = null;
      state.x += ladder.nx * 0.25;
      state.z += ladder.nz * 0.25;
      state.moveState = 'grounded';
      state.isGrounded = true;
      return events;
    }

    if (state.y >= ladder.topY - 1.12) {
      if (fwdMag > 0.22) {
        state.activeClimbId = null;
        state.activeClimbKind = null;
        state.moveState = 'mantling';
        state.transitionTimer = 0;
        state.transitionDuration = 0.34;
        state.transitionStart = { x: state.x, y: state.y, z: state.z };
        state.transitionEnd = {
          x: ladder.cx + ladder.tx * state.climbU - ladder.nx * ladder.mantleDepth,
          y: ladder.topY + 0.02,
          z: ladder.cz + ladder.tz * state.climbU - ladder.nz * ladder.mantleDepth,
        };
        events.mantled = true;
        return events;
      }
      state.y = ladder.topY - 1.12;
    }
    return events;
  }

  // === 1D. ACTIVE CHAIN-LINK FENCE CLIMBING ===
  if (state.moveState === 'fenceClimbing') {
    const fence = climbs.fences.find((f) => f.id === state.activeClimbId) ?? null;
    if (!fence) {
      exitClimbToAirborne(state, 0, 0, false);
      return events;
    }

    const nSideX = fence.nx * state.climbSideSign;
    const nSideZ = fence.nz * state.climbSideSign;
    const baseFacingYaw = Math.atan2(nSideX, nSideZ);
    state.yaw = clampYawAround(state.yaw, baseFacingYaw, 0.78);

    const keyFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const keySide = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const fwdMag = keyFwd !== 0 ? keyFwd : (input.analogY ?? 0);
    const sideMag = keySide !== 0 ? keySide : (input.analogX ?? 0);

    // Local right vector when facing -nSide is (nSideZ, -nSideX)
    const rightSignAlongT = nSideZ * fence.tx - nSideX * fence.tz >= 0 ? 1 : -1;
    const maxU = Math.max(0.2, fence.halfWidth - 0.34);

    const dy =
      (Math.abs(fwdMag) > 0.15 ? clamp(fwdMag, -1, 1) * FENCE_CLIMB_UP_SPEED : 0) * dt;
    const du =
      (Math.abs(sideMag) > 0.15
        ? clamp(sideMag, -1, 1) * rightSignAlongT * FENCE_SHIMMY_SPEED
        : 0) * dt;

    state.climbU = clamp(state.climbU + du, -maxU, maxU);
    state.y = clamp(state.y + dy, fence.bottomY, fence.topY - 1.05);
    const stepMag = Math.hypot(dy, du);
    if (stepMag > 0.0005) {
      state.idleTime = 0;
      state.climbCycleDist += stepMag;
      events.fenceStepDist = stepMag;
    } else {
      state.idleTime += dt;
    }

    const fenceOffset = fence.thickness * 0.5 + 0.34;
    state.x = fence.cx + fence.tx * state.climbU + nSideX * fenceOffset;
    state.z = fence.cz + fence.tz * state.climbU + nSideZ * fenceOffset;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.isGrounded = false;
    state.isSprinting = false;
    state.peakFallSpeed = 0;
    state.fallPeakY = state.y;
    state.currentSurface = 'darkIron';
    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;
    state.nearClimbableKind = 'fence';
    state.nearClimbableId = fence.id;

    const electrified = Boolean(fence.isElectrified);
    state.onElectrifiedFence = electrified;
    let shockDrain = 0;
    if (electrified) {
      shockDrain = 18.0;
      state.electricShockTimer -= dt;
      if (state.electricShockTimer <= 0) {
        state.electricShockTimer = 0.55;
        state.electricShockPulse = 1.0;
        events.electricShock = true;
        events.shockDamage = 0.5;
        state.stamina = Math.max(0, state.stamina - 14.0);
        state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.52);
        state.cameraPitchImpulse += (Math.random() > 0.5 ? 1 : -1) * 0.085;
        state.cameraRoll += (Math.random() > 0.5 ? 1 : -1) * 0.13;
      }
    }

    state.stamina = Math.max(
      0,
      state.stamina - ((stepMag > 0.0005 ? 9.5 : 5.5) + shockDrain) * dt,
    );
    state.staminaRegenDelay = 0.32;
    if (state.stamina <= 0) {
      state.onElectrifiedFence = false;
      state.activeClimbId = null;
      state.activeClimbKind = null;
      exitClimbToAirborne(state, nSideX * 1.4, nSideZ * 1.4, true);
      events.slippedExhausted = true;
      return events;
    }

    if (input.crouchJustPressed || (fwdMag < -0.25 && state.y <= fence.bottomY + 0.06)) {
      state.onElectrifiedFence = false;
      state.activeClimbId = null;
      state.activeClimbKind = null;
      state.regrabCooldown = 0.26;
      const gY = getGroundHeightBelow(state.x, state.y + 0.25, state.z, boxes, slopes);
      if (state.y <= gY + 0.2) {
        state.y = gY;
        state.moveState = 'grounded';
        state.isGrounded = true;
      } else {
        exitClimbToAirborne(state, nSideX * 1.0, nSideZ * 1.0, false);
      }
      return events;
    }

    // Swing legs over top rail onto opposite side when near top
    const nearTop = state.y >= fence.topY - 1.38;
    if (nearTop && (fwdMag > 0.35 || state.jumpBufferTimer > 0 || input.vaultJustPressed)) {
      state.onElectrifiedFence = false;
      state.jumpBufferTimer = 0;
      const landOffset = fence.thickness * 0.5 + 0.68;
      const endX = fence.cx + fence.tx * state.climbU - nSideX * landOffset;
      const endZ = fence.cz + fence.tz * state.climbU - nSideZ * landOffset;
      const groundOpp = getGroundHeightBelow(endX, fence.topY, endZ, boxes, slopes);
      const dropBelowTop = fence.topY - groundOpp;
      const endY =
        Number.isFinite(groundOpp) && dropBelowTop <= 2.9
          ? Math.max(groundOpp + 0.08, fence.topY - 1.55)
          : fence.topY - 1.3;

      state.moveState = 'fenceSwingOver';
      state.transitionTimer = 0;
      state.transitionDuration = FENCE_SWING_DURATION;
      state.transitionStart = { x: state.x, y: state.y, z: state.z };
      state.transitionEnd = { x: endX, y: endY, z: endZ };
      state.stamina = Math.max(0, state.stamina - MANTLE_STAMINA_COST);
      events.fenceSwingOver = true;
      return events;
    }

    // Leap backward off fence
    if (state.jumpBufferTimer > 0) {
      state.onElectrifiedFence = false;
      state.jumpBufferTimer = 0;
      state.regrabCooldown = 0.28;
      state.activeClimbId = null;
      state.activeClimbKind = null;
      state.moveState = 'airborne';
      state.vx = nSideX * 5.6;
      state.vz = nSideZ * 5.6;
      state.vy = 6.6;
      state.peakFallSpeed = 0;
      state.fallPeakY = state.y;
      events.ledgeJumped = true;
      return events;
    }

    return events;
  }

  // === 2. ACTIVE LEDGE CATCH / BRACE HANG / FREE HANGING STATE ===
  if (isHangingMoveState(state.moveState)) {
    const ledge = ledges.find((l) => l.id === state.activeLedgeId) ?? null;
    if (!ledge) {
      state.moveState = 'airborne';
      state.isGrounded = false;
      state.activeLedgeId = null;
      state.fallPeakY = state.y;
      return events;
    }

    if (input.crouchJustPressed) {
      releaseFromLedge(state, ledge, false);
      events.releasedLedge = true;
      return events;
    }

    if (input.grabHeld) {
      state.grabbedViaJump = false;
      state.grabReleaseGrace = 0;
    } else if (state.grabbedViaJump) {
      if (state.grabReleaseGrace > 0 && input.jumpJustPressed) {
        state.jumpBufferTimer = 0;
        state.grabReleaseGrace = 0;
        state.airGrabArmed = false;
        const hopMatch = findLedgeHopTarget(state, ledge, ledges, input);
        if (hopMatch) {
          startLedgeHop(state, ledge, hopMatch.ledge, hopMatch.targetU, events);
          return events;
        }
        performDirectionalLedgeJump(state, ledge, input);
        events.ledgeJumped = true;
        return events;
      }

      if (input.jumpHeld) {
        state.grabReleaseGrace = 0;
      } else {
        if (state.grabReleaseGrace <= 0) {
          state.grabReleaseGrace = 0.24;
        } else {
          state.grabReleaseGrace -= dt;
          if (state.grabReleaseGrace <= 0) {
            releaseFromLedge(state, ledge, false);
            events.releasedLedge = true;
            return events;
          }
        }
      }
    } else {
      releaseFromLedge(state, ledge, false);
      events.releasedLedge = true;
      return events;
    }

    const keyShimmy = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const analogX = input.analogX ?? 0;
    const analogY = input.analogY ?? 0;
    const shimmyAxis =
      keyShimmy !== 0 ? keyShimmy : Math.abs(analogX) > 0.2 ? analogX : 0;

    if (state.moveState === 'ledgeCatch') {
      state.ledgeCatchTimer = Math.max(0, state.ledgeCatchTimer - dt);
      if (state.ledgeCatchTimer <= 0) {
        const hasWall = hasWallBehindFeet(ledge, state.ledgeU, boxes);
        state.moveState = hasWall ? 'braceHang' : 'hanging';
        if (hasWall) {
          events.braceScraped = true;
        }
      }
    } else {
      const hasWall = hasWallBehindFeet(ledge, state.ledgeU, boxes);
      state.moveState = hasWall ? 'braceHang' : 'hanging';
    }

    if (shimmyAxis !== 0) {
      state.idleTime = 0;
      const prevU = state.ledgeU;
      const candidateU = clamp(
        state.ledgeU + shimmyAxis * SHIMMY_SPEED * dt,
        -ledge.halfWidth,
        ledge.halfWidth,
      );
      state.ledgeU = candidateU;
      const deltaU = candidateU - prevU;
      const moved = Math.abs(deltaU);
      state.shimmyCycleDist += moved;
      state.signedShimmyDist += deltaU;
      state.shimmyDir = Math.sign(deltaU) || state.shimmyDir;
      events.shimmyDist = moved;
      state.cameraRoll = lerp(
        state.cameraRoll,
        clamp(shimmyAxis, -1, 1) * -0.055,
        Math.min(1, 12 * dt),
      );
    } else {
      state.idleTime += dt;
      state.shimmyDir = 0;
      const catchSway =
        state.moveState === 'ledgeCatch'
          ? Math.sin((1 - state.ledgeCatchTimer / LEDGE_CATCH_DURATION) * Math.PI) *
            0.065
          : state.moveState === 'hanging'
            ? Math.sin(state.idleTime * 1.9) * 0.018
            : 0;
      state.cameraRoll = lerp(state.cameraRoll, catchSway, Math.min(1, 10 * dt));
    }

    state.x = ledge.cx + ledge.tx * state.ledgeU + ledge.nx * HANG_WALL_OFFSET;
    state.z = ledge.cz + ledge.tz * state.ledgeU + ledge.nz * HANG_WALL_OFFSET;
    state.y = ledge.topY - HANG_FEET_BELOW_TOP;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.isGrounded = false;
    state.isSprinting = false;
    state.peakFallSpeed = 0;
    state.fallPeakY = state.y;
    state.currentSurface = 'ledgeRail';

    const baseDrain =
      state.moveState === 'braceHang'
        ? HANG_BRACE_DRAIN_PER_SEC
        : HANG_DRAIN_PER_SEC;
    const drainRate =
      baseDrain + (shimmyAxis !== 0 ? SHIMMY_EXTRA_DRAIN_PER_SEC : 0);
    state.stamina = Math.max(0, state.stamina - drainRate * dt);
    state.staminaRegenDelay = 0.35;

    if (state.stamina <= 0) {
      releaseFromLedge(state, ledge, true);
      events.slippedExhausted = true;
      return events;
    }

    if (!state.grabbedViaJump && state.jumpBufferTimer > 0) {
      state.jumpBufferTimer = 0;
      state.airGrabArmed = false;
      const hopMatch = findLedgeHopTarget(state, ledge, ledges, input);
      if (hopMatch) {
        startLedgeHop(state, ledge, hopMatch.ledge, hopMatch.targetU, events);
        return events;
      }
      performDirectionalLedgeJump(state, ledge, input);
      events.ledgeJumped = true;
      return events;
    }

    if (
      ledge.canMantle &&
      (input.forward || analogY > 0.55 || input.vaultJustPressed)
    ) {
      startMantle(state, ledge, events);
      events.mantled = true;
      return events;
    }

    state.nearGrabbableLedgeId = null;
    state.nearVaultableBoxId = null;
    return events;
  }

  // === 3. GROUNDED / CROUCHING / SLIDING / AIRBORNE (NO WALLRUNNING) ===
  const wasGrounded = state.isGrounded;
  if (wasGrounded) {
    state.coyoteTimer = COYOTE_DURATION;
    state.fallPeakY = state.y;
    if (
      !state.isSprinting &&
      !(input.sprint && input.forward) &&
      state.staminaRegenDelay <= 0
    ) {
      state.stamina = Math.min(
        state.maxStamina,
        state.stamina + STAMINA_REGEN_PER_SEC * dt,
      );
    }
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
    state.fallPeakY = Math.max(state.fallPeakY, state.y);
  }

  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  const rawFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const rawSide = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const fwdMag = rawFwd !== 0 ? rawFwd : (input.analogY ?? 0);
  const sideMag = rawSide !== 0 ? rawSide : (input.analogX ?? 0);

  let moveX = fwdMag * fwdX + sideMag * rightX;
  let moveZ = fwdMag * fwdZ + sideMag * rightZ;
  const moveLen = Math.hypot(moveX, moveZ);
  const inputMag = Math.min(1, moveLen);
  if (moveLen > 0.0001) {
    moveX /= moveLen;
    moveZ /= moveLen;
  }

  const stickMag = Math.hypot(input.analogX ?? 0, input.analogY ?? 0);
  const stickSprint = (input.analogY ?? 0) > 0.72 && stickMag > 0.76;
  const wantsSprint =
    moveLen > 0.05 &&
    ((input.sprint && fwdMag > 0.25) || stickSprint) &&
    !state.crouchToggled;

  const horizSpeed = Math.hypot(state.vx, state.vz);
  const slopeInfo = wasGrounded
    ? sampleSlopeAt(state.x, state.y, state.z, slopes)
    : null;
  state.onSlopeSteepness = slopeInfo ? slopeInfo.steepness : 0;

  // Toggle crouch / initiate realistic non-spammable Slide
  let stoodUpThisStep = false;
  if (input.crouchJustPressed) {
    if (state.moveState === 'sliding') {
      state.moveState = 'crouching';
      state.crouchToggled = true;
      state.slideCooldown = SLIDE_COOLDOWN;
    } else if (
      wasGrounded &&
      horizSpeed >= SLIDE_MIN_SPEED &&
      state.slideCooldown <= 0
    ) {
      state.moveState = 'sliding';
      state.crouchToggled = false;
      state.slideTimer = 0;
      state.slideCooldown = SLIDE_COOLDOWN;
      const dirLen = Math.max(0.001, horizSpeed);
      state.slideDirX = state.vx / dirLen;
      state.slideDirZ = state.vz / dirLen;
      state.slideSpeed = Math.max(horizSpeed * 1.12, 7.1);
      state.vx = state.slideDirX * state.slideSpeed;
      state.vz = state.slideDirZ * state.slideSpeed;
      state.cameraPitchImpulse -= 0.055;
      state.cameraRoll = (sideMag >= 0 ? 1 : -1) * 0.085;
      state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.16);
      state.motionBlurImpulse = Math.min(1, state.motionBlurImpulse + 0.48);
      events.startedSlide = true;
    } else if (wasGrounded) {
      const dropTarget = findDropToHangLedge(state, ledges, boxes, slopes);
      if (dropTarget) {
        startDropToHang(state, dropTarget.ledge, dropTarget.u, events);
        return events;
      }
      if (state.crouchToggled || state.moveState === 'crouching') {
        if (hasHeadroomForStanding(state, boxes)) {
          state.crouchToggled = false;
          state.moveState = 'grounded';
          stoodUpThisStep = true;
        }
      } else {
        state.crouchToggled = true;
        state.moveState = 'crouching';
      }
    }
  }

  if (state.crouchToggled && input.sprint && hasHeadroomForStanding(state, boxes)) {
    state.crouchToggled = false;
  }

  if (state.moveState === 'sliding') {
    if (!wasGrounded) {
      state.moveState = 'airborne';
      state.slideCooldown = SLIDE_COOLDOWN;
    } else {
      const steer = clamp(sideMag, -1, 1);
      if (Math.abs(steer) > 0.05) {
        const perpX = -state.slideDirZ;
        const perpZ = state.slideDirX;
        state.slideDirX += perpX * steer * 0.75 * dt;
        state.slideDirZ += perpZ * steer * 0.75 * dt;
        const sLen = Math.hypot(state.slideDirX, state.slideDirZ);
        if (sLen > 0.001) {
          state.slideDirX /= sLen;
          state.slideDirZ /= sLen;
        }
      }

      let downhillFactor = 0;
      if (slopeInfo) {
        downhillFactor =
          (state.slideDirX * slopeInfo.downX + state.slideDirZ * slopeInfo.downZ) *
          slopeInfo.steepness;
      }

      if (downhillFactor > 0.06) {
        const accel = downhillFactor * 18.0 - 1.9;
        state.slideSpeed = clamp(
          state.slideSpeed + accel * dt,
          SLIDE_END_SPEED,
          SLIDE_MAX_DOWNHILL_SPEED,
        );
        state.slideTimer += dt * 0.22;
        state.motionBlurImpulse = Math.min(1, state.motionBlurImpulse + dt * 0.65);
      } else if (downhillFactor < -0.05) {
        state.slideSpeed = Math.max(0, state.slideSpeed - 16.5 * dt);
        state.slideTimer += dt * 1.45;
      } else {
        state.slideSpeed = Math.max(0, state.slideSpeed - SLIDE_FLAT_DECEL * dt);
        state.slideTimer += dt;
      }

      state.vx = state.slideDirX * state.slideSpeed;
      state.vz = state.slideDirZ * state.slideSpeed;
      state.isSprinting = false;
      state.sprintBlend = lerp(state.sprintBlend, 0.25, Math.min(1, 6 * dt));
      state.cameraRoll = lerp(
        state.cameraRoll,
        0.075 + steer * -0.035,
        Math.min(1, 10 * dt),
      );

      if (
        state.slideTimer >= SLIDE_MAX_FLAT_TIME ||
        state.slideSpeed <= SLIDE_END_SPEED
      ) {
        state.slideCooldown = SLIDE_COOLDOWN;
        if (input.crouchHeld || !hasHeadroomForStanding(state, boxes)) {
          state.moveState = 'crouching';
          state.crouchToggled = true;
        } else {
          state.moveState = 'grounded';
          state.crouchToggled = false;
        }
      }
    }
  }

  if (state.moveState !== 'sliding') {
    const isCrouching =
      wasGrounded &&
      (state.crouchToggled ||
        (!stoodUpThisStep && Boolean(input.crouchHeld)) ||
        !hasHeadroomForStanding(state, boxes));

    if (
      !wasGrounded ||
      isCrouching ||
      moveLen > 0.05 ||
      input.jumpJustPressed ||
      input.crouchJustPressed
    ) {
      state.skidTimer = 0;
    } else if (
      wasGrounded &&
      state.skidTimer <= 0 &&
      horizSpeed >= 4.7 &&
      state.sprintBlend >= 0.45
    ) {
      state.skidTimer = 0.36;
      events.startedSkid = true;
      state.cameraPitchImpulse -= 0.035;
      state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.12);
    }

    if (state.skidTimer > 0) {
      state.skidTimer = Math.max(0, state.skidTimer - dt);
    }

    if (wasGrounded && !isCrouching && wantsSprint) {
      state.sprintAccelTimer = Math.min(0.65, state.sprintAccelTimer + dt);
    } else if (!wantsSprint || isCrouching) {
      state.sprintAccelTimer = Math.max(0, state.sprintAccelTimer - dt * 2.5);
    }

    const sprintTarget = wantsSprint && !isCrouching ? 1 : 0;
    const sprintRate =
      sprintTarget > state.sprintBlend ? 2.6 : state.skidTimer > 0 ? 7.5 : 4.5;
    state.sprintBlend = lerp(state.sprintBlend, sprintTarget, Math.min(1, sprintRate * dt));
    state.isSprinting =
      !isCrouching && state.skidTimer <= 0 && state.sprintBlend > 0.45 && moveLen > 0.05;

    if (wasGrounded && state.isSprinting) {
      state.stamina = Math.max(0, state.stamina - SPRINT_DRAIN_PER_SEC * dt);
      state.staminaRegenDelay = 0.45;
      if (state.stamina <= 0) {
        enterCollapsedSplat(state, events);
        return events;
      }
    }

    const targetMaxSpeed = isCrouching
      ? CROUCH_SPEED
      : lerp(WALK_SPEED, SPRINT_SPEED, state.sprintBlend);

    let maxSpeed =
      targetMaxSpeed * (moveLen > 0.0001 ? Math.max(0.32, inputMag) : 1);
    if (wasGrounded && state.balanceCrouchTimer > 0) {
      maxSpeed *= 0.52;
    }
    if (wasGrounded && state.landingRecoveryTimer > 0 && state.landingKind === 'hard') {
      const recFade =
        1 -
        clamp(
          state.landingRecoveryTimer / Math.max(0.01, state.landingRecoveryDuration),
          0,
          1,
        );
      maxSpeed *= lerp(0.55, 1.0, recFade);
    }

    const accelBoost =
      wasGrounded &&
      !isCrouching &&
      wantsSprint &&
      state.sprintAccelTimer > 0 &&
      state.sprintAccelTimer < 0.65
        ? 1.1
        : 1.0;
    const accel = (wasGrounded ? GROUND_ACCEL : AIR_ACCEL) * accelBoost;

    if (moveLen > 0.0001) {
      const targetVx = moveX * maxSpeed;
      const targetVz = moveZ * maxSpeed;
      state.vx = approach(state.vx, targetVx, accel * dt);
      state.vz = approach(state.vz, targetVz, accel * dt);
    } else if (wasGrounded) {
      const speed = Math.hypot(state.vx, state.vz);
      if (speed > 0.0001) {
        const drop = (state.skidTimer > 0 ? 16.5 : GROUND_FRICTION) * dt;
        const nextSpeed = Math.max(0, speed - drop);
        const ratio = nextSpeed / speed;
        state.vx *= ratio;
        state.vz *= ratio;
      }
    }

    const strafeInput =
      rawSide !== 0 ? rawSide : clamp(input.analogX ?? 0, -1, 1);
    state.cameraRoll = lerp(
      state.cameraRoll,
      strafeInput * (state.isSprinting ? -0.026 : -0.015) + state.turnLean * 0.045,
      Math.min(1, (wasGrounded ? 10 : 5.5) * dt),
    );
  }

  // Unified Jump-Button Vault check & Sprint Dive-Roll over low obstacle or open sprint
  const vaultCandidate = findVaultableBox(state, boxes);
  state.nearVaultableBoxId = vaultCandidate ? vaultCandidate.id : null;
  const lowVaultObstacle =
    vaultCandidate && vaultCandidate.y + vaultCandidate.h * 0.5 - state.y <= 1.14
      ? vaultCandidate
      : null;

  if (
    input.rollJustPressed &&
    state.rollCooldown <= 0 &&
    !state.crouchToggled &&
    (lowVaultObstacle ||
      ((wasGrounded || state.coyoteTimer > 0) && horizSpeed >= 4.9))
  ) {
    startDiveRoll(state, events, lowVaultObstacle);
    return events;
  }

  if (
    vaultCandidate &&
    !state.crouchToggled &&
    (input.jumpJustPressed || input.vaultJustPressed)
  ) {
    state.jumpBufferTimer = 0;
    state.coyoteTimer = 0;
    state.skidTimer = 0;
    startVault(state, vaultCandidate, events);
    return events;
  }

  // Jump (with coyote time + jump buffer)
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    if (hasHeadroomForStanding(state, boxes)) {
      const wasSliding = state.moveState === 'sliding';
      state.jumpBufferTimer = 0;
      state.coyoteTimer = 0;
      state.crouchToggled = false;
      state.skidTimer = 0;
      state.balanceCrouchTimer = 0;
      state.landingRecoveryTimer = 0;
      state.landingKind = 'none';
      state.jumpKind = horizSpeed >= 3.6 || state.isSprinting ? 'run' : 'short';
      state.vy = JUMP_SPEED;
      state.moveState = 'airborne';
      state.isGrounded = false;
      state.peakFallSpeed = 0;
      state.fallPeakY = state.y;
      state.cameraPitchImpulse += 0.028;
      if (wasSliding) {
        state.slideCooldown = SLIDE_COOLDOWN;
      }
      events.jumped = true;
    }
  }

  if (!input.jumpHeld && state.vy > 2.5) {
    state.vy *= Math.pow(0.45, dt * 15);
    state.jumpKind = 'short';
  }

  state.vy -= GRAVITY * dt;
  if (state.vy < -28) state.vy = -28;
  if (state.vy < 0) {
    state.peakFallSpeed = Math.max(state.peakFallSpeed, -state.vy);
  }

  const activeHeight =
    state.moveState === 'sliding'
      ? SLIDE_HEIGHT
      : state.moveState === 'crouching' || state.crouchToggled
        ? CROUCH_HEIGHT
        : PLAYER_HEIGHT;

  const prevX = state.x;
  const prevZ = state.z;
  state.x += state.vx * dt;
  state.y += state.vy * dt;
  state.z += state.vz * dt;

  const allowSlopeSnap = !events.jumped && state.vy <= 1.2 && wasGrounded;
  resolveWorldCollisions(
    state,
    boxes,
    slopes,
    activeHeight,
    events,
    allowSlopeSnap,
    climbs,
  );

  // If landing entered rolling / diveRoll / collapsed / dead_splat, return immediately
  const postCollisionState = state.moveState as MovementState;
  if (
    isRollingMoveState(postCollisionState) ||
    postCollisionState === 'collapsed' ||
    postCollisionState === 'dead_splat'
  ) {
    return events;
  }

  if (!state.isGrounded) {
    state.moveState = 'airborne';
    state.isSprinting = false;
    state.idleTime = 0;
    if (!input.jumpHeld) {
      state.airGrabArmed = true;
    }
  } else {
    state.airGrabArmed = false;
    state.grabbedViaJump = false;
    state.grabReleaseGrace = 0;
    state.currentSurface = getSurfaceMaterialAt(
      state.x,
      state.y,
      state.z,
      slopes,
      boxes,
    );
    if (state.exhaustedDrop && state.stamina <= 2) {
      enterCollapsedSplat(state, events);
      return events;
    }
    state.exhaustedDrop = false;
    if (state.moveState !== 'sliding') {
      const mustCrouch =
        state.crouchToggled ||
        (!stoodUpThisStep && Boolean(input.crouchHeld)) ||
        !hasHeadroomForStanding(state, boxes);
      state.moveState = mustCrouch ? 'crouching' : 'grounded';
    }
  }

  if (state.isGrounded && state.moveState !== 'sliding') {
    const horizDist = Math.hypot(state.x - prevX, state.z - prevZ);
    const curSpd = Math.hypot(state.vx, state.vz);
    if (curSpd < 0.18 && moveLen < 0.05) {
      state.idleTime += dt;
    } else {
      state.idleTime = 0;
    }
    state.walkCycleDist += horizDist;
    state.stridePhase +=
      horizDist * (state.moveState === 'crouching' ? 2.05 : 1.48);
    events.footstepDist = horizDist;
  } else if (state.moveState === 'sliding') {
    state.idleTime = 0;
  }

  // Manual-only Ledge Grab check
  const ledgeCandidate = findGrabbableLedge(state, ledges);
  state.nearGrabbableLedgeId = ledgeCandidate ? ledgeCandidate.id : null;

  const wantsClassicGrab = input.grabHeld || state.grabBufferTimer > 0;
  const wantsJumpAirGrab =
    state.airGrabArmed && (input.jumpJustPressed || input.jumpHeld);

  if (
    (wantsClassicGrab || wantsJumpAirGrab) &&
    state.regrabCooldown <= 0 &&
    state.stamina > 4 &&
    ledgeCandidate &&
    !state.isGrounded
  ) {
    attachToLedge(state, ledgeCandidate);
    state.grabbedViaJump = !wantsClassicGrab && wantsJumpAirGrab;
    state.grabReleaseGrace = 0;
    state.jumpBufferTimer = 0;
    state.grabBufferTimer = 0;
    events.grabbedLedge = true;
    return events;
  }

  // Climbables attach & contextual prompts (pipes / climbable electric poles / ladders / fences)
  const climbCandidate = findNearClimbable(state, climbs);
  state.nearClimbableKind = climbCandidate ? climbCandidate.kind : null;
  state.nearClimbableId = climbCandidate ? climbCandidate.id : null;

  if (state.regrabCooldown <= 0 && climbCandidate) {
    if (climbCandidate.kind === 'ladder') {
      const ladder = climbCandidate.ladder;
      const shouldTopMount =
        climbCandidate.isTopEdge &&
        (fwdMag < -0.2 || wantsClassicGrab);
      const shouldFaceMount =
        !climbCandidate.isTopEdge &&
        (wantsClassicGrab ||
          (!state.isGrounded && fwdMag > 0.18) ||
          (state.isGrounded && fwdMag > 0.35 && climbCandidate.dist <= 0.72));
      if (shouldTopMount || shouldFaceMount) {
        attachToLadder(state, ladder, climbCandidate.u, climbCandidate.isTopEdge);
        state.grabBufferTimer = 0;
        state.jumpBufferTimer = 0;
        events.grabbedLadder = true;
        return events;
      }
    } else if (climbCandidate.kind === 'pipe' || climbCandidate.kind === 'utility_pole') {
      const pipe = climbCandidate.pipe;
      const shouldGrabPipe =
        state.stamina > 5 &&
        (wantsClassicGrab || (!state.isGrounded && fwdMag > 0.15));
      if (shouldGrabPipe) {
        attachToPipe(state, pipe, climbCandidate.nx, climbCandidate.nz);
        state.grabBufferTimer = 0;
        state.jumpBufferTimer = 0;
        events.grabbedPipeKind = pipe.kind;
        return events;
      }
    } else if (climbCandidate.kind === 'fence') {
      const fence = climbCandidate.fence;
      const shouldGrabFence =
        state.stamina > 5 &&
        (wantsClassicGrab || (!state.isGrounded && fwdMag > 0.18));
      if (shouldGrabFence) {
        attachToFence(state, fence, climbCandidate.u, climbCandidate.sideSign);
        state.grabBufferTimer = 0;
        state.jumpBufferTimer = 0;
        events.grabbedFence = true;
        return events;
      }
    }
  }

  if (state.y < ABYSS_DEATH_Y) {
    events.fellInAbyss = true;
  }

  return events;
}

export function hasHeadroomForStanding(
  state: PlayerSimState,
  boxes: WorldBox[],
): boolean {
  const standTop = state.y + PLAYER_HEIGHT - 0.04;
  const crouchTop = state.y + CROUCH_HEIGHT * 0.8;
  for (const box of boxes) {
    if (box.kind === 'vaultable') continue;
    const minX = box.x - box.w * 0.5;
    const maxX = box.x + box.w * 0.5;
    const minY = box.y - box.h * 0.5;
    const maxY = box.y + box.h * 0.5;
    const minZ = box.z - box.d * 0.5;
    const maxZ = box.z + box.d * 0.5;

    const closestX = clamp(state.x, minX, maxX);
    const closestZ = clamp(state.z, minZ, maxZ);
    const dx = state.x - closestX;
    const dz = state.z - closestZ;
    if (dx * dx + dz * dz >= (PLAYER_RADIUS - 0.04) * (PLAYER_RADIUS - 0.04)) {
      continue;
    }
    if (standTop > minY && crouchTop < maxY) {
      return false;
    }
  }
  return true;
}

function sampleSlopeAt(
  x: number,
  y: number,
  z: number,
  slopes: WorldSlope[],
): SlopeContact | null {
  for (const slope of slopes) {
    const halfW = slope.w * 0.5 + PLAYER_RADIUS * 0.4;
    if (Math.abs(x - slope.x) > halfW) continue;
    const minZ = Math.min(slope.startZ, slope.endZ);
    const maxZ = Math.max(slope.startZ, slope.endZ);
    if (z < minZ - 0.1 || z > maxZ + 0.1) continue;

    const spanZ = slope.endZ - slope.startZ;
    const t = clamp((z - slope.startZ) / spanZ, 0, 1);
    const surfaceY = lerp(slope.startY, slope.endY, t);
    if (Math.abs(y - surfaceY) > 0.65) continue;

    const dy = slope.endY - slope.startY;
    const len = Math.hypot(spanZ, dy);
    const ny = Math.abs(spanZ) / Math.max(0.001, len);
    const nz = dy / Math.max(0.001, len);
    const downSign = dy < 0 ? 1 : -1;
    const downZ = Math.sign(spanZ) * downSign;
    const steepness = Math.abs(dy) / Math.max(0.001, len);

    return {
      slope,
      surfaceY,
      ny,
      nz,
      downX: 0,
      downZ,
      steepness,
    };
  }
  return null;
}

export function findGrabbableLedge(
  state: PlayerSimState,
  ledges: LedgeSurface[],
): LedgeSurface | null {
  const handY = state.y + 1.38;
  const lookX = -Math.sin(state.yaw);
  const lookZ = -Math.cos(state.yaw);

  let best: LedgeSurface | null = null;
  let bestScore = Infinity;

  for (const ledge of ledges) {
    const dy = ledge.topY - handY;
    if (dy < -0.55 || dy > 0.82) continue;

    const relX = state.x - ledge.cx;
    const relZ = state.z - ledge.cz;
    const distOut = relX * ledge.nx + relZ * ledge.nz;
    if (distOut < 0.08 || distOut > 1.08) continue;

    const u = relX * ledge.tx + relZ * ledge.tz;
    if (Math.abs(u) > ledge.halfWidth + 0.18) continue;

    const facingWall = -(lookX * ledge.nx + lookZ * ledge.nz);
    if (facingWall < 0.15) continue;

    const score = Math.abs(dy) + distOut * 0.8;
    if (score < bestScore) {
      bestScore = score;
      best = ledge;
    }
  }

  return best;
}

export function findVaultableBox(
  state: PlayerSimState,
  boxes: WorldBox[],
): WorldBox | null {
  const lookX = -Math.sin(state.yaw);
  const lookZ = -Math.cos(state.yaw);

  let best: WorldBox | null = null;
  let bestDist = Infinity;

  for (const box of boxes) {
    if (box.kind !== 'vaultable') continue;
    const topY = box.y + box.h * 0.5;
    const bottomY = box.y - box.h * 0.5;
    const heightAboveFeet = topY - state.y;
    if (heightAboveFeet < 0.35 || heightAboveFeet > 1.55) continue;
    if (state.y + PLAYER_HEIGHT < bottomY) continue;

    const halfW = box.w * 0.5 + PLAYER_RADIUS + 0.95;
    const halfD = box.d * 0.5 + PLAYER_RADIUS + 0.95;
    const dx = state.x - box.x;
    const dz = state.z - box.z;
    if (Math.abs(dx) > halfW || Math.abs(dz) > halfD) continue;

    const closestX = clamp(state.x, box.x - box.w * 0.5, box.x + box.w * 0.5);
    const closestZ = clamp(state.z, box.z - box.d * 0.5, box.z + box.d * 0.5);
    const toEdgeX = closestX - state.x;
    const toEdgeZ = closestZ - state.z;
    const edgeDist = Math.hypot(toEdgeX, toEdgeZ);
    if (edgeDist > 0.01) {
      const dot = (toEdgeX * lookX + toEdgeZ * lookZ) / edgeDist;
      if (dot < 0.25) continue;
    }

    if (edgeDist < bestDist) {
      bestDist = edgeDist;
      best = box;
    }
  }

  return best;
}

export function hasWallBehindFeet(
  ledge: LedgeSurface,
  ledgeU: number,
  boxes: WorldBox[],
): boolean {
  const footMinY = ledge.topY - 1.56;
  const footMaxY = ledge.topY - 1.15;
  const checkX = ledge.cx + ledge.tx * ledgeU - ledge.nx * 0.14;
  const checkZ = ledge.cz + ledge.tz * ledgeU - ledge.nz * 0.14;
  for (const box of boxes) {
    if (box.kind === 'vaultable') continue;
    const minY = box.y - box.h * 0.5;
    const maxY = box.y + box.h * 0.5;
    if (minY > footMinY + 0.08 || maxY < footMaxY) continue;
    const minX = box.x - box.w * 0.5 - 0.18;
    const maxX = box.x + box.w * 0.5 + 0.18;
    const minZ = box.z - box.d * 0.5 - 0.18;
    const maxZ = box.z + box.d * 0.5 + 0.18;
    if (checkX >= minX && checkX <= maxX && checkZ >= minZ && checkZ <= maxZ) {
      return true;
    }
  }
  return false;
}

function attachToLedge(state: PlayerSimState, ledge: LedgeSurface): void {
  const relX = state.x - ledge.cx;
  const relZ = state.z - ledge.cz;
  const u = clamp(
    relX * ledge.tx + relZ * ledge.tz,
    -ledge.halfWidth,
    ledge.halfWidth,
  );

  state.moveState = 'ledgeCatch';
  state.ledgeCatchTimer = LEDGE_CATCH_DURATION;
  state.isGrounded = false;
  state.crouchToggled = false;
  state.exhaustedDrop = false;
  state.idleTime = 0;
  state.activeLedgeId = ledge.id;
  state.mantleLedgeId = null;
  state.vaultHandTarget = null;
  state.ledgeU = u;
  state.x = ledge.cx + ledge.tx * u + ledge.nx * HANG_WALL_OFFSET;
  state.z = ledge.cz + ledge.tz * u + ledge.nz * HANG_WALL_OFFSET;
  state.y = ledge.topY - HANG_FEET_BELOW_TOP;
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.peakFallSpeed = 0;
  state.fallPeakY = state.y;
  state.currentSurface = 'ledgeRail';
  state.landingDipVel -= 2.3;
  // Negative cameraPitchImpulse tilts camera UP (~25 deg) as Elias catches the ledge below eye level
  state.cameraPitchImpulse = -0.44;
  state.cameraRoll = 0.055;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.34);
}

function releaseFromLedge(
  state: PlayerSimState,
  ledge: LedgeSurface,
  exhausted: boolean,
): void {
  state.moveState = 'airborne';
  state.isGrounded = false;
  state.activeLedgeId = null;
  state.exhaustedDrop = exhausted;
  state.idleTime = 0;
  state.regrabCooldown = exhausted ? 0.55 : 0.25;
  state.vx = ledge.nx * 1.4;
  state.vz = ledge.nz * 1.4;
  state.vy = exhausted ? -1.8 : -0.4;
  state.peakFallSpeed = 0;
  state.fallPeakY = state.y;
  if (exhausted) {
    state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.4);
    state.cameraPitchImpulse += 0.08;
  }
}

function startRoll(state: PlayerSimState, events: PhysicsEvents): void {
  const horizSpeed = Math.hypot(state.vx, state.vz);
  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);

  state.moveState = 'rolling';
  state.isGrounded = true;
  state.isSprinting = false;
  state.crouchToggled = false;
  state.diveClearBoxId = null;
  state.rollBufferTimer = 0;
  state.rollTimer = 0;
  state.rollDuration = ROLL_DURATION;
  state.rollCooldown = ROLL_COOLDOWN;
  if (horizSpeed > 1.2) {
    state.rollDirX = state.vx / horizSpeed;
    state.rollDirZ = state.vz / horizSpeed;
  } else {
    state.rollDirX = fwdX;
    state.rollDirZ = fwdZ;
  }
  state.rollSpeed = clamp(Math.max(horizSpeed, 5.8), 5.6, 8.6);
  state.rollExitSpeed = clamp(Math.max(4.4, horizSpeed * 0.7), 4.4, 6.2);
  state.vx = state.rollDirX * state.rollSpeed;
  state.vz = state.rollDirZ * state.rollSpeed;
  state.peakFallSpeed = 0;
  state.fallPeakY = state.y;
  state.landingDipVel = -2.2;
  state.cameraPitchImpulse += 0.09;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.24);
  state.motionBlurImpulse = Math.min(1, state.motionBlurImpulse + 0.65);
  events.startedRoll = true;
}

function startDiveRoll(
  state: PlayerSimState,
  events: PhysicsEvents,
  obstacleBox: WorldBox | null,
): void {
  const horizSpeed = Math.hypot(state.vx, state.vz);
  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);

  state.moveState = 'diveRoll';
  state.isGrounded = false;
  state.isSprinting = false;
  state.crouchToggled = false;
  state.skidTimer = 0;
  state.coyoteTimer = 0;
  state.jumpBufferTimer = 0;
  state.rollBufferTimer = 0;
  state.rollTimer = 0;
  state.rollDuration = ROLL_DURATION;
  state.rollCooldown = ROLL_COOLDOWN;
  state.diveClearBoxId = obstacleBox ? obstacleBox.id : null;
  if (horizSpeed > 1.2) {
    state.rollDirX = state.vx / horizSpeed;
    state.rollDirZ = state.vz / horizSpeed;
  } else {
    state.rollDirX = fwdX;
    state.rollDirZ = fwdZ;
  }
  state.rollSpeed = clamp(Math.max(horizSpeed * 1.08, 6.4), 6.2, 8.8);
  state.rollExitSpeed = clamp(Math.max(4.4, horizSpeed * 0.7), 4.4, 6.2);
  state.vx = state.rollDirX * state.rollSpeed;
  state.vz = state.rollDirZ * state.rollSpeed;
  state.vy = obstacleBox ? 4.2 : 2.1;
  state.peakFallSpeed = 0;
  state.fallPeakY = state.y;
  state.landingDipVel = -2.0;
  state.cameraPitchImpulse += 0.095;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.26);
  state.motionBlurImpulse = Math.min(1, state.motionBlurImpulse + 0.7);
  events.startedRoll = true;
  events.startedDiveRoll = true;
}

function enterCollapsedSplat(state: PlayerSimState, events: PhysicsEvents): void {
  state.moveState = 'collapsed';
  state.isGrounded = true;
  state.isSprinting = false;
  state.crouchToggled = false;
  state.exhaustedDrop = false;
  state.collapseTimer = 0;
  state.idleTime = 0;
  state.jumpBufferTimer = 0;
  state.stamina = 0;
  state.staminaRegenDelay = 1.0;
  state.fallPeakY = state.y;
  state.landingDipVel = -3.8;
  state.cameraPitchImpulse += 0.14;
  state.cameraRoll = (Math.random() > 0.5 ? 1 : -1) * 0.12;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.72);
  state.motionBlurImpulse = Math.min(1, state.motionBlurImpulse + 0.65);
  events.collapsedSplat = true;
}

function enterDeadSplat(state: PlayerSimState, events: PhysicsEvents): void {
  state.moveState = 'dead_splat';
  state.isGrounded = true;
  state.isSprinting = false;
  state.crouchToggled = false;
  state.exhaustedDrop = false;
  state.collapseTimer = 0;
  state.idleTime = 0;
  state.jumpBufferTimer = 0;
  state.rollBufferTimer = 0;
  state.stamina = 0;
  state.fallPeakY = state.y;
  state.landingDipVel = -5.4;
  state.cameraPitchImpulse += 0.24;
  state.cameraRoll = (Math.random() > 0.5 ? 1 : -1) * 0.19;
  state.shakeTrauma = 1.0;
  state.motionBlurImpulse = 1.0;
  events.deadSplat = true;
}

function performDirectionalLedgeJump(
  state: PlayerSimState,
  ledge: LedgeSurface,
  input: InputSnapshot,
): void {
  const lookX = -Math.sin(state.yaw);
  const lookZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  const keyFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const keySide = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const fwdInput = keyFwd !== 0 ? keyFwd : (input.analogY ?? 0);
  const sideInput = keySide !== 0 ? keySide : (input.analogX ?? 0);

  let dirX = fwdInput * lookX + sideInput * rightX;
  let dirZ = fwdInput * lookZ + sideInput * rightZ;
  const hasDirInput = Math.hypot(dirX, dirZ) > 0.1;

  if (hasDirInput) {
    const len = Math.hypot(dirX, dirZ);
    dirX /= len;
    dirZ /= len;
  } else {
    const lookDotWallOut = lookX * ledge.nx + lookZ * ledge.nz;
    if (lookDotWallOut > 0.15) {
      dirX = lookX;
      dirZ = lookZ;
    } else {
      dirX = ledge.nx;
      dirZ = ledge.nz;
    }
  }

  const dotOut = dirX * ledge.nx + dirZ * ledge.nz;
  if (dotOut < 0.25) {
    dirX += ledge.nx * (0.45 - dotOut);
    dirZ += ledge.nz * (0.45 - dotOut);
    const len = Math.hypot(dirX, dirZ);
    if (len > 0.001) {
      dirX /= len;
      dirZ /= len;
    }
  }

  state.moveState = 'airborne';
  state.isGrounded = false;
  state.activeLedgeId = null;
  state.regrabCooldown = 0.24;
  state.stamina = Math.max(0, state.stamina - LEDGE_JUMP_STAMINA_COST);
  state.staminaRegenDelay = 0.3;

  const launchSpeed = 8.4;
  state.vx = dirX * launchSpeed;
  state.vz = dirZ * launchSpeed;
  state.vy = 7.9;
  state.peakFallSpeed = 0;
  state.fallPeakY = state.y;

  state.cameraPitchImpulse -= 0.05;
  state.cameraRoll = (Math.random() > 0.5 ? 1 : -1) * 0.38;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.28);
  state.motionBlurImpulse = Math.min(1, state.motionBlurImpulse + 0.55);
}

export function findLedgeHopTarget(
  state: PlayerSimState,
  currentLedge: LedgeSurface,
  ledges: LedgeSurface[],
  input: InputSnapshot,
): { ledge: LedgeSurface; targetU: number } | null {
  const keyFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const keySide = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const fwdInput = keyFwd !== 0 ? keyFwd : (input.analogY ?? 0);
  const sideInput = keySide !== 0 ? keySide : (input.analogX ?? 0);

  // Backward input explicitly kicks off the wall away from the ledge
  if (fwdInput < -0.25 && Math.abs(sideInput) < 0.25) return null;
  if (Math.abs(sideInput) < 0.2 && fwdInput < 0.2) return null;

  const curLipX = currentLedge.cx + currentLedge.tx * state.ledgeU;
  const curLipZ = currentLedge.cz + currentLedge.tz * state.ledgeU;
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);
  const hasSideIntent = Math.abs(sideInput) >= 0.2;
  const sideWishX = rightX * Math.sign(sideInput);
  const sideWishZ = rightZ * Math.sign(sideInput);

  let best: { ledge: LedgeSurface; targetU: number } | null = null;
  let bestScore = Infinity;

  for (const cand of ledges) {
    if (cand.id === currentLedge.id) continue;
    const dy = cand.topY - currentLedge.topY;
    if (dy < -0.75 || dy > LEDGE_HOP_MAX_UP) continue;

    // Must generally face a compatible direction (avoid hopping blindly behind back)
    const nDot = cand.nx * currentLedge.nx + cand.nz * currentLedge.nz;
    if (nDot < -0.35) continue;

    const relX = curLipX - cand.cx;
    const relZ = curLipZ - cand.cz;
    const rawU = relX * cand.tx + relZ * cand.tz;
    const clampedU = clamp(rawU, -cand.halfWidth, cand.halfWidth);
    const ptX = cand.cx + cand.tx * clampedU;
    const ptZ = cand.cz + cand.tz * clampedU;
    const dx = ptX - curLipX;
    const dz = ptZ - curLipZ;
    const horizDist = Math.hypot(dx, dz);

    if (horizDist > LEDGE_HOP_MAX_SIDE) continue;

    if (hasSideIntent) {
      if (horizDist < 0.35) continue;
      const sideDot = (dx * sideWishX + dz * sideWishZ) / horizDist;
      if (sideDot < 0.35) continue;
    } else {
      // Upward hop (W + Jump) requires a higher reachable ledge nearly above/ahead
      if (dy < 0.25 || horizDist > 0.95) continue;
    }

    const score = horizDist + Math.abs(dy) * 0.65;
    if (score < bestScore) {
      bestScore = score;
      best = { ledge: cand, targetU: clampedU };
    }
  }

  return best;
}

function startLedgeHop(
  state: PlayerSimState,
  currentLedge: LedgeSurface,
  targetLedge: LedgeSurface,
  targetU: number,
  events: PhysicsEvents,
): void {
  state.moveState = 'ledgeHop';
  state.isGrounded = false;
  state.isSprinting = false;
  state.activeLedgeId = null;
  state.ledgeHopTargetId = targetLedge.id;
  state.ledgeHopTargetU = targetU;
  state.ledgeHopTimer = 0;
  state.ledgeHopPhase = 'windup';
  state.ledgeHopDuration = 0.28;
  state.transitionTimer = 0;
  state.transitionStart = { x: state.x, y: state.y, z: state.z };
  state.transitionEnd = { x: state.x, y: state.y, z: state.z };
  state.climbFacingNx = currentLedge.nx;
  state.climbFacingNz = currentLedge.nz;
  state.regrabCooldown = 0;
  state.stamina = Math.max(0, state.stamina - LEDGE_JUMP_STAMINA_COST * 0.8);
  state.staminaRegenDelay = 0.3;
  state.cameraPitchImpulse += 0.08;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.12);
  events.startedLedgeHop = true;
}

export function findDropToHangLedge(
  state: PlayerSimState,
  ledges: LedgeSurface[],
  boxes: WorldBox[],
  slopes: WorldSlope[],
): { ledge: LedgeSurface; u: number } | null {
  let best: { ledge: LedgeSurface; u: number } | null = null;
  let bestDist = Infinity;

  for (const ledge of ledges) {
    if (Math.abs(state.y - ledge.topY) > 0.18) continue;
    const relX = state.x - ledge.cx;
    const relZ = state.z - ledge.cz;
    const u = relX * ledge.tx + relZ * ledge.tz;
    if (Math.abs(u) > ledge.halfWidth - 0.08) continue;

    const inward = -(relX * ledge.nx + relZ * ledge.nz);
    if (inward < -0.15 || inward > 0.95) continue;

    const outX = ledge.cx + ledge.tx * u + ledge.nx * (HANG_WALL_OFFSET + 0.1);
    const outZ = ledge.cz + ledge.tz * u + ledge.nz * (HANG_WALL_OFFSET + 0.1);
    const groundOut = getGroundHeightBelow(
      outX,
      ledge.topY - 0.15,
      outZ,
      boxes,
      slopes,
    );
    if (ledge.topY - groundOut < 1.25) continue;

    const dist = Math.abs(inward);
    if (dist < bestDist) {
      bestDist = dist;
      best = { ledge, u: clamp(u, -ledge.halfWidth, ledge.halfWidth) };
    }
  }

  return best;
}

function startDropToHang(
  state: PlayerSimState,
  ledge: LedgeSurface,
  u: number,
  events: PhysicsEvents,
): void {
  state.moveState = 'dropToHang';
  state.isGrounded = false;
  state.isSprinting = false;
  state.crouchToggled = false;
  state.preCatchHorizSpeed = 0;
  state.dropHangLedgeId = ledge.id;
  state.dropHangU = u;
  state.ledgeU = u;
  state.transitionTimer = 0;
  state.transitionDuration = DROP_TO_HANG_DURATION;
  state.transitionStart = { x: state.x, y: state.y, z: state.z };
  state.transitionEnd = {
    x: ledge.cx + ledge.tx * u + ledge.nx * HANG_WALL_OFFSET,
    y: ledge.topY - HANG_FEET_BELOW_TOP,
    z: ledge.cz + ledge.tz * u + ledge.nz * HANG_WALL_OFFSET,
  };
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.peakFallSpeed = 0;
  state.fallPeakY = state.y;
  state.cameraPitchImpulse += 0.16;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.12);
  events.startedDropToHang = true;
}

function startMantle(
  state: PlayerSimState,
  ledge: LedgeSurface,
  events?: PhysicsEvents,
): void {
  const isFast =
    state.moveState === 'ledgeCatch' && state.preCatchHorizSpeed >= 3.2;
  const variant: 'fast' | 'slow' = isFast ? 'fast' : 'slow';
  state.moveState = 'mantling';
  state.mantleVariant = variant;
  state.isGrounded = false;
  state.crouchToggled = false;
  state.mantleLedgeId = ledge.id;
  state.activeLedgeId = null;
  state.transitionTimer = 0;
  state.transitionDuration = isFast ? FAST_MANTLE_DURATION : SLOW_MANTLE_DURATION;
  state.transitionStart = { x: state.x, y: state.y, z: state.z };
  state.transitionEnd = {
    x: ledge.cx + ledge.tx * state.ledgeU - ledge.nx * ledge.mantleDepth,
    y: ledge.topY + 0.02,
    z: ledge.cz + ledge.tz * state.ledgeU - ledge.nz * ledge.mantleDepth,
  };
  state.stamina = Math.max(0, state.stamina - MANTLE_STAMINA_COST);
  state.staminaRegenDelay = 0.25;
  state.cameraPitchImpulse += isFast ? 0.075 : 0.055;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.18);
  if (events) {
    events.mantleVariant = variant;
  }
}

function startVault(
  state: PlayerSimState,
  box: WorldBox,
  events: PhysicsEvents,
): void {
  const lookX = -Math.sin(state.yaw);
  const lookZ = -Math.cos(state.yaw);

  const crossAlongX = box.w < box.d;
  let endX: number;
  let endZ: number;

  if (crossAlongX) {
    const dirSign =
      Math.abs(lookX) > 0.1 ? Math.sign(lookX) : Math.sign(box.x - state.x) || 1;
    endX = box.x + dirSign * (box.w * 0.5 + PLAYER_RADIUS + 0.58);
    const minZ = box.z - box.d * 0.5 + PLAYER_RADIUS;
    const maxZ = box.z + box.d * 0.5 - PLAYER_RADIUS;
    endZ = clamp(state.z + lookZ * 0.55, minZ, maxZ);
  } else {
    const dirSign =
      Math.abs(lookZ) > 0.1 ? Math.sign(lookZ) : Math.sign(box.z - state.z) || -1;
    endZ = box.z + dirSign * (box.d * 0.5 + PLAYER_RADIUS + 0.58);
    const minX = box.x - box.w * 0.5 + PLAYER_RADIUS;
    const maxX = box.x + box.w * 0.5 - PLAYER_RADIUS;
    endX = clamp(state.x + lookX * 0.55, minX, maxX);
  }

  const heightAboveFeet = box.y + box.h * 0.5 - state.y;
  const crossingDepth = crossAlongX ? box.w : box.d;
  const preSpeed = Math.hypot(state.vx, state.vz);
  const isKong =
    (preSpeed >= 5.0 || state.sprintBlend >= 0.72) &&
    (crossingDepth >= 1.15 || heightAboveFeet <= 0.85);
  const isLazy = !isKong && (heightAboveFeet >= 1.15 || preSpeed < 4.4);
  const kind: 'speedVault' | 'lazyVault' | 'kongVault' = isKong
    ? 'kongVault'
    : isLazy
      ? 'lazyVault'
      : 'speedVault';
  const swingSide: -1 | 1 = state.turnLean < -0.15 ? 1 : -1;

  const surfX = clamp(
    crossAlongX ? box.x : lerp(state.x, endX, 0.46),
    box.x - box.w * 0.46,
    box.x + box.w * 0.46,
  );
  const surfZ = clamp(
    crossAlongX ? lerp(state.z, endZ, 0.46) : box.z,
    box.z - box.d * 0.46,
    box.z + box.d * 0.46,
  );

  state.preVaultSpeed = preSpeed;
  state.moveState = kind;
  state.isGrounded = false;
  state.crouchToggled = false;
  state.transitionTimer = 0;
  state.transitionDuration = kind === 'speedVault' ? 0.55 : 0.7;
  state.transitionStart = { x: state.x, y: state.y, z: state.z };
  state.transitionEnd = {
    x: endX,
    y: box.y - box.h * 0.5 + 0.04,
    z: endZ,
  };
  state.vaultHandTarget = {
    x: surfX,
    y: box.y + box.h * 0.5,
    z: surfZ,
    side: swingSide,
    kind,
  };
  state.stamina = Math.max(0, state.stamina - VAULT_STAMINA_COST);
  state.staminaRegenDelay = 0.25;
  state.cameraPitchImpulse += kind === 'kongVault' ? 0.085 : 0.06;
  state.cameraRoll =
    kind === 'kongVault' ? 0.01 : swingSide * (kind === 'lazyVault' ? 0.045 : 0.03);
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.22);
  state.motionBlurImpulse = Math.min(1, state.motionBlurImpulse + 0.48);
  events.vaulted = true;
  events.vaultedVariant = kind;
}

export function getGroundHeightBelow(
  x: number,
  y: number,
  z: number,
  boxes: WorldBox[],
  slopes: WorldSlope[],
): number {
  let highestY = -Infinity;
  for (const box of boxes) {
    const topY = box.y + box.h * 0.5;
    if (topY > y + 0.15) continue;
    const minX = box.x - box.w * 0.5 - PLAYER_RADIUS * 0.85;
    const maxX = box.x + box.w * 0.5 + PLAYER_RADIUS * 0.85;
    const minZ = box.z - box.d * 0.5 - PLAYER_RADIUS * 0.85;
    const maxZ = box.z + box.d * 0.5 + PLAYER_RADIUS * 0.85;
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ && topY > highestY) {
      highestY = topY;
    }
  }
  for (const slope of slopes) {
    const minX = slope.x - slope.w * 0.5 - PLAYER_RADIUS * 0.6;
    const maxX = slope.x + slope.w * 0.5 + PLAYER_RADIUS * 0.6;
    const minZ = Math.min(slope.startZ, slope.endZ);
    const maxZ = Math.max(slope.startZ, slope.endZ);
    if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
    const u = clamp(
      (z - slope.startZ) / (slope.endZ - slope.startZ || 1),
      0,
      1,
    );
    const sy = slope.startY + (slope.endY - slope.startY) * u;
    if (sy <= y + 0.25 && sy > highestY) {
      highestY = sy;
    }
  }
  return highestY;
}

export function isNarrowLedgeBox(box: WorldBox): boolean {
  return Math.min(box.w, box.d) <= 1.25;
}

function handleSurfaceTouchdown(
  state: PlayerSimState,
  impactSpeed: number,
  events: PhysicsEvents,
  narrowSurface = false,
): void {
  const dropHeight = Math.max(0, state.fallPeakY - state.y);
  state.fallPeakY = state.y;

  if (dropHeight >= SPLAT_DROP_HEIGHT) {
    if (state.rollBufferTimer > 0 && dropHeight <= ROLL_MAX_DROP_HEIGHT) {
      startRoll(state, events);
      return;
    }
    applyLandingImpact(state, Math.max(impactSpeed, 10.5), events);
    if (dropHeight >= DEAD_SPLAT_DROP_HEIGHT) {
      enterDeadSplat(state, events);
      return;
    }
    enterCollapsedSplat(state, events);
    return;
  }

  if (isRollingMoveState(state.moveState)) return;

  if (state.rollBufferTimer > 0 && Math.hypot(state.vx, state.vz) >= 5.2) {
    startDiveRoll(state, events, null);
    return;
  }

  if (narrowSurface && dropHeight >= 0.22) {
    state.balanceCrouchTimer = BALANCE_CROUCH_DURATION;
  }

  if (dropHeight >= 0.95 || impactSpeed >= 7.2) {
    state.landingKind = 'hard';
    state.landingRecoveryTimer = 0.5;
    state.landingRecoveryDuration = 0.5;
    events.landedKind = 'hard';
    state.vx *= 0.55;
    state.vz *= 0.55;
    applyLandingImpact(state, Math.max(impactSpeed, 7.2), events);
  } else if (dropHeight >= 0.22 || impactSpeed > 4.2) {
    state.landingKind = 'light';
    state.landingRecoveryTimer = 0.2;
    state.landingRecoveryDuration = 0.2;
    events.landedKind = 'light';
    applyLandingImpact(state, Math.max(impactSpeed, 4.4), events);
  }
}

function resolveWorldCollisions(
  state: PlayerSimState,
  boxes: WorldBox[],
  slopes: WorldSlope[],
  playerHeight: number,
  events: PhysicsEvents,
  allowSlopeSnap: boolean,
  climbs: ClimbablesSet = EMPTY_CLIMBABLES,
): void {
  let grounded = false;

  for (let pass = 0; pass < 2; pass++) {
    for (const box of boxes) {
      const minX = box.x - box.w * 0.5;
      const maxX = box.x + box.w * 0.5;
      const minY = box.y - box.h * 0.5;
      const maxY = box.y + box.h * 0.5;
      const minZ = box.z - box.d * 0.5;
      const maxZ = box.z + box.d * 0.5;

      const closestX = clamp(state.x, minX, maxX);
      const closestZ = clamp(state.z, minZ, maxZ);
      const dx = state.x - closestX;
      const dz = state.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= PLAYER_RADIUS * PLAYER_RADIUS) continue;

      const pMinY = state.y;
      const pMaxY = state.y + playerHeight;
      if (pMaxY <= minY || pMinY >= maxY) continue;

      if (state.moveState === 'diveRoll' && box.id === state.diveClearBoxId) {
        continue;
      }

      const overlapTop = maxY - pMinY;
      const overlapBottom = pMaxY - minY;
      const distXZ = Math.sqrt(distSq);
      const overlapXZ = PLAYER_RADIUS - distXZ;

      // Landing / Floor support
      if (
        state.vy <= 0 &&
        overlapTop <= 0.44 &&
        overlapTop <= overlapBottom &&
        overlapTop <= overlapXZ + 0.24
      ) {
        const impactSpeed = state.peakFallSpeed;
        state.y = maxY;
        state.vy = 0;
        grounded = true;
        handleSurfaceTouchdown(state, impactSpeed, events, isNarrowLedgeBox(box));
        state.peakFallSpeed = 0;
        continue;
      }

      // Ceiling resolution
      if (
        state.vy > 0 &&
        overlapBottom <= 0.42 &&
        overlapBottom <= overlapXZ + 0.2
      ) {
        state.y = minY - playerHeight;
        state.vy = 0;
        continue;
      }

      // Horizontal wall slide push-out (NO wallrunning)
      if (distXZ > 0.0001) {
        const nx = dx / distXZ;
        const nz = dz / distXZ;
        state.x += nx * overlapXZ;
        state.z += nz * overlapXZ;
        const vn = state.vx * nx + state.vz * nz;
        if (vn < 0) {
          state.vx -= vn * nx;
          state.vz -= vn * nz;
        }
      } else {
        const penLeft = Math.abs(state.x - minX);
        const penRight = Math.abs(maxX - state.x);
        const penBack = Math.abs(state.z - minZ);
        const penFront = Math.abs(maxZ - state.z);
        const minPen = Math.min(penLeft, penRight, penBack, penFront);
        if (minPen === penLeft) {
          state.x = minX - PLAYER_RADIUS;
          if (state.vx > 0) state.vx = 0;
        } else if (minPen === penRight) {
          state.x = maxX + PLAYER_RADIUS;
          if (state.vx < 0) state.vx = 0;
        } else if (minPen === penBack) {
          state.z = minZ - PLAYER_RADIUS;
          if (state.vz > 0) state.vz = 0;
        } else {
          state.z = maxZ + PLAYER_RADIUS;
          if (state.vz < 0) state.vz = 0;
        }
      }
    }
  }

  for (const slope of slopes) {
    const minX = slope.x - slope.w * 0.5;
    const maxX = slope.x + slope.w * 0.5;
    const minZ = Math.min(slope.startZ, slope.endZ);
    const maxZ = Math.max(slope.startZ, slope.endZ);

    const closestX = clamp(state.x, minX, maxX);
    const closestZ = clamp(state.z, minZ, maxZ);
    const dx = state.x - closestX;
    const dz = state.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq >= PLAYER_RADIUS * PLAYER_RADIUS) continue;

    const spanZ = slope.endZ - slope.startZ;
    const t = clamp((state.z - slope.startZ) / spanZ, 0, 1);
    const surfaceY = lerp(slope.startY, slope.endY, t);
    const bottomY = surfaceY - slope.thickness;

    const pMinY = state.y;
    const pMaxY = state.y + playerHeight;
    if (pMaxY <= bottomY) continue;

    const snapTolerance = allowSlopeSnap ? 0.36 : 0.08;
    if (
      state.vy <= 1.2 &&
      pMinY <= surfaceY + snapTolerance &&
      pMinY >= surfaceY - 0.58
    ) {
      const impactSpeed = state.peakFallSpeed;
      state.y = surfaceY;
      if (state.vy < 0) state.vy = 0;
      grounded = true;
      handleSurfaceTouchdown(state, impactSpeed, events);
      state.peakFallSpeed = 0;
    } else if (pMinY < surfaceY - 0.58 && pMaxY > bottomY) {
      const distXZ = Math.sqrt(distSq);
      if (distXZ > 0.0001) {
        const overlap = PLAYER_RADIUS - distXZ;
        const nx = dx / distXZ;
        const nz = dz / distXZ;
        state.x += nx * overlap;
        state.z += nz * overlap;
      }
    }
  }

  // Solid chain-link fence barrier & pipe/pole cylinder push-outs
  for (const fence of climbs.fences) {
    const pMinY = state.y;
    const pMaxY = state.y + playerHeight;
    if (pMaxY <= fence.bottomY + 0.05 || pMinY >= fence.topY - 0.08) continue;

    const relX = state.x - fence.cx;
    const relZ = state.z - fence.cz;
    const u = relX * fence.tx + relZ * fence.tz;
    if (Math.abs(u) > fence.halfWidth + PLAYER_RADIUS * 0.75) continue;

    const distN = relX * fence.nx + relZ * fence.nz;
    const minDist = fence.thickness * 0.5 + PLAYER_RADIUS;
    if (Math.abs(distN) < minDist) {
      const sign = distN >= 0 ? 1 : -1;
      const push = (minDist - Math.abs(distN)) * sign;
      state.x += fence.nx * push;
      state.z += fence.nz * push;
      const vn = (state.vx * fence.nx + state.vz * fence.nz) * sign;
      if (vn < 0) {
        state.vx -= vn * sign * fence.nx;
        state.vz -= vn * sign * fence.nz;
      }
    }
  }

  for (const pipe of climbs.pipes) {
    const pMinY = state.y;
    const pMaxY = state.y + playerHeight;
    if (pMaxY <= pipe.bottomY + 0.05 || pMinY >= pipe.topY) continue;

    const dx = state.x - pipe.x;
    const dz = state.z - pipe.z;
    const dist = Math.hypot(dx, dz);
    const minDist = pipe.radius + PLAYER_RADIUS * 0.85;
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : (pipe.mountNx ?? 0);
      const nz = dist > 0.001 ? dz / dist : (pipe.mountNz ?? 1);
      const push = minDist - dist;
      state.x += nx * push;
      state.z += nz * push;
      const vn = state.vx * nx + state.vz * nz;
      if (vn < 0) {
        state.vx -= vn * nx;
        state.vz -= vn * nz;
      }
    }
  }

  state.isGrounded = grounded;
}

function applyLandingImpact(
  state: PlayerSimState,
  impactSpeed: number,
  events: PhysicsEvents,
): void {
  const severity = clamp((impactSpeed - 4.2) / 14.0, 0.08, 1);
  events.landedImpact = Math.max(events.landedImpact, severity);
  state.landingDipVel -= severity * 4.1;
  state.cameraPitchImpulse += severity * 0.1;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + severity * 0.72);
  state.motionBlurImpulse = Math.min(
    1,
    state.motionBlurImpulse + severity * 0.85,
  );
}

function updateCameraImpulses(state: PlayerSimState, dt: number): void {
  const stiffness = 135;
  const damping = 18;
  const accel = -stiffness * state.landingDip - damping * state.landingDipVel;
  state.landingDipVel += accel * dt;
  state.landingDip += state.landingDipVel * dt;
  state.landingDip = clamp(state.landingDip, -0.45, 0.2);

  state.cameraPitchImpulse = lerp(state.cameraPitchImpulse, 0, Math.min(1, 5.5 * dt));
  state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 1.9);
  state.motionBlurImpulse = Math.max(0, state.motionBlurImpulse - dt * 2.4);
}

function approach(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Forward progress (0..1) of an active breakfall roll as rollTimer counts up.
 */
export function computeForwardRollProgress(
  rollTimer: number,
  rollDuration: number,
): number {
  return rollDuration > 0 ? clamp(rollTimer / rollDuration, 0, 1) : 0;
}

/**
 * Camera X-rotation pitch offset for a forward parkour shoulder roll (0 -> -2*PI).
 * Negative X pitches the -Z camera nose downward toward the ground first (rolling forward).
 */
export function computeForwardRollPitch(rollProgress: number): number {
  return -clamp(rollProgress, 0, 1) * Math.PI * 2;
}

type NearClimbableMatch =
  | { id: string; kind: 'pipe' | 'utility_pole'; pipe: ClimbPipeDef; nx: number; nz: number; dist: number }
  | { id: string; kind: 'ladder'; ladder: ClimbLadderDef; u: number; dist: number; isTopEdge: boolean }
  | { id: string; kind: 'fence'; fence: ClimbFenceDef; u: number; sideSign: 1 | -1; dist: number };

function findNearClimbable(
  state: PlayerSimState,
  climbs: ClimbablesSet,
): NearClimbableMatch | null {
  const lookX = -Math.sin(state.yaw);
  const lookZ = -Math.cos(state.yaw);

  // 1. Check ladders (both bottom/face entry and top-edge step-on)
  for (const ladder of climbs.ladders) {
    const relX = state.x - ladder.cx;
    const relZ = state.z - ladder.cz;
    const u = relX * ladder.tx + relZ * ladder.tz;
    if (Math.abs(u) > ladder.width * 0.72) continue;
    const distN = relX * ladder.nx + relZ * ladder.nz;

    // Top-edge step-backward onto ladder from roof above
    if (
      state.isGrounded &&
      Math.abs(state.y - ladder.topY) <= 0.42 &&
      distN >= -0.95 &&
      distN <= 0.35
    ) {
      return {
        id: ladder.id,
        kind: 'ladder',
        ladder,
        u: clamp(u, -ladder.width * 0.35, ladder.width * 0.35),
        dist: Math.abs(distN),
        isTopEdge: true,
      };
    }

    // Face / bottom entry while facing ladder
    if (
      state.y + 1.2 >= ladder.bottomY &&
      state.y <= ladder.topY - 0.5 &&
      distN >= 0.08 &&
      distN <= 1.15
    ) {
      const facing = -(lookX * ladder.nx + lookZ * ladder.nz);
      if (facing > 0.32) {
        return {
          id: ladder.id,
          kind: 'ladder',
          ladder,
          u: clamp(u, -ladder.width * 0.35, ladder.width * 0.35),
          dist: distN,
          isTopEdge: false,
        };
      }
    }
  }

  // 2. Check pipes & climbable utility poles
  let bestPipe: NearClimbableMatch | null = null;
  let bestPipeDist = Infinity;
  for (const pipe of climbs.pipes) {
    if (state.y + 1.35 < pipe.bottomY || state.y > pipe.topY - 0.55) continue;
    const dx = state.x - pipe.x;
    const dz = state.z - pipe.z;
    const dist = Math.hypot(dx, dz);
    if (dist > pipe.radius + 0.85 || dist < 0.04) continue;

    let nx = dx / dist;
    let nz = dz / dist;
    if (pipe.isWallMounted && pipe.mountNx !== undefined && pipe.mountNz !== undefined) {
      // Must be on the exposed side of the wall-mounted pipe
      if (nx * pipe.mountNx + nz * pipe.mountNz < 0.15) continue;
      nx = pipe.mountNx;
      nz = pipe.mountNz;
    }
    const facing = -(lookX * nx + lookZ * nz);
    if (facing < 0.32) continue;

    if (dist < bestPipeDist) {
      bestPipeDist = dist;
      bestPipe = {
        id: pipe.id,
        kind: pipe.kind,
        pipe,
        nx,
        nz,
        dist,
      };
    }
  }
  if (bestPipe) return bestPipe;

  // 3. Check chain-link fences (climbable from either +n or -n side)
  for (const fence of climbs.fences) {
    if (state.y + 1.35 < fence.bottomY || state.y > fence.topY - 0.35) continue;
    const relX = state.x - fence.cx;
    const relZ = state.z - fence.cz;
    const u = relX * fence.tx + relZ * fence.tz;
    if (Math.abs(u) > fence.halfWidth - 0.12) continue;

    const distN = relX * fence.nx + relZ * fence.nz;
    const absN = Math.abs(distN);
    if (absN < 0.06 || absN > fence.thickness * 0.5 + 0.85) continue;

    const sideSign: 1 | -1 = distN >= 0 ? 1 : -1;
    const facing = -(lookX * fence.nx * sideSign + lookZ * fence.nz * sideSign);
    if (facing < 0.3) continue;

    return {
      id: fence.id,
      kind: 'fence',
      fence,
      u: clamp(u, -(fence.halfWidth - 0.34), fence.halfWidth - 0.34),
      sideSign,
      dist: absN,
    };
  }

  return null;
}

function attachToPipe(
  state: PlayerSimState,
  pipe: ClimbPipeDef,
  nx: number,
  nz: number,
): void {
  const len = Math.hypot(nx, nz) || 1;
  const unx = nx / len;
  const unz = nz / len;
  const standoff = pipe.radius + 0.34;
  state.moveState = 'pipeClimbing';
  state.isGrounded = false;
  state.crouchToggled = false;
  state.exhaustedDrop = false;
  state.idleTime = 0;
  state.activeClimbId = pipe.id;
  state.activeClimbKind = pipe.kind;
  state.climbFacingNx = unx;
  state.climbFacingNz = unz;
  state.climbCycleDist = 0;
  state.climbReachClock = 0;
  state.climbSlideAccum = 0;
  state.x = pipe.x + unx * standoff;
  state.z = pipe.z + unz * standoff;
  state.y = clamp(state.y, pipe.bottomY, pipe.topY - 1.25);
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.peakFallSpeed = 0;
  state.fallPeakY = state.y;
  state.yaw = Math.atan2(unx, unz);
  state.cameraPitchImpulse += 0.035;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.15);
}

function attachToLadder(
  state: PlayerSimState,
  ladder: ClimbLadderDef,
  u: number,
  fromTop: boolean,
): void {
  state.moveState = 'ladderClimbing';
  state.isGrounded = false;
  state.crouchToggled = false;
  state.exhaustedDrop = false;
  state.idleTime = 0;
  state.activeClimbId = ladder.id;
  state.activeClimbKind = 'ladder';
  state.climbU = clamp(u, -ladder.width * 0.32, ladder.width * 0.32);
  state.climbFacingNx = ladder.nx;
  state.climbFacingNz = ladder.nz;
  state.climbCycleDist = 0;
  state.climbReachClock = 0;
  state.climbSlideAccum = 0;
  state.x = ladder.cx + ladder.tx * state.climbU + ladder.nx * 0.44;
  state.z = ladder.cz + ladder.tz * state.climbU + ladder.nz * 0.44;
  state.y = fromTop
    ? ladder.topY - 1.18
    : clamp(state.y, ladder.bottomY, ladder.topY - 1.15);
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.peakFallSpeed = 0;
  state.fallPeakY = state.y;
  state.yaw = Math.atan2(ladder.nx, ladder.nz);
  state.cameraPitchImpulse += 0.03;
}

function attachToFence(
  state: PlayerSimState,
  fence: ClimbFenceDef,
  u: number,
  sideSign: 1 | -1,
): void {
  const nSideX = fence.nx * sideSign;
  const nSideZ = fence.nz * sideSign;
  const maxU = Math.max(0.2, fence.halfWidth - 0.34);
  const fenceOffset = fence.thickness * 0.5 + 0.34;

  state.moveState = 'fenceClimbing';
  state.isGrounded = false;
  state.crouchToggled = false;
  state.exhaustedDrop = false;
  state.idleTime = 0;
  state.activeClimbId = fence.id;
  state.activeClimbKind = 'fence';
  state.climbU = clamp(u, -maxU, maxU);
  state.climbSideSign = sideSign;
  state.climbFacingNx = nSideX;
  state.climbFacingNz = nSideZ;
  state.climbCycleDist = 0;
  state.climbReachClock = 0;
  state.x = fence.cx + fence.tx * state.climbU + nSideX * fenceOffset;
  state.z = fence.cz + fence.tz * state.climbU + nSideZ * fenceOffset;
  state.y = clamp(state.y, fence.bottomY, fence.topY - 1.15);
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.peakFallSpeed = 0;
  state.fallPeakY = state.y;
  state.yaw = Math.atan2(nSideX, nSideZ);
  state.cameraPitchImpulse += 0.035;
  state.onElectrifiedFence = Boolean(fence.isElectrified);
  state.electricShockTimer = fence.isElectrified ? 0.04 : 0;
}

function exitClimbToAirborne(
  state: PlayerSimState,
  pushVx: number,
  pushVz: number,
  exhausted: boolean,
): void {
  state.moveState = 'airborne';
  state.isGrounded = false;
  state.activeClimbId = null;
  state.activeClimbKind = null;
  state.exhaustedDrop = exhausted;
  state.regrabCooldown = exhausted ? 0.55 : 0.25;
  state.vx = pushVx;
  state.vz = pushVz;
  state.vy = exhausted ? -1.8 : -0.4;
  state.peakFallSpeed = 0;
  state.fallPeakY = state.y;
}

function clampYawAround(yaw: number, targetYaw: number, maxOffset: number): number {
  let diff = yaw - targetYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return targetYaw + clamp(diff, -maxOffset, maxOffset);
}

