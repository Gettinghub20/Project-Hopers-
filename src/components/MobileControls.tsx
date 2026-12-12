import { useRef, useState } from 'react';
import {
  isHangingMoveState,
  isRollingMoveState,
  type HudSnapshot,
  type TouchInputState,
} from '../game/types';

function safeCapturePointer(el: HTMLElement, pointerId: number): void {
  try {
    el.setPointerCapture?.(pointerId);
  } catch {
    // Ignore NotFoundError when synthetic or lifted touch pointers lack an active capture target.
  }
}

interface MobileControlsProps {
  touchInputRef: React.MutableRefObject<TouchInputState>;
  hud: HudSnapshot;
  sensitivity: number;
  onPortalActivate?: () => void;
  onInteractWorld?: () => void;
}

const STICK_RADIUS = 44;

export function MobileControls({
  touchInputRef,
  hud,
  sensitivity,
  onPortalActivate,
  onInteractWorld,
}: MobileControlsProps) {
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });

  const updateStickFromClient = (clientX: number, clientY: number) => {
    const el = stickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });
    touchInputRef.current.moveX = dx / STICK_RADIUS;
    touchInputRef.current.moveY = -dy / STICK_RADIUS;
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setStickActive(false);
    setKnobOffset({ x: 0, y: 0 });
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
    touchInputRef.current.joystickActive = false;
  };

  const isHanging = isHangingMoveState(hud.moveState);
  const isPipeOrLadder =
    hud.moveState === 'pipeClimbing' ||
    hud.moveState === 'pipeSliding' ||
    hud.moveState === 'ladderClimbing' ||
    hud.moveState === 'ladderSliding';
  const isFenceClimbing = hud.moveState === 'fenceClimbing';
  const isAnyClimbing = isPipeOrLadder || isFenceClimbing;
  const isCrouching = hud.moveState === 'crouching';
  const isSliding =
    hud.moveState === 'sliding' ||
    hud.moveState === 'pipeSliding' ||
    hud.moveState === 'ladderSliding';
  const isRolling = isRollingMoveState(hud.moveState);
  const isDeadSplat = hud.moveState === 'dead_splat';
  const isCollapsed = hud.moveState === 'collapsed';
  const joystickVisible = stickActive || hud.speed >= 0.15;

  const jumpLabel = isDeadSplat
    ? 'Impact'
    : isCollapsed
      ? 'Get Up'
      : isAnyClimbing
        ? 'Leap Off'
        : isHanging
          ? 'Hold'
          : hud.nearClimbPrompt
            ? 'Climb'
            : hud.nearGrabPrompt
              ? 'Grab'
              : hud.nearVaultPrompt
                ? 'Vault'
                : 'Jump';

  const leftActionKind = isHanging
    ? 'drop'
    : isPipeOrLadder
      ? 'slide'
      : isFenceClimbing
        ? 'drop'
        : hud.canRollPrompt || isRolling
          ? 'roll'
          : isSliding || hud.canSlidePrompt
            ? 'slide'
            : 'crouch';

  const leftActionTestId =
    leftActionKind === 'drop'
      ? 'ctx-drop-btn'
      : leftActionKind === 'roll'
        ? 'ctx-roll-btn'
        : leftActionKind === 'slide'
          ? 'ctx-slide-btn'
          : 'ctx-crouch-btn';

  const leftActionLabel =
    leftActionKind === 'drop'
      ? 'Drop'
      : leftActionKind === 'roll'
        ? 'Roll'
        : leftActionKind === 'slide'
          ? isPipeOrLadder
            ? 'Hold Slide'
            : 'Slide'
          : isCrouching || isCollapsed
            ? 'Stand'
            : 'Crouch';

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none select-none"
      data-testid="mobile-controls"
    >
      {/* Right-Half Touch Swipe-to-Look Surface */}
      <div
        className="fixed top-14 bottom-0 right-0 left-[40%] pointer-events-auto touch-none"
        aria-label="Touch look area"
        onPointerDown={(e) => {
          if (lookPointerId.current !== null) return;
          safeCapturePointer(e.currentTarget, e.pointerId);
          lookPointerId.current = e.pointerId;
          lastLookPos.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (lookPointerId.current !== e.pointerId) return;
          const dx = e.clientX - lastLookPos.current.x;
          const dy = e.clientY - lastLookPos.current.y;
          lastLookPos.current = { x: e.clientX, y: e.clientY };
          const sens = 0.0042 * sensitivity;
          touchInputRef.current.lookDeltaX -= dx * sens;
          touchInputRef.current.lookDeltaY -= dy * sens;
        }}
        onPointerUp={(e) => {
          if (lookPointerId.current === e.pointerId) {
            lookPointerId.current = null;
          }
        }}
        onPointerCancel={(e) => {
          if (lookPointerId.current === e.pointerId) {
            lookPointerId.current = null;
          }
        }}
      />

      {/* Auto-fading Left-Thumb Walk / Sprint Joystick */}
      <div
        ref={stickBaseRef}
        role="group"
        aria-label="Movement joystick"
        data-testid="virtual-joystick"
        data-joystick-visible={joystickVisible ? 'true' : 'false'}
        className={`fixed bottom-4 left-3.5 sm:bottom-5 sm:left-5 w-24 h-24 sm:w-28 sm:h-28 rounded-full border border-[#4a5260]/55 pointer-events-auto touch-none flex items-center justify-center transition-opacity duration-200 ${
          stickActive ? 'opacity-95' : joystickVisible ? 'opacity-75' : 'opacity-35'
        }`}
        style={{ backgroundColor: 'rgba(10, 12, 16, 0.44)' }}
        onPointerDown={(e) => {
          e.preventDefault();
          safeCapturePointer(e.currentTarget, e.pointerId);
          stickPointerId.current = e.pointerId;
          setStickActive(true);
          touchInputRef.current.joystickActive = true;
          updateStickFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          updateStickFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (stickPointerId.current === e.pointerId) {
            resetStick();
          }
        }}
        onPointerCancel={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          resetStick();
        }}
      >
        <div className="w-[68%] h-[68%] rounded-full border border-dashed border-[#5c6675]/45 pointer-events-none flex items-center justify-center">
          <div
            className="w-10 h-10 rounded-full border border-[#ff477e]/90 pointer-events-none"
            style={{
              backgroundColor: hud.isSprinting
                ? 'rgba(224, 36, 88, 0.48)'
                : 'rgba(224, 36, 88, 0.24)',
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
          />
        </div>
      </div>

      {/* Contextual Action Cluster: Portal/Loot/Evac + Slide/Roll/Crouch/Stand/Drop + Jump/Vault/Grab/Get Up */}
      <div className="fixed bottom-4 right-3.5 sm:bottom-5 sm:right-5 flex items-end gap-2 sm:gap-2.5 pointer-events-auto">
        {(hud.nearPortalPrompt ||
          hud.extraction?.nearEvacPrompt ||
          hud.extraction?.nearLootPrompt) &&
          (onInteractWorld || onPortalActivate) && (
            <button
              type="button"
              data-testid={hud.nearPortalPrompt ? 'ctx-portal-btn' : 'ctx-interact-btn'}
              aria-label={
                hud.extraction?.nearEvacPrompt
                  ? hud.extraction.nearEvacPrompt
                  : hud.extraction?.nearLootPrompt
                    ? `Pick up ${hud.extraction.nearLootPrompt}`
                    : `Enter ${hud.nearPortalPrompt}`
              }
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                (onInteractWorld ?? onPortalActivate)?.();
              }}
              className="min-w-[68px] min-h-[48px] px-3 border border-[#63d4b4] text-[#091210] bg-[#63d4b4]/90 font-display font-bold text-xs uppercase tracking-wider touch-none cursor-pointer"
            >
              {hud.extraction?.nearEvacPrompt
                ? 'Evac'
                : hud.extraction?.nearLootPrompt
                  ? 'Loot'
                  : 'Portal'}
            </button>
          )}

        <button
          type="button"
          data-testid={leftActionTestId}
          aria-label={leftActionLabel}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            safeCapturePointer(e.currentTarget, e.pointerId);
            if (leftActionKind === 'roll' || hud.canRollPrompt) {
              touchInputRef.current.rollJustPressed = true;
            }
            if (leftActionKind === 'slide') {
              touchInputRef.current.crouchHeld = true;
            }
            touchInputRef.current.crouchJustPressed = true;
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            touchInputRef.current.crouchHeld = false;
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            touchInputRef.current.crouchHeld = false;
          }}
          className={`min-w-[68px] min-h-[48px] px-3 border font-display font-semibold text-xs uppercase tracking-wider touch-none cursor-pointer transition-colors ${
            isDeadSplat
              ? 'opacity-40 border-[#3a424e]/55 text-[#9d988e] bg-[#0d1015]/45'
              : isCollapsed
                ? 'border-[#ff7aa2] text-[#fff4f7] bg-[#e02458]/95'
                : leftActionKind === 'roll'
                  ? 'border-[#ff8a7a] text-[#fff4f7] bg-[#b82038]/95'
                  : leftActionKind === 'slide'
                    ? 'border-[#ff7aa2] text-[#fff4f7] bg-[#e02458]/95'
                    : isCrouching
                      ? 'border-[#7ad4b4] text-[#b4f2dc] bg-[#102620]/80'
                      : 'border-[#3a424e]/75 text-[#e5e2dc]/90 bg-[#0d1015]/60'
          }`}
        >
          {leftActionLabel}
        </button>

        {/* Primary Unified Jump / Vault / Air-Grab / Ledge-Kick / Get Up Button */}
        <button
          type="button"
          data-testid="ctx-action-btn"
          aria-label={jumpLabel}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            safeCapturePointer(e.currentTarget, e.pointerId);
            touchInputRef.current.jumpHeld = true;
            touchInputRef.current.jumpJustPressed = true;
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            touchInputRef.current.jumpHeld = false;
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            touchInputRef.current.jumpHeld = false;
          }}
          className={`min-w-[76px] min-h-[76px] rounded-full border-2 font-display font-bold text-xs uppercase tracking-widest touch-none cursor-pointer transition-colors ${
            isCollapsed || hud.nearVaultPrompt
              ? 'border-[#ff7aa2] text-[#fff4f7] bg-[#e02458]/95 active:bg-[#ff3b74]'
              : isHanging || hud.nearGrabPrompt
                ? 'border-[#ff7aa2] text-[#ffdce6] bg-[#2a0e1a]/82 active:bg-[#e02458] active:text-[#fff4f7]'
                : 'border-[#e02458]/90 text-[#f5e7ec] bg-[#12070c]/65 active:bg-[#e02458] active:text-[#fff4f7]'
          }`}
        >
          {jumpLabel}
        </button>
      </div>
    </div>
  );
}
