import { RARITY_CONFIG } from '../game/extraction';
import type { GameMode, HudSnapshot } from '../game/types';

interface StatusModalProps {
  mode: Extract<GameMode, 'paused' | 'victory' | 'gameover'>;
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReplayIntro?: () => void;
  onOpenSettings: () => void;
  onReturnMenu?: () => void;
  onReturnTitle: () => void;
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.floor(Math.max(0, totalSeconds) % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function StatusModal({
  mode,
  hud,
  onResume,
  onRestart,
  onReplayIntro,
  onOpenSettings,
  onReturnMenu,
  onReturnTitle,
}: StatusModalProps) {
  const ext = hud.playMode === 'extraction' ? hud.extraction ?? null : null;
  const trn = hud.playMode === 'training' ? hud.training ?? null : null;

  let title =
    mode === 'paused'
      ? 'Ascent Paused'
      : mode === 'victory'
        ? 'Summit Reached'
        : 'Lost to the Shaft';

  let subtitle =
    mode === 'paused'
      ? 'Catch your breath before the next ledge.'
      : mode === 'victory'
        ? 'You cleared the iron galleries and reached the upper altar.'
        : 'Your grip failed and the abyss claimed your final vessel.';

  if (ext) {
    if (mode === 'paused') {
      title = 'Extraction Paused';
      subtitle = `Evac Target: ${ext.evacZoneLabel} · Quota $${ext.quotaTarget.toLocaleString()}`;
    } else if (ext.endingOutcome === 'freedom') {
      title = 'Extraction Complete';
      subtitle = ext.endingMessage ?? 'Quota cleared. Freedom secured.';
    } else if (ext.endingOutcome === 'empty_hands') {
      title = 'Wrong Place, Empty Hands';
      subtitle = ext.endingMessage ?? "Evac won't take empty hands.";
    } else if (ext.endingOutcome === 'quota_short') {
      title = 'Quota Not Met';
      subtitle = ext.endingMessage ?? 'Extracted short of the required quota.';
    } else if (ext.endingOutcome === 'nuke_whiteout') {
      title = 'Thermal Whiteout';
      subtitle = ext.endingMessage ?? 'Failed to extract before nuclear detonation.';
    } else {
      title = 'Runner Lost';
      subtitle = ext.endingMessage ?? 'Lost inside the exclusion zone.';
    }
  } else if (trn) {
    if (mode === 'paused') {
      title = 'Course Paused';
      subtitle = trn.courseTitle;
    } else {
      title = `${trn.courseTitle} Complete`;
      subtitle =
        trn.earnedMedal === 'none'
          ? `Course cleared in ${trn.timeSeconds.toFixed(2)}s — beat ${trn.bronzeSec}s for Bronze.`
          : `${trn.earnedMedal.toUpperCase()} MEDAL EARNED · ${trn.timeSeconds.toFixed(2)}s`;
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 7, 10, 0.82)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
    >
      <div className="w-full max-w-md bg-[#0f1217] border border-[#323842] p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <h2
          id="status-modal-title"
          className={`font-display text-3xl font-bold tracking-wide uppercase ${
            mode === 'gameover'
              ? 'text-[#c94a42]'
              : mode === 'victory'
                ? 'text-[#ff477e]'
                : 'text-[#ece7de]'
          }`}
        >
          {title}
        </h2>
        <p className="text-sm text-[#9d988e] mt-1 mb-5">{subtitle}</p>

        {/* 3 Tabular Run Metrics */}
        {ext ? (
          <div className="grid grid-cols-3 gap-2 mb-5">
            <div className="p-3 bg-[#151920] border border-[#252b34]">
              <div className="text-[11px] uppercase tracking-wider text-[#8c887e]">
                Nuke Timer
              </div>
              <div className="font-mono-tabular text-lg font-semibold text-[#ece7de] mt-0.5">
                {formatTime(ext.timeLeftSeconds)}
              </div>
            </div>
            <div className="p-3 bg-[#151920] border border-[#252b34]">
              <div className="text-[11px] uppercase tracking-wider text-[#8c887e]">
                Recovered
              </div>
              <div className="font-mono-tabular text-lg font-semibold text-[#63d4b4] mt-0.5">
                ${(mode === 'paused' ? ext.carriedValue : ext.revealedTotal).toLocaleString()}
              </div>
            </div>
            <div className="p-3 bg-[#151920] border border-[#252b34]">
              <div className="text-[11px] uppercase tracking-wider text-[#8c887e]">
                Quota
              </div>
              <div className="font-mono-tabular text-lg font-semibold text-[#ff477e] mt-0.5">
                ${ext.quotaTarget.toLocaleString()}
              </div>
            </div>
          </div>
        ) : trn ? (
          <div className="grid grid-cols-3 gap-2 mb-5">
            <div className="p-3 bg-[#151920] border border-[#252b34]">
              <div className="text-[11px] uppercase tracking-wider text-[#8c887e]">
                Run Time
              </div>
              <div className="font-mono-tabular text-lg font-semibold text-[#ece7de] mt-0.5">
                {trn.timeSeconds.toFixed(2)}s
              </div>
            </div>
            <div className="p-3 bg-[#151920] border border-[#252b34]">
              <div className="text-[11px] uppercase tracking-wider text-[#8c887e]">
                Medal
              </div>
              <div className="font-mono-tabular text-lg font-semibold uppercase text-[#ff477e] mt-0.5">
                {trn.earnedMedal === 'none' ? '--' : trn.earnedMedal}
              </div>
            </div>
            <div className="p-3 bg-[#151920] border border-[#252b34]">
              <div className="text-[11px] uppercase tracking-wider text-[#8c887e]">
                Best
              </div>
              <div className="font-mono-tabular text-lg font-semibold text-[#63d4b4] mt-0.5">
                {trn.bestTimeSeconds !== null ? `${trn.bestTimeSeconds.toFixed(2)}s` : '--'}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 mb-5">
            <div className="p-3 bg-[#151920] border border-[#252b34]">
              <div className="text-[11px] uppercase tracking-wider text-[#8c887e]">
                Time
              </div>
              <div className="font-mono-tabular text-lg font-semibold text-[#ece7de] mt-0.5">
                {formatTime(hud.elapsedSeconds)}
              </div>
            </div>

            <div className="p-3 bg-[#151920] border border-[#252b34]">
              <div className="text-[11px] uppercase tracking-wider text-[#8c887e]">
                {hud.world === 'endless' ? 'Endless' : 'Sector'}
              </div>
              <div className="font-mono-tabular text-lg font-semibold text-[#ff477e] mt-0.5">
                {hud.world === 'endless'
                  ? `${hud.endlessDistance}m`
                  : mode === 'victory'
                    ? `${hud.totalCheckpoints}/${hud.totalCheckpoints}`
                    : `${hud.checkpointIndex}/${hud.totalCheckpoints}`}
              </div>
            </div>

            <div className="p-3 bg-[#151920] border border-[#252b34]">
              <div className="text-[11px] uppercase tracking-wider text-[#8c887e]">
                Falls
              </div>
              <div className="font-mono-tabular text-lg font-semibold text-[#ece7de] mt-0.5">
                {hud.falls}
              </div>
            </div>
          </div>
        )}

        {/* Extracted / Carried Manifest (reveals Unknown ??? anomaly values on finish) */}
        {ext && mode !== 'paused' && ext.backpack.length > 0 && (
          <div className="mb-5 p-3 bg-[#13171e] border border-[#252b34] space-y-1.5">
            <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#8c887e]">
              Recovered Manifest
            </div>
            {ext.backpack.map((item) => {
              const cfg = RARITY_CONFIG[item.rarity];
              const finalVal = item.revealedValue ?? item.value;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between text-xs font-mono-tabular"
                >
                  <span className="text-[#dfd9ce]">
                    {item.name}
                    {item.isUnknown && (
                      <span className="ml-1.5 text-[10px] text-[#d9e8ff]">(REVEALED)</span>
                    )}
                  </span>
                  <span style={{ color: cfg.uiColor }}>${finalVal.toLocaleString()}</span>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {mode === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 bg-[#e02458] hover:bg-[#ff3b74] text-[#fff4f7] font-display font-bold text-base uppercase tracking-wider cursor-pointer"
            >
              Resume
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 bg-[#e02458] hover:bg-[#ff3b74] text-[#fff4f7] font-display font-bold text-base uppercase tracking-wider cursor-pointer"
            >
              {ext
                ? 'Deploy Extraction Again'
                : trn
                  ? 'Run Course Again'
                  : mode === 'victory'
                    ? 'Ascend Again'
                    : 'Try Again'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full py-2.5 bg-[#151920] hover:bg-[#1c222b] text-[#dfd9ce] border border-[#2d333c] text-sm font-medium cursor-pointer"
          >
            Optimization Settings
          </button>

          {mode === 'paused' && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 bg-[#151920] hover:bg-[#1c222b] text-[#dfd9ce] border border-[#2d333c] text-sm font-medium cursor-pointer"
            >
              Restart Run
            </button>
          )}

          {mode === 'paused' && !ext && !trn && onReplayIntro && (
            <button
              type="button"
              onClick={onReplayIntro}
              className="w-full py-2.5 bg-[#151920] hover:bg-[#1c222b] text-[#dfd9ce] border border-[#2d333c] text-sm font-medium cursor-pointer"
            >
              Replay Intro Scene
            </button>
          )}

          {onReturnMenu && (
            <button
              type="button"
              onClick={onReturnMenu}
              className="w-full py-2.5 bg-[#151920] hover:bg-[#1c222b] text-[#dfd9ce] border border-[#2d333c] text-sm font-medium cursor-pointer"
            >
              Main Menu
            </button>
          )}

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2 text-xs text-[#9d988e] hover:text-[#ece7de] tracking-wide cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}
