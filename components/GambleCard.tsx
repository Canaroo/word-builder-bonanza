import { hotTubIndex, wildcardIndex, MISSIONS, missionById, prizeFor } from '../services/rules';
import { Sec } from './Seconds';
import { EventFrame, EventChips } from './EventCard';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import ArcadeButton, { NamedLabel } from './ArcadeButton';
import { POWER_PLAY_VALUES as V, TIME_BONUS } from '../config/gameplay';
import { dealDoors, minesweeperPot, bankerOffer, dealGame, cardSharksPot, drawCard, cardFace, hotTubSeconds, WHAMMY_BOARD, whammySpin, whammySquareFor, PLINKO_SLOTS, PLINKO_ROWS, plinkoSlotFor, plinkoPath, plinkoPayout, blackjackHands, blackjackTotal, blackjackResult, blackjackPrize, gumpRoll, type GumpPrize, surveyBoard, surveySlotFor, surveyPayout, CENTER_SQUARES, CENTER_SQUARE_LINES, centerSquareDeal, centerSquareFill, centerSquarePay, centerSquareDoneLines, fortuneRoll, fortunePoints, FORTUNE_ANSWERS, type FortuneKind } from '../services/rules';
import { createTile, createTileBag, shuffleArray, dealNewHand } from '../services/gameUtils';
import { TILE_DISTRIBUTION } from '../constants';
import { countdownCanCall, pawnPrice } from '../services/rules';
import { dictionaryService } from '../services/dictionaryService';
import { WordPad, gateTiles } from './MiniGames';
import { timesProblem, type TimesProblem } from '../services/miniGameRules';
import { dealBoggle, traceWord, canExtend, bogglePoints } from '../services/boggle';
import type { Tile } from '../types';
import { CHARMS_LIST } from '../data/charms';
import { CHARM_SLOTS } from '../config/gameplay';
import { soundService } from '../services/soundService';
import { juice } from '../services/juice';
import { dealPond, fishX, fishBiting, HOOK_X, letterPoints, wordPay, dealRain, rainDropMs, clearFromBoard, type PondDeal, type PondFish, type RainDrop, type RainCell } from '../services/pondRain';

// The PowerPlays where the player makes the call (v7.25): pick a door, take the Banker's deal,
// keep spinning for No Whammies, or pick a Minesweeper square. The card rolls and then hands the
// result to the game, which applies it and shows the outcome card.
export interface GambleResult {
  points?: number; seconds?: number; strike?: boolean; headline: string; detail: string; tone: 'win' | 'lose' | 'neutral';
  /** v8.4.0: the card already showed its result, so no "You got" card follows it (Gump Luck). */
  shown?: boolean;
  /** Arms the PowerPlay for a later word (The Price Is Right's bid). */
  arm?: { value: unknown; description: string };
  /** Draft Day: letters that replace the lowest-value tiles in the hand. */
  draft?: string[];
  /** Lucky Charms: the charm to equip (and the one it bumps out when slots are full). */
  charm?: { id: string; replaceId?: string };
  /** WILDCARD: a free tile of this letter joins the hand. */
  tile?: string;
  /** Scrooge's Money Bin (v7.55.0): Credits caught (paid outside the run). */
  credits?: number;
  /** Gump Luck (v7.67.1): extra shuffles. */
  shuffles?: number;
  /** 🔡 Countdown (v8.7.0): the called letters become the whole hand. */
  hand?: string[];
  /** 💰 Pawn Stars (v8.7.0): ids of the tiles sold out of the hand. */
  sell?: string[];
}

// A gamble card's board is saved with the run (v7.28.9). Without it, quitting and resuming brought
// the card back fresh: a free reroll of Card Sharks' first card, Deal or No Deal's cases, Draft
// Day's packs. Each piece of state lives in the open pop-up's data, so the auto-save keeps it.
const GambleSave = createContext<{ saved?: Record<string, unknown>; save?: (key: string, value: unknown) => void }>({});
function useSaved<T>(key: string, init: T | (() => T)): [T, (value: T) => void] {
  const { saved, save } = useContext(GambleSave);
  const restored = !!saved && key in saved;
  const [value, setValue] = useState<T>(() => (restored ? (saved![key] as T) : typeof init === 'function' ? (init as () => T)() : init));
  // The opening deal (cards, cases, the mine) is saved right away, so a resume can't redraw it.
  useEffect(() => { if (!restored) save?.(key, value); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [value, (next: T) => { setValue(next); save?.(key, next); }];
}

// The small line above a card's icon. Gambles say TAKE A CHANCE; skill cards can have their own (v7.79.1).
const FRAME_KICKER: Record<string, string> = { centerSquare: 'HOLLYWOOD SQUARES', minuteToWinIt: 'BEAT THE CLOCK · POWERPLAY', boggleBlitz: 'WORD GAME · POWERPLAY' };
const Frame: React.FC<{ icon: string; name: string; kicker?: string; children: React.ReactNode }> = ({ icon, name, kicker = 'TAKE A CHANCE', children }) => (
  // v7.106.0 (the owner's design): every gamble card sits in the event-card frame; the game is the centrepiece.
  // Pink frame = a gamble; Hollywood Squares (a skill card) is gold.
  <EventFrame theme={kicker === 'TAKE A CHANCE' ? 'pink' : 'gold'} kicker={kicker === 'TAKE A CHANCE' ? 'Take a chance · PowerPlay' : kicker}
    title={<><span aria-hidden="true">{icon} </span>{name}</>} label={name}>
    {children}
  </EventFrame>
);

// --- v8.15.0: one template for every gamble card (the owner's go-ahead on the UI review) ----------------------
// Top to bottom: chips for the numbers, one parchment line for what to do, then the picture the game plays on
// (a Stage that fills the card's spare height), a pot plaque, and the buttons. Each Stage has its own scene in
// index.css (`.gb-<scene>`): a studio with curtains, a turf field, felt, a vault, a chalkboard...
type Chip = { icon: string; value: string; label: string; tone?: 'good' | 'bad' | 'info' };
const Rules: React.FC<{ chips?: Chip[]; children?: React.ReactNode; testId?: string }> = ({ chips, children, testId }) => (
  <>
    {chips && <EventChips chips={chips} />}
    {children && <p className="gb-rule parchment-panel" data-testid={testId}>{children}</p>}
  </>
);
const Stage: React.FC<{ scene: string; testId?: string; className?: string; children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>> = ({ scene, testId, className = '', children, ...rest }) => (
  <div {...rest} className={`arcade-board ev-grow gb-stage gb-${scene} ${className}`} data-testid={testId ?? `${scene}-stage`}>{children}</div>
);
/** The pot on a dark plaque, sitting on the stage's floor. */
const Pot: React.FC<{ label?: string; value: React.ReactNode; tone?: 'good' | 'bad' }> = ({ label = 'POT', value, tone }) => (
  <div className={`gb-pot ${tone ? `gb-pot-${tone}` : ''}`} aria-live="polite"><span>{label}</span><b>{value}</b></div>
);
/** One line under the stage: what's happening or what to do next. */
const Status: React.FC<{ children: React.ReactNode; tone?: 'good' | 'bad' }> = ({ children, tone }) => (
  <p className={`gb-status osd-text ${tone === 'good' ? 'text-[#8fe0a5]' : tone === 'bad' ? 'text-[#ff9a8a]' : 'text-[#e8c98a]'}`} aria-live="polite">{children}</p>
);

/**
 * Let's Make a Deal (v7.68.0, the owner's design): one row of doors, 4 prizes and 1 Zonk, dealt once
 * and saved. Open a door: a prize stays open and joins the pot, then bank or open another. The
 * Zonk wipes the pot. Find all 4 prizes for a bonus. When it's over, every door turns over.
 */
const Doors: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [doors] = useSaved('board', () => dealDoors());
  const [opened, setOpened] = useSaved<number[]>('opened', []);
  const [banked, setBanked] = useSaved<boolean>('banked', false);
  const zonkAt = doors.indexOf(0);
  const zonked = opened.includes(zonkAt);
  const found = opened.filter(i => doors[i] > 0);
  const pot = found.reduce((t, i) => t + doors[i], 0); // before a Zonk
  const prizesLeft = doors.filter((d, i) => d > 0 && !opened.includes(i)).length;
  const swept = !zonked && prizesLeft === 0;
  const over = zonked || swept || banked;
  const lastOpened = opened.length ? opened[opened.length - 1] : -1;
  const open = (i: number) => {
    if (over || opened.includes(i)) return;
    if (doors[i] === 0) { soundService.playInvalidWord(); try { navigator.vibrate?.([60, 30, 60]); } catch { /* */ } }
    else { soundService.playTileClick(); try { navigator.vibrate?.(12); } catch { /* */ } }
    setOpened([...opened, i]);
  };
  const total = swept ? pot + V.doorSweepBonus : pot;
  const finish = () => {
    if (zonked) onResolve({ points: 0, headline: `DOOR ${zonkAt + 1}: ZONK!`, detail: pot ? `The Zonk took your pot of ${pot} points.` : 'The Zonk was behind your first door. Nothing won this time.', tone: 'lose' });
    else if (swept) onResolve({ points: total, headline: `ALL 4 PRIZES! +${total}`, detail: `You opened every prize door (${pot}) and dodged the Zonk: +${V.doorSweepBonus} more.`, tone: 'win' });
    else onResolve({ points: pot, headline: `BANKED: +${pot}`, detail: `You opened ${found.length} ${found.length === 1 ? 'door' : 'doors'} and walked away. The Zonk was behind door ${zonkAt + 1}.`, tone: 'win' });
  };
  return (
    <>
      <Rules chips={[
        { icon: '💰', value: `+${V.doorPrizes[0]}–${V.doorPrizes[V.doorPrizes.length - 1]}`, label: `${V.doorPrizes.length} prizes`, tone: 'good' },
        { icon: '🐐', value: '0', label: 'the Zonk', tone: 'bad' },
        { icon: '🎉', value: `+${V.doorSweepBonus}`, label: 'find all 4', tone: 'good' },
      ]}>Open doors one at a time. Walk away whenever you like; the Zonk wipes your pot.</Rules>
      <Stage scene="doors">
      <div className="gb-curtain" aria-hidden="true" />
      <div className="grid grid-cols-5 gap-1.5 w-full px-2 relative flex-1 max-h-[15rem] mb-2" style={{ perspective: '600px' }}>
        {doors.map((d, i) => {
          const isOpen = opened.includes(i);
          const turned = !isOpen && over; // turned over at the end: what you passed up
          const zonk = d === 0;
          return (
            <button key={i} type="button" data-testid="deal-door" disabled={isOpen || over} onClick={() => open(i)}
              aria-label={isOpen || turned ? `Door ${i + 1}: ${zonk ? 'Zonk' : `+${d}`}${turned ? ' (not opened)' : ''}` : `Door ${i + 1}`}
              className={`gb-door flex flex-col items-center justify-center select-none transition-transform active:scale-95 ${
                isOpen ? `is-open ${zonk ? 'is-zonk' : 'is-prize'} ${i === lastOpened ? 'door-swing' : ''}`
                : turned ? `is-turned ${zonk ? 'is-zonk' : ''}` : 'is-shut'}`}>
              {isOpen || turned ? (
                <>
                  <span className="text-2xl leading-none" aria-hidden="true">{zonk ? '🐐' : '💰'}</span>
                  <span className={`font-display text-sm leading-tight mt-1 ${zonk ? 'text-[#ff9a8a]' : 'text-white'}`}>{zonk ? 'ZONK' : `+${d}`}</span>
                  {turned && <span className="osd-text text-[0.65rem] leading-none text-slate-300 mt-0.5">{zonk ? 'DODGED' : 'MISSED'}</span>}
                </>
              ) : (
                <>
                  <span className="gb-door-knob" aria-hidden="true" />
                  <span className="gb-door-num font-display leading-none">{i + 1}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
      <Pot value={zonked ? '0' : swept ? `${pot} +${V.doorSweepBonus}` : pot} tone={zonked ? 'bad' : undefined} />
      </Stage>
      <Status tone={zonked ? 'bad' : swept ? 'good' : undefined}>
        {zonked ? `🐐 ZONK! THE GOAT ATE YOUR POT` : swept ? '🎉 YOU CLEANED OUT THE SHOWROOM!' : banked ? 'HERE\'S WHAT WAS BEHIND THE OTHER DOORS'
          : opened.length === 0 ? 'PICK A DOOR' : `${prizesLeft} ${prizesLeft === 1 ? 'PRIZE' : 'PRIZES'} AND 1 ZONK LEFT: ODDS ${prizesLeft} IN ${prizesLeft + 1}`}
      </Status>
      {over ? (
        <ArcadeButton kind={zonked ? 'quiet' : 'go'} className="w-full" onClick={finish}>{zonked ? 'Continue' : `Take the ${total}`}</ArcadeButton>
      ) : pot > 0 ? (
        <ArcadeButton kind="go" className="w-full" onClick={() => { soundService.playTileClick(); setBanked(true); }}>Take the {pot} and walk away</ArcadeButton>
      ) : null}
    </>
  );
};

/** Deal or No Deal: open cases round by round; each round the Banker makes an offer. */
const Deal: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [game] = useSaved('game', () => dealGame());
  const [round, setRound] = useSaved('round', 0);
  const opened = game.others.slice(0, V.dealOpenPerRound.slice(0, round + 1).reduce((a, b) => a + b, 0));
  const left = game.others.slice(opened.length);
  const offer = bankerOffer([game.mine, ...left], round);
  const lastRound = round >= V.dealOpenPerRound.length - 1;
  // Taking the deal opens your case (v7.28.7), so you see whether the Banker beat it.
  const [dealt, setDealt] = useSaved<number | null>('dealt', null);
  const verdict = (taken: number) => taken > game.mine ? `You beat your case by ${taken - game.mine}. Good deal!` : taken === game.mine ? 'Dead even with your case.' : `You left ${game.mine - taken} on the table.`;
  const take = (taken: number) => onResolve({
    points: taken, headline: `DEAL! +${taken} POINTS`,
    detail: `Your case held ${game.mine}. ${verdict(taken)}`,
    tone: taken >= game.mine ? 'win' : 'neutral',
  });
  const deal = () => { soundService.playTileClick(); setDealt(offer); };
  const noDeal = () => {
    if (!lastRound) { soundService.playTileClick(); setRound(round + 1); return; }
    onResolve({ points: game.mine, headline: `YOUR CASE: +${game.mine} POINTS`, detail: game.mine >= offer ? `No deal paid off! The Banker's last offer was ${offer}.` : `The Banker's last offer was ${offer}. Ouch.`, tone: game.mine >= offer ? 'win' : 'lose' });
  };
  if (dealt !== null) {
    const good = dealt >= game.mine;
    return (
      <>
        <Stage scene="deal">
          <p className="osd-text text-lg text-[#e8c98a]">YOUR CASE HELD...</p>
          <div className={`gb-case gb-case-big level-stage-in ${good ? 'is-good' : 'is-bad'}`} aria-label={`Your case: ${game.mine}`}>
            <span className="gb-case-handle" aria-hidden="true" /><b>{game.mine}</b>
          </div>
          <Pot label="DEAL" value={dealt} tone="good" />
        </Stage>
        <Status tone={good ? 'good' : 'bad'}>You took the Banker's {dealt}. {verdict(dealt)}</Status>
        <ArcadeButton kind="go" className="w-full" onClick={() => take(dealt)}>Take the {dealt}</ArcadeButton>
      </>
    );
  }
  return (
    <>
      <Rules chips={[
        { icon: '💼', value: `0–${V.dealCases[V.dealCases.length - 1]}`, label: 'your case', tone: 'info' },
        { icon: '☎️', value: `${V.dealOpenPerRound.length}`, label: 'offers', tone: 'info' },
      ]}>Take the Banker's offer, or say no deal and open more cases. Crossed-out amounts are gone.</Rules>
      <Stage scene="deal">
        <p className="osd-text text-lg text-[#e8c98a] leading-none">ROUND {round + 1} OF {V.dealOpenPerRound.length}</p>
        <div className="gb-case-board" aria-label="Cases">
          {V.dealCases.map(v => {
            const gone = opened.includes(v);
            return <span key={v} className={`gb-amount ${gone ? 'is-gone' : ''}`}>{v}</span>;
          })}
        </div>
        <div className="gb-case" aria-label="Your case, still closed"><span className="gb-case-handle" aria-hidden="true" /><b>?</b></div>
        <Pot label="☎️ OFFER" value={`+${offer}`} />
      </Stage>
      <div className="grid grid-cols-2 gap-2 w-full">
        <ArcadeButton kind="go" onClick={deal}>Deal</ArcadeButton>
        <ArcadeButton kind="risk" onClick={noDeal}>{lastRound ? 'Open my case' : 'No deal'}</ArcadeButton>
      </div>
    </>
  );
};

/**
 * No Whammies! (v7.39.1): a Press Your Luck board. A light races around 12 squares; hit STOP and it
 * slows onto a square: cash for the pot, or a Whammy that wipes it. Bank any time. The result is
 * rolled the moment you hit STOP (luck, not timing) and saved, so a quit mid-spin can't reroll it.
 */
const RING = [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [3, 3], [3, 2], [3, 1], [3, 0], [2, 0], [1, 0]]; // row, col of each board square
const Whammies: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [pot, setPot] = useSaved('pot', 0);
  const [spins, setSpins] = useSaved('spins', 0);
  // A STOP that's been rolled but not shown yet (saved, so a resume lands it instead of rerolling).
  const [pending, setPending] = useSaved<{ result: number | 'whammy'; square: number } | null>('pending', null);
  // Banking spins the board once more for show: what the next spin would have been.
  const [stopped, setStopped] = useSaved<{ amount: number; spun: number; next: number | 'whammy'; square: number } | null>('stopped', null);
  const [light, setLight] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'racing' | 'slowing'>(pending ? 'slowing' : 'idle');
  const lightRef = useRef(0);
  const settled = useRef(false);

  // Racing: the light jumps around the board until STOP.
  useEffect(() => {
    if (phase !== 'racing') return;
    const t = setInterval(() => { lightRef.current = Math.floor(Math.random() * RING.length); setLight(lightRef.current); soundService.playTileClick(); }, 90);
    return () => clearInterval(t);
  }, [phase]);

  const nextSpinText = (next: number | 'whammy') => (next === 'whammy' ? 'The next spin was a WHAMMY. Good call!' : `The next spin would have added +${next}.`);
  const bank = (amount: number, spun: number, next?: number | 'whammy') =>
    onResolve({ points: amount, headline: `BANKED: +${amount} POINTS`, detail: `You stopped after ${spun} ${spun === 1 ? 'spin' : 'spins'} with no Whammy.${next !== undefined ? ` ${nextSpinText(next)}` : ''}`, tone: 'win' });

  // Slowing: hop around a couple of laps with growing gaps and land on the rolled square.
  const land = (target: number, done: () => void) => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { lightRef.current = target; setLight(target); done(); return; }
    const hops = RING.length + ((target - lightRef.current + RING.length) % RING.length);
    let at = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i <= hops; i++) {
      at += 55 + (i / hops) ** 2 * 320;
      timers.push(setTimeout(() => { lightRef.current = (lightRef.current + 1) % RING.length; setLight(lightRef.current); soundService.playTileClick(); if (i === hops) done(); }, at));
    }
    return () => timers.forEach(clearTimeout);
  };
  useEffect(() => {
    if (phase !== 'slowing' || !pending || settled.current) return;
    return land(pending.square, () => {
      settled.current = true;
      const spun = spins + 1;
      if (pending.result === 'whammy') {
        try { navigator.vibrate?.(120); } catch { /* not supported */ }
        setTimeout(() => onResolve({ points: 0, headline: 'WHAMMY!', detail: pot ? `A Whammy on spin ${spun} wiped your pot of ${pot} points.` : 'A Whammy on the very first spin. No pot to lose, but no prize either.', tone: 'lose' }), 900);
        return;
      }
      const next = pot + pending.result;
      try { navigator.vibrate?.([15, 25, 15]); } catch { /* not supported */ }
      if (spun >= V.whammySpins) { setTimeout(() => bank(next, spun), 700); return; }
      setPot(next); setSpins(spun); setPending(null); setPhase('idle'); settled.current = false;
    });
  }, [phase, pending]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => { if (phase === 'idle' && !stopped) { soundService.playPowerUp(); setPhase('racing'); } };
  const stop = () => {
    if (phase !== 'racing') return;
    const result = whammySpin(Math.random(), Math.random());
    setPending({ result, square: whammySquareFor(result) });
    setPhase('slowing');
  };
  const bankNow = () => {
    soundService.playTileClick();
    const next = whammySpin(Math.random(), Math.random());
    const square = whammySquareFor(next);
    setStopped({ amount: pot, spun: spins, next, square });
    land(square, () => {});
  };

  const lit = stopped ? stopped.square : light;
  const landedWhammy = pending?.result === 'whammy' && settled.current;
  return (
    <>
      <Rules chips={[
        { icon: '💵', value: `${Math.min(...WHAMMY_BOARD.filter((v): v is number => v !== 'whammy'))}–${Math.max(...WHAMMY_BOARD.filter((v): v is number => v !== 'whammy'))}`, label: 'a square', tone: 'good' },
        { icon: '👺', value: '0', label: 'a whammy', tone: 'bad' },
        { icon: '🎰', value: `${V.whammySpins}`, label: 'spins', tone: 'info' },
      ]} />
      <Stage scene="whammy">
      <div className="relative grid grid-cols-4 gap-1.5 w-full max-w-[19rem]">
        {RING.map(([r, c], i) => {
          const v = WHAMMY_BOARD[i];
          const on = lit === i && (phase !== 'idle' || !!stopped);
          return (
            <div key={i} style={{ gridRow: r + 1, gridColumn: c + 1 }}
              className={`gb-wsq aspect-square rounded-lg grid place-items-center font-display leading-none transition-all duration-75 ${v === 'whammy' ? 'is-whammy' : ''} ${on ? 'is-on scale-110' : ''}`}
              aria-label={v === 'whammy' ? 'Whammy square' : `${v} square`}>
              {v === 'whammy' ? <span className="text-2xl">👺</span> : <span className="text-lg">{v}</span>}
            </div>
          );
        })}
        {/* The middle of the board: the pot */}
        <div className="gb-wpot col-start-2 col-span-2 row-start-2 row-span-2 rounded-xl grid place-items-center text-center px-1">
          <div>
            <p className="osd-text text-sm text-slate-300 leading-none">{landedWhammy ? 'WHAMMY!' : 'POT'}</p>
            <p className={`font-display text-3xl leading-none ${landedWhammy ? 'text-[#ff9a8a]' : 'text-[#ffe2a0]'}`} aria-live="polite">{landedWhammy ? '👺' : stopped ? stopped.amount : pot}</p>
            <p className="osd-text text-sm text-slate-300 leading-none mt-1">SPIN {Math.min(spins + 1, V.whammySpins)}/{V.whammySpins}</p>
          </div>
        </div>
      </div>
      </Stage>
      {stopped ? (
        <>
          <Status>{nextSpinText(stopped.next)}</Status>
          <ArcadeButton kind="go" className="w-full" onClick={() => bank(stopped.amount, stopped.spun, stopped.next)}>Take the {stopped.amount}</ArcadeButton>
        </>
      ) : phase === 'racing' ? (
        <ArcadeButton kind="risk" size="lg" className="w-full" onClick={stop}>🛑 STOP!</ArcadeButton>
      ) : phase === 'idle' ? (
        <>
          <Status>BIG BUCKS, NO WHAMMIES! {V.whammySpins - spins} {V.whammySpins - spins === 1 ? 'SPIN' : 'SPINS'} LEFT</Status>
          <ArcadeButton kind="main" className="w-full" onClick={start}>{spins === 0 ? '🎰 Spin the board!' : '🎰 Spin again'}</ArcadeButton>
          {spins > 0 && <ArcadeButton kind="go" className="w-full" onClick={bankNow}>Stop and bank {pot}</ArcadeButton>}
        </>
      ) : <Status>NO WHAMMIES, NO WHAMMIES…</Status>}
    </>
  );
};

/** Minesweeper: keep picking squares to grow the pot; the mine wipes it. Bank any time. After a
 * bank the board reveals where the mine was (and the odds the next pick had) before paying out. */
const Mines: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [mine] = useSaved('mine', () => Math.floor(Math.random() * V.minesweeperSquares));
  const [cleared, setCleared] = useSaved<number[]>('cleared', []);
  const [banked, setBanked] = useSaved<{ amount: number; picks: number } | null>('banked', null);
  const pot = minesweeperPot(cleared.length);
  const nextStep = V.minesweeperLadder[cleared.length] ?? 0;
  const boardCleared = (picks: number) => picks === V.minesweeperSquares - 1;
  // Squares still covered when the player banked, the mine among them.
  const leftWhenBanked = V.minesweeperSquares - (banked?.picks ?? 0);
  const take = () => {
    if (!banked) return;
    const { amount, picks } = banked;
    onResolve({
      points: amount, tone: 'win',
      headline: boardCleared(picks) ? `BOARD CLEARED! +${amount}` : `BANKED: +${amount} POINTS`,
      detail: boardCleared(picks)
        ? `You cleared all ${picks} safe squares. The mine was under square ${mine + 1}.`
        : `You cleared ${picks} ${picks === 1 ? 'square' : 'squares'}. The mine was under square ${mine + 1}: your next pick had a 1 in ${leftWhenBanked} chance of hitting it.`,
    });
  };
  const bank = (amount: number, picks: number) => { soundService.playTileClick(); setBanked({ amount, picks }); };
  const pick = (i: number) => {
    if (banked || cleared.includes(i)) return;
    if (i === mine) {
      onResolve({ points: 0, headline: 'BOOM! POT WIPED', detail: `Square ${i + 1} was the mine. Your pot of ${pot} points went up in smoke.`, tone: 'lose' });
      return;
    }
    const now = [...cleared, i];
    soundService.playTileClick();
    setCleared(now);
    if (boardCleared(now.length)) setBanked({ amount: minesweeperPot(now.length), picks: now.length });
  };
  return (
    <>
      <Rules chips={[
        { icon: '🌱', value: `+${V.minesweeperLadder[0]}`, label: '1st square', tone: 'good' },
        { icon: '⬆', value: `+${nextStep || 0}`, label: 'next square', tone: 'good' },
        { icon: '💣', value: '0', label: 'the mine', tone: 'bad' },
      ]}>One square hides a mine. Dig as many as you dare, then bank.</Rules>
      <Stage scene="mines">
      <div className="grid grid-cols-3 gap-2 w-[min(15rem,80%)]">
        {Array.from({ length: V.minesweeperSquares }, (_, i) => {
          const safe = cleared.includes(i);
          const isMine = !!banked && i === mine;
          const unpicked = !!banked && !safe && !isMine; // safe squares the player never opened
          const look = isMine ? 'is-mine text-3xl animate-pulse' : safe ? 'is-safe' : unpicked ? 'is-unpicked' : 'is-covered';
          return (
            <button key={i} type="button" onClick={() => pick(i)} disabled={safe || !!banked}
              className={`gb-turf aspect-square ${look}`}
              aria-label={isMine ? `Square ${i + 1}, the mine` : safe ? `Square ${i + 1}, safe` : unpicked ? `Square ${i + 1}, was safe` : `Square ${i + 1}`}>
              {isMine ? '💣' : safe ? '🌼' : unpicked ? '·' : ''}
            </button>
          );
        })}
      </div>
      <Pot label={banked ? 'BANKED' : 'POT'} value={banked ? banked.amount : pot} />
      </Stage>
      {banked && <Status>{boardCleared(banked.picks)
        ? <>EVERY SAFE SQUARE CLEARED! THE MINE WAS UNDER SQUARE {mine + 1}</>
        : <>THE MINE WAS UNDER SQUARE {mine + 1}: YOUR NEXT PICK HAD A 1 IN {leftWhenBanked} CHANCE</>}</Status>}
      {banked
        ? <ArcadeButton kind="go" className="w-full" onClick={take}>Take the {banked.amount}</ArcadeButton>
        : cleared.length > 0 ? <ArcadeButton kind="go" className="w-full" onClick={() => bank(pot, cleared.length)}>Stop and bank {pot}</ArcadeButton>
        : <Status>TAP A SQUARE TO DIG</Status>}
    </>
  );
};

/** The Price Is Right (v7.28): bid on the next word's score. The bid settles on that word. */
const PriceIsRight: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => (
  <>
    <Rules>Bid on your next word: it will score at least… Long words, multiplier tiles and charms all add up; a typical word scores 15 to 40.</Rules>
    <Stage scene="price">
    <div className="grid grid-cols-2 gap-2 w-full">
      {V.priceIsRightBids.map(({ bid, prize, miss }) => (
        <button key={bid} type="button" aria-label={`Bid ${bid} or more: win ${prize}, miss and lose ${miss}`}
          onClick={() => onResolve({ headline: `BID: ${bid}+ POINTS`, detail: `If your next word scores ${bid} or more, you win +${prize}. If not, you lose ${miss}.`, tone: 'neutral', arm: { value: { bid, prize, miss }, description: `Bid ${bid}+: if your next word scores ${bid} or more, win +${prize}. Miss and lose ${miss}.` } })}
          className="gb-tag py-3">
          <span className="block font-display text-3xl leading-none">{bid}+</span>
          <span className="block osd-text text-lg text-[#1f6b3a] leading-none mt-1">WIN +{prize}</span>
          <span className="block osd-text text-base text-[#9b2a20] leading-none mt-1">MISS −{miss}</span>
        </button>
      ))}
    </div>
    </Stage>
    <Status>TAP A PRICE TAG TO BID</Status>
  </>
);

/**
 * Psychic Friends Network (v7.54.0): call your next word's length. The call settles on that word;
 * prizes follow how often a hand can spell each length (POWER_PLAY_VALUES.psychicCalls).
 */
const PsychicCall: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => (
  <>
    <Rules>"I'm seeing… a word." Call how many letters your next word will have. A wrong call costs nothing; long words pay more.</Rules>
    <Stage scene="psychic">
    <div className="gb-crystal" aria-hidden="true" />
    <div className="grid grid-cols-2 gap-2 w-full relative">
      {V.psychicCalls.map(({ letters, prize, orMore }) => {
        const label = `${letters}${orMore ? '+' : ''}`;
        return (
          <button key={letters} type="button" aria-label={`Call ${label} letters: win ${prize}`}
            onClick={() => onResolve({ headline: `YOU CALLED ${label} LETTERS`, detail: `If your next word has ${orMore ? `${letters} or more` : `exactly ${letters}`} letters, you win +${prize}. A wrong call costs nothing.`, tone: 'neutral', arm: { value: { letters, prize, orMore: !!orMore }, description: `Called ${label} letters: if your next word has ${orMore ? `${letters} or more` : `exactly ${letters}`}, win +${prize}.` } })}
            className={`gb-tarot py-3 ${orMore ? 'col-span-2' : ''}`}>
            <span className="block font-display text-3xl text-white leading-none">{label} <span className="text-lg">LETTERS</span></span>
            <span className="block osd-text text-lg text-[#8fe0a5] leading-none mt-1">WIN +{prize}</span>
          </button>
        );
      })}
    </div>
    </Stage>
  </>
);

/** Draft Day (v7.28): three face-up packs; the pick replaces the lowest-value tiles in the hand. */
const DraftDay: React.FC<{ onResolve: (r: GambleResult) => void; hand?: (Tile | null)[] }> = ({ onResolve, hand }) => {
  const [packs] = useSaved('packs', () => {
    const letters = shuffleArray(createTileBag()).slice(0, V.draftDayPacks * V.draftDayTiles);
    return Array.from({ length: V.draftDayPacks }, (_, i) => letters.slice(i * V.draftDayTiles, (i + 1) * V.draftDayTiles));
  });
  const lowest = (hand ?? []).filter((t): t is Tile => t !== null).sort((a, b) => (a.tempPoints ?? a.points) - (b.tempPoints ?? b.points)).slice(0, V.draftDayTiles);
  return (
    <>
      <Rules>Pick a pack. Its {V.draftDayTiles} tiles replace {lowest.length ? <strong>{lowest.map(t => t.letter).join(', ')}</strong> : `your ${V.draftDayTiles} lowest tiles`}.</Rules>
      <Stage scene="draft">
      <div className="flex flex-col gap-2 w-full relative">
        {packs.map((pack, i) => (
          <button key={i} type="button" aria-label={`Pack ${i + 1}: ${pack.join(', ')}`}
            onClick={() => onResolve({ headline: `DRAFTED: ${pack.join(' ')}`, detail: `${pack.join(', ')} ${lowest.length ? `replace ${lowest.map(t => t.letter).join(', ')}` : 'join your hand'}.`, tone: 'neutral', draft: pack })}
            className="gb-pack flex items-center justify-center gap-2 py-2">
            <span className="gb-pack-label font-display text-sm w-16 leading-none">PACK {i + 1}</span>
            {pack.map((l, k) => (
              <span key={k} className="relative w-10 h-10 rounded-md bg-[#f6e7c1] text-crt-900 font-tile font-extrabold text-2xl leading-10 tile-3d">
                {l}<span className="absolute bottom-0 right-0.5 font-osd text-xs leading-none">{createTile(l).points}</span>
              </span>
            ))}
          </button>
        ))}
      </div>
      </Stage>
      <Status>TAP A PACK TO DRAFT IT</Status>
    </>
  );
};

/** Card Sharks (v7.28): higher or lower, push your luck. A tie is a free pass. After a bank the
 * next card turns over, so the player sees whether their next call would have been right. */
const CardSharks: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const steps = V.cardSharksLadder.length;
  const [card, setCard] = useSaved('card', () => drawCard());
  const [right, setRight] = useSaved('right', 0);
  const [last, setLast] = useSaved<string | null>('last', null);
  const [banked, setBanked] = useSaved<{ amount: number; calls: number; next: number } | null>('banked', null);
  const pot = cardSharksPot(right);
  const verdict = (next: number) =>
    next === card ? `a tie: a free pass either way` : `${next > card ? 'HIGHER' : 'LOWER'} would have been right`;
  const pay = (amount: number, calls: number, next?: number) => onResolve({
    points: amount, tone: 'win',
    headline: calls >= steps ? `RAN THE BOARD! +${amount}` : `BANKED: +${amount} POINTS`,
    detail: `You made ${calls} right ${calls === 1 ? 'call' : 'calls'}.${next !== undefined ? ` The next card was ${cardFace(next)}: ${verdict(next)}.` : ''}`,
  });
  const bank = () => { soundService.playTileClick(); setBanked({ amount: pot, calls: right, next: drawCard() }); };
  const call = (higher: boolean) => {
    if (banked) return;
    const next = drawCard();
    if (next === card) { soundService.playTileClick(); setLast(`${cardFace(next)}: a tie. Free pass!`); setCard(next); return; }
    if ((next > card) !== higher) {
      onResolve({ points: 0, headline: `${cardFace(next)}! WRONG CALL`, detail: `You called ${higher ? 'higher' : 'lower'} than ${cardFace(card)}. ${pot ? `Your pot of ${pot} is gone.` : 'Nothing won this time.'}`, tone: 'lose' });
      return;
    }
    const now = right + 1;
    if (now >= steps) { pay(cardSharksPot(now), now); return; }
    soundService.playTileClick();
    setLast(`${cardFace(next)}: right!`); setRight(now); setCard(next);
  };
  const cardClass = 'gb-playcard';
  const ladder = (
    <ol className="gb-ladder" aria-label={`Ladder: ${right} of ${steps}`}>
      {V.cardSharksLadder.map((_, i) => <li key={i} className={i + 1 === right ? 'is-on' : i < right ? 'is-past' : ''}>+{cardSharksPot(i + 1)}</li>).reverse()}
    </ol>
  );
  const rules = <Rules chips={[
    { icon: '✅', value: `+${cardSharksPot(1)}`, label: '1st right call', tone: 'good' },
    { icon: '🏆', value: `+${cardSharksPot(steps)}`, label: `${steps} in a row`, tone: 'good' },
    { icon: '❌', value: '0', label: 'wrong call', tone: 'bad' },
  ]} />;
  if (banked) {
    const tie = banked.next === card;
    return (
      <>
        {rules}
        <Stage scene="felt">
          {ladder}
          <div className="flex items-center gap-3">
            <div className={cardClass} aria-label={`Your card: ${cardFace(card)}`}><i aria-hidden="true">♥</i>{cardFace(card)}</div>
            <span className="osd-text text-xl text-[#e8c98a]" aria-hidden="true">→</span>
            <div className={`${cardClass} is-next level-stage-in`} aria-label={`Next card: ${cardFace(banked.next)}`}><i aria-hidden="true">♠</i>{cardFace(banked.next)}</div>
          </div>
          <Pot label="BANKED" value={banked.amount} tone="good" />
        </Stage>
        <Status>THE NEXT CARD WAS {cardFace(banked.next)}: {tie ? 'A TIE, A FREE PASS EITHER WAY' : `${banked.next > card ? 'HIGHER' : 'LOWER'} WOULD HAVE BEEN RIGHT`}</Status>
        <ArcadeButton kind="go" className="w-full" onClick={() => pay(banked.amount, banked.calls, banked.next)}>Take the {banked.amount}</ArcadeButton>
      </>
    );
  }
  return (
    <>
      {rules}
      <Stage scene="felt">
        {ladder}
        <div className="flex items-center gap-3">
          <div className={cardClass} aria-label={`Card: ${cardFace(card)}`}><i aria-hidden="true">♥</i>{cardFace(card)}</div>
          <div className={`${cardClass} is-back`} aria-hidden="true" />
        </div>
        <Pot value={pot} />
      </Stage>
      <Status tone={last ? 'good' : undefined}>{last ? last.toUpperCase() : `HIGHER OR LOWER THAN ${cardFace(card)}? NEXT RIGHT CALL: ${cardSharksPot(right + 1)}`}</Status>
      <div className="grid grid-cols-2 gap-2 w-full">
        <ArcadeButton kind="choice" onClick={() => call(true)}>▲ Higher</ArcadeButton>
        <ArcadeButton kind="choice" onClick={() => call(false)}>▼ Lower</ArcadeButton>
      </div>
      {right > 0 && <ArcadeButton kind="go" className="w-full" onClick={bank}>Stop and bank {pot}</ArcadeButton>}
    </>
  );
};

/**
 * Plinko (v7.36.3): slide the chip along the top, drop it, and watch it bounce down the pegs into a
 * slot. The prize is rolled from the same table as before (POWER_PLAY_VALUES.plinko) the moment the
 * chip drops, and saved, so quitting mid-fall replays the same drop; the path is drawn to land there.
 * Each peg clicks and gives a short buzz on phones that support it.
 */
const PLINKO_COL = 36;                       // slot width in the drawing
const PLINKO_TOP = 34;                       // chip's resting line
const PLINKO_ROW_GAP = 27;
const PLINKO_SLOT_Y = PLINKO_TOP + 14 + PLINKO_ROWS * PLINKO_ROW_GAP;
const PLINKO_H = PLINKO_SLOT_Y + 46;
const PLINKO_W = PLINKO_SLOTS.length * PLINKO_COL;
const PLINKO_STEP_MS = 230;
const plinkoX = (col: number) => (col + 0.5) * PLINKO_COL;
const plinkoRowY = (r: number) => PLINKO_TOP + 14 + r * PLINKO_ROW_GAP;
const JACKPOT = Math.max(...PLINKO_SLOTS);

const Plinko: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const last = PLINKO_SLOTS.length - 1;
  const [pos, setPos] = useState(last / 2);
  const [drop, setDrop] = useSaved<{ points: number; slot: number; path: number[] } | null>('drop', null);
  const [landed, setLanded] = useSaved('landed', false);
  const [chip, setChip] = useState<{ x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // The fall: one hop per peg row, a click and a buzz on each peg.
  useEffect(() => {
    if (!drop || landed) return;
    if (reduceMotion) { setLanded(true); return; }
    let raf = 0;
    const t0 = performance.now();
    let lastRow = -1;
    const total = drop.path.length - 1;
    const tick = (now: number) => {
      const t = (now - t0) / PLINKO_STEP_MS;
      const r = Math.min(total, Math.floor(t));
      const f = Math.min(1, t - r);
      if (r !== lastRow) {
        lastRow = r;
        if (r > 0 && r <= total) {
          soundService.playTileClick();
          try { navigator.vibrate?.(r === total ? 25 : 8); } catch { /* not supported */ }
        }
      }
      if (r >= total) { setChip({ x: plinkoX(drop.path[total]), y: PLINKO_SLOT_Y + 14 }); setLanded(true); return; }
      const from = drop.path[r], to = drop.path[r + 1];
      const yFrom = r === 0 ? PLINKO_TOP : plinkoRowY(r - 1) - 9;
      const yTo = r + 1 === total ? PLINKO_SLOT_Y + 14 : plinkoRowY(r) - 9;
      // Falls with gravity (ease-in), with a little hop off the peg it just hit.
      const ease = f * f;
      const hop = r === 0 ? 0 : Math.sin(f * Math.PI) * 7;
      setChip({ x: plinkoX(from + (to - from) * f), y: yFrom + (yTo - yFrom) * ease - hop });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [drop, landed]); // eslint-disable-line react-hooks/exhaustive-deps

  const aimAt = (clientX: number) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || drop) return;
    // v8.15.0: the board fills the stage, so the drawing is letterboxed: measure from where it really sits.
    const k = Math.min(box.width / PLINKO_W, box.height / PLINKO_H) || 1;
    const left = box.left + (box.width - PLINKO_W * k) / 2;
    const col = ((clientX - left) / (PLINKO_W * k)) * PLINKO_SLOTS.length - 0.5;
    setPos(Math.min(last, Math.max(0, col)));
  };
  const nudge = (d: number) => { if (!drop) { soundService.playTileClick(); setPos(p => Math.min(last, Math.max(0, Math.round(p * 2 + d) / 2))); } };
  const release = () => {
    if (drop) return;
    soundService.playPowerUp();
    const points = plinkoPayout(Math.random());
    const slot = plinkoSlotFor(points, pos);
    setDrop({ points, slot, path: plinkoPath(pos, slot) });
  };
  const take = () => {
    if (!drop) return;
    const p = drop.points;
    onResolve({
      points: p,
      headline: p === JACKPOT ? `JACKPOT! +${p} POINTS` : p ? `+${p} POINTS` : 'ZERO SLOT',
      detail: p ? 'The chip bounced your way.' : 'So close. The chip landed in the empty slot.',
      tone: p ? 'win' : 'lose',
    });
  };

  const chipAt = chip ?? (drop && landed ? { x: plinkoX(drop.slot), y: PLINKO_SLOT_Y + 14 } : { x: plinkoX(pos), y: PLINKO_TOP });
  const result = drop && landed ? drop.points : null;
  return (
    <>
      {/* Fixed height, so the card doesn't jump as the line changes. */}
      <Rules chips={[
        { icon: '🎯', value: `${JACKPOT / 1000}K`, label: 'the middle', tone: 'good' },
        { icon: '🪙', value: `${Math.min(...PLINKO_SLOTS.filter(x => x > 0))}+`, label: 'most slots', tone: 'good' },
        { icon: '🚫', value: '0', label: 'empty slots', tone: 'bad' },
      ]} />
      <Stage scene="plinko">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${PLINKO_W} ${PLINKO_H}`}
        className={`w-full h-full select-none touch-none ${drop ? '' : 'cursor-grab'}`}
        role="img"
        aria-label={result !== null ? `The chip landed on ${result || 'zero'}` : 'Plinko board'}
        onPointerDown={e => { if (drop) return; dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); aimAt(e.clientX); }}
        onPointerMove={e => { if (dragging.current) aimAt(e.clientX); }}
        onPointerUp={() => { dragging.current = false; }}
        onPointerCancel={() => { dragging.current = false; }}
      >
        {/* Drop lane */}
        {!drop && <line x1={8} x2={PLINKO_W - 8} y1={PLINKO_TOP} y2={PLINKO_TOP} stroke="rgba(255,231,163,0.35)" strokeWidth={2} strokeDasharray="4 6" />}
        {/* Pegs, staggered */}
        {Array.from({ length: PLINKO_ROWS }, (_, r) => {
          const offset = r % 2 === 0 ? 0.5 : 0;
          const count = r % 2 === 0 ? PLINKO_SLOTS.length - 1 : PLINKO_SLOTS.length;
          return Array.from({ length: count }, (_, c) => (
            <g key={`${r}-${c}`}><circle cx={(c + offset + 0.5) * PLINKO_COL} cy={plinkoRowY(r) + 1.2} r={3.6} fill="rgba(0,0,0,0.45)" /><circle cx={(c + offset + 0.5) * PLINKO_COL} cy={plinkoRowY(r)} r={3.4} fill="url(#plinko-brass)" /></g>
          ));
        })}
        {/* Slots */}
        {PLINKO_SLOTS.map((p, i) => {
          const hit = result !== null && drop!.slot === i;
          const fill = p === JACKPOT ? '#ffe2a0' : p === 0 ? '#8a7558' : p >= 700 ? '#f0a67a' : '#9be3b0';
          return (
            <g key={i}>
              {i > 0 && <line x1={i * PLINKO_COL} x2={i * PLINKO_COL} y1={PLINKO_SLOT_Y - 4} y2={PLINKO_H} stroke="#d8b26a" strokeWidth={2.5} />}
              <rect x={i * PLINKO_COL + 2} y={PLINKO_SLOT_Y + 26} width={PLINKO_COL - 4} height={18} rx={4} fill={hit ? fill : 'transparent'} opacity={hit ? 0.35 : 1} className={hit ? 'animate-pulse' : ''} />
              <text x={plinkoX(i)} y={PLINKO_SLOT_Y + 40} textAnchor="middle" fontSize={p >= 1000 ? 10.5 : 12} fontWeight={700} fill={fill} fontFamily="monospace">
                {p === 0 ? '0' : p >= 1000 ? `${p / 1000}K` : p}
              </text>
            </g>
          );
        })}
        {/* The chip */}
        <defs>
          <radialGradient id="plinko-brass" cx="35%" cy="30%"><stop offset="0" stopColor="#fff3c9" /><stop offset="0.5" stopColor="#d8b26a" /><stop offset="1" stopColor="#7a5418" /></radialGradient>
          <radialGradient id="plinko-chip" cx="35%" cy="30%"><stop offset="0" stopColor="#ffb9a8" /><stop offset="0.6" stopColor="#c0392b" /><stop offset="1" stopColor="#6e1a12" /></radialGradient>
        </defs>
        <circle cx={chipAt.x} cy={chipAt.y + 2} r={10} fill="rgba(0,0,0,0.45)" />
        <circle cx={chipAt.x} cy={chipAt.y} r={10} fill="url(#plinko-chip)" stroke="#f3e2b8" strokeWidth={2.5} />
        <circle cx={chipAt.x - 3} cy={chipAt.y - 3} r={2.5} fill="#fff" opacity={0.8} />
      </svg>
      </Stage>
      <Status tone={result === null ? undefined : result ? 'good' : 'bad'}>
        {!drop ? 'SLIDE THE CHIP ALONG THE TOP, THEN DROP IT. NO DOWNSIDE.'
          : !landed ? 'HERE IT GOES…'
          : drop.points === JACKPOT ? `DEAD CENTER! JACKPOT +${drop.points}`
          : drop.points ? `IT DROPPED INTO THE ${drop.points} SLOT` : 'RIGHT INTO A ZERO. OUCH.'}
      </Status>
      {result !== null ? (
        <>
          <ArcadeButton kind={result ? 'go' : 'quiet'} className="w-full" onClick={take}>{result ? `Take the ${result}` : 'Continue'}</ArcadeButton>
        </>
      ) : !drop ? (
        <div className="w-full flex items-center gap-2">
          <ArcadeButton kind="choice" onClick={() => nudge(-1)} aria-label="Move the chip left">◀</ArcadeButton>
          <ArcadeButton kind="main" className="flex-1" onClick={release}>▼ Drop the Chip</ArcadeButton>
          <ArcadeButton kind="choice" onClick={() => nudge(1)} aria-label="Move the chip right">▶</ArcadeButton>
        </div>
      ) : null}
    </>
  );
};

const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };
const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Hot Tub Time Machine (v7.36.4): hold the lever to crank the year dial, let go, and it spins down
 * onto +25 s, +10 s or -8 s. The result is rolled on release from POWER_PLAY_VALUES.hotTub (odds
 * unchanged) and saved, so quitting mid-spin can't reroll.
 */
const HOT_TUB_YEARS = ['1986', '2006', '2036'];
const HotTub: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const outcomes = V.hotTub;
  const [roll, setRoll] = useSaved<number | null>('roll', null);
  const [done, setDone] = useSaved('done', false);
  const [cranking, setCranking] = useState(false);
  const [year, setYear] = useState('2026');
  const [lit, setLit] = useState<number | null>(null);
  const crankStart = useRef(0);
  const rolling = useRef(false);

  // Cranking: the year digits whir.
  useEffect(() => {
    if (!cranking) return;
    const t = setInterval(() => { setYear(String(1950 + Math.floor(Math.random() * 99))); }, 55);
    return () => clearInterval(t);
  }, [cranking]);

  // Spin-down: the light runs across the three outcomes, slowing, and stops on the roll.
  useEffect(() => {
    if (roll === null || done) return;
    if (prefersReducedMotion()) { setLit(roll); setYear(HOT_TUB_YEARS[roll]); setDone(true); return; }
    const steps = 11 + ((roll - 11 % outcomes.length + outcomes.length * 3) % outcomes.length); // ends on roll
    const timers: ReturnType<typeof setTimeout>[] = [];
    let at = 0;
    for (let i = 0; i <= steps; i++) {
      at += 60 + i * i * 2.2;
      const idx = i % outcomes.length;
      timers.push(setTimeout(() => {
        setLit(idx);
        setYear(i === steps ? HOT_TUB_YEARS[roll] : String(1950 + Math.floor(Math.random() * 99)));
        soundService.playTileClick();
        if (i === steps) { buzz(outcomes[roll].seconds > 0 ? [20, 40, 20] : 60); if (outcomes[roll].seconds > 0) soundService.playMilestone(); setDone(true); }
      }, at));
    }
    return () => timers.forEach(clearTimeout);
  }, [roll, done]); // eslint-disable-line react-hooks/exhaustive-deps

  const startCrank = () => { if (roll !== null) return; crankStart.current = performance.now(); setCranking(true); soundService.playPowerUp(); buzz(15); };
  const endCrank = () => {
    if (!cranking) return;
    const wait = Math.max(0, 350 - (performance.now() - crankStart.current)); // a tap still cranks a little
    // One roll, made once. (It used to be rolled again for each outcome it was compared with, so
    // 29% of spins matched nothing and froze the card, and the odds were off: v7.44.4.)
    if (rolling.current) return; // letting go fires more than one event; roll once
    rolling.current = true;
    setTimeout(() => { setCranking(false); setRoll(hotTubIndex(Math.random())); }, wait);
  };
  const shown = done && roll !== null ? roll : lit;
  const result = done && roll !== null ? outcomes[roll].seconds : null;
  const take = () => result !== null && onResolve({
    seconds: result,
    headline: `${result > 0 ? '+' : ''}${result} SECONDS`,
    detail: result > 0 ? `Great Scott, it worked! You landed in ${HOT_TUB_YEARS[roll!]} with extra time.` : `Overshot to ${HOT_TUB_YEARS[roll!]}. The hot tub went the wrong way: you lost time.`,
    tone: result > 0 ? 'win' : 'lose',
  });

  return (
    <>
      <Rules>Hold the lever to crank the year dial, then let go. Where you land decides your time.</Rules>
      {/* The tub: a year dial over bubbling water */}
      <Stage scene="hottub">
        <div className="gb-tub-dial">
          <p className="osd-text text-sm tracking-[0.3em] text-[#e8c98a]/80">DESTINATION YEAR</p>
          <p className={`font-osd text-6xl leading-none tabular-nums tracking-widest ${result === null ? 'text-[#ffe2a0]' : result > 0 ? 'text-[#8fe0a5]' : 'text-[#ff9a8a]'}`} aria-hidden="true">{year}</p>
        </div>
        <div className="gb-tub-water" aria-hidden="true">
          {(cranking || (roll !== null && !done)) && ['12%', '28%', '47%', '63%', '80%', '91%'].map((left, i) => (
            <span key={i} className="tub-bubble absolute bottom-1 w-3 h-3 rounded-full bg-white/60" style={{ left, animationDelay: `${i * 0.21}s` }} />
          ))}
        </div>
        <div className="w-full grid grid-cols-3 gap-2 relative px-2">
          {outcomes.map((o, i) => (
            <div key={i} className={`gb-face py-2 transition-all ${shown === i ? `is-on scale-105 ${o.seconds > 0 ? 'is-good' : 'is-bad'}` : ''}`}>
              <p className={`font-display text-xl leading-none ${o.seconds > 0 ? 'text-[#8fe0a5]' : 'text-[#ff9a8a]'}`}>{o.seconds > 0 ? '+' : ''}{o.seconds}<Sec /></p>
              <p className="osd-text text-sm leading-none text-slate-300 mt-1">{HOT_TUB_YEARS[i]} · {Math.round(o.chance * 100)}%</p>
            </div>
          ))}
        </div>
      </Stage>
      <Status tone={result === null ? undefined : result > 0 ? 'good' : 'bad'}>
        {result !== null ? (result > 0 ? `WELCOME TO ${HOT_TUB_YEARS[roll!]}! +${result} SECONDS` : `WHOA, ${HOT_TUB_YEARS[roll!]}?! YOU LOSE ${-result} SECONDS`)
          : roll !== null ? 'TRAVELING THROUGH TIME…' : cranking ? 'CRANKING… LET GO TO TRAVEL!' : 'HOLD THE LEVER'}
      </Status>
      {result !== null ? (
        <ArcadeButton kind={result > 0 ? 'go' : 'quiet'} className="w-full" onClick={take}>{result > 0 ? `Take +${result}s` : `Take the ${result}s`}</ArcadeButton>
      ) : roll === null ? (
        <ArcadeButton kind="main" className="w-full select-none touch-none"
          onPointerDown={e => { e.preventDefault(); startCrank(); }} onPointerUp={endCrank} onPointerLeave={endCrank} onPointerCancel={endCrank}
          onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); startCrank(); } }}
          onKeyUp={e => { if (e.key === 'Enter' || e.key === ' ') endCrank(); }}>
          {cranking ? '♨️ Cranking…' : '♨️ Hold to Crank'}
        </ArcadeButton>
      ) : null}
    </>
  );
};

/**
 * Lucky Charms (v7.36.4): shake the cereal box until a charm tumbles out and flips over; with full
 * slots, the charm it bumps out wobbles and pops. The game picks the charm when the PowerPlay is
 * used (it rides in the pop-up's data, so a resume shows the same one); the box only reveals it.
 */
const MARSHMALLOWS = ['⭐', '🌈', '💖', '🍀', '🎈', '🌙', '🐴', '⚡'];
const LuckyCharms: React.FC<{ onResolve: (r: GambleResult) => void; extra?: Record<string, unknown> }> = ({ onResolve, extra }) => {
  const charm = CHARMS_LIST.find(c => c.id === extra?.charmId);
  // v8.19.1 (the owner): with full slots the player picks which charm goes (or keeps theirs), like every
  // other charm offer. A run saved before this still carries the old random pick in replaceId.
  const oldReplaced = CHARMS_LIST.find(c => c.id === extra?.replaceId);
  const held = ((extra?.heldCharmIds as string[] | undefined) ?? []).map(id => CHARMS_LIST.find(c => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c);
  const upgraded = new Set((extra?.charmUpgrades as string[] | undefined) ?? []);
  const full = !oldReplaced && held.length >= CHARM_SLOTS;
  const [drop, setDrop] = useSaved<string | null>('drop', null);
  const replaced = oldReplaced ?? (full ? held.find(c => c.id === drop) : undefined);
  const [phase, setPhase] = useSaved<'box' | 'shaking' | 'out'>('phase', 'box');
  const [flipped, setFlipped] = useState(phase === 'out');

  useEffect(() => {
    if (phase !== 'shaking') return;
    if (prefersReducedMotion()) { setPhase('out'); setFlipped(true); return; }
    const rattle = setInterval(() => { soundService.playTileClick(); buzz(10); }, 140);
    const out = setTimeout(() => { clearInterval(rattle); setPhase('out'); buzz(30); }, 1500);
    return () => { clearInterval(rattle); clearTimeout(out); };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase !== 'out' || flipped) return;
    const t = setTimeout(() => { setFlipped(true); soundService.playMilestone(); }, 750);
    return () => clearTimeout(t);
  }, [phase, flipped]);

  if (!charm) return <ArcadeButton color="slate" className="w-full" onClick={() => onResolve({ headline: 'THE BOX WAS EMPTY', detail: 'No charms left to give.', tone: 'neutral' })}>Continue</ArcadeButton>;
  const keep = () => onResolve({
    headline: `${charm.icon} ${charm.name.toUpperCase()}`,
    detail: `You kept your charms. ${charm.name} went back in the box.`,
    tone: 'neutral',
    shown: true,
  });
  const take = () => onResolve({
    headline: `${charm.icon} ${charm.name.toUpperCase()}`,
    detail: `${charm.description}${replaced ? `\n\nIt replaced ${replaced.icon} ${replaced.name}.` : ''}`,
    tone: 'neutral',
    charm: { id: charm.id, replaceId: replaced?.id },
  });

  return (
    <>
      {!(full && flipped) && <Rules>Shake the box and see what falls out. Any charm can drop, even the trade-offs.</Rules>}
      <Stage scene="breakfast">
      {phase !== 'out' ? (
        // The cereal box
        <div className={`gb-cereal relative w-40 h-48 rounded-lg ring-4 ring-[#c99a5a] bg-gradient-to-b from-[#b5452f] via-[#c9772f] to-[#e0b04a] shadow-[0_8px_18px_rgba(0,0,0,0.55)] flex flex-col items-center justify-between py-3 ${phase === 'shaking' ? 'cereal-shake' : ''}`} aria-hidden="true">
          <p className="font-display text-lg leading-none text-white drop-shadow">LUCKY</p>
          <div className="grid grid-cols-4 gap-0.5 text-2xl leading-none">{MARSHMALLOWS.map(m => <span key={m}>{m}</span>)}</div>
          <p className="font-display text-lg leading-none text-white drop-shadow">CHARMS</p>
        </div>
      ) : (
        <div className="w-full flex flex-col items-center gap-2" style={{ perspective: 600 }}>
          {!flipped ? (
            <div className="charm-tumble w-24 h-24 rounded-2xl bg-gradient-to-br from-[#7a3e8a] to-[#c9774a] ring-4 ring-white/70 grid place-items-center text-5xl" aria-hidden="true">🍀</div>
          ) : (
            <div className="charm-flip w-full parchment-panel rounded-xl p-3 [@media(max-height:700px)]:p-2 text-left flex items-start gap-3">
              <span className="text-4xl leading-none" aria-hidden="true">{charm.icon}</span>
              <div className="min-w-0">
                <p className="font-display text-base leading-tight">{charm.name}</p>
                <p className="font-book text-base leading-snug mt-0.5">{charm.description}</p>
              </div>
            </div>
          )}
          {flipped && oldReplaced && (
            <div className="w-full rounded-xl ring-1 ring-[#c0392b]/70 bg-[#24160b]/90 p-2 flex items-center gap-2 text-left">
              <span className="slot-wobble text-3xl leading-none inline-block" aria-hidden="true">{oldReplaced.icon}</span>
              <p className="text-sm text-slate-200 leading-snug">Your slots are full, so it bumps out <strong className="text-white">{oldReplaced.name}</strong>.</p>
            </div>
          )}
          {flipped && full && (
            <div className="w-full text-left rounded-xl bg-[#1a1008]/95 ring-1 ring-[#d8b26a]/50 p-2" data-testid="lucky-swap">
              <p className="text-sm text-[#f3e2b8] font-semibold leading-snug mb-1.5">Slots full: tap a charm to swap out, or keep yours.</p>
              <div className="flex flex-col gap-1">
                {held.map(c => (
                  <button key={c.id} type="button" data-testid="lucky-drop" data-id={c.id} aria-pressed={drop === c.id}
                    onClick={() => setDrop(drop === c.id ? null : c.id)}
                    className={`w-full rounded-lg px-2 py-1.5 [@media(max-height:700px)]:py-0.5 flex items-center gap-2 text-left bg-[#2e1d0e] ring-1 ${drop === c.id ? 'ring-2 ring-[#c0392b]' : 'ring-[#d8b26a]/40'}`}>
                    <span className={`text-2xl leading-none inline-block ${drop === c.id ? 'slot-wobble' : ''}`} aria-hidden="true">{c.icon}</span>
                    <span className="min-w-0 flex-1 text-sm text-white leading-tight truncate">{c.name}</span>
                    {upgraded.has(c.id) && <span className="text-[11px] font-bold text-[#e8c98a] whitespace-nowrap">⭐ UPGRADED</span>}
                    {drop === c.id && <span className="text-[11px] font-bold text-[#ff9a8a] whitespace-nowrap">SWAP OUT</span>}
                  </button>
                ))}
              </div>
              {replaced && upgraded.has(replaced.id) && <p className="text-xs text-[#ff9a8a] mt-1">Its upgrade is lost if you swap it out.</p>}
            </div>
          )}
        </div>
      )}
      </Stage>
      <Status tone={flipped ? 'good' : undefined}>{phase === 'box' ? 'SHAKE IT!' : phase === 'shaking' ? 'SHAKE, SHAKE, SHAKE…' : !flipped ? 'SOMETHING FELL OUT!' : `YOU GOT ${charm.name.toUpperCase()}!`}</Status>
      {phase === 'box' && <ArcadeButton kind="main" className="w-full" onClick={() => { soundService.playPowerUp(); setPhase('shaking'); }}>🍀 Shake the Box</ArcadeButton>}
      {phase === 'out' && flipped && !full && <ArcadeButton kind="main" className="w-full" onClick={take}><NamedLabel action="Equip" icon={charm.icon} name={charm.name} /></ArcadeButton>}
      {phase === 'out' && flipped && full && (
        <div className="sheet-actions w-full flex flex-col gap-1.5">
          {replaced
            ? <ArcadeButton kind="main" className="w-full" onClick={take} data-testid="lucky-swap-go"><NamedLabel action="🔄 Swap out" icon={replaced.icon} name={replaced.name} /></ArcadeButton>
            : <ArcadeButton kind="main" className="w-full" disabled>Pick a charm to swap</ArcadeButton>}
          <ArcadeButton kind="quiet" className="w-full" onClick={keep} data-testid="lucky-keep">✋ Keep my charms</ArcadeButton>
        </div>
      )}
    </>
  );
};

/**
 * WILDCARD (v7.50.0): the owner's GIF plays over a wheel of four. SPIN runs a light around the
 * four outcomes, slowing onto the roll (made once and saved, so a quit can't reroll). A free tile
 * opens a letter picker; the tile joins this hand only. The clip is an animated WebP at
 * public/powerplays/wildcard.webp (v7.50.1: 75 KB, from a 1 MB GIF); if it fails to load the card
 * shows a spinning 🎡 instead.
 */
export const WILDCARD_GIF = `${import.meta.env.BASE_URL ?? '/'}powerplays/wildcard.webp`;
const WILDCARD_FACES = [
  { icon: '⏱️', tone: 'text-[#8fe0a5]', on: 'is-good' },
  { icon: '💰', tone: 'text-[#ffe2a0]', on: 'is-gold' },
  { icon: '🔤', tone: 'text-[#e8c98a]', on: 'is-gold' },
  { icon: '❌', tone: 'text-[#ff9a8a]', on: 'is-bad' },
];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const Wildcard: React.FC<{ onResolve: (r: GambleResult) => void; extra?: Record<string, unknown> }> = ({ onResolve, extra }) => {
  const outcomes = V.wildcard;
  const [roll, setRoll] = useSaved<number | null>('roll', null);
  const [done, setDone] = useSaved('done', false);
  const [letter, setLetter] = useSaved<string | null>('letter', null);
  const [lit, setLit] = useState<number | null>(null);
  const [gifOk, setGifOk] = useState(true);
  const rolled = useRef(false);
  const shielded = !!extra?.shielded;
  const label = (i: number) => {
    const o = outcomes[i];
    return o.kind === 'time' ? <>+{o.seconds}<Sec /></> : o.kind === 'points' ? `+${o.points}` : o.kind === 'tile' ? 'FREE TILE' : 'STRIKE';
  };

  // The spin: the light runs around the four (clockwise on the 2x2 grid), slowing onto the roll.
  useEffect(() => {
    if (roll === null || done) return;
    if (prefersReducedMotion()) { setLit(roll); setDone(true); return; }
    const order = [0, 1, 3, 2]; // clockwise around a 2x2 grid
    const endAt = order.indexOf(roll);
    const steps = 16 + endAt;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let at = 0;
    for (let i = 0; i <= steps; i++) {
      at += 55 + i * i * 1.6;
      const idx = order[i % 4];
      timers.push(setTimeout(() => {
        setLit(idx);
        soundService.playTileClick();
        if (i === steps) {
          const bad = outcomes[roll].kind === 'strike';
          buzz(bad ? 80 : [20, 40, 20]);
          if (!bad) soundService.playMilestone();
          setDone(true);
        }
      }, at));
    }
    return () => timers.forEach(clearTimeout);
  }, [roll, done]); // eslint-disable-line react-hooks/exhaustive-deps

  const spin = () => {
    if (roll !== null || rolled.current) return;
    rolled.current = true;
    soundService.playPowerUp(); buzz(15);
    setRoll(wildcardIndex(Math.random()));
  };
  const result = done && roll !== null ? outcomes[roll] : null;
  const shown = done && roll !== null ? roll : lit;
  const take = () => {
    if (!result) return;
    if (result.kind === 'time') onResolve({ seconds: result.seconds, headline: `+${result.seconds} SECONDS`, detail: 'The wheel landed on time. Your clock gets a little extra.', tone: 'win' });
    else if (result.kind === 'points') onResolve({ points: result.points, headline: `+${result.points} POINTS`, detail: 'The wheel landed on cash. Straight to your score.', tone: 'win' });
    else if (result.kind === 'tile' && letter) onResolve({ tile: letter, headline: `FREE TILE: ${letter}`, detail: `A ${letter} tile joins your hand. It's yours for this hand only, so use it before your next word.`, tone: 'win' });
    else if (result.kind === 'strike') onResolve({ strike: true, headline: shielded ? 'STRIKE BLOCKED' : 'STRIKE!', detail: shielded ? 'The wheel landed on a strike, but your shield took the hit.' : 'The wheel landed on a strike. Wildcard giveth, wildcard taketh away.', tone: shielded ? 'neutral' : 'lose' });
  };

  return (
    <>
      <Rules>Spin the wheel: three prizes and one strike.</Rules>
      <Stage scene="van">
      {gifOk ? (
        <img src={WILDCARD_GIF} alt="" aria-hidden="true" onError={() => setGifOk(false)}
          className="gb-clip w-full object-contain" />
      ) : (
        <div className={`text-6xl leading-none ${roll !== null && !done ? 'animate-spin' : ''}`} aria-hidden="true">🎡</div>
      )}
      <div className="w-full grid grid-cols-2 gap-2 px-2">
        {outcomes.map((o, i) => (
          <div key={i} className={`gb-face py-2 transition-all ${shown === i ? `is-on scale-105 ${WILDCARD_FACES[i].on}` : ''}`}>
            <p className="text-2xl leading-none" aria-hidden="true">{WILDCARD_FACES[i].icon}</p>
            <p className={`font-display text-lg leading-tight mt-1 ${WILDCARD_FACES[i].tone}`}>{label(i)}</p>
            <p className="osd-text text-sm leading-none text-slate-300">{Math.round(o.chance * 100)}%</p>
          </div>
        ))}
      </div>
      </Stage>
      <Status tone={result ? (result.kind === 'strike' && !shielded ? 'bad' : 'good') : undefined}>
        {result ? (result.kind === 'tile' ? (letter ? `YOUR FREE TILE: ${letter}, FOR THIS HAND` : 'A FREE TILE! PICK ANY LETTER')
            : result.kind === 'strike' ? (shielded ? 'A STRIKE! YOUR SHIELD BLOCKS IT' : 'OUCH, A STRIKE!')
            : result.kind === 'time' ? `+${result.seconds} SECONDS ON THE CLOCK!` : `+${result.points} POINTS!`)
          : roll !== null ? 'ROUND AND ROUND IT GOES…' : 'YEE-HAW!'}
      </Status>
      {result?.kind === 'tile' && (
        <div className="w-full grid grid-cols-7 gap-1" role="group" aria-label="Pick your free letter">
          {ALPHABET.map(l => (
            <button key={l} type="button" aria-label={`Letter ${l}`} aria-pressed={letter === l} onClick={() => { soundService.playTileClick(); setLetter(l); }}
              className={`aspect-square rounded-md grid place-items-center font-tile font-extrabold text-lg tile-3d select-none ${letter === l ? 'bg-[#d8b26a] text-crt-900 -translate-y-0.5' : 'bg-[#f6e7c1] text-crt-900'}`}>{l}</button>
          ))}
        </div>
      )}
      {roll === null ? (
        <ArcadeButton kind="main" className="w-full" onClick={spin}>🎡 Spin the Wheel</ArcadeButton>
      ) : result ? (
        result.kind === 'tile' ? (
          <ArcadeButton kind="go" className="w-full" disabled={!letter} onClick={take}>{letter ? `Take the ${letter}` : 'Pick a letter'}</ArcadeButton>
        ) : (
          <ArcadeButton kind={result.kind === 'strike' ? 'quiet' : 'go'} className="w-full" onClick={take}>
            {result.kind === 'strike' ? (shielded ? 'Continue' : 'Take the strike') : result.kind === 'time' ? `Take +${result.seconds}s` : `Take +${result.points}`}
          </ArcadeButton>
        )
      ) : null}
    </>
  );
};

// --- v7.55.0 reworks: five low-pick PowerPlays become quick arcade cards ----------------------

/** A countdown in real time that calls onEnd once; returns ms left. */
const useCountdown = (running: boolean, ms: number, onEnd: () => void) => {
  const [left, setLeft] = useState(ms);
  const ended = useRef(false);
  useEffect(() => {
    if (!running) return;
    const start = performance.now();
    const t = setInterval(() => {
      const l = Math.max(0, ms - (performance.now() - start));
      setLeft(l);
      if (l <= 0 && !ended.current) { ended.current = true; clearInterval(t); onEnd(); }
    }, 50);
    return () => clearInterval(t);
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps
  return left;
};
const SecsLeft: React.FC<{ ms: number }> = ({ ms }) => <span className={`osd-text text-2xl leading-none ${ms < 3000 ? 'text-[#ff9a8a]' : 'text-white'}`}>{Math.ceil(ms / 1000)}<Sec /></span>;

/** Shake It Like a Polaroid: tap as fast as you can; the photo develops as you shake. */
const Polaroid: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [phase, setPhase] = useSaved<'ready' | 'shaking' | 'done'>('phase', 'ready');
  const [shakes, setShakes] = useSaved('shakes', 0);
  const count = useRef(shakes);
  const pointsFor = (n: number) => Math.min(V.polaroidMax, Math.floor(n / V.polaroidShakesPerStep) * V.polaroidPoints);
  const left = useCountdown(phase === 'shaking', V.polaroidSeconds * 1000, () => { setShakes(count.current); setPhase('done'); soundService.playMilestone(); });
  const shake = () => {
    if (phase === 'done') return;
    if (phase === 'ready') setPhase('shaking');
    count.current += 1; setShakes(count.current); soundService.playTileClick(); buzz(8);
  };
  const pts = pointsFor(shakes);
  const developed = Math.min(1, pts / V.polaroidMax);
  return (
    <>
 <Rules chips={[
        { icon: '📸', value: `+${V.polaroidPoints}`, label: `every ${V.polaroidShakesPerStep} shakes`, tone: 'good' },
        { icon: '🏆', value: `+${V.polaroidMax}`, label: 'most', tone: 'good' },
        { icon: '⏱', value: `${V.polaroidSeconds}s`, label: 'to shake', tone: 'info' },
      ]} />
      <Stage scene="cork">
      <button type="button" onPointerDown={e => { e.preventDefault(); shake(); }} disabled={phase === 'done'} aria-label="Shake the Polaroid"
        className={`gb-polaroid select-none touch-none ${phase === 'shaking' ? 'animate-[wiggle_0.15s_ease-in-out_infinite]' : ''}`} style={{ transform: `rotate(${phase === 'shaking' ? (shakes % 2 ? 5 : -5) : -3}deg)` }}>
        <div className="gb-photo grid place-items-center overflow-hidden">
          <span className="gb-photo-scene" style={{ opacity: developed }} aria-hidden="true"><i /><b>🤩</b></span>
        </div>
        <span className="gb-photo-caption">{phase === 'ready' ? 'tap to shake!' : `${shakes} shakes`}</span>
      </button>
      </Stage>
      <div className="ev-score"><span className="l">📸 SHAKES</span><span className="n">{shakes}</span><span className="l">POINTS</span><span className="n">+{pts}</span>{phase !== 'done' && <SecsLeft ms={left} />}</div>
      {phase === 'ready' && <Status>TAP THE PHOTO AS FAST AS YOU CAN</Status>}
      {phase === 'done' && <ArcadeButton kind="go" className="w-full" onClick={() => onResolve({ points: pts, headline: pts ? `+${pts} POINTS` : 'UNDERDEVELOPED', detail: `${shakes} shakes developed the photo. ${pts ? 'Picture perfect!' : 'Shake it harder next time.'}`, tone: pts ? 'win' : 'neutral' })}>{pts ? `Take +${pts}` : 'Continue'}</ArcadeButton>}
    </>
  );
};

/**
 * Duck Hunt (v7.66.2: it was too easy, every duck was a sure hit). Ducks now cross faster and
 * zigzag, 🕊️ doves fly among them and the 🐕 dog pops out of the grass: hitting a dove or the dog
 * costs points. The flight plan is saved, so a resume can't redeal it.
 */
type DuckBird = { at: number; y: number; ltr: boolean; kind: 'duck' | 'dove'; wobble: number };
const dealFlock = (): { birds: DuckBird[]; dogs: { at: number; x: number }[] } => {
  const birds: DuckBird[] = [];
  for (let at = 0; at <= V.duckSeconds * 1000 - V.duckFlightMs; at += V.duckEveryMs) {
    birds.push({ at, y: 6 + Math.random() * 60, ltr: Math.random() < 0.5, kind: Math.random() < V.duckDoveChance ? 'dove' : 'duck', wobble: 0.6 + Math.random() * 0.8 });
  }
  if (!birds.some(b => b.kind === 'duck')) birds[0].kind = 'duck';
  const dogs = Array.from({ length: V.duckDogs }, (_, i) => ({ at: 1500 + i * ((V.duckSeconds * 1000 - 2500) / V.duckDogs) + Math.random() * 600, x: 12 + Math.random() * 70 }));
  return { birds, dogs };
};
const DuckHunt: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [phase, setPhase] = useSaved<'ready' | 'flying' | 'done'>('phase', 'ready');
  const [hits, setHits] = useSaved<number[]>('hits2', []);
  const [dogHits, setDogHits] = useSaved<number[]>('dogHits', []);
  const [flock] = useSaved('flock', dealFlock);
  const [now, setNow] = useState(0);
  const startRef = useRef(0);
  useEffect(() => {
    if (phase !== 'flying') return;
    startRef.current = performance.now();
    const t = setInterval(() => setNow(performance.now() - startRef.current), 33);
    return () => clearInterval(t);
  }, [phase]);
  const left = useCountdown(phase === 'flying', V.duckSeconds * 1000, () => { setPhase('done'); soundService.playMilestone(); });
  const ducksHit = hits.filter(i => flock.birds[i]?.kind === 'duck').length;
  const fouls = hits.length - ducksHit + dogHits.length;
  const pts = Math.max(0, ducksHit * V.duckPoints - fouls * V.duckPenalty);
  const totalDucks = flock.birds.filter(b => b.kind === 'duck').length;
  const shoot = (i: number, at?: Element) => {
    if (phase !== 'flying' || hits.includes(i)) return;
    setHits([...hits, i]);
    const duck = flock.birds[i].kind === 'duck';
    if (duck) soundService.playValidWord(); else soundService.playInvalidWord();
    if (at) juice.hit(at, duck ? `+${V.duckPoints}` : `−${V.duckPenalty}`, duck ? 'good' : 'bad'); else buzz(duck ? 20 : [40, 30, 40]);
  };
  const shootDog = (j: number, at?: Element) => {
    if (phase !== 'flying' || dogHits.includes(j)) return;
    setDogHits([...dogHits, j]); soundService.playInvalidWord();
    if (at) juice.hit(at, `−${V.duckPenalty}`, 'bad'); else buzz([60, 30, 60]);
  };
  return (
    <>
      {/* v7.106.0: the rules as four chips you read at a glance. */}
      <EventChips chips={[
        { icon: '🦆', value: `+${V.duckPoints}`, label: 'a duck', tone: 'good' },
        { icon: '🕊️', value: `−${V.duckPenalty}`, label: 'a dove', tone: 'bad' },
        { icon: '🐕', value: `−${V.duckPenalty}`, label: 'the dog', tone: 'bad' },
        { icon: '⏱', value: `${V.duckSeconds}s`, label: 'to shoot', tone: 'info' },
      ]} />
      {phase !== 'ready' && <Status tone={phase === 'done' ? (ducksHit ? 'good' : 'bad') : undefined}>{phase === 'flying' ? 'DUCKS ONLY! PULL!' : ducksHit ? `${ducksHit} OF ${totalDucks} DUCKS DOWN${fouls ? `, ${fouls} OOPS` : ''}!` : 'THE DOG IS LAUGHING AT YOU 🐕'}</Status>}
      <div className="arcade-board ev-grow gb-stage gb-duck relative w-full min-h-56" data-testid="duck-stage">
        <div className="gb-duck-hills" aria-hidden="true" />
        <div className="gb-duck-grass absolute bottom-0 inset-x-0 h-10 z-10" aria-hidden="true" />
        {phase === 'flying' && flock.birds.map((d, i) => {
          const t = (now - d.at) / V.duckFlightMs;
          if (t < 0 || t > 1) return null;
          const x = d.ltr ? t * 110 - 10 : 100 - t * 110;
          const shot = hits.includes(i);
          const y = shot ? d.y + t * 60 : d.y + Math.sin(t * 12 * d.wobble) * V.duckZigzag; // a real zigzag now
          return (
            <button key={i} type="button" onPointerDown={e => { e.preventDefault(); shoot(i, e.currentTarget); }} aria-label={d.kind === 'duck' ? `Duck ${i + 1}` : `Dove ${i + 1}, don't shoot`}
              className="absolute text-3xl leading-none select-none touch-none p-1" style={{ left: `${x}%`, top: `${y}%`, transform: `scaleX(${d.ltr ? -1 : 1})`, opacity: shot ? 0.5 : 1 }}>
              {shot ? (d.kind === 'duck' ? '💥' : '❌') : d.kind === 'duck' ? '🦆' : '🕊️'}
            </button>
          );
        })}
        {phase === 'flying' && flock.dogs.map((g, j) => {
          const t = now - g.at;
          if (t < 0 || t > V.duckDogMs) return null;
          const rise = Math.min(1, t / 200, (V.duckDogMs - t) / 200);
          return (
            <button key={`dog${j}`} type="button" onPointerDown={e => { e.preventDefault(); shootDog(j, e.currentTarget); }} aria-label="The dog, don't shoot"
              className="absolute text-4xl leading-none select-none touch-none z-0" style={{ left: `${g.x}%`, bottom: `${-6 + rise * 34}px` }}>
              {dogHits.includes(j) ? '😵' : '🐕'}
            </button>
          );
        })}
        {phase === 'ready' && <div className="absolute inset-0 grid place-items-center text-6xl z-20" aria-hidden="true">🔫</div>}
      </div>
      <div className="ev-score"><span className="l">🦆 DUCKS</span><span className="n">{ducksHit}{fouls ? <span className="text-[#ff9a8a] text-2xl"> ❌{fouls}</span> : null}</span><span className="l">POINTS</span><span className="n">+{pts}</span>{phase === 'flying' && <SecsLeft ms={left} />}</div>
      {phase === 'ready' && <ArcadeButton kind="main" size="lg" className="w-full" onClick={() => { soundService.playPowerUp(); setPhase('flying'); }}>🦆 Pull!</ArcadeButton>}
      {phase === 'done' && <ArcadeButton kind="go" className="w-full" onClick={() => onResolve({ points: pts, headline: pts ? `+${pts} POINTS` : 'NO DUCKS', detail: `You shot ${ducksHit} of ${totalDucks} ducks${fouls ? ` and hit ${fouls} ${fouls === 1 ? 'thing' : 'things'} you shouldn't have (−${fouls * V.duckPenalty})` : ''}.`, tone: pts ? 'win' : 'neutral' })}>{pts ? `Take +${pts}` : 'Continue'}</ArcadeButton>}
    </>
  );
};

/**
 * Scrooge's Money Bin (v7.55.1): coins rain down, worth 1, 2 or 3 seconds of clock; the faster a
 * coin falls, the more it's worth. Tap to catch, capped at moneyBinMaxSeconds. The rain is saved,
 * so a resume can't redeal it.
 */
/**
 * Scrooge's Money Bin (v7.55.1): coins rain for a few seconds, worth 1-3 seconds of clock each.
 * v7.83.0 (the owner's ask): bombs and bolts fall in with them; each one tapped costs a second, so the
 * total can go below zero. The rain is dealt once and saved, so a quit can't redeal it.
 */
interface BinDrop { at: number; x: number; seconds: number; fallMs: number; bad?: string }
const MoneyBin: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [phase, setPhase] = useSaved<'ready' | 'raining' | 'done'>('phase', 'ready');
  const [caught, setCaught] = useSaved<number[]>('caughtSec', []);
  const [coins] = useSaved<BinDrop[]>('coinsHz', () => {
    const out: BinDrop[] = [];
    const total = V.moneyBinCoins.reduce((a, c) => a + c.weight, 0);
    const limit = V.moneyBinSeconds * 1000;
    let lastX = 45;
    for (let at = 0; at < limit; at += V.moneyBinEveryMs) {
      let r = Math.random() * total, kind = V.moneyBinCoins[0];
      for (const c of V.moneyBinCoins) { if (r < c.weight) { kind = c; break; } r -= c.weight; }
      if (at + kind.fallMs > limit) continue;
      const bad = Math.random() < V.moneyBinHazardShare ? V.moneyBinHazards[Math.floor(Math.random() * V.moneyBinHazards.length)] : undefined;
      // Hazards usually drop right beside the last coin, so a quick tap near it can hit the wrong one.
      const x = bad && Math.random() < 0.7 ? Math.max(3, Math.min(85, lastX + (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 8))) : 5 + Math.random() * 80;
      if (!bad) lastX = x;
      out.push({ at, x, seconds: bad ? -V.moneyBinHazardSeconds : kind.seconds, fallMs: kind.fallMs, ...(bad ? { bad } : {}) });
    }
    return out;
  });
  const [now, setNow] = useState(0);
  const [ouch, setOuch] = useState<{ key: number; x: number; y: number } | null>(null);
  useEffect(() => {
    if (phase !== 'raining') return;
    const start = performance.now();
    const t = setInterval(() => setNow(performance.now() - start), 33);
    return () => clearInterval(t);
  }, [phase]);
  const left = useCountdown(phase === 'raining', V.moneyBinSeconds * 1000, () => { setPhase('done'); soundService.playMilestone(); });
  const gained = caught.reduce((a, i) => a + Math.max(0, coins[i]?.seconds ?? 0), 0);
  const lost = caught.reduce((a, i) => a + Math.max(0, -(coins[i]?.seconds ?? 0)), 0);
  const hits = caught.filter(i => coins[i]?.bad).length;
  const seconds = Math.min(V.moneyBinMaxSeconds, gained) - lost;
  const grab = (i: number, x: number, y: number) => {
    if (phase !== 'raining' || caught.includes(i)) return;
    setCaught([...caught, i]);
    if (coins[i]?.bad) { soundService.playInvalidWord(); buzz([30, 40, 30]); setOuch({ key: Date.now(), x, y }); }
    else { soundService.playTileClick(); buzz(12); }
  };
  const look = (s: number) => s >= 3 ? 'text-5xl drop-shadow-[0_0_8px_rgba(103,232,249,0.9)]' : s === 2 ? 'text-4xl drop-shadow-[0_0_6px_rgba(255,230,0,0.8)]' : 'text-3xl';
  const coinCount = caught.length - hits;
  return (
    <>
      <Rules chips={[
        ...V.moneyBinCoins.map(c => ({ icon: c.seconds >= 3 ? '💎' : '🪙', value: `+${c.seconds}s`, label: c.seconds >= 3 ? 'fastest' : c.seconds === 2 ? 'fast' : 'slow', tone: 'good' as const })),
        { icon: V.moneyBinHazards[0], value: `−${V.moneyBinHazardSeconds}s`, label: V.moneyBinHazards.join(' '), tone: 'bad' as const },
      ]}>{phase === 'ready' ? `Coins rain for ${V.moneyBinSeconds} seconds. Catch them for clock time (up to +${V.moneyBinMaxSeconds} seconds); dodge the bombs and bolts.` : null}</Rules>
      <div className="arcade-board ev-grow gb-stage gb-vault relative w-full min-h-56" data-testid="money-bin">
        {phase === 'raining' && coins.map((c, i) => {
          const t = (now - c.at) / c.fallMs;
          if (t < 0 || t > 1 || caught.includes(i)) return null;
          return (
            <button key={i} type="button" onPointerDown={e => { e.preventDefault(); grab(i, c.x, t * 100 - 14); }}
              aria-label={c.bad ? `Hazard: costs ${V.moneyBinHazardSeconds} second` : `Coin worth ${c.seconds} seconds`} data-hazard={c.bad ? '1' : undefined}
              className={`absolute leading-none select-none touch-none p-1 flex flex-col items-center ${c.bad ? 'text-3xl' : look(c.seconds)}`} style={{ left: `${c.x}%`, top: `${t * 100 - 14}%` }}>
              <span>{c.bad ?? (c.seconds >= 3 ? '💎' : '🪙')}</span>
              {!c.bad && <span className="osd-text text-xs text-white leading-none">+{c.seconds}</span>}
            </button>
          );
        })}
        {ouch && <span key={ouch.key} className="absolute osd-text text-2xl text-[#ff9a8a] pointer-events-none time-gain" style={{ left: `${ouch.x + 4}%`, top: `${Math.max(0, ouch.y)}%` }} onAnimationEnd={() => setOuch(null)}>−{V.moneyBinHazardSeconds}<Sec /></span>}
        <div className="gb-vault-coins" aria-hidden="true" />
        {phase === 'ready' && <div className="absolute inset-0 grid place-items-center text-6xl" aria-hidden="true">🎩</div>}
      </div>
      <div className="ev-score"><span className="l">⏱️ TIME</span><span className={`n ${seconds < 0 ? 'text-[#ff9a8a]' : ''}`} data-testid="money-bin-total">{seconds < 0 ? '−' : '+'}{Math.abs(seconds)}<Sec />{gained > V.moneyBinMaxSeconds ? ' MAX' : ''}</span>{lost ? <span className="l text-[#ff9a8a]">{lost} LOST</span> : null}{phase === 'raining' && <SecsLeft ms={left} />}</div>
      {phase !== 'ready' && <Status tone={phase === 'done' ? (seconds > 0 ? 'good' : 'bad') : undefined}>{phase === 'raining' ? 'COINS ONLY! DODGE THE 💣 AND 🔩' : `YOU CAUGHT ${coinCount} ${coinCount === 1 ? 'COIN' : 'COINS'}${hits ? ` AND TAPPED ${hits} ${hits === 1 ? 'HAZARD' : 'HAZARDS'}` : ''}`}</Status>}
      {phase === 'ready' && <ArcadeButton kind="main" className="w-full" onClick={() => { soundService.playPowerUp(); setPhase('raining'); }}>🎩 Dive in!</ArcadeButton>}
      {phase === 'done' && <ArcadeButton kind={seconds < 0 ? 'risk' : 'go'} className="w-full" onClick={() => onResolve({ seconds,
        headline: seconds > 0 ? `+${seconds} SECONDS` : seconds < 0 ? `${seconds} SECONDS` : 'THE BIN STAYS SHUT',
        detail: seconds > 0 ? `Swimming in time! ${coinCount} ${coinCount === 1 ? 'coin' : 'coins'} added to your clock${lost ? `, minus ${lost} for the ${lost === 1 ? 'hazard' : 'hazards'} you tapped` : ''}.` : seconds < 0 ? `Ouch: the ${hits === 1 ? 'hazard' : 'hazards'} you tapped cost more than the coins paid.` : 'Not a single second. Next time!',
        tone: seconds > 0 ? 'win' : seconds < 0 ? 'lose' : 'neutral' })}>{seconds > 0 ? `Take +${seconds}s` : seconds < 0 ? `Pay ${Math.abs(seconds)}s` : 'Continue'}</ArcadeButton>}
    </>
  );
};

/** Wario: three money bags. Bigger bags cost more seconds, taken off the clock right away. */
const WarioBags: React.FC<{ onResolve: (r: GambleResult) => void; extra?: Record<string, unknown> }> = ({ onResolve, extra }) => {
  const clock = Number(extra?.clock ?? 999);
  return (
    <>
      <Rules>WAH! Pick a bag. Its seconds come off your clock right now.</Rules>
      <Stage scene="treasure">
      <div className="grid grid-cols-3 gap-2 w-full items-end px-1">
        {V.warioBags.map(({ points, seconds }, i) => {
          const tooMuch = seconds >= clock;
          return (
            <button key={points} type="button" disabled={tooMuch} aria-label={`Bag ${i + 1}: plus ${points} points for minus ${seconds} seconds${tooMuch ? ', not enough time' : ''}`}
              onClick={() => { soundService.playPowerUp(); onResolve({ points, seconds: -seconds, headline: `+${points} POINTS`, detail: `Wario takes ${seconds} seconds off your clock. Money, money, money!`, tone: 'win' }); }}
              className={`gb-bag py-3 flex flex-col items-center gap-1 ${tooMuch ? 'opacity-40' : ''}`}>
              <span className="leading-none drop-shadow-[0_6px_6px_rgba(0,0,0,0.5)]" style={{ fontSize: `${2.4 + i * 0.7}rem` }} aria-hidden="true">💰</span>
              <span className="osd-text text-xl text-[#8fe0a5] leading-none">+{points}</span>
              <span className="osd-text text-lg text-[#ff9a8a] leading-none">−{seconds}<Sec /></span>
            </button>
          );
        })}
      </div>
      </Stage>
      <Status>{V.warioBags.some(b => b.seconds >= clock) ? 'GREYED BAGS COST MORE TIME THAN YOU HAVE' : 'TAP A BAG TO GRAB IT'}</Status>
    </>
  );
};

/** Mission: Impossible: a secret mission for your next few words. Accepting arms it; declining ends it. */
const Mission: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [id] = useSaved('mission', () => MISSIONS[Math.floor(Math.random() * MISSIONS.length)].id);
  const m = missionById(id) ?? MISSIONS[0];
  return (
    <>
      <Rules chips={[
        { icon: '🎯', value: `+${V.missionPrize}`, label: 'pull it off', tone: 'good' },
        { icon: '📝', value: `${V.missionWords}`, label: 'words to try', tone: 'info' },
        { icon: '🤷', value: '0', label: 'if you miss', tone: 'info' },
      ]} />
      <Stage scene="desk">
      <div className="gb-dossier w-[92%] rounded-lg bg-[#e9dfc4] text-crt-900 p-3 text-left font-mono text-sm">
        <p className="font-bold tracking-widest">TOP SECRET · IMF</p>
        <p className="mt-1">Your mission, should you choose to accept it:</p>
        <p className="mt-1 font-bold text-base">{m.text}</p>
        <p className="mt-1">within your next {V.missionWords} words. Reward: +{V.missionPrize} points.</p>
        <p className="mt-1 italic">This card will self-destruct.</p>
      </div>
      </Stage>
      <div className="grid grid-cols-2 gap-2 w-full">
        <ArcadeButton kind="quiet" onClick={() => onResolve({ headline: 'MISSION DECLINED', detail: 'The tape self-destructs. Nothing lost.', tone: 'neutral' })}>Decline</ArcadeButton>
        <ArcadeButton kind="main" onClick={() => onResolve({ headline: 'MISSION ACCEPTED', detail: `${m.text} within your next ${V.missionWords} words for +${V.missionPrize}. Good luck.`, tone: 'neutral', arm: { value: { mission: m.id, words: V.missionWords }, description: `Mission: ${m.text.toLowerCase()} within ${V.missionWords} words for +${V.missionPrize}.` } })}>Accept</ArcadeButton>
      </div>
    </>
  );
};

/**
 * Are You Smarter Than a 5th Grader? (v7.65.0): 10 seconds of times tables. Each right answer climbs
 * the ladder; a wrong one drops a rung. The prize is the rung you finish on. Progress is saved, so
 * a quit can't redeal the problem.
 */
const FifthGrader: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const L = V.fifthGraderLadder, G = V.fifthGraderGrades;
  const [phase, setPhase] = useSaved<'ready' | 'quiz' | 'done'>('phase', 'ready');
  const [game, setGame] = useSaved<{ rung: number; right: number; wrong: number; best: number; problem: TimesProblem }>('game', () => ({ rung: 0, right: 0, wrong: 0, best: 0, problem: timesProblem(Math.random, false) }));
  const [flash, setFlash] = useState<{ ok: boolean; text: string; key: number } | null>(null);
  const left = useCountdown(phase === 'quiz', V.fifthGraderSeconds * 1000, () => { setPhase('done'); soundService.playMilestone(); });
  const answer = (c: number) => {
    if (phase !== 'quiz') return;
    const p = game.problem;
    const ok = c === p.answer;
    const rung = ok ? Math.min(L.length, game.rung + 1) : Math.max(0, game.rung - 1);
    const right = game.right + (ok ? 1 : 0);
    setGame({ rung, right, wrong: game.wrong + (ok ? 0 : 1), best: Math.max(game.best, rung), problem: timesProblem(Math.random, right >= V.fifthGraderHardAfter) });
    setFlash(ok ? { ok, text: `${G[rung - 1]?.toUpperCase() ?? ''} · +${L[rung - 1]}`, key: Date.now() } : { ok, text: `${p.a} × ${p.b} = ${p.answer} · DOWN A RUNG`, key: Date.now() });
    if (ok) { soundService.playTileClick(); buzz(8); } else { soundService.playInvalidWord(); buzz(40); }
    if (ok && rung >= L.length) { setPhase('done'); soundService.playMilestone(); }
  };
  const prize = game.rung > 0 ? L[game.rung - 1] : 0;
  const top = game.rung >= L.length;
  const p = game.problem;
  return (
    <>
      {phase === 'ready' && (
        <>
          <Rules chips={[
            { icon: '✅', value: '▲', label: 'right: up a grade', tone: 'good' },
            { icon: '❌', value: '▼', label: 'wrong: down one', tone: 'bad' },
            { icon: '🏆', value: `+${L[L.length - 1].toLocaleString()}`, label: 'top rung', tone: 'good' },
            { icon: '⏱', value: `${V.fifthGraderSeconds}s`, label: 'of class', tone: 'info' },
          ]}>Times tables! You win the rung you finish on.</Rules>
        </>
      )}
      <Stage scene="chalk" className="!flex-row items-stretch gap-2 p-2">
        {/* The ladder, top rung first, like the show's board. */}
        <ol className="flex flex-col-reverse gap-0.5 w-28 shrink-0" aria-label={`Ladder: rung ${game.rung} of ${L.length}`}>
          {L.map((v, i) => (
            <li key={i} className={`flex justify-between rounded px-1.5 py-0.5 osd-text text-sm leading-none ${i + 1 === game.rung ? 'bg-[#f3e2b8] text-crt-900' : i < game.rung ? 'bg-white/10 text-[#f3e2b8]' : 'text-white/45'}`}>
              <span>{G[i].replace(' Grade', '')}</span><span>+{v}</span>
            </li>
          ))}
        </ol>
        <div className="flex-1 flex flex-col gap-2 min-w-0">
          <div className="flex justify-between items-baseline">
            <span className="osd-text text-2xl text-[#f3e2b8]">+{prize}</span>
            {phase === 'quiz' ? <SecsLeft ms={left} /> : <span className="osd-text text-lg text-white/60">{game.right} RIGHT</span>}
          </div>
          {phase !== 'done' ? (
            <>
              <div className="py-2 text-center flex-1 grid place-items-center" aria-live="polite" aria-label={`${p.a} times ${p.b}`}>
                <span className={`gb-chalk font-tile font-extrabold text-5xl tabular-nums ${phase === 'quiz' ? 'text-white' : 'text-white/35'}`}>{phase === 'quiz' ? `${p.a} × ${p.b}` : '? × ?'}</span>
              </div>
              <p key={flash?.key} className={`osd-text text-base leading-tight min-h-[1.25rem] ${flash ? (flash.ok ? 'text-[#8fe0a5] message-pop' : 'text-[#ff9a8a] message-pop') : 'text-transparent'}`}>{flash ? `${flash.ok ? '✔' : '✘'} ${flash.text}` : '.'}</p>
              <div className="grid grid-cols-2 gap-2">
                {p.choices.map(c => (
                  <button key={`${p.a}x${p.b}-${c}`} type="button" data-testid="times-choice" disabled={phase !== 'quiz'} aria-label={`Answer ${c}`}
                    onPointerDown={e => { e.preventDefault(); answer(c); }} onClick={e => { if (e.detail === 0) answer(c); }}
                    className="math-choice rounded-xl py-3 font-tile font-extrabold text-2xl tabular-nums select-none touch-none active:scale-95 disabled:opacity-40">{c}</button>
                ))}
              </div>
            </>
          ) : (
            <p className="gb-chalk text-white text-base leading-snug my-auto">{top ? "Top of the class! You're smarter than a 5th grader." : prize ? `Class dismissed: you finished in ${G[game.rung - 1]} with ${game.right} right.` : "I'm not smarter than a 5th grader! No rungs this time."}</p>
          )}
        </div>
      </Stage>
      {phase === 'ready' && <ArcadeButton kind="main" className="w-full" onClick={() => setPhase('quiz')}>🔔 Start class</ArcadeButton>}
      {phase === 'done' && (
        <ArcadeButton kind={prize ? 'go' : 'quiet'} className="w-full" onClick={() => onResolve({ points: prize, headline: top ? `SMARTER THAN A 5TH GRADER! +${prize}` : prize ? `${G[game.rung - 1].toUpperCase()}: +${prize}` : 'NOT SMARTER THAN A 5TH GRADER', detail: `${game.right} right${game.wrong ? `, ${game.wrong} wrong` : ''} in ${V.fifthGraderSeconds} seconds.`, tone: prize ? 'win' : 'lose' })}>{prize ? `Take +${prize}` : 'Continue'}</ArcadeButton>
      )}
    </>
  );
};

/**
 * Winner Winner Chicken Dinner (v7.67.1, the owner's pick): one hand of blackjack against the dealer,
 * on the spot. The deck is dealt up front and saved (useSaved), so a quit can't redeal; the dealer
 * draws to 17. Beat the dealer +300, blackjack +500, a tie +100 (prizes grow with the level).
 */
const Blackjack: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [deck] = useSaved('deck', () => Array.from({ length: V.blackjackDeck }, () => drawCard()));
  const [hits, setHits] = useSaved('hits', 0);
  const [stood, setStood] = useSaved('stood', false);
  const mine = blackjackHands(deck, hits, false).player;
  const myTotal = blackjackTotal(mine);
  const over = stood || myTotal >= V.blackjackTarget;
  const { player, dealer } = blackjackHands(deck, hits, over);
  const result = over ? blackjackResult(player, dealer) : null;
  const prize = result ? blackjackPrize(result) : 0;
  const card = (c: number | null, i: number, fresh: boolean) => (
    <div key={i} className={`gb-playcard is-small ${c === null ? 'is-back' : ''} ${fresh ? 'level-stage-in' : ''}`}
      aria-label={c === null ? 'Face-down card' : `Card ${cardFace(c)}`}>{c === null ? '' : cardFace(c)}</div>
  );
  const hit = () => { if (over) return; soundService.playTileClick(); setHits(hits + 1); };
  const stand = () => { if (over) return; soundService.playTileClick(); setStood(true); };
  const dTotal = blackjackTotal(dealer);
  const lines: Record<string, { headline: string; detail: string }> = {
    natural: { headline: `BLACKJACK! +${prize}`, detail: 'Twenty-one with your first two cards. Winner winner, chicken dinner!' },
    win: { headline: `CHICKEN DINNER! +${prize}`, detail: dTotal > V.blackjackTarget ? `The dealer busted with ${dTotal}. You stood on ${myTotal}.` : `Your ${myTotal} beat the dealer's ${dTotal}.` },
    push: { headline: `A TIE: +${prize}`, detail: `You both had ${myTotal}. The house gives you a little something.` },
    lose: { headline: 'THE DEALER WINS', detail: `The dealer's ${dTotal} beat your ${myTotal}. No chicken tonight.` },
    bust: { headline: `BUST! ${myTotal}`, detail: 'You went over 21. No chicken tonight.' },
  };
  return (
    <>
      <Rules chips={[
        { icon: '🍗', value: `+${V.blackjackWin}`, label: 'beat the dealer', tone: 'good' },
        { icon: '🃏', value: `+${V.blackjackNatural}`, label: 'blackjack', tone: 'good' },
        { icon: '🤝', value: `+${V.blackjackPush}`, label: 'a tie', tone: 'good' },
      ]}>Get closer to 21 than the dealer without going over. J, Q, K count 10; an A counts 11 or 1.</Rules>
      <Stage scene="felt" className="gap-4">
      <div className="w-full flex flex-col gap-4 px-3" aria-live="polite">
        <div className="flex items-center gap-2">
          <span className="osd-text text-base text-[#e8c98a] w-16 text-left">DEALER</span>
          <div className="flex gap-1.5 flex-wrap">{(over ? dealer : [dealer[0], null]).map((c, i) => card(c, i, over && i >= 1))}</div>
          {over && <span className="gb-total font-display text-xl ml-auto">{dTotal}</span>}
        </div>
        <div className="gb-felt-line" aria-hidden="true">DEALER STANDS ON {V.blackjackDealerStands ?? 17}</div>
        <div className="flex items-center gap-2">
          <span className="osd-text text-base text-[#e8c98a] w-16 text-left">YOU</span>
          <div className="flex gap-1.5 flex-wrap">{player.map((c, i) => card(c, i, i >= 2 && i === player.length - 1))}</div>
          <span className={`gb-total font-display text-xl ml-auto ${myTotal > V.blackjackTarget ? 'is-bust' : ''}`}>{myTotal}</span>
        </div>
      </div>
      </Stage>
      {!over ? (
        <div className="grid grid-cols-2 gap-2 w-full">
          <ArcadeButton kind="choice" onClick={hit}>Hit</ArcadeButton>
          <ArcadeButton kind="choice" onClick={stand}>Stand</ArcadeButton>
        </div>
      ) : (
        <>
 <Status tone={prize ? 'good' : 'bad'}>{lines[result!].headline}</Status>
          <ArcadeButton kind={prize ? 'go' : 'quiet'} className="w-full" onClick={() => onResolve({ points: prize, headline: lines[result!].headline, detail: lines[result!].detail, tone: prize ? 'win' : 'lose' })}>{prize ? `Take +${prize}` : 'Continue'}</ArcadeButton>
        </>
      )}
    </>
  );
};

/**
 * Gump Luck (v7.67.1, the owner's ask: something to tap): a box of chocolates. Tap one to unwrap it.
 * What's inside is rolled when the box opens and saved, so a quit can't reroll it; 25% each.
 */
const GUMP_SHOW: Record<GumpPrize, { icon: string; label: React.ReactNode }> = {
  time: { icon: '⏱️', label: <>+{TIME_BONUS.rescue}<Sec /></> },
  points: { icon: '💰', label: 'POINTS' },
  shuffle: { icon: '🔀', label: '+1 SHUFFLE' },
  empty: { icon: '🫥', label: 'EMPTY' },
};
const GUMP_FOIL = ['gump-foil-gold', 'gump-foil-ruby', 'gump-foil-violet', 'gump-foil-teal', 'gump-foil-rose', 'gump-foil-copper'];
/**
 * v8.4.0 (the owner: it took more than one tap, and it looked unfinished and old): a sampler box on the table, six
 * foil-wrapped chocolates in paper cups. The first touch tears the foil open (pointerdown, about 0.4 sec, a crinkle
 * and a buzz), the prize pops up on a plaque, and the other five turn over to show what was in them. The picked
 * prize is still rolled once when the card opens (gumpRoll, 25% each) and saved; the other five are dealt for show.
 */
const GumpBox: React.FC<{ onResolve: (r: GambleResult) => void; extra?: Record<string, unknown> }> = ({ onResolve, extra }) => {
  // Point prizes grow with the level (prizeFor); the box shows what it really pays.
  const pts = prizeFor(V.gumpLuckPoints, Number(extra?.level) || 1);
  const [prize] = useSaved<GumpPrize>('prize', () => gumpRoll());
  const [others] = useSaved<GumpPrize[]>('others', () => Array.from({ length: V.gumpLuckChocolates }, () => gumpRoll()));
  const [picked, setPicked] = useSaved<number | null>('picked', null);
  const [tearing, setTearing] = useState<number | null>(null);
  const [revealAll, setRevealAll] = useState(picked !== null);
  const pick = (i: number) => {
    if (picked !== null || tearing !== null) return;
    soundService.playUnwrap?.(); soundService.haptic?.([12, 30, 18]);
    setTearing(i);
    setPicked(i);
    setTimeout(() => { setTearing(null); prize === 'empty' ? soundService.playInvalidWord() : soundService.playMilestone(); }, 380);
    setTimeout(() => setRevealAll(true), 900);
  };
  const prizeAt = (i: number): GumpPrize => i === picked ? prize : others[i] ?? 'empty';
  const result: GambleResult =
    prize === 'time' ? { seconds: TIME_BONUS.rescue, headline: `+${TIME_BONUS.rescue} SECONDS`, detail: 'A clock-shaped chocolate. Tastes like extra time.', tone: 'win' }
    : prize === 'points' ? { points: V.gumpLuckPoints, headline: `+${pts} POINTS`, detail: 'A gold-foil truffle. Sweet!', tone: 'win' }
    : prize === 'shuffle' ? { shuffles: 1, headline: '+1 SHUFFLE', detail: 'A nut cluster. Shake things up: you get one more shuffle.', tone: 'win' }
    : { headline: 'EMPTY WRAPPER', detail: 'Somebody already ate this one. Just the paper cup and a smudge of cocoa.', tone: 'lose' };
  const opened = picked !== null && tearing === null;
  return (
    <>
      <EventChips chips={[
        { icon: '⏱️', value: `+${TIME_BONUS.rescue}`, label: 'sec', tone: 'good' },
        { icon: '💰', value: `+${pts}`, label: 'points', tone: 'good' },
        { icon: '🔀', value: '+1', label: 'shuffle', tone: 'good' },
        { icon: '🫥', value: '0', label: 'empty', tone: 'bad' },
      ]} />
      <div className="gump-box" data-testid="gump-box">
        <div className="gump-lid-label" aria-hidden="true">ASSORTED · {V.gumpLuckChocolates} PIECES</div>
        <div className="gump-tray">
          {Array.from({ length: V.gumpLuckChocolates }, (_, i) => {
            const mine = picked === i;
            const showing = mine ? opened : revealAll;
            const p = prizeAt(i);
            return (
              <button key={i} type="button" data-testid="gump-chocolate" data-open={showing ? 'true' : undefined}
                disabled={picked !== null}
                onPointerDown={e => { e.preventDefault(); pick(i); }}
                onClick={() => pick(i)}
                aria-label={showing ? `Chocolate ${i + 1}: ${p}` : `Chocolate ${i + 1}, wrapped`}
                className={`gump-cup ${mine ? 'gump-mine' : ''} ${picked !== null && !mine ? 'gump-passed' : ''}`}>
                <span className={`gump-choc ${showing ? 'gump-open' : ''} ${mine && tearing === i ? 'gump-tear' : ''}`}>
                  {!showing && <span className={`gump-foil ${GUMP_FOIL[i % GUMP_FOIL.length]}`} aria-hidden="true"><i /><i /></span>}
                  {showing && <span className="gump-prize" aria-hidden="true"><b>{GUMP_SHOW[p].icon}</b><small>{GUMP_SHOW[p].label}</small></span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {!opened
        ? <p className="osd-text text-base text-slate-200" aria-live="polite">{tearing !== null ? 'UNWRAPPING…' : 'TAP A CHOCOLATE TO UNWRAP IT'}</p>
        : <>
            <div className={`gump-plaque ${prize === 'empty' ? 'gump-plaque-empty' : ''}`} data-testid="gump-result">
              <span className="gump-plaque-icon" aria-hidden="true">{GUMP_SHOW[prize].icon}</span>
              <span><b>{result.headline}</b><small>{result.detail}</small></span>
            </div>
            <ArcadeButton color={prize === 'empty' ? 'slate' : 'green'} className="w-full" data-testid="gump-take" onClick={() => onResolve({ ...result, shown: true })}>{prize === 'empty' ? 'Continue' : `Take ${prize === 'points' ? `+${pts}` : prize === 'time' ? `+${TIME_BONUS.rescue} sec` : '+1 shuffle'}`}</ArcadeButton>
          </>}
    </>
  );
};

/**
 * Fortune's Favor (v7.72.5, the owner's ask: shake it, don't just tell me): a Magic 8-Ball. Shake it
 * (tap the ball or the button) 3 times, the answer floats up through the murk in its window, then
 * take it. The answer is rolled when the card opens and saved, so a quit can't reroll it.
 */
const FortuneBall: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [roll] = useSaved<{ kind: FortuneKind; answer: number }>('roll', () => fortuneRoll());
  const [shakes, setShakes] = useSaved<number>('shakes', 0);
  const [shaking, setShaking] = useState(false);
  const [risen, setRisen] = useState(shakes >= V.fortuneShakes);
  const done = shakes >= V.fortuneShakes;
  const answer = FORTUNE_ANSWERS[roll.kind][roll.answer % FORTUNE_ANSWERS[roll.kind].length];
  const points = fortunePoints(roll.kind);
  useEffect(() => {
    if (!done || risen) return;
    const t = setTimeout(() => { setRisen(true); if (points > 0) soundService.playMilestone(); }, 1500);
    return () => clearTimeout(t);
  }, [done, risen, points]);
  const shake = () => {
    if (done || shaking) return;
    soundService.playTileClick(); try { navigator.vibrate?.(30); } catch { /* */ }
    setShaking(true); setTimeout(() => setShaking(false), 450);
    setShakes(shakes + 1);
  };
  const headline = points < 0 ? `${points} POINTS` : `+${points} POINTS`;
  const detail = roll.kind === 'lose' ? `"${answer.toLowerCase().replace(/^./, c => c.toUpperCase())}." The ball takes ${-points} points.`
    : `"${answer.toLowerCase().replace(/^./, c => c.toUpperCase())}." You gain ${points} points.`;
  return (
    <>
      <Rules chips={[
        { icon: '👍', value: `+${V.fortuneWin}`, label: 'yes', tone: 'good' },
        { icon: '🌟', value: `+${V.fortuneJackpot}`, label: 'without a doubt', tone: 'good' },
        { icon: '👎', value: `−${V.fortuneLose}`, label: 'not so good', tone: 'bad' },
      ]}>Ask it anything, then shake it {V.fortuneShakes} times.</Rules>
      <Stage scene="velvet">
      <button type="button" data-testid="eight-ball" onClick={shake} disabled={done} aria-label={done ? `The 8-Ball says: ${answer}` : `Shake the 8-Ball (${shakes} of ${V.fortuneShakes})`}
        className={`relative w-44 h-44 rounded-full select-none bg-[radial-gradient(circle_at_32%_28%,#5b6170,#1b1d24_45%,#050507_75%)] shadow-[0_12px_28px_rgba(0,0,0,0.7),inset_0_-10px_24px_rgba(0,0,0,0.8)] ring-2 ring-white/10 ${shaking ? 'cereal-shake' : ''} ${done ? '' : 'active:scale-95'}`}>
        <span className="absolute top-5 left-9 w-10 h-5 rounded-full bg-white/25 blur-[3px] rotate-[-25deg]" aria-hidden="true" />
        <span className="absolute inset-0 m-auto w-24 h-24 rounded-full bg-[radial-gradient(circle,#0b1f4d,#030712_75%)] ring-4 ring-black flex items-center justify-center overflow-hidden" aria-hidden="true">
          {!done && <span className="w-14 h-14 rounded-full bg-white text-black font-display text-4xl leading-none flex items-center justify-center">8</span>}
          {done && (
            <span className={`relative flex items-center justify-center transition-all duration-[1400ms] ease-out ${risen ? 'opacity-100 scale-100 blur-0' : 'opacity-0 scale-75 blur-sm'}`}
              style={{ width: 84, height: 74 }}>
              <span className="absolute inset-0 bg-[#2f5bd6]" style={{ clipPath: 'polygon(50% 100%, 0 0, 100% 0)' }} />
              <span className="relative -mt-4 px-3 text-center font-display text-[9px] leading-[1.05] text-white/90">{answer}</span>
            </span>
          )}
        </span>
      </button>
      <div className="flex items-center gap-2" aria-hidden="true">
        {Array.from({ length: V.fortuneShakes }, (_, i) => <span key={i} className={`w-3 h-3 rounded-full ${i < shakes ? 'bg-[#e8c766]' : 'bg-white/15'}`} />)}
      </div>
      </Stage>
      {!done ? (
        <>
          <ArcadeButton kind="main" className="w-full" onClick={shake}>🎱 Shake it! ({shakes}/{V.fortuneShakes})</ArcadeButton>
        </>
      ) : !risen ? (
        <Status>THE ANSWER IS RISING…</Status>
      ) : (
        <>
          <Status tone={points > 0 ? 'good' : 'bad'}>{answer} · {headline}</Status>
          <ArcadeButton kind={points > 0 ? 'go' : 'quiet'} className="w-full" onClick={() => onResolve({ points, headline, detail, tone: points > 0 ? 'win' : 'lose' })}>
            {points > 0 ? `Take +${points}` : 'Continue'}
          </ArcadeButton>
        </>
      )}
    </>
  );
};

/**
 * 📊 Survey Says! (v7.74.0, Family Feud): "We surveyed your tiles..." The board hides the top 5
 * answers (the longest everyday words the tiles can spell), shown only as letter counts. Spell
 * words to flip them: a word fills an open slot of its length. A word that isn't real, or fits no
 * open slot, is a strike (❌); three strikes or the clock ends it. Uses your own tiles, or deals a
 * fresh board when they're too thin. The board and progress are saved, so a quit can't redeal.
 */
type SurveyDeal = { letters: string[]; lengths: number[]; examples: string[]; fresh: boolean };
type SurveyProgress = { left: number; found: (string | null)[]; xs: number; over: boolean };
const SurveySays: React.FC<{ onResolve: (r: GambleResult) => void; hand?: (Tile | null)[] }> = ({ onResolve, hand }) => {
  const [deal, setDeal] = useSaved<SurveyDeal | null>('surveyDeal', null);
  const [progress, setProgress] = useSaved<SurveyProgress | null>('survey', null);
  const live = useRef<SurveyProgress | null>(progress);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [, setFrame] = useState(0);
  // Deal the board: your tiles if they can fill it, else a fresh 8-tile board that can.
  useEffect(() => {
    if (deal) return;
    let alive = true;
    (async () => {
      const own = (hand ?? []).filter((t): t is Tile => !!t).map(t => t.letter);
      let letters = own, fresh = false;
      let board = own.length >= 3 ? surveyBoard(await dictionaryService.playableWords(own)) : null;
      for (let k = 0; !board && k < 30; k++) {
        letters = dealNewHand(createTileBag()).hand.map(t => t.letter); fresh = true;
        board = surveyBoard(await dictionaryService.playableWords(letters));
      }
      if (!alive || !board) return;
      setDeal({ letters, lengths: board.lengths, examples: board.examples, fresh });
      const p: SurveyProgress = { left: V.surveySeconds * 1000, found: board.lengths.map(() => null), xs: 0, over: false };
      live.current = p; setProgress(p);
    })();
    return () => { alive = false; };
  }, [deal]); // eslint-disable-line react-hooks/exhaustive-deps
  const end = () => { const s = live.current; if (!s || s.over) return; s.over = true; setProgress({ ...s }); soundService.playMilestone(); };
  // The clock (saved every second, so a resume keeps the time left).
  useEffect(() => {
    if (!progress || progress.over) return;
    let last = performance.now(), saveIn = 1000;
    const t = setInterval(() => {
      const s = live.current; if (!s || s.over) return;
      const now = performance.now(); s.left = Math.max(0, s.left - (now - last)); saveIn -= now - last; last = now;
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      if (s.left <= 0) end(); else setFrame(f => f + 1);
    }, 100);
    return () => clearInterval(t);
  }, [!!progress, progress?.over]); // eslint-disable-line react-hooks/exhaustive-deps
  const tiles = React.useMemo(() => (deal ? gateTiles(deal.letters) : []), [deal]);
  const strike = (why: string) => {
    const s = live.current!; s.xs += 1; soundService.playInvalidWord(); buzz(80);
    setFlash(`❌ ${why}`); setProgress({ ...s });
    if (s.xs >= V.surveyStrikes) end();
  };
  const submit = async (word: string) => {
    const s = live.current; if (!s || s.over || !deal) return;
    if (s.found.includes(word)) { setFlash(`${word} is already up there`); return; }
    setBusy(true);
    const ok = await dictionaryService.isValidWord(word.toLowerCase());
    setBusy(false);
    if (s.over) return;
    if (!ok) { strike(`${word}? Not a word`); return; }
    const slot = surveySlotFor(deal.lengths, s.found, word);
    if (slot < 0) { strike(`${word}: not on the board`); return; }
    s.found = s.found.map((w, i) => (i === slot ? word : w));
    soundService.playTileClick(); buzz([15, 30, 15]);
    setFlash(`📊 SURVEY SAYS... ${word}! +${V.surveyPrizes[slot]}`);
    setProgress({ ...s });
    if (s.found.every(Boolean)) end();
  };
  if (!deal || !progress) return <p className="osd-text text-lg text-slate-300 animate-pulse">WE SURVEYED 100 TILES…</p>;
  const s = live.current ?? progress;
  const pay = surveyPayout(s.found);
  const cleared = s.found.every(Boolean);
  return (
    <>
      <p className="gb-rule parchment-panel survey-rules-short">Spell a word to flip the slot of its length. {V.surveyStrikes} ❌ and you're out.</p>
      <p className="gb-rule parchment-panel" data-testid="survey-rules">{deal.fresh ? 'Your tiles were a little thin, so here\'s a fresh board. ' : ''}The board hides {deal.lengths.length} words these tiles can spell, longest on top. Spell a word with that many letters to flip its slot. A fake word, or one that fits no open slot, is a strike. {V.surveyStrikes} strikes and you're out.</p>
      <div className="w-full flex justify-between items-baseline">
        <span className="font-display text-xl text-[#ffe2a0]">+{pay}</span>
        <span className="text-xl tracking-widest" aria-label={`${s.xs} of ${V.surveyStrikes} strikes`}>{Array.from({ length: V.surveyStrikes }, (_, i) => <span key={i} className={i < s.xs ? 'opacity-100' : 'opacity-20'}>❌</span>)}</span>
        {!s.over && <span className="osd-text text-xl text-white tabular-nums">{Math.ceil(s.left / 1000)}<Sec /></span>}
      </div>
      <ol className="w-full grid gap-1.5" data-testid="survey-board">
        {deal.lengths.map((len, i) => {
          const w = s.found[i];
          const missed = s.over && !w;
          return (
            <li key={i} className={`survey-slot flex items-center gap-2 rounded-lg px-2.5 py-1.5 ring-2 ${w ? 'bg-[#3a2a10] ring-[#e8c766] level-stage-in' : missed ? 'bg-crt-950 ring-white/15' : 'bg-[#24160b] ring-[#8a6a3a]'}`}>
              <span className="w-6 h-6 rounded-full bg-[#e8c98a] text-crt-900 font-display text-sm grid place-items-center shrink-0">{i + 1}</span>
              <span className={`flex-1 font-tile font-extrabold tracking-widest ${w ? 'text-white text-xl' : missed ? 'text-slate-400 text-lg' : 'text-[#e8c98a] text-lg'}`}>
                {w ?? (missed ? deal.examples[i] : `${len} LETTERS`)}
              </span>
              <span className={`font-display text-lg ${w ? 'text-[#ffe2a0]' : 'text-slate-500'}`}>{V.surveyPrizes[i]}</span>
            </li>
          );
        })}
      </ol>
      {!s.over ? (
        <WordPad tiles={tiles} busy={busy} flash={flash} onSubmit={submit} />
      ) : (
        <>
          <Status tone={pay ? 'good' : 'bad'}>{cleared ? `CLEAN SWEEP! +${pay}` : pay ? `+${pay} POINTS` : 'THE BOARD STAYS DARK'}</Status>
          {!cleared && <p className="text-slate-300 text-sm leading-snug">The grey answers are examples of what fit: any real word of that length would have counted.</p>}
          <ArcadeButton kind={pay ? 'go' : 'quiet'} className="w-full" onClick={() => onResolve({ points: pay,
            headline: cleared ? `CLEAN SWEEP! +${pay}` : pay ? `+${pay} POINTS` : 'NO ANSWERS',
            detail: `${s.found.filter(Boolean).length} of ${deal.lengths.length} answers found${cleared ? `, plus +${V.surveyClear} for clearing the board` : ''}.${s.found.some(Boolean) ? ` ${s.found.filter(Boolean).join(', ')}.` : ''}`,
            tone: pay ? 'win' : 'lose' })}>{pay ? `Take +${pay}` : 'Continue'}</ArcadeButton>
        </>
      )}
    </>
  );
};

// ⭕ Center Square (v7.79.0, the owner's redesign): Hollywood Squares in its own card. A 3x3 board, a
// fresh 8-tile hand (used tiles refill from the bag, no shuffle), 9 words and 60 seconds while the
// run's clock waits. Each word fills the hardest open square it fits; a fake word or one that fits
// nothing uses the turn. Every filled square pays a flat amount (a prize: grows with the level).
interface SquaresDeal { board: string[]; hand: string[]; bag: string[] }
interface SquaresProgress { left: number; got: boolean[]; words: (string | null)[]; turns: number; over: boolean }
const CenterSquareCard: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [deal, setDeal] = useSaved<SquaresDeal | null>('squaresDeal', null);
  const [progress, setProgress] = useSaved<SquaresProgress | null>('squares', null);
  const live = useRef<SquaresProgress | null>(progress);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [lit, setLit] = useState<number | null>(null);
  const [, setFrame] = useState(0);
  useEffect(() => {
    if (deal) return;
    const { hand, tileBag } = dealNewHand(createTileBag());
    setDeal({ board: centerSquareDeal(), hand: hand.map(t => t.letter), bag: tileBag });
    const p: SquaresProgress = { left: V.centerSquareSeconds * 1000, got: Array(9).fill(false), words: Array(9).fill(null), turns: 0, over: false };
    live.current = p; setProgress(p);
  }, [deal]); // eslint-disable-line react-hooks/exhaustive-deps
  const end = () => { const s = live.current; if (!s || s.over) return; s.over = true; setProgress({ ...s }); soundService.playMilestone(); };
  useEffect(() => {
    if (!progress || progress.over) return;
    let last = performance.now(), saveIn = 1000;
    const t = setInterval(() => {
      const s = live.current; if (!s || s.over) return;
      const now = performance.now(); s.left = Math.max(0, s.left - (now - last)); saveIn -= now - last; last = now;
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      if (s.left <= 0) end(); else setFrame(f => f + 1);
    }, 100);
    return () => clearInterval(t);
  }, [!!progress, progress?.over]); // eslint-disable-line react-hooks/exhaustive-deps
  const tiles = React.useMemo(() => (deal ? gateTiles(deal.hand) : []), [deal]);
  // Used tiles go; the hand tops back up to 8 from the bag (no shuffles in here).
  const refill = (word: string) => {
    if (!deal) return;
    const hand = [...deal.hand];
    for (const l of word) { const i = hand.indexOf(l); if (i >= 0) hand.splice(i, 1); }
    const bag = [...deal.bag];
    while (hand.length < 8 && bag.length) hand.push(bag.shift()!);
    setDeal({ ...deal, hand, bag });
  };
  const spendTurn = (s: SquaresProgress) => {
    s.turns += 1;
    setProgress({ ...s });
    if (s.turns >= V.centerSquareTurns || s.got.every(Boolean)) end();
  };
  const submit = async (word: string) => {
    const s = live.current; if (!s || s.over || !deal) return;
    setBusy(true);
    const ok = await dictionaryService.isValidWord(word.toLowerCase());
    setBusy(false);
    if (s.over) return;
    if (!ok) { soundService.playInvalidWord(); buzz(80); setFlash(`❌ ${word}? Not a word. That's a turn.`); spendTurn(s); return; }
    refill(word);
    const slot = centerSquareFill(deal.board, s.got, word);
    if (slot === null) { soundService.playInvalidWord(); setFlash(`${word} fits no open square. That's a turn.`); spendTurn(s); return; }
    const linesBefore = centerSquareDoneLines(s.got).length;
    s.got = s.got.map((g, i) => g || i === slot);
    s.words = s.words.map((w, i) => (i === slot ? word : w));
    const newLines = centerSquareDoneLines(s.got).length - linesBefore;
    const fullNow = s.got.every(Boolean);
    if (newLines || fullNow) { soundService.playPowerUp(); buzz([20, 40, 20, 40, 60]); } else { soundService.playTileClick(); buzz([15, 30, 15]); }
    setLit(slot); setTimeout(() => setLit(l => (l === slot ? null : l)), 900);
    setFlash(fullNow ? `⭕ FULL BOARD! +${V.centerSquareFullBonus} MORE`
      : newLines ? `⭕ ${word}: ${newLines > 1 ? `${newLines} LINES` : 'LINE'}! +${V.centerSquarePerSquare + newLines * V.centerSquareLineBonus}`
      : `⭕ ${word}: ${CENTER_SQUARES[deal.board[slot]].label} +${V.centerSquarePerSquare}`);
    spendTurn(s);
  };
  if (!deal || !progress) return <p className="osd-text text-lg text-slate-300 animate-pulse">TAKING OUR SEATS…</p>;
  const s = live.current ?? progress;
  const filled = s.got.filter(Boolean).length;
  const pay = centerSquarePay(s.got);
  const full = filled === 9;
  const doneLines = centerSquareDoneLines(s.got);
  const inLine = new Set(doneLines.flatMap(k => CENTER_SQUARE_LINES[k]));
  return (
    <>
      {/* v8.4.5: under 700 px tall the rules shrink to one line (sq-rules-short) so the board, tiles and buttons fit. */}
      <p className="sq-rules-short osd-text text-sm text-slate-200 leading-tight">{V.centerSquareTurns} WORDS · {V.centerSquareSeconds} SEC · +{V.centerSquarePerSquare} A SQUARE · +{V.centerSquareLineBonus} A LINE</p>
      <p className="sq-rules text-slate-200 text-sm leading-snug [@media(max-height:700px)]:text-xs">{V.centerSquareTurns} words, {V.centerSquareSeconds} seconds, no shuffles (your clock waits). Each word fills one square it fits: +{V.centerSquarePerSquare} a square, +{V.centerSquareLineBonus} a line of three, +{V.centerSquareFullBonus} for the full board. A miss still uses a word.</p>
      <div className="w-full flex flex-wrap justify-between items-baseline gap-x-2 gap-y-0.5">
        <span className="font-display text-xl text-[#ffe2a0]" data-testid="squares-pay">+{pay}</span>
        <span className="osd-text text-xl text-slate-200" data-testid="squares-turns">WORD {Math.min(s.turns + 1, V.centerSquareTurns)}/{V.centerSquareTurns}</span>
        <span className="osd-text text-xl text-[#8fe0a5]" data-testid="squares-lines">{doneLines.length} {doneLines.length === 1 ? 'LINE' : 'LINES'}</span>
        {!s.over && <span className="osd-text text-xl text-white tabular-nums">{Math.ceil(s.left / 1000)}<Sec /></span>}
      </div>
      <div className="w-full grid grid-cols-3 gap-1.5" data-testid="squares-board">
        {deal.board.map((id, i) => {
          const done = s.got[i];
          return (
            <div key={i} aria-label={`${CENTER_SQUARES[id].label}${done ? `: filled by ${s.words[i]}` : ': open'}`}
              className={`sq-square min-w-0 min-h-[3.75rem] [@media(max-height:700px)]:min-h-[3rem] rounded-lg px-1 py-1.5 flex flex-col items-center justify-center text-center ring-2 transition-transform ${done ? (inLine.has(i) ? 'bg-neon-green/20 ring-neon-green shadow-[0_0_12px_rgba(61,255,140,0.6)]' : 'bg-neon-yellow/20 ring-neon-yellow') : i === 4 ? 'bg-[#3a1d14] ring-[#c9774a]/80' : 'bg-[#24160b] ring-[#8a6a3a]/80'} ${lit === i ? 'scale-105 level-stage-in' : ''}`}>
              {done ? (
                <>
                  <span className="font-display text-2xl leading-none text-[#ffe2a0]" aria-hidden="true">⭕</span>
                  <span className="font-tile font-extrabold text-xs leading-tight text-white mt-0.5 break-all">{s.words[i]}</span>
                </>
              ) : (
                <span className={`sq-label osd-text text-[15px] leading-[1.05] ${i === 4 ? 'text-[#f0a27a]' : 'text-[#f3e2b8]'}`}>{CENTER_SQUARES[id].label}</span>
              )}
            </div>
          );
        })}
      </div>
      {!s.over ? (
        <WordPad tiles={tiles} busy={busy} flash={flash} onSubmit={submit} />
      ) : (
        <>
          <p className="font-display text-2xl text-[#8fe0a5]">{full ? `FULL BOARD! +${pay}` : pay ? `${filled} SQUARES: +${pay}` : 'NOT ONE SQUARE'}</p>
          {pay > 0 && <p className="osd-text text-lg leading-tight text-slate-300" data-testid="squares-breakdown">{filled} x {V.centerSquarePerSquare}{doneLines.length ? ` + ${doneLines.length} ${doneLines.length === 1 ? 'line' : 'lines'} x ${V.centerSquareLineBonus}` : ''}{full ? ` + full board ${V.centerSquareFullBonus}` : ''}</p>}
          <ArcadeButton kind={pay ? 'go' : 'quiet'} className="w-full" onClick={() => onResolve({ points: pay,
            headline: full ? `FULL BOARD! +${pay}` : pay ? `${filled} SQUARES: +${pay}` : 'NO SQUARES',
            detail: `${filled} of 9 squares filled, +${V.centerSquarePerSquare} each${doneLines.length ? `; ${doneLines.length} ${doneLines.length === 1 ? 'line' : 'lines'}, +${V.centerSquareLineBonus} each` : ''}${full ? `; full board +${V.centerSquareFullBonus}` : ''}.${s.words.some(Boolean) ? ` ${s.words.filter(Boolean).join(', ')}.` : ''}`,
            tone: pay ? 'win' : 'lose' })}>{pay ? `Take +${pay}` : 'Continue'}</ArcadeButton>
        </>
      )}
    </>
  );
};


// ---------------------------------------------------------------------------------------------------------
// 🐠 Fish Are Friends, Not Food (v8.6.0, the owner's pick). 30 seconds at the pond: drag the hook to a depth,
// a fish that swims into it lands in your bucket, then spell words with the catch. Everything is dealt once
// (dealPond) and the run is saved every second, so a quit can't redeal the pond.
// ---------------------------------------------------------------------------------------------------------
interface BucketFish { id: number; letter: string; gold: boolean }
interface PondProgress { left: number; bucket: BucketFish[]; taken: number[]; catches: number; pay: number; words: { word: string; pay: number }[] }
const LANE_Y = [24, 52, 80]; // % of the pond's height
const FishPond: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [phase, setPhase] = useSaved<'ready' | 'fishing' | 'done'>('phase', 'ready');
  const [deal] = useSaved<PondDeal>('pond', () => dealPond());
  const [progress, setProgress] = useSaved<PondProgress>('pondProgress', () => ({
    left: V.fishSeconds * 1000, bucket: deal.starter.map((letter, i) => ({ id: -1 - i, letter, gold: false })), taken: [], catches: 0, pay: 0, words: [],
  }));
  const live = useRef<PondProgress>(progress);
  const hook = useRef({ lane: 1, reelUntil: 0, tangledUntil: 0, reeling: null as PondFish | null });
  const [picked, setPicked] = useState<number[]>([]);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, setFrame] = useState(0);
  const pond = useRef<HTMLDivElement>(null);
  const finish = () => { setProgress({ ...live.current }); setPhase('done'); soundService.playMilestone(); };
  useEffect(() => {
    if (phase !== 'fishing') return;
    let last = performance.now(), saveIn = 1000;
    const t = setInterval(() => {
      const s = live.current; const h = hook.current;
      const now = performance.now(); const dt = now - last; last = now;
      s.left = Math.max(0, s.left - dt); saveIn -= dt;
      const elapsed = V.fishSeconds * 1000 - s.left;
      if (h.reeling && elapsed >= h.reelUntil) {
        const f = h.reeling; h.reeling = null;
        if (f.kind === 'boot') setFlash('👢 An old boot. Back in it goes.');
        else if (s.bucket.length < V.fishBucket) {
          s.bucket = [...s.bucket, { id: f.id, letter: f.letter, gold: f.kind === 'gold' }];
          s.catches += 1; s.pay += V.fishPerCatch;
          soundService.playTileClick(); buzz(15);
          setFlash(`${f.kind === 'gold' ? '⭐ A golden ' : '🐟 '}${f.letter}! +${V.fishPerCatch}`);
        }
      } else if (!h.reeling && elapsed >= h.tangledUntil && s.bucket.length < V.fishBucket) {
        const f = fishBiting(deal.fish, elapsed, h.lane, s.taken);
        if (f) {
          s.taken = [...s.taken, f.id];
          if (f.kind === 'puffer') { h.tangledUntil = elapsed + V.fishTangleMs; soundService.playInvalidWord(); buzz([60, 30, 60]); setFlash(`🐡 Tangled! Your line is stuck for ${V.fishTangleMs / 1000} sec.`); }
          else { h.reeling = f; h.reelUntil = elapsed + V.fishReelMs; }
        }
      }
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      if (s.left <= 0) { clearInterval(t); finish(); } else setFrame(f => f + 1);
    }, 33);
    return () => clearInterval(t);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const aim = (clientY: number) => {
    const box = pond.current?.getBoundingClientRect(); if (!box) return;
    const y = ((clientY - box.top) / box.height) * 100;
    hook.current.lane = LANE_Y.reduce((best, ly, i) => (Math.abs(ly - y) < Math.abs(LANE_Y[best] - y) ? i : best), 0);
    setFrame(f => f + 1);
  };
  const s = live.current;
  const word = picked.map(id => s.bucket.find(b => b.id === id)?.letter ?? '').join('');
  const toggle = (id: number) => { if (phase === 'done') return; soundService.playTileClick(); setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id])); };
  const throwBack = () => { if (!picked.length) return; s.bucket = s.bucket.filter(b => !picked.includes(b.id)); setPicked([]); setProgress({ ...s }); setFlash('🌊 Back in the pond.'); };
  const submit = async () => {
    if (word.length < 3 || phase === 'done') return;
    setBusy(true);
    const ok = await dictionaryService.isValidWord(word.toLowerCase());
    setBusy(false);
    if (!ok) { soundService.playInvalidWord(); buzz(60); setFlash(`${word}? Not a word. Nothing lost.`); return; }
    const gold = picked.some(id => s.bucket.find(b => b.id === id)?.gold);
    const pay = wordPay(word, V.fishPerPoint, gold);
    s.bucket = s.bucket.filter(b => !picked.includes(b.id)); s.pay += pay; s.words = [...s.words, { word, pay }];
    setPicked([]); setProgress({ ...s });
    soundService.playValidWord(word.length); buzz([15, 30, 15]);
    setFlash(`${gold ? '⭐ ' : ''}${word}! +${pay}`);
  };
  const elapsed = V.fishSeconds * 1000 - s.left;
  const h = hook.current;
  const tangled = elapsed < h.tangledUntil;
  const hookY = h.reeling ? LANE_Y[h.lane] * Math.max(0, (h.reelUntil - elapsed) / V.fishReelMs) : LANE_Y[h.lane];
  const full = s.bucket.length >= V.fishBucket;
  return (
    <>
      <EventChips chips={[
        { icon: '🐟', value: `+${V.fishPerCatch}`, label: 'a fish', tone: 'good' },
        { icon: '🔤', value: `x${V.fishPerPoint}`, label: 'word pts', tone: 'good' },
        { icon: '🐡', value: `−${V.fishTangleMs / 1000}s`, label: 'tangled', tone: 'bad' },
        { icon: '⏱', value: `${V.fishSeconds}s`, label: 'to fish', tone: 'info' },
      ]} />
      {phase === 'ready' && <p className="gb-rule parchment-panel" data-testid="fish-rules">Drag up and down on the pond to move your hook. A fish that swims into it lands in your bucket. Common letters swim near the top; rare ones swim deep and fast. Spell words with your catch: each pays {V.fishPerPoint} for every letter point, times the length bonus. ⭐ Golden fish make a word x2. Bucket full? Pick a fish and tap Toss.</p>}
      <div ref={pond} data-testid="fish-pond" className="ev-board ev-grow pond relative w-full min-h-48 rounded-xl overflow-hidden select-none touch-none"
        onPointerDown={e => { e.preventDefault(); aim(e.clientY); }} onPointerMove={e => { if (e.buttons || e.pointerType === 'touch') aim(e.clientY); }}>
        {LANE_Y.map((y, i) => <div key={i} className={`pond-lane ${i === h.lane && phase === 'fishing' ? 'pond-lane-on' : ''}`} style={{ top: `${y}%` }} aria-hidden="true" />)}
        {phase === 'fishing' && deal.fish.map(f => {
          if (s.taken.includes(f.id)) return null;
          const x = fishX(f, elapsed); if (x === null) return null;
          return (
            <span key={f.id} className={`pond-fish ${f.ltr ? 'pond-fish-ltr' : ''} pond-${f.kind}`} style={{ left: `${x}%`, top: `${LANE_Y[f.lane]}%` }} aria-hidden="true">
              {f.kind === 'puffer' ? '🐡' : f.kind === 'boot' ? '👢' : <><b>{f.letter}</b><sub>{letterPoints(f.letter)}</sub></>}
            </span>
          );
        })}
        {h.reeling && h.reeling.kind !== 'boot' && <span className={`pond-fish pond-${h.reeling.kind} pond-reeled`} style={{ left: `${HOOK_X}%`, top: `${hookY}%` }} aria-hidden="true"><b>{h.reeling.letter}</b><sub>{letterPoints(h.reeling.letter)}</sub></span>}
        <div className="pond-line" style={{ left: `${HOOK_X}%`, height: `${hookY}%` }} aria-hidden="true" />
        <span className={`pond-hook ${tangled ? 'pond-tangled' : ''}`} style={{ left: `${HOOK_X}%`, top: `${hookY}%` }} aria-hidden="true">{tangled ? '🐡' : '🪝'}</span>
        {phase === 'ready' && <div className="absolute inset-0 grid place-items-center text-6xl" aria-hidden="true">🎣</div>}
        {phase === 'fishing' && full && <div className="absolute inset-x-0 top-1 text-center osd-text text-base text-[#ffe2a0]">BUCKET FULL: SPELL OR THROW ONE BACK</div>}
      </div>
      <div className="ev-score"><span className="l">🐟 FISH</span><span className="n">{s.catches}</span><span className="l">POINTS</span><span className="n">+{s.pay}</span>{phase === 'fishing' && <SecsLeft ms={s.left} />}</div>
      {phase === 'ready' && <ArcadeButton color="yellow" size="lg" className="w-full" data-testid="fish-start" onClick={() => { soundService.playPowerUp(); setPhase('fishing'); }}>🎣 Cast off!</ArcadeButton>}
      {phase === 'fishing' && (
        <>
          <div className="wp-word w-full min-h-[2.6rem] rounded-lg bg-crt-950 ring-1 ring-white/15 flex items-center justify-center px-2 font-tile font-extrabold text-2xl tracking-widest text-white" data-testid="fish-word">{word || <span className="text-slate-500 text-sm font-sans font-normal">Tap fish in your bucket to spell</span>}</div>
          <p className="osd-text text-base text-[#ffe2a0] min-h-[1.25rem] leading-tight" aria-live="polite">{busy ? 'Checking…' : flash ?? ''}</p>
          <div className="grid grid-cols-8 gap-1 w-full" data-testid="fish-bucket">
            {Array.from({ length: V.fishBucket }, (_, i) => {
              const b = s.bucket[i];
              if (!b) return <div key={`e${i}`} className="aspect-square rounded-md tile-socket" />;
              const on = picked.includes(b.id);
              return (
                <button key={b.id} type="button" onPointerDown={e => { e.preventDefault(); toggle(b.id); }} aria-label={`Tile ${b.letter} with ${letterPoints(b.letter)} points${b.gold ? ', golden' : ''}`}
                  className={`relative aspect-square rounded-md grid place-items-center font-tile font-extrabold text-xl tile-3d select-none touch-none ${on ? 'bg-neon-yellow text-crt-900 -translate-y-1' : b.gold ? 'bg-[#f2c14e] text-crt-900' : 'bg-[#f6e7c1] text-crt-900'}`}>
                  {b.letter}<span className="absolute bottom-0 right-0.5 font-osd text-[0.6rem]">{letterPoints(b.letter)}</span>
                </button>
              );
            })}
          </div>
          <div className="w-full grid grid-cols-3 gap-2">
            <ArcadeButton color="slate" variant="outline" onClick={() => setPicked([])} disabled={!picked.length}>Clear</ArcadeButton>
            <ArcadeButton color="slate" variant="outline" data-testid="fish-throw" onClick={throwBack} disabled={!picked.length} aria-label="Throw the picked fish back">Toss</ArcadeButton>
            <ArcadeButton color="green" data-testid="fish-submit" onClick={submit} disabled={busy || word.length < 3}>Submit</ArcadeButton>
          </div>
        </>
      )}
      {phase === 'done' && (
        <>
          <p className="text-slate-100 text-base leading-snug" data-testid="fish-summary">{s.words.length ? `${s.words.map(w => `${w.word} +${w.pay}`).join(' · ')}` : 'No words this time.'} {s.catches ? `Plus ${s.catches} ${s.catches === 1 ? 'fish' : 'fish'} landed (+${s.catches * V.fishPerCatch}).` : ''}</p>
          <ArcadeButton kind={s.pay ? 'go' : 'quiet'} className="w-full" data-testid="fish-take" onClick={() => onResolve({ points: s.pay,
            headline: s.pay ? `+${s.pay} POINTS` : 'NOTHING BIT',
            detail: `${s.catches} fish landed (+${s.catches * V.fishPerCatch})${s.words.length ? `; ${s.words.map(w => `${w.word} +${w.pay}`).join(', ')}` : ''}.`,
            tone: s.pay ? 'win' : 'neutral' })}>{s.pay ? `Take +${s.pay}` : 'Continue'}</ArcadeButton>
        </>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------------------------------------
// 🍝 Cloudy with a Chance of Letters (v8.6.0, the owner's pick). Letters rain into an 8x6 board for 30 seconds,
// faster as it goes. Tap an empty spot to steer the falling letter into that column; tap letters anywhere on the
// board to spell. A column that overflows ends the storm early (points kept). Dealt once (dealRain) and saved.
// ---------------------------------------------------------------------------------------------------------
interface RainProgress { left: number; cols: RainCell[][]; next: number; fallCol: number; fallStart: number; pay: number; words: { word: string; pay: number }[]; topped: boolean }
const LetterRain: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [phase, setPhase] = useSaved<'ready' | 'raining' | 'done'>('phase', 'ready');
  const [drops] = useSaved<RainDrop[]>('rain', () => dealRain());
  const [progress, setProgress] = useSaved<RainProgress>('rainProgress', () => ({
    left: V.rainSeconds * 1000, cols: Array.from({ length: V.rainCols }, () => []), next: 0, fallCol: drops[0].col, fallStart: 0, pay: 0, words: [], topped: false,
  }));
  const live = useRef<RainProgress>(progress);
  const [picked, setPicked] = useState<number[]>([]);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, setFrame] = useState(0);
  const finish = () => { setProgress({ ...live.current }); setPhase('done'); soundService.playMilestone(); };
  useEffect(() => {
    if (phase !== 'raining') return;
    let last = performance.now(), saveIn = 1000;
    const t = setInterval(() => {
      const s = live.current;
      const now = performance.now(); const dt = now - last; last = now;
      s.left = Math.max(0, s.left - dt); saveIn -= dt;
      const elapsed = V.rainSeconds * 1000 - s.left;
      const lands = s.fallStart + rainDropMs(s.fallStart);
      if (elapsed >= lands && s.left > 0) {
        const d = drops[s.next];
        if (s.cols[s.fallCol].length >= V.rainRows) { s.topped = true; s.left = 0; setFlash('🌧️ A column overflowed! The storm is over.'); soundService.playInvalidWord(); buzz([60, 30, 60]); }
        else {
          s.cols = s.cols.map((col, i) => (i === s.fallCol ? [...col, { id: s.next, letter: d.letter, kind: d.kind }] : col));
          s.next += 1; s.fallStart = lands; s.fallCol = drops[s.next]?.col ?? 0;
          soundService.playTileClick();
        }
      }
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      if (s.left <= 0) { clearInterval(t); finish(); } else setFrame(f => f + 1);
    }, 33);
    return () => clearInterval(t);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = live.current;
  const cellById = (id: number) => s.cols.flat().find(c => c.id === id);
  const word = picked.map(id => cellById(id)?.letter ?? '').join('');
  const steer = (col: number) => { if (phase !== 'raining') return; live.current.fallCol = col; setFrame(f => f + 1); };
  const toggle = (id: number) => { if (phase !== 'raining') return; soundService.playTileClick(); setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id])); };
  const submit = async () => {
    if (word.length < 3 || phase !== 'raining') return;
    setBusy(true);
    const ok = await dictionaryService.isValidWord(word.toLowerCase());
    setBusy(false);
    if (!ok) { soundService.playInvalidWord(); buzz(60); setFlash(`${word}? Not a word. Nothing lost.`); return; }
    const cells = picked.map(cellById).filter((c): c is RainCell => !!c);
    const gold = cells.some(c => c.kind === 'gold');
    const meatball = cells.some(c => c.kind === 'meatball');
    const pay = wordPay(word, V.rainPerPoint, gold);
    s.cols = clearFromBoard(s.cols, picked); s.pay += pay; s.words = [...s.words, { word, pay }];
    setPicked([]); setProgress({ ...s });
    soundService.playValidWord(word.length); buzz([15, 30, 15]);
    setFlash(`${gold ? '⭐ ' : ''}${word}! +${pay}${meatball ? ' · 🍝 row cleared!' : ''}`);
  };
  const elapsed = V.rainSeconds * 1000 - s.left;
  const falling = phase === 'raining' ? drops[s.next] : undefined;
  const fallT = Math.min(1, Math.max(0, (elapsed - s.fallStart) / rainDropMs(s.fallStart)));
  const landRow = V.rainRows - 1 - Math.min(V.rainRows - 1, s.cols[s.fallCol]?.length ?? 0); // row from the top
  return (
    <>
      <EventChips chips={[
        { icon: '🔤', value: `x${V.rainPerPoint}`, label: 'word pts', tone: 'good' },
        { icon: '⭐', value: 'x2', label: 'gold letter', tone: 'good' },
        { icon: '🍝', value: 'row', label: 'meatball', tone: 'good' },
        { icon: '⏱', value: `${V.rainSeconds}s`, label: 'storm', tone: 'info' },
      ]} />
      {phase === 'ready' && <p className="gb-rule parchment-panel" data-testid="rain-rules">Letters rain down for {V.rainSeconds} seconds, faster and faster. Tap letters anywhere to spell; they vanish when the word scores. Tap an empty spot to steer the falling letter. A full column ends the storm early (points kept).</p>}
      <div className="ev-board relative w-full rounded-xl overflow-hidden rain-sky p-1" data-testid="rain-board">
        <div className="grid gap-1 relative" style={{ gridTemplateColumns: `repeat(${V.rainCols}, minmax(0, 1fr))` }}>
          {Array.from({ length: V.rainRows }, (_, row) => Array.from({ length: V.rainCols }, (_, col) => {
            const h = V.rainRows - 1 - row;
            const cell = s.cols[col][h];
            if (!cell) return <button key={`${row}-${col}`} type="button" tabIndex={-1} aria-label={`Steer into column ${col + 1}`} className={`rain-cell rain-empty ${falling && col === s.fallCol ? 'rain-lane' : ''}`} onPointerDown={e => { e.preventDefault(); steer(col); }} />;
            const on = picked.includes(cell.id);
            return (
              <button key={cell.id} type="button" aria-label={`Tile ${cell.letter} with ${letterPoints(cell.letter)} points${cell.kind === 'gold' ? ', gold' : cell.kind === 'meatball' ? ', meatball' : ''}`}
                onPointerDown={e => { e.preventDefault(); toggle(cell.id); }}
                className={`rain-cell rain-tile rain-${cell.kind} ${on ? 'rain-picked' : ''} tile-land`}>
                {cell.letter}<span className="rain-pts">{letterPoints(cell.letter)}</span>{cell.kind === 'meatball' && <span className="rain-badge" aria-hidden="true">🍝</span>}{cell.kind === 'gold' && <span className="rain-star" aria-hidden="true">⭐</span>}
              </button>
            );
          }))}
          {falling && (
            <span className={`rain-cell rain-tile rain-${falling.kind} rain-falling`} aria-hidden="true"
              style={{ left: `calc(${(s.fallCol * 100) / V.rainCols}% + 1px)`, top: `calc(${(fallT * landRow * 100) / V.rainRows}%)`, width: `calc(${100 / V.rainCols}% - 4px)` }}>
              {falling.letter}{falling.kind === 'meatball' && <span className="rain-badge">🍝</span>}{falling.kind === 'gold' && <span className="rain-star">⭐</span>}
            </span>
          )}
        </div>
        {phase === 'ready' && <div className="absolute inset-0 grid place-items-center text-6xl" aria-hidden="true">🌧️</div>}
      </div>
      <div className="ev-score"><span className="l">📝 WORDS</span><span className="n">{s.words.length}</span><span className="l">POINTS</span><span className="n">+{s.pay}</span>{phase === 'raining' && <SecsLeft ms={s.left} />}</div>
      {phase === 'ready' && <ArcadeButton color="yellow" size="lg" className="w-full" data-testid="rain-start" onClick={() => { soundService.playPowerUp(); setPhase('raining'); }}>🌧️ Let it rain!</ArcadeButton>}
      {phase === 'raining' && (
        <>
          <div className="w-full flex items-center gap-2">
            <div className="wp-word flex-1 min-h-[2.6rem] rounded-lg bg-crt-950 ring-1 ring-white/15 flex items-center justify-center px-2 font-tile font-extrabold text-2xl tracking-widest text-white" data-testid="rain-word">{word || <span className="text-slate-500 text-sm font-sans font-normal">Tap letters to spell</span>}</div>
          </div>
          <p className="osd-text text-base text-[#ffe2a0] min-h-[1.25rem] leading-tight" aria-live="polite">{busy ? 'Checking…' : flash ?? ''}</p>
          <div className="w-full grid grid-cols-2 gap-2">
            <ArcadeButton color="slate" variant="outline" onClick={() => setPicked([])} disabled={!picked.length}>Clear</ArcadeButton>
            <ArcadeButton color="green" data-testid="rain-submit" onClick={submit} disabled={busy || word.length < 3}>Submit</ArcadeButton>
          </div>
        </>
      )}
      {phase === 'done' && (
        <>
          <p className="text-slate-100 text-base leading-snug" data-testid="rain-summary">{s.topped ? 'A column overflowed and the storm ended early. ' : 'The storm passed. '}{s.words.length ? s.words.map(w => `${w.word} +${w.pay}`).join(' · ') : 'No words this time.'}</p>
          <ArcadeButton kind={s.pay ? 'go' : 'quiet'} className="w-full" data-testid="rain-take" onClick={() => onResolve({ points: s.pay,
            headline: s.pay ? `+${s.pay} POINTS` : 'A DRY SPELL',
            detail: s.words.length ? `${s.words.length} ${s.words.length === 1 ? 'word' : 'words'}: ${s.words.map(w => `${w.word} +${w.pay}`).join(', ')}.${s.topped ? ' A column overflowed.' : ''}` : 'No words spelled in the storm.',
            tone: s.pay ? 'win' : 'neutral' })}>{s.pay ? `Take +${s.pay}` : 'Continue'}</ArcadeButton>
        </>
      )}
    </>
  );
};


// ---------------------------------------------------------------------------------------------------------
// 🔡 Countdown (v8.7.0, the owner's pick): call "vowel" or "consonant" 8 times to build your next hand, with a
// minimum of each kind. Every call is saved, so a quit can't redraw. Your next valid word pays per letter.
// ---------------------------------------------------------------------------------------------------------
const PILE = (vowel: boolean): string[] => Object.entries(TILE_DISTRIBUTION).filter(([l]) => 'AEIOU'.includes(l) === vowel).flatMap(([l, d]) => Array<string>(d.count).fill(l));
const CountdownCard: React.FC<{ onResolve: (r: GambleResult) => void; extra?: Record<string, unknown> }> = ({ onResolve, extra }) => {
  const [letters, setLetters] = useSaved<string[]>('called', []);
  const level = Number(extra?.level ?? 1);
  const per = prizeFor(V.countdownPerLetter, level);
  const vowels = letters.filter(l => 'AEIOU'.includes(l)).length;
  const done = letters.length >= V.countdownCalls;
  const call = (kind: 'vowel' | 'consonant') => {
    if (!countdownCanCall(letters, kind)) return;
    const pile = PILE(kind === 'vowel');
    setLetters([...letters, pile[Math.floor(Math.random() * pile.length)]]);
    soundService.playTileClick(); buzz(12);
  };
  const needV = Math.max(0, V.countdownMinVowels - vowels), needC = Math.max(0, V.countdownMinConsonants - (letters.length - vowels));
  return (
    <>
      <EventChips chips={[
        { icon: '🅰️', value: `${V.countdownMinVowels}+`, label: 'vowels', tone: 'info' },
        { icon: '🅱️', value: `${V.countdownMinConsonants}+`, label: 'consonants', tone: 'info' },
        { icon: '💰', value: `+${per}`, label: 'a letter', tone: 'good' },
      ]} />
      <p className="gb-rule parchment-panel" data-testid="countdown-rules">Call a vowel or a consonant, one tile at a time. These {V.countdownCalls} tiles become your next hand, and your next word pays +{per} for every letter.</p>
      <div className="grid grid-cols-8 gap-1 w-full" data-testid="countdown-board">
        {Array.from({ length: V.countdownCalls }, (_, i) => {
          const l = letters[i];
          return l
            ? <div key={i} className="tile-land aspect-square rounded-md grid place-items-center font-tile font-extrabold text-xl tile-3d bg-[#f6e7c1] text-crt-900 relative" aria-label={`Tile ${l}`}>{l}<span className="absolute bottom-0 right-0.5 font-osd text-[0.6rem]">{letterPoints(l)}</span></div>
            : <div key={i} className="aspect-square rounded-md tile-socket" />;
        })}
      </div>
      <p className="osd-text text-base text-[#e8c98a] leading-tight min-h-[1.25rem]" aria-live="polite">
        {done ? `YOUR HAND: ${letters.join(' ')}` : `${letters.length} OF ${V.countdownCalls}${needV ? ` · ${needV} MORE ${needV === 1 ? 'VOWEL' : 'VOWELS'} NEEDED` : ''}${needC ? ` · ${needC} MORE ${needC === 1 ? 'CONSONANT' : 'CONSONANTS'} NEEDED` : ''}`}
      </p>
      {!done ? (
        <div className="w-full grid grid-cols-2 gap-2">
          <ArcadeButton color="yellow" size="lg" data-testid="countdown-vowel" disabled={!countdownCanCall(letters, 'vowel')} onClick={() => call('vowel')}>Vowel</ArcadeButton>
          <ArcadeButton color="yellow" size="lg" data-testid="countdown-consonant" disabled={!countdownCanCall(letters, 'consonant')} onClick={() => call('consonant')}>Consonant</ArcadeButton>
        </div>
      ) : (
        <ArcadeButton color="green" size="lg" className="w-full" data-testid="countdown-play" onClick={() => onResolve({ points: 0,
          headline: 'YOUR HAND IS READY', detail: `You called ${letters.join(' ')}. Your next word pays +${per} for every letter.`, tone: 'neutral', shown: true,
          hand: letters, arm: { value: { words: 1 }, description: `Your next word pays +${per} for every letter.` } })}>Play these tiles ▶</ArcadeButton>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------------------------------------
// 💰 Pawn Stars (v8.7.0, the owner's pick): pick up to 3 tiles from your hand and sell them for points per letter
// point. They leave the hand until the next one is dealt. "No deal" uses it up for nothing.
// ---------------------------------------------------------------------------------------------------------
const PawnShop: React.FC<{ onResolve: (r: GambleResult) => void; hand?: (Tile | null)[]; extra?: Record<string, unknown> }> = ({ onResolve, hand, extra }) => {
  const tiles = (hand ?? []).filter((t): t is Tile => !!t);
  const [picked, setPicked] = useState<string[]>([]);
  const level = Number(extra?.level ?? 1);
  const value = (t: Tile) => t.tempPoints ?? t.points ?? 0;
  const sold = tiles.filter(t => picked.includes(t.id));
  const base = pawnPrice(sold);
  const offer = prizeFor(base, level);
  const toggle = (t: Tile) => {
    if (value(t) <= 0) return;
    if (!picked.includes(t.id) && picked.length >= V.pawnMax) { buzz(40); return; }
    soundService.playTileClick(); buzz(12);
    setPicked(p => (p.includes(t.id) ? p.filter(x => x !== t.id) : [...p, t.id]));
  };
  return (
    <>
      <EventChips chips={[
        { icon: '🤝', value: `${V.pawnMax}`, label: 'tiles max', tone: 'info' },
        { icon: '💵', value: `+${prizeFor(V.pawnPerPoint, level)}`, label: 'a point', tone: 'good' },
        { icon: '🃏', value: 'gone', label: 'this hand', tone: 'bad' },
      ]} />
      <p className="gb-rule parchment-panel" data-testid="pawn-rules">Pick up to {V.pawnMax} tiles to sell. Each pays +{prizeFor(V.pawnPerPoint, level)} for every point it's worth. Sold tiles are gone until your next hand, so keep what you need to spell.</p>
      <div className="grid grid-cols-4 gap-2 w-full" data-testid="pawn-hand">
        {tiles.map(t => {
          const on = picked.includes(t.id);
          return (
            <button key={t.id} type="button" disabled={value(t) <= 0} onPointerDown={e => { e.preventDefault(); toggle(t); }} aria-pressed={on}
              aria-label={`Tile ${t.letter} with ${value(t)} points, sells for ${prizeFor(value(t) * V.pawnPerPoint, level)}`}
              className={`relative aspect-square rounded-lg grid place-items-center font-tile font-extrabold text-2xl tile-3d select-none touch-none disabled:opacity-40 ${on ? 'bg-neon-green text-crt-900 -translate-y-1' : 'bg-[#f6e7c1] text-crt-900'}`}>
              {t.letter}
              <span className="absolute bottom-0.5 right-1 font-osd text-xs">{value(t)}</span>
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full px-1.5 bg-[#24160b] ring-1 ring-[#d8b26a] text-[#e8c98a] font-osd text-sm leading-tight">+{prizeFor(value(t) * V.pawnPerPoint, level)}</span>
            </button>
          );
        })}
      </div>
      <div className="ev-score"><span className="l">🤝 SELLING</span><span className="n">{sold.length}/{V.pawnMax}</span><span className="l">OFFER</span><span className="n">+{offer}</span></div>
      <ArcadeButton color="green" size="lg" className="w-full" data-testid="pawn-sell" disabled={!sold.length} onClick={() => onResolve({ points: base,
        headline: `SOLD! +${offer}`, detail: `You sold ${sold.map(t => t.letter).join(', ')} for +${offer}. ${sold.length === 1 ? 'It\'s' : 'They\'re'} gone until your next hand.`, tone: 'win', shown: true,
        sell: sold.map(t => t.id) })}>{sold.length ? `🤝 Sell for +${offer}` : 'Pick tiles to sell'}</ArcadeButton>
      <button type="button" data-testid="pawn-no-deal" className="text-slate-300 underline text-sm" onClick={() => onResolve({ points: 0, headline: 'NO DEAL', detail: 'You walked out of the pawn shop with all your tiles.', tone: 'neutral', shown: true })}>No deal: keep my tiles (uses it up)</button>
    </>
  );
};

// ⏲️ Minute to Win It (v8.25.0): spell as many different words from your tiles as you can in minuteSeconds. Each one
// adds minutePerWord seconds to the run's clock, up to minuteMax. The run's clock waits (a modal); progress is saved.
interface MinuteProgress { left: number; words: string[]; over: boolean }
const MinuteToWinIt: React.FC<{ onResolve: (r: GambleResult) => void; hand?: (Tile | null)[] }> = ({ onResolve, hand }) => {
  const [deal, setDeal] = useSaved<string[] | null>('minuteDeal', null);
  const [progress, setProgress] = useSaved<MinuteProgress | null>('minute', null);
  const live = useRef<MinuteProgress | null>(progress);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [, setFrame] = useState(0);
  useEffect(() => {
    if (deal) return;
    const own = (hand ?? []).filter((t): t is Tile => !!t && !t.wild && t.letter !== '?').map(t => t.letter);
    setDeal(own.length >= 3 ? own : dealNewHand(createTileBag()).hand.map(t => t.letter));
    const p: MinuteProgress = { left: V.minuteSeconds * 1000, words: [], over: false };
    live.current = p; setProgress(p);
  }, [deal]); // eslint-disable-line react-hooks/exhaustive-deps
  const earned = (words: string[]) => Math.min(V.minuteMax, words.length * V.minutePerWord);
  const end = () => { const s = live.current; if (!s || s.over) return; s.over = true; setProgress({ ...s }); soundService.playMilestone(); };
  useEffect(() => {
    if (!progress || progress.over) return;
    let last = performance.now(), saveIn = 1000;
    const t = setInterval(() => {
      const s = live.current; if (!s || s.over) return;
      const now = performance.now(); s.left = Math.max(0, s.left - (now - last)); saveIn -= now - last; last = now;
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      if (s.left <= 0) end(); else setFrame(f => f + 1);
    }, 100);
    return () => clearInterval(t);
  }, [!!progress, progress?.over]); // eslint-disable-line react-hooks/exhaustive-deps
  const tiles = React.useMemo(() => (deal ? gateTiles(deal) : []), [deal]);
  const submit = async (word: string) => {
    const s = live.current; if (!s || s.over) return;
    if (word.length < 3) { setFlash('3+ letters, please'); return; }
    if (s.words.includes(word)) { setFlash(`${word} already counted`); return; }
    setBusy(true);
    const ok = await dictionaryService.isValidWord(word.toLowerCase());
    setBusy(false);
    if (s.over) return;
    if (!ok) { soundService.playInvalidWord(); buzz(60); setFlash(`${word}? Not a word`); return; }
    s.words = [...s.words, word];
    soundService.playTileClick(); buzz([15, 30, 15]);
    setFlash(`${word}! +${V.minutePerWord} SEC`);
    setProgress({ ...s });
    if (earned(s.words) >= V.minuteMax) end();
  };
  if (!deal || !progress) return <p className="osd-text text-lg text-slate-300 animate-pulse">SETTING THE CLOCK…</p>;
  const s = live.current ?? progress;
  const secs = earned(s.words);
  return (
    <>
      <Rules chips={[
        { icon: '⏲️', value: `${V.minuteSeconds}`, label: 'seconds' },
        { icon: '➕', value: `+${V.minutePerWord}`, label: 'sec a word', tone: 'good' },
        { icon: '🏁', value: `+${V.minuteMax}`, label: 'most', tone: 'info' },
      ]} />
      <div className="w-full flex justify-between items-baseline" data-testid="minute-status">
        <span className="font-display text-xl text-[#ffe2a0]">+{secs}<Sec /></span>
        <span className="osd-text text-base text-slate-300">{s.words.length} {s.words.length === 1 ? 'WORD' : 'WORDS'}</span>
        {!s.over && <span className="osd-text text-xl text-white tabular-nums">{Math.ceil(s.left / 1000)}<Sec /></span>}
      </div>
      {s.words.length > 0 && <p className="w-full text-center font-tile font-extrabold tracking-wider text-[#e8c98a] text-sm leading-snug" data-testid="minute-words">{s.words.join(' · ')}</p>}
      {!s.over ? (
        <WordPad tiles={tiles} busy={busy} flash={flash} onSubmit={submit} />
      ) : (
        <>
          <Status tone={secs ? 'good' : 'bad'}>{secs >= V.minuteMax ? `MAXED OUT! +${secs} SEC` : secs ? `+${secs} SECONDS` : "TIME'S UP"}</Status>
          <ArcadeButton kind={secs ? 'go' : 'quiet'} className="w-full" data-testid="minute-take" onClick={() => onResolve({ seconds: secs, shown: true,
            headline: secs ? `+${secs} SECONDS` : 'NO WORDS', detail: `${s.words.length} ${s.words.length === 1 ? 'word' : 'words'}${s.words.length ? `: ${s.words.join(', ')}` : ''}.`,
            tone: secs ? 'win' : 'lose' })}>{secs ? <>Take +{secs}<Sec /></> : 'Continue'}</ArcadeButton>
        </>
      )}
    </>
  );
};

// 🔲 Boggle Blitz (v8.25.0): a 4x4 grid for boggleSeconds; tap touching letters to spell a word, then SUBMIT. Each new
// real word of 3+ letters pays by length (a prize). The grid is dealt once (with enough words in it) and saved.
interface BoggleDeal { grid: string[]; best: string }
interface BoggleProgress { left: number; found: string[]; over: boolean }
const BoggleBlitz: React.FC<{ onResolve: (r: GambleResult) => void }> = ({ onResolve }) => {
  const [deal, setDeal] = useSaved<BoggleDeal | null>('boggleDeal', null);
  const [progress, setProgress] = useSaved<BoggleProgress | null>('boggle', null);
  const live = useRef<BoggleProgress | null>(progress);
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [, setFrame] = useState(0);
  useEffect(() => {
    if (deal) return;
    let alive = true;
    (async () => {
      let grid = dealBoggle(), words: string[] = [];
      for (let k = 0; k < 20; k++) {
        words = (await dictionaryService.playableWords(grid, 3)).filter(w => traceWord(grid, w));
        if (words.length >= V.boggleMinWords) break;
        grid = dealBoggle();
      }
      if (!alive) return;
      const best = [...words].sort((a, b) => b.length - a.length)[0] ?? '';
      setDeal({ grid, best: best.toUpperCase() });
      const p: BoggleProgress = { left: V.boggleSeconds * 1000, found: [], over: false };
      live.current = p; setProgress(p);
    })();
    return () => { alive = false; };
  }, [deal]); // eslint-disable-line react-hooks/exhaustive-deps
  const end = () => { const s = live.current; if (!s || s.over) return; s.over = true; setPicked([]); setProgress({ ...s }); soundService.playMilestone(); };
  useEffect(() => {
    if (!progress || progress.over) return;
    let last = performance.now(), saveIn = 1000;
    const t = setInterval(() => {
      const s = live.current; if (!s || s.over) return;
      const now = performance.now(); s.left = Math.max(0, s.left - (now - last)); saveIn -= now - last; last = now;
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      if (s.left <= 0) end(); else setFrame(f => f + 1);
    }, 100);
    return () => clearInterval(t);
  }, [!!progress, progress?.over]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (i: number) => {
    const s = live.current; if (!s || s.over || busy) return;
    if (picked[picked.length - 1] === i) { setPicked(picked.slice(0, -1)); return; }
    if (canExtend(picked, i)) { soundService.playTilePlace?.(picked.length); setPicked([...picked, i]); return; }
    soundService.playTilePlace?.(0); setPicked([i]);
  };
  const submit = async () => {
    const s = live.current; if (!s || s.over || !deal) return;
    const word = picked.map(i => deal.grid[i]).join('');
    if (word.length < 3) { setFlash('3+ letters, please'); return; }
    if (s.found.includes(word)) { setFlash(`${word} already found`); setPicked([]); return; }
    setBusy(true);
    const ok = await dictionaryService.isValidWord(word.toLowerCase());
    setBusy(false);
    if (s.over) return;
    setPicked([]);
    if (!ok) { soundService.playInvalidWord(); buzz(60); setFlash(`${word}? Not a word`); return; }
    s.found = [...s.found, word];
    soundService.playTileClick(); buzz([15, 30, 15]);
    setFlash(`${word}! +${bogglePoints(word.length)}`);
    setProgress({ ...s });
  };
  if (!deal || !progress) return <p className="osd-text text-lg text-slate-300 animate-pulse">SHAKING THE CUBES…</p>;
  const s = live.current ?? progress;
  const pay = s.found.reduce((a, w) => a + bogglePoints(w.length), 0);
  const word = picked.map(i => deal.grid[i]).join('');
  return (
    <>
      <Rules chips={[
        { icon: '⏳', value: `${V.boggleSeconds}`, label: 'seconds' },
        { icon: '3️⃣', value: `+${V.bogglePoints[3]}`, label: '3 letters', tone: 'good' },
        { icon: '5️⃣', value: `+${V.bogglePoints[5]}`, label: '5 letters', tone: 'good' },
        { icon: '7️⃣', value: `+${V.bogglePoints[7]}`, label: '7+ letters', tone: 'good' },
      ]} />
      <div className="w-full flex justify-between items-baseline">
        <span className="font-display text-xl text-[#ffe2a0]">+{pay}</span>
        <span className="osd-text text-base text-slate-300">{s.found.length} {s.found.length === 1 ? 'WORD' : 'WORDS'}</span>
        {!s.over && <span className="osd-text text-xl text-white tabular-nums">{Math.ceil(s.left / 1000)}<Sec /></span>}
      </div>
      <div className="grid grid-cols-4 gap-1.5 w-full max-w-[17rem] mx-auto boggle-tray" data-testid="boggle-grid">
        {deal.grid.map((l, i) => {
          const at = picked.indexOf(i);
          return (
            <button key={i} type="button" data-testid="boggle-cube" aria-label={`Letter ${l}${at >= 0 ? `, letter ${at + 1} of your word` : ''}`} aria-pressed={at >= 0}
              disabled={s.over} onPointerDown={e => { e.preventDefault(); tap(i); }} onClick={e => { if (e.detail === 0) tap(i); }}
              className={`boggle-cube relative aspect-square rounded-xl grid place-items-center font-tile font-extrabold text-3xl select-none touch-none ${at >= 0 ? 'is-picked' : ''}`}>
              {l}
              {at >= 0 && <span className="absolute top-0.5 right-1 text-[11px] font-sans font-bold">{at + 1}</span>}
            </button>
          );
        })}
      </div>
      {!s.over ? (
        <>
          <div className="wp-word w-full min-h-[2.75rem] rounded-lg bg-crt-950 ring-1 ring-white/15 flex items-center justify-center px-2 font-tile font-extrabold text-2xl tracking-widest text-white" data-testid="boggle-word">{word || <span className="text-slate-500 text-base font-sans font-normal tracking-normal">Tap touching letters</span>}</div>
          {flash && <p className="text-center text-sm text-[#e8c98a] leading-tight" aria-live="polite">{flash}</p>}
          <div className="w-full grid grid-cols-2 gap-2">
            <ArcadeButton kind="quiet" onClick={() => setPicked([])} disabled={!picked.length}>Clear</ArcadeButton>
            <ArcadeButton kind="main" data-testid="boggle-submit" onClick={submit} disabled={picked.length < 3 || busy}>Submit</ArcadeButton>
          </div>
        </>
      ) : (
        <>
          <Status tone={pay ? 'good' : 'bad'}>{pay ? `+${pay} POINTS` : "TIME'S UP"}</Status>
          {s.found.length > 0 && <p className="w-full text-center font-tile font-extrabold tracking-wider text-[#e8c98a] text-sm leading-snug" data-testid="boggle-found">{s.found.join(' · ')}</p>}
          {deal.best && !s.found.includes(deal.best) && <p className="text-slate-300 text-sm leading-snug" data-testid="boggle-best">The longest word hiding in there: <b className="font-tile tracking-wider">{deal.best}</b>.</p>}
          <ArcadeButton kind={pay ? 'go' : 'quiet'} className="w-full" onClick={() => onResolve({ points: pay,
            headline: pay ? `+${pay} POINTS` : 'NO WORDS',
            detail: `${s.found.length} ${s.found.length === 1 ? 'word' : 'words'}${s.found.length ? `: ${s.found.join(', ')}` : ''}.`,
            tone: pay ? 'win' : 'lose' })}>{pay ? `Take +${pay}` : 'Continue'}</ArcadeButton>
        </>
      )}
    </>
  );
};

const GAMES: Record<string, React.FC<{ onResolve: (r: GambleResult) => void; hand?: (Tile | null)[]; extra?: Record<string, unknown> }>> = {
  letsMakeADeal: Doors, dealOrNoDeal: Deal, noWhammies: Whammies, minesweeper: Mines,
  priceIsRight: PriceIsRight, psychicFriends: PsychicCall, draftDay: DraftDay, cardSharks: CardSharks, plinko: Plinko,
  hotTubTimeMachine: HotTub, luckyCharms: LuckyCharms, wildcard: Wildcard,
  shakeItLikeAPolaroid: Polaroid, duckHunt: DuckHunt, scroogeSwipe: MoneyBin, warioWarp: WarioBags, missionImpossible: Mission,
  minuteToWinIt: MinuteToWinIt, boggleBlitz: BoggleBlitz, // v8.25.0
  fifthGrader: FifthGrader, chickenDinner: Blackjack, gumpLuck: GumpBox, fortunesFavor: FortuneBall, surveySays: SurveySays, centerSquare: CenterSquareCard,
  fishAreFriends: FishPond, cloudyLetters: LetterRain, // v8.6.0
  countdownLetters: CountdownCard, pawnStars: PawnShop, // v8.7.0
};

/** The interactive part of a gamble PowerPlay. */
const GambleCard: React.FC<{ id: string; icon: string; name: string; onResolve: (r: GambleResult) => void; hand?: (Tile | null)[]; saved?: Record<string, unknown>; onSave?: (key: string, value: unknown) => void; extra?: Record<string, unknown> }> = ({ id, icon, name, onResolve, hand, saved, onSave, extra }) => {
  const Game = GAMES[id];
  if (!Game) return null;
  return (
    <GambleSave.Provider value={{ saved, save: onSave }}>
      <Frame icon={icon} name={name} kicker={FRAME_KICKER[id]}><Game onResolve={onResolve} hand={hand} extra={extra} /></Frame>
    </GambleSave.Provider>
  );
};

export const GAMBLE_CARD_IDS = Object.keys(GAMES);
export default GambleCard;
