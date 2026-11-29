import { EventFrame } from './EventCard';
import React, { useEffect } from 'react';
import ArcadeButton from './ArcadeButton';
import { soundService } from '../services/soundService';
import { PHOENIX_DOWN } from '../config/progression';
import { useArmDelay } from './useArmDelay';
import { ArmBar } from './LastWordsCard';

// Phoenix Down: the run just ended and the player is holding the charm. It offers to keep the run
// going for Credits, once; "No thanks" (or too few Credits) ends the run as usual.
const ContinueCard: React.FC<{ reason: 'strikes' | 'time'; credits: number; onAnswer: (accept: boolean) => void }> = ({ reason, credits, onAnswer }) => {
  const canPay = credits >= PHOENIX_DOWN.cost;
  useEffect(() => { soundService.playPowerUp(); }, []);
  const armed = useArmDelay();

  return (
    <EventFrame theme="red" kicker={`${reason === 'strikes' ? 'Struck out' : "Time's up"} · Your charm wakes up`} title={`${PHOENIX_DOWN.icon} ${PHOENIX_DOWN.name}`} label={`${PHOENIX_DOWN.name}: continue?`}>
        <p className="font-display text-3xl text-neon-yellow leading-tight">CONTINUE?</p>
        <p className="text-slate-200 leading-snug">
          Rise from the ashes: your strikes are wiped and the clock comes back with {PHOENIX_DOWN.seconds} seconds. Your score, charms and level all stay.
        </p>
        <p className="text-sm text-slate-400 leading-snug">It works once and burns up. Say no and the run ends here.</p>
        <p className={`osd-text text-lg ${canPay ? 'text-neon-yellow' : 'text-neon-red'}`}>
          YOU HAVE 🪙 {credits.toLocaleString()}{canPay ? '' : ` · YOU NEED ${PHOENIX_DOWN.cost}`}
        </p>
        {!armed && <ArmBar />}
        <ArcadeButton color="pink" className="w-full mt-1" disabled={!canPay || !armed} onClick={() => armed && onAnswer(true)}>
          {canPay ? `▶ Continue · 🪙 ${PHOENIX_DOWN.cost}` : `Not enough Credits`}
        </ArcadeButton>
        <ArcadeButton variant="text" color="slate" disabled={!armed} onClick={() => armed && onAnswer(false)}>{canPay ? 'No thanks, end the run' : 'End the run'}</ArcadeButton>
    </EventFrame>
  );
};

export default ContinueCard;
