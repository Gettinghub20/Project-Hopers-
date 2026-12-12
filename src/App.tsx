/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameCanvas, type GameCanvasController } from './components/GameCanvas';
import { TitleOverlay } from './components/TitleOverlay';
import { MainMenuOverlay } from './components/MainMenuOverlay';
import { FeedbackModal } from './components/FeedbackModal';
import { CutsceneOverlay } from './components/CutsceneOverlay';
import { HudOverlay } from './components/HudOverlay';
import { MobileControls } from './components/MobileControls';
import { StatusModal } from './components/StatusModal';
import { OptimizationModal } from './components/OptimizationModal';
import type { ExtractionPrepKit } from './game/extraction';
import {
  createMenuParallaxTracker,
  type MenuParallaxVec,
} from './game/menuParallax';
import type { CutsceneFrame } from './game/openingCutscene';
import { loadSettings, saveSettings } from './game/settings';
import { CHECKPOINTS } from './game/levelData';
import { DIRECTOR_MODE_ENABLED } from './director/config';
import {
  createDirectorBridge,
  switchBridgeScene,
  type DirectorRuntimeBridge,
} from './director/directorStore';
import { DirectorOverlay } from './director/components/DirectorOverlay';
import type {
  GameMode,
  HudSnapshot,
  OptimizationSettings,
  PlayMode,
  TouchInputState,
  TrainingCourseId,
} from './game/types';

function initialBootMode(): { autostart: boolean } {
  try {
    const params = new URLSearchParams(window.location.search);
    return {
      autostart:
        params.get('autostart') === '1' || params.get('cutscene') === '1',
    };
  } catch {
    return { autostart: false };
  }
}

function detectTouchViewport(): boolean {
  try {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const touchPoints = navigator.maxTouchPoints > 0;
    const mobileWidth = window.innerWidth <= 1024;
    return coarse || touchPoints || mobileWidth;
  } catch {
    return false;
  }
}

function initialWeatherLabel(): string {
  try {
    const w = new URLSearchParams(window.location.search).get('weather')?.toLowerCase();
    if (w === 'clear' || w === 'clearing') return 'Clear';
    if (w === 'storm' || w === 'rain' || w === 'raining') return 'Storm';
    if (w === 'dry' || w === 'dry_peak') return 'Overcast';
    return 'Mist';
  } catch {
    return 'Mist';
  }
}

function createInitialHud(mode: GameMode, playMode: PlayMode = 'campaign'): HudSnapshot {
  return {
    mode,
    playMode,
    extraction: null,
    training: null,
    world: 'main',
    moveState: 'grounded',
    stamina: 100,
    maxStamina: 100,
    vessels: 3,
    maxVessels: 3,
    checkpointIndex: 0,
    totalCheckpoints: CHECKPOINTS.length - 1,
    checkpointLabel: CHECKPOINTS[0].label,
    elapsedSeconds: 0,
    falls: 0,
    endlessSequence: 0,
    endlessDistance: 0,
    endlessBestDistance: 0,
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
    weatherLabel: initialWeatherLabel(),
    coldFactor: 0,
    isStealth: false,
    stealthNoise: 0,
    stealthBlockedPrompt: false,
    onElectrifiedFence: false,
    electricShockAlert: false,
  };
}

export default function App() {
  const boot = initialBootMode();
  const [mode, setMode] = useState<GameMode>(() =>
    boot.autostart ? 'playing' : 'title',
  );
  const [menuSelectedIndex, setMenuSelectedIndex] = useState(0);
  const [settings, setSettings] = useState<OptimizationSettings>(() =>
    loadSettings(),
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [cutsceneFrame, setCutsceneFrame] = useState<CutsceneFrame | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() =>
    createInitialHud(boot.autostart ? 'playing' : 'title'),
  );
  const [isTouchViewport, setIsTouchViewport] = useState<boolean>(() =>
    detectTouchViewport(),
  );
  const [directorOpen, setDirectorOpen] = useState(false);
  const [directorRecordingTake, setDirectorRecordingTake] = useState(false);

  const directorBridgeRef = useRef<DirectorRuntimeBridge>(createDirectorBridge());
  const staminaFillRef = useRef<HTMLDivElement | null>(null);
  const staminaGhostRef = useRef<HTMLDivElement | null>(null);
  const staminaWrapRef = useRef<HTMLDivElement | null>(null);
  const lowStaminaVignetteRef = useRef<HTMLDivElement | null>(null);
  const menuParallaxRef = useRef<MenuParallaxVec>({ x: 0, y: 0 });
  const controllerRef = useRef<GameCanvasController | null>(null);
  const touchInputRef = useRef<TouchInputState>({
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    jumpHeld: false,
    jumpJustPressed: false,
    grabHeld: false,
    grabJustPressed: false,
    vaultJustPressed: false,
    crouchHeld: false,
    crouchJustPressed: false,
    rollJustPressed: false,
    joystickActive: false,
  });

  useEffect(() => {
    const onResize = () => setIsTouchViewport(detectTouchViewport());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Cursor & mobile gyro AR spatial parallax during Title and Main Menu
  useEffect(() => {
    if (mode !== 'title' && mode !== 'menu') {
      menuParallaxRef.current = { x: 0, y: 0 };
      return;
    }
    const tracker = createMenuParallaxTracker();
    let rafId = 0;
    let lastT = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;
      menuParallaxRef.current = tracker.step(dt);
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      tracker.dispose();
    };
  }, [mode]);

  const showMobileControls =
    settings.touchControls === 'on' ||
    (settings.touchControls === 'auto' && isTouchViewport);

  // Sync game state to document.body.dataset.state
  useEffect(() => {
    const mapped =
      mode === 'victory' || mode === 'gameover' ? 'gameover' : mode;
    document.body.dataset.state = mapped;
  }, [mode]);

  const handleSettingsChange = useCallback((next: OptimizationSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleOpenMainMenu = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setFeedbackOpen(false);
    setCutsceneFrame(null);
    setMenuSelectedIndex(0);
    setMode('menu');
  }, []);

  const handleStartCampaign = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setFeedbackOpen(false);
    setHud(createInitialHud('playing', 'campaign'));
    setMode('playing');
    controllerRef.current?.startCampaign();
  }, []);

  const handleStartExtraction = useCallback((prepKit: ExtractionPrepKit) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setFeedbackOpen(false);
    setCutsceneFrame(null);
    setHud(createInitialHud('playing', 'extraction'));
    setMode('playing');
    controllerRef.current?.startExtraction(prepKit);
  }, []);

  const handleStartTraining = useCallback((courseId: TrainingCourseId) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setFeedbackOpen(false);
    setCutsceneFrame(null);
    setHud(createInitialHud('playing', 'training'));
    setMode('playing');
    controllerRef.current?.startTraining(courseId);
  }, []);

  const handleRestartImmediate = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    controllerRef.current?.resetRun();
    setCutsceneFrame(null);
    setHud(createInitialHud('playing', hud.playMode ?? 'campaign'));
    setMode('playing');
  }, [hud.playMode]);

  const handleSkipCutscene = useCallback(() => {
    setCutsceneFrame(null);
    controllerRef.current?.skipCutscene();
  }, []);

  const handleReplayIntro = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setHud(createInitialHud('playing', 'campaign'));
    setMode('playing');
    controllerRef.current?.replayCutscene();
  }, []);

  const handleTogglePause = useCallback(() => {
    setSettingsOpen(false);
    setMode((prev) => {
      if (prev === 'playing') return 'paused';
      if (prev === 'paused') return 'playing';
      return prev;
    });
  }, []);

  const handleOpenSettingsFromPlaying = useCallback(() => {
    document.exitPointerLock?.();
    setMode('paused');
    setSettingsOpen(true);
  }, []);

  const handleReturnTitle = useCallback(() => {
    setSettingsOpen(false);
    setFeedbackOpen(false);
    setCutsceneFrame(null);
    setMode('title');
  }, []);

  const handleOpenDirector = useCallback(() => {
    if (!DIRECTOR_MODE_ENABLED) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    document.exitPointerLock?.();
    setSettingsOpen(false);
    setFeedbackOpen(false);
    const targetSceneId =
      mode === 'title'
        ? 'title'
        : mode === 'menu'
          ? 'main-menu'
          : directorBridgeRef.current.activeSceneId || 'act1_scene1_drop';
    if (directorBridgeRef.current.activeSceneId !== targetSceneId) {
      switchBridgeScene(directorBridgeRef.current, targetSceneId);
    }
    directorBridgeRef.current.open = true;
    directorBridgeRef.current.playing = false;
    directorBridgeRef.current.recordingTake = false;
    setDirectorOpen(true);
  }, [mode]);

  const handleCloseDirector = useCallback(() => {
    directorBridgeRef.current.open = false;
    directorBridgeRef.current.playing = false;
    directorBridgeRef.current.recordingTake = false;
    setDirectorRecordingTake(false);
    setDirectorOpen(false);
    setCutsceneFrame(null);
  }, []);

  // Enter / Space on Title screen opens Main Menu, and F2 toggles Director Mode when enabled
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (DIRECTOR_MODE_ENABLED && e.code === 'F2') {
        e.preventDefault();
        if (directorBridgeRef.current.open) {
          handleCloseDirector();
        } else {
          handleOpenDirector();
        }
        return;
      }
      if (mode === 'title' && !settingsOpen && !feedbackOpen && !directorOpen) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleOpenMainMenu();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    settingsOpen,
    feedbackOpen,
    directorOpen,
    handleOpenMainMenu,
    handleOpenDirector,
    handleCloseDirector,
  ]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#07090d]">
      <GameCanvas
        mode={mode}
        menuSelectedIndex={menuSelectedIndex}
        menuParallaxRef={menuParallaxRef}
        settings={settings}
        touchInputRef={touchInputRef}
        onHudUpdate={setHud}
        onCutsceneFrame={setCutsceneFrame}
        onModeChange={setMode}
        onTogglePause={handleTogglePause}
        onToggleMute={handleToggleMute}
        staminaFillRef={staminaFillRef}
        staminaGhostRef={staminaGhostRef}
        staminaWrapRef={staminaWrapRef}
        lowStaminaVignetteRef={lowStaminaVignetteRef}
        controllerRef={controllerRef}
        directorBridgeRef={DIRECTOR_MODE_ENABLED ? directorBridgeRef : undefined}
      />

      {mode === 'title' && !directorOpen && (
        <TitleOverlay
          parallaxRef={menuParallaxRef}
          onStart={handleOpenMainMenu}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenDirector={DIRECTOR_MODE_ENABLED ? handleOpenDirector : undefined}
        />
      )}

      {mode === 'menu' && !settingsOpen && !feedbackOpen && !directorOpen && (
        <MainMenuOverlay
          selectedIndex={menuSelectedIndex}
          parallaxRef={menuParallaxRef}
          onSelectedIndexChange={setMenuSelectedIndex}
          onStartCampaign={handleStartCampaign}
          onStartExtraction={handleStartExtraction}
          onStartTraining={handleStartTraining}
          onOpenSettings={() => setSettingsOpen(true)}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {mode === 'playing' && cutsceneFrame && !directorOpen && (
        <CutsceneOverlay frame={cutsceneFrame} onSkip={handleSkipCutscene} />
      )}

      {mode === 'playing' && !cutsceneFrame && !directorOpen && (
        <>
          <HudOverlay
            hud={hud}
            muted={settings.muted}
            showMobileControls={showMobileControls}
            staminaFillRef={staminaFillRef}
            staminaGhostRef={staminaGhostRef}
            staminaWrapRef={staminaWrapRef}
            lowStaminaVignetteRef={lowStaminaVignetteRef}
            onPause={handleTogglePause}
            onResetCheckpoint={() =>
              controllerRef.current?.respawnAtCheckpoint()
            }
            onOpenSettings={handleOpenSettingsFromPlaying}
            onToggleMute={handleToggleMute}
            onDropLootIndex={(idx) => controllerRef.current?.dropLootIndex(idx)}
          />
          {showMobileControls && (
            <MobileControls
              touchInputRef={touchInputRef}
              hud={hud}
              sensitivity={settings.mouseSensitivity}
              onPortalActivate={() => controllerRef.current?.triggerPortal()}
              onInteractWorld={() => controllerRef.current?.interactWorld()}
            />
          )}
        </>
      )}

      {(mode === 'paused' || mode === 'victory' || mode === 'gameover') &&
        !settingsOpen &&
        !directorOpen && (
          <StatusModal
            mode={mode}
            hud={hud}
            onResume={handleTogglePause}
            onRestart={handleRestartImmediate}
            onReplayIntro={handleReplayIntro}
            onOpenSettings={() => setSettingsOpen(true)}
            onReturnMenu={handleOpenMainMenu}
            onReturnTitle={handleReturnTitle}
          />
        )}

      {DIRECTOR_MODE_ENABLED && directorOpen && (
        <>
          <DirectorOverlay
            bridgeRef={directorBridgeRef}
            frame={cutsceneFrame}
            onClose={handleCloseDirector}
            isTouchViewport={showMobileControls}
            onRecordingChange={setDirectorRecordingTake}
          />
          {directorRecordingTake && showMobileControls && (
            <MobileControls
              touchInputRef={touchInputRef}
              hud={hud}
              sensitivity={settings.mouseSensitivity}
              onPortalActivate={() => {}}
              onInteractWorld={() => {}}
            />
          )}
        </>
      )}

      {settingsOpen && (
        <OptimizationModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {feedbackOpen && (
        <FeedbackModal onClose={() => setFeedbackOpen(false)} />
      )}
    </div>
  );
}
