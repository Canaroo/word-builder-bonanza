import { EventFrame } from './EventCard';
import React, { useState } from 'react';
import ArcadeButton from './ArcadeButton';
import { useArmDelay } from './useArmDelay';

/**
 * End a run for good (v7.67.5, the owner's ask): "I just want to be done with this run completely."
 * Two confirmations so it can't happen by accident. The second step swaps the buttons around and
 * its End button only wakes up after a moment, so a fast double tap can't fly through both.
 * The run is thrown away: nothing is saved or recorded (no score, no stats).
 */
export const END_RUN_SECOND_STEP_MS = 1000;

const SecondStep: React.FC<{ summary?: string; onCancel: () => void; onConfirm: () => void }> = ({ summary, onCancel, onConfirm }) => {
  const armed = useArmDelay(END_RUN_SECOND_STEP_MS);
  return (
    <>
      <p className="osd-text text-lg tracking-[0.25em] text-neon-red">ARE YOU SURE?</p>
      <h2 className="font-display text-2xl carved-title leading-tight">GAME OVER, MAN. GAME OVER!</h2>
      <p className="text-slate-200 text-sm leading-snug">
        This can't be undone. The run{summary ? <> (<strong className="text-white">{summary}</strong>)</> : null} will be gone for good: no save, no score on the Top 50, no personal best.
      </p>
      <ArcadeButton color="green" className="w-full" onClick={onCancel}>No, keep my run</ArcadeButton>
      <ArcadeButton color="red" variant="outline" className="w-full" disabled={!armed} onClick={() => { if (armed) onConfirm(); }}>
        {armed ? '🗑️ Yes, end it for good' : 'Wait…'}
      </ArcadeButton>
    </>
  );
};

/** v8.9.1: on the scored Daily Challenge, what ending it does to today's one scored try. */
export const DAILY_END_NOTES = {
  used: "📅 This is today's scored Daily Challenge. You've played a word, so ending it uses up today's try. Save & Quit instead to finish it later.",
  unused: "📅 You haven't played a word yet, so today's scored Daily try isn't used. You can start it again from the 📅 Daily note.",
} as const;

const EndRunCard: React.FC<{ summary?: string; onCancel: () => void; onConfirm: () => void; dailyNote?: keyof typeof DAILY_END_NOTES }> = ({ summary, onCancel, onConfirm, dailyNote }) => {
  const [step, setStep] = useState<1 | 2>(1);
  return (
    <EventFrame theme="red" z="z-[70]" kicker="End run" title="End this run?" label="End this run?">
        {step === 1 ? (
          <>
            <div className="text-5xl leading-none" aria-hidden="true">🗑️</div>
            <p className="text-slate-200 text-sm leading-snug">
              The run{summary ? <> (<strong className="text-white">{summary}</strong>)</> : null} won't be saved and its score won't count anywhere. You'll go back to the start screen.
            </p>
            {dailyNote && (
              <p className={`text-sm leading-snug rounded-lg px-3 py-2 ${dailyNote === 'used' ? 'bg-red-950/60 text-red-200 ring-1 ring-red-400/50' : 'bg-emerald-950/50 text-emerald-200 ring-1 ring-emerald-400/40'}`} data-testid="end-run-daily">
                {DAILY_END_NOTES[dailyNote]}
              </p>
            )}
            <ArcadeButton color="red" className="w-full" onClick={() => setStep(2)}>End this run</ArcadeButton>
            <button type="button" className="osd-text text-lg text-slate-300 underline" onClick={onCancel}>Keep playing</button>
          </>
        ) : (
          <SecondStep summary={summary} onCancel={onCancel} onConfirm={onConfirm} />
        )}
    </EventFrame>
  );
};

export default EndRunCard;
