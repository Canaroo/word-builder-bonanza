// v8.3.0 (the owner: the Last Words result and the Time's Up card read like the same screen twice, and the first
// didn't match the game's look). One event card now closes the run: why it ended, the last word and its x3 points,
// how the Final Jeopardy bet went (with a word that would have fit after a miss), the total on the plaque, and the
// parting quote. Its button goes on to the Game Over screen.
import React from 'react';
import EventCard, { EventRows } from './EventCard';
import ArcadeButton from './ArcadeButton';
import { LAST_WORDS } from '../config/gameplay';

export interface RunEnding {
  reason: 'strikes' | 'time';
  /** STUCK? lost on the last strike: the word the dictionary found in the hand. */
  strikeWord?: string;
  lastWords?: {
    word?: string;
    points: number;
    /** Final Jeopardy, when a bet was placed. */
    bet?: number;
    won?: boolean;
    betChange?: number;
    category?: string;
    fitWord?: string;
    timedOut?: boolean;
    /** Everything Last Words added to the score (the word plus or minus the bet). */
    total: number;
  };
}

export const RUN_OVER_QUOTES = {
  time: '"It seems the clock was not on your side. Like sand through the hourglass, so are the points of our lives. Or something dramatic like that."',
  strikes: '"Looks like your luck ran out. The house always wins. Or in this case, the dictionary. Better luck next time, pal."',
  strikeWord: 'The oracles found a word you missed, sealing your fate.',
} as const;

const signed = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n).toLocaleString()}`;

const RunOverCard: React.FC<{ ending: RunEnding; onClose: () => void }> = ({ ending, onClose }) => {
  const { reason, strikeWord, lastWords: lw } = ending;
  const rows: { icon: string; text: React.ReactNode }[] = [];
  if (strikeWord) rows.push({ icon: '🔍', text: <>{RUN_OVER_QUOTES.strikeWord} <strong data-testid="run-over-strike-word">{strikeWord}</strong> was in your tiles.</> });
  if (lw?.word) rows.push({ icon: '🎤', text: <>Last Words: <strong className="tracking-widest" data-testid="run-over-word">{lw.word}</strong> at x{LAST_WORDS.multiplier}, <strong>{signed(lw.points)}</strong>. Mic dropped.</> });
  else if (lw && !lw.bet) rows.push({ icon: '🎤', text: <>No last words this time.</> });
  if (lw?.bet) {
    // No word after a bet: one row says why (the clock or a skip), the category and the cost.
    if (!lw.word) rows.push({ icon: lw.timedOut ? '⏱' : '💡', text: <>{lw.timedOut ? 'The Final Jeopardy clock ran out' : 'No last word for Final Jeopardy'} on {lw.category}. You lose the bet, <strong>{signed(lw.betChange ?? 0)}</strong>.</> });
    else rows.push(lw.won
      ? { icon: '💡', text: <>Final Jeopardy: <strong>{lw.word}</strong> fits {lw.category}. You win the bet, <strong>{signed(lw.betChange ?? 0)}</strong>.</> }
      : { icon: '💡', text: <>Final Jeopardy: <strong>{lw.word}</strong> doesn't fit {lw.category}. You lose the bet, <strong>{signed(lw.betChange ?? 0)}</strong>.</> });
    if (!lw.won && lw.fitWord) rows.push({ icon: '🔎', text: <>A word that fit: <strong className="tracking-widest" data-testid="run-over-fit">{lw.fitWord}</strong></> });
  }
  const showTotal = !!lw && (lw.word || lw.bet);
  const total = lw?.total ?? 0;
  return (
    <EventCard theme="red" testId="run-over" label={reason === 'strikes' ? 'Three strikes, the run is over' : "Time's up, the run is over"}
      kicker={reason === 'strikes' ? 'Ouch · Struck out' : "Ouch · Time's up"}
      title={reason === 'strikes' ? "Three Strikes, You're Out!" : "Time's Up!"}
      hero={reason === 'strikes' ? '☠️' : '⏰'}
      stat={showTotal ? { value: signed(total), label: 'last words' } : undefined}
      actions={<ArcadeButton color={total < 0 ? 'slate' : 'yellow'} size="lg" className="w-full" data-testid="run-over-continue" onClick={onClose}>
        {showTotal ? (total >= 0 ? `Take ${signed(total)} ▶` : `Accept ${signed(total)} ▶`) : 'See your score ▶'}
      </ArcadeButton>}>
      {rows.length > 0 && <EventRows rows={rows} />}
      {lw?.bet && lw.word && <p className="osd-text text-sm tracking-wider" data-testid="run-over-sum">WORD {signed(lw.points)} · BET {signed(lw.betChange ?? 0)} = {signed(total)}</p>}
      <p className="pc-flavor mt-3" data-testid="run-over-quote">{reason === 'strikes' && !strikeWord ? RUN_OVER_QUOTES.strikes : reason === 'time' ? RUN_OVER_QUOTES.time : RUN_OVER_QUOTES.strikes}</p>
    </EventCard>
  );
};

export default RunOverCard;
