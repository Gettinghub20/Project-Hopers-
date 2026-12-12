import { computeSubtitleWords, type CutsceneFrame } from '../game/openingCutscene';

interface CutsceneOverlayProps {
  frame: CutsceneFrame;
  onSkip: () => void;
}

export function CutsceneOverlay({ frame, onSkip }: CutsceneOverlayProps) {
  const barHeight = `${(frame.bars * 11).toFixed(2)}vh`;
  const words =
    frame.sub && frame.subA > 0.01
      ? computeSubtitleWords(frame.sub, frame.subElapsed, frame.subDuration)
      : [];
  const isSpeaking = words.some((w) => w.justSpoken > 0.1);

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-none select-none overflow-hidden"
      data-testid="cutscene-overlay"
      data-cutscene-t={frame.t.toFixed(2)}
    >
      {/* Blackout / Canvas-Hood Fade Scrim */}
      <div
        className="fixed inset-0 bg-black pointer-events-none"
        style={{ opacity: frame.fade }}
      />

      {/* Cinematic 2.39:1 Letterbox Bars */}
      <div
        className="fixed top-0 left-0 right-0 bg-[#050608] z-10 pointer-events-none"
        style={{ height: barHeight }}
      />
      <div
        className="fixed bottom-0 left-0 right-0 bg-[#050608] z-10 pointer-events-none"
        style={{ height: barHeight }}
      />

      {/* Title Card */}
      {frame.titleA > 0.01 && (
        <div
          className="fixed inset-0 flex flex-col items-center justify-center z-20 pointer-events-none px-4 sm:px-8 text-center"
          style={{ opacity: frame.titleA }}
        >
          {frame.titleEyebrow && (
            <span className="font-mono-tabular text-xs sm:text-sm uppercase tracking-[0.44em] text-[#ff477e] mb-3">
              {frame.titleEyebrow}
            </span>
          )}
          <h1 className="font-display text-[clamp(2.6rem,9.5vw,6.25rem)] leading-none font-bold uppercase tracking-[0.24em] sm:tracking-[0.42em] text-[#ece7de] max-w-full">
            {frame.titleMain}
          </h1>
          {frame.titleSub && (
            <span className="mt-3 font-mono-tabular text-[11px] tracking-[0.25em] text-[#8d949e] uppercase">
              {frame.titleSub}
            </span>
          )}
        </div>
      )}

      {/* Subtle Tactical Mission Stamp */}
      {frame.missionA > 0.01 && (
        <div
          className="fixed left-4 sm:left-8 top-[13.5vh] z-20 pointer-events-none border-l-2 border-[#e02458] pl-3 py-0.5 bg-[#12070c]/75 pr-3"
          style={{ opacity: frame.missionA }}
          data-testid="cutscene-mission-stamp"
        >
          <div className="font-mono-tabular text-[11px] sm:text-xs font-semibold tracking-[0.26em] text-[#ff477e] uppercase">
            {frame.missionHeader}
          </div>
          <div className="mt-1 flex flex-col gap-0.5 font-mono-tabular text-[10px] sm:text-[11px] tracking-[0.18em] text-[#cfd5de] uppercase">
            <span>{frame.missionLines[0]}</span>
            <span>{frame.missionLines[1]}</span>
            <span className="text-[#8d949e]">{frame.missionLines[2]}</span>
          </div>
        </div>
      )}

      {/* Narrative / Dialogue Subtitle (animated word-by-word at natural conversational cadence) */}
      {frame.sub && frame.subA > 0.01 && (
        <div
          className="fixed left-0 right-0 bottom-[13vh] z-20 px-6 flex flex-col items-center pointer-events-none"
          style={{ opacity: frame.subA }}
          data-testid="cutscene-subtitle"
        >
          {frame.speaker && (
            <span
              className="mb-1.5 flex items-center gap-2 font-mono-tabular text-[10px] uppercase tracking-[0.28em] text-[#ff477e] drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]"
            >
              <span
                className="inline-block w-1.5 h-1.5 bg-[#e02458] transition-transform duration-150"
                style={{
                  opacity: isSpeaking ? 1 : 0.45,
                  transform: isSpeaking ? 'scale(1.15)' : 'scale(0.85)',
                }}
              />
              {frame.speaker}
            </span>
          )}
          <p
            aria-label={frame.sub}
            className="max-w-2xl min-h-[1.75rem] text-center text-sm sm:text-base text-[#ece7de] leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]"
            style={{ fontFamily: 'Georgia, serif', fontStyle: frame.speaker ? 'normal' : 'italic' }}
          >
            {words
              .filter((w) => w.reveal > 0.01)
              .map((w, idx) => (
                <span key={`${frame.sub}-${idx}`}>
                  <span
                    className="inline-block transition-[opacity,transform,color] duration-150 ease-out"
                    style={{
                      opacity: w.reveal,
                      transform: `translateY(${((1 - w.reveal) * 5).toFixed(2)}px)`,
                      color: w.justSpoken > 0.2 ? '#fff7e8' : '#ece7de',
                    }}
                  >
                    {w.word}
                  </span>
                  {w.trailingSpace}
                </span>
              ))}
          </p>
        </div>
      )}

      {/* Skip Cutscene Button (bottom-right, matching Bleak_Ascent_278ea333.html, z-50 & pointer-events-auto) */}
      <div
        className="fixed bottom-4 right-4 sm:bottom-5 sm:right-6 z-50 pointer-events-auto"
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          data-skip-cutscene="true"
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onSkip();
          }}
          className="min-h-[44px] px-4 py-2 text-xs font-mono-tabular uppercase tracking-[0.2em] text-[#f5e7ec] hover:text-[#fff4f7] bg-[#12070c]/85 hover:bg-[#e02458] border border-[#4a2033] hover:border-[#ff7aa2] transition-colors cursor-pointer"
        >
          Skip ▸
        </button>
      </div>
    </div>
  );
}
