export type GameMode = 'title' | 'menu' | 'playing' | 'paused' | 'victory' | 'gameover';

export type PlayMode = 'campaign' | 'extraction' | 'training';

export type WorldId = 'main' | 'endless';

export type MovementState =
  | 'grounded'
  | 'airborne'
  | 'crouching'
  | 'sliding'
  | 'rolling'
  | 'diveRoll'
  | 'hanging'
  | 'ledgeCatch'
  | 'braceHang'
  | 'ledgeHop'
  | 'dropToHang'
  | 'mantling'
  | 'vaulting'
  | 'speedVault'
  | 'lazyVault'
  | 'kongVault'
  | 'pipeClimbing'
  | 'pipeSliding'
  | 'ladderClimbing'
  | 'ladderSliding'
  | 'fenceClimbing'
  | 'fenceSwingOver'
  | 'collapsed'
  | 'dead_splat'
  | 'getting_up';

export function isHangingMoveState(state: MovementState): boolean {
  return state === 'hanging' || state === 'braceHang' || state === 'ledgeCatch';
}

export function isVaultingMoveState(state: MovementState): boolean {
  return (
    state === 'vaulting' ||
    state === 'speedVault' ||
    state === 'lazyVault' ||
    state === 'kongVault'
  );
}

export function isRollingMoveState(state: MovementState): boolean {
  return state === 'rolling' || state === 'diveRoll';
}

export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';
export type LightingBudget = 'minimal' | 'balanced' | 'atmospheric';
export type Ps2FilterMode = 'off' | 'light' | 'full';
export type CloudQuality = 'low' | 'medium' | 'high';
export type OptimizationPreset =
  | 'ps2_atmospheric'
  | 'ps2_standard'
  | 'ps2_low'
  | 'oppo_a92'
  | 'custom';

export type TouchControlsMode = 'auto' | 'on' | 'off';

export type SurfaceMaterial =
  | 'concrete'
  | 'rust'
  | 'hazard'
  | 'darkIron'
  | 'plaster'
  | 'ledgeRail';

export interface OptimizationSettings {
  preset: OptimizationPreset;
  renderScale: number; // 0.35 to 1.0
  ps2Filter: Ps2FilterMode;
  cloudQuality: CloudQuality;
  shadowQuality: ShadowQuality;
  vertexJitter: number; // 0 to 1
  motionBlur: number; // 0 to 1
  screenShake: number; // 0 to 1
  drawDistance: number; // 40 to 100
  fogDensity: number; // 0.012 to 0.06
  lightingBudget: LightingBudget;
  fov: number; // 50 to 110 (default 60)
  mouseSensitivity: number; // 0.3 to 2.5
  touchControls: TouchControlsMode;
  timeOfDay: number; // 0 to 24 hours
  dayNightSpeed: number; // 0 = frozen, 1 = normal cycle
  masterVolume: number; // 0 to 1
  muted: boolean;
}

export interface TouchInputState {
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (forward positive)
  lookDeltaX: number;
  lookDeltaY: number;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  grabHeld: boolean;
  grabJustPressed: boolean;
  vaultJustPressed: boolean;
  crouchHeld: boolean;
  crouchJustPressed: boolean;
  rollJustPressed: boolean;
  joystickActive: boolean;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type BoxKind = 'solid' | 'vaultable' | 'overhang' | 'pillar';

export interface WorldBox {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  kind: BoxKind;
  materialKey: Exclude<SurfaceMaterial, 'ledgeRail'>;
}

export interface WorldSlope {
  id: string;
  x: number;
  w: number;
  startZ: number;
  endZ: number;
  startY: number;
  endY: number;
  thickness: number;
  materialKey: Exclude<SurfaceMaterial, 'ledgeRail'>;
}

export interface RuinProp {
  kind: 'tilted_slab' | 'bent_girder' | 'broken_truss' | 'rubble_mound';
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rx: number;
  ry: number;
  rz: number;
  materialKey: Exclude<SurfaceMaterial, 'ledgeRail'>;
}

export interface LedgeSurface {
  id: string;
  /** Outward unit normal in XZ plane (points away from the wall toward the player) */
  nx: number;
  nz: number;
  /** Tangent unit vector in XZ plane pointing to the player's RIGHT when facing the wall */
  tx: number;
  tz: number;
  /** World-space anchor point at center of ledge */
  cx: number;
  cz: number;
  /** Top Y elevation of the ledge lip */
  topY: number;
  /** Half-width along tangent T */
  halfWidth: number;
  /** Whether mantling up from this ledge is physically clear of overhead obstacles */
  canMantle: boolean;
  /** Depth inward onto the top platform for mantle completion */
  mantleDepth: number;
}

export type ClimbableKind = 'pipe' | 'utility_pole' | 'ladder' | 'fence';

export interface ClimbPipeDef {
  id: string;
  x: number;
  z: number;
  bottomY: number;
  topY: number;
  radius: number;
  kind: 'pipe' | 'utility_pole';
  isWallMounted?: boolean;
  mountNx?: number;
  mountNz?: number;
  topMantleTarget?: { x: number; y: number; z: number };
}

export interface ClimbLadderDef {
  id: string;
  cx: number;
  cz: number;
  nx: number;
  nz: number;
  tx: number;
  tz: number;
  bottomY: number;
  topY: number;
  width: number;
  rungSpacing: number;
  mantleDepth: number;
}

export interface ClimbFenceDef {
  id: string;
  cx: number;
  cz: number;
  nx: number;
  nz: number;
  tx: number;
  tz: number;
  halfWidth: number;
  bottomY: number;
  topY: number;
  thickness: number;
  /** Active shock hazard flag for electrified perimeter fences */
  isElectrified?: boolean;
}

export interface CheckpointDef {
  id: string;
  index: number;
  label: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface PortalDef {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  radius: number;
}

export interface PendulumDef {
  id: string;
  x: number;
  y: number;
  z: number;
  length: number;
  swingAxis: 'x' | 'z';
  amplitude: number;
  speed: number;
  phase: number;
}

export type EndlessChunkArchetype =
  | 'entry'
  | 'vault_run'
  | 'slide_ramp'
  | 'mantle_tower'
  | 'shimmy_span'
  | 'pendulum_gauntlet';

export interface EndlessChunk {
  index: number;
  archetype: EndlessChunkArchetype;
  startZ: number;
  endZ: number;
  spawnPoint: { x: number; y: number; z: number; yaw: number };
  blocks: WorldBox[];
  slopes: WorldSlope[];
  ledges: LedgeSurface[];
  pendulums: PendulumDef[];
}

export interface InputSnapshot {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  grabHeld: boolean;
  grabJustPressed: boolean;
  vaultJustPressed: boolean;
  crouchHeld?: boolean;
  crouchJustPressed?: boolean;
  rollJustPressed?: boolean;
  analogX?: number;
  analogY?: number;
}

export interface PhysicsEvents {
  jumped: boolean;
  ledgeJumped: boolean;
  landedImpact: number; // 0..1 normalized impact severity
  grabbedLedge: boolean;
  braceScraped: boolean;
  slippedExhausted: boolean;
  releasedLedge: boolean;
  mantled: boolean;
  mantleVariant: 'fast' | 'slow' | null;
  vaulted: boolean;
  vaultedVariant: 'speedVault' | 'lazyVault' | 'kongVault' | null;
  startedSlide: boolean;
  startedRoll: boolean;
  startedDiveRoll: boolean;
  startedSkid: boolean;
  startedLedgeHop: boolean;
  startedDropToHang: boolean;
  landedKind: 'none' | 'light' | 'hard';
  collapsedSplat: boolean;
  deadSplat: boolean;
  gotUp: boolean;
  footstepDist: number;
  shimmyDist: number;
  grabbedPipeKind: 'pipe' | 'utility_pole' | null;
  pipeReachStepKind: 'pipe' | 'utility_pole' | null;
  pipeSlideDist: number;
  pipeSlideKind: 'pipe' | 'utility_pole' | null;
  grabbedLadder: boolean;
  ladderStepDist: number;
  ladderSlideDist: number;
  grabbedFence: boolean;
  fenceStepDist: number;
  fenceSwingOver: boolean;
  electricShock: boolean;
  shockDamage: number;
  fellInAbyss: boolean;
}

export interface PlayerSimState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  moveState: MovementState;
  stamina: number;
  maxStamina: number;
  staminaRegenDelay: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  grabBufferTimer: number;
  rollBufferTimer: number;
  regrabCooldown: number;
  peakFallSpeed: number;
  fallPeakY: number;
  walkCycleDist: number;
  shimmyCycleDist: number;
  signedShimmyDist: number;
  shimmyDir: number;
  stridePhase: number;
  sprintBlend: number;
  idleTime: number;
  collapseTimer: number;
  exhaustedDrop: boolean;
  eyeHeight: number;
  crouchToggled: boolean;
  isGrounded: boolean;
  isSprinting: boolean;
  onSlopeSteepness: number; // 0 = flat, > 0 = sloped
  currentSurface: SurfaceMaterial;
  sprintAccelTimer: number;
  skidTimer: number;
  turnLean: number;
  prevYaw: number;
  jumpKind: 'run' | 'short';
  landingKind: 'none' | 'light' | 'hard';
  landingRecoveryTimer: number;
  landingRecoveryDuration: number;

  // Slide state (strictly momentum-gated & non-spammable)
  slideTimer: number;
  slideCooldown: number;
  slideDirX: number;
  slideDirZ: number;
  slideSpeed: number;

  // Timed parkour breakfall Roll / Dive Roll state
  rollTimer: number;
  rollDuration: number;
  rollCooldown: number;
  rollDirX: number;
  rollDirZ: number;
  rollSpeed: number;
  rollExitSpeed: number;
  diveClearBoxId: string | null;

  // Active ledge hang state
  activeLedgeId: string | null;
  mantleLedgeId: string | null;
  ledgeU: number; // Offset along ledge tangent
  ledgeCatchTimer: number;
  ledgeHopTargetId: string | null;
  ledgeHopTargetU: number;
  ledgeHopTimer: number;
  ledgeHopDuration: number;
  ledgeHopPhase: 'windup' | 'air';
  dropHangLedgeId: string | null;
  dropHangU: number;
  airGrabArmed: boolean; // True once ground jump button is released in air (prevents auto-grab)
  grabbedViaJump: boolean;
  grabReleaseGrace: number;

  // Active mantle / vault transition
  transitionTimer: number;
  transitionDuration: number;
  transitionStart: Vec3;
  transitionEnd: Vec3;
  preVaultSpeed: number;
  preCatchHorizSpeed: number;
  mantleVariant: 'fast' | 'slow';
  balanceCrouchTimer: number;
  vaultHandTarget: {
    x: number;
    y: number;
    z: number;
    side: -1 | 1;
    kind: 'speedVault' | 'lazyVault' | 'kongVault';
  } | null;

  // Camera dynamic feedback
  landingDip: number;
  landingDipVel: number;
  cameraRoll: number;
  cameraPitchImpulse: number;
  shakeTrauma: number;
  motionBlurImpulse: number;

  // Active climbing state (pipe / utility pole / ladder / chain-link fence)
  activeClimbId: string | null;
  activeClimbKind: ClimbableKind | null;
  climbU: number;
  climbSideSign: 1 | -1;
  climbFacingNx: number;
  climbFacingNz: number;
  climbCycleDist: number;
  climbReachClock: number;
  climbSlideAccum: number;
  climbSwingEnd: Vec3;

  // Electric fence shock hazard state
  onElectrifiedFence: boolean;
  electricShockTimer: number;
  electricShockPulse: number;

  // Stealth state & acoustic/visual exposure (for horror entities)
  isStealth: boolean;
  stealthNoise: number; // 0..1 normalized noise footprint
  stealthVisibility: number; // 0..1 silhouette/posture exposure
  crouchBlocked: boolean;

  // Contextual affordance flags (for clean HUD prompts)
  nearGrabbableLedgeId: string | null;
  nearVaultableBoxId: string | null;
  nearClimbableKind: ClimbableKind | null;
  nearClimbableId: string | null;
}

export interface HudSnapshot {
  mode: GameMode;
  world: WorldId;
  moveState: MovementState;
  stamina: number;
  maxStamina: number;
  vessels: number;
  maxVessels: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  checkpointLabel: string;
  elapsedSeconds: number;
  falls: number;
  endlessSequence: number;
  endlessDistance: number;
  endlessBestDistance: number;
  nearPortalPrompt: string | null;
  nearGrabPrompt: boolean;
  nearVaultPrompt: boolean;
  nearClimbPrompt: ClimbableKind | null;
  activeClimbKind: ClimbableKind | null;
  canMantlePrompt: boolean;
  canSlidePrompt: boolean;
  canRollPrompt: boolean;
  staminaLow: boolean;
  isGrounded: boolean;
  isSprinting: boolean;
  isStealth: boolean;
  stealthNoise: number;
  stealthBlockedPrompt: boolean;
  onElectrifiedFence: boolean;
  electricShockAlert: boolean;
  playMode?: PlayMode;
  extraction?: ExtractionHudSnapshot | null;
  training?: TrainingHudSnapshot | null;
  speed: number;
  weatherLabel: string;
  coldFactor: number;
}

export type LootRarity =
  | 'common'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic'
  | 'unknown';

export type ExtractionSpawnVariant = 'heli_drop' | 'truck_tailgate';
export type ExtractionEvacType = 'heli_flare' | 'road_truck';
export type ExtractionEndingOutcome =
  | 'freedom'
  | 'quota_short'
  | 'empty_hands'
  | 'nuke_whiteout'
  | 'eliminated';

export interface ExtractionBackpackItem {
  id: string;
  name: string;
  rarity: LootRarity;
  value: number;
  revealedValue?: number;
  weightKg: number;
  isUnknown: boolean;
}

export interface ExtractionHudSnapshot {
  timeLeftSeconds: number;
  nukeAlertText: string | null;
  quotaTarget: number;
  carriedValue: number;
  unknownCount: number;
  revealedTotal: number;
  slotsUsed: number;
  maxSlots: number;
  weightKg: number;
  maxWeightKg: number;
  spawnVariant: ExtractionSpawnVariant;
  evacType: ExtractionEvacType;
  evacZoneLabel: string;
  evacActive: boolean;
  evacProgress: number;
  nearLootPrompt: string | null;
  nearEvacPrompt: string | null;
  endingOutcome: ExtractionEndingOutcome | null;
  endingMessage: string | null;
  whiteoutAlpha: number;
  backpack: ExtractionBackpackItem[];
}

export type TrainingCourseId =
  | 'sprint_jump'
  | 'vault'
  | 'roll'
  | 'mantle_shimmy'
  | 'pipe'
  | 'ladder'
  | 'fence';

export type TrainingMedal = 'none' | 'bronze' | 'silver' | 'gold';

export interface TrainingHudSnapshot {
  courseId: TrainingCourseId;
  courseTitle: string;
  started: boolean;
  finished: boolean;
  timeSeconds: number;
  goldSec: number;
  silverSec: number;
  bronzeSec: number;
  earnedMedal: TrainingMedal;
  bestTimeSeconds: number | null;
}

