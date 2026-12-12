import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, ChevronRight, Lock, Timer, Trophy } from 'lucide-react';
import type { ExtractionPrepKit } from '../game/extraction';
import {
  requestDeviceGyroPermission,
  type MenuParallaxVec,
} from '../game/menuParallax';
import { MAIN_MENU_ITEMS, stepMenuSelectionIndex } from '../game/menuTowerScene';
import {
  ACHIEVEMENTS,
  loadTrainingRecords,
  loadUnlockedAchievements,
} from '../game/progression';
import { TRAINING_COURSES } from '../game/trainingCourses';
import type { TrainingCourseId } from '../game/types';

type SubView = 'root' | 'multiplayer' | 'extras' | 'extras_training' | 'extras_achievements';

interface MainMenuOverlayProps {
  selectedIndex: number;
  parallaxRef: React.MutableRefObject<MenuParallaxVec>;
  onSelectedIndexChange: (index: number) => void;
  onStartCampaign: () => void;
  onStartExtraction: (prepKit: ExtractionPrepKit) => void;
  onStartTraining: (courseId: TrainingCourseId) => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}

function formatSec(sec: number): string {
  return `${sec.toFixed(2)}s`;
}

export function MainMenuOverlay({
  selectedIndex,
  parallaxRef,
  onSelectedIndexChange,
  onStartCampaign,
  onStartExtraction,
  onStartTraining,
  onOpenSettings,
  onReturnTitle,
}: MainMenuOverlayProps) {
  const [entered, setEntered] = useState(false);
  const [subView, setSubView] = useState<SubView>('root');
  const [subIndex, setSubIndex] = useState(0);
  const [prepKit, setPrepKit] = useState<ExtractionPrepKit>('standard');

  const unlocked = loadUnlockedAchievements();
  const trainingRecords = loadTrainingRecords();

  const barRef = useRef<HTMLDivElement | null>(null);
  const menuPlaneRef = useRef<HTMLDivElement | null>(null);
  const promptsRef = useRef<HTMLDivElement | null>(null);
  const gyroRequestedRef = useRef(false);

  const selectedIndexRef = useRef(selectedIndex);
  const subViewRef = useRef(subView);
  const subIndexRef = useRef(subIndex);
  const prepKitRef = useRef(prepKit);
  selectedIndexRef.current = selectedIndex;
  subViewRef.current = subView;
  subIndexRef.current = subIndex;
  prepKitRef.current = prepKit;

  // Smooth fade-in synced with the 1.2s title -> menu camera glide
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  // Multi-plane 60 FPS AR parallax transform from cursor or mobile gyro
  useEffect(() => {
    let rafId = 0;
    const applyParallax = () => {
      const { x: px, y: py } = parallaxRef.current;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
      const shiftX = Math.min(34, vw * 0.045);
      const shiftY = Math.min(24, vh * 0.055);
      if (barRef.current) {
        barRef.current.style.transform = `perspective(860px) rotateY(${(4 + px * 6.5).toFixed(2)}deg) rotateX(${(-py * 5.2).toFixed(2)}deg) translate3d(${(px * shiftX * 0.55).toFixed(1)}px, ${(py * shiftY * 0.55).toFixed(1)}px, 0)`;
      }
      if (menuPlaneRef.current) {
        menuPlaneRef.current.style.transform = `perspective(860px) rotateY(${(8 + px * 11.0).toFixed(2)}deg) rotateX(${(-py * 8.2).toFixed(2)}deg) translate3d(${(px * shiftX).toFixed(1)}px, ${(py * shiftY).toFixed(1)}px, 0)`;
      }
      if (promptsRef.current) {
        promptsRef.current.style.transform = `translate3d(${(px * shiftX * 0.65).toFixed(1)}px, ${(py * shiftY * 0.6).toFixed(1)}px, 0)`;
      }
      rafId = window.requestAnimationFrame(applyParallax);
    };
    rafId = window.requestAnimationFrame(applyParallax);
    return () => window.cancelAnimationFrame(rafId);
  }, [parallaxRef]);

  const activateRootItem = useCallback(
    (index: number) => {
      const item = MAIN_MENU_ITEMS[index];
      if (!item) return;
      onSelectedIndexChange(index);
      if (item.id === 'campaign') {
        onStartCampaign();
      } else if (item.id === 'multiplayer') {
        setSubView('multiplayer');
        setSubIndex(0);
      } else if (item.id === 'settings') {
        onOpenSettings();
      } else if (item.id === 'extras') {
        setSubView('extras');
        setSubIndex(0);
      }
    },
    [onOpenSettings, onSelectedIndexChange, onStartCampaign],
  );

  const handleBack = useCallback(() => {
    const view = subViewRef.current;
    if (view === 'extras_training' || view === 'extras_achievements') {
      setSubView('extras');
      setSubIndex(view === 'extras_training' ? 0 : 1);
      return;
    }
    if (view === 'multiplayer' || view === 'extras') {
      setSubView('root');
      setSubIndex(0);
      return;
    }
    onReturnTitle();
  }, [onReturnTitle]);

  const handleConfirm = useCallback(() => {
    const view = subViewRef.current;
    const sIdx = subIndexRef.current;
    if (view === 'root') {
      activateRootItem(selectedIndexRef.current);
      return;
    }
    if (view === 'multiplayer') {
      if (sIdx === 0) {
        onStartExtraction(prepKitRef.current);
      } else if (sIdx >= 1 && sIdx <= 3) {
        const kits: ExtractionPrepKit[] = ['standard', 'light_rig', 'adrenaline_pack'];
        setPrepKit(kits[sIdx - 1] ?? 'standard');
      }
      return;
    }
    if (view === 'extras') {
      if (sIdx === 0) {
        setSubView('extras_training');
        setSubIndex(0);
      } else {
        setSubView('extras_achievements');
        setSubIndex(0);
      }
      return;
    }
    if (view === 'extras_training') {
      const course = TRAINING_COURSES[sIdx];
      if (course) {
        onStartTraining(course.id);
      }
    }
  }, [activateRootItem, onStartExtraction, onStartTraining]);

  const moveSelection = useCallback(
    (delta: number) => {
      const view = subViewRef.current;
      if (view === 'root') {
        const next = stepMenuSelectionIndex(
          selectedIndexRef.current,
          delta,
          MAIN_MENU_ITEMS.length,
        );
        onSelectedIndexChange(next);
        return;
      }
      if (view === 'multiplayer') {
        setSubIndex((prev) => stepMenuSelectionIndex(prev, delta, 4));
        return;
      }
      if (view === 'extras') {
        setSubIndex((prev) => stepMenuSelectionIndex(prev, delta, 2));
        return;
      }
      if (view === 'extras_training') {
        setSubIndex((prev) =>
          stepMenuSelectionIndex(prev, delta, TRAINING_COURSES.length),
        );
      }
    },
    [onSelectedIndexChange],
  );

  // Keyboard support: W / S, ArrowUp / ArrowDown, Enter / Space, Escape / Backspace
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        moveSelection(-1);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        moveSelection(1);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleConfirm();
      } else if (e.code === 'Escape' || e.code === 'Backspace') {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBack, handleConfirm, moveSelection]);

  // Controller / Gamepad polling (D-pad Up/Down, Left Stick, A confirm, B back)
  useEffect(() => {
    let rafId = 0;
    let prevUp = false;
    let prevDown = false;
    let prevA = false;
    let prevB = false;

    const poll = () => {
      const pads = navigator.getGamepads?.() ?? [];
      const pad = pads.find((p) => p && p.connected) ?? null;
      if (pad) {
        const stickY = pad.axes[1] ?? 0;
        const up = Boolean(pad.buttons[12]?.pressed) || stickY < -0.55;
        const down = Boolean(pad.buttons[13]?.pressed) || stickY > 0.55;
        const aPressed = Boolean(pad.buttons[0]?.pressed);
        const bPressed = Boolean(pad.buttons[1]?.pressed);

        if (up && !prevUp) moveSelection(-1);
        if (down && !prevDown) moveSelection(1);
        if (aPressed && !prevA) handleConfirm();
        if (bPressed && !prevB) handleBack();

        prevUp = up;
        prevDown = down;
        prevA = aPressed;
        prevB = bPressed;
      }
      rafId = window.requestAnimationFrame(poll);
    };
    rafId = window.requestAnimationFrame(poll);
    return () => window.cancelAnimationFrame(rafId);
  }, [handleBack, handleConfirm, moveSelection]);

  return (
    <div
      data-testid="main-menu-overlay"
      onPointerDown={() => {
        if (!gyroRequestedRef.current) {
          gyroRequestedRef.current = true;
          void requestDeviceGyroPermission();
        }
      }}
      className="fixed inset-0 z-25 select-none pointer-events-auto transition-opacity duration-700"
      style={{
        opacity: entered ? 1 : 0,
        background:
          'linear-gradient(90deg, rgba(16,5,10,0.88) 0%, rgba(16,5,10,0.52) 27%, rgba(16,5,10,0.0) 56%)',
      }}
    >
      {/* Left Dying-Light-inspired console bar + AR tilted perspective menu */}
      <div
        className="absolute left-0 top-0 bottom-0 flex items-center pb-5 sm:pb-0 portrait:max-sm:items-end portrait:max-sm:pb-20"
        style={{
          paddingLeft: 'max(14px, env(safe-area-inset-left))',
        }}
      >
        <div className="flex items-stretch gap-3 sm:gap-6">
          {/* Tall dark vertical bar with MAIN MENU written sideways */}
          <div
            ref={barRef}
            className="w-9 sm:w-14 h-[min(66vh,410px)] min-h-[148px] bg-[#11060b]/94 border-r-2 border-[#e02458]/90 shadow-[6px_0_24px_rgba(0,0,0,0.75)] flex flex-col items-center justify-between py-2.5 sm:py-5 will-change-transform"
            style={{ transformOrigin: 'left center' }}
          >
            <div className="w-2 h-2 bg-[#ff477e] shrink-0" />
            <span
              className="font-display font-bold uppercase tracking-[0.34em] text-[#f5e7ec]/92 text-[10px] sm:text-sm whitespace-nowrap"
              style={{
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)',
              }}
            >
              MAIN MENU
            </span>
            <div className="w-1 h-4 sm:h-8 bg-[#4a2033] shrink-0" />
          </div>

          {/* Tilted AR perspective menu list or focused submenu */}
          <div
            ref={menuPlaneRef}
            className="flex flex-col justify-center py-0.5 sm:py-2 will-change-transform"
            style={{
              transform: 'perspective(860px) rotateY(8deg)',
              transformOrigin: 'left center',
            }}
          >
            <div className="mb-1 sm:mb-3 pl-1 [@media(max-height:360px)]:hidden">
              <div className="font-display text-xs sm:text-lg font-bold uppercase tracking-[0.22em] text-[#f7e9ef]/95">
                PROJECT HOPPERS
              </div>
            </div>

            {subView === 'root' && (
              <nav
                aria-label="Main Menu"
                className="flex flex-col items-start"
                style={{ gap: 'clamp(1px, 0.85vh, 8px)' }}
              >
                {MAIN_MENU_ITEMS.map((item, idx) => {
                  const isSelected = selectedIndex === idx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`menu-item-${item.id}`}
                      onMouseEnter={() => onSelectedIndexChange(idx)}
                      onFocus={() => onSelectedIndexChange(idx)}
                      onClick={() => activateRootItem(idx)}
                      className={`group flex items-center gap-2 pr-6 pl-1 text-left transition-all duration-150 cursor-pointer focus:outline-none ${
                        isSelected
                          ? 'text-[#ff3b74] translate-x-2'
                          : 'text-[#e8d6dd]/72 hover:text-[#fdf2f6]'
                      }`}
                      style={{
                        paddingTop: 'clamp(2px, 0.85vh, 8px)',
                        paddingBottom: 'clamp(2px, 0.85vh, 8px)',
                      }}
                    >
                      <span
                        className={`inline-flex items-center justify-center w-4 transition-opacity ${
                          isSelected ? 'opacity-100 text-[#ff3b74]' : 'opacity-0'
                        }`}
                        aria-hidden="true"
                      >
                        <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 stroke-[3]" />
                      </span>
                      <span
                        className="font-display font-bold uppercase tracking-[0.14em] leading-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]"
                        style={{
                          fontSize: 'clamp(16px, min(4.8vw, 6.2vh), 42px)',
                        }}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </nav>
            )}

            {subView === 'multiplayer' && (
              <div
                data-testid="menu-subview-multiplayer"
                className="w-[min(80vw,360px)] bg-[#13070d]/95 border border-[#4a2033] p-4 sm:p-5 shadow-2xl space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#3a1a28] pb-2.5">
                  <div>
                    <div className="text-[10px] font-mono-tabular uppercase tracking-[0.22em] text-[#c79ead]">
                      MULTIPLAYER
                    </div>
                    <h2 className="font-display text-2xl font-bold uppercase tracking-wider text-[#f8ecf0]">
                      RUNNER EXTRACTION
                    </h2>
                  </div>
                  <span
                    data-testid="multiplayer-coming-soon"
                    className="inline-flex items-center gap-1 px-2 py-1 bg-[#2b0b18] border border-[#e02458]/80 text-[#ff5c8a] text-[10px] font-mono-tabular font-bold uppercase tracking-widest shrink-0"
                  >
                    <Lock className="w-3 h-3" />
                    COMING SOON
                  </span>
                </div>

                <p className="text-xs text-[#cfb5c0] leading-relaxed">
                  Online squad matchmaking is coming soon. Solo playtest trials in the exclusion zone are available below.
                </p>

                <button
                  type="button"
                  data-testid="menu-launch-extraction"
                  onMouseEnter={() => setSubIndex(0)}
                  onClick={() => onStartExtraction(prepKit)}
                  className={`w-full py-2.5 px-4 font-display font-bold uppercase tracking-wider text-sm flex items-center justify-between cursor-pointer transition-colors ${
                    subIndex === 0
                      ? 'bg-[#e02458] text-[#fff4f7]'
                      : 'bg-[#220e17] text-[#f5e7ec] hover:bg-[#e02458] hover:text-[#fff4f7]'
                  }`}
                >
                  <span>SOLO PLAYTEST</span>
                  <ChevronRight className="w-4 h-4" />
                </button>

                <div className="space-y-1.5 pt-1">
                  {(
                    [
                      { id: 'standard', label: 'Standard Field Pack (6 Slots · 14 kg)' },
                      { id: 'light_rig', label: 'Expanded Harness Rig (8 Slots · 17 kg)' },
                      { id: 'adrenaline_pack', label: 'Adrenaline Injector Kit (+25% Stamina)' },
                    ] as const
                  ).map((kit, kIdx) => {
                    const rowIdx = kIdx + 1;
                    const activeKit = prepKit === kit.id;
                    const focused = subIndex === rowIdx;
                    return (
                      <button
                        key={kit.id}
                        type="button"
                        onMouseEnter={() => setSubIndex(rowIdx)}
                        onClick={() => setPrepKit(kit.id)}
                        className={`w-full px-3 py-1.5 text-left text-[11px] font-mono-tabular border transition-colors cursor-pointer flex items-center justify-between ${
                          focused
                            ? 'border-[#ff3b74] bg-[#240d17] text-[#fff4f7]'
                            : activeKit
                              ? 'border-[#ff7aa2]/75 bg-[#1b0a12] text-[#f3dde5]'
                              : 'border-[#331623] bg-[#14080e] text-[#b496a2]'
                        }`}
                      >
                        <span>{kit.label}</span>
                        {activeKit && <span className="text-[#ff6b98]">ACTIVE</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {subView === 'extras' && (
              <div
                data-testid="menu-subview-extras"
                className="w-[min(80vw,330px)] flex flex-col items-start gap-2"
              >
                <button
                  type="button"
                  data-testid="extras-training-btn"
                  onMouseEnter={() => setSubIndex(0)}
                  onClick={() => {
                    setSubView('extras_training');
                    setSubIndex(0);
                  }}
                  className={`flex items-center gap-2.5 py-2 pr-6 pl-1 text-left transition-all cursor-pointer ${
                    subIndex === 0
                      ? 'text-[#ff3b74] translate-x-2'
                      : 'text-[#e8d6dd]/75 hover:text-[#fdf2f6]'
                  }`}
                >
                  <Timer className="w-5 h-5" />
                  <span className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[0.12em]">
                    TRAINING COURSES
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="extras-achievements-btn"
                  onMouseEnter={() => setSubIndex(1)}
                  onClick={() => {
                    setSubView('extras_achievements');
                    setSubIndex(0);
                  }}
                  className={`flex items-center gap-2.5 py-2 pr-6 pl-1 text-left transition-all cursor-pointer ${
                    subIndex === 1
                      ? 'text-[#ff3b74] translate-x-2'
                      : 'text-[#e8d6dd]/75 hover:text-[#fdf2f6]'
                  }`}
                >
                  <Trophy className="w-5 h-5" />
                  <span className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[0.12em]">
                    ACHIEVEMENTS ({unlocked.length}/{ACHIEVEMENTS.length})
                  </span>
                </button>
              </div>
            )}

            {subView === 'extras_training' && (
              <div
                data-testid="menu-subview-training"
                className="w-[min(82vw,370px)] max-h-[62vh] overflow-y-auto bg-[#13070d]/95 border border-[#4a2033] p-3.5 shadow-2xl space-y-1.5"
              >
                <div className="text-[10px] font-mono-tabular uppercase tracking-[0.22em] text-[#ff477e] pb-1 border-b border-[#3a1a28]">
                  EXTRAS // TRAINING COURSES
                </div>
                {TRAINING_COURSES.map((course, cIdx) => {
                  const rec = trainingRecords[course.id];
                  const focused = subIndex === cIdx;
                  return (
                    <button
                      key={course.id}
                      type="button"
                      data-testid={`training-course-${course.id}`}
                      onMouseEnter={() => setSubIndex(cIdx)}
                      onClick={() => onStartTraining(course.id)}
                      className={`w-full p-2.5 text-left border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        focused
                          ? 'bg-[#250d18] border-[#ff3b74] text-[#fff4f7]'
                          : 'bg-[#15080f] border-[#331723] text-[#e3cfd7] hover:border-[#ff3b74]'
                      }`}
                    >
                      <div>
                        <div className="font-display text-base font-bold uppercase tracking-wider">
                          {course.title}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-[#b89aa6]">
                          GOLD ≤ {course.goldSec}s ·{' '}
                          {rec ? `BEST ${formatSec(rec.bestTimeSeconds)}` : 'UNRUN'}
                        </div>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 ${
                          focused ? 'text-[#ff3b74]' : 'text-[#7b5263]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {subView === 'extras_achievements' && (
              <div
                data-testid="menu-subview-achievements"
                className="w-[min(82vw,370px)] max-h-[62vh] overflow-y-auto bg-[#13070d]/95 border border-[#4a2033] p-3.5 shadow-2xl space-y-1.5"
              >
                <div className="text-[10px] font-mono-tabular uppercase tracking-[0.22em] text-[#ff477e] pb-1 border-b border-[#3a1a28]">
                  EXTRAS // ACHIEVEMENTS ({unlocked.length}/{ACHIEVEMENTS.length})
                </div>
                {ACHIEVEMENTS.map((ach) => {
                  const isUnlocked = unlocked.includes(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className={`p-2.5 border flex items-start gap-2.5 ${
                        isUnlocked
                          ? 'bg-[#220c16] border-[#e02458]/80'
                          : 'bg-[#14080e] border-[#2e1520] opacity-70'
                      }`}
                    >
                      <Award
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          isUnlocked ? 'text-[#ff3b74]' : 'text-[#6c4857]'
                        }`}
                      />
                      <div>
                        <div className="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-[#f8ecf0]">
                          {ach.title}
                        </div>
                        <div className="text-[11px] text-[#ba9ca8]">{ach.description}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom-right small button prompts (Select, Back) */}
      <div
        ref={promptsRef}
        data-testid="menu-prompts"
        style={{
          right: 'max(30px, env(safe-area-inset-right))',
        }}
        className="fixed bottom-9 sm:bottom-9 [@media(max-height:460px)]:bottom-7 z-30 flex items-center gap-3 sm:gap-4 text-[10px] sm:text-[11px] font-mono-tabular uppercase tracking-[0.14em] text-[#f0dee5] will-change-transform"
      >
        <button
          type="button"
          data-testid="menu-prompt-select"
          onClick={handleConfirm}
          className="flex items-center gap-1.5 hover:text-[#ff477e] transition-colors cursor-pointer"
        >
          <span className="px-1.5 py-0.5 bg-[#190910]/92 border border-[#612840] text-[10px] text-[#ff477e]">
            ENTER / A
          </span>
          <span>Select</span>
        </button>
        <button
          type="button"
          data-testid="menu-prompt-back"
          onClick={handleBack}
          className="flex items-center gap-1.5 hover:text-[#ff477e] transition-colors cursor-pointer"
        >
          <span className="px-1.5 py-0.5 bg-[#190910]/92 border border-[#612840] text-[10px] text-[#d4b6c1]">
            ESC / B
          </span>
          <span>Back</span>
        </button>
      </div>

      {/* Centered bottom copyright footer */}
      <footer
        style={{
          bottom: 'max(6px, env(safe-area-inset-bottom))',
        }}
        className="fixed left-4 right-4 z-20 text-center pointer-events-none"
      >
        <p className="text-[9px] sm:text-[11px] text-[#cbb2bc]/85 tracking-[0.06em]">
          Copyright © FAZZBUNNY ENTERTAINMENT all rights reserved from the rightful owner
        </p>
      </footer>
    </div>
  );
}
