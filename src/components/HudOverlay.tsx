import { Pause, RotateCcw, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { RARITY_CONFIG } from '../game/extraction';
import {
  isHangingMoveState,
  isRollingMoveState,
  type HudSnapshot,
} from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  showMobileControls: boolean;
  staminaFillRef: React.RefObject<HTMLDivElement | null>;
  staminaGhostRef: React.RefObject<HTMLDivElement | null>;
  staminaWrapRef: React.RefObject<HTMLDivElement | null>;
  lowStaminaVignetteRef: React.RefObject<HTMLDivElement | null>;
  onPause: () => void;
  onResetCheckpoint: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  onDropLootIndex?: (index: number) => void;
}

function formatTime(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function HudOverlay({
  hud,
  muted,
  showMobileControls,
  staminaFillRef,
  staminaGhostRef,
  staminaWrapRef,
  lowStaminaVignetteRef,
  onPause,
  onResetCheckpoint,
  onOpenSettings,
  onToggleMute,
  onDropLootIndex,
}: HudOverlayProps) {
  const isHanging = isHangingMoveState(hud.moveState);
  const stanceTag =
    hud.moveState === 'dead_splat'
      ? 'FATAL IMPACT'
      : hud.moveState === 'collapsed'
        ? 'EXHAUSTED'
        : hud.moveState === 'getting_up'
          ? 'RECOVER'
          : hud.moveState === 'diveRoll'
            ? 'DIVE ROLL'
            : isRollingMoveState(hud.moveState)
              ? 'ROLL'
              : hud.moveState === 'sliding' ||
                  hud.moveState === 'pipeSliding' ||
                  hud.moveState === 'ladderSliding'
                ? 'SLIDE'
                : hud.moveState === 'pipeClimbing'
                  ? hud.activeClimbKind === 'utility_pole'
                    ? 'POLE'
                    : 'PIPE'
                  : hud.moveState === 'ladderClimbing'
                    ? 'LADDER'
                    : hud.moveState === 'fenceClimbing'
                      ? 'FENCE'
                      : hud.moveState === 'fenceSwingOver'
                        ? 'SWING'
                        : hud.moveState === 'crouching'
                          ? hud.stealthBlockedPrompt
                            ? 'STEALTH · LOW'
                            : 'STEALTH'
                          : hud.moveState === 'braceHang'
                            ? 'BRACE HANG'
                            : hud.moveState === 'ledgeCatch'
                              ? 'CATCH'
                              : hud.moveState === 'ledgeHop'
                                ? 'LEDGE HOP'
                                : hud.moveState === 'dropToHang'
                                  ? 'DROP HANG'
                                  : hud.moveState === 'hanging'
                                    ? 'HANG'
                                    : hud.isSprinting
                                      ? 'SPRINT'
                                      : null;

  const isActiveClimb =
    hud.moveState === 'pipeClimbing' ||
    hud.moveState === 'pipeSliding' ||
    hud.moveState === 'ladderClimbing' ||
    hud.moveState === 'ladderSliding' ||
    hud.moveState === 'fenceClimbing';

  const ext = hud.playMode === 'extraction' ? hud.extraction ?? null : null;
  const trn = hud.playMode === 'training' ? hud.training ?? null : null;

  const hasPrompt =
    hud.moveState === 'collapsed' ||
    hud.onElectrifiedFence ||
    hud.electricShockAlert ||
    isHanging ||
    isActiveClimb ||
    hud.canRollPrompt ||
    Boolean(ext?.nearEvacPrompt) ||
    Boolean(ext?.nearLootPrompt) ||
    Boolean(hud.nearPortalPrompt) ||
    Boolean(hud.nearClimbPrompt) ||
    hud.nearGrabPrompt ||
    hud.nearVaultPrompt;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Low-stamina / fatal impact danger vignette (mutated directly by GameCanvas loop) */}
      <div
        ref={lowStaminaVignetteRef}
        className="fixed inset-0 pointer-events-none transition-opacity duration-75"
        style={{
          opacity: 0,
          background:
            'radial-gradient(circle at center, transparent 48%, rgba(145, 22, 22, 0.78) 100%)',
        }}
      />

      {/* Extraction Nuclear Whiteout Final-6s Ramp */}
      {ext && ext.whiteoutAlpha > 0.01 && (
        <div
          className="fixed inset-0 z-20 pointer-events-none"
          style={{
            backgroundColor: `rgba(255, 248, 236, ${ext.whiteoutAlpha.toFixed(3)})`,
          }}
        />
      )}

      {/* Extraction Radio Countdown Banner */}
      {ext?.nukeAlertText && (
        <div className="fixed top-24 sm:top-4 left-1/2 -translate-x-1/2 px-3 py-1 bg-[#140e0d]/85 border border-[#d96936]/80 font-mono-tabular text-[10px] sm:text-[11px] uppercase tracking-[0.16em] sm:tracking-[0.2em] text-[#ffd4a3] whitespace-nowrap max-w-[92vw] truncate shadow-lg">
          {ext.nukeAlertText}
        </div>
      )}

      {/* Minimal Top-Left Timer, Mode Progress, & Stance Readout */}
      <div className="fixed top-3 left-3 sm:top-4 sm:left-5 max-w-[calc(100vw-192px)] sm:max-w-[calc(100vw-180px)] flex flex-col gap-0.5 text-[#ece7de]/90">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          {ext ? (
            <span
              data-testid="extraction-timer"
              className={`font-mono-tabular text-sm sm:text-base font-bold tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                ext.timeLeftSeconds <= 60
                  ? 'text-[#ff6961]'
                  : ext.timeLeftSeconds <= 300
                    ? 'text-[#f0b84a]'
                    : 'text-[#ece7de]'
              }`}
            >
              NUKE T-{formatTime(ext.timeLeftSeconds)}
            </span>
          ) : trn ? (
            <span
              data-testid="training-timer"
              className="font-mono-tabular text-sm sm:text-base font-bold tracking-wider text-[#63d4b4] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
            >
              {trn.started ? `${trn.timeSeconds.toFixed(2)}s` : 'CROSS START ARCH'}
            </span>
          ) : (
            <span className="font-mono-tabular text-sm sm:text-base font-semibold tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
              {formatTime(hud.elapsedSeconds)}
            </span>
          )}

          {hud.world === 'endless' && hud.playMode !== 'extraction' && hud.playMode !== 'training' && (
            <span className="font-mono-tabular text-[11px] sm:text-xs uppercase tracking-widest text-[#63d4b4] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
              ENDLESS · SEQ {hud.endlessSequence} · {hud.endlessDistance}m
            </span>
          )}

          {stanceTag && (
            <span
              className={`font-mono-tabular text-[10px] sm:text-xs uppercase tracking-widest drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                hud.moveState === 'dead_splat'
                  ? 'text-[#e05248]'
                  : hud.moveState === 'crouching'
                    ? 'text-[#7ad4b4]'
                    : 'text-[#ff477e]'
              }`}
            >
              {stanceTag}
            </span>
          )}
        </div>

        {/* Extraction Quota & Weight Readout */}
        {ext && (
          <div className="flex flex-col gap-0.5 font-mono-tabular text-[10px] sm:text-[11px] uppercase tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            <div className="flex items-center gap-2">
              <span
                className={
                  ext.carriedValue >= ext.quotaTarget ? 'text-[#63d4b4] font-bold' : 'text-[#f0dec6]'
                }
              >
                QUOTA ${ext.carriedValue.toLocaleString()} / ${ext.quotaTarget.toLocaleString()}
              </span>
              {ext.unknownCount > 0 && (
                <span className="text-[#d9e8ff]">+{ext.unknownCount} ???</span>
              )}
            </div>
            <div className="text-[#b8c1cc]/80">
              PACK {ext.slotsUsed}/{ext.maxSlots} · {ext.weightKg.toFixed(1)}/{ext.maxWeightKg.toFixed(1)}KG · EVAC:{' '}
              <span className="text-[#f0b84a]">{ext.evacZoneLabel}</span>
            </div>
            {ext.evacActive && (
              <div className="w-48 h-1.5 bg-[#0a0c10]/80 border border-[#63d4b4]/60 overflow-hidden mt-0.5">
                <div
                  className="h-full bg-[#63d4b4]"
                  style={{ width: `${Math.round(ext.evacProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Training Course Pace Targets */}
        {trn && (
          <div className="font-mono-tabular text-[10px] sm:text-[11px] uppercase tracking-wider text-[#b8c1cc]/85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            {trn.courseTitle} · GOLD ≤{trn.goldSec}s · SILVER ≤{trn.silverSec}s
            {trn.bestTimeSeconds !== null && (
              <span className="text-[#ff477e] ml-2">BEST {trn.bestTimeSeconds.toFixed(2)}s</span>
            )}
          </div>
        )}

        {(hud.world === 'endless' ||
          hud.weatherLabel !== 'Mist' ||
          hud.coldFactor > 0.35 ||
          hud.isStealth) && (
          <div className="flex items-center gap-2 font-mono-tabular text-[10px] uppercase tracking-widest text-[#b8c1cc]/75 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
            {hud.world === 'endless' && <span>BEST {hud.endlessBestDistance}m</span>}
            {hud.isStealth && (
              <span className="text-[#7ad4b4]/90">
                {hud.stealthNoise < 0.08 ? 'HIDDEN · SILENT' : 'CREEP · QUIET'}
              </span>
            )}
            {hud.weatherLabel !== 'Mist' && <span>{hud.weatherLabel}</span>}
            {hud.coldFactor > 0.35 && <span>COLD AIR</span>}
          </div>
        )}
      </div>

      {/* Extraction Backpack Item Chips (Bottom-Left) */}
      {ext && ext.backpack.length > 0 && (
        <div
          className={`fixed left-3 sm:left-5 flex flex-col gap-1 pointer-events-auto z-20 ${
            showMobileControls ? 'bottom-32 sm:bottom-5' : 'bottom-4'
          }`}
        >
          <div className="flex flex-wrap gap-1 max-w-[260px] sm:max-w-xs">
            {ext.backpack.map((item, idx) => {
              const cfg = RARITY_CONFIG[item.rarity];
              return (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onDropLootIndex?.(idx);
                  }}
                  title={`Drop ${item.name} (${item.weightKg}kg)`}
                  className="px-2 py-1 bg-[#0c0f14]/85 hover:bg-[#1a1f28] border border-[#2c3340] text-[10px] font-mono-tabular text-[#ece7de] flex items-center gap-1.5 cursor-pointer"
                >
                  <span
                    className="w-1.5 h-1.5 inline-block"
                    style={{ backgroundColor: cfg.uiColor }}
                  />
                  <span className="truncate max-w-[100px]">{item.name}</span>
                  <span style={{ color: cfg.uiColor }}>
                    {item.isUnknown ? '???' : `$${item.value}`}
                  </span>
                  <X className="w-3 h-3 text-[#8c93a0]" />
                </button>
              );
            })}
          </div>
          <span className="text-[9px] font-mono-tabular uppercase tracking-wider text-[#9ca3af]/80 pointer-events-none">
            [G] Drop Last Item · Click Chip to Drop
          </span>
        </div>
      )}

      {/* Minimal Top-Right Ghost Icon Buttons */}
      <div className="fixed top-2 right-2 sm:top-4 sm:right-4 flex items-center gap-1 pointer-events-auto z-20">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
          title="Mute / Unmute [M]"
          className={`${showMobileControls ? 'w-11 h-11' : 'w-9 h-9'} flex items-center justify-center text-[#ece7de]/70 hover:text-[#ece7de] hover:bg-white/10 transition-colors cursor-pointer`}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onResetCheckpoint();
          }}
          aria-label="Respawn at checkpoint (R)"
          title="Respawn [R]"
          className={`${showMobileControls ? 'w-11 h-11' : 'w-9 h-9'} flex items-center justify-center text-[#ece7de]/70 hover:text-[#ece7de] hover:bg-white/10 transition-colors cursor-pointer`}
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenSettings();
          }}
          aria-label="Optimization settings"
          title="Settings"
          className={`${showMobileControls ? 'w-11 h-11' : 'w-9 h-9'} flex items-center justify-center text-[#ece7de]/70 hover:text-[#ece7de] hover:bg-white/10 transition-colors cursor-pointer`}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          aria-label="Pause game (Esc)"
          title="Pause [Esc / P]"
          className={`${showMobileControls ? 'w-11 h-11' : 'w-9 h-9'} flex items-center justify-center text-[#ece7de]/70 hover:text-[#ece7de] hover:bg-white/10 transition-colors cursor-pointer`}
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* Minimal 1-Pixel Runner Dot */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
        <div
          className="w-1 h-1"
          style={{
            backgroundColor: hud.canRollPrompt
              ? '#e05248'
              : isHanging
                ? '#e02458'
                : hud.nearPortalPrompt || ext?.nearEvacPrompt || ext?.nearLootPrompt
                  ? '#63d4b4'
                  : hud.nearGrabPrompt || hud.nearVaultPrompt
                    ? '#ff7aa2'
                    : 'rgba(236, 231, 222, 0.65)',
          }}
        />
      </div>

      {/* Whisper-Light Contextual Cue */}
      {hasPrompt && (
        <div className="fixed left-1/2 top-[55%] -translate-x-1/2 flex flex-col items-center">
          <span
            className={`text-[10px] sm:text-[11px] font-mono-tabular uppercase tracking-[0.2em] whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
              hud.onElectrifiedFence || hud.electricShockAlert
                ? 'text-[#ffbe55]'
                : hud.canRollPrompt
                  ? 'text-[#ff8a7a]'
                  : hud.nearPortalPrompt || ext?.nearEvacPrompt || ext?.nearLootPrompt
                    ? 'text-[#89ecd0]'
                    : 'text-[#f0dec6]/90'
            }`}
          >
            {hud.onElectrifiedFence || hud.electricShockAlert
              ? showMobileControls
                ? 'HIGH VOLTAGE // TAP LEAP OR CROUCH TO RELEASE'
                : 'HIGH VOLTAGE // RELEASE [SPACE LEAP / C DROP]'
              : hud.moveState === 'collapsed'
                ? showMobileControls
                  ? 'Tap Get Up'
                  : 'Tap Space to Get Up'
                : hud.canRollPrompt
                  ? showMobileControls
                    ? 'Tap Roll Before Impact'
                    : 'Tap Q / C to Air-Roll'
                  : ext?.nearEvacPrompt
                    ? showMobileControls
                      ? `Tap Evac · ${ext.nearEvacPrompt}`
                      : `Hold F · ${ext.nearEvacPrompt}`
                    : ext?.nearLootPrompt
                      ? showMobileControls
                        ? `Tap Loot · ${ext.nearLootPrompt}`
                        : `Press F · Pick Up ${ext.nearLootPrompt}`
                      : hud.nearPortalPrompt
                        ? showMobileControls
                          ? `Tap Portal · ${hud.nearPortalPrompt}`
                          : `Press F · ${hud.nearPortalPrompt}`
                        : isActiveClimb
                          ? hud.moveState === 'fenceClimbing'
                            ? showMobileControls
                              ? 'Top: Swing Over · Tap Leap Off'
                              : 'W/S/A/D Climb · Top: Swing Over · Space Leap'
                            : showMobileControls
                              ? 'Hold Slide · Tap Leap Off'
                              : 'W/S Climb · Hold Ctrl Slide · Space Leap'
                          : isHanging
                            ? showMobileControls
                              ? `${hud.canMantlePrompt ? 'Stick Forward Mantle · ' : ''}Tap Jump Kick`
                              : `${hud.canMantlePrompt ? 'W Mantle · ' : ''}Tap Space Kick`
                            : hud.nearClimbPrompt
                              ? showMobileControls
                                ? `Climb ${hud.nearClimbPrompt === 'utility_pole' ? 'Pole' : hud.nearClimbPrompt}`
                                : `Press E / Forward to Climb ${hud.nearClimbPrompt === 'utility_pole' ? 'Pole' : hud.nearClimbPrompt}`
                              : hud.nearGrabPrompt
                                ? showMobileControls
                                  ? 'Hold Jump to Grab'
                                  : 'Press Space / E to Grab'
                                : showMobileControls
                                  ? 'Tap Vault'
                                  : 'Jump to Vault [Space]'}
          </span>
        </div>
      )}

      {/* Ultra-Minimal Hairline Stamina Bar (fades out when grounded at full stamina) */}
      <div
        ref={staminaWrapRef}
        className={`fixed left-1/2 -translate-x-1/2 w-36 sm:w-44 transition-opacity duration-200 ${
          showMobileControls ? 'bottom-28 sm:bottom-5' : 'bottom-5'
        }`}
      >
        <div
          className="relative w-full h-[3px] overflow-hidden"
          style={{ backgroundColor: 'rgba(10, 12, 16, 0.55)' }}
        >
          <div
            ref={staminaGhostRef}
            className="absolute inset-y-0 left-0 w-full origin-left bg-[#e6dfd3]/45"
            style={{ transform: 'scaleX(1)' }}
          />
          <div
            ref={staminaFillRef}
            className="absolute inset-y-0 left-0 w-full origin-left bg-[#e02458]"
            style={{ transform: 'scaleX(1)' }}
          />
        </div>
      </div>
    </div>
  );
}
