import { withSec } from './Seconds';
import React, { useEffect } from 'react';
import ArcadeButton from './ArcadeButton';
import EventCard, { type EventTheme } from './EventCard';
import { soundService } from '../services/soundService';

// The result of a chance PowerPlay (a roll, a coin flip, a random tile), shown in the middle of
// the screen until the player taps Continue, so the outcome can't slip past unread.
// v7.106.0 (the owner's design): an event card. Green frame for a win, red for a loss, gold otherwise; the art window
// shows the item's icon over a matching scene, and a short result ("+350 POINTS", "+10 sec") sits on its plaque.
export interface OutcomeData { icon: string; headline: string; tone: 'win' | 'lose' | 'neutral' }

const TONE: Record<OutcomeData['tone'], { kicker: string; theme: EventTheme }> = {
  win: { kicker: 'You got', theme: 'green' },
  lose: { kicker: 'Tough luck', theme: 'red' },
  neutral: { kicker: 'Result', theme: 'gold' },
};

/** A headline short and numeric enough for the plaque ("+350 POINTS", "-8 sec", "x3"). */
export const plaqueHeadline = (h: string) => /^[+\-−x×]?\s*\d/i.test(h.trim()) && h.trim().length <= 16;

const OutcomeCard: React.FC<{ name: string; detail?: string; data: OutcomeData; onClose: () => void }> = ({ name, detail, data, onClose }) => {
  const t = TONE[data.tone] ?? TONE.neutral;
  useEffect(() => {
    if (data.tone === 'win') soundService.playMilestone();
    else if (data.tone === 'lose') soundService.playInvalidWord();
    else soundService.playPowerUp();
  }, [data.tone]);
  const onPlaque = plaqueHeadline(data.headline);
  return (
    <EventCard theme={t.theme} kicker={`${t.kicker} · ${name}`} title={onPlaque ? name : withSec(data.headline)} label={`${name}: ${data.headline}`}
      hero={data.icon} stat={onPlaque ? { value: withSec(data.headline) } : undefined}
      actions={<ArcadeButton color={data.tone === 'win' ? 'green' : data.tone === 'lose' ? 'red' : 'yellow'} size="lg" className="w-full" onClick={onClose} autoFocus>
        {data.tone === 'win' && onPlaque ? `Take ${data.headline.toLowerCase().replace(/ points?$/, '')}` : 'Continue'}</ArcadeButton>}>
      {detail ? <p className="whitespace-pre-line">{detail}</p> : undefined}
    </EventCard>
  );
};

export default OutcomeCard;
