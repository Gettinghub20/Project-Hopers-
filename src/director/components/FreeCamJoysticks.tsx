import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Zap } from 'lucide-react';
import type { FreeCamInput } from '../freeCamPhysics';

interface FreeCamJoysticksProps {
  inputRef: React.MutableRefObject<FreeCamInput>;
}

const STICK_RADIUS = 42;

function safeCapture(el: HTMLElement, id: number): void {
  try {
    el.setPointerCapture?.(id);
  } catch {
    // Ignore
  }
}

export function FreeCamJoysticks({ inputRef }: FreeCamJoysticksProps) {
  const moveBaseRef = useRef<HTMLDivElement | null>(null);
  const lookBaseRef = useRef<HTMLDivElement | null>(null);
  const movePtrId = useRef<number | null>(null);
  const lookPtrId = useRef<number | null>(null);

  const [moveKnob, setMoveKnob] = useState({ x: 0, y: 0 });
  const [lookKnob, setLookKnob] = useState({ x: 0, y: 0 });
  const [boostActive, setBoostActive] = useState(false);

  const updateStick = (
    el: HTMLDivElement | null,
    clientX: number,
    clientY: number,
    onUpdate: (nx: number, ny: number, kx: number, ky: number) => void,
  ) => {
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
    onUpdate(dx / STICK_RADIUS, -dy / STICK_RADIUS, dx, dy);
  };

  return (
    <div
      className="pointer-events-none fixed left-3 right-3 z-30 flex items-end justify-between"
      style={{ bottom: 'var(--director-sheet-offset, 240px)' }}
      data-testid="director-freecam-joysticks"
    >
      {/* Left Virtual Stick: Fly XZ + Up/Down */}
      <div className="pointer-events-auto flex items-end gap-2">
        <div
          ref={moveBaseRef}
          aria-label="Free camera move stick"
          onPointerDown={(e) => {
            e.stopPropagation();
            movePtrId.current = e.pointerId;
            safeCapture(e.currentTarget, e.pointerId);
            updateStick(moveBaseRef.current, e.clientX, e.clientY, (nx, ny, kx, ky) => {
              inputRef.current.analogMoveX = nx;
              inputRef.current.analogMoveY = ny;
              setMoveKnob({ x: kx, y: ky });
            });
          }}
          onPointerMove={(e) => {
            if (movePtrId.current !== e.pointerId) return;
            updateStick(moveBaseRef.current, e.clientX, e.clientY, (nx, ny, kx, ky) => {
              inputRef.current.analogMoveX = nx;
              inputRef.current.analogMoveY = ny;
              setMoveKnob({ x: kx, y: ky });
            });
          }}
          onPointerUp={(e) => {
            if (movePtrId.current !== e.pointerId) return;
            movePtrId.current = null;
            inputRef.current.analogMoveX = 0;
            inputRef.current.analogMoveY = 0;
            setMoveKnob({ x: 0, y: 0 });
          }}
          onPointerCancel={() => {
            movePtrId.current = null;
            inputRef.current.analogMoveX = 0;
            inputRef.current.analogMoveY = 0;
            setMoveKnob({ x: 0, y: 0 });
          }}
          className="relative w-24 h-24 rounded-full bg-[#0d070b]/75 border border-[#4a2033] backdrop-blur-sm touch-none flex items-center justify-center"
        >
          <span className="text-[9px] font-mono-tabular uppercase tracking-[0.2em] text-[#9b8d93] pointer-events-none">
            MOVE
          </span>
          <div
            className="absolute w-10 h-10 rounded-full bg-[#e02458]/85 border border-[#ff8aad] shadow-md pointer-events-none"
            style={{
              transform: `translate(${moveKnob.x}px, ${moveKnob.y}px)`,
            }}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            aria-label="Fly camera up"
            onPointerDown={(e) => {
              e.stopPropagation();
              inputRef.current.up = true;
            }}
            onPointerUp={() => {
              inputRef.current.up = false;
            }}
            onPointerCancel={() => {
              inputRef.current.up = false;
            }}
            onPointerLeave={() => {
              inputRef.current.up = false;
            }}
            className="w-11 h-11 flex items-center justify-center bg-[#12090e]/85 border border-[#4a2033] active:bg-[#e02458] text-[#ece7de] touch-none"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Fly camera down"
            onPointerDown={(e) => {
              e.stopPropagation();
              inputRef.current.down = true;
            }}
            onPointerUp={() => {
              inputRef.current.down = false;
            }}
            onPointerCancel={() => {
              inputRef.current.down = false;
            }}
            onPointerLeave={() => {
              inputRef.current.down = false;
            }}
            className="w-11 h-11 flex items-center justify-center bg-[#12090e]/85 border border-[#4a2033] active:bg-[#e02458] text-[#ece7de] touch-none"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Right Virtual Stick: Look Yaw/Pitch + Speed Boost */}
      <div className="pointer-events-auto flex items-end gap-2">
        <button
          type="button"
          aria-label="Toggle fast fly speed"
          onClick={(e) => {
            e.stopPropagation();
            const next = !boostActive;
            setBoostActive(next);
            inputRef.current.boost = next;
          }}
          className={`w-11 h-11 flex items-center justify-center border touch-none transition-colors ${
            boostActive
              ? 'bg-[#e02458] border-[#ff8aad] text-white'
              : 'bg-[#12090e]/85 border-[#4a2033] text-[#c4b4bc]'
          }`}
        >
          <Zap className="w-4 h-4" />
        </button>

        <div
          ref={lookBaseRef}
          aria-label="Free camera look stick"
          onPointerDown={(e) => {
            e.stopPropagation();
            lookPtrId.current = e.pointerId;
            safeCapture(e.currentTarget, e.pointerId);
            updateStick(lookBaseRef.current, e.clientX, e.clientY, (nx, ny, kx, ky) => {
              inputRef.current.analogLookX = nx;
              inputRef.current.analogLookY = ny;
              setLookKnob({ x: kx, y: ky });
            });
          }}
          onPointerMove={(e) => {
            if (lookPtrId.current !== e.pointerId) return;
            updateStick(lookBaseRef.current, e.clientX, e.clientY, (nx, ny, kx, ky) => {
              inputRef.current.analogLookX = nx;
              inputRef.current.analogLookY = ny;
              setLookKnob({ x: kx, y: ky });
            });
          }}
          onPointerUp={(e) => {
            if (lookPtrId.current !== e.pointerId) return;
            lookPtrId.current = null;
            inputRef.current.analogLookX = 0;
            inputRef.current.analogLookY = 0;
            setLookKnob({ x: 0, y: 0 });
          }}
          onPointerCancel={() => {
            lookPtrId.current = null;
            inputRef.current.analogLookX = 0;
            inputRef.current.analogLookY = 0;
            setLookKnob({ x: 0, y: 0 });
          }}
          className="relative w-24 h-24 rounded-full bg-[#0d070b]/75 border border-[#4a2033] backdrop-blur-sm touch-none flex items-center justify-center"
        >
          <span className="text-[9px] font-mono-tabular uppercase tracking-[0.2em] text-[#9b8d93] pointer-events-none">
            LOOK
          </span>
          <div
            className="absolute w-10 h-10 rounded-full bg-[#2b1420] border border-[#ff477e] shadow-md pointer-events-none"
            style={{
              transform: `translate(${lookKnob.x}px, ${lookKnob.y}px)`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
