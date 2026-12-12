import { useEffect, useRef } from 'react';
import { Settings } from 'lucide-react';
import {
  requestDeviceGyroPermission,
  type MenuParallaxVec,
} from '../game/menuParallax';
import { DIRECTOR_MODE_ENABLED } from '../director/config';

interface TitleOverlayProps {
  parallaxRef: React.MutableRefObject<MenuParallaxVec>;
  onStart: () => void;
  onOpenSettings: () => void;
  onOpenDirector?: () => void;
}

export function TitleOverlay({
  parallaxRef,
  onStart,
  onOpenSettings,
  onOpenDirector,
}: TitleOverlayProps) {
  const heroRef = useRef<HTMLDivElement | null>(null);
  const secretTapRef = useRef<{ count: number; lastAt: number }>({ count: 0, lastAt: 0 });

  const handleSecretTap = (e: React.MouseEvent) => {
    if (!DIRECTOR_MODE_ENABLED || !onOpenDirector) return;
    e.stopPropagation();
    const now = performance.now();
    if (now - secretTapRef.current.lastAt > 1800) {
      secretTapRef.current.count = 1;
    } else {
      secretTapRef.current.count += 1;
    }
    secretTapRef.current.lastAt = now;
    if (secretTapRef.current.count >= 5) {
      secretTapRef.current.count = 0;
      onOpenDirector();
    }
  };

  useEffect(() => {
    let rafId = 0;
    const updateHero = () => {
      const el = heroRef.current;
      if (el) {
        const { x: px, y: py } = parallaxRef.current;
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
        const shiftX = Math.min(26, vw * 0.035);
        const shiftY = Math.min(18, vh * 0.045);
        el.style.transform = `perspective(900px) rotateY(${(px * 8.5).toFixed(2)}deg) rotateX(${(-py * 6.5).toFixed(2)}deg) translate3d(${(px * shiftX).toFixed(1)}px, ${(py * shiftY).toFixed(1)}px, 0)`;
      }
      rafId = window.requestAnimationFrame(updateHero);
    };
    rafId = window.requestAnimationFrame(updateHero);
    return () => window.cancelAnimationFrame(rafId);
  }, [parallaxRef]);

  return (
    <div className="fixed inset-0 z-20 select-none overflow-hidden">
      {/* Subtle PS2 scanline texture & atmospheric dark vignette */}
      <div className="absolute inset-0 ps2-scanlines opacity-40 pointer-events-none" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(16,5,10,0.22) 0%, rgba(16,5,10,0.58) 68%, rgba(10,3,7,0.84) 100%)',
        }}
      />

      {/* Full-screen tappable console start trigger */}
      <button
        type="button"
        data-start="true"
        aria-label="Tap to start Project Hoppers"
        onClick={(e) => {
          e.currentTarget.blur();
          void requestDeviceGyroPermission();
          onStart();
        }}
        className="absolute inset-0 w-full h-full flex flex-col items-center justify-start pt-[9vh] sm:pt-[11vh] px-6 text-center cursor-pointer focus:outline-none"
      >
        <div
          ref={heroRef}
          className="flex flex-col items-center justify-center will-change-transform"
        >
          <h1
            className="font-display font-bold uppercase text-[#f0ece3] leading-none tracking-[0.14em] drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]"
            style={{ fontSize: 'clamp(36px, min(10.5vw, 18vh), 112px)' }}
          >
            PROJECT HOPPERS
          </h1>
          <p
            className="mt-4 sm:mt-6 font-display font-medium uppercase text-[#ff3b74] tracking-[0.26em] animate-title-blink"
            style={{ fontSize: 'clamp(13px, min(2.6vw, 4.5vh), 22px)' }}
          >
            TAP TO START
          </p>
        </div>
      </button>

      {/* Top-right safe-area Settings gear icon */}
      <button
        type="button"
        data-testid="title-settings-btn"
        aria-label="Optimization Settings"
        onClick={(e) => {
          e.stopPropagation();
          e.currentTarget.blur();
          onOpenSettings();
        }}
        style={{
          top: 'max(14px, env(safe-area-inset-top))',
          right: 'max(14px, env(safe-area-inset-right))',
        }}
        className="fixed z-30 w-11 h-11 flex items-center justify-center bg-[#14070d]/88 border border-[#4a2033] hover:border-[#ff3b74] text-[#e5cfd7] hover:text-[#fff4f7] transition-colors cursor-pointer"
      >
        <Settings className="w-5 h-5" />
      </button>

      {/* Centered safe-area copyright footer (also acts as hidden 5-tap Director Mode trigger when enabled) */}
      <footer
        style={{
          bottom: 'max(8px, env(safe-area-inset-bottom))',
        }}
        className={`fixed left-4 right-4 z-20 text-center ${
          DIRECTOR_MODE_ENABLED && onOpenDirector ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {DIRECTOR_MODE_ENABLED && onOpenDirector ? (
          <button
            type="button"
            data-testid="title-secret-director-tap"
            onClick={handleSecretTap}
            className="min-h-[44px] px-3 text-[10px] sm:text-[11px] text-[#9d988e]/85 tracking-[0.06em] bg-transparent border-0 cursor-default focus:outline-none"
          >
            Copyright © FAZZBUNNY ENTERTAINMENT all rights reserved from the
            rightful owner
          </button>
        ) : (
          <p className="text-[10px] sm:text-[11px] text-[#9d988e]/85 tracking-[0.06em]">
            Copyright © FAZZBUNNY ENTERTAINMENT all rights reserved from the
            rightful owner
          </p>
        )}
      </footer>
    </div>
  );
}
