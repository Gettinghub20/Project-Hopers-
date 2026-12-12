import * as THREE from 'three';
import {
  CHECKPOINTS,
  CLIMB_FENCES,
  CLIMB_LADDERS,
  CLIMB_PIPES,
  LEDGE_SURFACES,
  PENDULUMS,
  PORTAL_TO_ENDLESS,
  PORTAL_TO_MAIN,
  STREET_LIGHTS,
  SUMMIT_GOAL_POS,
  WORLD_BOXES,
  WORLD_RUINS,
  WORLD_SLOPES,
} from './levelData';
import {
  applyItemLayerOverlay,
  computeGroundedArmLocomotion,
  type UpperBodyItemOverlay,
} from './armLayers';
import {
  buildHumanoidSkinnedRig,
  HumanoidAnimationController,
} from './humanoidRig';
import { applyFingerCurlToBones } from './eliasModel';
import {
  computeFingerCurlTarget,
  createSpring,
  LifeBehaviorDirector,
  stepSpring,
  stepSpringAngle,
  type IdleActionType,
  type SpringVar,
} from './lifeBehaviors';
import { getGroundHeightBelow } from './parkourPhysics';
import {
  createPs2HelicopterInstance,
  loadPs2HelicopterAsset,
  stepPs2HelicopterRotors,
  type Ps2HelicopterInstance,
} from './ps2HelicopterModel';
import {
  createSkyAndClouds,
  isRainBlockedByRoof,
  sampleOverheadRainFactor,
  type CycleAtmosphere,
  type RainPhase,
  type SkyWeatherOverrides,
  type WeatherState,
} from './skyAtmosphere';
import {
  RARITY_CONFIG,
  type EvacZoneDef,
  type WorldLootItem,
} from './extraction';
import type { TrainingCourseDef } from './trainingCourses';
import type { MaterialLibrary, Ps2ShaderUniforms } from './textures';
import {
  isHangingMoveState,
  isRollingMoveState,
  isVaultingMoveState,
  type ClimbFenceDef,
  ClimbLadderDef,
  ClimbPipeDef,
  CloudQuality,
  EndlessChunk,
  LedgeSurface,
  LightingBudget,
  MovementState,
  PortalDef,
  RuinProp,
  ShadowQuality,
  WorldBox,
  WorldId,
  WorldSlope,
} from './types';

export interface AnimatedPendulum {
  group: THREE.Group;
  axis: 'x' | 'z';
  amplitude: number;
  speed: number;
  phase: number;
}

export interface CheckpointVisual {
  index: number;
  beaconCore: THREE.Mesh;
  beaconMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight | null;
  activated: boolean;
}

export interface StreetLightVisual {
  x: number;
  z: number;
  pointLight: THREE.PointLight;
  bulbMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshBasicMaterial;
}

export interface PortalVisual {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  coreDisc: THREE.Mesh;
}

export interface AtmosphereUpdateResult {
  atmo: CycleAtmosphere;
  weather: WeatherState;
  flashlightClick: 'on' | 'off' | null;
  flashlightActualOn: boolean;
}

export interface BodyAnimationOutput {
  coughTriggered: boolean;
  sniffleTriggered: boolean;
  activeBehavior: IdleActionType;
  puffStrength: number;
  camReactionPitch: number;
  camReactionRoll: number;
  camReactionYaw: number;
  camReactionY: number;
}

export const MENU_ROOFTOP_ORIGIN = { x: -34.0, y: 24.0, z: 24.0 } as const;

export interface SceneLightingOverride {
  sunIntensity?: number;
  sunColor?: string;
  sunAzimuth?: number;
  sunElevation?: number;
  rimIntensity?: number;
  rimColor?: string;
  rimAzimuth?: number;
  hemiIntensity?: number;
}

export interface WorldHandles {
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  accentLights: THREE.PointLight[];
  checkpointVisuals: CheckpointVisual[];
  pendulums: AnimatedPendulum[];
  summitHaloOuter: THREE.Mesh;
  summitHaloInner: THREE.Mesh;
  summitEyeCore: THREE.Mesh;
  portalToEndless: PortalVisual;
  portalToMain: PortalVisual;
  handsRig: THREE.Group;
  flashlightRig: THREE.Group;
  bodyRig: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftHandSocket: THREE.Object3D;
  rightHandSocket: THREE.Object3D;
  setActiveWorld: (worldId: WorldId) => void;
  syncEndlessChunks: (chunks: EndlessChunk[]) => void;
  getActivePendulums: (worldId: WorldId) => AnimatedPendulum[];
  setCutsceneMode: (inCutscene: boolean) => void;
  setSceneLightingOverride: (override: SceneLightingOverride | null) => void;
  resetLifeBehaviors: () => void;
  updateAtmosphere: (
    dt: number,
    elapsed: number,
    timeOfDayHours: number,
    playerX: number,
    playerZ: number,
    lightingBudget: LightingBudget,
    isPlaying: boolean,
    forcedWeather?: RainPhase | null,
    cloudQuality?: CloudQuality,
    weatherOverrides?: SkyWeatherOverrides,
  ) => AtmosphereUpdateResult;
  updateParticles: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    weather?: WeatherState,
    coldFactor?: number,
    puffStrength?: number,
    playerYaw?: number,
    playerPitch?: number,
    eyeHeight?: number,
  ) => void;
  spawnBurst: (x: number, y: number, z: number, count: number) => void;
  updateShadowFocus: (x: number, y: number, z: number) => void;
  applyLightingAndShadows: (
    shadowQuality: ShadowQuality,
    lightingBudget: LightingBudget,
    isSoftwareGl: boolean,
  ) => void;
  updateBodyAnimation: (params: {
    moveState: MovementState;
    px: number;
    py: number;
    pz: number;
    yaw: number;
    pitch: number;
    eyeHeight: number;
    stridePhase: number;
    sprintBlend: number;
    horizSpeed: number;
    vy?: number;
    shimmyDist: number;
    climbDist?: number;
    idleTime: number;
    transitionProgress: number;
    rollProgress?: number;
    staminaRatio: number;
    nearGrab: boolean;
    coldFactor?: number;
    rainIntensity?: number;
    turnLean?: number;
    skidTimer?: number;
    landingRecoveryTimer?: number;
    landingKind?: 'none' | 'light' | 'hard';
    jumpKind?: 'run' | 'short';
    mantleVariant?: 'fast' | 'slow';
    balanceCrouchTimer?: number;
    ledgeAnchor?: { x: number; y: number; z: number; yaw: number } | null;
    vaultHandTarget?: {
      x: number;
      y: number;
      z: number;
      side: -1 | 1;
      kind: 'speedVault' | 'lazyVault' | 'kongVault';
    } | null;
    itemOverlay?: UpperBodyItemOverlay | null;
    dt: number;
  }) => BodyAnimationOutput;
  reloadCharacterClips: () => void;
  syncExtractionVisuals: (
    loot: ReadonlyArray<WorldLootItem> | null,
    evacZone: EvacZoneDef | null,
    showTruckSpawn: boolean,
    time: number,
  ) => void;
  syncTrainingGates: (
    course: TrainingCourseDef | null,
    started: boolean,
    finished: boolean,
    time: number,
  ) => void;
  dispose: () => void;
}

interface DustParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  isBurst: boolean;
}

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
  len: number;
}

interface PuddleSplash {
  x: number;
  z: number;
  life: number;
  maxLife: number;
}

interface BreathVaporPuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
  active: boolean;
}

/**
 * Exact 2-link analytical arm IK helper matching the sculpted arm segments:
 * upper arm = 0.22 m, shoulder-to-palm = 0.308 m (0.22^2 + 0.308^2 = 0.143264, 2*0.22 = 0.44).
 * (dx = forward -Z, dy = up +Y relative to shoulder socket).
 */
export function armIK(dx: number, dy: number): { sh: number; el: number } {
  const r = THREE.MathUtils.clamp(Math.hypot(dx, dy), 0.18, 0.525);
  const l2 = 0.308;
  const c = THREE.MathUtils.clamp((0.143264 - r * r) / (0.44 * l2), -1, 1);
  const a = Math.acos(c);
  const b = Math.asin(THREE.MathUtils.clamp((l2 * Math.sin(a)) / r, -1, 1));
  return { sh: Math.atan2(dy, dx) - b, el: Math.PI - a };
}

export const HANG_ARM = armIK(0.19, 0.484);

const _dummyObj = new THREE.Object3D();
const _lShWorld = new THREE.Vector3();
const _rShWorld = new THREE.Vector3();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();

export function buildHorrorWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  materials: MaterialLibrary,
  ps2Uniforms: Ps2ShaderUniforms,
  _isSoftwareGl: boolean,
  initialForcedWeather: RainPhase | null = null,
): WorldHandles {
  const disposables: { dispose: () => void }[] = [];

  const skyAndClouds = createSkyAndClouds(scene, initialForcedWeather);
  disposables.push(skyAndClouds);

  scene.background = new THREE.Color(0x0b0e14);
  scene.fog = new THREE.FogExp2(0x0b0e14, 0.022);

  const hemiLight = new THREE.HemisphereLight(0x88a4c0, 0x22262f, 1.55);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xf3f5f8, 2.25);
  keyLight.position.set(-14, 34, 18);
  keyLight.target.position.set(0, 0, 0);
  scene.add(keyLight.target);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x589cff, 0);
  rimLight.position.set(16, 10, 14);
  rimLight.target.position.set(0, 0, 0);
  rimLight.visible = false;
  scene.add(rimLight.target);
  scene.add(rimLight);

  let lightingOverride: SceneLightingOverride | null = null;
  let currentRimAzimuthRad = THREE.MathUtils.degToRad(35);

  const shadowHalfExtent = 30;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 105;
  keyLight.shadow.camera.left = -shadowHalfExtent;
  keyLight.shadow.camera.right = shadowHalfExtent;
  keyLight.shadow.camera.top = shadowHalfExtent;
  keyLight.shadow.camera.bottom = -shadowHalfExtent;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.04;

  // === WORLD ROOT GROUPS FOR MAIN COURTYARD vs ENDLESS TRIAL ===
  const mainGroup = new THREE.Group();
  const endlessGroup = new THREE.Group();
  endlessGroup.visible = false;
  scene.add(mainGroup, endlessGroup);

  const endlessChunksGroup = new THREE.Group();
  endlessGroup.add(endlessChunksGroup);

  // Shared level primitive geometries
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const slabBoxGeo = new THREE.BoxGeometry(1, 1, 1, 3, 1, 3);
  const arenaFloorGeo = new THREE.BoxGeometry(1, 1, 1, 12, 1, 12);
  const arenaUv = arenaFloorGeo.attributes.uv;
  for (let i = 0; i < arenaUv.count; i++) {
    arenaUv.setXY(i, arenaUv.getX(i) * 12, arenaUv.getY(i) * 12);
  }
  const railGeo = new THREE.BoxGeometry(1, 0.08, 0.14);
  const bracketGeo = new THREE.BoxGeometry(0.14, 0.24, 0.18);
  const chainLinkGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 6);
  const weightGeo = new THREE.CylinderGeometry(0.52, 0.42, 1.35, 6);
  const flangeGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.25, 6);
  const rubbleRockGeo = new THREE.DodecahedronGeometry(0.55, 0);
  const rebarGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.35, 5);
  disposables.push(
    boxGeo,
    slabBoxGeo,
    arenaFloorGeo,
    railGeo,
    bracketGeo,
    chainLinkGeo,
    weightGeo,
    flangeGeo,
    rubbleRockGeo,
    rebarGeo,
  );

  const populateBlock = (
    parent: THREE.Group,
    box: WorldBox,
  ) => {
    const mat = materials[box.materialKey];
    const geo =
      box.id === 'arena_floor'
        ? arenaFloorGeo
        : box.kind === 'solid'
          ? slabBoxGeo
          : boxGeo;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(box.x, box.y, box.z);
    mesh.scale.set(box.w, box.h, box.d);
    mesh.castShadow = box.id !== 'arena_floor';
    mesh.receiveShadow = true;
    parent.add(mesh);

    if (box.kind === 'vaultable') {
      const cap = new THREE.Mesh(boxGeo, materials.ledgeRail);
      cap.position.set(box.x, box.y + box.h * 0.5 + 0.025, box.z);
      cap.scale.set(box.w + 0.04, 0.05, box.d + 0.04);
      cap.castShadow = false;
      cap.receiveShadow = true;
      parent.add(cap);
    } else if (box.id !== 'arena_floor' && box.kind === 'solid' && box.h <= 2.5) {
      const coping = new THREE.Mesh(boxGeo, materials.darkIron);
      coping.position.set(box.x, box.y + box.h * 0.5 - 0.22, box.z);
      coping.scale.set(box.w + 0.04, 0.16, box.d + 0.04);
      coping.castShadow = false;
      coping.receiveShadow = true;
      parent.add(coping);
    }
  };

  const populateSlope = (
    parent: THREE.Group,
    slope: WorldSlope,
    geoList: { dispose: () => void }[],
  ) => {
    const slopeGeo = buildSlopeGeometry(slope);
    geoList.push(slopeGeo);
    const slopeMesh = new THREE.Mesh(slopeGeo, materials[slope.materialKey]);
    slopeMesh.castShadow = true;
    slopeMesh.receiveShadow = true;
    parent.add(slopeMesh);

    const spanZ = slope.endZ - slope.startZ;
    const dy = slope.endY - slope.startY;
    const length = Math.hypot(spanZ, dy);
    const curbRotX = Math.atan(-dy / spanZ);
    const midY = (slope.startY + slope.endY) * 0.5;
    const midZ = (slope.startZ + slope.endZ) * 0.5;
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(boxGeo, materials.darkIron);
      curb.position.set(
        slope.x + side * (slope.w * 0.5 + 0.12),
        midY + 0.14,
        midZ,
      );
      curb.scale.set(0.24, 0.34, length);
      curb.rotation.x = curbRotX;
      curb.castShadow = true;
      curb.receiveShadow = true;
      parent.add(curb);
    }
  };

  const populateLedge = (parent: THREE.Group, ledge: LedgeSurface) => {
    const group = new THREE.Group();
    group.position.set(ledge.cx, ledge.topY - 0.03, ledge.cz);
    group.rotation.y = Math.atan2(ledge.nx, ledge.nz);

    const rail = new THREE.Mesh(railGeo, materials.ledgeRail);
    rail.scale.set(ledge.halfWidth * 2, 1, 1);
    rail.position.set(0, 0, 0.08);
    rail.castShadow = false;
    rail.receiveShadow = true;
    group.add(rail);

    const bracketCount = Math.max(2, Math.floor(ledge.halfWidth));
    for (let i = 0; i <= bracketCount; i++) {
      const t = (i / bracketCount) * 2 - 1;
      const b = new THREE.Mesh(bracketGeo, materials.darkIron);
      b.position.set(t * (ledge.halfWidth - 0.2), -0.1, 0.07);
      group.add(b);
    }
    parent.add(group);
  };

  const buildPendulumVisual = (
    parent: THREE.Group,
    p: {
      x: number;
      y: number;
      z: number;
      length: number;
      swingAxis: 'x' | 'z';
      amplitude: number;
      speed: number;
      phase: number;
    },
  ): AnimatedPendulum => {
    const pGroup = new THREE.Group();
    pGroup.position.set(p.x, p.y, p.z);

    const anchor = new THREE.Mesh(flangeGeo, materials.darkIron);
    pGroup.add(anchor);

    const rod = new THREE.Mesh(chainLinkGeo, materials.rust);
    rod.scale.set(1, p.length, 1);
    rod.position.set(0, -p.length * 0.5, 0);
    pGroup.add(rod);

    const weight = new THREE.Mesh(weightGeo, materials.darkIron);
    weight.position.set(0, -p.length, 0);
    pGroup.add(weight);

    const collar = new THREE.Mesh(flangeGeo, materials.hazard);
    collar.position.set(0, -p.length + 0.55, 0);
    pGroup.add(collar);

    parent.add(pGroup);
    return {
      group: pGroup,
      axis: p.swingAxis,
      amplitude: p.amplitude,
      speed: p.speed,
      phase: p.phase,
    };
  };

  // === POPULATE MAIN COURTYARD & OUTER RUIN DISTRICTS ===
  for (const box of WORLD_BOXES) {
    populateBlock(mainGroup, box);
  }
  // Exposed rebar & crumbled concrete lip on drop_broken_wall (x=3.95, y=15.0..16.3, z=12.45)
  {
    const brokenWallDetail = new THREE.Group();
    brokenWallDetail.position.set(3.95, 16.3, 12.45);
    const rebarOffsets: ReadonlyArray<[number, number, number, number, number]> = [
      [-0.22, 0.14, -0.24, 0.12, 0.18],
      [-0.24, 0.19, 0.04, -0.15, 0.22],
      [-0.18, 0.12, 0.28, 0.08, 0.14],
      [0.06, 0.16, -0.14, -0.1, -0.16],
      [0.14, 0.1, 0.2, 0.14, -0.12],
    ];
    for (const [rx, ry, rz, rotX, rotZ] of rebarOffsets) {
      const bar = new THREE.Mesh(rebarGeo, materials.rust);
      bar.scale.set(0.025, 0.36, 0.025);
      bar.position.set(rx, ry, rz);
      bar.rotation.set(rotX, 0, rotZ);
      brokenWallDetail.add(bar);
    }
    const slabOffsets: ReadonlyArray<[number, number, number, number, number, number]> = [
      [-0.18, 0.015, -0.18, 0.34, 0.07, 0.30],
      [0.12, 0.01, 0.14, 0.38, 0.06, 0.34],
      [-0.28, -1.25, 0.42, 0.24, 0.09, 0.20],
    ];
    for (const [cx, cy, cz, sx, sy, sz] of slabOffsets) {
      const chunk = new THREE.Mesh(rubbleRockGeo, materials.darkIron);
      chunk.scale.set(sx, sy, sz);
      chunk.position.set(cx, cy, cz);
      chunk.rotation.set(0.18, cx * 2.1, -0.14);
      brokenWallDetail.add(chunk);
    }
    mainGroup.add(brokenWallDetail);
  }
  for (const slope of WORLD_SLOPES) {
    populateSlope(mainGroup, slope, disposables);
  }
  for (const ledge of LEDGE_SURFACES) {
    populateLedge(mainGroup, ledge);
  }
  for (const ruin of WORLD_RUINS) {
    buildRuinProp(mainGroup, ruin, materials, boxGeo, rubbleRockGeo, rebarGeo, disposables);
  }

  // === CLIMBABLE DRAINPIPES, UTILITY ELECTRIC POLES, LADDERS & CHAIN-LINK FENCES ===
  buildClimbablesGeometry(
    mainGroup,
    CLIMB_PIPES,
    CLIMB_LADDERS,
    CLIMB_FENCES,
    materials,
    disposables,
  );

  // === -15M ASPHALT STREET CORRIDOR & DERELICT VEHICLES BENEATH DROP PLATFORM ===
  const streetVisuals = buildLitStreetCorridor(materials, disposables);
  mainGroup.add(streetVisuals.group);

  // === SURREAL ABYSSAL MONOLITHS (strictly outside main courtyard perimeter) ===
  const distantMonoliths: [number, number, number, number, number, number][] = [
    [-76, -6, -18, 9, 52, 9],
    [76, -4, -14, 10, 56, 9],
    [-74, -2, -78, 10, 62, 10],
    [76, 0, -78, 11, 64, 10],
    [-22, -10, -118, 14, 68, 10],
    [28, -8, -118, 12, 62, 10],
    [-72, -14, 34, 9, 46, 9],
    [72, -14, 34, 9, 46, 9],
  ];

  const monolithShaftGeo = new THREE.CylinderGeometry(0.42, 0.56, 1, 8);
  const monolithCollarGeo = new THREE.CylinderGeometry(0.62, 0.58, 1.4, 8);
  const monolithCrownGeo = new THREE.ConeGeometry(0.4, 3.2, 6);
  disposables.push(monolithShaftGeo, monolithCollarGeo, monolithCrownGeo);

  for (const [x, y, z, w, h, d] of distantMonoliths) {
    const mGroup = new THREE.Group();
    mGroup.position.set(x, y, z);

    const shaft = new THREE.Mesh(monolithShaftGeo, materials.darkIron);
    shaft.scale.set(w, h, d);
    mGroup.add(shaft);

    const collar = new THREE.Mesh(monolithCollarGeo, materials.rust);
    collar.position.set(0, h * 0.28, 0);
    collar.scale.set(w * 0.96, 1.2, d * 0.96);
    mGroup.add(collar);

    const crown = new THREE.Mesh(monolithCrownGeo, materials.concrete);
    crown.position.set(0, h * 0.5 + 1.5, 0);
    crown.scale.set(w * 0.85, 1.0, d * 0.85);
    mGroup.add(crown);

    mainGroup.add(mGroup);
  }

  // === FRAMING INDUSTRIAL ARCHWAYS ===
  const coneGeo = new THREE.CylinderGeometry(0.35, 2.5, 4.1, 8, 1, true);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0x8eaac7,
    transparent: true,
    opacity: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(coneGeo, coneMat);

  const archSpecs: { x: number; y: number; z: number; rotY: number; span: number }[] = [
    { x: 0, y: 0.0, z: -18.5, rotY: 0, span: 7.4 },
    { x: 13.0, y: 0.0, z: -10.2, rotY: 0, span: 6.4 },
  ];
  for (const spec of archSpecs) {
    const arch = buildIndustrialArch(materials, spec.span, disposables);
    arch.position.set(spec.x, spec.y, spec.z);
    arch.rotation.y = spec.rotY;
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(0, 2.05, 0);
    arch.add(cone);
    mainGroup.add(arch);
  }

  // === CHECKPOINT / STATION LANTERN BEACONS ===
  const checkpointVisuals: CheckpointVisual[] = [];
  const accentLights: THREE.PointLight[] = [];

  for (const cp of CHECKPOINTS) {
    const beacon = buildCheckpointBeacon(cp.index === 0, materials, disposables);
    const sideOffset = cp.index === 0 ? { dx: -5.2, dz: 3.4 } : { dx: -2.5, dz: -1.8 };
    beacon.group.position.set(cp.x + sideOffset.dx, cp.y, cp.z + sideOffset.dz);
    mainGroup.add(beacon.group);

    const ptLight = new THREE.PointLight(
      cp.index === 0 ? 0xe08d38 : 0x678891,
      cp.index === 0 ? 10.5 : 7.0,
      28,
      1.3,
    );
    ptLight.position.set(cp.x + sideOffset.dx, cp.y + 3.2, cp.z + sideOffset.dz);
    mainGroup.add(ptLight);
    accentLights.push(ptLight);

    checkpointVisuals.push({
      index: cp.index,
      beaconCore: beacon.core,
      beaconMat: beacon.coreMat,
      light: ptLight,
      activated: cp.index === 0,
    });
  }

  const shimmyLight = new THREE.PointLight(0x7694ad, 7.5, 28, 1.3);
  shimmyLight.position.set(13.0, 5.5, -14.0);
  mainGroup.add(shimmyLight);
  accentLights.push(shimmyLight);

  // === INDUSTRIAL PS2 STREET LIGHTS (10 total across Courtyard + Districts) ===
  const streetLights: StreetLightVisual[] = [];
  for (const sl of STREET_LIGHTS) {
    const built = buildStreetLightPole(materials, disposables);
    built.group.position.set(sl.x, 0.0, sl.z);
    built.group.rotation.y = sl.yaw;
    mainGroup.add(built.group);

    const bulbX = sl.x + Math.sin(sl.yaw) * 1.35;
    const bulbZ = sl.z + Math.cos(sl.yaw) * 1.35;
    const pt = new THREE.PointLight(0xffb45c, 0, 36, 1.2);
    pt.position.set(bulbX, 5.2, bulbZ);
    mainGroup.add(pt);

    streetLights.push({
      x: bulbX,
      z: bulbZ,
      pointLight: pt,
      bulbMat: built.bulbMat,
      glowMat: built.glowMat,
    });
  }

  // === PORTALS (MAIN <-> ENDLESS PARKOUR TRIAL) ===
  const portalToEndless = buildPortalArch(PORTAL_TO_ENDLESS, 0x4cc9a6, materials, disposables);
  mainGroup.add(portalToEndless.group);

  const portalToMain = buildPortalArch(PORTAL_TO_MAIN, 0xe89c48, materials, disposables);
  endlessGroup.add(portalToMain.group);

  // === MAIN PENDULUMS & ENDLESS CHUNK MANAGER ===
  const pendulums: AnimatedPendulum[] = PENDULUMS.map((p) =>
    buildPendulumVisual(mainGroup, p),
  );

  let endlessPendulums: AnimatedPendulum[] = [];
  const activeChunkGroups = new Map<
    number,
    {
      group: THREE.Group;
      slopeGeos: THREE.BufferGeometry[];
      pendulums: AnimatedPendulum[];
    }
  >();

  const syncEndlessChunks = (chunks: EndlessChunk[]) => {
    const wanted = new Set(chunks.map((c) => c.index));
    for (const [idx, entry] of activeChunkGroups.entries()) {
      if (!wanted.has(idx)) {
        endlessChunksGroup.remove(entry.group);
        entry.slopeGeos.forEach((g) => g.dispose());
        activeChunkGroups.delete(idx);
      }
    }
    for (const chunk of chunks) {
      if (activeChunkGroups.has(chunk.index)) continue;
      const cGroup = new THREE.Group();
      const slopeGeos: THREE.BufferGeometry[] = [];
      const cPendulums: AnimatedPendulum[] = [];
      for (const box of chunk.blocks) populateBlock(cGroup, box);
      for (const slope of chunk.slopes) populateSlope(cGroup, slope, slopeGeos);
      for (const ledge of chunk.ledges) populateLedge(cGroup, ledge);
      for (const p of chunk.pendulums) cPendulums.push(buildPendulumVisual(cGroup, p));
      endlessChunksGroup.add(cGroup);
      activeChunkGroups.set(chunk.index, {
        group: cGroup,
        slopeGeos,
        pendulums: cPendulums,
      });
    }
    endlessPendulums = [];
    for (const entry of activeChunkGroups.values()) {
      endlessPendulums.push(...entry.pendulums);
    }
  };

  // === SUMMIT ESCAPE SHRINE ===
  const shrine = buildSummitShrine(materials, disposables);
  shrine.group.position.set(SUMMIT_GOAL_POS.x, SUMMIT_GOAL_POS.y, SUMMIT_GOAL_POS.z);
  mainGroup.add(shrine.group);

  const summitLight = new THREE.PointLight(0xe6953a, 14, 24, 1.5);
  summitLight.position.set(SUMMIT_GOAL_POS.x, SUMMIT_GOAL_POS.y + 3.0, SUMMIT_GOAL_POS.z);
  mainGroup.add(summitLight);
  accentLights.push(summitLight);

  // === DROP-ZONE AFTERMATH (TOSSED RUNNER PACK + TACTICAL AMBER CHEM-FLARES) & PATROL CHOPPER ===
  const dropZoneProps = buildDropZoneCampaignProps(disposables);
  mainGroup.add(dropZoneProps.group);

  const patrolChopper = buildDistantPatrolChopper(disposables);
  mainGroup.add(patrolChopper.group);

  const menuRooftopLandmark = buildMenuRooftopLandmark(
    mainGroup,
    materials,
    disposables,
  );

  // === LEFT-CHEST TACTICAL NIGHT FLASHLIGHT ===
  const chestFlashlight = buildChestFlashlight(disposables);

  // === SCULPTED PS2 ARTICULATED FIRST-PERSON ARMS + 21-BONE SKINNED BODY RIG ===
  const arms = buildArticulatedArms(disposables);
  const bodyRigHandles = buildHumanoidSkinnedRig({
    variant: 'elias',
    firstPerson: true,
  });
  bodyRigHandles.setArmsHidden(true);
  const bodyAnim = new HumanoidAnimationController(bodyRigHandles);
  disposables.push(bodyRigHandles);
  scene.add(bodyRigHandles.root);
  scene.add(arms.handsRig);

  // === POOLED ASH / DUST + RAIN STREAKS + PUDDLE SPLASHES + COLD BREATH VAPOR ===
  const MAX_PARTICLES = 180;
  const particleGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
  const particleMat = new THREE.MeshBasicMaterial({
    color: 0xb8b2a6,
    transparent: true,
    opacity: 0.55,
  });
  disposables.push(particleGeo, particleMat);

  const instancedParticles = new THREE.InstancedMesh(
    particleGeo,
    particleMat,
    MAX_PARTICLES,
  );
  instancedParticles.frustumCulled = false;
  scene.add(instancedParticles);

  const particles: DustParticle[] = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const isAmbient = i < 110;
    particles.push({
      x: (Math.random() - 0.5) * 32,
      y: Math.random() * 14,
      z: (Math.random() - 0.5) * 65 - 20,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.35 - Math.random() * 0.45,
      vz: (Math.random() - 0.5) * 0.25,
      life: Math.random() * 5,
      maxLife: 5,
      scale: isAmbient ? 0.6 + Math.random() * 0.8 : 0,
      isBurst: !isAmbient,
    });
  }
  let burstCursor = 110;
  let activeParticleCap = MAX_PARTICLES;

  // Volumetric Rain Streaks
  const MAX_RAIN_DROPS = 240;
  const rainGeo = new THREE.BoxGeometry(0.015, 0.72, 0.015);
  const rainMat = new THREE.MeshBasicMaterial({
    color: 0x9eb8ce,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  disposables.push(rainGeo, rainMat);
  const instancedRain = new THREE.InstancedMesh(rainGeo, rainMat, MAX_RAIN_DROPS);
  instancedRain.frustumCulled = false;
  instancedRain.visible = false;
  scene.add(instancedRain);

  const rainDrops: RainDrop[] = [];
  for (let i = 0; i < MAX_RAIN_DROPS; i++) {
    rainDrops.push({
      x: (Math.random() - 0.5) * 24,
      y: Math.random() * 14,
      z: (Math.random() - 0.5) * 24,
      speed: 14.5 + Math.random() * 6.5,
      len: 0.8 + Math.random() * 0.65,
    });
  }

  // Puddle Splash Ripples
  const MAX_SPLASHES = 60;
  const splashGeo = new THREE.RingGeometry(0.04, 0.11, 8);
  splashGeo.rotateX(-Math.PI / 2);
  const splashMat = new THREE.MeshBasicMaterial({
    color: 0xaac4d6,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(splashGeo, splashMat);
  const instancedSplashes = new THREE.InstancedMesh(splashGeo, splashMat, MAX_SPLASHES);
  instancedSplashes.frustumCulled = false;
  instancedSplashes.visible = false;
  scene.add(instancedSplashes);

  const splashes: PuddleSplash[] = [];
  for (let i = 0; i < MAX_SPLASHES; i++) {
    splashes.push({
      x: (Math.random() - 0.5) * 18,
      z: (Math.random() - 0.5) * 18,
      life: Math.random() * 0.45,
      maxLife: 0.45,
    });
  }

  // 5:00 AM Cold Breath Vapor Sprite Pool
  const breathTex = createBreathMistTexture();
  disposables.push(breathTex);
  const breathGroup = new THREE.Group();
  scene.add(breathGroup);
  const MAX_BREATH_PUFFS = 28;
  const breathPuffs: BreathVaporPuff[] = [];
  for (let i = 0; i < MAX_BREATH_PUFFS; i++) {
    const mat = new THREE.SpriteMaterial({
      map: breathTex,
      color: 0xdbe6f2,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    disposables.push(mat);
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    breathGroup.add(sprite);
    breathPuffs.push({
      sprite,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1.0,
      baseScale: 0.16,
      active: false,
    });
  }
  let breathCursor = 0;
  let breathSpawnCooldown = 0;

  const spawnBurst = (x: number, y: number, z: number, count: number) => {
    const n = Math.min(count, 24);
    for (let i = 0; i < n; i++) {
      const p = particles[burstCursor];
      burstCursor = 110 + ((burstCursor - 110 + 1) % (MAX_PARTICLES - 110));
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + 0.08;
      p.z = z + (Math.random() - 0.5) * 0.4;
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.1 + Math.random() * 2.4;
      p.vx = Math.cos(ang) * spd;
      p.vy = 0.8 + Math.random() * 1.8;
      p.vz = Math.sin(ang) * spd;
      p.life = 0.55;
      p.maxLife = 0.55;
      p.scale = 1.2 + Math.random() * 0.9;
      p.isBurst = true;
    }
  };

  const updateParticles: WorldHandles['updateParticles'] = (
    dt,
    elapsed,
    playerPos,
    weather,
    coldFactor = 0,
    puffStrength = 0,
    playerYaw = 0,
    playerPitch = 0,
    eyeHeight = 1.58,
  ) => {
    // 1. Dust / ash + impact bursts
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (i >= activeParticleCap) {
        _dummyObj.position.set(0, -100, 0);
        _dummyObj.scale.setScalar(0);
        _dummyObj.updateMatrix();
        instancedParticles.setMatrixAt(i, _dummyObj.matrix);
        continue;
      }

      if (!p.isBurst) {
        p.x += (p.vx + Math.sin(elapsed * 0.6 + i) * 0.15) * dt;
        p.y += p.vy * dt;
        p.z += (p.vz + Math.cos(elapsed * 0.5 + i) * 0.15) * dt;

        if (
          p.y < playerPos.y - 6 ||
          Math.abs(p.x - playerPos.x) > 18 ||
          Math.abs(p.z - playerPos.z) > 22
        ) {
          p.x = playerPos.x + (Math.random() - 0.5) * 28;
          p.y = playerPos.y + 4 + Math.random() * 8;
          p.z = playerPos.z + (Math.random() - 0.5) * 28;
        }
        _dummyObj.position.set(p.x, p.y, p.z);
        _dummyObj.rotation.set(elapsed * 0.4 + i, elapsed * 0.3, 0);
        _dummyObj.scale.setScalar(p.scale);
      } else {
        if (p.life > 0) {
          p.life -= dt;
          p.vy -= 5.5 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          const s = Math.max(0, (p.life / p.maxLife) * p.scale);
          _dummyObj.position.set(p.x, p.y, p.z);
          _dummyObj.rotation.set(p.life * 4, p.life * 3, 0);
          _dummyObj.scale.setScalar(s);
        } else {
          _dummyObj.position.set(0, -100, 0);
          _dummyObj.scale.setScalar(0);
        }
      }
      _dummyObj.updateMatrix();
      instancedParticles.setMatrixAt(i, _dummyObj.matrix);
    }
    instancedParticles.instanceMatrix.needsUpdate = true;

    // 2. Volumetric Rain Streaks & Puddle Splashes (gated by overhead 3D cloud density)
    const rainInt = weather ? weather.rainIntensity : 0;
    const isRaining = Boolean(weather && rainInt > 0.04 && weather.cloudFullness > 0.02);
    instancedRain.visible = isRaining;
    instancedSplashes.visible = isRaining;

    if (isRaining && weather) {
      const windTiltZ = THREE.MathUtils.clamp(weather.windZ * 0.08, -0.35, 0.35);
      const windTiltX = THREE.MathUtils.clamp(-weather.windX * 0.08, -0.35, 0.35);
      rainMat.opacity = 0.14 + rainInt * 0.28;
      splashMat.opacity = 0.18 + rainInt * 0.32;
      const rainBudgetScale =
        activeParticleCap <= 36 ? 0.55 : activeParticleCap <= 120 ? 0.8 : 1.0;
      const activeDrops = Math.floor(
        MAX_RAIN_DROPS * Math.min(1, rainInt * 1.15) * rainBudgetScale,
      );

      for (let i = 0; i < MAX_RAIN_DROPS; i++) {
        if (i >= activeDrops) {
          _dummyObj.position.set(0, -100, 0);
          _dummyObj.scale.setScalar(0);
          _dummyObj.updateMatrix();
          instancedRain.setMatrixAt(i, _dummyObj.matrix);
          continue;
        }
        const rd = rainDrops[i];
        rd.x += weather.windX * 0.85 * dt;
        rd.z += weather.windZ * 0.85 * dt;
        rd.y -= rd.speed * dt;
        if (rd.y < playerPos.y - 2.0) {
          rd.x = playerPos.x + (Math.random() - 0.5) * 24;
          rd.z = playerPos.z + (Math.random() - 0.5) * 24;
          rd.y = playerPos.y + 11.5 + Math.random() * 5.5;
        }
        const localRain = sampleOverheadRainFactor(rd.x, rd.z, weather, elapsed);
        const roofBlocked =
          mainGroup.visible && isRainBlockedByRoof(rd.x, rd.y, rd.z, WORLD_BOXES);
        if (localRain <= 0.03 || roofBlocked) {
          _dummyObj.position.set(0, -100, 0);
          _dummyObj.scale.setScalar(0);
        } else {
          _dummyObj.position.set(rd.x, rd.y, rd.z);
          _dummyObj.rotation.set(windTiltZ, 0, windTiltX);
          _dummyObj.scale.set(1, rd.len * (0.65 + localRain * 0.45), 1);
        }
        _dummyObj.updateMatrix();
        instancedRain.setMatrixAt(i, _dummyObj.matrix);
      }
      instancedRain.instanceMatrix.needsUpdate = true;

      const activeSplashCount = Math.floor(MAX_SPLASHES * rainInt);
      for (let i = 0; i < MAX_SPLASHES; i++) {
        if (i >= activeSplashCount) {
          _dummyObj.position.set(0, -100, 0);
          _dummyObj.scale.setScalar(0);
          _dummyObj.updateMatrix();
          instancedSplashes.setMatrixAt(i, _dummyObj.matrix);
          continue;
        }
        const sp = splashes[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sp.life = 0;
          sp.x = playerPos.x + (Math.random() - 0.5) * 18;
          sp.z = playerPos.z + (Math.random() - 0.5) * 18;
        }
        const localSplash = sampleOverheadRainFactor(sp.x, sp.z, weather, elapsed);
        const splashGroundY = mainGroup.visible
          ? getGroundHeightBelow(sp.x, playerPos.y + 0.6, sp.z, WORLD_BOXES, WORLD_SLOPES)
          : playerPos.y;
        const splashSheltered =
          mainGroup.visible &&
          Number.isFinite(splashGroundY) &&
          isRainBlockedByRoof(sp.x, splashGroundY + 0.4, sp.z, WORLD_BOXES);
        if (localSplash <= 0.04 || !Number.isFinite(splashGroundY) || splashSheltered) {
          _dummyObj.position.set(0, -100, 0);
          _dummyObj.scale.setScalar(0);
        } else {
          const u = sp.life / sp.maxLife;
          const ringScale = 0.55 + u * 2.1;
          _dummyObj.position.set(sp.x, splashGroundY + 0.038, sp.z);
          _dummyObj.rotation.set(0, 0, 0);
          _dummyObj.scale.set(ringScale, ringScale, ringScale);
        }
        _dummyObj.updateMatrix();
        instancedSplashes.setMatrixAt(i, _dummyObj.matrix);
      }
      instancedSplashes.instanceMatrix.needsUpdate = true;
    }

    // 3. 5:00 AM Cold Breath Vapor Mist Emission from Mouth
    breathSpawnCooldown = Math.max(0, breathSpawnCooldown - dt);
    const shouldEmitBreath =
      coldFactor > 0.14 && puffStrength > 0.35 && breathSpawnCooldown <= 0;

    if (shouldEmitBreath) {
      breathSpawnCooldown = puffStrength > 0.9 ? 0.065 : 0.105;
      const puff = breathPuffs[breathCursor];
      breathCursor = (breathCursor + 1) % MAX_BREATH_PUFFS;

      const sinY = Math.sin(playerYaw);
      const cosY = Math.cos(playerYaw);
      const mouthForward = 0.26;
      const mouthX = playerPos.x - sinY * mouthForward + (Math.random() - 0.5) * 0.03;
      const mouthY =
        playerPos.y + eyeHeight - 0.11 + Math.sin(playerPitch) * 0.14;
      const mouthZ = playerPos.z - cosY * mouthForward + (Math.random() - 0.5) * 0.03;

      const exhaleSpeed = 0.48 + puffStrength * 0.58;
      puff.sprite.position.set(mouthX, mouthY, mouthZ);
      puff.vx =
        -sinY * exhaleSpeed +
        (weather ? weather.windX * 0.12 : 0.04) +
        (Math.random() - 0.5) * 0.14;
      puff.vy = 0.14 + Math.random() * 0.18 + Math.sin(playerPitch) * 0.18;
      puff.vz =
        -cosY * exhaleSpeed +
        (weather ? weather.windZ * 0.12 : 0) +
        (Math.random() - 0.5) * 0.14;
      puff.life = 0;
      puff.maxLife = 0.85 + Math.random() * 0.45;
      puff.baseScale = 0.11 + coldFactor * 0.11 + puffStrength * 0.06;
      puff.active = true;
      puff.sprite.visible = true;
    }

    for (let i = 0; i < MAX_BREATH_PUFFS; i++) {
      const puff = breathPuffs[i];
      if (!puff.active) continue;
      puff.life += dt;
      if (puff.life >= puff.maxLife) {
        puff.active = false;
        puff.sprite.visible = false;
        continue;
      }
      const u = puff.life / puff.maxLife;
      puff.vx *= Math.max(0, 1 - 1.8 * dt);
      puff.vz *= Math.max(0, 1 - 1.8 * dt);
      puff.vy += 0.18 * dt;
      puff.sprite.position.x += puff.vx * dt;
      puff.sprite.position.y += puff.vy * dt;
      puff.sprite.position.z += puff.vz * dt;
      const s = puff.baseScale * (0.75 + u * 2.6);
      puff.sprite.scale.set(s, s, 1);
      const fadeIn = Math.min(1, u * 4.5);
      const fadeOut = (1 - u) * (1 - u);
      puff.mat.opacity = fadeIn * fadeOut * (0.28 + coldFactor * 0.34);
    }
  };

  let currentShadowDirX = -0.4;
  let currentShadowDirY = 0.8;
  let currentShadowDirZ = 0.44;
  let activeStreetLightCap = streetLights.length;
  let surfaceWetness = 0;

  // Flashlight switch reach state
  let prevFlashTargetOn = false;
  let flashActualOn = false;
  let flashReachTimer = -1; // -1 = inactive; 0..1.08s = active animation
  let flashReachTurningOn = true;
  let flashClickEmittedForThisReach = false;

  const updateAtmosphere: WorldHandles['updateAtmosphere'] = (
    dt,
    elapsed,
    timeOfDayHours,
    playerX,
    playerZ,
    lightingBudget,
    isPlaying,
    forcedWeather = null,
    cloudQuality = 'medium',
    weatherOverrides,
  ) => {
    const { atmo, weather } = skyAndClouds.update(
      dt,
      elapsed,
      timeOfDayHours,
      playerX,
      playerZ,
      lightingBudget,
      forcedWeather,
      cloudQuality,
      weatherOverrides,
    );

    const localRain = sampleOverheadRainFactor(playerX, playerZ, weather, elapsed);
    const wetTarget = localRain > 0.03 ? Math.min(1, localRain * 1.25) : 0;
    const wetRate = wetTarget > surfaceWetness ? 0.52 : 0.16;
    surfaceWetness = THREE.MathUtils.lerp(surfaceWetness, wetTarget, Math.min(1, wetRate * dt));
    if (wetTarget === 0 && surfaceWetness < 0.01) surfaceWetness = 0;
    materials.setWetness(surfaceWetness);
    streetVisuals.setWetness(surfaceWetness);

    currentShadowDirX = atmo.shadowLightDir.x;
    currentShadowDirY = atmo.shadowLightDir.y;
    currentShadowDirZ = atmo.shadowLightDir.z;

    if (
      lightingOverride &&
      (lightingOverride.sunAzimuth !== undefined ||
        lightingOverride.sunElevation !== undefined)
    ) {
      const baseAz = Math.atan2(atmo.shadowLightDir.x, atmo.shadowLightDir.z);
      const baseEl = Math.asin(
        THREE.MathUtils.clamp(atmo.shadowLightDir.y, -0.99, 0.99),
      );
      const az =
        lightingOverride.sunAzimuth !== undefined
          ? THREE.MathUtils.degToRad(lightingOverride.sunAzimuth)
          : baseAz;
      const el =
        lightingOverride.sunElevation !== undefined
          ? THREE.MathUtils.degToRad(
              THREE.MathUtils.clamp(lightingOverride.sunElevation, 2, 85),
            )
          : baseEl;
      currentShadowDirX = Math.cos(el) * Math.sin(az);
      currentShadowDirY = Math.sin(el);
      currentShadowDirZ = Math.cos(el) * Math.cos(az);
    }

    if (lightingOverride?.sunColor) {
      keyLight.color.set(lightingOverride.sunColor);
    } else {
      keyLight.color.setHex(atmo.keyLightColor);
    }
    keyLight.intensity =
      lightingOverride?.sunIntensity !== undefined
        ? lightingOverride.sunIntensity
        : atmo.keyLightIntensity;

    hemiLight.color.setHex(atmo.hemiSkyColor);
    hemiLight.groundColor.setHex(atmo.hemiGroundColor);
    hemiLight.intensity =
      lightingOverride?.hemiIntensity !== undefined
        ? lightingOverride.hemiIntensity
        : atmo.hemiIntensity;

    if (lightingOverride && (lightingOverride.rimIntensity ?? 0) > 0.01) {
      rimLight.visible = true;
      rimLight.intensity = lightingOverride.rimIntensity!;
      if (lightingOverride.rimColor) {
        rimLight.color.set(lightingOverride.rimColor);
      }
      currentRimAzimuthRad = THREE.MathUtils.degToRad(
        lightingOverride.rimAzimuth ?? 35,
      );
    } else {
      rimLight.visible = false;
      rimLight.intensity = 0;
    }

    const lampFactor = THREE.MathUtils.clamp(
      atmo.nightFactor * 1.2 +
        Math.max(0, atmo.twilightFactor - 0.14) * 0.95 +
        (atmo.timeOfDayHours >= 4.0 && atmo.timeOfDayHours <= 6.2 ? 0.55 : 0),
      0,
      1,
    );
    if (lampFactor <= 0.02) {
      for (let idx = 0; idx < streetLights.length; idx++) {
        const sl = streetLights[idx];
        sl.pointLight.visible = false;
        sl.pointLight.intensity = 0;
        sl.bulbMat.emissiveIntensity = 0.2;
        sl.glowMat.opacity = 0;
      }
    } else {
      // Enable the nearest activeStreetLightCap streetlamps around the player so minimal budget keeps nearby lamps lit
      let distCutoff = Infinity;
      if (activeStreetLightCap < streetLights.length) {
        const dists = streetLights
          .map((sl) => {
            const dx = sl.x - playerX;
            const dz = sl.z - playerZ;
            return dx * dx + dz * dz;
          })
          .sort((a, b) => a - b);
        distCutoff = dists[Math.max(0, activeStreetLightCap - 1)] ?? Infinity;
      }
      let enabledCount = 0;
      for (let idx = 0; idx < streetLights.length; idx++) {
        const sl = streetLights[idx];
        const dx = sl.x - playerX;
        const dz = sl.z - playerZ;
        const distSq = dx * dx + dz * dz;
        const enabled =
          enabledCount < activeStreetLightCap && distSq <= distCutoff + 0.01;
        if (enabled) enabledCount++;
        sl.pointLight.visible = enabled;
        sl.pointLight.intensity = enabled ? lampFactor * 36.0 : 0;
        sl.bulbMat.emissiveIntensity = 0.2 + lampFactor * 4.8;
        sl.glowMat.opacity = lampFactor * 0.16;
      }
    }

    // Night Flashlight Auto-Switch + Animated Left-Hand Chest Reach
    const chestFactor = THREE.MathUtils.clamp(
      atmo.nightFactor * 1.25 + Math.max(0, atmo.twilightFactor - 0.52) * 0.85,
      0,
      1,
    );
    const targetOn = isPlaying && chestFactor > 0.05;
    let flashlightClick: 'on' | 'off' | null = null;

    if (targetOn !== prevFlashTargetOn) {
      prevFlashTargetOn = targetOn;
      if (isPlaying) {
        flashReachTimer = 0.0001;
        flashReachTurningOn = targetOn;
        flashClickEmittedForThisReach = false;
      } else {
        flashActualOn = false;
        flashReachTimer = -1;
      }
    }

    if (!isPlaying) {
      flashActualOn = false;
      flashReachTimer = -1;
    } else if (flashReachTimer >= 0) {
      flashReachTimer += dt;
      if (flashReachTimer >= 0.48 && !flashClickEmittedForThisReach) {
        flashClickEmittedForThisReach = true;
        flashActualOn = flashReachTurningOn;
        flashlightClick = flashReachTurningOn ? 'on' : 'off';
      }
      if (flashReachTimer >= 1.08) {
        flashReachTimer = -1;
      }
    }

    let flicker = 1.0;
    if (flashActualOn && flashReachTimer >= 0.48 && flashReachTimer <= 0.86) {
      flicker =
        0.5 + 0.5 * Math.max(0, Math.sin((flashReachTimer - 0.48) * 56.0));
    }

    const spotActive = isPlaying && flashActualOn;
    chestFlashlight.spotLight.visible = spotActive;
    chestFlashlight.spotLight.intensity = spotActive
      ? Math.max(12, chestFactor * 28.0) * flicker
      : 0;
    chestFlashlight.lensMat.emissiveIntensity = spotActive
      ? Math.max(1.2, chestFactor * 2.8) * flicker
      : 0.05;

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.setHex(atmo.fogColor);
    }
    if (scene.background instanceof THREE.Color) {
      scene.background.setHex(atmo.horizonColor);
    }
    renderer.toneMappingExposure = atmo.exposure;

    // Animate distant NBI patrol helicopter orbit + beacon pulse + drop-zone flare fizz
    const patrolAngle = elapsed * 0.085;
    patrolChopper.group.position.set(
      Math.cos(patrolAngle) * 76,
      36 + Math.sin(elapsed * 0.4) * 2.2,
      -34 + Math.sin(patrolAngle) * 58,
    );
    patrolChopper.group.rotation.set(
      0.08,
      -patrolAngle,
      0.16 * Math.sin(elapsed * 0.5),
    );
    if (patrolChopper.ps2HeliRig) {
      stepPs2HelicopterRotors(patrolChopper.ps2HeliRig, dt, 34, 52);
    } else {
      patrolChopper.rotor.rotation.y += dt * 34;
    }
    const patrolBlink = Math.sin(elapsed * 6.5) > 0.55;
    patrolChopper.strobeMat.color.setHex(patrolBlink ? 0xff4236 : 0x45120e);
    patrolChopper.beamMat.opacity = 0.04 + atmo.nightFactor * 0.08;

    const flarePulse =
      0.85 + Math.sin(elapsed * 29.0) * 0.14 + Math.cos(elapsed * 43.0) * 0.08;
    dropZoneProps.flareMat.emissiveIntensity =
      (1.4 + atmo.nightFactor * 1.4) * flarePulse;

    menuRooftopLandmark.update(dt, elapsed);

    return { atmo, weather, flashlightClick, flashlightActualOn: spotActive };
  };

  const updateShadowFocus = (x: number, y: number, z: number) => {
    const texel =
      (shadowHalfExtent * 2) / Math.max(512, keyLight.shadow.mapSize.width || 1024);
    const sx = Math.round(x / texel) * texel;
    const sy = Math.round(y / texel) * texel;
    const sz = Math.round(z / texel) * texel;
    keyLight.target.position.set(sx, sy, sz);
    keyLight.position.set(
      sx + currentShadowDirX * 44,
      sy + currentShadowDirY * 44,
      sz + currentShadowDirZ * 44,
    );
    if (rimLight.visible) {
      rimLight.target.position.set(x, y + 0.8, z);
      rimLight.position.set(
        x + Math.sin(currentRimAzimuthRad) * 16,
        y + 5.8,
        z + Math.cos(currentRimAzimuthRad) * 16,
      );
    }
  };

  // === PROCEDURAL KINEMATICS + LIFE BEHAVIORS + SPRING SMOOTHING ===
  const lifeDirector = new LifeBehaviorDirector();

  const springLPosX: SpringVar = createSpring(0);
  const springLPosY: SpringVar = createSpring(0);
  const springLPosZ: SpringVar = createSpring(0);
  const springLRotX: SpringVar = createSpring(-0.92);
  const springLRotY: SpringVar = createSpring(0.18);
  const springLRotZ: SpringVar = createSpring(0.14);
  const springLElbow: SpringVar = createSpring(1.18);
  const springLWristTwist: SpringVar = createSpring(0);
  const springLFingerCurl: SpringVar = createSpring(0.38);

  const springRPosX: SpringVar = createSpring(0);
  const springRPosY: SpringVar = createSpring(0);
  const springRPosZ: SpringVar = createSpring(0);
  const springRRotX: SpringVar = createSpring(-0.92);
  const springRRotY: SpringVar = createSpring(-0.18);
  const springRRotZ: SpringVar = createSpring(-0.14);
  const springRElbow: SpringVar = createSpring(1.18);
  const springRWristTwist: SpringVar = createSpring(0);
  const springRFingerCurl: SpringVar = createSpring(0.38);

  const springCamPitch: SpringVar = createSpring(0);
  const springCamRoll: SpringVar = createSpring(0);
  const springCamYaw: SpringVar = createSpring(0);
  const springCamY: SpringVar = createSpring(0);
  const springChestPitch: SpringVar = createSpring(0);
  const springChestYaw: SpringVar = createSpring(0);

  let handReachBlend = 0;
  let handVaultBlend = 0;
  let handMantleBlend = 0;
  let handSlideBlend = 0;
  let handRollBlend = 0;
  let handCrouchBlend = 0;
  let handCollapseBlend = 0;
  let handGetUpBlend = 0;
  let airArmBlend = 0;
  let idleBlend = 0;
  let handSkidBlend = 0;
  let handLightLandBlend = 0;
  let handHardLandBlend = 0;
  let handBalanceCrouchBlend = 0;

  const updateBodyAnimation: WorldHandles['updateBodyAnimation'] = ({
    moveState,
    px,
    py,
    pz,
    yaw,
    pitch,
    eyeHeight,
    stridePhase,
    sprintBlend,
    horizSpeed,
    vy = 0,
    shimmyDist,
    climbDist = 0,
    idleTime,
    transitionProgress,
    rollProgress = 0,
    staminaRatio,
    nearGrab,
    coldFactor = 0,
    rainIntensity = 0,
    turnLean = 0,
    skidTimer = 0,
    landingRecoveryTimer = 0,
    landingKind = 'none',
    jumpKind = 'run',
    mantleVariant = 'fast',
    balanceCrouchTimer = 0,
    ledgeAnchor = null,
    vaultHandTarget = null,
    itemOverlay = null,
    dt,
  }) => {
    const isHanging = isHangingMoveState(moveState);
    const isMantling = moveState === 'mantling';
    const isVaulting = isVaultingMoveState(moveState);
    const isPipeClimb = moveState === 'pipeClimbing';
    const isPipeSlide = moveState === 'pipeSliding';
    const isLadderClimb = moveState === 'ladderClimbing';
    const isLadderSlide = moveState === 'ladderSliding';
    const isFenceClimb = moveState === 'fenceClimbing';
    const isFenceSwing = moveState === 'fenceSwingOver';
    const isAnyClimb =
      isPipeClimb ||
      isPipeSlide ||
      isLadderClimb ||
      isLadderSlide ||
      isFenceClimb;
    const isSliding = moveState === 'sliding';
    const isRolling = isRollingMoveState(moveState);
    const isCrouching = moveState === 'crouching';
    const isAirborne = moveState === 'airborne' || moveState === 'ledgeHop';
    const isCollapsed = moveState === 'collapsed' || moveState === 'dead_splat';
    const isGettingUp = moveState === 'getting_up';
    const isStandingIdle =
      (moveState === 'grounded' || moveState === 'crouching') && horizSpeed < 0.2;

    const isLedgeHop = moveState === 'ledgeHop';
    const isDropToHang = moveState === 'dropToHang';

    const lerpRate = Math.min(1, 15 * dt);
    handReachBlend = THREE.MathUtils.lerp(
      handReachBlend,
      isHanging || isLedgeHop || isDropToHang || (isAirborne && nearGrab)
        ? isHanging || isDropToHang
          ? 1
          : isLedgeHop
            ? 0.78
            : 0.48
        : 0,
      lerpRate,
    );
    handVaultBlend = THREE.MathUtils.lerp(
      handVaultBlend,
      isVaulting ? 1 : 0,
      Math.min(1, 18 * dt),
    );
    handMantleBlend = THREE.MathUtils.lerp(
      handMantleBlend,
      isMantling ? 1 : 0,
      Math.min(1, 18 * dt),
    );
    handSlideBlend = THREE.MathUtils.lerp(
      handSlideBlend,
      isSliding ? 1 : 0,
      Math.min(1, 16 * dt),
    );
    handRollBlend = THREE.MathUtils.lerp(
      handRollBlend,
      isRolling ? 1 : 0,
      Math.min(1, 20 * dt),
    );
    handCrouchBlend = THREE.MathUtils.lerp(
      handCrouchBlend,
      isCrouching ? 1 : 0,
      Math.min(1, 12 * dt),
    );
    handCollapseBlend = THREE.MathUtils.lerp(
      handCollapseBlend,
      isCollapsed ? 1 : 0,
      Math.min(1, 14 * dt),
    );
    handGetUpBlend = THREE.MathUtils.lerp(
      handGetUpBlend,
      isGettingUp ? 1 : 0,
      Math.min(1, 14 * dt),
    );
    airArmBlend = THREE.MathUtils.lerp(
      airArmBlend,
      isAirborne && !nearGrab ? 1 : 0,
      Math.min(1, 10 * dt),
    );
    idleBlend = THREE.MathUtils.lerp(
      idleBlend,
      isStandingIdle ? 1 : 0,
      Math.min(1, 6.5 * dt),
    );
    const isSkidding = moveState === 'grounded' && skidTimer > 0;
    const isLightLand =
      moveState === 'grounded' && landingRecoveryTimer > 0 && landingKind === 'light';
    const isHardLand =
      moveState === 'grounded' && landingRecoveryTimer > 0 && landingKind === 'hard';
    handSkidBlend = THREE.MathUtils.lerp(
      handSkidBlend,
      isSkidding ? 1 : 0,
      Math.min(1, 18 * dt),
    );
    handLightLandBlend = THREE.MathUtils.lerp(
      handLightLandBlend,
      isLightLand ? 1 : 0,
      Math.min(1, 20 * dt),
    );
    handHardLandBlend = THREE.MathUtils.lerp(
      handHardLandBlend,
      isHardLand ? 1 : 0,
      Math.min(1, 18 * dt),
    );
    const isBalanceCrouching = moveState === 'grounded' && balanceCrouchTimer > 0;
    handBalanceCrouchBlend = THREE.MathUtils.lerp(
      handBalanceCrouchBlend,
      isBalanceCrouching ? 1 : 0,
      Math.min(1, 20 * dt),
    );

    const behavior = lifeDirector.update({
      dt,
      moveState,
      horizSpeed,
      staminaRatio,
      idleTime,
      coldFactor,
      rainIntensity,
    });

    const fatigue = Math.max(0, 1 - staminaRatio);
    const breathSpeed = isCollapsed
      ? 5.8
      : isHanging
        ? 3.4 + fatigue * 2.4
        : 1.95 + fatigue * 2.6;
    const breathAmp = isCollapsed ? 1.0 : 0.35 + fatigue * 0.75;
    const breathWave = Math.sin(idleTime * breathSpeed) * breathAmp;

    const speedFactor = Math.min(1.05, horizSpeed / 6.0);
    const runSwing = Math.sin(stridePhase) * speedFactor;
    const runSwingOpp = -runSwing;

    // 1. Update SkinnedMesh body via AnimationMixer + procedural overlays
    bodyRigHandles.root.position.set(px, py, pz);
    bodyRigHandles.root.rotation.order = 'YXZ';
    bodyRigHandles.root.rotation.y = yaw;
    bodyRigHandles.root.rotation.z =
      moveState === 'grounded' ? THREE.MathUtils.clamp(turnLean, -1, 1) * 0.085 : 0;
    bodyAnim.update(dt, moveState, horizSpeed, sprintBlend, vy, 1.0, {
      isSkidStopping: isSkidding,
      landingRecoveryTimer,
      landingKind,
      jumpKind,
      mantleVariant,
      balanceCrouchTimer,
    });

    if (!bodyRigHandles.isElias60) {
      const chestExpand = 1 + breathWave * 0.016 + behavior.chestScalePulse;
      bodyRigHandles.bones.chest.scale.set(
        chestExpand,
        1,
        1 + breathWave * 0.024 + behavior.chestScalePulse,
      );
    }

    const smoothChestPitch = stepSpring(
      springChestPitch,
      behavior.chestPitch * 0.45,
      110,
      16,
      dt,
    );
    const smoothChestYaw = stepSpring(
      springChestYaw,
      behavior.chestYaw * 0.45,
      110,
      16,
      dt,
    );
    bodyRigHandles.bones.chest.rotation.x += smoothChestPitch;
    bodyRigHandles.bones.chest.rotation.y += smoothChestYaw;

    // Preserve low baseball-slide torso & extended leg silhouette when sliding
    if (isSliding) {
      const b = bodyRigHandles.bones;
      b.hips.position.set(0, 0.26, 0.18);
      b.hips.rotation.set(0, 0, 0);
      b.chest.rotation.set(0.56, 0, 0);
      b.leftThigh.rotation.set(0.95, 0.34, -0.28);
      b.leftShin.rotation.set(-1.55, 0, 0);
      b.rightThigh.rotation.set(1.66, -0.12, 0.04);
      b.rightShin.rotation.set(-0.08, 0, 0);
    } else if (isRolling) {
      bodyRigHandles.bones.hips.rotation.x = -rollProgress * Math.PI * 2;
    }

    // Update world matrices on SkinnedMesh skeleton so shoulder sockets give exact world positions!
    bodyRigHandles.root.updateMatrixWorld(true);
    bodyRigHandles.leftShoulderSocket.getWorldPosition(_lShWorld);
    bodyRigHandles.rightShoulderSocket.getWorldPosition(_rShWorld);

    // 2. Natural left-chest flashlight sway coupled to stride & collapse
    chestFlashlight.rig.position.set(
      -0.20 + Math.sin(stridePhase) * 0.01 * speedFactor + breathWave * 0.004 * idleBlend,
      -0.24 -
        Math.abs(Math.cos(stridePhase)) * 0.012 * speedFactor +
        breathWave * 0.007 * idleBlend -
        handCrouchBlend * 0.02 -
        handCollapseBlend * 0.05,
      -0.18,
    );
    chestFlashlight.target.position.set(
      0.03 + Math.sin(stridePhase) * 0.14 * speedFactor,
      -0.24 - Math.cos(stridePhase * 2) * 0.09 * speedFactor - handCollapseBlend * 0.18,
      -14.0,
    );

    // 3. First-Person Arms Anchored to Shoulder Sockets + Parkour/Life Behavior Targets
    const tremor =
      isHanging && staminaRatio < 0.32
        ? Math.sin(performance.now() * 0.048) * 0.012 * (1 - staminaRatio * 2.8)
        : 0;
    const shimmyAlt = isHanging ? Math.sin(shimmyDist * 4.8) * 0.08 : 0;
    const vaultReach = isVaulting ? Math.sin(transitionProgress * Math.PI) : 0;
    const mantlePull = isMantling
      ? Math.sin(Math.min(1, transitionProgress * 1.15) * Math.PI)
      : 0;
    const getUpPress = isGettingUp ? Math.sin(transitionProgress * Math.PI) : 0;

    // Left-hand chest flashlight reach overlay (0..1 bell over 1.08s)
    let flashArmWeight = 0;
    if (flashReachTimer >= 0) {
      const ft = THREE.MathUtils.clamp(flashReachTimer / 1.08, 0, 1);
      flashArmWeight = Math.sin(ft * Math.PI);
    }

    const pitchFollow = THREE.MathUtils.clamp(pitch * 0.36, -0.35, 0.42);
    const armSprintLift = sprintBlend * speedFactor;

    // Layer 1: Grounded locomotion (Idle -> Walk -> Sprint + turn/skid/landing overlays)
    const groundedArms = computeGroundedArmLocomotion({
      horizSpeed,
      stridePhase,
      sprintBlend,
      breathWave,
      idleBlend,
      crouchBlend: handCrouchBlend,
      turnLean,
      skidBlend: handSkidBlend,
      lightLandBlend: handLightLandBlend,
      hardLandBlend: handHardLandBlend,
    });
    // Layer 3 hook (no weapons/gadgets equipped yet, preserves future upper-body socket poses)
    const layeredArms = applyItemLayerOverlay(
      { left: groundedArms.left, right: groundedArms.right },
      itemOverlay,
    );

    const parkourBlend = THREE.MathUtils.clamp(
      Math.max(
        handSlideBlend,
        handRollBlend,
        airArmBlend,
        handCollapseBlend,
        handGetUpBlend,
        isAnyClimb || isFenceSwing ? 1 : 0,
      ),
      0,
      1,
    );

    // Climbing IK targets (pipe/pole hand-over-hand, ladder rungs, chain-link fence, fence swing)
    const climbPhase = isLadderClimb
      ? (climbDist / 0.34) * Math.PI
      : climbDist * 4.6;
    const reachWave = Math.sin(climbPhase); // +1 = left reaching up, -1 = right reaching up
    const lReachUp = Math.max(0, reachWave);
    const rReachUp = Math.max(0, -reachWave);

    let climbLPosX = 0;
    let climbLPosY = 0;
    let climbLPosZ = 0;
    let climbLRotX = 0;
    let climbLElb = 0;
    let climbLRotYOff = 0.16;
    let climbLRotZ = 0.12;
    let climbLCurl = 0.86;

    let climbRPosX = 0;
    let climbRPosY = 0;
    let climbRPosZ = 0;
    let climbRRotX = 0;
    let climbRElb = 0;
    let climbRRotYOff = -0.16;
    let climbRRotZ = -0.12;
    let climbRCurl = 0.86;

    if (isPipeClimb) {
      // Dying Light pole climb: pipe sits slightly off-center; gripping hand wraps close while reaching hand spreads fingers up
      climbLPosX = 0.04;
      climbLPosY = 0.04 + lReachUp * 0.09;
      climbLPosZ = -0.05;
      climbLRotX = -0.12 + lReachUp * 0.72;
      climbLElb = 1.38 - lReachUp * 1.05;
      climbLRotYOff = 0.24 - lReachUp * 0.08;
      climbLCurl = lReachUp > 0.32 ? 0.14 : 0.9;

      climbRPosX = -0.04;
      climbRPosY = 0.04 + rReachUp * 0.09;
      climbRPosZ = -0.05;
      climbRRotX = -0.12 + rReachUp * 0.72;
      climbRElb = 1.38 - rReachUp * 1.05;
      climbRRotYOff = -0.24 + rReachUp * 0.08;
      climbRCurl = rReachUp > 0.32 ? 0.14 : 0.9;
    } else if (isPipeSlide) {
      // Loose palms cupping shaft with vibration
      const vib = Math.sin(climbDist * 24) * 0.008;
      climbLPosX = 0.035 + vib;
      climbLPosY = 0.02;
      climbLPosZ = -0.06;
      climbLRotX = -0.28;
      climbLElb = 1.15;
      climbLCurl = 0.38;

      climbRPosX = -0.035 - vib;
      climbRPosY = 0.02;
      climbRPosZ = -0.06;
      climbRRotX = -0.28;
      climbRElb = 1.15;
      climbRCurl = 0.38;
    } else if (isLadderClimb) {
      climbLPosX = -0.06;
      climbLPosY = 0.05 + lReachUp * 0.08;
      climbLPosZ = -0.04;
      climbLRotX = -0.08 + lReachUp * 0.62;
      climbLElb = 1.24 - lReachUp * 0.72;
      climbLCurl = lReachUp > 0.4 ? 0.24 : 0.9;

      climbRPosX = 0.06;
      climbRPosY = 0.05 + rReachUp * 0.08;
      climbRPosZ = -0.04;
      climbRRotX = -0.08 + rReachUp * 0.62;
      climbRElb = 1.24 - rReachUp * 0.72;
      climbRCurl = rReachUp > 0.4 ? 0.24 : 0.9;
    } else if (isLadderSlide) {
      // Hands widened loosely on outer ladder rails
      climbLPosX = -0.14;
      climbLPosY = 0.02;
      climbLPosZ = -0.05;
      climbLRotX = -0.3;
      climbLElb = 0.96;
      climbLCurl = 0.36;

      climbRPosX = 0.14;
      climbRPosY = 0.02;
      climbRPosZ = -0.05;
      climbRRotX = -0.3;
      climbRElb = 0.96;
      climbRCurl = 0.36;
    } else if (isFenceClimb) {
      climbLPosX = -0.05;
      climbLPosY = 0.04 + lReachUp * 0.07;
      climbLPosZ = -0.04;
      climbLRotX = -0.06 + lReachUp * 0.56;
      climbLElb = 1.18 - lReachUp * 0.62;
      climbLCurl = lReachUp > 0.38 ? 0.22 : 0.88;

      climbRPosX = 0.05;
      climbRPosY = 0.04 + rReachUp * 0.07;
      climbRPosZ = -0.04;
      climbRRotX = -0.06 + rReachUp * 0.56;
      climbRElb = 1.18 - rReachUp * 0.62;
      climbRCurl = rReachUp > 0.38 ? 0.22 : 0.88;
    } else if (isFenceSwing) {
      const pushSin = Math.sin(THREE.MathUtils.clamp(transitionProgress, 0, 1) * Math.PI);
      climbLPosX = -0.05;
      climbLPosY = 0.03 * pushSin;
      climbLPosZ = -0.05;
      climbLRotX = -0.58 + pushSin * 0.22;
      climbLElb = 0.92;
      climbLCurl = 0.68;

      climbRPosX = 0.05;
      climbRPosY = 0.03 * pushSin;
      climbRPosZ = -0.05;
      climbRRotX = -0.58 + pushSin * 0.22;
      climbRElb = 0.92;
      climbRCurl = 0.68;
    }

    const climbActive = isAnyClimb || isFenceSwing;

    const isDiveRoll = moveState === 'diveRoll';
    const diveReachPhase =
      isDiveRoll && rollProgress < 0.36
        ? Math.sin(THREE.MathUtils.clamp(rollProgress / 0.36, 0, 1) * Math.PI)
        : 0;

    // Target LEFT ARM (in shoulder-anchored world coordinates rotated by player yaw)
    const lTargetPosX = climbActive
      ? climbLPosX
      : layeredArms.left.posX +
        behavior.lArmPos[0] +
        flashArmWeight * 0.08 +
        handCollapseBlend * -0.05 +
        diveReachPhase * -0.02 +
        tremor;
    const lTargetPosY = climbActive
      ? climbLPosY
      : layeredArms.left.posY +
        behavior.lArmPos[1] +
        Math.max(0, shimmyAlt) * 0.45 +
        flashArmWeight * 0.03 +
        handCollapseBlend * 0.05 -
        diveReachPhase * 0.05;
    const lTargetPosZ = climbActive
      ? climbLPosZ
      : layeredArms.left.posZ +
        behavior.lArmPos[2] -
        handCollapseBlend * 0.08 -
        diveReachPhase * 0.09;

    // Two-link armIK solver targets for hanging, mantling (planted push-up), & vaulting (obstacle plant)
    const shimArmShift = Math.sin(shimmyDist * 4.8);
    const rawMantleS = THREE.MathUtils.clamp(transitionProgress, 0, 1);
    const mantleS =
      mantleVariant === 'slow'
        ? THREE.MathUtils.clamp(rawMantleS + Math.sin(rawMantleS * Math.PI * 2) * 0.06, 0, 1)
        : rawMantleS;
    const mantleIk = armIK(
      Math.max(-0.22, 0.19 - 0.36 * mantleS),
      0.484 - 1.18 * mantleS,
    );
    const vaultP = THREE.MathUtils.clamp(transitionProgress, 0, 1);
    const defaultVaultIk = armIK(0.42 - 0.56 * vaultP, 0.16 - 0.44 * vaultP);
    let vaultLeftIk = defaultVaultIk;
    let vaultRightIk = defaultVaultIk;
    let vaultLeftWeight = 1;
    let vaultRightWeight = 1;
    if (vaultHandTarget) {
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const lFwd = (vaultHandTarget.x - _lShWorld.x) * fwdX + (vaultHandTarget.z - _lShWorld.z) * fwdZ;
      const rFwd = (vaultHandTarget.x - _rShWorld.x) * fwdX + (vaultHandTarget.z - _rShWorld.z) * fwdZ;
      const lDy = THREE.MathUtils.clamp(vaultHandTarget.y - _lShWorld.y, -0.45, 0.32);
      const rDy = THREE.MathUtils.clamp(vaultHandTarget.y - _rShWorld.y, -0.45, 0.32);
      const lSurfIk = armIK(THREE.MathUtils.clamp(lFwd, 0.08, 0.5), lDy);
      const rSurfIk = armIK(THREE.MathUtils.clamp(rFwd, 0.08, 0.5), rDy);
      if (vaultHandTarget.kind === 'speedVault') {
        if (vaultHandTarget.side === -1) {
          vaultLeftIk = lSurfIk;
          vaultRightIk = { sh: -0.3 + vaultP * 0.45, el: 0.96 };
          vaultRightWeight = 0.45;
        } else {
          vaultRightIk = rSurfIk;
          vaultLeftIk = { sh: -0.3 + vaultP * 0.45, el: 0.96 };
          vaultLeftWeight = 0.45;
        }
      } else if (vaultHandTarget.kind === 'lazyVault') {
        const insideWeight = Math.sin(THREE.MathUtils.clamp(vaultP / 0.65, 0, 1) * Math.PI);
        const trailWeight = Math.sin(
          THREE.MathUtils.clamp((vaultP - 0.28) / 0.62, 0, 1) * Math.PI,
        );
        vaultLeftIk = lSurfIk;
        vaultRightIk = rSurfIk;
        vaultLeftWeight = 0.4 + insideWeight * 0.6;
        vaultRightWeight = 0.35 + trailWeight * 0.65;
      } else {
        // Kong vault: symmetric two-hand reach -> push off obstacle top
        const pushBack = Math.max(0, (vaultP - 0.48) / 0.52);
        vaultLeftIk = armIK(
          THREE.MathUtils.clamp(lFwd - pushBack * 0.42, -0.18, 0.52),
          lDy - pushBack * 0.28,
        );
        vaultRightIk = armIK(
          THREE.MathUtils.clamp(rFwd - pushBack * 0.42, -0.18, 0.52),
          rDy - pushBack * 0.28,
        );
      }
    }

    const ikTotalWeight = handReachBlend + handMantleBlend + handVaultBlend;
    const ikAlpha = THREE.MathUtils.clamp(ikTotalWeight, 0, 1);
    const normReach = ikTotalWeight > 0.001 ? handReachBlend / ikTotalWeight : 0;
    const normMantle = ikTotalWeight > 0.001 ? handMantleBlend / ikTotalWeight : 0;
    const normVault = ikTotalWeight > 0.001 ? handVaultBlend / ikTotalWeight : 0;

    const dropS = THREE.MathUtils.clamp(transitionProgress, 0, 1);
    const reachArm = isDropToHang
      ? armIK(
          THREE.MathUtils.lerp(0.38, 0.19, dropS),
          THREE.MathUtils.lerp(-0.26, 0.484, Math.pow(dropS, 0.8)),
        )
      : isLedgeHop
        ? armIK(0.32, 0.36)
        : HANG_ARM;

    const ikLeftSh =
      reachArm.sh * normReach +
      shimArmShift * 0.11 * normReach +
      mantleIk.sh * normMantle +
      vaultLeftIk.sh * normVault * vaultLeftWeight;
    const ikLeftEl =
      reachArm.el * normReach -
      shimArmShift * 0.09 * normReach +
      mantleIk.el * normMantle +
      vaultLeftIk.el * normVault * vaultLeftWeight;

    const ikRightSh =
      reachArm.sh * normReach -
      shimArmShift * 0.11 * normReach +
      mantleIk.sh * normMantle +
      vaultRightIk.sh * normVault * vaultRightWeight;
    const ikRightEl =
      reachArm.el * normReach +
      shimArmShift * 0.09 * normReach +
      mantleIk.el * normMantle +
      vaultRightIk.el * normVault * vaultRightWeight;

    const lParkourRotX = climbActive
      ? climbLRotX
      : -0.96 +
        pitchFollow -
        handSlideBlend * 0.32 +
        handRollBlend * (0.65 - diveReachPhase * 0.25) +
        airArmBlend * 0.38 +
        handCollapseBlend * 0.36 +
        getUpPress * 0.42;
    const lGroundedRotX =
      layeredArms.left.rotX +
      pitchFollow * 0.18 +
      flashArmWeight * 0.72 +
      handBalanceCrouchBlend * 0.24 +
      behavior.lArmRot[0];
    const lBaseRotX = THREE.MathUtils.lerp(lGroundedRotX, lParkourRotX, parkourBlend);

    const lTargetRotX = THREE.MathUtils.lerp(lBaseRotX, ikLeftSh, ikAlpha);

    const lTargetRotY = climbActive
      ? yaw + climbLRotYOff
      : yaw +
        layeredArms.left.rotYOffset * (1 - ikAlpha * 0.7) +
        0.16 * ikAlpha * 0.5 +
        flashArmWeight * 0.62 +
        behavior.lArmRot[1];

    const lTargetRotZ = climbActive
      ? climbLRotZ
      : layeredArms.left.rotZ +
        handSlideBlend * 0.25 +
        handBalanceCrouchBlend * 0.18 -
        flashArmWeight * 0.48 +
        diveReachPhase * 0.14 +
        behavior.lArmRot[2];

    const lParkourElb = climbActive
      ? climbLElb
      : 1.12 -
        handSlideBlend * 0.68 +
        handRollBlend * (0.75 - diveReachPhase * 1.12) +
        airArmBlend * 0.12;
    const lGroundedElb =
      layeredArms.left.elbowX +
      flashArmWeight * 0.74 +
      behavior.lElbowX;
    const lBaseElb = THREE.MathUtils.lerp(lGroundedElb, lParkourElb, parkourBlend);

    const lTargetElbow = THREE.MathUtils.lerp(lBaseElb, ikLeftEl, ikAlpha);

    // Target RIGHT ARM
    const rTargetPosX = climbActive
      ? climbRPosX
      : layeredArms.right.posX +
        behavior.rArmPos[0] +
        handCollapseBlend * 0.05 +
        diveReachPhase * 0.02 -
        tremor;
    const rTargetPosY = climbActive
      ? climbRPosY
      : layeredArms.right.posY +
        behavior.rArmPos[1] +
        Math.max(0, -shimmyAlt) * 0.25 +
        handCollapseBlend * 0.05 -
        diveReachPhase * 0.05;
    const rTargetPosZ = climbActive
      ? climbRPosZ
      : layeredArms.right.posZ +
        behavior.rArmPos[2] -
        handCollapseBlend * 0.08 -
        diveReachPhase * 0.09;

    const rParkourRotX = climbActive
      ? climbRRotX
      : -0.96 +
        pitchFollow -
        handSlideBlend * 0.28 +
        handRollBlend * (0.65 - diveReachPhase * 0.25) +
        airArmBlend * 0.38 +
        handCollapseBlend * 0.34 +
        getUpPress * 0.42;
    const rGroundedRotX =
      layeredArms.right.rotX +
      pitchFollow * 0.18 +
      handBalanceCrouchBlend * 0.24 +
      behavior.rArmRot[0];
    const rBaseRotX = THREE.MathUtils.lerp(rGroundedRotX, rParkourRotX, parkourBlend);

    const rTargetRotX = THREE.MathUtils.lerp(rBaseRotX, ikRightSh, ikAlpha);

    const rTargetRotY = climbActive
      ? yaw + climbRRotYOff
      : yaw +
        layeredArms.right.rotYOffset * (1 - ikAlpha * 0.7) -
        0.16 * ikAlpha * 0.5 +
        behavior.rArmRot[1];

    const rTargetRotZ = climbActive
      ? climbRRotZ
      : layeredArms.right.rotZ -
        handSlideBlend * 0.22 -
        handBalanceCrouchBlend * 0.18 -
        diveReachPhase * 0.14 +
        behavior.rArmRot[2];

    const rParkourElb = climbActive
      ? climbRElb
      : 1.12 -
        handSlideBlend * 0.64 +
        handRollBlend * (0.75 - diveReachPhase * 1.12) +
        airArmBlend * 0.12;
    const rGroundedElb = layeredArms.right.elbowX + behavior.rElbowX;
    const rBaseElb = THREE.MathUtils.lerp(rGroundedElb, rParkourElb, parkourBlend);

    const rTargetElbow = THREE.MathUtils.lerp(rBaseElb, ikRightEl, ikAlpha);

    // Step smooth critically damped springs
    const sLx = stepSpring(springLPosX, lTargetPosX, 175, 22, dt);
    const sLy = stepSpring(springLPosY, lTargetPosY, 175, 22, dt);
    const sLz = stepSpring(springLPosZ, lTargetPosZ, 175, 22, dt);
    const sLrx = stepSpring(springLRotX, lTargetRotX, 185, 22, dt);
    const sLry = stepSpringAngle(springLRotY, lTargetRotY, 185, 22, dt);
    const sLrz = stepSpring(springLRotZ, lTargetRotZ, 185, 22, dt);
    const sLElb = stepSpring(springLElbow, lTargetElbow, 195, 23, dt);

    const sRx = stepSpring(springRPosX, rTargetPosX, 175, 22, dt);
    const sRy = stepSpring(springRPosY, rTargetPosY, 175, 22, dt);
    const sRz = stepSpring(springRPosZ, rTargetPosZ, 175, 22, dt);
    const sRrx = stepSpring(springRRotX, rTargetRotX, 185, 22, dt);
    const sRry = stepSpringAngle(springRRotY, rTargetRotY, 185, 22, dt);
    const sRrz = stepSpring(springRRotZ, rTargetRotZ, 185, 22, dt);
    const sRElb = stepSpring(springRElbow, rTargetElbow, 195, 23, dt);

    // Transform local shoulder deltas by yaw so left/right positions lock flush to shoulder sockets
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    let lxWorld = _lShWorld.x + sLx * cosY + sLz * sinY;
    let lyWorld = _lShWorld.y + sLy;
    let lzWorld = _lShWorld.z - sLx * sinY + sLz * cosY;

    let rxWorld = _rShWorld.x + sRx * cosY + sRz * sinY;
    let ryWorld = _rShWorld.y + sRy;
    let rzWorld = _rShWorld.z - sRx * sinY + sRz * cosY;

    if (ledgeAnchor && handReachBlend > 0.12) {
      _vecA.set(ledgeAnchor.x, ledgeAnchor.y, ledgeAnchor.z);
      const pull = Math.min(0.05, handReachBlend * 0.04);
      lxWorld = THREE.MathUtils.lerp(lxWorld, _vecA.x - cosY * 0.22, pull);
      lyWorld = THREE.MathUtils.lerp(lyWorld, _vecA.y - 0.28, pull);
      lzWorld = THREE.MathUtils.lerp(lzWorld, _vecA.z + sinY * 0.22, pull);

      rxWorld = THREE.MathUtils.lerp(rxWorld, _vecA.x + cosY * 0.22, pull);
      ryWorld = THREE.MathUtils.lerp(ryWorld, _vecA.y - 0.28, pull);
      rzWorld = THREE.MathUtils.lerp(rzWorld, _vecA.z - sinY * 0.22, pull);
    } else if (vaultHandTarget && handVaultBlend > 0.15) {
      const plantEnvelope =
        Math.sin(THREE.MathUtils.clamp(transitionProgress, 0, 1) * Math.PI) *
        handVaultBlend;
      const pull = Math.min(0.06, plantEnvelope * 0.055);
      if (vaultHandTarget.kind === 'kongVault' || vaultHandTarget.side === -1 || vaultHandTarget.kind === 'lazyVault') {
        lxWorld = THREE.MathUtils.lerp(lxWorld, vaultHandTarget.x - cosY * 0.14, pull);
        lyWorld = THREE.MathUtils.lerp(lyWorld, vaultHandTarget.y + 0.04, pull);
        lzWorld = THREE.MathUtils.lerp(lzWorld, vaultHandTarget.z + sinY * 0.14, pull);
      }
      if (vaultHandTarget.kind === 'kongVault' || vaultHandTarget.side === 1 || vaultHandTarget.kind === 'lazyVault') {
        rxWorld = THREE.MathUtils.lerp(rxWorld, vaultHandTarget.x + cosY * 0.14, pull);
        ryWorld = THREE.MathUtils.lerp(ryWorld, vaultHandTarget.y + 0.04, pull);
        rzWorld = THREE.MathUtils.lerp(rzWorld, vaultHandTarget.z - sinY * 0.14, pull);
      }
    }

    const lParkourCurl = computeFingerCurlTarget({
      moveState,
      sprintBlend,
      nearGrab,
      behaviorCurl: behavior.lFingerCurl,
    });
    const rParkourCurl = computeFingerCurlTarget({
      moveState,
      sprintBlend,
      nearGrab,
      behaviorCurl: behavior.rFingerCurl,
    });
    const lTargetCurl = climbActive
      ? climbLCurl
      : THREE.MathUtils.lerp(
          layeredArms.left.fingerCurl,
          lParkourCurl,
          Math.max(parkourBlend, ikAlpha, idleBlend * (behavior.activeAction !== 'none' ? 1 : 0)),
        );
    const rTargetCurl = climbActive
      ? climbRCurl
      : THREE.MathUtils.lerp(
          layeredArms.right.fingerCurl,
          rParkourCurl,
          Math.max(parkourBlend, ikAlpha, idleBlend * (behavior.activeAction !== 'none' ? 1 : 0)),
        );

    const sLWrist = stepSpring(
      springLWristTwist,
      layeredArms.left.wristTwist + behavior.lWristTwist,
      145,
      20,
      dt,
    );
    const sRWrist = stepSpring(
      springRWristTwist,
      layeredArms.right.wristTwist + behavior.rWristTwist,
      145,
      20,
      dt,
    );
    const sLCurl = stepSpring(springLFingerCurl, lTargetCurl, 165, 21, dt);
    const sRCurl = stepSpring(springRFingerCurl, rTargetCurl, 165, 21, dt);

    arms.leftArm.position.set(lxWorld, lyWorld, lzWorld);
    arms.leftArm.rotation.order = 'YXZ';
    arms.leftArm.rotation.set(sLrx, sLry, sLrz);
    arms.leftForearmPivot.rotation.set(
      THREE.MathUtils.clamp(sLElb, -0.35, 1.95),
      0,
      sLWrist,
    );
    arms.leftFingerPivots.forEach((fp, idx) => {
      const stagger = idx * 0.045;
      fp.rotation.x = -(0.12 + (sLCurl + stagger) * 1.15);
    });
    arms.leftThumbPivot.rotation.set(-0.18 - sLCurl * 0.42, 0, -0.35 - sLCurl * 0.35);

    arms.rightArm.position.set(rxWorld, ryWorld, rzWorld);
    arms.rightArm.rotation.order = 'YXZ';
    arms.rightArm.rotation.set(sRrx, sRry, sRrz);
    arms.rightForearmPivot.rotation.set(
      THREE.MathUtils.clamp(sRElb, -0.35, 1.95),
      0,
      sRWrist,
    );
    arms.rightFingerPivots.forEach((fp, idx) => {
      const stagger = idx * 0.045;
      fp.rotation.x = -(0.12 + (sRCurl + stagger) * 1.15);
    });
    arms.rightThumbPivot.rotation.set(-0.18 - sRCurl * 0.42, 0, 0.35 + sRCurl * 0.35);

    if (bodyRigHandles.isElias60 && bodyRigHandles.bones60) {
      applyFingerCurlToBones(
        bodyRigHandles.bones60,
        'l',
        THREE.MathUtils.clamp(sLCurl, 0, 1),
      );
      applyFingerCurlToBones(
        bodyRigHandles.bones60,
        'r',
        THREE.MathUtils.clamp(sRCurl, 0, 1),
      );
    }

    const camPitch = stepSpring(springCamPitch, behavior.camPitch, 95, 14, dt);
    const camRoll = stepSpring(springCamRoll, behavior.camRoll, 95, 14, dt);
    const camYaw = stepSpring(springCamYaw, behavior.camYaw, 95, 14, dt);
    const camY = stepSpring(springCamY, behavior.camY, 110, 15, dt);

    return {
      coughTriggered: behavior.coughTriggered,
      sniffleTriggered: behavior.sniffleTriggered,
      activeBehavior: behavior.activeAction,
      puffStrength: behavior.puffStrength,
      camReactionPitch: camPitch,
      camReactionRoll: camRoll,
      camReactionYaw: camYaw,
      camReactionY: camY,
    };
  };

  const applyLightingAndShadows = (
    shadowQuality: ShadowQuality,
    lightingBudget: LightingBudget,
    swGl: boolean,
  ) => {
    const enableShadows = !swGl && shadowQuality !== 'off';
    renderer.shadowMap.enabled = enableShadows;
    keyLight.castShadow = enableShadows;

    if (enableShadows) {
      renderer.shadowMap.type =
        shadowQuality === 'low' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      const mapSize =
        shadowQuality === 'high' ? 2048 : shadowQuality === 'medium' ? 1024 : 512;
      if (keyLight.shadow.mapSize.width !== mapSize) {
        keyLight.shadow.mapSize.set(mapSize, mapSize);
        keyLight.shadow.map?.dispose();
        keyLight.shadow.map = null;
      }
    }

    const maxAccentLights =
      lightingBudget === 'minimal' ? 1 : lightingBudget === 'balanced' ? 3 : accentLights.length;
    accentLights.forEach((l, idx) => {
      l.visible = idx < maxAccentLights;
    });

    activeStreetLightCap =
      lightingBudget === 'minimal'
        ? 3
        : lightingBudget === 'balanced'
          ? 6
          : streetLights.length;

    activeParticleCap =
      lightingBudget === 'minimal'
        ? 36
        : lightingBudget === 'balanced'
          ? 120
          : MAX_PARTICLES;
  };

  // === POOLED 3D MODE VISUALS (RUNNER EXTRACTION LOOT/EVAC & TRAINING GATES) ===
  const extractionGroup = new THREE.Group();
  extractionGroup.visible = false;
  mainGroup.add(extractionGroup);

  const lootCrateGeo = new THREE.BoxGeometry(0.46, 0.22, 0.34);
  const lootLidGeo = new THREE.BoxGeometry(0.42, 0.06, 0.30);
  const lootCrystalGeo = new THREE.OctahedronGeometry(0.11, 0);
  const lootBeaconGeo = new THREE.CylinderGeometry(0.018, 0.055, 0.56, 6);
  disposables.push(lootCrateGeo, lootLidGeo, lootCrystalGeo, lootBeaconGeo);
  const lootPool: { group: THREE.Group; mat: THREE.MeshStandardMaterial }[] = [];
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xd98a36,
      emissive: 0xd98a36,
      emissiveIntensity: 0.65,
      roughness: 0.35,
      metalness: 0.35,
      flatShading: true,
    });
    const wispMat = new THREE.MeshBasicMaterial({
      color: 0xd98a36,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    disposables.push(mat, wispMat);
    const g = new THREE.Group();
    const crate = new THREE.Mesh(lootCrateGeo, materials.darkIron);
    crate.position.y = 0.14;
    crate.castShadow = true;
    const lid = new THREE.Mesh(lootLidGeo, mat);
    lid.position.y = 0.27;
    const crystal = new THREE.Mesh(lootCrystalGeo, mat);
    crystal.position.y = 0.46;
    const beam = new THREE.Mesh(lootBeaconGeo, wispMat);
    beam.position.y = 0.64;
    g.add(crate, lid, crystal, beam);
    g.userData.wispMat = wispMat;
    g.visible = false;
    extractionGroup.add(g);
    lootPool.push({ group: g, mat });
  }

  const evacRingGeo = new THREE.TorusGeometry(2.6, 0.08, 6, 18);
  evacRingGeo.rotateX(Math.PI / 2);
  const evacRingMat = new THREE.MeshStandardMaterial({
    color: 0x63d4b4,
    emissive: 0x2ca886,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    flatShading: true,
  });
  const evacGroup = new THREE.Group();
  const evacRing = new THREE.Mesh(evacRingGeo, evacRingMat);
  evacRing.position.y = 0.08;
  const evacPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.26, 7.5, 6),
    evacRingMat,
  );
  evacPillar.position.y = 3.75;
  evacGroup.add(evacRing, evacPillar);

  // Armored Evacuation / Spawn Truck low-poly silhouette
  const buildLowPolyTruck = () => {
    const tg = new THREE.Group();
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.5, 1.8), materials.darkIron);
    cab.position.set(0, 1.0, -1.65);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.75, 3.2), materials.rust);
    bed.position.set(0, 1.15, 0.85);
    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.85), materials.darkIron);
    tailgate.position.set(0, 0.72, 2.75);
    tailgate.rotation.x = 0.42;
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff4a2a });
    const tailLightGeo = new THREE.BoxGeometry(0.24, 0.12, 0.08);
    const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.32, 8);
    wheelGeo.rotateZ(Math.PI / 2);
    disposables.push(cab.geometry, bed.geometry, tailgate.geometry, tailMat, tailLightGeo, wheelGeo);
    for (const tx of [-0.9, 0.9]) {
      const tl = new THREE.Mesh(tailLightGeo, tailMat);
      tl.position.set(tx, 0.92, 2.46);
      tg.add(tl);
    }
    for (const wx of [-1.05, 1.05]) {
      for (const wz of [-1.7, 0.4, 1.8]) {
        const w = new THREE.Mesh(wheelGeo, materials.darkIron);
        w.position.set(wx, 0.45, wz);
        tg.add(w);
      }
    }
    tg.add(cab, bed, tailgate);
    return tg;
  };
  const evacTruckProp = buildLowPolyTruck();
  evacTruckProp.position.set(0, 0, -2.5);
  evacGroup.add(evacTruckProp);
  extractionGroup.add(evacGroup);

  const spawnTruckProp = buildLowPolyTruck();
  spawnTruckProp.position.set(-3.2, 0, 13.75);
  spawnTruckProp.rotation.y = Math.PI;
  spawnTruckProp.visible = false;
  extractionGroup.add(spawnTruckProp);

  // Training Course Start & Finish Arch Gates
  const trainingGroup = new THREE.Group();
  trainingGroup.visible = false;
  mainGroup.add(trainingGroup);
  const archPostGeo = new THREE.BoxGeometry(0.16, 2.7, 0.16);
  const archBarGeo = new THREE.BoxGeometry(2.6, 0.18, 0.18);
  const startGateMat = new THREE.MeshStandardMaterial({
    color: 0x4cc4b0,
    emissive: 0x2aa890,
    emissiveIntensity: 0.75,
    flatShading: true,
  });
  const finishGateMat = new THREE.MeshStandardMaterial({
    color: 0xe6a635,
    emissive: 0xd98a36,
    emissiveIntensity: 0.85,
    flatShading: true,
  });
  const buildArch = (mat: THREE.MeshStandardMaterial) => {
    const g = new THREE.Group();
    const l = new THREE.Mesh(archPostGeo, mat);
    l.position.set(-1.25, 1.35, 0);
    const r = new THREE.Mesh(archPostGeo, mat);
    r.position.set(1.25, 1.35, 0);
    const top = new THREE.Mesh(archBarGeo, mat);
    top.position.set(0, 2.65, 0);
    g.add(l, r, top);
    return g;
  };
  const trainStartArch = buildArch(startGateMat);
  const trainFinishArch = buildArch(finishGateMat);
  trainingGroup.add(trainStartArch, trainFinishArch);

  disposables.push(
    lootCrateGeo,
    lootBeaconGeo,
    evacRingGeo,
    evacRingMat,
    evacPillar.geometry,
    archPostGeo,
    archBarGeo,
    startGateMat,
    finishGateMat,
  );

  const syncExtractionVisuals: WorldHandles['syncExtractionVisuals'] = (
    loot,
    evacZone,
    showTruckSpawn,
    time,
  ) => {
    if (!loot && !evacZone) {
      extractionGroup.visible = false;
      return;
    }
    extractionGroup.visible = true;
    spawnTruckProp.visible = showTruckSpawn;
    for (let i = 0; i < lootPool.length; i++) {
      const slot = lootPool[i];
      const item = loot && i < loot.length ? loot[i] : null;
      if (!item || item.collected) {
        slot.group.visible = false;
        continue;
      }
      const cfg = RARITY_CONFIG[item.rarity];
      slot.mat.color.setHex(cfg.colorHex);
      slot.mat.emissive.setHex(cfg.colorHex);
      const wispMat = slot.group.userData.wispMat as THREE.MeshBasicMaterial | undefined;
      if (wispMat) wispMat.color.setHex(cfg.colorHex);
      slot.group.visible = true;
      slot.group.position.set(
        item.x,
        item.y + Math.sin(time * 2.4 + i) * 0.06,
        item.z,
      );
      slot.group.rotation.y = time * 1.1 + i * 0.7;
    }
    if (evacZone) {
      evacGroup.visible = true;
      evacGroup.position.set(evacZone.x, evacZone.y, evacZone.z);
      evacTruckProp.visible = evacZone.type === 'road_truck';
      evacRing.scale.setScalar(1 + Math.sin(time * 3.0) * 0.04);
    } else {
      evacGroup.visible = false;
    }
  };

  const syncTrainingGates: WorldHandles['syncTrainingGates'] = (
    course,
    started,
    finished,
    time,
  ) => {
    if (!course) {
      trainingGroup.visible = false;
      return;
    }
    trainingGroup.visible = true;
    trainStartArch.position.set(course.startGate.x, course.startGate.y, course.startGate.z);
    trainStartArch.rotation.y = course.startPos.yaw;
    trainStartArch.visible = !started;

    trainFinishArch.position.set(course.finishGate.x, course.finishGate.y, course.finishGate.z);
    trainFinishArch.rotation.y = course.startPos.yaw;
    trainFinishArch.visible = !finished;
    finishGateMat.emissiveIntensity = 0.7 + Math.sin(time * 4.0) * 0.22;
  };

  ps2Uniforms.uVertexSnap.value = 0.65;

  return {
    keyLight,
    rimLight,
    hemiLight,
    accentLights,
    checkpointVisuals,
    pendulums,
    summitHaloOuter: shrine.haloOuter,
    summitHaloInner: shrine.haloInner,
    summitEyeCore: shrine.eyeCore,
    portalToEndless,
    portalToMain,
    handsRig: arms.handsRig,
    flashlightRig: chestFlashlight.rig,
    bodyRig: bodyRigHandles.root,
    leftHand: arms.leftArm,
    rightHand: arms.rightArm,
    leftHandSocket: arms.leftHandSocket,
    rightHandSocket: arms.rightHandSocket,
    setActiveWorld: (worldId: WorldId) => {
      mainGroup.visible = worldId === 'main';
      endlessGroup.visible = worldId === 'endless';
    },
    syncEndlessChunks,
    getActivePendulums: (worldId: WorldId) =>
      worldId === 'main' ? pendulums : endlessPendulums,
    setCutsceneMode: (inCutscene: boolean) => {
      bodyRigHandles.root.visible = !inCutscene;
      arms.handsRig.visible = !inCutscene;
      chestFlashlight.rig.visible = !inCutscene;
      dropZoneProps.group.visible = !inCutscene;
    },
    setSceneLightingOverride: (override: SceneLightingOverride | null) => {
      lightingOverride = override;
    },
    resetLifeBehaviors: () => {
      lifeDirector.reset();
      flashReachTimer = -1;
      prevFlashTargetOn = false;
      flashActualOn = false;
    },
    updateAtmosphere,
    updateParticles,
    spawnBurst,
    updateShadowFocus,
    applyLightingAndShadows,
    updateBodyAnimation,
    reloadCharacterClips: () => {
      bodyAnim.reloadClips();
    },
    syncExtractionVisuals,
    syncTrainingGates,
    dispose: () => {
      for (const entry of activeChunkGroups.values()) {
        entry.slopeGeos.forEach((g) => g.dispose());
      }
      activeChunkGroups.clear();
      disposables.forEach((d) => d.dispose());
    },
  };
}

function createBreathMistTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(235, 244, 255, 0.85)');
  grad.addColorStop(0.45, 'rgba(210, 224, 240, 0.42)');
  grad.addColorStop(1, 'rgba(200, 215, 232, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildRuinProp(
  parent: THREE.Group,
  ruin: RuinProp,
  materials: MaterialLibrary,
  _boxGeo: THREE.BufferGeometry,
  rubbleGeo: THREE.BufferGeometry,
  rebarGeo: THREE.BufferGeometry,
  disposables: { dispose: () => void }[],
): void {
  const mat = materials[ruin.materialKey];
  const group = new THREE.Group();
  group.position.set(ruin.x, ruin.y, ruin.z);
  group.rotation.set(ruin.rx, ruin.ry, ruin.rz);

  if (ruin.kind === 'rubble_mound') {
    for (let i = 0; i < 5; i++) {
      const rock = new THREE.Mesh(rubbleGeo, mat);
      const ang = i * 1.28;
      const dist = i === 0 ? 0 : 0.26 * ruin.sx;
      const ox = Math.cos(ang) * dist * 0.6;
      const oz = Math.sin(ang) * dist * 0.6;
      const hFrac = i === 0 ? 1.0 : 0.72 - i * 0.08;
      rock.position.set(ox, ruin.sy * 0.26 * hFrac, oz);
      rock.scale.set(
        ruin.sx * 0.62 * hFrac,
        ruin.sy * 0.76 * hFrac,
        ruin.sz * 0.62 * hFrac,
      );
      rock.rotation.set(i * 0.7, i * 1.1, 0.3);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    }
  } else if (ruin.kind === 'broken_truss') {
    // Low-poly Warren steel truss: top & bottom faceted chords + zig-zag diagonal bracing
    const len = ruin.sx;
    const chordGeo = new THREE.CylinderGeometry(0.11, 0.11, len, 6);
    const diagGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.48, 5);
    const gussetGeo = new THREE.OctahedronGeometry(0.16, 0);
    disposables.push(chordGeo, diagGeo, gussetGeo);

    for (const cy of [0, 1.05]) {
      const chord = new THREE.Mesh(chordGeo, mat);
      chord.rotation.z = Math.PI / 2;
      chord.position.set(0, cy, 0);
      chord.castShadow = true;
      chord.receiveShadow = true;
      group.add(chord);
    }

    const bays = Math.max(4, Math.floor(len / 1.5));
    const step = (len * 0.9) / bays;
    for (let b = 0; b < bays; b++) {
      const bx = -len * 0.45 + (b + 0.5) * step;
      const strut = new THREE.Mesh(diagGeo, mat);
      strut.position.set(bx, 0.525, 0);
      strut.rotation.z = b % 2 === 0 ? 0.68 : -0.68;
      strut.castShadow = true;
      group.add(strut);

      const node = new THREE.Mesh(gussetGeo, materials.rust);
      node.position.set(bx, b % 2 === 0 ? 1.05 : 0, 0);
      group.add(node);
    }
  } else if (ruin.kind === 'bent_girder') {
    // Faceted I-beam flange + central web with slight twist
    const h = ruin.sy;
    const webGeo = new THREE.CylinderGeometry(0.075, 0.085, h, 4);
    const flangeGeo = new THREE.CylinderGeometry(0.13, 0.14, h, 6);
    disposables.push(webGeo, flangeGeo);
    const web = new THREE.Mesh(webGeo, mat);
    web.scale.set(0.65, 1, 1.6);
    web.castShadow = true;
    group.add(web);
    for (const fz of [-0.14, 0.14]) {
      const flange = new THREE.Mesh(flangeGeo, mat);
      flange.scale.set(1.5, 1, 0.42);
      flange.position.set(0, 0, fz);
      flange.castShadow = true;
      group.add(flange);
    }
  } else {
    // Tilted fractured concrete roof slab with jagged edges + exposed rebar
    const slabShape = new THREE.Shape();
    const hw = ruin.sx * 0.5;
    const hd = ruin.sz * 0.5;
    slabShape.moveTo(-hw * 0.92, -hd);
    slabShape.lineTo(hw * 0.85, -hd * 0.95);
    slabShape.lineTo(hw, -hd * 0.25);
    slabShape.lineTo(hw * 0.78, hd * 0.42);
    slabShape.lineTo(hw * 0.96, hd * 0.92);
    slabShape.lineTo(-hw * 0.65, hd);
    slabShape.lineTo(-hw, hd * 0.35);
    slabShape.closePath();

    const slabGeo = new THREE.ExtrudeGeometry(slabShape, {
      depth: ruin.sy,
      bevelEnabled: false,
    });
    slabGeo.rotateX(Math.PI / 2);
    slabGeo.center();
    disposables.push(slabGeo);

    const slab = new THREE.Mesh(slabGeo, mat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    if (ruin.kind === 'tilted_slab') {
      for (let i = -1; i <= 1; i++) {
        const rebar = new THREE.Mesh(rebarGeo, materials.rust);
        rebar.rotation.z = Math.PI / 2 - 0.18;
        rebar.position.set(ruin.sx * 0.48, 0, i * ruin.sz * 0.24);
        group.add(rebar);
      }
    }
  }

  parent.add(group);
}

function buildPortalArch(
  portal: PortalDef,
  glowColor: number,
  materials: MaterialLibrary,
  disposables: { dispose: () => void }[],
): PortalVisual {
  const group = new THREE.Group();
  group.position.set(portal.x, portal.y, portal.z);
  group.rotation.y = portal.yaw;

  const plinthGeo = new THREE.CylinderGeometry(1.75, 2.05, 0.24, 8);
  const outerGeo = new THREE.TorusGeometry(1.48, 0.14, 6, 12);
  const innerGeo = new THREE.TorusGeometry(1.16, 0.075, 6, 10);
  const discGeo = new THREE.CircleGeometry(1.12, 12);

  const glowMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: new THREE.Color(glowColor),
    emissiveIntensity: 1.85,
    roughness: 0.25,
    metalness: 0.2,
    flatShading: true,
  });
  const discMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  disposables.push(plinthGeo, outerGeo, innerGeo, discGeo, glowMat, discMat);

  const plinth = new THREE.Mesh(plinthGeo, materials.concrete);
  plinth.position.set(0, 0.12, 0);
  plinth.receiveShadow = true;
  group.add(plinth);

  const outerRing = new THREE.Mesh(outerGeo, materials.darkIron);
  outerRing.position.set(0, 1.72, 0);
  outerRing.castShadow = true;
  group.add(outerRing);

  const innerRing = new THREE.Mesh(innerGeo, glowMat);
  innerRing.position.set(0, 1.72, 0);
  group.add(innerRing);

  const coreDisc = new THREE.Mesh(discGeo, discMat);
  coreDisc.position.set(0, 1.72, 0);
  group.add(coreDisc);

  return { group, outerRing, innerRing, coreDisc };
}

function buildSlopeGeometry(slope: WorldSlope): THREE.BufferGeometry {
  const hw = slope.w * 0.5;
  const x0 = slope.x - hw;
  const x1 = slope.x + hw;
  const z0 = slope.startZ;
  const z1 = slope.endZ;
  const y0Top = slope.startY;
  const y1Top = slope.endY;
  const y0Bot = y0Top - slope.thickness;
  const y1Bot = y1Top - slope.thickness;

  const corners = [
    [x0, y0Top, z0],
    [x1, y0Top, z0],
    [x1, y1Top, z1],
    [x0, y1Top, z1],
    [x0, y0Bot, z0],
    [x1, y0Bot, z0],
    [x1, y1Bot, z1],
    [x0, y1Bot, z1],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushQuad = (a: number, b: number, c: number, d: number, uScale = 1, vScale = 1) => {
    const va = corners[a];
    const vb = corners[b];
    const vc = corners[c];
    const vd = corners[d];
    positions.push(...va, ...vb, ...vc, ...va, ...vc, ...vd);
    uvs.push(0, 0, uScale, 0, uScale, vScale, 0, 0, uScale, vScale, 0, vScale);
  };

  const spanLen = Math.hypot(z1 - z0, y1Top - y0Top);
  pushQuad(0, 1, 2, 3, slope.w * 0.4, spanLen * 0.4);
  pushQuad(7, 6, 5, 4, slope.w * 0.4, spanLen * 0.4);
  pushQuad(4, 0, 3, 7, spanLen * 0.4, slope.thickness * 0.5);
  pushQuad(1, 5, 6, 2, spanLen * 0.4, slope.thickness * 0.5);
  pushQuad(4, 5, 1, 0, slope.w * 0.4, slope.thickness * 0.5);
  pushQuad(3, 2, 6, 7, slope.w * 0.4, slope.thickness * 0.5);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function buildIndustrialArch(
  materials: MaterialLibrary,
  spanWidth: number,
  disposables: { dispose: () => void }[],
): THREE.Group {
  const group = new THREE.Group();
  const postX = spanWidth * 0.5 - 0.24;
  const plinthGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.38, 6);
  const postGeo = new THREE.CylinderGeometry(0.22, 0.26, 4.2, 6);
  const beamGeo = new THREE.CylinderGeometry(0.28, 0.28, spanWidth + 0.4, 6);
  const braceGeo = new THREE.CylinderGeometry(0.11, 0.12, Math.min(1.4, spanWidth * 0.32), 5);
  const rivetPlateGeo = new THREE.OctahedronGeometry(0.24, 0);
  disposables.push(plinthGeo, postGeo, beamGeo, braceGeo, rivetPlateGeo);

  for (const sx of [-postX, postX]) {
    const plinth = new THREE.Mesh(plinthGeo, materials.concrete);
    plinth.position.set(sx, 0.19, 0);
    group.add(plinth);

    const post = new THREE.Mesh(postGeo, materials.darkIron);
    post.position.set(sx, 2.1, 0);
    post.castShadow = true;
    group.add(post);

    const gusset = new THREE.Mesh(rivetPlateGeo, materials.rust);
    gusset.position.set(sx, 4.18, 0);
    gusset.scale.set(1.2, 1.0, 1.3);
    group.add(gusset);
  }

  const topBeam = new THREE.Mesh(beamGeo, materials.rust);
  topBeam.rotation.z = Math.PI / 2;
  topBeam.position.set(0, 4.25, 0);
  topBeam.castShadow = true;
  group.add(topBeam);

  if (spanWidth >= 3.0) {
    const braceOffset = postX - 0.45;
    const braceL = new THREE.Mesh(braceGeo, materials.hazard);
    braceL.position.set(-braceOffset, 3.6, 0);
    braceL.rotation.z = -Math.PI / 4;
    group.add(braceL);

    const braceR = new THREE.Mesh(braceGeo, materials.hazard);
    braceR.position.set(braceOffset, 3.6, 0);
    braceR.rotation.z = Math.PI / 4;
    group.add(braceR);
  }

  return group;
}

function buildCheckpointBeacon(
  active: boolean,
  materials: MaterialLibrary,
  disposables: { dispose: () => void }[],
): {
  group: THREE.Group;
  core: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const baseGeo = new THREE.CylinderGeometry(0.42, 0.52, 0.35, 6);
  const stemGeo = new THREE.CylinderGeometry(0.12, 0.16, 1.8, 6);
  const cageGeo = new THREE.CylinderGeometry(0.32, 0.28, 0.65, 6, 1, true);
  const coreGeo = new THREE.OctahedronGeometry(0.2, 0);
  disposables.push(baseGeo, stemGeo, cageGeo, coreGeo);

  const base = new THREE.Mesh(baseGeo, materials.concrete);
  base.position.y = 0.175;
  group.add(base);

  const stem = new THREE.Mesh(stemGeo, materials.darkIron);
  stem.position.y = 1.05;
  group.add(stem);

  const cage = new THREE.Mesh(cageGeo, materials.rust);
  cage.position.y = 2.05;
  group.add(cage);

  const coreMat = new THREE.MeshStandardMaterial({
    color: active ? 0xf2a649 : 0x4b636b,
    emissive: new THREE.Color(active ? 0xd97724 : 0x26383e),
    emissiveIntensity: active ? 2.2 : 0.85,
    roughness: 0.3,
    metalness: 0.1,
    flatShading: true,
  });
  disposables.push(coreMat);

  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 2.05;
  group.add(core);

  return { group, core, coreMat };
}

function buildSummitShrine(
  materials: MaterialLibrary,
  disposables: { dispose: () => void }[],
): {
  group: THREE.Group;
  haloOuter: THREE.Mesh;
  haloInner: THREE.Mesh;
  eyeCore: THREE.Mesh;
} {
  const group = new THREE.Group();
  const plinthGeo = new THREE.CylinderGeometry(1.7, 2.1, 0.45, 8);
  const ringOuterGeo = new THREE.TorusGeometry(2.1, 0.14, 6, 12);
  const ringInnerGeo = new THREE.TorusGeometry(1.4, 0.1, 6, 10);
  const eyeGeo = new THREE.OctahedronGeometry(0.55, 0);
  disposables.push(plinthGeo, ringOuterGeo, ringInnerGeo, eyeGeo);

  const plinth = new THREE.Mesh(plinthGeo, materials.concrete);
  plinth.position.y = 0.22;
  group.add(plinth);

  const haloOuter = new THREE.Mesh(ringOuterGeo, materials.rust);
  haloOuter.position.y = 2.6;
  group.add(haloOuter);

  const haloInner = new THREE.Mesh(ringInnerGeo, materials.darkIron);
  haloInner.position.y = 2.6;
  group.add(haloInner);

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffc069,
    emissive: new THREE.Color(0xe67e22),
    emissiveIntensity: 2.6,
    roughness: 0.2,
    metalness: 0.3,
    flatShading: true,
  });
  disposables.push(eyeMat);

  const eyeCore = new THREE.Mesh(eyeGeo, eyeMat);
  eyeCore.position.y = 2.6;
  group.add(eyeCore);

  return { group, haloOuter, haloInner, eyeCore };
}

function buildArticulatedArms(disposables: { dispose: () => void }[]): {
  handsRig: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftFingerPivots: THREE.Group[];
  rightFingerPivots: THREE.Group[];
  leftThumbPivot: THREE.Group;
  rightThumbPivot: THREE.Group;
  leftHandSocket: THREE.Group;
  rightHandSocket: THREE.Group;
} {
  const handsRig = new THREE.Group();

  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x8f1d22,
    roughness: 0.84,
    metalness: 0.05,
    flatShading: false,
  });
  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0x1c1a1d,
    roughness: 0.78,
    metalness: 0.08,
    flatShading: false,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xb4846b,
    roughness: 0.72,
    metalness: 0.04,
    flatShading: false,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc29379,
    roughness: 0.72,
    metalness: 0.04,
    flatShading: false,
  });
  const implantMat = new THREE.MeshStandardMaterial({
    color: 0x3b8f7a,
    emissive: new THREE.Color(0x44d2a8),
    emissiveIntensity: 1.85,
    roughness: 0.25,
    metalness: 0.35,
    flatShading: false,
  });

  // Shoulder-pivot anchored at (0,0,0) -> red short sleeve down to -0.13 -> bare muscular bicep/forearm to hand
  const shoulderCapGeo = new THREE.SphereGeometry(0.058, 8, 6);
  const sleeveGeo = new THREE.CylinderGeometry(0.054, 0.052, 0.13, 7, 1);
  const upperGeo = new THREE.CylinderGeometry(0.047, 0.042, 0.11, 7, 1);
  const elbowSphereGeo = new THREE.SphereGeometry(0.044, 8, 6);
  const foreGeo = new THREE.CylinderGeometry(0.045, 0.032, 0.21, 7, 1);
  const wristWrapGeo = new THREE.CylinderGeometry(0.035, 0.033, 0.045, 8, 1);
  const implantBandGeo = new THREE.TorusGeometry(0.036, 0.006, 6, 8);
  const implantNodeGeo = new THREE.OctahedronGeometry(0.012, 0);
  const wristJointGeo = new THREE.SphereGeometry(0.032, 7, 5);
  const palmGeo = new THREE.CylinderGeometry(0.036, 0.041, 0.095, 6, 1);
  const knuckleGeo = new THREE.SphereGeometry(0.011, 6, 5);
  const fingerProxGeo = new THREE.CylinderGeometry(0.012, 0.015, 0.046, 6, 1);
  const fingerTipGeo = new THREE.SphereGeometry(0.011, 6, 5);
  const thumbGeo = new THREE.CylinderGeometry(0.011, 0.014, 0.044, 6, 1);

  disposables.push(
    jacketMat,
    wrapMat,
    gloveMat,
    skinMat,
    implantMat,
    shoulderCapGeo,
    sleeveGeo,
    upperGeo,
    elbowSphereGeo,
    foreGeo,
    wristWrapGeo,
    implantBandGeo,
    implantNodeGeo,
    wristJointGeo,
    palmGeo,
    knuckleGeo,
    fingerProxGeo,
    fingerTipGeo,
    thumbGeo,
  );

  const makeArticulatedArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();

    const shoulderCap = new THREE.Mesh(shoulderCapGeo, jacketMat);
    shoulder.add(shoulderCap);

    const shortSleeve = new THREE.Mesh(sleeveGeo, jacketMat);
    shortSleeve.rotation.x = Math.PI / 2;
    shortSleeve.position.set(0, 0, -0.065);
    shoulder.add(shortSleeve);

    const upper = new THREE.Mesh(upperGeo, skinMat);
    upper.rotation.x = Math.PI / 2;
    upper.position.set(0, 0, -0.17);
    shoulder.add(upper);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, 0, -0.22);
    shoulder.add(forearmPivot);

    const elbowJoint = new THREE.Mesh(elbowSphereGeo, skinMat);
    forearmPivot.add(elbowJoint);

    const forearm = new THREE.Mesh(foreGeo, skinMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, 0, -0.105);
    forearmPivot.add(forearm);

    const wristWrap = new THREE.Mesh(wristWrapGeo, wrapMat);
    wristWrap.rotation.x = Math.PI / 2;
    wristWrap.scale.set(1.04, 1.0, 0.94);
    wristWrap.position.set(0, 0, -0.225);
    forearmPivot.add(wristWrap);

    if (side === -1) {
      const band = new THREE.Mesh(implantBandGeo, wrapMat);
      band.position.set(0, 0, -0.205);
      forearmPivot.add(band);

      const node = new THREE.Mesh(implantNodeGeo, implantMat);
      node.scale.set(1.1, 0.55, 1.35);
      node.position.set(0, 0.036, -0.205);
      forearmPivot.add(node);
    }

    const wristJoint = new THREE.Mesh(wristJointGeo, skinMat);
    wristJoint.scale.set(1.12, 0.78, 1.0);
    wristJoint.position.set(0, 0, -0.275);
    forearmPivot.add(wristJoint);

    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.rotation.x = Math.PI / 2;
    palm.scale.set(1.16, 1.0, 0.54);
    palm.position.set(0, 0.004, -0.325);
    forearmPivot.add(palm);

    // Hinged knuckle pivots so all 4 fingers + thumb curl realistically
    const fingerPivots: THREE.Group[] = [];
    const fingerOffsets = [-0.027, -0.009, 0.009, 0.027];
    for (let f = 0; f < fingerOffsets.length; f++) {
      const fx = fingerOffsets[f] * -side;
      const fp = new THREE.Group();
      fp.position.set(fx, 0.011, -0.368);

      const knuckle = new THREE.Mesh(knuckleGeo, gloveMat);
      fp.add(knuckle);

      const prox = new THREE.Mesh(fingerProxGeo, skinMat);
      prox.rotation.x = Math.PI / 2;
      prox.scale.set(0.88, 1.0, 0.85);
      prox.position.set(0, 0, -0.022);
      fp.add(prox);

      const tip = new THREE.Mesh(fingerTipGeo, skinMat);
      tip.scale.set(0.95, 0.9, 1.45);
      tip.position.set(0, -0.006, -0.048);
      fp.add(tip);

      forearmPivot.add(fp);
      fingerPivots.push(fp);
    }

    const thumbPivot = new THREE.Group();
    thumbPivot.position.set(-side * 0.041, -0.002, -0.312);

    const thumbBase = new THREE.Mesh(knuckleGeo, gloveMat);
    thumbPivot.add(thumbBase);

    const thumb = new THREE.Mesh(thumbGeo, skinMat);
    thumb.rotation.set(Math.PI / 2, 0, side * 0.28);
    thumb.position.set(-side * 0.011, -0.004, -0.022);
    thumbPivot.add(thumb);

    const thumbTip = new THREE.Mesh(fingerTipGeo, skinMat);
    thumbTip.position.set(-side * 0.018, -0.008, -0.044);
    thumbPivot.add(thumbTip);

    forearmPivot.add(thumbPivot);

    // Future-ready empty item attachment socket in the palm (no weapon/gadget meshes attached yet)
    const handSocket = new THREE.Group();
    handSocket.name = side === -1 ? 'leftHandSocket' : 'rightHandSocket';
    handSocket.position.set(0, -0.015, -0.325);
    forearmPivot.add(handSocket);

    return { shoulder, forearmPivot, fingerPivots, thumbPivot, handSocket };
  };

  const left = makeArticulatedArm(-1);
  const right = makeArticulatedArm(1);
  handsRig.add(left.shoulder, right.shoulder);

  return {
    handsRig,
    leftArm: left.shoulder,
    rightArm: right.shoulder,
    leftForearmPivot: left.forearmPivot,
    rightForearmPivot: right.forearmPivot,
    leftFingerPivots: left.fingerPivots,
    rightFingerPivots: right.fingerPivots,
    leftThumbPivot: left.thumbPivot,
    rightThumbPivot: right.thumbPivot,
    leftHandSocket: left.handSocket,
    rightHandSocket: right.handSocket,
  };
}

function buildStreetLightPole(
  materials: MaterialLibrary,
  disposables: { dispose: () => void }[],
): {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();

  const plinthGeo = new THREE.CylinderGeometry(0.16, 0.24, 0.45, 6);
  const shaftGeo = new THREE.CylinderGeometry(0.065, 0.125, 5.1, 6);
  const knuckleGeo = new THREE.SphereGeometry(0.085, 6, 5);
  const armGeo = new THREE.CylinderGeometry(0.045, 0.06, 1.38, 6);
  const hoodGeo = new THREE.CylinderGeometry(0.14, 0.30, 0.18, 6);
  const bulbGeo = new THREE.SphereGeometry(0.14, 8, 6);
  const coneGeo = new THREE.CylinderGeometry(0.16, 2.2, 5.1, 10, 1, true);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffd18c,
    emissive: new THREE.Color(0xff9f38),
    emissiveIntensity: 0.2,
    roughness: 0.25,
    metalness: 0.08,
    flatShading: true,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffb259,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  disposables.push(
    plinthGeo,
    shaftGeo,
    knuckleGeo,
    armGeo,
    hoodGeo,
    bulbGeo,
    coneGeo,
    bulbMat,
    glowMat,
  );

  const plinth = new THREE.Mesh(plinthGeo, materials.concrete);
  plinth.position.set(0, 0.225, 0);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const shaft = new THREE.Mesh(shaftGeo, materials.darkIron);
  shaft.position.set(0, 2.55, 0);
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  const knuckle = new THREE.Mesh(knuckleGeo, materials.rust);
  knuckle.position.set(0, 5.1, 0);
  group.add(knuckle);

  const arm = new THREE.Mesh(armGeo, materials.darkIron);
  arm.rotation.x = Math.PI / 2 - 0.14;
  arm.position.set(0, 5.22, 0.68);
  arm.castShadow = true;
  group.add(arm);

  const hood = new THREE.Mesh(hoodGeo, materials.darkIron);
  hood.position.set(0, 5.31, 1.35);
  hood.castShadow = true;
  group.add(hood);

  const bulb = new THREE.Mesh(bulbGeo, bulbMat);
  bulb.scale.set(1.0, 0.65, 1.45);
  bulb.position.set(0, 5.19, 1.35);
  group.add(bulb);

  const glowCone = new THREE.Mesh(coneGeo, glowMat);
  glowCone.position.set(0, 2.65, 1.35);
  group.add(glowCone);

  return { group, bulbMat, glowMat };
}

function buildChestFlashlight(disposables: { dispose: () => void }[]): {
  rig: THREE.Group;
  spotLight: THREE.SpotLight;
  target: THREE.Object3D;
  lensMat: THREE.MeshStandardMaterial;
} {
  const rig = new THREE.Group();
  rig.position.set(-0.20, -0.24, -0.18);

  const bodyGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.11, 8);
  const bezelGeo = new THREE.CylinderGeometry(0.028, 0.023, 0.024, 8);
  const lensGeo = new THREE.SphereGeometry(0.023, 8, 6);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1b1f26,
    roughness: 0.45,
    metalness: 0.6,
    flatShading: true,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e0,
    emissive: new THREE.Color(0xffe6b8),
    emissiveIntensity: 0.05,
    roughness: 0.2,
    metalness: 0.1,
    flatShading: true,
  });

  disposables.push(bodyGeo, bezelGeo, lensGeo, bodyMat, lensMat);

  const barrel = new THREE.Mesh(bodyGeo, bodyMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, -0.02);
  rig.add(barrel);

  const bezel = new THREE.Mesh(bezelGeo, bodyMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0, -0.08);
  rig.add(bezel);

  const lens = new THREE.Mesh(lensGeo, lensMat);
  lens.scale.set(1, 1, 0.35);
  lens.position.set(0, 0, -0.09);
  rig.add(lens);

  const target = new THREE.Object3D();
  target.position.set(0.03, -0.24, -14.0);
  rig.add(target);

  const spotLight = new THREE.SpotLight(
    0xfff1d6,
    0,
    48,
    Math.PI * 0.24,
    0.52,
    1.05,
  );
  spotLight.castShadow = false;
  spotLight.position.set(0, 0, -0.09);
  spotLight.target = target;
  spotLight.visible = false;
  rig.add(spotLight);

  return { rig, spotLight, target, lensMat };
}

function buildDropZoneCampaignProps(disposables: { dispose: () => void }[]): {
  group: THREE.Group;
  flareMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();

  const packMat = new THREE.MeshStandardMaterial({
    color: 0x3b444c,
    roughness: 0.78,
    metalness: 0.08,
    flatShading: true,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xd9873c,
    roughness: 0.55,
    metalness: 0.12,
    flatShading: true,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x191d22,
    roughness: 0.82,
    metalness: 0.06,
    flatShading: true,
  });
  const flareBodyMat = new THREE.MeshStandardMaterial({
    color: 0x5c261d,
    roughness: 0.6,
    metalness: 0.15,
    flatShading: true,
  });
  const flareMat = new THREE.MeshStandardMaterial({
    color: 0xffb35c,
    emissive: new THREE.Color(0xff7626),
    emissiveIntensity: 1.6,
    roughness: 0.25,
    metalness: 0.05,
    flatShading: true,
  });
  const emberGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff8a36,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  const packBodyGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.46, 8);
  const packLidGeo = new THREE.IcosahedronGeometry(0.18, 0);
  const packStripeGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.085, 8);
  const packStrapGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.34, 6);
  const flareCylGeo = new THREE.CylinderGeometry(0.026, 0.028, 0.22, 7);
  const flareTipGeo = new THREE.ConeGeometry(0.032, 0.065, 7);
  const emberHaloGeo = new THREE.SphereGeometry(0.11, 7, 6);

  disposables.push(
    packMat,
    stripeMat,
    strapMat,
    flareBodyMat,
    flareMat,
    emberGlowMat,
    packBodyGeo,
    packLidGeo,
    packStripeGeo,
    packStrapGeo,
    flareCylGeo,
    flareTipGeo,
    emberHaloGeo,
  );

  // Tossed runner backpack resting flush on the +15m concrete drop platform
  const pack = new THREE.Group();
  pack.position.set(1.3, 15.13, 11.75);
  pack.rotation.set(1.36, 0.58, 0.42);

  const packBody = new THREE.Mesh(packBodyGeo, packMat);
  packBody.scale.set(1.05, 1.0, 0.72);
  packBody.castShadow = true;
  packBody.receiveShadow = true;
  pack.add(packBody);

  const packLid = new THREE.Mesh(packLidGeo, packMat);
  packLid.position.set(0, 0.2, 0.01);
  packLid.scale.set(1.02, 0.48, 0.72);
  packLid.castShadow = true;
  pack.add(packLid);

  const packStripe = new THREE.Mesh(packStripeGeo, stripeMat);
  packStripe.scale.set(1.08, 1.0, 0.76);
  packStripe.position.y = 0.06;
  pack.add(packStripe);

  for (const sx of [-0.11, 0.11]) {
    const strap = new THREE.Mesh(packStrapGeo, strapMat);
    strap.position.set(sx, 0.01, -0.13);
    strap.rotation.x = 0.18;
    pack.add(strap);
  }
  group.add(pack);

  // Pair of fizzing tactical amber chem-flares marking the +15m drop zone perimeter
  const flarePlacements = [
    { x: 3.12, y: 15.028, z: 13.45, ry: 0.42 },
    { x: 4.02, y: 15.028, z: 14.28, ry: -0.78 },
  ];
  for (const fp of flarePlacements) {
    const flare = new THREE.Group();
    flare.position.set(fp.x, fp.y, fp.z);
    flare.rotation.set(0, fp.ry, Math.PI / 2);

    const tube = new THREE.Mesh(flareCylGeo, flareBodyMat);
    tube.castShadow = true;
    flare.add(tube);

    const tip = new THREE.Mesh(flareTipGeo, flareMat);
    tip.position.y = 0.138;
    flare.add(tip);

    const halo = new THREE.Mesh(emberHaloGeo, emberGlowMat);
    halo.position.y = 0.15;
    flare.add(halo);

    group.add(flare);
  }

  return { group, flareMat };
}

function buildDistantPatrolChopper(disposables: { dispose: () => void }[]): {
  group: THREE.Group;
  rotor: THREE.Group;
  strobeMat: THREE.MeshBasicMaterial;
  beamMat: THREE.MeshBasicMaterial;
  ps2HeliRig: Ps2HelicopterInstance | null;
} {
  const group = new THREE.Group();
  const placeholder = new THREE.Group();
  group.add(placeholder);

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1e242c,
    roughness: 0.62,
    metalness: 0.35,
    flatShading: true,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x263b47,
    emissive: new THREE.Color(0x16382b),
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.65,
    flatShading: true,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x101317,
    roughness: 0.72,
    metalness: 0.3,
    flatShading: true,
  });
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0xff4236 });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xbfd8ec,
    transparent: true,
    opacity: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const cabinGeo = new THREE.CylinderGeometry(0.95, 1.12, 3.6, 8);
  cabinGeo.rotateX(Math.PI / 2);
  const noseGeo = new THREE.ConeGeometry(0.94, 1.8, 8);
  const boomGeo = new THREE.CylinderGeometry(0.22, 0.38, 4.4, 7);
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.34, 0);
  finShape.lineTo(0.3, 0);
  finShape.lineTo(0.14, 1.15);
  finShape.lineTo(-0.22, 1.08);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.12,
    bevelEnabled: false,
  });
  finGeo.center();
  const skidGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.1, 6);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.42, 6);
  const bladeGeo = new THREE.CylinderGeometry(0.06, 0.14, 3.6, 4);
  const strobeGeo = new THREE.OctahedronGeometry(0.16, 0);
  const beamGeo = new THREE.CylinderGeometry(0.25, 4.4, 24.0, 10, 1, true);

  disposables.push(
    hullMat,
    glassMat,
    bladeMat,
    strobeMat,
    beamMat,
    cabinGeo,
    noseGeo,
    boomGeo,
    finGeo,
    skidGeo,
    hubGeo,
    bladeGeo,
    strobeGeo,
    beamGeo,
  );

  const cabin = new THREE.Mesh(cabinGeo, hullMat);
  cabin.scale.set(0.94, 0.88, 1.0);
  placeholder.add(cabin);

  const nose = new THREE.Mesh(noseGeo, glassMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.06, 2.15);
  placeholder.add(nose);

  const boom = new THREE.Mesh(boomGeo, hullMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 0.22, -3.2);
  placeholder.add(boom);

  const fin = new THREE.Mesh(finGeo, hullMat);
  fin.rotation.y = Math.PI / 2;
  fin.position.set(0, 0.82, -5.25);
  fin.rotation.x = -0.24;
  placeholder.add(fin);

  for (const sx of [-0.82, 0.82]) {
    const skid = new THREE.Mesh(skidGeo, bladeMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, -1.08, 0.15);
    placeholder.add(skid);
  }

  const rotor = new THREE.Group();
  rotor.position.set(0, 1.15, 0);
  const hub = new THREE.Mesh(hubGeo, bladeMat);
  rotor.add(hub);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.scale.set(0.35, 1, 1.1);
    const arm = new THREE.Group();
    arm.rotation.y = (b * Math.PI) / 2;
    blade.rotation.x = Math.PI / 2;
    blade.position.z = 1.8;
    arm.add(blade);
    rotor.add(arm);
  }
  placeholder.add(rotor);

  const strobe = new THREE.Mesh(strobeGeo, strobeMat);
  strobe.position.set(0, 1.42, -5.32);
  group.add(strobe);

  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(0, -11.6, 2.2);
  beam.rotation.set(0.32, 0, 0);
  group.add(beam);

  const chopperRig: {
    group: THREE.Group;
    rotor: THREE.Group;
    strobeMat: THREE.MeshBasicMaterial;
    beamMat: THREE.MeshBasicMaterial;
    ps2HeliRig: Ps2HelicopterInstance | null;
  } = { group, rotor, strobeMat, beamMat, ps2HeliRig: null };

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    void loadPs2HelicopterAsset()
      .then((template) => {
        if (!group.parent) return;
        const ps2HeliRig = createPs2HelicopterInstance(template, {
          noseDirection: '+Z',
          scale: 1.0,
          offset: { x: 0, y: 0, z: 0 },
        });
        placeholder.visible = false;
        strobe.position.set(
          ps2HeliRig.anchors.tailStrobe.x,
          ps2HeliRig.anchors.tailStrobe.y,
          ps2HeliRig.anchors.tailStrobe.z,
        );
        beam.position.set(
          ps2HeliRig.anchors.chin.x,
          ps2HeliRig.anchors.chin.y - 11.4,
          ps2HeliRig.anchors.chin.z + 2.8,
        );
        beam.rotation.set(-0.24, 0, 0);
        group.add(ps2HeliRig.group);
        disposables.push(...ps2HeliRig.disposables);
        chopperRig.ps2HeliRig = ps2HeliRig;
      })
      .catch(() => {
        // Keep procedural patrol chopper fallback if asset load fails.
      });
  }

  return chopperRig;
}

function buildLitStreetCorridor(
  materials: MaterialLibrary,
  disposables: { dispose: () => void }[],
): {
  group: THREE.Group;
  setWetness: (wetness: number) => void;
} {
  const group = new THREE.Group();

  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x1e232b,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const lanePaintMat = new THREE.MeshStandardMaterial({
    color: 0xb88b42,
    roughness: 0.85,
    metalness: 0.02,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x18222e,
    roughness: 0.12,
    metalness: 0.48,
    transparent: true,
    opacity: 0.0,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const wreckMat = new THREE.MeshStandardMaterial({
    color: 0x3b3532,
    roughness: 0.72,
    metalness: 0.35,
    flatShading: true,
  });
  const wreckWindowMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.35,
    metalness: 0.55,
    flatShading: true,
  });

  const roadGeo = new THREE.PlaneGeometry(11.4, 34.0);
  roadGeo.rotateX(-Math.PI / 2);
  const dashGeo = new THREE.PlaneGeometry(0.24, 1.75);
  dashGeo.rotateX(-Math.PI / 2);
  const curbGeo = new THREE.BoxGeometry(1.4, 0.14, 34.0);
  const puddleGeo = new THREE.CircleGeometry(1.15, 7);
  puddleGeo.rotateX(-Math.PI / 2);

  // Low-poly derelict street sedan silhouette
  const carHullGeo = new THREE.CylinderGeometry(0.62, 0.72, 3.6, 6);
  carHullGeo.rotateX(Math.PI / 2);
  const carCabinGeo = new THREE.CylinderGeometry(0.42, 0.58, 1.85, 6);
  carCabinGeo.rotateX(Math.PI / 2);
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 8);
  wheelGeo.rotateZ(Math.PI / 2);

  disposables.push(
    asphaltMat,
    lanePaintMat,
    puddleMat,
    wreckMat,
    wreckWindowMat,
    roadGeo,
    dashGeo,
    curbGeo,
    puddleGeo,
    carHullGeo,
    carCabinGeo,
    wheelGeo,
  );

  const road = new THREE.Mesh(roadGeo, asphaltMat);
  road.position.set(0, 0.022, -4.0);
  road.receiveShadow = true;
  group.add(road);

  for (const sx of [-6.4, 6.4]) {
    const curb = new THREE.Mesh(curbGeo, materials.concrete);
    curb.position.set(sx, 0.07, -4.0);
    curb.receiveShadow = true;
    group.add(curb);
  }

  for (let z = -18.5; z <= 10.5; z += 4.2) {
    const dash = new THREE.Mesh(dashGeo, lanePaintMat);
    dash.position.set(0, 0.032, z);
    dash.receiveShadow = true;
    group.add(dash);
  }

  const puddleCoords = [
    [-2.4, 6.5, 1.35],
    [2.8, 3.2, 1.15],
    [-1.2, -4.5, 1.5],
    [3.1, -11.5, 1.25],
  ];
  for (const [px, pz, sc] of puddleCoords) {
    const puddle = new THREE.Mesh(puddleGeo, puddleMat);
    puddle.position.set(px, 0.036, pz);
    puddle.scale.set(sc, 1, sc * 0.72);
    puddle.rotation.y = px;
    puddle.receiveShadow = true;
    group.add(puddle);
  }

  // Two abandoned sedans parked along the lit -15m street curbs (far clear of center route)
  const wrecks = [
    { x: -4.2, z: 3.8, ry: 0.14 },
    { x: 4.1, z: -9.5, ry: -3.02 },
  ];
  for (const w of wrecks) {
    const car = new THREE.Group();
    car.position.set(w.x, 0.42, w.z);
    car.rotation.y = w.ry;

    const hull = new THREE.Mesh(carHullGeo, wreckMat);
    hull.scale.set(1.35, 0.65, 1.0);
    hull.castShadow = true;
    hull.receiveShadow = true;
    car.add(hull);

    const cabin = new THREE.Mesh(carCabinGeo, wreckWindowMat);
    cabin.scale.set(1.18, 0.72, 1.0);
    cabin.position.set(0, 0.42, -0.15);
    cabin.castShadow = true;
    car.add(cabin);

    for (const [wx, wz] of [
      [-0.78, 1.05],
      [0.78, 1.05],
      [-0.78, -1.05],
      [0.78, -1.05],
    ]) {
      const wheel = new THREE.Mesh(wheelGeo, materials.darkIron);
      wheel.position.set(wx, -0.14, wz);
      car.add(wheel);
    }
    group.add(car);
  }

  const dryAsphalt = new THREE.Color(0x1e232b);
  const wetAsphalt = new THREE.Color(0x11161e);

  return {
    group,
    setWetness: (wetness: number) => {
      const w = Math.max(0, Math.min(1, wetness));
      asphaltMat.roughness = THREE.MathUtils.lerp(0.9, 0.2, w);
      asphaltMat.color.copy(dryAsphalt).lerp(wetAsphalt, w);
      puddleMat.opacity = w * 0.62;
      wreckMat.roughness = THREE.MathUtils.lerp(0.72, 0.24, w);
    },
  };
}

function buildClimbablesGeometry(
  parent: THREE.Group,
  pipes: ClimbPipeDef[],
  ladders: ClimbLadderDef[],
  fences: ClimbFenceDef[],
  materials: MaterialLibrary,
  disposables: { dispose: () => void }[],
): void {
  const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const insulatorGeo = new THREE.CylinderGeometry(0.045, 0.075, 0.14, 6);
  const wireMat = new THREE.LineBasicMaterial({ color: 0x16191e });

  const woodPoleMat = new THREE.MeshStandardMaterial({
    color: 0x453324,
    roughness: 0.92,
    metalness: 0.06,
    flatShading: true,
  });
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0x7a8b8e,
    roughness: 0.42,
    metalness: 0.22,
    flatShading: true,
  });

  // Procedural crisp diamond wire mesh CanvasTexture for chain-link fences (2 triangles per panel)
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    ctx.strokeStyle = '#6c7682';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(64, 64);
    ctx.moveTo(64, 0);
    ctx.lineTo(0, 64);
    ctx.moveTo(-32, 32);
    ctx.lineTo(32, 96);
    ctx.moveTo(32, -32);
    ctx.lineTo(96, 32);
    ctx.moveTo(32, -32);
    ctx.lineTo(-32, 32);
    ctx.moveTo(96, 32);
    ctx.lineTo(32, 96);
    ctx.stroke();
  }
  const fenceTex = new THREE.CanvasTexture(canvas);
  fenceTex.wrapS = THREE.RepeatWrapping;
  fenceTex.wrapT = THREE.RepeatWrapping;
  fenceTex.colorSpace = THREE.SRGBColorSpace;
  fenceTex.magFilter = THREE.NearestFilter;
  fenceTex.minFilter = THREE.NearestFilter;

  const fenceMeshMat = new THREE.MeshStandardMaterial({
    map: fenceTex,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.55,
    metalness: 0.48,
    flatShading: true,
  });

  disposables.push(
    unitCylGeo,
    unitBoxGeo,
    insulatorGeo,
    wireMat,
    woodPoleMat,
    ceramicMat,
    fenceTex,
    fenceMeshMat,
  );

  const utilityPoles: ClimbPipeDef[] = [];

  // 1. Drainpipes & Climbable Electric Utility Poles
  for (const pipe of pipes) {
    const h = pipe.topY - pipe.bottomY;
    const midY = (pipe.topY + pipe.bottomY) * 0.5;
    const isPole = pipe.kind === 'utility_pole';

    const shaft = new THREE.Mesh(
      unitCylGeo,
      isPole ? woodPoleMat : materials.darkIron,
    );
    shaft.position.set(pipe.x, midY, pipe.z);
    shaft.scale.set(pipe.radius, h, pipe.radius);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    parent.add(shaft);

    if (isPole) {
      utilityPoles.push(pipe);
      // Timber crossarm + ceramic insulator bells + climbing step pegs
      const crossarm = new THREE.Mesh(unitBoxGeo, woodPoleMat);
      crossarm.position.set(pipe.x, pipe.topY - 0.35, pipe.z);
      crossarm.scale.set(1.55, 0.12, 0.12);
      crossarm.castShadow = true;
      parent.add(crossarm);

      for (const ix of [-0.62, 0, 0.62]) {
        const ins = new THREE.Mesh(insulatorGeo, ceramicMat);
        ins.position.set(pipe.x + ix, pipe.topY - 0.22, pipe.z);
        parent.add(ins);
      }

      // Alternating metal climbing pegs starting above reach height
      for (let py = pipe.bottomY + 1.4, idx = 0; py < pipe.topY - 0.6; py += 0.45, idx++) {
        const side = idx % 2 === 0 ? -1 : 1;
        const peg = new THREE.Mesh(unitBoxGeo, materials.rust);
        peg.position.set(pipe.x + side * (pipe.radius + 0.08), py, pipe.z);
        peg.scale.set(0.16, 0.03, 0.04);
        parent.add(peg);
      }
    } else {
      // Drainpipe wall collars
      for (let py = pipe.bottomY + 0.55; py < pipe.topY - 0.25; py += 1.05) {
        const collar = new THREE.Mesh(unitCylGeo, materials.rust);
        collar.position.set(pipe.x, py, pipe.z);
        collar.scale.set(pipe.radius * 1.24, 0.07, pipe.radius * 1.24);
        parent.add(collar);

        if (pipe.isWallMounted && (pipe.mountNx || pipe.mountNz)) {
          const bracket = new THREE.Mesh(unitBoxGeo, materials.darkIron);
          bracket.position.set(
            pipe.x - (pipe.mountNx ?? 0) * 0.1,
            py,
            pipe.z - (pipe.mountNz ?? 0) * 0.1,
          );
          bracket.scale.set(0.16, 0.06, 0.16);
          parent.add(bracket);
        }
      }
    }
  }

  // Sagging overhead power lines linking utility poles (visual context only)
  for (let i = 0; i + 1 < utilityPoles.length; i++) {
    const a = utilityPoles[i];
    const b = utilityPoles[i + 1];
    for (const offset of [-0.6, 0.6]) {
      const pts: THREE.Vector3[] = [];
      const segs = 10;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const x = THREE.MathUtils.lerp(a.x + offset, b.x + offset, t);
        const z = THREE.MathUtils.lerp(a.z, b.z, t);
        const sag = Math.sin(t * Math.PI) * 0.72;
        const y = THREE.MathUtils.lerp(a.topY - 0.16, b.topY - 0.16, t) - sag;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      disposables.push(lineGeo);
      const wire = new THREE.Line(lineGeo, wireMat);
      parent.add(wire);
    }
  }

  // 2. Ladders (rails + crisp rungs + wall standoffs)
  for (const ladder of ladders) {
    const group = new THREE.Group();
    const h = ladder.topY - ladder.bottomY;
    const midY = (ladder.topY + ladder.bottomY) * 0.5;
    group.position.set(ladder.cx, midY, ladder.cz);
    group.rotation.y = Math.atan2(ladder.nx, ladder.nz);

    for (const sx of [-ladder.width * 0.5, ladder.width * 0.5]) {
      const rail = new THREE.Mesh(unitBoxGeo, materials.darkIron);
      rail.position.set(sx, 0.06, 0.06);
      rail.scale.set(0.055, h + 0.14, 0.055);
      rail.castShadow = true;
      group.add(rail);
    }

    const rungCount = Math.max(2, Math.floor(h / ladder.rungSpacing));
    for (let r = 0; r < rungCount; r++) {
      const ry = -h * 0.5 + 0.24 + r * ladder.rungSpacing;
      const rung = new THREE.Mesh(unitCylGeo, materials.ledgeRail);
      rung.rotation.z = Math.PI * 0.5;
      rung.position.set(0, ry, 0.06);
      rung.scale.set(0.022, ladder.width, 0.022);
      group.add(rung);
    }

    for (const sy of [-h * 0.35, h * 0.38]) {
      for (const sx of [-ladder.width * 0.5, ladder.width * 0.5]) {
        const bracket = new THREE.Mesh(unitBoxGeo, materials.rust);
        bracket.position.set(sx, sy, -0.02);
        bracket.scale.set(0.05, 0.06, 0.16);
        group.add(bracket);
      }
    }

    parent.add(group);
  }

  // 3. Chain-Link Security Fences (steel posts + rails + crisp diamond mesh plane)
  for (const fence of fences) {
    const group = new THREE.Group();
    const h = fence.topY - fence.bottomY;
    const width = fence.halfWidth * 2;
    const midY = (fence.topY + fence.bottomY) * 0.5;
    group.position.set(fence.cx, midY, fence.cz);
    group.rotation.y = Math.atan2(fence.nx, fence.nz);

    // Posts at ends & center
    for (const px of [-fence.halfWidth, 0, fence.halfWidth]) {
      const post = new THREE.Mesh(unitCylGeo, materials.darkIron);
      post.position.set(px, 0.03, 0);
      post.scale.set(0.052, h + 0.1, 0.052);
      post.castShadow = true;
      group.add(post);
    }

    // Top & bottom rails
    for (const ry of [-h * 0.5 + 0.06, h * 0.5]) {
      const rail = new THREE.Mesh(unitBoxGeo, materials.ledgeRail);
      rail.position.set(0, ry, 0);
      rail.scale.set(width, 0.06, 0.06);
      group.add(rail);
    }

    // Wire mesh panel
    const planeGeo = new THREE.PlaneGeometry(width, h);
    const uv = planeGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * width * 3.8, uv.getY(i) * h * 3.8);
    }
    disposables.push(planeGeo);
    const meshPanel = new THREE.Mesh(planeGeo, fenceMeshMat);
    meshPanel.castShadow = false;
    meshPanel.receiveShadow = true;
    group.add(meshPanel);

    if (fence.isElectrified) {
      const hvWireMat = new THREE.MeshStandardMaterial({
        color: 0xf4a536,
        emissive: 0x3bd4ff,
        emissiveIntensity: 0.72,
        roughness: 0.3,
        metalness: 0.6,
        flatShading: true,
      });
      const hvSignMat = new THREE.MeshStandardMaterial({
        color: 0xe6b82e,
        emissive: 0x4a2f00,
        emissiveIntensity: 0.45,
        roughness: 0.65,
        metalness: 0.1,
        flatShading: true,
      });
      disposables.push(hvWireMat, hvSignMat);

      // Ceramic standoffs on fence posts + glowing high-voltage conductor strands
      for (const px of [-fence.halfWidth, 0, fence.halfWidth]) {
        for (const wy of [-h * 0.18, h * 0.25, h * 0.48]) {
          const standoff = new THREE.Mesh(insulatorGeo, ceramicMat);
          standoff.rotation.x = Math.PI * 0.5;
          standoff.position.set(px, wy, 0);
          standoff.scale.setScalar(0.82);
          group.add(standoff);
        }
      }
      for (const wy of [-h * 0.18, h * 0.25, h * 0.48]) {
        const strand = new THREE.Mesh(unitCylGeo, hvWireMat);
        strand.rotation.z = Math.PI * 0.5;
        strand.position.set(0, wy, 0.04);
        strand.scale.set(0.015, width, 0.015);
        group.add(strand);
      }

      // Yellow/black high-voltage warning plaques mounted on both faces
      for (const zSide of [-0.07, 0.07]) {
        const sign = new THREE.Mesh(unitBoxGeo, hvSignMat);
        sign.position.set(0, 0.12, zSide);
        sign.scale.set(0.52, 0.34, 0.025);
        group.add(sign);

        const stripe = new THREE.Mesh(unitBoxGeo, materials.darkIron);
        stripe.position.set(0, 0.22, zSide + Math.sign(zSide) * 0.015);
        stripe.scale.set(0.46, 0.07, 0.01);
        group.add(stripe);
      }
    }

    parent.add(group);
  }
}

/**
 * High-rise San Heredio rooftop overlook at MENU_ROOFTOP_ORIGIN (-34, 24, 24)
 * overlooking the main courtyard, towers, and dusk horizon.
 * Used live inside the real world for the Title Screen and Main Menu.
 */
function buildMenuRooftopLandmark(
  parent: THREE.Group,
  materials: MaterialLibrary,
  disposables: { dispose: () => void }[],
): { group: THREE.Group; update: (dt: number, elapsed: number) => void } {
  const group = new THREE.Group();
  group.name = 'menu-rooftop-overlook';
  group.position.set(
    MENU_ROOFTOP_ORIGIN.x,
    MENU_ROOFTOP_ORIGIN.y,
    MENU_ROOFTOP_ORIGIN.z,
  );
  parent.add(group);

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const coneGeo = new THREE.ConeGeometry(0.16, 0.4, 6);
  disposables.push(boxGeo, cylGeo, coneGeo);

  const weatheredRoofMat = new THREE.MeshStandardMaterial({
    color: 0x3b4048,
    roughness: 0.94,
    metalness: 0.06,
    flatShading: true,
  });
  const tarPatchMat = new THREE.MeshStandardMaterial({
    color: 0x262930,
    roughness: 0.9,
    metalness: 0.08,
    flatShading: true,
  });
  const tankSteelMat = new THREE.MeshStandardMaterial({
    color: 0x5c636b,
    roughness: 0.72,
    metalness: 0.42,
    flatShading: true,
  });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x22262d });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff5a36 });
  disposables.push(weatheredRoofMat, tarPatchMat, tankSteelMat, wireMat, beaconMat);

  // Main tower shaft descending cleanly to ground y = 0
  const towerShaft = new THREE.Mesh(boxGeo, materials.concrete);
  towerShaft.scale.set(9.4, 23.4, 9.4);
  towerShaft.position.set(-0.4, -12.0, 0.4);
  towerShaft.castShadow = true;
  towerShaft.receiveShadow = true;
  group.add(towerShaft);

  // Cantilevered rooftop slab (12m x 12m, top flush at local y = 0 => world y = 24.0)
  const deckSlab = new THREE.Mesh(boxGeo, weatheredRoofMat);
  deckSlab.scale.set(12.0, 0.72, 12.0);
  deckSlab.position.set(0, -0.36, 0);
  deckSlab.castShadow = true;
  deckSlab.receiveShadow = true;
  group.add(deckSlab);

  // Gritty gravel & tar seams across concrete rooftop
  const patchDefs: [number, number, number, number][] = [
    [-1.4, -1.2, 4.2, 3.6],
    [2.1, -2.0, 3.1, 2.4],
    [1.4, 1.8, 3.6, 2.8],
  ];
  for (const [px, pz, pw, pd] of patchDefs) {
    const patch = new THREE.Mesh(boxGeo, tarPatchMat);
    patch.scale.set(pw, 0.03, pd);
    patch.position.set(px, 0.015, pz);
    patch.receiveShadow = true;
    group.add(patch);
  }

  // Perimeter parapet on West (-x), South (+z), and outer flanks — plus broken edge parapet & rubble beside Menu overlook
  const parapetSpecs: [number, number, number, number, number, number][] = [
    [-5.75, 0.34, 0, 0.5, 0.68, 12.0], // West wall
    [0, 0.34, 5.75, 12.0, 0.68, 0.5], // South wall
    [-4.2, 0.34, -5.75, 3.4, 0.68, 0.5], // Northwest wing wall
    [5.75, 0.34, 3.9, 0.5, 0.68, 4.2], // Southeast wing wall
    [1.8, 0.14, -5.75, 7.6, 0.28, 0.36], // Low northeast safety curb (never blocks skyline)
    [5.75, 0.14, -1.6, 0.36, 0.28, 6.8], // Low east safety curb
  ];
  for (const [px, py, pz, sx, sy, sz] of parapetSpecs) {
    const wall = new THREE.Mesh(boxGeo, materials.concrete);
    wall.scale.set(sx, sy, sz);
    wall.position.set(px, py, pz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  }

  // Shattered broken concrete parapet & exposed rebar + loose black cables at overlook edge
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.72,
    metalness: 0.18,
    flatShading: true,
  });
  const rubbleRockGeo = new THREE.DodecahedronGeometry(0.5, 0);
  const rebarGeo = new THREE.CylinderGeometry(0.015, 0.015, 1, 5);
  const smokeGeo = new THREE.IcosahedronGeometry(1.0, 0);
  const skylineMat = new THREE.MeshStandardMaterial({
    color: 0xa68560,
    roughness: 0.94,
    metalness: 0.04,
    flatShading: true,
  });
  const skylineMidMat = new THREE.MeshStandardMaterial({
    color: 0x7f6249,
    roughness: 0.95,
    metalness: 0.04,
    flatShading: true,
  });
  const skylineLitMat = new THREE.MeshStandardMaterial({
    color: 0xc69c6d,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xf6ce8a,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  disposables.push(
    cableMat,
    rubbleRockGeo,
    rebarGeo,
    smokeGeo,
    skylineMat,
    skylineMidMat,
    skylineLitMat,
    smokeMat,
  );

  // Mid-edge crumbled concrete parapet running beside Elias at hip/thigh height for close OTS framing
  const brokenParapetDefs: [number, number, number, number, number, number, number, number][] = [
    [-0.1, 0.36, -4.25, 1.55, 0.76, 0.44, 0.04, -0.06],
    [1.25, 0.34, -4.35, 1.35, 0.7, 0.48, -0.05, 0.08],
    [2.5, 0.44, -4.2, 1.25, 0.92, 0.5, 0.06, -0.04],
    [3.25, 0.47, -3.25, 0.56, 0.98, 1.85, -0.04, 0.1],
    [3.35, 0.4, -1.9, 0.52, 0.82, 1.25, 0.05, -0.08],
  ];
  for (const [bx, by, bz, sx, sy, sz, rx, ry] of brokenParapetDefs) {
    const slab = new THREE.Mesh(boxGeo, materials.concrete);
    slab.scale.set(sx, sy, sz);
    slab.position.set(bx, by, bz);
    slab.rotation.set(rx, ry, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);
  }

  // Jagged spalled concrete chunks + bent rusted rebar spikes protruding skyward
  const spallChunks: [number, number, number, number, number, number, number][] = [
    [0.35, 0.78, -4.22, 0.48, 0.28, 0.42, 0.3],
    [1.05, 0.74, -4.32, 0.44, 0.24, 0.36, -0.4],
    [2.85, 0.94, -3.88, 0.52, 0.32, 0.46, 0.7],
    [3.22, 0.96, -2.85, 0.46, 0.3, 0.42, 1.1],
    [1.9, 0.12, -3.95, 0.38, 0.16, 0.32, 0.5],
  ];
  for (const [cx, cy, cz, sx, sy, sz, ry] of spallChunks) {
    const chunk = new THREE.Mesh(rubbleRockGeo, materials.concrete);
    chunk.scale.set(sx, sy, sz);
    chunk.position.set(cx, cy, cz);
    chunk.rotation.set(0.18, ry, -0.14);
    chunk.castShadow = true;
    chunk.receiveShadow = true;
    group.add(chunk);
  }

  const edgeRebarSpecs: [number, number, number, number, number, number][] = [
    [0.68, 0.92, -4.28, 0.44, 0.22, -0.18],
    [0.98, 0.88, -4.36, 0.38, -0.16, 0.24],
    [3.16, 1.14, -3.45, 0.52, 0.08, -0.1],
    [3.28, 1.18, -3.05, 0.56, -0.12, 0.08],
    [3.32, 1.1, -2.62, 0.48, 0.14, -0.15],
    [3.24, 1.06, -2.25, 0.44, -0.06, 0.18],
  ];
  for (const [rx, ry, rz, len, rotX, rotZ] of edgeRebarSpecs) {
    const rod = new THREE.Mesh(rebarGeo, materials.rust);
    rod.scale.set(1.0, len, 1.0);
    rod.position.set(rx, ry, rz);
    rod.rotation.set(rotX, 0, rotZ);
    rod.castShadow = true;
    group.add(rod);
  }

  // Coiled & draped loose dark power cables over the shattered concrete edge
  const cableCurves: THREE.Vector3[][] = [
    [
      new THREE.Vector3(2.8, 0.94, -3.55),
      new THREE.Vector3(3.18, 1.0, -3.0),
      new THREE.Vector3(3.38, 0.92, -2.35),
      new THREE.Vector3(3.1, 0.7, -1.8),
    ],
    [
      new THREE.Vector3(2.96, 0.9, -3.85),
      new THREE.Vector3(3.34, 0.96, -3.2),
      new THREE.Vector3(3.45, 0.8, -2.55),
      new THREE.Vector3(3.3, 0.38, -2.05),
    ],
    [
      new THREE.Vector3(2.38, 0.84, -4.18),
      new THREE.Vector3(2.96, 0.88, -3.65),
      new THREE.Vector3(3.14, 0.68, -2.85),
      new THREE.Vector3(3.36, 0.86, -2.18),
    ],
  ];
  for (const pts of cableCurves) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 12, 0.022, 5, false);
    disposables.push(tubeGeo);
    const cable = new THREE.Mesh(tubeGeo, cableMat);
    cable.castShadow = true;
    group.add(cable);
  }

  // Distant ruined golden-hour San Heredio skyline & crane tower (strictly beyond world z = -122 arena edge or west x = -84)
  // Coordinates relative to MENU_ROOFTOP_ORIGIN (-34, 24, 24) => z_local <= -148 or x_local <= -58
  const distantCityBuildings: [number, number, number, number, number, number][] = [
    [-42, -10, -168, 10, 56, 10], // Tall under-construction tower on upper-left skyline
    [-56, -12, -182, 11, 46, 11],
    [-28, -14, -158, 9, 40, 9],
    [-18, -13, -176, 12, 48, 10],
    [-6, -16, -154, 8, 34, 8],
    [6, -14, -170, 11, 42, 10],
    [18, -12, -188, 13, 52, 11],
    [32, -15, -164, 10, 38, 9],
    [46, -13, -196, 14, 58, 12],
    [-68, -13, -194, 12, 50, 11],
    [-36, -18, -148, 7, 28, 7],
    [-12, -18, -146, 7, 26, 7],
    [14, -18, -150, 8, 29, 8],
    [28, -18, -148, 7, 25, 7],
    [-50, -17, -152, 8, 30, 8],
    [-22, -11, -198, 13, 62, 12],
    // Mid-low ruined roofs along west edge (x_world <= -94, outside playable arena)
    [-64, -20, -48, 9, 26, 10],
    [-72, -19, -72, 11, 30, 12],
    [-68, -22, -96, 10, 24, 10],
    [-78, -18, -124, 12, 34, 12],
  ];
  const skylineMats = [skylineLitMat, skylineMat, skylineMidMat];
  for (let i = 0; i < distantCityBuildings.length; i++) {
    const [cx, cy, cz, w, h, d] = distantCityBuildings[i];
    const tower = new THREE.Mesh(boxGeo, skylineMats[i % skylineMats.length]);
    tower.scale.set(w, h, d);
    tower.position.set(cx, cy, cz);
    group.add(tower);

    // Rooftop bulkhead / stepped concrete silhouette
    const crown = new THREE.Mesh(boxGeo, tarPatchMat);
    crown.scale.set(w * 0.44, 2.8, d * 0.44);
    crown.position.set(cx + w * 0.14, cy + h * 0.5 + 1.4, cz);
    group.add(crown);
  }
  // Skeleton construction crane jib atop upper-left ruined tower (-42, -10, -168 -> top y=+18)
  const craneMast = new THREE.Mesh(boxGeo, materials.rust);
  craneMast.scale.set(1.1, 8.5, 1.1);
  craneMast.position.set(-42, 22.0, -168);
  const craneJib = new THREE.Mesh(boxGeo, materials.rust);
  craneJib.scale.set(16.0, 0.85, 0.85);
  craneJib.position.set(-37.0, 25.8, -168);
  craneJib.rotation.y = 0.24;
  group.add(craneMast, craneJib);

  // Rising golden-lit smoke plumes across ruined city blocks (outside arena z_local <= -152)
  const smokePuffs: {
    mesh: THREE.Mesh;
    baseX: number;
    baseY: number;
    baseZ: number;
    speed: number;
    phase: number;
    baseScale: number;
  }[] = [];
  const smokeCols: [number, number, number, number][] = [
    [-46, -4, -158, 4.2],
    [-22, -6, -166, 4.6],
    [-4, -5, -160, 3.8],
    [18, -3, -172, 4.8],
    [-60, -6, -170, 4.4],
  ];
  for (let cIdx = 0; cIdx < smokeCols.length; cIdx++) {
    const [sx, sy, sz, scl] = smokeCols[cIdx];
    for (let k = 0; k < 5; k++) {
      const puff = new THREE.Mesh(smokeGeo, smokeMat);
      puff.position.set(sx + k * 1.1, sy + k * 3.4, sz);
      puff.scale.setScalar(scl * (0.7 + k * 0.24));
      group.add(puff);
      smokePuffs.push({
        mesh: puff,
        baseX: sx,
        baseY: sy,
        baseZ: sz,
        speed: 0.11 + (cIdx % 3) * 0.03,
        phase: cIdx * 0.23 + k * 0.2,
        baseScale: scl,
      });
    }
  }

  // Stairwell bulkhead on Southwest quadrant
  const stairwell = new THREE.Mesh(boxGeo, materials.concrete);
  stairwell.scale.set(3.2, 2.65, 3.8);
  stairwell.position.set(-3.7, 1.325, 3.5);
  stairwell.castShadow = true;
  stairwell.receiveShadow = true;
  group.add(stairwell);

  const stairwellCap = new THREE.Mesh(boxGeo, tarPatchMat);
  stairwellCap.scale.set(3.48, 0.18, 4.08);
  stairwellCap.position.set(-3.7, 2.74, 3.5);
  stairwellCap.castShadow = true;
  group.add(stairwellCap);

  // Slightly ajar steel access door on stairwell east face
  const doorFrame = new THREE.Mesh(boxGeo, materials.darkIron);
  doorFrame.scale.set(0.14, 2.1, 1.05);
  doorFrame.position.set(-2.06, 1.05, 3.15);
  group.add(doorFrame);

  const ajarDoor = new THREE.Mesh(boxGeo, materials.rust);
  ajarDoor.scale.set(0.08, 1.98, 0.92);
  ajarDoor.position.set(-1.74, 0.99, 2.75);
  ajarDoor.rotation.y = 0.58;
  ajarDoor.castShadow = true;
  group.add(ajarDoor);

  // Elevated corrugated steel water tank on Northwest quadrant
  const tankGroup = new THREE.Group();
  tankGroup.position.set(-3.9, 0, -3.2);
  group.add(tankGroup);

  for (const [lx, lz] of [
    [-0.78, -0.78],
    [0.78, -0.78],
    [-0.78, 0.78],
    [0.78, 0.78],
  ]) {
    const leg = new THREE.Mesh(boxGeo, materials.darkIron);
    leg.scale.set(0.14, 1.45, 0.14);
    leg.position.set(lx, 0.725, lz);
    leg.castShadow = true;
    tankGroup.add(leg);
  }
  const tankDrum = new THREE.Mesh(cylGeo, tankSteelMat);
  tankDrum.scale.set(1.12, 2.05, 1.12);
  tankDrum.position.set(0, 2.42, 0);
  tankDrum.castShadow = true;
  tankDrum.receiveShadow = true;
  tankGroup.add(tankDrum);

  const tankCap = new THREE.Mesh(cylGeo, materials.rust);
  tankCap.scale.set(1.18, 0.12, 1.18);
  tankCap.position.set(0, 3.48, 0);
  tankGroup.add(tankCap);

  // HVAC duct & rusted vent unit near stairwell
  const hvacUnit = new THREE.Mesh(boxGeo, tankSteelMat);
  hvacUnit.scale.set(1.6, 0.92, 1.25);
  hvacUnit.position.set(-1.1, 0.46, 4.3);
  hvacUnit.castShadow = true;
  hvacUnit.receiveShadow = true;
  group.add(hvacUnit);

  // Tall steel rooftop antenna mast + slack guy-wires + blinking amber beacon
  const mastBaseX = -4.8;
  const mastBaseZ = 0.4;
  const mast = new THREE.Mesh(cylGeo, materials.darkIron);
  mast.scale.set(0.08, 6.2, 0.08);
  mast.position.set(mastBaseX, 3.1, mastBaseZ);
  mast.castShadow = true;
  group.add(mast);

  const mastCross = new THREE.Mesh(boxGeo, materials.rust);
  mastCross.scale.set(1.3, 0.08, 0.08);
  mastCross.position.set(mastBaseX, 5.15, mastBaseZ);
  group.add(mastCross);

  const beacon = new THREE.Mesh(boxGeo, beaconMat);
  beacon.scale.set(0.14, 0.14, 0.14);
  beacon.position.set(mastBaseX, 6.26, mastBaseZ);
  group.add(beacon);

  const wireAnchors: [number, number, number][] = [
    [-5.6, 0.65, -4.8],
    [-1.4, 0.4, 4.9],
  ];
  for (const [ax, ay, az] of wireAnchors) {
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      pts.push(
        new THREE.Vector3(
          THREE.MathUtils.lerp(mastBaseX, ax, t),
          THREE.MathUtils.lerp(5.1, ay, t) - Math.sin(t * Math.PI) * 0.42,
          THREE.MathUtils.lerp(mastBaseZ, az, t),
        ),
      );
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    disposables.push(lineGeo);
    const wire = new THREE.Line(lineGeo, wireMat);
    group.add(wire);
  }

  // Drifting warm rooftop dust motes (48 points)
  const dustCount = 48;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeeds: number[] = [];
  for (let i = 0; i < dustCount; i++) {
    const rx = ((i * 37) % 100) / 100 - 0.5;
    const ry = ((i * 53) % 100) / 100;
    const rz = ((i * 71) % 100) / 100 - 0.5;
    dustPos[i * 3] = rx * 10.5;
    dustPos[i * 3 + 1] = 0.25 + ry * 3.8;
    dustPos[i * 3 + 2] = rz * 10.5;
    dustSeeds.push(rx * 6.28 + rz * 3.1);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xf4c892,
    size: 0.065,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  disposables.push(dustGeo, dustMat);
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  const update = (dt: number, elapsed: number) => {
    const blink = Math.sin(elapsed * 2.8) > 0.35;
    beaconMat.color.setHex(blink ? 0xff6238 : 0x3b150e);
    for (let i = 0; i < smokePuffs.length; i++) {
      const sp = smokePuffs[i];
      const u = (sp.phase + elapsed * sp.speed) % 1;
      sp.mesh.position.set(
        sp.baseX + u * 4.2 + Math.sin(elapsed * 0.35 + i) * 0.4,
        sp.baseY + u * 13.5,
        sp.baseZ - u * 2.0,
      );
      sp.mesh.scale.setScalar(sp.baseScale * (0.65 + u * 1.15));
    }
    const posAttr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < dustCount; i++) {
      let x = posAttr.getX(i) + dt * (0.28 + (i % 3) * 0.07);
      let y = posAttr.getY(i) + Math.sin(elapsed * 0.8 + dustSeeds[i]) * dt * 0.14;
      let z = posAttr.getZ(i) - dt * 0.14;
      if (x > 5.4) x -= 10.8;
      if (y > 4.2) y = 0.28;
      if (y < 0.22) y = 3.9;
      if (z < -5.4) z += 10.8;
      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
  };

  return { group, update };
}


