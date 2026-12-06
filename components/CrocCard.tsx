import { EventFrame, EventChips } from './EventCard';
import React, { useEffect, useRef, useState } from 'react';
import ArcadeButton from './ArcadeButton';
import { Sec } from './Seconds';
import { soundService } from '../services/soundService';
import * as juice from '../services/juice';
import { TIME_BONUS } from '../config/gameplay';
import { crocBoardFor, type CrocPad } from '../services/rules';

/**
 * 🐊 Tick-Tock Croc, the swamp shell game (v8.24.0, the owner's pick; v7.51.0 had three plain clocks in a box).
 * Three clocks bob on lily pads at dusk while the croc's shadow circles underneath. The board was dealt when the
 * croc surfaced (`crocDeal`: usually 2 clocks and 1 croc, sometimes 2 crocs, 60% to win) and saved with the run,
 * so the pick only reveals it, and the other two pads turn over honestly afterwards. The result shows right here
 * (no second "You got" card), and Take pays it: always the full TIME_BONUS.tickTockCroc seconds.
 */
type Phase = 'pick' | 'suspense' | 'reveal' | 'others' | 'done';
const SIDES = ['left', 'middle', 'right'];

const CrocCard: React.FC<{
  board?: unknown;
  /** A save from before v8.24 only rolled win/lose; the board is built around the pick. */
  win?: boolean;
  saved?: Record<string, unknown>;
  onSave?: (key: string, value: unknown) => void;
  onDone: (picked: number) => void;
}> = ({ board: dealt, win: oldWin = false, saved, onSave, onDone }) => {
  const savedPick = typeof saved?.picked === 'number' ? (saved.picked as number) : null;
  const [picked, setPicked] = useState<number | null>(savedPick);
  // A resumed card that was already picked skips straight to the end (no replay).
  const [phase, setPhase] = useState<Phase>(savedPick === null ? 'pick' : 'done');
  const [turned, setTurned] = useState(savedPick === null ? 0 : 2);
  const pads = useRef<(HTMLButtonElement | null)[]>([]);
  const secs = TIME_BONUS.tickTockCroc;
  const board: CrocPad[] = crocBoardFor(dealt, oldWin, picked ?? 0);
  const won = picked !== null && board[picked] === 'clock';

  useEffect(() => { if (savedPick === null) soundService.playPowerUp(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (picked === null) return;
    const ts: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, f: () => void) => ts.push(setTimeout(f, ms));
    if (phase === 'suspense') {
      at(300, () => soundService.playTick());
      at(650, () => soundService.playTick());
      at(1000, () => setPhase('reveal'));
    } else if (phase === 'reveal') {
      const el = pads.current[picked];
      if (won) {
        soundService.playMilestone(); soundService.playShimmer();
        if (el) juice.hit(el, `+${secs} SEC`, 'good');
      } else {
        soundService.playPunch(); soundService.playInvalidWord();
        if (el) juice.hit(el, `−${TIME_BONUS.crocLoss}`, 'bad');
        juice.shake('small');
      }
      at(1000, () => setPhase('others'));
    } else if (phase === 'others') {
      at(0, () => { setTurned(1); soundService.playWhoosh(); });
      at(500, () => { setTurned(2); soundService.playWhoosh(); });
      at(1000, () => setPhase('done'));
    }
    return () => ts.forEach(clearTimeout);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (i: number) => {
    if (picked !== null) return;
    soundService.playTileClick(); juice.haptic(15);
    setPicked(i); onSave?.('picked', i);
    setPhase('suspense');
  };

  const others = picked === null ? [] : [0, 1, 2].filter(i => i !== picked);
  // Which other pads have turned over so far (left to right).
  const isOpen = (i: number) => picked !== null && (i === picked ? phase !== 'pick' && phase !== 'suspense' : others.indexOf(i) < turned);
  const crocsElsewhere = others.filter(i => board[i] === 'croc');
  const clocksElsewhere = others.filter(i => board[i] === 'clock');
  const summary = picked === null ? '' : won
    ? (crocsElsewhere.length === 2
      ? 'Two crocs were lurking, and you found the only clock!'
      : `The croc was hiding under the ${SIDES[crocsElsewhere[0]]} pad. You dodged it.`)
    : (crocsElsewhere.length === 1
      ? `Two crocs today! The clock was under the ${SIDES[clocksElsewhere[0]]} pad.`
      : 'Unlucky: both of the other pads had clocks.');
  const pct = Math.round(TIME_BONUS.crocWinChance * 100);

  const status = phase === 'pick' ? <span>Something's circling under the pads. <b>Pick a clock.</b> One of them might be lunch.</span>
    : phase === 'suspense' ? <span className="croc-suspense">Tick… tock…</span>
    : phase === 'reveal' ? <span>{won ? 'RIIING! The croc coughed up a clock.' : 'CHOMP! That clock was the croc.'}</span>
    : summary;

  return (
    <EventFrame theme="green" kicker="Tick-tock… tick-tock…" title={<><span aria-hidden="true">🐊</span> Tick-Tock Croc</>} label="Tick-Tock Croc: pick a clock" testId="croc-card">
      <EventChips chips={[
        { icon: '⏰', value: `+${secs} sec`, label: 'a clock', tone: 'good' },
        { icon: '🐊', value: `−${TIME_BONUS.crocLoss}`, label: 'the croc', tone: 'bad' },
        { icon: '🎲', value: `${pct}%`, label: 'to win', tone: 'info' },
      ]} />
      <div className={`arcade-board ev-grow croc-swamp croc-${phase} ${phase === 'done' || phase === 'others' || phase === 'reveal' ? (won ? 'croc-won' : 'croc-lost') : ''}`} data-testid="croc-swamp">
        <div className="croc-sky" aria-hidden="true"><span className="croc-moon" /></div>
        <div className="croc-reeds croc-reeds-l" aria-hidden="true">🌾</div>
        <div className="croc-reeds croc-reeds-r" aria-hidden="true">🌾</div>
        <div className="croc-water" aria-hidden="true">
          <span className="croc-mist" />
          {phase === 'pick' || phase === 'suspense' ? <span className="croc-lurk">🐊</span> : null}
          {[0, 1, 2, 3, 4].map(i => <i key={i} className="croc-bubble" style={{ ['--i' as string]: i, left: `${12 + i * 19}%` }} />)}
        </div>
        <div className="croc-pads">
          {[0, 1, 2].map(i => {
            const open = isOpen(i);
            const mine = picked === i;
            const what = board[i];
            const label = !open ? (picked === null ? 'PICK ME' : '') : mine ? (what === 'clock' ? `+${secs} SEC` : `−${TIME_BONUS.crocLoss}`)
              : what === 'clock' ? (won ? 'CLOCK TOO' : `MISSED +${secs}`) : (won ? 'DODGED' : 'CROC TOO');
            return (
              <button key={i} ref={el => { pads.current[i] = el; }} type="button" disabled={picked !== null}
                onClick={() => pick(i)} aria-label={open ? `${SIDES[i]} pad: ${what === 'clock' ? 'a clock' : 'the croc'}` : `Pick the ${SIDES[i]} clock`}
                className={`croc-pad ${mine ? 'is-mine' : ''} ${open ? `is-open is-${what}` : ''} ${picked !== null && !mine && !open ? 'is-waiting' : ''}`}
                style={{ ['--i' as string]: i }} data-testid="croc-pad" data-open={open ? what : undefined}>
                <span className="croc-lily" aria-hidden="true" />
                {open && what === 'croc' && <span className="croc-splash" aria-hidden="true" />}
                <span className="croc-item" aria-hidden="true">{open && what === 'croc' ? '🐊' : '⏰'}</span>
                {label && <span className={`croc-tag ${open ? (mine ? (what === 'clock' ? 'good' : 'bad') : 'ghost') : ''}`}>{label}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <p className="croc-status text-[15px] leading-snug min-h-[2.6rem] flex items-center justify-center text-center" aria-live="polite" data-testid="croc-status">{status}</p>
      {phase === 'done' && picked !== null && (
        <ArcadeButton kind={won ? 'go' : 'quiet'} size="lg" className="w-full" onClick={() => onDone(picked)} data-testid="croc-take">
          {won ? <>Take +{secs}<Sec /></> : `Take the −${TIME_BONUS.crocLoss}`}
        </ArcadeButton>
      )}
    </EventFrame>
  );
};

export default CrocCard;
