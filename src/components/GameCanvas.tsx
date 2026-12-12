import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  CHECKPOINTS,
  CLIMB_FENCES,
  CLIMB_LADDERS,
  CLIMB_PIPES,
  createEndlessCourseWindow,
  ENDLESS_SPAWN,
  getEndlessChunkIndex,
  isInsidePortal,
  LEDGE_SURFACES,
  PENDULUMS,
  PORTAL_TO_ENDLESS,
  PORTAL_TO_MAIN,
  SUMMIT_GOAL_POS,
  SUMMIT_GOAL_RADIUS,
  WORLD_BOXES,
  WORLD_SLOPES,
} from '../game/levelData';
import {
  computeForwardRollPitch,
  computeForwardRollProgress,
  createInitialPlayerState,
  getGroundHeightBelow,
  getLedgeWorldAnchor,
  ROLL_MAX_DROP_HEIGHT,
  SPLAT_DROP_HEIGHT,
  stepParkourPhysics,
} from '../game/parkourPhysics';
import { computeColdFactor } from '../game/lifeBehaviors';
import {
  ACT1_SCENE1_DROP,
  buildCutsceneProps,
  createExtractionIntroScene,
  OpeningCutsceneController,
  updateCutsceneProps,
  type CutsceneFrame,
} from '../game/openingCutscene';
import type { RainPhase } from '../game/skyAtmosphere';
import { getWeatherLabel, sampleCloudDensity } from '../game/skyAtmosphere';
import { createMaterialLibrary, type Ps2ShaderUniforms } from '../game/textures';
import type { MenuParallaxVec } from '../game/menuParallax';
import { buildHorrorWorld, MENU_ROOFTOP_ORIGIN } from '../game/worldBuilder';
import { MotionBlurCompositor } from '../game/motionBlurPass';
import { HorrorAudioEngine } from '../game/audio';
import { computeEffectiveRenderPixelRatio } from '../game/settings';
import {
  buildExtractionHudSnapshot,
  computeEncumbrance,
  createExtractionRun,
  dropBackpackItem,
  findNearestLootItem,
  getBackpackWeightKg,
  getExtractionSpawnPoint,
  stepExtractionRun,
  tryPickupLoot,
  type ExtractionPrepKit,
  type ExtractionRunState,
} from '../game/extraction';
import {
  loadTrainingRecords,
  saveTrainingRecord,
  unlockAchievement,
} from '../game/progression';
import {
  buildTrainingHudSnapshot,
  createTrainingRun,
  stepTrainingRun,
  type TrainingRunState,
} from '../game/trainingCourses';
import {
  isHangingMoveState,
  isRollingMoveState,
  type GameMode,
  type HudSnapshot,
  type InputSnapshot,
  type OptimizationSettings,
  type PlayMode,
  type TouchInputState,
  type TrainingCourseId,
  type WorldId,
} from '../game/types';
import { mapMovementStateToClip } from '../game/characterClips';
import { DIRECTOR_MODE_ENABLED } from '../director/config';
import { createDirectorActorPool } from '../director/directorActors';
import { directorAudioBank } from '../director/directorAudio';
import {
  evaluateDirectorOverridesAtTime,
  loadDirectorSceneById,
  saveDirectorAutosave,
  stepTimelineTime,
  type DirectorRenderCaptureOptions,
  type DirectorRuntimeBridge,
} from '../director/directorStore';
import type { DirectorScene } from '../director/types';
import { stepFreeCamPose } from '../director/freeCamPhysics';
import {
  directorSceneToCinematicDef,
  sampleDirectorCharacterActors,
} from '../director/sceneSerializer';
import {
  createEliasTakeKeyframe,
  mergeTakeKeyframes,
  shouldCaptureTakeSample,
} from '../director/takeRecorder';

export interface GameCanvasController {
  resetRun: () => void;
  respawnAtCheckpoint: () => void;
  startWithCutscene: () => void;
  startCampaign: () => void;
  startExtraction: (prepKit?: ExtractionPrepKit) => void;
  startTraining: (courseId: TrainingCourseId) => void;
  replayCutscene: () => void;
  skipCutscene: () => void;
  triggerPortal: () => void;
  interactWorld: () => void;
  dropLootIndex: (index: number) => void;
}

interface GameCanvasProps {
  mode: GameMode;
  menuSelectedIndex?: number;
  menuParallaxRef?: React.MutableRefObject<MenuParallaxVec>;
  settings: OptimizationSettings;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  onHudUpdate: (hud: HudSnapshot) => void;
  onCutsceneFrame: (frame: CutsceneFrame | null) => void;
  onModeChange: (nextMode: GameMode) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  staminaFillRef: React.RefObject<HTMLDivElement | null>;
  staminaGhostRef: React.RefObject<HTMLDivElement | null>;
  staminaWrapRef: React.RefObject<HTMLDivElement | null>;
  lowStaminaVignetteRef: React.RefObject<HTMLDivElement | null>;
  controllerRef: React.MutableRefObject<GameCanvasController | null>;
  directorBridgeRef?: React.MutableRefObject<DirectorRuntimeBridge>;
}

const _playerPos = new THREE.Vector3();
const _cutCamPos = new THREE.Vector3();
const _cutLookAt = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function parseQueryOverrides(): {
  autostart: boolean;
  forceCutscene: boolean;
  cutsceneT: number | null;
  spawnOverride: 'heli_drop' | 'truck_tailgate' | null;
  todOverride: number | null;
  weatherOverride: RainPhase | null;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const forceCutscene = params.get('cutscene') === '1';
    const rawCt = params.get('cutsceneT');
    const ctParsed = rawCt !== null ? parseFloat(rawCt) : NaN;
    const cutsceneT = Number.isFinite(ctParsed) && ctParsed >= 0 ? ctParsed : null;
    const rawSpawn = params.get('spawn');
    const spawnOverride =
      rawSpawn === 'heli_drop' || rawSpawn === 'truck_tailgate' ? rawSpawn : null;
    const rawTod = params.get('tod');
    const todParsed = rawTod !== null ? parseFloat(rawTod) : NaN;
    const todOverride =
      Number.isFinite(todParsed) && todParsed >= 0 && todParsed <= 24
        ? todParsed
        : null;
    const rawWeather = params.get('weather')?.toLowerCase() ?? null;
    let weatherOverride: RainPhase | null = null;
    if (rawWeather === 'storm' || rawWeather === 'rain' || rawWeather === 'raining') {
      weatherOverride = 'raining';
    } else if (rawWeather === 'dry' || rawWeather === 'dry_peak') {
      weatherOverride = 'dry_peak';
    } else if (rawWeather === 'clear' || rawWeather === 'clearing') {
      weatherOverride = 'clearing';
    }
    return {
      autostart,
      forceCutscene,
      cutsceneT,
      spawnOverride,
      todOverride,
      weatherOverride,
    };
  } catch {
    return {
      autostart: false,
      forceCutscene: false,
      cutsceneT: null,
      spawnOverride: null,
      todOverride: null,
      weatherOverride: null,
    };
  }
}

export function GameCanvas({
  mode,
  menuSelectedIndex = 0,
  menuParallaxRef,
  settings,
  touchInputRef,
  onHudUpdate,
  onCutsceneFrame,
  onModeChange,
  onTogglePause,
  onToggleMute,
  staminaFillRef,
  staminaGhostRef,
  staminaWrapRef,
  lowStaminaVignetteRef,
  controllerRef,
  directorBridgeRef,
}: GameCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<GameMode>(mode);
  const menuSelectedIndexRef = useRef<number>(menuSelectedIndex);
  const menuParallaxPropRef = useRef<React.MutableRefObject<MenuParallaxVec> | undefined>(
    menuParallaxRef,
  );
  const settingsRef = useRef<OptimizationSettings>(settings);
  const directorRefProp = useRef<
    React.MutableRefObject<DirectorRuntimeBridge> | undefined
  >(directorBridgeRef);
  const callbacksRef = useRef({
    onHudUpdate,
    onCutsceneFrame,
    onModeChange,
    onTogglePause,
    onToggleMute,
  });

  modeRef.current = mode;
  menuSelectedIndexRef.current = menuSelectedIndex;
  menuParallaxPropRef.current = menuParallaxRef;
  settingsRef.current = settings;
  directorRefProp.current = directorBridgeRef;
  callbacksRef.current = {
    onHudUpdate,
    onCutsceneFrame,
    onModeChange,
    onTogglePause,
    onToggleMute,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const query = parseQueryOverrides();
    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      settingsRef.current.fov,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.14,
      420,
    );
    scene.add(camera);

    const ps2Uniforms: Ps2ShaderUniforms = {
      uVertexSnap: { value: settingsRef.current.vertexJitter },
    };
    const materials = createMaterialLibrary(renderer, ps2Uniforms);
    const world = buildHorrorWorld(
      scene,
      renderer,
      materials,
      ps2Uniforms,
      isSoftwareGl,
      query.weatherOverride,
    );
    // Attach chest tactical flashlight to camera; arms are world-locked directly to shoulder sockets
    camera.add(world.flashlightRig);

    const cutsceneRig = buildCutsceneProps(scene);
    const directorActorPool = createDirectorActorPool(scene);
    const cutsceneCtrl = new OpeningCutsceneController();

    const audio = new HorrorAudioEngine();
    const compositor = new MotionBlurCompositor(
      container.clientWidth,
      container.clientHeight,
    );

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Simulation, Mode & Real-World Menu Runtime State
    let titleRuntimeScene: DirectorScene = loadDirectorSceneById('title');
    let menuRuntimeScene: DirectorScene = loadDirectorSceneById('main-menu');
    const refreshMenuRuntimeScenes = () => {
      titleRuntimeScene = loadDirectorSceneById('title');
      menuRuntimeScene = loadDirectorSceneById('main-menu');
    };
    let menuTransition = modeRef.current === 'menu' ? 1 : 0;
    let renderCaptureBusy = false;

    let playMode: PlayMode = 'campaign';
    let lastExtractionPrepKit: ExtractionPrepKit = 'standard';
    let lastTrainingCourseId: TrainingCourseId = 'sprint_jump';
    let extractionRun: ExtractionRunState | null = null;
    let trainingRun: TrainingRunState | null = null;
    let extractIntroTimer = 0;
    let lastCutsceneRagGrounded = false;
    let suppressAutoResetOnPlay = false;
    let lastSyncedDirectorSceneRef: unknown = null;
    let lastDirectorWasOpen = false;
    let directorDraggingLook = false;

    let activeWorld: WorldId = 'main';
    let endlessWindow = createEndlessCourseWindow(0, 2, 6);
    let currentEndlessChunkIdx = 0;
    let endlessBestDistance = 0;
    let portalCooldown = 0;
    let deadSplatTimer = 0;
    let shockVesselAccum = 0;

    let checkpointIdx = 0;
    let vessels = 3;
    const maxVessels = 3;
    let falls = 0;
    let elapsedSeconds = 0;
    let ghostStamina = 100;
    let sim = createInitialPlayerState(
      CHECKPOINTS[0].x,
      CHECKPOINTS[0].y,
      CHECKPOINTS[0].z,
      CHECKPOINTS[0].yaw,
    );

    let lastSettingsTimeOfDay = settingsRef.current.timeOfDay;
    let simTimeOfDay =
      query.todOverride !== null
        ? query.todOverride
        : settingsRef.current.timeOfDay;

    let lastAppliedSettingsKey = '';
    const syncSettingsToRenderer = (s: OptimizationSettings) => {
      if (Math.abs(s.timeOfDay - lastSettingsTimeOfDay) > 0.001) {
        lastSettingsTimeOfDay = s.timeOfDay;
        simTimeOfDay = s.timeOfDay;
      }

      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const effectiveScale = computeEffectiveRenderPixelRatio(
        window.devicePixelRatio || 1,
        s.renderScale,
        s.preset,
        isSoftwareGl,
      );

      container.dataset.preset = s.preset;
      container.dataset.pixelScale = effectiveScale.toFixed(2);
      container.dataset.ps2Filter = s.ps2Filter;
      container.dataset.cloudQuality = s.cloudQuality;

      const key = `${w}x${h}:${s.preset}:${effectiveScale.toFixed(2)}:${s.shadowQuality}:${s.lightingBudget}:${s.fov}:${s.drawDistance}`;
      if (key !== lastAppliedSettingsKey) {
        lastAppliedSettingsKey = key;
        renderer.setPixelRatio(effectiveScale);
        renderer.setSize(w, h, false);
        compositor.resize(
          Math.floor(w * effectiveScale),
          Math.floor(h * effectiveScale),
        );
        renderer.domElement.style.imageRendering =
          s.renderScale < 0.78 ? 'pixelated' : 'auto';

        camera.aspect = w / h;
        camera.fov = s.fov;
        camera.far = 420;
        camera.updateProjectionMatrix();

        world.applyLightingAndShadows(
          s.shadowQuality,
          s.lightingBudget,
          isSoftwareGl,
        );
      }

      ps2Uniforms.uVertexSnap.value =
        s.vertexJitter *
        (s.ps2Filter === 'off' ? 0 : s.ps2Filter === 'light' ? 0.45 : 1.0);
      if (scene.fog instanceof THREE.FogExp2) {
        const distScale = Math.max(0.8, Math.min(1.65, 68 / Math.max(40, s.drawDistance)));
        scene.fog.density = s.fogDensity * distScale;
      }
      audio.setMuted(s.muted);
      audio.setMasterVolume(s.masterVolume);
      cutsceneCtrl.rotorAudio.setMuted(s.muted);
      cutsceneCtrl.rotorAudio.setMasterVolume(s.masterVolume);
    };
    syncSettingsToRenderer(settingsRef.current);

    // Input state
    const heldKeys = new Set<string>();
    let grabMouseHeld = false;
    let jumpJustPressed = false;
    let grabJustPressed = false;
    let vaultJustPressed = false;
    let crouchJustPressed = false;
    let rollJustPressed = false;
    let portalJustPressed = false;
    let pendingYawDelta = 0;
    let pendingPitchDelta = 0;
    let draggingMouseLook = false;

    const clearAllInputs = () => {
      heldKeys.clear();
      grabMouseHeld = false;
      jumpJustPressed = false;
      grabJustPressed = false;
      vaultJustPressed = false;
      crouchJustPressed = false;
      rollJustPressed = false;
      portalJustPressed = false;
      draggingMouseLook = false;
      const t = touchInputRef.current;
      t.moveX = 0;
      t.moveY = 0;
      t.lookDeltaX = 0;
      t.lookDeltaY = 0;
      t.jumpHeld = false;
      t.jumpJustPressed = false;
      t.grabHeld = false;
      t.grabJustPressed = false;
      t.vaultJustPressed = false;
      t.crouchHeld = false;
      t.crouchJustPressed = false;
      t.rollJustPressed = false;
      t.joystickActive = false;
    };

    const switchWorld = (targetWorld: WorldId) => {
      activeWorld = targetWorld;
      world.setActiveWorld(targetWorld);
      portalCooldown = 1.6;
      deadSplatTimer = 0;
      audio.playPortalWarp();

      if (targetWorld === 'endless') {
        currentEndlessChunkIdx = 0;
        endlessWindow = createEndlessCourseWindow(0, 2, 6);
        world.syncEndlessChunks(endlessWindow.chunks);
        sim = createInitialPlayerState(
          ENDLESS_SPAWN.x,
          ENDLESS_SPAWN.y,
          ENDLESS_SPAWN.z,
          ENDLESS_SPAWN.yaw,
        );
      } else {
        const cp = CHECKPOINTS[checkpointIdx] ?? CHECKPOINTS[0];
        sim = createInitialPlayerState(cp.x, cp.y, cp.z, cp.yaw);
      }
      ghostStamina = sim.stamina;
      clearAllInputs();
    };

    let dropLastJustPressed = false;
    let transientPromptOverride: string | null = null;
    let transientPromptTimer = 0;

    const triggerPortal = () => {
      if (modeRef.current !== 'playing' || cutsceneCtrl.active) return;
      if (playMode !== 'campaign') return;
      if (activeWorld === 'main' && isInsidePortal(sim.x, sim.y, sim.z, PORTAL_TO_ENDLESS)) {
        switchWorld('endless');
      } else if (activeWorld === 'endless' && isInsidePortal(sim.x, sim.y, sim.z, PORTAL_TO_MAIN)) {
        switchWorld('main');
      }
    };

    const dropLootIndex = (index: number) => {
      if (modeRef.current !== 'playing' || playMode !== 'extraction' || !extractionRun) {
        return;
      }
      if (dropBackpackItem(extractionRun, index, sim.x, sim.y, sim.z)) {
        audio.playFlashlightClick(false);
        hasEmittedHudOnce = false;
      }
    };

    const interactWorld = () => {
      if (modeRef.current !== 'playing' || cutsceneCtrl.active) return;
      if (playMode === 'campaign') {
        triggerPortal();
        return;
      }
      if (playMode === 'extraction' && extractionRun) {
        const ez = extractionRun.evacZone;
        const inEvac =
          Math.hypot(sim.x - ez.x, sim.z - ez.z) <= ez.radius &&
          Math.abs(sim.y - ez.y) <= 2.4;
        if (inEvac) {
          extractionRun.evacCalling = true;
          audio.playCheckpoint();
          hasEmittedHudOnce = false;
          return;
        }
        const nearest = findNearestLootItem(sim.x, sim.y, sim.z, extractionRun.worldLoot);
        if (nearest) {
          const res = tryPickupLoot(extractionRun, nearest.id);
          if (res.ok) {
            audio.playCheckpoint();
            world.spawnBurst(nearest.x, nearest.y + 0.35, nearest.z, 7);
          } else {
            audio.playSlipExhausted();
            transientPromptOverride =
              res.reason === 'overweight'
                ? 'OVERWEIGHT // DROP ITEM [G]'
                : 'BACKPACK FULL // DROP ITEM [G]';
            transientPromptTimer = 2.2;
          }
          hasEmittedHudOnce = false;
        }
      }
    };

    const initCampaignState = () => {
      playMode = 'campaign';
      extractionRun = null;
      trainingRun = null;
      extractIntroTimer = 0;
      activeWorld = 'main';
      world.setActiveWorld('main');
      currentEndlessChunkIdx = 0;
      endlessWindow = createEndlessCourseWindow(0, 2, 6);
      checkpointIdx = 0;
      vessels = maxVessels;
      falls = 0;
      elapsedSeconds = 0;
      ghostStamina = 100;
      deadSplatTimer = 0;
      shockVesselAccum = 0;
      portalCooldown = 0;
      world.resetLifeBehaviors();
      sim = createInitialPlayerState(
        CHECKPOINTS[0].x,
        CHECKPOINTS[0].y,
        CHECKPOINTS[0].z,
        CHECKPOINTS[0].yaw,
      );
      world.checkpointVisuals.forEach((cv) => {
        const active = cv.index === 0;
        cv.activated = active;
        cv.beaconMat.color.setHex(active ? 0xf2a649 : 0x4b636b);
        cv.beaconMat.emissive.setHex(active ? 0xd97724 : 0x26383e);
        cv.beaconMat.emissiveIntensity = active ? 2.2 : 0.85;
        if (cv.light) {
          cv.light.color.setHex(active ? 0xe08d38 : 0x5c7a82);
          cv.light.intensity = active ? 8.5 : 4.2;
        }
      });
      clearAllInputs();
    };

    const startExtraction = (prepKit: ExtractionPrepKit = lastExtractionPrepKit) => {
      suppressAutoResetOnPlay = true;
      lastExtractionPrepKit = prepKit;
      playMode = 'extraction';
      trainingRun = null;
      activeWorld = 'main';
      world.setActiveWorld('main');

      extractionRun = createExtractionRun(
        query.spawnOverride
          ? () => (query.spawnOverride === 'heli_drop' ? 0.1 : 0.9)
          : Math.random,
        prepKit,
      );
      const sp = getExtractionSpawnPoint(extractionRun.spawnVariant);
      vessels = maxVessels;
      falls = 0;
      elapsedSeconds = 0;
      deadSplatTimer = 0;
      shockVesselAccum = 0;
      portalCooldown = 0;
      extractIntroTimer = 0;
      transientPromptOverride = null;
      transientPromptTimer = 0;
      world.resetLifeBehaviors();
      sim = createInitialPlayerState(sp.x, sp.y, sp.z, sp.yaw);
      sim.maxStamina = 100 * extractionRun.staminaCapacityMult;
      sim.stamina = sim.maxStamina;
      ghostStamina = sim.stamina;
      clearAllInputs();
      hasEmittedHudOnce = false;

      // Launch short CoD-style insertion intro (heli drop or truck tailgate)
      lastCutsceneRagGrounded = false;
      const introScene = createExtractionIntroScene(extractionRun.spawnVariant);
      cutsceneCtrl.start(
        settingsRef.current.muted,
        settingsRef.current.masterVolume,
        introScene,
      );
      if (query.cutsceneT !== null) {
        cutsceneCtrl.t = Math.min(introScene.duration - 0.1, query.cutsceneT);
        cutsceneCtrl.frame = cutsceneCtrl.sample(cutsceneCtrl.t, settingsRef.current.fov);
      }
      world.syncExtractionVisuals(
        extractionRun.worldLoot,
        extractionRun.evacZone,
        extractionRun.spawnVariant === 'truck_tailgate',
        0,
      );
      world.setCutsceneMode(true);
      cutsceneRig.root.visible = true;
      callbacksRef.current.onCutsceneFrame(cutsceneCtrl.frame);
      audio.setActive(false);
    };

    const startTraining = (courseId: TrainingCourseId = lastTrainingCourseId) => {
      suppressAutoResetOnPlay = true;
      lastTrainingCourseId = courseId;
      playMode = 'training';
      extractionRun = null;
      extractIntroTimer = 0;
      activeWorld = 'main';
      world.setActiveWorld('main');
      cutsceneCtrl.skip();
      cutsceneRig.root.visible = false;
      world.setCutsceneMode(false);
      callbacksRef.current.onCutsceneFrame(null);

      const recs = loadTrainingRecords();
      const best = recs[courseId]?.bestTimeSeconds ?? null;
      trainingRun = createTrainingRun(courseId, best);
      const sp = trainingRun.course.startPos;
      vessels = maxVessels;
      falls = 0;
      elapsedSeconds = 0;
      deadSplatTimer = 0;
      shockVesselAccum = 0;
      portalCooldown = 0;
      transientPromptOverride = null;
      transientPromptTimer = 0;
      world.resetLifeBehaviors();
      sim = createInitialPlayerState(sp.x, sp.y, sp.z, sp.yaw);
      ghostStamina = sim.stamina;
      clearAllInputs();
      hasEmittedHudOnce = false;
      audio.setActive(true);
    };

    const resetRun = () => {
      suppressAutoResetOnPlay = true;
      if (playMode === 'extraction') {
        startExtraction(lastExtractionPrepKit);
        return;
      }
      if (playMode === 'training') {
        startTraining(lastTrainingCourseId);
        return;
      }
      initCampaignState();
    };

    const respawnAtCheckpoint = () => {
      deadSplatTimer = 0;
      shockVesselAccum = 0;
      if (playMode === 'training' && trainingRun) {
        const sp = trainingRun.course.startPos;
        sim = createInitialPlayerState(sp.x, sp.y, sp.z, sp.yaw);
        ghostStamina = sim.stamina;
        clearAllInputs();
        return;
      }
      if (playMode === 'extraction' && extractionRun) {
        const sp = getExtractionSpawnPoint(extractionRun.spawnVariant);
        sim = createInitialPlayerState(sp.x, sp.y, sp.z, sp.yaw);
        sim.maxStamina = 100 * extractionRun.staminaCapacityMult;
        sim.stamina = sim.maxStamina;
        ghostStamina = sim.stamina;
        clearAllInputs();
        return;
      }
      if (activeWorld === 'endless') {
        const chunk = endlessWindow.chunks.find(
          (c) => c.index === currentEndlessChunkIdx,
        );
        const sp = chunk?.spawnPoint ?? ENDLESS_SPAWN;
        sim = createInitialPlayerState(sp.x, sp.y, sp.z, sp.yaw);
      } else {
        const cp = CHECKPOINTS[checkpointIdx] ?? CHECKPOINTS[0];
        sim = createInitialPlayerState(cp.x, cp.y, cp.z, cp.yaw);
      }
      ghostStamina = sim.stamina;
      clearAllInputs();
    };

    const startWithCutscene = () => {
      suppressAutoResetOnPlay = true;
      initCampaignState();
      if (query.todOverride === null && Math.abs(settingsRef.current.timeOfDay - 5.0) < 0.25) {
        simTimeOfDay = 4.92;
      }
      lastCutsceneRagGrounded = false;
      cutsceneCtrl.start(
        settingsRef.current.muted,
        settingsRef.current.masterVolume,
        ACT1_SCENE1_DROP,
      );
      if (query.cutsceneT !== null) {
        cutsceneCtrl.t = Math.min(ACT1_SCENE1_DROP.duration - 0.1, query.cutsceneT);
        cutsceneCtrl.frame = cutsceneCtrl.sample(cutsceneCtrl.t, settingsRef.current.fov);
      }
      world.setCutsceneMode(true);
      cutsceneRig.root.visible = true;
      callbacksRef.current.onCutsceneFrame(cutsceneCtrl.frame);
    };

    const startCampaign = () => {
      startWithCutscene();
    };

    const skipCutscene = () => {
      cutsceneCtrl.skip();
      cutsceneRig.hide();
      cutsceneRig.root.visible = false;
      world.setCutsceneMode(false);
      camera.fov = settingsRef.current.fov;
      camera.updateProjectionMatrix();
      callbacksRef.current.onCutsceneFrame(null);
      if (playMode === 'extraction' && extractionRun) {
        const sp = getExtractionSpawnPoint(extractionRun.spawnVariant);
        sim = createInitialPlayerState(sp.x, sp.y, sp.z, sp.yaw);
        sim.maxStamina = 100 * extractionRun.staminaCapacityMult;
        sim.stamina = sim.maxStamina;
        transientPromptOverride =
          extractionRun.spawnVariant === 'heli_drop'
            ? 'HELI DROP // QUOTA $5,000 · 20:00'
            : 'TRUCK TAILGATE // QUOTA $5,000 · 20:00';
        transientPromptTimer = 3.2;
        hasEmittedHudOnce = false;
      } else {
        sim = createInitialPlayerState(
          CHECKPOINTS[0].x,
          CHECKPOINTS[0].y,
          CHECKPOINTS[0].z,
          CHECKPOINTS[0].yaw,
        );
      }
      ghostStamina = sim.stamina;
      clearAllInputs();
      audio.setActive(true);
    };

    if (query.forceCutscene && modeRef.current === 'playing') {
      startWithCutscene();
    }

    controllerRef.current = {
      resetRun,
      respawnAtCheckpoint,
      startWithCutscene,
      startCampaign,
      startExtraction,
      startTraining,
      replayCutscene: startWithCutscene,
      skipCutscene,
      triggerPortal,
      interactWorld,
      dropLootIndex,
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const dir = DIRECTOR_MODE_ENABLED ? directorRefProp.current?.current : undefined;
      if (dir && dir.open && !dir.recordingTake) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (code === 'Space') {
          e.preventDefault();
          dir.playing = !dir.playing;
          return;
        }
        if (dir.freeCamEnabled) {
          if (code === 'KeyW') dir.freeCamInput.forward = true;
          else if (code === 'KeyS') dir.freeCamInput.backward = true;
          else if (code === 'KeyA') dir.freeCamInput.left = true;
          else if (code === 'KeyD') dir.freeCamInput.right = true;
          else if (code === 'KeyE') dir.freeCamInput.up = true;
          else if (code === 'KeyQ') dir.freeCamInput.down = true;
          else if (code === 'ShiftLeft' || code === 'ShiftRight') dir.freeCamInput.boost = true;
        }
        return;
      }

      if (modeRef.current === 'playing') {
        if (cutsceneCtrl.active) {
          if (code === 'Space' || code === 'Enter' || code === 'Escape') {
            e.preventDefault();
            skipCutscene();
          }
          return;
        }
        if (code === 'Escape' || code === 'KeyP') {
          e.preventDefault();
          clearAllInputs();
          document.exitPointerLock?.();
          callbacksRef.current.onTogglePause();
          return;
        }
        if (code === 'KeyM') {
          e.preventDefault();
          callbacksRef.current.onToggleMute();
          return;
        }
        if (code === 'KeyR') {
          e.preventDefault();
          respawnAtCheckpoint();
          return;
        }
        if (code === 'KeyF' && !heldKeys.has('KeyF')) {
          portalJustPressed = true;
        }
        if (code === 'KeyG' && !heldKeys.has('KeyG')) {
          dropLastJustPressed = true;
        }
        if (code === 'Space' && !heldKeys.has('Space')) {
          e.preventDefault();
          if (extractIntroTimer > 0) extractIntroTimer = 0;
          jumpJustPressed = true;
        }
        if (code === 'KeyE' && !heldKeys.has('KeyE')) {
          grabJustPressed = true;
        }
        if (code === 'KeyV' && !heldKeys.has('KeyV')) {
          vaultJustPressed = true;
        }
        if (code === 'KeyQ' && !heldKeys.has('KeyQ')) {
          rollJustPressed = true;
        }
        if (
          (code === 'KeyC' || code === 'ControlLeft' || code === 'ControlRight') &&
          !heldKeys.has(code)
        ) {
          crouchJustPressed = true;
        }
        if (
          code === 'Space' ||
          code === 'ArrowUp' ||
          code === 'ArrowDown' ||
          code === 'ArrowLeft' ||
          code === 'ArrowRight'
        ) {
          e.preventDefault();
        }
        heldKeys.add(code);
      } else if (modeRef.current === 'paused') {
        if (code === 'Escape' || code === 'KeyP') {
          e.preventDefault();
          callbacksRef.current.onTogglePause();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
      const dir = DIRECTOR_MODE_ENABLED ? directorRefProp.current?.current : undefined;
      if (dir && dir.open) {
        if (e.code === 'KeyW') dir.freeCamInput.forward = false;
        else if (e.code === 'KeyS') dir.freeCamInput.backward = false;
        else if (e.code === 'KeyA') dir.freeCamInput.left = false;
        else if (e.code === 'KeyD') dir.freeCamInput.right = false;
        else if (e.code === 'KeyE') dir.freeCamInput.up = false;
        else if (e.code === 'KeyQ') dir.freeCamInput.down = false;
        else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') dir.freeCamInput.boost = false;
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      const dir = DIRECTOR_MODE_ENABLED ? directorRefProp.current?.current : undefined;
      if (dir && dir.open && !dir.recordingTake) {
        if (dir.freeCamEnabled && e.button === 0 && e.target === renderer.domElement) {
          directorDraggingLook = true;
        }
        return;
      }
      if (modeRef.current !== 'playing' || cutsceneCtrl.active) return;
      if (e.target !== renderer.domElement) return;

      if (e.button === 2) {
        e.preventDefault();
        if (!grabMouseHeld) grabJustPressed = true;
        grabMouseHeld = true;
      } else if (e.button === 0) {
        draggingMouseLook = true;
        if (document.pointerLockElement !== renderer.domElement) {
          renderer.domElement.requestPointerLock?.();
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      directorDraggingLook = false;
      if (e.button === 2) {
        grabMouseHeld = false;
      } else if (e.button === 0) {
        draggingMouseLook = false;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const dir = DIRECTOR_MODE_ENABLED ? directorRefProp.current?.current : undefined;
      if (dir && dir.open && !dir.recordingTake) {
        if (dir.freeCamEnabled && directorDraggingLook) {
          dir.freeCamInput.mouseDeltaX += e.movementX;
          dir.freeCamInput.mouseDeltaY += e.movementY;
        }
        return;
      }
      if (modeRef.current !== 'playing' || cutsceneCtrl.active) return;
      const locked = document.pointerLockElement === renderer.domElement;
      if (!locked && !draggingMouseLook) return;
      if (Math.abs(e.movementX) > 180 || Math.abs(e.movementY) > 180) return;
      const sens = 0.0022 * settingsRef.current.mouseSensitivity;
      pendingYawDelta -= e.movementX * sens;
      pendingPitchDelta -= e.movementY * sens;
    };

    const onContextMenu = (e: MouseEvent) => {
      if (modeRef.current === 'playing') {
        e.preventDefault();
      }
    };

    const onVisibilityOrBlur = () => {
      clearAllInputs();
      directorDraggingLook = false;
      const dir = DIRECTOR_MODE_ENABLED ? directorRefProp.current?.current : undefined;
      if (dir) {
        dir.freeCamInput.forward = false;
        dir.freeCamInput.backward = false;
        dir.freeCamInput.left = false;
        dir.freeCamInput.right = false;
        dir.freeCamInput.up = false;
        dir.freeCamInput.down = false;
        dir.freeCamInput.boost = false;
      }
    };

    const onResize = () => {
      lastAppliedSettingsKey = '';
      syncSettingsToRenderer(settingsRef.current);
      const br = DIRECTOR_MODE_ENABLED ? directorRefProp.current?.current : undefined;
      if (br) {
        br.viewportSize = {
          width: Math.max(1, container.clientWidth),
          height: Math.max(1, container.clientHeight),
        };
      }
      if (!disposed) {
        compositor.render(
          renderer,
          scene,
          camera,
          0,
          0,
          0,
          0.48,
          false,
          isSoftwareGl ? 'off' : settingsRef.current.ps2Filter,
        );
      }
    };

    const bindDirectorBridgeCaptureTools = () => {
      const br = DIRECTOR_MODE_ENABLED ? directorRefProp.current?.current : undefined;
      if (!br) return;
      br.actorPoolRef = directorActorPool;
      br.activeCameraRef = camera;
      br.reloadClipsFn = () => world.reloadCharacterClips();
      br.viewportSize = {
        width: Math.max(1, container.clientWidth),
        height: Math.max(1, container.clientHeight),
      };
      br.renderCaptureFn = async (opts: DirectorRenderCaptureOptions) => {
        if (renderCaptureBusy) {
          return { ok: false, note: 'Capture already in progress.' };
        }
        renderCaptureBusy = true;
        const prevWidth = Math.max(1, container.clientWidth);
        const prevHeight = Math.max(1, container.clientHeight);
        const prevPixelRatio = renderer.getPixelRatio();
        const prevAspect = camera.aspect;
        const prevPos = camera.position.clone();
        const prevRot = camera.rotation.clone();
        const prevFov = camera.fov;

        const restoreAfterCapture = () => {
          renderer.setPixelRatio(prevPixelRatio);
          renderer.setSize(prevWidth, prevHeight, false);
          compositor.resize(
            Math.max(1, Math.floor(prevWidth * prevPixelRatio)),
            Math.max(1, Math.floor(prevHeight * prevPixelRatio)),
          );
          camera.aspect = prevAspect;
          camera.position.copy(prevPos);
          camera.rotation.copy(prevRot);
          camera.fov = prevFov;
          camera.updateProjectionMatrix();
          lastAppliedSettingsKey = '';
        };

        const triggerDownload = (url: string, filename: string) => {
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
        };

        try {
          const targetW = Math.max(320, Math.min(2560, Math.round(opts.width)));
          const targetH = Math.max(320, Math.min(2560, Math.round(opts.height)));
          renderer.setPixelRatio(1);
          renderer.setSize(targetW, targetH, false);
          compositor.resize(targetW, targetH);
          camera.aspect = targetW / targetH;
          camera.updateProjectionMatrix();

          const pfx = br.scene.postFx;
          const vignette = pfx?.vignette ?? 0.42;
          const ps2Mode = opts.ps2Filter === 'off' ? 'off' : 'full';
          const usePost = ps2Mode !== 'off';

          if (opts.mode === 'still') {
            compositor.render(
              renderer,
              scene,
              camera,
              0,
              0,
              0,
              vignette,
              usePost,
              ps2Mode,
            );
            const dataUrl = renderer.domElement.toDataURL('image/png');
            triggerDownload(
              dataUrl,
              `${br.scene.id}-${targetW}x${targetH}-${opts.ps2Filter}.png`,
            );
            restoreAfterCapture();
            compositor.render(
              renderer,
              scene,
              camera,
              0,
              0,
              0,
              vignette,
              !isSoftwareGl && settingsRef.current.ps2Filter !== 'off',
              isSoftwareGl ? 'off' : settingsRef.current.ps2Filter,
            );
            renderCaptureBusy = false;
            return {
              ok: true,
              note: `Saved ${targetW}x${targetH} PNG (${opts.ps2Filter}).`,
            };
          }

          const primaryActor = br.scene.tracks.characterActions[0];
          const pivot = new THREE.Vector3(
            primaryActor?.x ?? br.scene.dropOrigin.x,
            (primaryActor?.y ?? br.scene.dropOrigin.y) + 1.08,
            primaryActor?.z ?? br.scene.dropOrigin.z,
          );
          const offset = prevPos.clone().sub(pivot);
          const radius = Math.max(1.8, Math.hypot(offset.x, offset.z));
          const yOff = offset.y;
          const startAngle = Math.atan2(offset.x, offset.z);

          const canRecord =
            typeof MediaRecorder !== 'undefined' &&
            typeof renderer.domElement.captureStream === 'function';

          if (!canRecord) {
            compositor.render(
              renderer,
              scene,
              camera,
              0,
              0,
              0,
              vignette,
              usePost,
              ps2Mode,
            );
            const dataUrl = renderer.domElement.toDataURL('image/png');
            triggerDownload(dataUrl, `${br.scene.id}-turntable-still.png`);
            restoreAfterCapture();
            renderCaptureBusy = false;
            return {
              ok: true,
              note: 'MediaRecorder unavailable; saved PNG still instead.',
            };
          }

          const stream = renderer.domElement.captureStream(30);
          const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
            ? 'video/webm;codecs=vp9'
            : MediaRecorder.isTypeSupported('video/webm')
              ? 'video/webm'
              : '';
          const recorder = mimeType
            ? new MediaRecorder(stream, {
                mimeType,
                videoBitsPerSecond: 4_500_000,
              })
            : new MediaRecorder(stream);
          const chunks: Blob[] = [];
          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) chunks.push(ev.data);
          };
          const totalFrames = 90;
          const donePromise = new Promise<{ ok: boolean; note: string }>(
            (resolve) => {
              recorder.onstop = () => {
                const blob = new Blob(chunks, {
                  type: mimeType || 'video/webm',
                });
                const url = URL.createObjectURL(blob);
                triggerDownload(url, `${br.scene.id}-turntable-360.webm`);
                window.setTimeout(() => URL.revokeObjectURL(url), 4000);
                restoreAfterCapture();
                renderCaptureBusy = false;
                resolve({ ok: true, note: 'Saved 360° WebM turntable clip.' });
              };
            },
          );
          recorder.start();
          for (let i = 0; i <= totalFrames; i++) {
            const frac = i / totalFrames;
            const ang = startAngle + frac * Math.PI * 2;
            camera.position.set(
              pivot.x + Math.sin(ang) * radius,
              pivot.y + yOff,
              pivot.z + Math.cos(ang) * radius,
            );
            camera.lookAt(pivot);
            compositor.render(
              renderer,
              scene,
              camera,
              0,
              0,
              0,
              vignette,
              usePost,
              ps2Mode,
            );
            await new Promise((r) => window.setTimeout(r, 33));
          }
          recorder.stop();
          return await donePromise;
        } catch (err) {
          restoreAfterCapture();
          renderCaptureBusy = false;
          return {
            ok: false,
            note: `Render failed: ${err instanceof Error ? err.message : String(err)}`,
          };
        }
      };
    };
    bindDirectorBridgeCaptureTools();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('blur', onVisibilityOrBlur);
    document.addEventListener('visibilitychange', onVisibilityOrBlur);
    window.addEventListener('resize', onResize);

    let prevMode: GameMode = modeRef.current;

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let totalElapsed = 0;
    let lastFootstepEmit = 0;
    let lastShimmyEmit = 0;
    let ladderStepAccum = 0;
    let pipeSlideAccum = 0;
    let ladderSlideAccum = 0;
    let fenceStepAccum = 0;
    let hudEmitAccumulator = 0;
    let hasEmittedHudOnce = false;
    let cutsceneUiAccumulator = 0;
    let lastSentCutsceneT = -1;
    let lastCutsceneShotKey = '';
    let lastYawVel = 0;
    let lastPitchVel = 0;
    let prevLightningFlash = 0;
    let thunderTimer = -1;
    let thunderDist = 0.4;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      if (renderCaptureBusy) {
        frameId = requestAnimationFrame(tick);
        return;
      }

      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      totalElapsed += dt;

      const curMode = modeRef.current;
      const curSettings = settingsRef.current;
      syncSettingsToRenderer(curSettings);

      if (curMode !== prevMode) {
        if (curMode === 'playing') {
          camera.clearViewOffset();
          world.setSceneLightingOverride(null);
          renderer.toneMappingExposure = 1.08;
          directorActorPool.hideAll();
          if (Math.abs(camera.fov - curSettings.fov) > 0.05) {
            camera.fov = curSettings.fov;
          }
          camera.updateProjectionMatrix();
          if (
            (prevMode === 'victory' || prevMode === 'gameover') &&
            !cutsceneCtrl.active &&
            !suppressAutoResetOnPlay
          ) {
            resetRun();
          }
          suppressAutoResetOnPlay = false;
          clearAllInputs();
          audio.setActive(!cutsceneCtrl.active);
        } else {
          refreshMenuRuntimeScenes();
          if (curMode === 'title') {
            menuTransition = 0;
          } else if (curMode === 'menu' && prevMode !== 'title') {
            menuTransition = 1;
          }
          if (cutsceneCtrl.active && curMode === 'title') {
            cutsceneCtrl.skip();
            cutsceneRig.root.visible = false;
            callbacksRef.current.onCutsceneFrame(null);
          }
          clearAllInputs();
          document.exitPointerLock?.();
          audio.setActive(false);
        }
        prevMode = curMode;
      }

      const dir = DIRECTOR_MODE_ENABLED ? directorRefProp.current?.current : undefined;
      const dirActive = Boolean(dir && dir.open);

      if (dir) {
        dir.actorPoolRef = directorActorPool;
        dir.activeCameraRef = camera;
        dir.viewportSize = {
          width: Math.max(1, container?.clientWidth || window.innerWidth),
          height: Math.max(1, container?.clientHeight || window.innerHeight),
        };
      }

      if (dir && dir.open !== lastDirectorWasOpen) {
        lastDirectorWasOpen = dir.open;
        if (dir.open) {
          if (cutsceneCtrl.active) {
            dir.t = cutsceneCtrl.t;
            cutsceneCtrl.skip();
          }
          lastSyncedDirectorSceneRef = null;
          dir.lastPlayedCueIds.clear();
          audio.setActive(false);
        } else {
          cutsceneRig.hide();
          cutsceneRig.root.visible = false;
          directorActorPool.hideAll();
          world.setCutsceneMode(false);
          world.setSceneLightingOverride(null);
          renderer.toneMappingExposure = 1.08;
          refreshMenuRuntimeScenes();
        }
      }

      const isRuntimeMenuMode = !dirActive && (curMode === 'title' || curMode === 'menu');
      const activeMenuScene: DirectorScene | null = isRuntimeMenuMode
        ? curMode === 'menu'
          ? menuRuntimeScene
          : titleRuntimeScene
        : null;
      const activeScenePostFx = dirActive && dir
        ? dir.scene.postFx
        : activeMenuScene?.postFx;

      const dirEvalAtT =
        dirActive && dir ? evaluateDirectorOverridesAtTime(dir.scene, dir.t) : null;
      const menuEvalAtT =
        activeMenuScene ? evaluateDirectorOverridesAtTime(activeMenuScene, 0) : null;

      // Advance Day-Night Cycle (active in gameplay, campaign cinematics, and real-world menus!)
      if (dirEvalAtT) {
        simTimeOfDay = dirEvalAtT.timeOfDay;
      } else if (menuEvalAtT) {
        simTimeOfDay = menuEvalAtT.timeOfDay;
      } else if (curSettings.dayNightSpeed > 0.001) {
        simTimeOfDay = (simTimeOfDay + (dt * 24 * curSettings.dayNightSpeed) / 600) % 24;
      }

      if (dirActive && dir) {
        world.setSceneLightingOverride(dir.scene.lights ?? null);
      } else if (activeMenuScene) {
        world.setSceneLightingOverride(activeMenuScene.lights ?? null);
      } else {
        world.setSceneLightingOverride(null);
      }

      renderer.toneMappingExposure = activeScenePostFx?.exposure ?? 1.08;

      const focusX = dirActive
        ? camera.position.x
        : activeMenuScene
          ? activeMenuScene.dropOrigin.x
          : curMode === 'playing' && cutsceneCtrl.active
            ? cutsceneCtrl.frame.cameraPos.x
            : curMode === 'playing'
              ? sim.x
              : MENU_ROOFTOP_ORIGIN.x;
      const focusZ = dirActive
        ? camera.position.z
        : activeMenuScene
          ? activeMenuScene.dropOrigin.z
          : curMode === 'playing' && cutsceneCtrl.active
            ? cutsceneCtrl.frame.cameraPos.z
            : curMode === 'playing'
              ? sim.z
              : MENU_ROOFTOP_ORIGIN.z;

      const weatherOverrides = dirEvalAtT
        ? {
            cloudFullnessOverride: dirEvalAtT.weather.cloudFullness,
            rainIntensityOverride: dirEvalAtT.weather.rainIntensity,
            lightningFlashOverride: dirEvalAtT.weather.lightningFlash,
          }
        : menuEvalAtT
          ? {
              cloudFullnessOverride: menuEvalAtT.weather.cloudFullness,
              rainIntensityOverride: menuEvalAtT.weather.rainIntensity,
              lightningFlashOverride: menuEvalAtT.weather.lightningFlash,
            }
          : curMode === 'playing' && cutsceneCtrl.active && !query.weatherOverride
            ? {
                cloudFullnessOverride: cutsceneCtrl.frame.weather.cloudFullness,
                rainIntensityOverride: cutsceneCtrl.frame.weather.rainIntensity,
              }
            : undefined;

      const isActiveGameplay =
        !dirActive && curMode === 'playing' && !cutsceneCtrl.active;
      const atmoResult = world.updateAtmosphere(
        dt,
        totalElapsed,
        simTimeOfDay,
        focusX,
        focusZ,
        curSettings.lightingBudget,
        isActiveGameplay,
        query.weatherOverride,
        curSettings.cloudQuality,
        weatherOverrides,
      );
      const { atmo, weather, flashlightClick } = atmoResult;
      if (scene.fog instanceof THREE.FogExp2) {
        const distScale = Math.max(
          0.8,
          Math.min(1.65, 68 / Math.max(40, curSettings.drawDistance)),
        );
        const fogMult = activeScenePostFx?.fogDensityMult ?? 1.0;
        scene.fog.density =
          curSettings.fogDensity * distScale * atmo.fogDensityMult * fogMult;
      }

      if (flashlightClick !== null) {
        audio.playFlashlightClick(flashlightClick === 'on');
      }

      if (weather.lightningFlash > 0.35 && prevLightningFlash <= 0.35) {
        thunderDist = Math.max(0.1, 1 - weather.rainIntensity * 0.72);
        thunderTimer = 0.35 + (1 - weather.rainIntensity) * 1.45;
      }
      prevLightningFlash = weather.lightningFlash;
      if (thunderTimer > 0) {
        thunderTimer -= dt;
        if (thunderTimer <= 0) {
          thunderTimer = -1;
          audio.playThunder(thunderDist);
        }
      }

      audio.setStormConditions(
        weather.cloudFullness,
        Math.hypot(weather.windX, weather.windZ),
      );
      audio.setRainIntensity(weather.rainIntensity);
      const coldFactor = computeColdFactor(simTimeOfDay);

      if (container) {
        container.dataset.timeOfDay = simTimeOfDay.toFixed(2);
        container.dataset.phase = atmo.phase;
        container.dataset.weather = weather.rainState;
        container.dataset.rain = weather.rainIntensity.toFixed(2);
        container.dataset.cold = coldFactor.toFixed(2);
        container.dataset.world = activeWorld;
        container.dataset.flashlight = atmoResult.flashlightActualOn ? 'on' : 'off';
        container.dataset.cutscene = cutsceneCtrl.active ? '1' : '0';
        container.dataset.ps2Filter = curSettings.ps2Filter;
        container.dataset.cloudQuality = curSettings.cloudQuality;
        container.dataset.cloudDensity = sampleCloudDensity(
          focusX,
          66,
          focusZ,
          weather,
          totalElapsed,
        ).toFixed(2);
      }

      // Animate swaying chain pendulums, portals, & summit shrine
      const activePendulums = world.getActivePendulums(activeWorld);
      for (const p of activePendulums) {
        const ang = Math.sin(totalElapsed * p.speed + p.phase) * p.amplitude;
        if (p.axis === 'x') p.group.rotation.x = ang;
        else p.group.rotation.z = ang;
      }
      world.portalToEndless.innerRing.rotation.z += dt * 1.4;
      world.portalToEndless.outerRing.rotation.z -= dt * 0.35;
      world.portalToMain.innerRing.rotation.z += dt * 1.4;
      world.portalToMain.outerRing.rotation.z -= dt * 0.35;

      world.summitHaloOuter.rotation.y += dt * 0.65;
      world.summitHaloOuter.rotation.x = Math.sin(totalElapsed * 0.5) * 0.25;
      world.summitHaloInner.rotation.y -= dt * 1.1;
      world.summitHaloInner.rotation.z += dt * 0.5;
      world.summitEyeCore.rotation.y += dt * 1.4;

      world.accentLights.forEach((pt, idx) => {
        if (!pt.visible) return;
        const base = (idx === world.accentLights.length - 1 ? 14 : 7.5) * atmo.beaconBoost;
        const flick =
          Math.sin(totalElapsed * 9.5 + idx * 3.1) * 0.4 +
          Math.sin(totalElapsed * 23.0 + idx) * 0.25;
        pt.intensity = base + flick;
      });

      let blurX = 0;
      let blurY = 0;
      let radialBlur = 0;
      let vignetteStrength = 0.48;

      if (!dirActive || !dir) {
        directorAudioBank.stopAmbientHeli();
      }
      if (dirActive && dir) {
        if (dir.scene !== lastSyncedDirectorSceneRef) {
          lastSyncedDirectorSceneRef = dir.scene;
          cutsceneCtrl.setScene(directorSceneToCinematicDef(dir.scene));
        }
        const dirDt = Math.min(Math.max(rawDt, 0.001), 0.12);

        if (dir.pendingAuditionCue) {
          directorAudioBank.playCue(
            dir.pendingAuditionCue,
            curSettings.muted,
            curSettings.masterVolume,
          );
          dir.pendingAuditionCue = null;
        }

        const prevT = dir.t;
        if (dir.playing) {
          const stepRes = stepTimelineTime(
            dir.t,
            dirDt,
            dir.scene.duration,
            dir.speedMultiplier,
            dir.recordingTake ? false : dir.loop,
          );
          dir.t = stepRes.nextT;
          dir.playing = stepRes.stillPlaying;
          if (stepRes.wrapped) {
            dir.lastPlayedCueIds.clear();
          }
          for (const cue of dir.scene.tracks.soundCues) {
            if (
              cue.t >= prevT &&
              cue.t <= dir.t &&
              !dir.lastPlayedCueIds.has(cue.id)
            ) {
              dir.lastPlayedCueIds.add(cue.id);
              directorAudioBank.playCue(
                cue.type,
                curSettings.muted,
                curSettings.masterVolume,
              );
            }
          }
        }

        const evalRes = evaluateDirectorOverridesAtTime(dir.scene, dir.t);
        const frame = cutsceneCtrl.sample(dir.t, dir.scene.baseFov || curSettings.fov);
        frame.weather = {
          timeOfDay: evalRes.timeOfDay,
          cloudFullness: evalRes.weather.cloudFullness,
          rainIntensity: evalRes.weather.rainIntensity,
          lightningFlash: evalRes.weather.lightningFlash,
        };
        if (evalRes.letterbox !== null) frame.bars = evalRes.letterbox;
        if (evalRes.fade !== null) frame.fade = evalRes.fade;

        const dropOrigin = cutsceneCtrl.sceneDef.dropOrigin;
        if (dir.scene.hasHeli === false) {
          cutsceneRig.hide();
          cutsceneRig.root.visible = false;
        } else {
          cutsceneRig.root.visible = true;
          updateCutsceneProps(
            cutsceneRig,
            frame,
            dir.playing ? dirDt * dir.speedMultiplier : 0.001,
            frame.shot ? dropOrigin.x : frame.cameraPos.x,
            dropOrigin.y,
            frame.shot ? dropOrigin.z : frame.cameraPos.z,
          );
        }
        const sampledActors = sampleDirectorCharacterActors(
          dir.scene.tracks.characterActions,
          dir.t,
        );
        directorActorPool.updateActors(
          dir.recordingTake
            ? sampledActors.filter((a) => a.characterId !== 'elias')
            : sampledActors,
          dir.playing ? dirDt * dir.speedMultiplier : 0.016,
          dir.playing ? dir.speedMultiplier : 1.0,
          camera.position,
          totalElapsed,
        );

        if (dir.recordingTake) {
          if (!dir.recordInitialPlaced) {
            const existingElias = sampledActors.find((a) => a.characterId === 'elias');
            sim.x = existingElias ? existingElias.x : dropOrigin.x;
            sim.y = existingElias ? existingElias.y : dropOrigin.y;
            sim.z = existingElias ? existingElias.z : dropOrigin.z;
            sim.yaw = existingElias ? existingElias.yaw : 0;
            sim.pitch = 0;
            sim.vx = 0;
            sim.vy = 0;
            sim.vz = 0;
            sim.moveState = 'grounded';
            sim.isGrounded = true;
            sim.stamina = sim.maxStamina;
            dir.recordInitialPlaced = true;
          }

          const touch = touchInputRef.current;
          const arrowYaw =
            ((heldKeys.has('ArrowLeft') ? 1 : 0) -
              (heldKeys.has('ArrowRight') ? 1 : 0)) *
            2.1 *
            dirDt;
          const arrowPitch =
            ((heldKeys.has('ArrowUp') ? 1 : 0) -
              (heldKeys.has('ArrowDown') ? 1 : 0)) *
            1.6 *
            dirDt;
          const dYaw = pendingYawDelta + arrowYaw + touch.lookDeltaX;
          const dPitch = pendingPitchDelta + arrowPitch + touch.lookDeltaY;
          pendingYawDelta = 0;
          pendingPitchDelta = 0;
          touch.lookDeltaX = 0;
          touch.lookDeltaY = 0;
          sim.yaw += dYaw;
          sim.pitch = THREE.MathUtils.clamp(sim.pitch + dPitch, -1.42, 1.42);

          const takeInput: InputSnapshot = {
            forward: heldKeys.has('KeyW'),
            backward: heldKeys.has('KeyS'),
            left: heldKeys.has('KeyA'),
            right: heldKeys.has('KeyD'),
            sprint: heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight'),
            jumpHeld: heldKeys.has('Space') || touch.jumpHeld,
            jumpJustPressed: jumpJustPressed || touch.jumpJustPressed,
            grabHeld: heldKeys.has('KeyE') || grabMouseHeld || touch.grabHeld,
            grabJustPressed: grabJustPressed || touch.grabJustPressed,
            vaultJustPressed: vaultJustPressed || touch.vaultJustPressed,
            crouchHeld:
              heldKeys.has('ControlLeft') ||
              heldKeys.has('ControlRight') ||
              touch.crouchHeld,
            crouchJustPressed: crouchJustPressed || touch.crouchJustPressed,
            rollJustPressed: rollJustPressed || touch.rollJustPressed,
            analogX: touch.moveX,
            analogY: touch.moveY,
          };
          jumpJustPressed = false;
          grabJustPressed = false;
          vaultJustPressed = false;
          crouchJustPressed = false;
          rollJustPressed = false;
          touch.jumpJustPressed = false;
          touch.grabJustPressed = false;
          touch.vaultJustPressed = false;
          touch.crouchJustPressed = false;
          touch.rollJustPressed = false;

          stepParkourPhysics(
            sim,
            takeInput,
            dirDt,
            WORLD_BOXES,
            LEDGE_SURFACES,
            WORLD_SLOPES,
            { pipes: CLIMB_PIPES, ladders: CLIMB_LADDERS, fences: CLIMB_FENCES },
          );

          const takeHorizSpeed = Math.hypot(sim.vx, sim.vz);
          const takeClip = mapMovementStateToClip(
            sim.moveState,
            takeHorizSpeed,
            sim.isSprinting ? 1 : 0,
            sim.vy,
          );
          if (
            shouldCaptureTakeSample(
              dir.recordLastSampleT,
              dir.recordLastClip,
              dir.t,
              takeClip,
            )
          ) {
            dir.recordLastSampleT = dir.t;
            dir.recordLastClip = takeClip;
            dir.recordedTakeKeys.push(
              createEliasTakeKeyframe(dir.t, sim.x, sim.y, sim.z, sim.yaw, takeClip),
            );
          }

          if (!dir.playing) {
            dir.recordingTake = false;
            document.exitPointerLock?.();
            if (dir.recordedTakeKeys.length > 0) {
              const minT = dir.recordedTakeKeys[0].t;
              const maxT = dir.recordedTakeKeys[dir.recordedTakeKeys.length - 1].t;
              dir.scene = {
                ...dir.scene,
                tracks: {
                  ...dir.scene.tracks,
                  characterActions: mergeTakeKeyframes(
                    dir.scene.tracks.characterActions,
                    dir.recordedTakeKeys,
                    minT,
                    maxT,
                  ),
                },
              };
              saveDirectorAutosave(dir.scene);
            }
            dir.recordedTakeKeys = [];
          }

          world.setCutsceneMode(false);
          camera.position.set(sim.x, sim.y + sim.eyeHeight, sim.z);
          camera.rotation.order = 'YXZ';
          camera.rotation.set(sim.pitch, sim.yaw, 0);
          if (Math.abs(camera.fov - (dir.scene.baseFov || curSettings.fov)) > 0.05) {
            camera.fov = dir.scene.baseFov || curSettings.fov;
            camera.updateProjectionMatrix();
          }
          world.updateBodyAnimation({
            moveState: sim.moveState,
            px: sim.x,
            py: sim.y,
            pz: sim.z,
            yaw: sim.yaw,
            pitch: sim.pitch,
            eyeHeight: sim.eyeHeight,
            stridePhase: sim.stridePhase,
            sprintBlend: sim.isSprinting ? 1 : 0,
            horizSpeed: takeHorizSpeed,
            shimmyDist: 0,
            idleTime: sim.idleTime,
            transitionProgress: 0,
            staminaRatio: sim.stamina / sim.maxStamina,
            nearGrab: false,
            coldFactor,
            rainIntensity: weather.rainIntensity,
            dt: dirDt,
          });
          world.updateShadowFocus(sim.x, sim.y, sim.z);
          _playerPos.set(sim.x, sim.y, sim.z);
          world.updateParticles(
            dirDt,
            totalElapsed,
            _playerPos,
            weather,
            coldFactor,
            0,
            sim.yaw,
            sim.pitch,
            sim.eyeHeight,
          );
          callbacksRef.current.onCutsceneFrame(null);
        } else {
        world.setCutsceneMode(!frame.hands || dir.freeCamEnabled || Boolean(evalRes.cam));

        if (evalRes.cam) {
          dir.evaluatedSceneCam = {
            px: evalRes.cam.px,
            py: evalRes.cam.py,
            pz: evalRes.cam.pz,
            yaw: evalRes.cam.yaw,
            pitch: evalRes.cam.pitch,
            roll: evalRes.cam.roll,
            fov: evalRes.cam.fov,
          };
        } else if (frame.shot) {
          if (frame.shot.target === 'cabin') {
            _cutCamPos
              .set(frame.shot.px, frame.shot.py, frame.shot.pz)
              .applyMatrix4(cutsceneRig.heli.matrixWorld);
            _cutLookAt
              .set(frame.shot.tx ?? 0, frame.shot.ty ?? 0.2, frame.shot.tz ?? 1.4)
              .applyMatrix4(cutsceneRig.heli.matrixWorld);
          } else if (frame.shot.target === 'heli') {
            _cutCamPos.set(frame.shot.px, frame.shot.py, frame.shot.pz);
            _cutLookAt.copy(cutsceneRig.heli.position);
          } else if (frame.ragdoll) {
            _cutCamPos.set(frame.shot.px, frame.shot.py, frame.shot.pz);
            _cutLookAt.set(
              frame.ragdoll.pos.x,
              frame.ragdoll.pos.y + Math.max(0.45, 0.85 + frame.ragdoll.hipsOffsetY * 0.45),
              frame.ragdoll.pos.z,
            );
          } else {
            _cutCamPos.set(frame.shot.px, frame.shot.py, frame.shot.pz);
            _cutLookAt.set(
              frame.shot.tx ?? dropOrigin.x,
              frame.shot.ty ?? dropOrigin.y + 0.72,
              frame.shot.tz ?? dropOrigin.z,
            );
          }
          camera.position.copy(_cutCamPos);
          camera.lookAt(_cutLookAt);
          camera.rotation.order = 'YXZ';
          dir.evaluatedSceneCam = {
            px: camera.position.x,
            py: camera.position.y,
            pz: camera.position.z,
            yaw: camera.rotation.y,
            pitch: camera.rotation.x,
            roll: frame.roll,
            fov: frame.fov,
          };
        } else {
          dir.evaluatedSceneCam = {
            px: frame.cameraPos.x,
            py: frame.cameraPos.y,
            pz: frame.cameraPos.z,
            yaw: frame.yaw,
            pitch: frame.pitch,
            roll: frame.roll,
            fov: frame.fov,
          };
        }

        if (dir.freeCamEnabled) {
          dir.freeCamPose = stepFreeCamPose(dir.freeCamPose, dir.freeCamInput, dirDt);
          dir.freeCamInput.mouseDeltaX = 0;
          dir.freeCamInput.mouseDeltaY = 0;
          camera.position.set(dir.freeCamPose.px, dir.freeCamPose.py, dir.freeCamPose.pz);
          camera.rotation.order = 'YXZ';
          camera.rotation.set(dir.freeCamPose.pitch, dir.freeCamPose.yaw, dir.freeCamPose.roll);
          if (Math.abs(camera.fov - dir.freeCamPose.fov) > 0.05) {
            camera.fov = dir.freeCamPose.fov;
            camera.updateProjectionMatrix();
          }
        } else {
          const c = dir.evaluatedSceneCam;
          const driftCfg = dir.scene.cameraDrift;
          const driftOn = Boolean(driftCfg?.enabled);
          const driftAmp = driftOn ? driftCfg?.amp ?? 0.04 : 0;
          const driftSpd = driftOn ? driftCfg?.speed ?? 0.45 : 0;
          const dx = driftOn ? Math.sin(totalElapsed * driftSpd) * driftAmp : 0;
          const dy = driftOn
            ? Math.sin(totalElapsed * driftSpd * 1.45 + 0.9) * driftAmp * 0.55
            : 0;
          camera.position.set(c.px + dx, c.py + dy, c.pz);
          camera.rotation.order = 'YXZ';
          camera.rotation.set(c.pitch, c.yaw, c.roll);
          if (Math.abs(camera.fov - c.fov) > 0.05) {
            camera.fov = c.fov;
            camera.updateProjectionMatrix();
          }
        }

        if (frame.hands && !dir.freeCamEnabled && !evalRes.cam) {
          world.updateBodyAnimation({
            moveState: 'grounded',
            px: frame.cameraPos.x,
            py: dropOrigin.y,
            pz: frame.cameraPos.z,
            yaw: frame.yaw,
            pitch: frame.pitch,
            eyeHeight: 1.56,
            stridePhase: 0,
            sprintBlend: 0,
            horizSpeed: 0,
            shimmyDist: 0,
            idleTime: frame.t,
            transitionProgress: 0,
            staminaRatio: 1,
            nearGrab: false,
            coldFactor,
            rainIntensity: weather.rainIntensity,
            dt,
          });
        }

        vignetteStrength = activeScenePostFx?.vignette ?? 0.42;
        world.updateShadowFocus(camera.position.x, dropOrigin.y, camera.position.z);
        _playerPos.set(camera.position.x, dropOrigin.y, camera.position.z);
        world.updateParticles(
          dt,
          totalElapsed,
          _playerPos,
          weather,
          coldFactor,
          0,
          camera.rotation.y,
          camera.rotation.x,
          1.56,
        );

        directorAudioBank.updateAmbientHeli({
          playing: dir.playing && !dir.recordingTake,
          hasHeli: dir.scene.hasHeli !== false,
          muted: curSettings.muted,
          masterVol: curSettings.masterVolume,
          t: dir.t,
          cabinEndTime: cutsceneCtrl.sceneDef.cabinEndTime,
          heliExitTime: cutsceneCtrl.sceneDef.heliExitTime,
          doorOpen:
            dir.scene.id === 'act1_scene1_drop'
              ? THREE.MathUtils.clamp((dir.t - 38.6) / 0.55, 0, 1)
              : 1,
          inCabin:
            dir.t < cutsceneCtrl.sceneDef.cabinEndTime ||
            frame.shot?.target === 'cabin',
          isCockpitShot:
            frame.shot?.target === 'cabin' && (frame.shot?.tz ?? 0) < -1.2,
          distFromCamera: Math.hypot(
            camera.position.x - frame.heli.x,
            camera.position.y - frame.heli.y,
            camera.position.z - frame.heli.z,
          ),
          subActive: Boolean(frame.sub && frame.subA > 0.12),
          timeScale: frame.timeScale,
        });

        cutsceneUiAccumulator += dt;
        if (
          cutsceneUiAccumulator >= 0.033 ||
          Math.abs(frame.t - lastSentCutsceneT) > 0.04
        ) {
          cutsceneUiAccumulator = 0;
          lastSentCutsceneT = frame.t;
          callbacksRef.current.onCutsceneFrame({ ...frame });
        }
        }
      } else if ((curMode === 'title' || curMode === 'menu') && activeMenuScene) {
        world.setCutsceneMode(true);
        cutsceneRig.root.visible = false;
        const menuDt = Math.min(Math.max(rawDt, 0.001), 0.5);
        const targetTrans = curMode === 'menu' ? 1 : 0;
        if (Math.abs(menuTransition - targetTrans) > 0.001) {
          const dirSign = targetTrans > menuTransition ? 1 : -1;
          menuTransition = THREE.MathUtils.clamp(
            menuTransition + dirSign * (menuDt / 0.9),
            0,
            1,
          );
        }
        const blend = menuTransition * menuTransition * (3 - 2 * menuTransition);

        const titleEval = evaluateDirectorOverridesAtTime(titleRuntimeScene, 0);
        const menuEval = evaluateDirectorOverridesAtTime(menuRuntimeScene, 0);
        const camT = titleEval.cam ?? {
          px: MENU_ROOFTOP_ORIGIN.x - 1.2,
          py: MENU_ROOFTOP_ORIGIN.y + 1.45,
          pz: MENU_ROOFTOP_ORIGIN.z + 2.4,
          yaw: -0.62,
          pitch: 0.01,
          roll: 0,
          fov: 48,
        };
        const camM = menuEval.cam ?? {
          px: MENU_ROOFTOP_ORIGIN.x - 1.5,
          py: MENU_ROOFTOP_ORIGIN.y + 1.55,
          pz: MENU_ROOFTOP_ORIGIN.z + 1.4,
          yaw: -0.82,
          pitch: -0.02,
          roll: 0,
          fov: 45,
        };
        const par = menuParallaxPropRef.current?.current ?? { x: 0, y: 0 };
        const driftCfg = activeMenuScene.cameraDrift;
        const driftAmp = driftCfg?.enabled ? driftCfg.amp : 0.04;
        const driftSpd = driftCfg?.speed ?? 0.4;
        const driftX = Math.sin(totalElapsed * driftSpd) * driftAmp;
        const driftY = Math.sin(totalElapsed * driftSpd * 1.45 + 0.8) * driftAmp * 0.55;
        const selPitchBias =
          curMode === 'menu' ? (menuSelectedIndexRef.current - 1.5) * -0.012 : 0;

        const aspect = renderer.domElement.width / Math.max(1, renderer.domElement.height);
        const portraitFactor =
          aspect < 0.85 ? THREE.MathUtils.clamp((0.85 - aspect) / 0.45, 0, 1) * blend : 0;
        camera.position.set(
          THREE.MathUtils.lerp(camT.px, camM.px, blend) + driftX + par.x * 0.14,
          THREE.MathUtils.lerp(camT.py, camM.py, blend) + driftY - par.y * 0.09,
          THREE.MathUtils.lerp(camT.pz, camM.pz, blend),
        );
        camera.rotation.order = 'YXZ';
        camera.rotation.set(
          THREE.MathUtils.lerp(camT.pitch, camM.pitch, blend) + selPitchBias + par.y * 0.035,
          THREE.MathUtils.lerp(camT.yaw, camM.yaw, blend) - par.x * 0.05 - portraitFactor * 0.11,
          THREE.MathUtils.lerp(camT.roll, camM.roll, blend),
        );
        const menuFov = THREE.MathUtils.lerp(camT.fov, camM.fov, blend) + portraitFactor * 8;
        if (Math.abs(camera.fov - menuFov) > 0.05) {
          camera.fov = menuFov;
          camera.updateProjectionMatrix();
        }

        const menuActors = sampleDirectorCharacterActors(
          activeMenuScene.tracks.characterActions,
          0,
        );
        directorActorPool.updateActors(
          menuActors,
          menuDt,
          1.0,
          camera.position,
          totalElapsed,
        );

        vignetteStrength = activeScenePostFx?.vignette ?? 0.44;
        world.updateShadowFocus(
          activeMenuScene.dropOrigin.x,
          activeMenuScene.dropOrigin.y,
          activeMenuScene.dropOrigin.z,
        );
        _playerPos.set(
          activeMenuScene.dropOrigin.x,
          activeMenuScene.dropOrigin.y,
          activeMenuScene.dropOrigin.z,
        );
        world.updateParticles(
          menuDt,
          totalElapsed,
          _playerPos,
          weather,
          coldFactor,
          0,
          camera.rotation.y,
          camera.rotation.x,
          1.56,
        );

        if (container) {
          container.dataset.menuScene =
            curMode === 'title' ? 'REAL_WORLD_TITLE' : 'REAL_WORLD_MENU';
        }
      } else if (curMode === 'playing' && cutsceneCtrl.active) {
        const cutsceneDt = Math.min(Math.max(rawDt, 0.001), 0.12);
        const frame = cutsceneCtrl.step(cutsceneDt, curSettings.fov);
        if (!frame) {
          skipCutscene();
        } else {
          const dropOrigin = cutsceneCtrl.sceneDef.dropOrigin;
          cutsceneRig.root.visible = true;
          updateCutsceneProps(
            cutsceneRig,
            frame,
            cutsceneDt,
            frame.shot ? dropOrigin.x : frame.cameraPos.x,
            dropOrigin.y,
            frame.shot ? dropOrigin.z : frame.cameraPos.z,
          );
          if (playMode === 'extraction' && extractionRun) {
            world.syncExtractionVisuals(
              extractionRun.worldLoot,
              extractionRun.evacZone,
              extractionRun.spawnVariant === 'truck_tailgate',
              totalElapsed,
            );
          } else {
            world.syncExtractionVisuals(null, null, false, totalElapsed);
          }
          world.setCutsceneMode(!frame.hands);

          if (frame.ragdoll) {
            if (frame.ragdoll.grounded && !lastCutsceneRagGrounded) {
              world.spawnBurst(
                frame.ragdoll.pos.x,
                frame.ragdoll.pos.y + 0.08,
                frame.ragdoll.pos.z,
                18,
              );
            }
            lastCutsceneRagGrounded = frame.ragdoll.grounded;
          } else {
            lastCutsceneRagGrounded = false;
          }

          if (frame.shot) {
            if (frame.shot.target === 'cabin') {
              _cutCamPos
                .set(frame.shot.px, frame.shot.py, frame.shot.pz)
                .applyMatrix4(cutsceneRig.heli.matrixWorld);
              _cutLookAt
                .set(frame.shot.tx ?? 0, frame.shot.ty ?? 0.2, frame.shot.tz ?? 1.4)
                .applyMatrix4(cutsceneRig.heli.matrixWorld);
            } else if (frame.shot.target === 'heli') {
              _cutCamPos.set(frame.shot.px, frame.shot.py, frame.shot.pz);
              _cutLookAt.copy(cutsceneRig.heli.position);
            } else if (frame.ragdoll) {
              _cutCamPos.set(frame.shot.px, frame.shot.py, frame.shot.pz);
              _cutLookAt.set(
                frame.ragdoll.pos.x,
                frame.ragdoll.pos.y + Math.max(0.45, 0.85 + frame.ragdoll.hipsOffsetY * 0.45),
                frame.ragdoll.pos.z,
              );
            } else {
              _cutCamPos.set(frame.shot.px, frame.shot.py, frame.shot.pz);
              _cutLookAt.set(
                frame.shot.tx ?? dropOrigin.x,
                frame.shot.ty ?? dropOrigin.y + 0.72,
                frame.shot.tz ?? dropOrigin.z,
              );
            }
            camera.position.copy(_cutCamPos);
            camera.lookAt(_cutLookAt);
            camera.rotation.z += frame.roll;
          } else {
            camera.position.set(
              frame.cameraPos.x,
              frame.cameraPos.y,
              frame.cameraPos.z,
            );
            camera.rotation.order = 'YXZ';
            camera.rotation.set(frame.pitch, frame.yaw, frame.roll);
          }

          if (Math.abs(camera.fov - frame.fov) > 0.05) {
            camera.fov = frame.fov;
            camera.updateProjectionMatrix();
          }

          if (frame.hands) {
            world.updateBodyAnimation({
              moveState: 'grounded',
              px: frame.cameraPos.x,
              py: dropOrigin.y,
              pz: frame.cameraPos.z,
              yaw: frame.yaw,
              pitch: frame.pitch,
              eyeHeight: 1.56,
              stridePhase: 0,
              sprintBlend: 0,
              horizSpeed: 0,
              shimmyDist: 0,
              idleTime: frame.t,
              transitionProgress: 0,
              staminaRatio: 1,
              nearGrab: false,
              coldFactor,
              rainIntensity: weather.rainIntensity,
              dt,
            });
          }

          world.updateShadowFocus(
            camera.position.x,
            dropOrigin.y,
            camera.position.z,
          );
          _playerPos.set(camera.position.x, dropOrigin.y, camera.position.z);
          world.updateParticles(
            dt,
            totalElapsed,
            _playerPos,
            weather,
            coldFactor,
            frame.hands ? 0.65 : 0,
            frame.yaw,
            frame.pitch,
            1.56,
          );

          const shotKey = `${frame.sceneId}:${frame.shot ? frame.shot.target : 'fp'}`;
          cutsceneUiAccumulator += dt;
          if (cutsceneUiAccumulator >= 0.033 || shotKey !== lastCutsceneShotKey) {
            lastCutsceneShotKey = shotKey;
            cutsceneUiAccumulator = 0;
            callbacksRef.current.onCutsceneFrame({ ...frame });
          }
        }
      } else if (curMode === 'playing') {
        cutsceneRig.root.visible = false;
        world.setCutsceneMode(false);
        elapsedSeconds += dt;
        portalCooldown = Math.max(0, portalCooldown - dt);

        const arrowYaw =
          ((heldKeys.has('ArrowLeft') ? 1 : 0) -
            (heldKeys.has('ArrowRight') ? 1 : 0)) *
          2.1 *
          dt;
        const arrowPitch =
          ((heldKeys.has('ArrowUp') ? 1 : 0) -
            (heldKeys.has('ArrowDown') ? 1 : 0)) *
          1.6 *
          dt;

        const touch = touchInputRef.current;
        const dYaw = pendingYawDelta + arrowYaw + touch.lookDeltaX;
        const dPitch = pendingPitchDelta + arrowPitch + touch.lookDeltaY;
        pendingYawDelta = 0;
        pendingPitchDelta = 0;
        touch.lookDeltaX = 0;
        touch.lookDeltaY = 0;

        sim.yaw += dYaw;
        sim.pitch = THREE.MathUtils.clamp(sim.pitch + dPitch, -1.42, 1.42);

        lastYawVel = THREE.MathUtils.lerp(
          lastYawVel,
          dYaw / dt,
          Math.min(1, 14 * dt),
        );
        lastPitchVel = THREE.MathUtils.lerp(
          lastPitchVel,
          dPitch / dt,
          Math.min(1, 14 * dt),
        );

        const input: InputSnapshot = {
          forward: heldKeys.has('KeyW'),
          backward: heldKeys.has('KeyS'),
          left: heldKeys.has('KeyA'),
          right: heldKeys.has('KeyD'),
          sprint: heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight'),
          jumpHeld: heldKeys.has('Space') || touch.jumpHeld,
          jumpJustPressed: jumpJustPressed || touch.jumpJustPressed,
          grabHeld: heldKeys.has('KeyE') || grabMouseHeld || touch.grabHeld,
          grabJustPressed: grabJustPressed || touch.grabJustPressed,
          vaultJustPressed: vaultJustPressed || touch.vaultJustPressed,
          crouchHeld:
            heldKeys.has('ControlLeft') ||
            heldKeys.has('ControlRight') ||
            touch.crouchHeld,
          crouchJustPressed: crouchJustPressed || touch.crouchJustPressed,
          rollJustPressed: rollJustPressed || touch.rollJustPressed,
          analogX: touch.moveX,
          analogY: touch.moveY,
        };
        jumpJustPressed = false;
        grabJustPressed = false;
        vaultJustPressed = false;
        crouchJustPressed = false;
        rollJustPressed = false;
        touch.jumpJustPressed = false;
        touch.grabJustPressed = false;
        touch.vaultJustPressed = false;
        touch.crouchJustPressed = false;
        touch.rollJustPressed = false;

        const activeBoxes =
          activeWorld === 'main' ? WORLD_BOXES : endlessWindow.blocks;
        const activeSlopes =
          activeWorld === 'main' ? WORLD_SLOPES : endlessWindow.slopes;
        const activeLedges =
          activeWorld === 'main' ? LEDGE_SURFACES : endlessWindow.ledges;
        const activeClimbs =
          activeWorld === 'main'
            ? { pipes: CLIMB_PIPES, ladders: CLIMB_LADDERS, fences: CLIMB_FENCES }
            : { pipes: [], ladders: [], fences: [] };

        const prevStamina = sim.stamina;
        const prevX = sim.x;
        const prevZ = sim.z;
        const events = stepParkourPhysics(
          sim,
          input,
          dt,
          activeBoxes,
          activeLedges,
          activeSlopes,
          activeClimbs,
        );

        // Apply backpack weight encumbrance in Runner Extraction
        if (playMode === 'extraction' && extractionRun) {
          const enc = computeEncumbrance(
            getBackpackWeightKg(extractionRun.backpack),
            extractionRun.maxWeightKg,
          );
          if (enc.loadRatio > 0.01) {
            if (sim.isGrounded) {
              sim.x = prevX + (sim.x - prevX) * enc.speedMult;
              sim.z = prevZ + (sim.z - prevZ) * enc.speedMult;
              sim.vx *= enc.speedMult;
              sim.vz *= enc.speedMult;
            }
            if (sim.stamina < prevStamina) {
              const extraDrain = (prevStamina - sim.stamina) * (enc.staminaDrainMult - 1);
              sim.stamina = Math.max(0, sim.stamina - extraDrain);
            }
          }
        }

        // Endless Trial Chunk Window Updates (Campaign mode only)
        if (playMode === 'campaign' && activeWorld === 'endless') {
          const idx = getEndlessChunkIndex(sim.z);
          if (idx !== currentEndlessChunkIdx) {
            currentEndlessChunkIdx = idx;
            endlessWindow = createEndlessCourseWindow(idx, 2, 6);
            world.syncEndlessChunks(endlessWindow.chunks);
          }
          const distM = Math.max(0, Math.round(ENDLESS_SPAWN.z - sim.z));
          if (distM > endlessBestDistance) endlessBestDistance = distM;
        }

        // Portal Teleportation (Campaign only)
        const inToEndless =
          playMode === 'campaign' &&
          activeWorld === 'main' &&
          isInsidePortal(sim.x, sim.y, sim.z, PORTAL_TO_ENDLESS);
        const inToMain =
          playMode === 'campaign' &&
          activeWorld === 'endless' &&
          isInsidePortal(sim.x, sim.y, sim.z, PORTAL_TO_MAIN);

        const autoTriggerEndless =
          inToEndless &&
          portalCooldown <= 0 &&
          Math.hypot(sim.x - PORTAL_TO_ENDLESS.x, sim.z - PORTAL_TO_ENDLESS.z) <
            PORTAL_TO_ENDLESS.radius * 0.62;
        const autoTriggerMain =
          inToMain &&
          portalCooldown <= 0 &&
          Math.hypot(sim.x - PORTAL_TO_MAIN.x, sim.z - PORTAL_TO_MAIN.z) <
            PORTAL_TO_MAIN.radius * 0.62;

        if (playMode === 'campaign') {
          if (
            (portalJustPressed && (inToEndless || inToMain)) ||
            autoTriggerEndless ||
            autoTriggerMain
          ) {
            portalJustPressed = false;
            switchWorld(inToEndless ? 'endless' : 'main');
          }
        } else if (playMode === 'extraction' && extractionRun) {
          if (dropLastJustPressed && extractionRun.backpack.length > 0) {
            dropLootIndex(extractionRun.backpack.length - 1);
          }
          if (portalJustPressed) {
            interactWorld();
          }
        }
        dropLastJustPressed = false;
        portalJustPressed = false;

        if (transientPromptTimer > 0) {
          transientPromptTimer = Math.max(0, transientPromptTimer - dt);
          if (transientPromptTimer === 0) transientPromptOverride = null;
        }
        if (extractIntroTimer > 0) {
          extractIntroTimer = Math.max(0, extractIntroTimer - dt);
        }

        // Procedural HD audio & burst particles
        if (events.jumped) {
          audio.playJump(false);
          if (sim.jumpKind === 'run') audio.playExertionBreath(0.38);
        }
        if (events.startedSkid) {
          audio.playSkidStop(sim.currentSurface);
          world.spawnBurst(sim.x, sim.y + 0.06, sim.z, 5);
        }
        if (events.ledgeJumped) {
          audio.playJump(true);
          world.spawnBurst(sim.x, sim.y + 0.9, sim.z, 8);
        }
        if (events.startedSlide) {
          audio.playSlide();
          world.spawnBurst(sim.x, sim.y + 0.1, sim.z, 10);
        }
        if (events.startedRoll) {
          audio.playRoll(events.startedDiveRoll);
          world.spawnBurst(
            sim.x,
            sim.y + 0.12,
            sim.z,
            events.startedDiveRoll ? 12 : 9,
          );
        }
        if (sim.moveState === 'sliding' && Math.random() < 0.35) {
          world.spawnBurst(sim.x, sim.y + 0.05, sim.z, 2);
        }
        if (events.landedImpact > 0) {
          audio.playLanding(
            events.landedImpact,
            sim.currentSurface,
            events.landedKind === 'hard',
          );
          if (events.landedKind === 'hard') audio.playExertionBreath(0.68);
          world.spawnBurst(
            sim.x,
            sim.y,
            sim.z,
            Math.floor(5 + events.landedImpact * 14),
          );
        }
        if (events.grabbedLedge) {
          audio.playLedgeGrab();
          world.spawnBurst(sim.x, sim.y + 1.35, sim.z, 6);
        }
        if (events.braceScraped) {
          audio.playBraceScrape();
        }
        if (events.startedLedgeHop) {
          audio.playLedgeHopWindup();
          world.spawnBurst(sim.x, sim.y + 1.25, sim.z, 5);
        }
        if (events.startedDropToHang) {
          audio.playDropToHang();
          world.spawnBurst(sim.x, sim.y + 0.08, sim.z, 5);
        }
        if (events.slippedExhausted) {
          audio.playSlipExhausted();
          world.spawnBurst(sim.x, sim.y + 1.3, sim.z, 10);
        }
        if (events.collapsedSplat) {
          audio.playCollapseSplat();
          world.spawnBurst(sim.x, sim.y + 0.12, sim.z, 14);
        }
        if (events.deadSplat) {
          audio.playDeadSplat();
          world.spawnBurst(sim.x, sim.y + 0.15, sim.z, 20);
          deadSplatTimer = 0.001;
        }
        if (events.gotUp) {
          audio.playGetUp();
          world.spawnBurst(sim.x, sim.y + 0.08, sim.z, 5);
        }
        if (events.mantled) {
          audio.playMantle(events.mantleVariant ?? 'fast');
        }
        if (events.vaulted) {
          audio.playVault(events.vaultedVariant ?? 'speedVault');
          const dustPt = sim.vaultHandTarget ?? { x: sim.x, y: sim.y + 0.8, z: sim.z };
          world.spawnBurst(dustPt.x, dustPt.y + 0.05, dustPt.z, 7);
        }
        if (events.grabbedPipeKind) {
          audio.playPipeGrab(events.grabbedPipeKind);
        }
        if (events.pipeReachStepKind) {
          audio.playPipeReach(events.pipeReachStepKind);
        }
        if (events.pipeSlideDist > 0 && events.pipeSlideKind) {
          pipeSlideAccum += events.pipeSlideDist;
          if (pipeSlideAccum > 0.24) {
            pipeSlideAccum = 0;
            audio.playPipeSlideStep(0.95, events.pipeSlideKind);
          }
        }
        if (events.grabbedLadder) {
          audio.playLadderStep();
        }
        if (events.ladderStepDist > 0) {
          ladderStepAccum += events.ladderStepDist;
          if (ladderStepAccum >= 0.34) {
            ladderStepAccum -= 0.34;
            audio.playLadderStep();
          }
        }
        if (events.ladderSlideDist > 0) {
          ladderSlideAccum += events.ladderSlideDist;
          if (ladderSlideAccum > 0.28) {
            ladderSlideAccum = 0;
            audio.playLadderSlidePulse(0.95);
          }
        }
        if (events.grabbedFence) {
          audio.playFenceGrab();
        }
        if (events.fenceStepDist > 0) {
          fenceStepAccum += events.fenceStepDist;
          if (fenceStepAccum >= 0.38) {
            fenceStepAccum -= 0.38;
            audio.playFenceStep();
          }
        }
        if (events.fenceSwingOver) {
          audio.playFenceSwingOver();
        }
        if (events.electricShock) {
          audio.playElectricShock();
          world.spawnBurst(sim.x, sim.y + 1.18, sim.z, 12);
          shockVesselAccum += events.shockDamage;
          if (shockVesselAccum >= 1) {
            const lost = Math.floor(shockVesselAccum);
            shockVesselAccum -= lost;
            vessels = Math.max(0, vessels - lost);
          }
        }
        const stepInterval = sim.moveState === 'crouching' ? 1.35 : 1.75;
        if (sim.walkCycleDist - lastFootstepEmit > stepInterval) {
          lastFootstepEmit = sim.walkCycleDist;
          const intensity =
            sim.moveState === 'crouching' ? 0.42 : sim.isSprinting ? 1.25 : 0.82;
          audio.playFootstep(
            intensity,
            sim.isSprinting,
            sim.moveState === 'crouching',
            sim.currentSurface,
          );
        }
        if (sim.shimmyCycleDist - lastShimmyEmit > 0.72) {
          lastShimmyEmit = sim.shimmyCycleDist;
          audio.playShimmy();
        }
        const currHorizSpeed = Math.hypot(sim.vx, sim.vz);
        audio.updateAmbience(
          currHorizSpeed,
          sim.vy,
          sim.y,
          atmo.nightFactor,
        );
        const tensionMetrics = audio.updateTensionLayer(
          dt,
          sim.stamina / sim.maxStamina,
          currHorizSpeed,
          sim.vy,
          sim.moveState,
          atmo.nightFactor,
        );

        // Fatal Unrolled Impact (dead_splat) or electrocution -> vessel loss or gameover
        let triggeredGameOver = vessels <= 0;
        if (sim.moveState === 'dead_splat') {
          deadSplatTimer += dt;
          vignetteStrength = 0.76;
          if (deadSplatTimer >= 1.15) {
            deadSplatTimer = 0;
            falls += 1;
            vessels -= 1;
            if (vessels <= 0) {
              triggeredGameOver = true;
            } else {
              respawnAtCheckpoint();
            }
          }
        }

        // Checkpoints & Summit Goal (Main Courtyard)
        if (activeWorld === 'main') {
          for (const cp of CHECKPOINTS) {
            if (cp.index > checkpointIdx) {
              const dist = Math.hypot(sim.x - cp.x, sim.y - cp.y, sim.z - cp.z);
              if (dist < 3.0 && sim.isGrounded) {
                checkpointIdx = cp.index;
                vessels = Math.min(maxVessels, vessels + 1);
                audio.playCheckpoint();
                const cv = world.checkpointVisuals[cp.index];
                if (cv && !cv.activated) {
                  cv.activated = true;
                  cv.beaconMat.color.setHex(0xf2a649);
                  cv.beaconMat.emissive.setHex(0xd97724);
                  cv.beaconMat.emissiveIntensity = 2.4;
                  if (cv.light) {
                    cv.light.color.setHex(0xe08d38);
                    cv.light.intensity = 9.0;
                  }
                }
              }
            }
          }
        }

        // Mode-specific Objectives & Outcomes
        let handledTerminalTransition = false;
        if (playMode === 'extraction' && extractionRun) {
          const extRes = stepExtractionRun(
            extractionRun,
            dt,
            { x: sim.x, y: sim.y, z: sim.z },
            heldKeys.has('KeyF'),
          );
          if (extRes.nukeAlertTriggered) {
            audio.playThunder(0.35);
          }
          if (extRes.finished) {
            handledTerminalTransition = true;
            const extSnap = buildExtractionHudSnapshot(extractionRun, {
              x: sim.x,
              y: sim.y,
              z: sim.z,
            });
            const isWin = extRes.outcome === 'freedom';
            if (isWin) {
              unlockAchievement('extract_freedom');
              if (extractionRun.backpack.some((b) => b.isUnknown)) {
                unlockAchievement('extract_unknown');
              }
              if (extractionRun.elapsedSeconds < 600) {
                unlockAchievement('extract_under_10m');
              }
              audio.playVictory();
            } else {
              if (extRes.outcome === 'empty_hands') {
                unlockAchievement('empty_hands_ending');
              }
              audio.playAbyssFall();
            }
            clearAllInputs();
            document.exitPointerLock?.();
            callbacksRef.current.onHudUpdate({
              mode: isWin ? 'victory' : 'gameover',
              playMode,
              extraction: extSnap,
              training: null,
              world: activeWorld,
              moveState: sim.moveState,
              stamina: Math.round(sim.stamina),
              maxStamina: sim.maxStamina,
              vessels,
              maxVessels,
              checkpointIndex: checkpointIdx,
              totalCheckpoints: CHECKPOINTS.length - 1,
              checkpointLabel: extractionRun.evacZone.label,
              elapsedSeconds: extractionRun.elapsedSeconds,
              falls,
              endlessSequence: 0,
              endlessDistance: 0,
              endlessBestDistance,
              nearPortalPrompt: null,
              nearGrabPrompt: false,
              nearVaultPrompt: false,
              nearClimbPrompt: null,
              activeClimbKind: null,
              canMantlePrompt: false,
              canSlidePrompt: false,
              canRollPrompt: false,
              staminaLow: false,
              isGrounded: sim.isGrounded,
              isSprinting: false,
              speed: 0,
              weatherLabel: getWeatherLabel(weather),
              coldFactor,
              isStealth: sim.isStealth,
              stealthNoise: sim.stealthNoise,
              stealthBlockedPrompt: false,
              onElectrifiedFence: false,
              electricShockAlert: false,
            });
            callbacksRef.current.onModeChange(isWin ? 'victory' : 'gameover');
          }
        } else if (playMode === 'training' && trainingRun) {
          const trRes = stepTrainingRun(trainingRun, dt, {
            x: sim.x,
            y: sim.y,
            z: sim.z,
          });
          if (trRes.justStarted) {
            audio.playCheckpoint();
          }
          if (trRes.justFinished) {
            handledTerminalTransition = true;
            saveTrainingRecord(
              trainingRun.course.id,
              trainingRun.timeSeconds,
              trainingRun.earnedMedal,
            );
            audio.playVictory();
            clearAllInputs();
            document.exitPointerLock?.();
            callbacksRef.current.onHudUpdate({
              mode: 'victory',
              playMode,
              extraction: null,
              training: buildTrainingHudSnapshot(trainingRun),
              world: activeWorld,
              moveState: sim.moveState,
              stamina: Math.round(sim.stamina),
              maxStamina: sim.maxStamina,
              vessels,
              maxVessels,
              checkpointIndex: 0,
              totalCheckpoints: 1,
              checkpointLabel: trainingRun.course.title,
              elapsedSeconds: trainingRun.timeSeconds,
              falls,
              endlessSequence: 0,
              endlessDistance: 0,
              endlessBestDistance,
              nearPortalPrompt: null,
              nearGrabPrompt: false,
              nearVaultPrompt: false,
              nearClimbPrompt: null,
              activeClimbKind: null,
              canMantlePrompt: false,
              canSlidePrompt: false,
              canRollPrompt: false,
              staminaLow: false,
              isGrounded: sim.isGrounded,
              isSprinting: false,
              speed: 0,
              weatherLabel: getWeatherLabel(weather),
              coldFactor,
              isStealth: sim.isStealth,
              stealthNoise: sim.stealthNoise,
              stealthBlockedPrompt: false,
              onElectrifiedFence: false,
              electricShockAlert: false,
            });
            callbacksRef.current.onModeChange('victory');
          }
        }

        const goalDist =
          !handledTerminalTransition &&
          playMode === 'campaign' &&
          activeWorld === 'main'
            ? Math.hypot(
                sim.x - SUMMIT_GOAL_POS.x,
                sim.y - SUMMIT_GOAL_POS.y,
                sim.z - SUMMIT_GOAL_POS.z,
              )
            : Infinity;

        if (!handledTerminalTransition && goalDist < SUMMIT_GOAL_RADIUS) {
          unlockAchievement('campaign_clear');
          audio.playVictory();
          clearAllInputs();
          document.exitPointerLock?.();
          callbacksRef.current.onHudUpdate({
            mode: 'victory',
            playMode,
            extraction: null,
            training: null,
            world: activeWorld,
            moveState: sim.moveState,
            stamina: Math.round(sim.stamina),
            maxStamina: sim.maxStamina,
            vessels,
            maxVessels,
            checkpointIndex: checkpointIdx,
            totalCheckpoints: CHECKPOINTS.length - 1,
            checkpointLabel: 'Summit Sanctuary',
            elapsedSeconds,
            falls,
            endlessSequence: currentEndlessChunkIdx,
            endlessDistance: Math.max(0, Math.round(ENDLESS_SPAWN.z - sim.z)),
            endlessBestDistance,
            nearPortalPrompt: null,
            nearGrabPrompt: false,
            nearVaultPrompt: false,
            nearClimbPrompt: null,
            activeClimbKind: null,
            canMantlePrompt: false,
            canSlidePrompt: false,
            canRollPrompt: false,
            staminaLow: false,
            isGrounded: true,
            isSprinting: false,
            speed: 0,
            weatherLabel: getWeatherLabel(weather),
            coldFactor,
            isStealth: false,
            stealthNoise: 0,
            stealthBlockedPrompt: false,
            onElectrifiedFence: false,
            electricShockAlert: false,
          });
          callbacksRef.current.onModeChange('victory');
        } else if (!handledTerminalTransition && (events.fellInAbyss || triggeredGameOver)) {
          if (events.fellInAbyss) {
            falls += 1;
            if (playMode !== 'training') vessels -= 1;
            audio.playAbyssFall();
          }
          if (playMode === 'training') {
            respawnAtCheckpoint();
          } else if (vessels <= 0) {
            if (playMode === 'extraction' && extractionRun) {
              extractionRun.endingOutcome = 'eliminated';
              extractionRun.endingMessage =
                'Runner lost in the exclusion zone before evacuation.';
            }
            clearAllInputs();
            document.exitPointerLock?.();
            callbacksRef.current.onHudUpdate({
              mode: 'gameover',
              playMode,
              extraction:
                playMode === 'extraction' && extractionRun
                  ? buildExtractionHudSnapshot(extractionRun, {
                      x: sim.x,
                      y: sim.y,
                      z: sim.z,
                    })
                  : null,
              training: null,
              world: activeWorld,
              moveState: sim.moveState,
              stamina: 0,
              maxStamina: sim.maxStamina,
              vessels: 0,
              maxVessels,
              checkpointIndex: checkpointIdx,
              totalCheckpoints: CHECKPOINTS.length - 1,
              checkpointLabel:
                CHECKPOINTS[checkpointIdx]?.label ?? 'Cistern Threshold',
              elapsedSeconds,
              falls,
              endlessSequence: currentEndlessChunkIdx,
              endlessDistance: Math.max(0, Math.round(ENDLESS_SPAWN.z - sim.z)),
              endlessBestDistance,
              nearPortalPrompt: null,
              nearGrabPrompt: false,
              nearVaultPrompt: false,
              nearClimbPrompt: null,
              activeClimbKind: null,
              canMantlePrompt: false,
              canSlidePrompt: false,
              canRollPrompt: false,
              staminaLow: true,
              isGrounded: false,
              isSprinting: false,
              speed: 0,
              weatherLabel: getWeatherLabel(weather),
              coldFactor,
              isStealth: false,
              stealthNoise: 0,
              stealthBlockedPrompt: false,
              onElectrifiedFence: false,
              electricShockAlert: false,
            });
            callbacksRef.current.onModeChange('gameover');
          } else {
            respawnAtCheckpoint();
          }
        }

        // Lookup physical ledge anchor for hanging / mantling / dropToHang / ledgeHop hand-pinning
        const activeLedgeId =
          sim.moveState === 'mantling'
            ? sim.mantleLedgeId
            : sim.moveState === 'dropToHang'
              ? sim.dropHangLedgeId
              : sim.moveState === 'ledgeHop'
                ? sim.ledgeHopTargetId
                : sim.activeLedgeId;
        const activeLedge = activeLedgeId
          ? activeLedges.find((l) => l.id === activeLedgeId) ?? null
          : null;
        const ledgeAnchor = activeLedge
          ? getLedgeWorldAnchor(activeLedge, sim.moveState === 'ledgeHop' ? sim.ledgeHopTargetU : sim.ledgeU)
          : null;

        // Articulated Mirror's Edge Chest + Shoulder-Locked Arms + Life Behaviors
        const transProg =
          sim.moveState === 'ledgeHop'
            ? sim.ledgeHopPhase === 'windup'
              ? Math.min(0.32, (sim.ledgeHopTimer / 0.15) * 0.32)
              : 0.32 +
                (sim.ledgeHopDuration > 0
                  ? Math.min(1, sim.transitionTimer / sim.ledgeHopDuration) * 0.68
                  : 0.68)
            : sim.transitionDuration > 0
              ? sim.transitionTimer / sim.transitionDuration
              : 0;
        const rollProg =
          isRollingMoveState(sim.moveState)
            ? computeForwardRollProgress(sim.rollTimer, sim.rollDuration)
            : 0;

        const animOut = world.updateBodyAnimation({
          moveState: sim.moveState,
          px: sim.x,
          py: sim.y,
          pz: sim.z,
          yaw: sim.yaw,
          pitch: sim.pitch,
          eyeHeight: sim.eyeHeight,
          stridePhase: sim.stridePhase,
          sprintBlend: sim.sprintBlend,
          horizSpeed: currHorizSpeed,
          vy: sim.vy,
          shimmyDist: sim.shimmyCycleDist,
          climbDist: sim.climbCycleDist,
          idleTime: sim.idleTime,
          transitionProgress: transProg,
          rollProgress: rollProg,
          staminaRatio: sim.stamina / sim.maxStamina,
          nearGrab: sim.nearGrabbableLedgeId !== null,
          coldFactor,
          rainIntensity: weather.rainIntensity,
          turnLean: sim.turnLean,
          skidTimer: sim.skidTimer,
          landingRecoveryTimer: sim.landingRecoveryTimer,
          landingKind: sim.landingKind,
          jumpKind: sim.jumpKind,
          mantleVariant: sim.mantleVariant,
          balanceCrouchTimer: sim.balanceCrouchTimer,
          ledgeAnchor,
          vaultHandTarget: sim.vaultHandTarget,
          dt,
        });

        if (animOut.coughTriggered) audio.playCough();
        if (animOut.sniffleTriggered) audio.playSniffle();

        // === REAL-LIFE EMBODIED STRIDE + ROLL CAMERA ===
        const shakeScale = curSettings.screenShake;
        const shakePower = sim.shakeTrauma * sim.shakeTrauma * shakeScale;
        const shakeX = Math.sin(totalElapsed * 42.0) * 0.068 * shakePower;
        const shakeY = Math.cos(totalElapsed * 49.0) * 0.068 * shakePower;
        const shakeRoll = Math.sin(totalElapsed * 33.0) * 0.036 * shakePower;

        const moveRatio =
          sim.isGrounded &&
          sim.moveState !== 'sliding' &&
          !isRollingMoveState(sim.moveState) &&
          sim.moveState !== 'collapsed' &&
          sim.moveState !== 'dead_splat' &&
          sim.moveState !== 'getting_up'
            ? Math.min(1.15, currHorizSpeed / 6.15)
            : 0;
        const isCrouchMove = sim.moveState === 'crouching';
        const crouchDamp = isCrouchMove ? 0.32 : 1.0;

        const heelStrike = Math.pow(Math.max(0, Math.sin(sim.stridePhase * 2.0)), 4);
        const rightX = Math.cos(sim.yaw);
        const rightZ = -Math.sin(sim.yaw);

        const lateralShift =
          Math.cos(sim.stridePhase) *
          (0.005 + sim.sprintBlend * 0.006) *
          moveRatio *
          crouchDamp;
        const strideBobY =
          -Math.cos(sim.stridePhase * 2.0) *
          (0.007 + sim.sprintBlend * 0.009) *
          moveRatio *
          crouchDamp;

        const strideShakeX =
          Math.sin(sim.stridePhase) *
          (0.0008 + sim.sprintBlend * 0.0018) *
          moveRatio *
          crouchDamp *
          shakeScale;
        const strideShakeY =
          -heelStrike *
          (0.0014 + sim.sprintBlend * 0.0036) *
          moveRatio *
          crouchDamp *
          shakeScale;
        const stridePitchNod =
          (Math.sin(sim.stridePhase * 2.0) * (0.0012 + sim.sprintBlend * 0.0026) +
            heelStrike * (0.001 + sim.sprintBlend * 0.0022) * shakeScale) *
          moveRatio *
          crouchDamp;
        const strideRoll =
          Math.sin(sim.stridePhase) *
          (0.0055 + sim.sprintBlend * 0.017) *
          moveRatio *
          crouchDamp *
          shakeScale;

        const slideRumble =
          sim.moveState === 'sliding'
            ? Math.sin(totalElapsed * 28.0) * 0.004 * shakeScale
            : 0;
        const hangBreathY =
          isHangingMoveState(sim.moveState) ? Math.sin(totalElapsed * 2.1) * 0.007 : 0;
        const slidePitchLift = sim.moveState === 'sliding' ? 0.025 : 0;
        const rollPitchFlip =
          isRollingMoveState(sim.moveState) ? computeForwardRollPitch(rollProg) : 0;
        const splatPitchTilt =
          sim.moveState === 'collapsed' || sim.moveState === 'dead_splat'
            ? -0.09
            : sim.moveState === 'getting_up'
              ? -0.03
              : 0;
        const splatRollTilt =
          sim.moveState === 'dead_splat'
            ? 0.24
            : sim.moveState === 'collapsed'
              ? 0.13
              : 0;

        const pipeCamOffset =
          sim.moveState === 'pipeClimbing' || sim.moveState === 'pipeSliding'
            ? 0.085
            : 0;

        camera.position.set(
          sim.x + rightX * (lateralShift + strideShakeX + pipeCamOffset) + shakeX,
          sim.y +
            sim.eyeHeight +
            sim.landingDip +
            strideBobY +
            strideShakeY +
            slideRumble +
            hangBreathY +
            animOut.camReactionY +
            shakeY,
          sim.z + rightZ * (lateralShift + strideShakeX + pipeCamOffset),
        );
        camera.rotation.order = 'YXZ';
        camera.rotation.y = sim.yaw + animOut.camReactionYaw;
        camera.rotation.x =
          isRollingMoveState(sim.moveState)
            ? sim.pitch + rollPitchFlip
            : THREE.MathUtils.clamp(
                sim.pitch -
                  sim.cameraPitchImpulse +
                  stridePitchNod +
                  slidePitchLift +
                  splatPitchTilt +
                  animOut.camReactionPitch,
                -1.45,
                1.45,
              );
        camera.rotation.z =
          sim.cameraRoll +
          strideRoll +
          shakeRoll +
          splatRollTilt +
          animOut.camReactionRoll;

        // Vertical FOV is locked strictly to curSettings.fov (60 deg default; zero speed widening)
        const speedRatio = Math.min(1.2, currHorizSpeed / 6.15);
        if (Math.abs(camera.fov - curSettings.fov) > 0.05) {
          camera.fov = curSettings.fov;
          camera.updateProjectionMatrix();
        }

        world.updateShadowFocus(sim.x, sim.y, sim.z);
        _playerPos.set(sim.x, sim.y, sim.z);
        world.updateParticles(
          dt,
          totalElapsed,
          _playerPos,
          weather,
          coldFactor,
          animOut.puffStrength,
          sim.yaw,
          sim.pitch,
          sim.eyeHeight,
        );

        // Velocity & Slide/Impact Motion Blur
        const mb = curSettings.motionBlur;
        blurX = THREE.MathUtils.clamp(-lastYawVel * 0.008 * mb, -0.045, 0.045);
        blurY = THREE.MathUtils.clamp(lastPitchVel * 0.008 * mb, -0.035, 0.035);
        radialBlur = THREE.MathUtils.clamp(
          (speedRatio * 0.02 + sim.motionBlurImpulse * 0.034) * mb,
          0,
          0.06,
        );

        // Stamina Bar DOM Updates
        ghostStamina = THREE.MathUtils.lerp(
          ghostStamina,
          sim.stamina,
          Math.min(1, 4.5 * dt),
        );
        const stamPct = Math.max(
          0,
          Math.min(100, (sim.stamina / sim.maxStamina) * 100),
        );
        const ghostPct = Math.max(
          0,
          Math.min(100, (ghostStamina / sim.maxStamina) * 100),
        );
        if (staminaFillRef.current) {
          staminaFillRef.current.style.transform = `scaleX(${stamPct / 100})`;
          staminaFillRef.current.style.backgroundColor =
            stamPct < 26 ? '#ff1f4c' : '#e02458';
        }
        if (staminaGhostRef.current) {
          staminaGhostRef.current.style.transform = `scaleX(${ghostPct / 100})`;
        }
        if (staminaWrapRef.current) {
          staminaWrapRef.current.style.opacity =
            isHangingMoveState(sim.moveState) || stamPct < 99.5 ? '1' : '0';
        }
        if (lowStaminaVignetteRef.current) {
          const danger = Math.max(
            sim.electricShockPulse * 0.74,
            sim.moveState === 'dead_splat'
              ? 0.85
              : sim.moveState === 'collapsed'
                ? 0.52
                : isHangingMoveState(sim.moveState) && stamPct < 30
                  ? ((30 - stamPct) / 30) * 0.65
                  : 0,
          );
          lowStaminaVignetteRef.current.style.opacity = danger.toFixed(2);
        }

        // Testability attributes & Throttled HUD Snapshot
        if (container) {
          container.dataset.moveState = sim.moveState;
          container.dataset.stealth = sim.isStealth ? '1' : '0';
          container.dataset.stealthNoise = sim.stealthNoise.toFixed(2);
          container.dataset.stamina = sim.stamina.toFixed(1);
          container.dataset.pos = `${sim.x.toFixed(2)},${sim.y.toFixed(2)},${sim.z.toFixed(2)}`;
          container.dataset.behavior = animOut.activeBehavior;
          container.dataset.tension = tensionMetrics.tensionLevel.toFixed(2);
          container.dataset.rollProgress = rollProg.toFixed(2);
        }
        hudEmitAccumulator += dt;
        if (!hasEmittedHudOnce || hudEmitAccumulator >= 0.085) {
          hasEmittedHudOnce = true;
          hudEmitAccumulator = 0;
          const groundBelowY =
            sim.moveState === 'airborne'
              ? getGroundHeightBelow(sim.x, sim.y, sim.z, activeBoxes, activeSlopes)
              : sim.y;
          const predictedDrop = sim.fallPeakY - groundBelowY;
          const canRollWarn =
            sim.moveState === 'airborne' &&
            predictedDrop >= SPLAT_DROP_HEIGHT &&
            predictedDrop <= ROLL_MAX_DROP_HEIGHT &&
            sim.vy < -4.2;

          world.syncExtractionVisuals(
            playMode === 'extraction' && extractionRun ? extractionRun.worldLoot : null,
            playMode === 'extraction' && extractionRun ? extractionRun.evacZone : null,
            playMode === 'extraction' &&
              extractionRun?.spawnVariant === 'truck_tailgate',
            totalElapsed,
          );
          world.syncTrainingGates(
            playMode === 'training' && trainingRun ? trainingRun.course : null,
            Boolean(trainingRun?.started),
            Boolean(trainingRun?.finished),
            totalElapsed,
          );

          const portalPrompt =
            playMode === 'campaign' &&
            activeWorld === 'main' &&
            isInsidePortal(sim.x, sim.y, sim.z, PORTAL_TO_ENDLESS)
              ? PORTAL_TO_ENDLESS.label
              : playMode === 'campaign' &&
                  activeWorld === 'endless' &&
                  isInsidePortal(sim.x, sim.y, sim.z, PORTAL_TO_MAIN)
                ? PORTAL_TO_MAIN.label
                : null;

          const extSnap =
            playMode === 'extraction' && extractionRun
              ? buildExtractionHudSnapshot(extractionRun, {
                  x: sim.x,
                  y: sim.y,
                  z: sim.z,
                })
              : null;
          if (extSnap && transientPromptOverride) {
            extSnap.nukeAlertText = transientPromptOverride;
          }

          callbacksRef.current.onHudUpdate({
            mode: 'playing',
            playMode,
            extraction: extSnap,
            training:
              playMode === 'training' && trainingRun
                ? buildTrainingHudSnapshot(trainingRun)
                : null,
            world: activeWorld,
            moveState: sim.moveState,
            stamina: Math.round(sim.stamina),
            maxStamina: sim.maxStamina,
            vessels,
            maxVessels,
            checkpointIndex: checkpointIdx,
            totalCheckpoints: CHECKPOINTS.length - 1,
            checkpointLabel:
              playMode === 'training' && trainingRun
                ? trainingRun.course.title
                : playMode === 'extraction' && extractionRun
                  ? extractionRun.evacZone.label
                  : activeWorld === 'endless'
                    ? `Endless Sequence ${currentEndlessChunkIdx}`
                    : CHECKPOINTS[checkpointIdx]?.label ?? 'Cistern Threshold',
            elapsedSeconds,
            falls,
            endlessSequence: currentEndlessChunkIdx,
            endlessDistance:
              activeWorld === 'endless'
                ? Math.max(0, Math.round(ENDLESS_SPAWN.z - sim.z))
                : 0,
            endlessBestDistance,
            nearPortalPrompt: portalPrompt,
            nearGrabPrompt:
              !sim.isGrounded && sim.nearGrabbableLedgeId !== null,
            nearVaultPrompt:
              !isHangingMoveState(sim.moveState) && sim.nearVaultableBoxId !== null,
            nearClimbPrompt: sim.nearClimbableKind,
            activeClimbKind: sim.activeClimbKind,
            canMantlePrompt: Boolean(
              isHangingMoveState(sim.moveState) && activeLedge?.canMantle,
            ),
            canSlidePrompt:
              sim.isGrounded && currHorizSpeed >= 4.65 && sim.slideCooldown <= 0,
            canRollPrompt: canRollWarn,
            staminaLow: stamPct < 26,
            isGrounded: sim.isGrounded,
            isSprinting: sim.isSprinting,
            speed: Math.round(currHorizSpeed * 10) / 10,
            weatherLabel: getWeatherLabel(weather),
            coldFactor,
            isStealth: sim.isStealth,
            stealthNoise: sim.stealthNoise,
            stealthBlockedPrompt: sim.crouchBlocked,
            onElectrifiedFence: sim.onElectrifiedFence,
            electricShockAlert: sim.onElectrifiedFence || sim.electricShockPulse > 0.05,
          });
        }
      } else {
        world.syncExtractionVisuals(null, null, false, totalElapsed);
        world.syncTrainingGates(null, false, false, totalElapsed);
        world.setCutsceneMode(true);
        cutsceneRig.root.visible = false;
      }

      const rawSceneFilter = activeScenePostFx?.ps2Filter;
      const scenePs2Filter =
        rawSceneFilter && rawSceneFilter !== 'auto'
          ? rawSceneFilter
          : curSettings.ps2Filter;
      const usePostFilter = !isSoftwareGl && scenePs2Filter !== 'off';
      const usePostBlur =
        !isSoftwareGl &&
        curSettings.motionBlur > 0.01 &&
        !dirActive &&
        curMode === 'playing' &&
        !cutsceneCtrl.active;
      compositor.render(
        renderer,
        scene,
        camera,
        usePostBlur ? blurX : 0,
        usePostBlur ? blurY : 0,
        usePostBlur ? radialBlur : 0,
        vignetteStrength,
        usePostFilter || usePostBlur,
        isSoftwareGl ? 'off' : scenePs2Filter,
      );

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('blur', onVisibilityOrBlur);
      document.removeEventListener('visibilitychange', onVisibilityOrBlur);
      window.removeEventListener('resize', onResize);

      cutsceneCtrl.skip();
      directorAudioBank.stopAmbientHeli();
      cutsceneRig.disposables.forEach((d) => d.dispose());
      directorActorPool.dispose();
      audio.dispose();
      compositor.dispose();
      world.dispose();
      materials.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="game-canvas-container"
      className="fixed inset-0 w-full h-full bg-[#07090d] touch-none"
    />
  );
}
