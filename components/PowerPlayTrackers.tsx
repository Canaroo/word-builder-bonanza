import React, { useEffect, useRef, useState } from 'react';

/** A chip that acts only when held (v7.62.0, Jenga's cash-out), so a stray tap above the tiles can't. */
const HoldChip: React.FC<{ ms: number; onHold?: () => void; label: string; testId?: string; spotlight?: string; children: React.ReactNode }> = ({ ms, onHold, label, testId, spotlight, children }) => {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; setHolding(false); };
  useEffect(() => stop, []);
  return (
    <button type="button" data-testid={testId} data-spotlight={spotlight} aria-label={label} onContextMenu={e => e.preventDefault()}
      onPointerDown={e => { e.preventDefault(); setHolding(true); timer.current = setTimeout(() => { timer.current = null; setHolding(false); onHold?.(); }, ms); }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      className="relative overflow-hidden flex items-center gap-1 rounded-full bg-neon-yellow/20 ring-1 ring-neon-yellow px-2 py-0.5 text-xs text-white whitespace-nowrap select-none touch-none">
      {holding && <span className="absolute inset-y-0 left-0 bg-neon-green/40 arm-fill" style={{ animationDuration: `${ms}ms` }} aria-hidden="true" />}
      <span className="relative flex items-center gap-1">{children}</span>
    </button>
  );
};
/**
 * 🐷 Hamm's smash bar (v7.83.0, the owner's report: players couldn't find where to smash him). A full-
 * width bar with a big wobbling pig, the savings in large type and a clear HOLD TO SMASH button; holding
 * fills the bar and shakes the pig harder, and letting go early says to keep holding.
 */
const PiggyBar: React.FC<{ bank: number; full: boolean; ms: number; onHold?: () => void; label: string }> = ({ bank, full, ms, onHold, label }) => {
  const [holding, setHolding] = useState(false);
  const [early, setEarly] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = (released: boolean) => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; if (released) { setEarly(true); setTimeout(() => setEarly(false), 1400); } }
    setHolding(false);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (
    <button type="button" data-testid="piggy-chip" data-spotlight="piggy" aria-label={label} onContextMenu={e => e.preventDefault()}
      onPointerDown={e => { e.preventDefault(); setEarly(false); setHolding(true); timer.current = setTimeout(() => { timer.current = null; setHolding(false); onHold?.(); }, ms); }}
      onPointerUp={() => stop(true)} onPointerLeave={() => stop(false)} onPointerCancel={() => stop(false)}
      className="relative w-full overflow-hidden flex items-center gap-2 rounded-xl bg-neon-yellow/15 ring-2 ring-neon-yellow shadow-[0_4px_10px_rgba(0,0,0,0.45)] pl-2 pr-1.5 py-1 select-none touch-none piggy-bar">
      {holding && <span className="absolute inset-y-0 left-0 bg-neon-pink/45 arm-fill" style={{ animationDuration: `${ms}ms` }} aria-hidden="true" />}
      <span className={`relative text-3xl leading-none ${holding ? 'piggy-shake' : 'piggy-wobble'}`} aria-hidden="true">🐷</span>
      <span className="relative flex-1 min-w-0 text-left leading-none">
        <span className="block osd-text text-sm text-neon-yellow/90 tracking-wide">HAMM'S SAVINGS{full ? ' · FULL!' : ''}</span>
        <span className="block font-display text-xl text-white leading-none">{bank.toLocaleString()}</span>
      </span>
      <span className={`relative shrink-0 flex items-center gap-1 rounded-lg px-2.5 py-2 font-display text-sm leading-none ${early ? 'bg-neon-pink text-white' : 'bg-neon-yellow text-crt-900'} ${holding ? '' : 'animate-pulse'}`}>
        <span aria-hidden="true">🔨</span>{early ? 'KEEP HOLDING…' : holding ? 'SMASHING…' : 'HOLD TO SMASH'}
      </span>
    </button>
  );
};

import type { GameState } from '../types';
import { POWER_PLAY_VALUES as V, FRAGILE, CHARM_BONUS, CHARM_UPGRADE } from '../config/gameplay';
import { elevenMultiplier, tamagotchiPot, blackjackPayout, jengaPot, prizeFor, levelFor, CENTER_SQUARES, centerSquareLines, lastValidWord, rhymeEnding } from '../services/rules';
import { hitInProgress } from '../services/greatestHits';

// Small chips above the hand for PowerPlays that play out over several words (v7.28): the
// Tamagotchi's pot, a buried Time Capsule, the rival race, the blackjack count (tap to stand),
// Hadouken charges, a Price Is Right bid, and the Psychic Friends Network's call (v7.54.0).
const Chip: React.FC<{ icon: string; label: string; children: React.ReactNode }> = ({ icon, label, children }) => (
  <span className="flex items-center gap-1 rounded-full bg-crt-950/80 ring-1 ring-[#d8b26a]/50 px-2 py-0.5 text-xs text-white whitespace-nowrap" aria-label={label}>
    <span aria-hidden="true">{icon}</span>{children}
  </span>
);

/**
 * ⭕ Center Square (v7.74.0): a chip with the board's progress; tap it to show or hide the 3x3 board
 * (it starts open, so the first word can aim). The clock keeps running: it's a glance, not a pop-up.
 */
const CenterSquareBoard: React.FC<{ board: string[]; got: boolean[]; words: number }> = ({ board, got, words }) => {
  const [open, setOpen] = useState(true);
  const lines = centerSquareLines(got);
  return (
    <div className="w-full flex flex-col items-center gap-1">
      <button type="button" data-testid="center-square-chip" onClick={() => setOpen(o => !o)}
        aria-label={`Center Square: ${got.filter(Boolean).length} of 9 squares, ${lines} lines, ${words} words left. Tap to ${open ? 'hide' : 'show'} the board.`}
        className="flex items-center gap-1 rounded-full bg-crt-950/80 ring-1 ring-[#d8b26a]/50 px-2 py-0.5 text-xs text-white whitespace-nowrap">
        <span aria-hidden="true">⭕</span>{got.filter(Boolean).length}/9 · {lines} {lines === 1 ? 'LINE' : 'LINES'} +{V.centerSquareLine} EACH · {words} {words === 1 ? 'WORD' : 'WORDS'} LEFT · {open ? 'HIDE ▲' : 'BOARD ▼'}
      </button>
      {open && (
        <div className="grid grid-cols-3 gap-1 w-full max-w-[22rem]" data-testid="center-square-board">
          {board.map((id, i) => (
            <div key={i} className={`rounded-md px-1 py-1 text-center text-[10px] leading-tight font-semibold ${got[i] ? 'bg-[#d8b26a]/25 ring-1 ring-[#d8b26a] text-white' : i === 4 ? 'bg-neon-yellow/15 ring-1 ring-neon-yellow/70 text-neon-yellow' : 'bg-crt-950/80 ring-1 ring-white/15 text-slate-300'}`}>
              {got[i] ? '⭕ ' : ''}{CENTER_SQUARES[id]?.label ?? id}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * 🍪 Sesame Street (v8.20.1, the owner's ask: the letter of the day only showed in Gear): the letter while the charm
 * is held, and what a word with it earns (before the long-word boost), upgrade included. Null when it isn't held.
 */
export const sesameStatus = (gs: GameState | null | undefined): { letter: string; points: number } | null => {
  if (!gs?.activeCharms?.some(c => c.id === 'sesameStreet') || !gs.sesameLetter?.letter) return null;
  const up = (gs.charmUpgrades ?? []).includes('sesameStreet');
  return { letter: gs.sesameLetter.letter, points: Math.round(CHARM_BONUS.sesameStreet * (up ? 1 + CHARM_UPGRADE.percent / 100 : 1)) };
};

const SesameChip: React.FC<{ letter: string; points: number }> = ({ letter, points }) => (
  <span key={letter} data-testid="sesame-chip" className="message-pop flex items-center gap-1.5 rounded-full bg-crt-950/85 ring-1 ring-[#d8b26a]/70 pl-1 pr-2.5 py-0.5 whitespace-nowrap"
    aria-label={`Sesame Street: this level's letter of the day is ${letter}. Words that use it earn ${points} points.`}>
    <span aria-hidden="true" className="text-base leading-none">🍪</span>
    <span aria-hidden="true" className="w-6 h-6 rounded-md grid place-items-center bg-[#f6e7c1] text-crt-900 font-tile font-extrabold text-base leading-none tile-3d">{letter}</span>
    <span className="osd-text text-sm leading-none text-[#e8c98a]">LETTER OF THE DAY · +{points}</span>
  </span>
);

const PowerPlayTrackers: React.FC<{ gameState: GameState; upcomingTiles?: string[]; quizLeft?: number; raceRival?: number; onStand: () => void; onJengaCash?: () => void; onPiggySmash?: () => void; onThaw?: () => void }> = ({ gameState, upcomingTiles = [], quizLeft, raceRival, onStand, onJengaCash, onPiggySmash, onThaw }) => {
  const a = (gameState?.activePowerPlays ?? {}) as Record<string, any>;
  const chips: React.ReactNode[] = [];
  // Greatest Hits moved out to HitsChip (v7.87.0), right above the tiles.
  // Pop Quiz (v7.36.1): its own countdown in real seconds, so the player can see the 5 s running.
  if (quizLeft !== undefined) {
    const left = Math.ceil(quizLeft);
    chips.push(
      <span key="quiz" className={`flex items-center gap-1.5 rounded-full px-3 py-1 osd-text text-lg leading-none whitespace-nowrap ring-1 ${left > 2 ? 'bg-neon-yellow/20 ring-neon-yellow text-white' : left > 0 ? 'bg-neon-red/30 ring-neon-red text-white animate-pulse' : 'bg-crt-950/80 ring-white/20 text-slate-400'}`}
        role="timer" aria-label={left > 0 ? `Pop Quiz: ${left} seconds left` : 'Pop Quiz: time is up'}>
        <span aria-hidden="true">🚌</span>{left > 0 ? <>POP QUIZ {left}<span className="font-sans text-xs font-semibold lowercase">sec</span></> : <>TOO SLOW · -{V.popQuizPenaltySeconds}<span className="font-sans text-xs font-semibold lowercase">sec</span></>}
      </span>);
  }
  const sesame = sesameStatus(gameState);
  if (sesame) chips.push(<SesameChip key={`sesame-${sesame.letter}`} letter={sesame.letter} points={sesame.points} />);
  if (a.schruteBucks && typeof a.schruteBucks === 'object') chips.push(<Chip key="beets" icon="💵" label={`Schrute Bucks: ${a.schruteBucks.pot} banked, ${a.schruteBucks.words} words left`}>BUCKS {a.schruteBucks.pot} · {a.schruteBucks.words} left · B/E/T +{V.schruteBucksPerLetter}</Chip>);
  // v8.7.0: Yo! MTV Raps says which ending rhymes; Countdown says what the next word pays.
  if (a.yoMtvRaps) {
    const prev = lastValidWord(gameState.log ?? []), end = rhymeEnding(prev);
    chips.push(<Chip key="rap" icon="📺" label={end ? `Yo! MTV Raps: end your word in ${end} to rhyme with ${prev}. ${a.yoMtvRaps.words} words left.` : `Yo! MTV Raps: ${a.yoMtvRaps.words} words left.`}>{end ? <>RHYME WITH {prev}: END IN -{end}</> : 'RHYME TIME'} · +{prizeFor(V.rapPoints, levelFor((gameState.log ?? []).filter(e => e.type === 'word' && e.status === 'valid').length))} · {a.yoMtvRaps.words} left</Chip>);
  }
  if (a.countdownLetters) chips.push(<Chip key="countdown" icon="🔡" label="Countdown: your next word pays for every letter">NEXT WORD +{prizeFor(V.countdownPerLetter, levelFor((gameState.log ?? []).filter(e => e.type === 'word' && e.status === 'valid').length))} A LETTER</Chip>);
  // v8.25.0: Demolition Man's seconds on ice (tap to thaw), and what the next word gets from the armed PowerPlays.
  if (a.demolitionMan) {
    const back = a.demolitionMan.seconds + Math.round(a.demolitionMan.seconds * V.demolitionBonus);
    chips.push(
      <button key="demolition" type="button" data-testid="demolition-thaw" onClick={onThaw}
        aria-label={`Demolition Man: ${a.demolitionMan.seconds} seconds on ice. Tap to thaw and get ${back} seconds back.`}
        className="flex items-center gap-1.5 rounded-full bg-[#1b3a4a] ring-2 ring-[#9fd6e8] px-3 py-1 osd-text text-lg leading-none text-white whitespace-nowrap">
        <span aria-hidden="true">🥶</span>{a.demolitionMan.seconds}<span className="font-sans text-xs font-semibold lowercase">sec</span> ON ICE · <strong className="text-[#e8c98a]">THAW +{back}<span className="font-sans text-xs font-semibold lowercase">sec</span></strong>
      </button>);
  }
  if (a.goToEleven) {
    const lvl = levelFor((gameState.log ?? []).filter(e => e.type === 'word' && (e as { status?: string }).status === 'valid').length);
    chips.push(<Chip key="eleven" icon="🎚️" label={`These Go to Eleven: your next word scores x${elevenMultiplier(lvl)}`}>NEXT WORD x{elevenMultiplier(lvl)}</Chip>);
  }
  if (a.chutesAndLadders) {
    const c = a.chutesAndLadders as { step: number; last: number };
    const x = V.chutesMultipliers[c.step];
    chips.push(<Chip key="chutes" icon="🛝" label={`Chutes and Ladders: rung ${c.step + 1}. A word longer than ${c.last} letters scores x${x}.`}>{c.last ? `${c.last + 1}+ LETTERS` : 'ANY WORD'} → x{x}</Chip>);
  }
  if (a.shazam) chips.push(<Chip key="shazam" icon="🌩️" label="SHAZAM!: your next word also sets off a random power word">NEXT WORD: POWER WORD!</Chip>);
  if (a.tamagotchi) chips.push(<Chip key="tama" icon="🥚" label={`Tamagotchi: fed ${a.tamagotchi.feeds} of ${V.tamagotchiWords}`}>{a.tamagotchi.feeds}/{V.tamagotchiWords} · pot {tamagotchiPot(a.tamagotchi.feeds)}</Chip>);
  if (a.timeCapsule && a.timeCapsule !== true) chips.push(<Chip key="capsule" icon="📦" label={`Time Capsule: ${a.timeCapsule.points} points in ${a.timeCapsule.words} words`}>+{a.timeCapsule.points} in {a.timeCapsule.words}</Chip>);
  if (a.smellYaLater) {
    // The rival's score climbs live (v7.36.2), so the race reads as a race.
    const rival = raceRival ?? a.smellYaLater.rival;
    const ahead = a.smellYaLater.mine >= rival;
    chips.push(
      <span key="race" className={`flex items-center gap-1.5 rounded-full px-3 py-1 osd-text text-lg leading-none whitespace-nowrap ring-1 ${ahead ? 'bg-neon-green/15 ring-neon-green text-white' : 'bg-neon-red/25 ring-neon-red text-white'}`}
        aria-label={`Race: you ${a.smellYaLater.mine}, rival ${rival}, ${a.smellYaLater.words} words left`}>
        <span aria-hidden="true">🏃</span>YOU {a.smellYaLater.mine} · RIVAL {rival} · {a.smellYaLater.words} LEFT
      </span>);
  }
  if (a.chickenDinner) {
    const pays = blackjackPayout(a.chickenDinner.total);
    chips.push(
      <button key="dinner" type="button" onClick={onStand} className="flex items-center gap-1 rounded-full bg-neon-yellow/20 ring-1 ring-neon-yellow px-2 py-0.5 text-xs text-white whitespace-nowrap hover:bg-neon-yellow/30" aria-label={`Blackjack count ${a.chickenDinner.total}. Stand${pays ? ` for ${pays}` : ''}`}>
        <span aria-hidden="true">🍗</span>{a.chickenDinner.last ? `${a.chickenDinner.last} → ` : ''}{a.chickenDinner.total}/{V.blackjackTarget} · <strong className="text-neon-yellow">STAND{pays ? ` +${pays}` : ''}</strong>
      </button>);
  }
  // 🐷 Hamm's Piggy Bank (v7.73.0, a fragile charm): the savings; hold to smash and collect.
  if (gameState?.activeCharms?.some(c => c.id === 'hammPiggyBank')) {
    const bank = gameState.piggyBank ?? 0;
    const full = bank >= FRAGILE.piggyMax;
    chips.push(bank > 0
      ? <PiggyBar key="piggy" bank={bank} full={full} ms={FRAGILE.piggyHoldMs} onHold={onPiggySmash}
          label={`Hamm's Piggy Bank holds ${bank.toLocaleString()} points${full ? ', full' : `, +${FRAGILE.piggyPerWord} a word`}. Press and hold to smash him and collect. An invalid word, a strike or running out of time loses it all.`} />
      : <Chip key="piggy" icon="🐷" label={`Hamm's Piggy Bank is empty. Every word puts +${FRAGILE.piggyPerWord} in.`}>HAMM IS EMPTY · +{FRAGILE.piggyPerWord} A WORD GOES IN</Chip>);
  }
  // Jenga! (v7.62.0): the tower's pot; tap to cash out once there's a block.
  if (a.jenga) {
    const level = levelFor((gameState?.log ?? []).filter(e => e.type === 'word' && (e as { status?: string }).status === 'valid').length);
    const blocks = a.jenga.blocks ?? 0;
    const pot = prizeFor(jengaPot(blocks), level);
    const next = prizeFor(V.jengaStep * (blocks + 1), level);
    chips.push(blocks > 0
      ? <HoldChip key="jenga" ms={V.jengaHoldMs} onHold={onJengaCash} testId="jenga-chip" spotlight="jenga"
          label={`Jenga tower: ${blocks} of ${V.jengaBlocks} blocks, ${pot} in the pot. Press and hold to cash out. Next block adds ${next}. A word under ${V.jengaMinLetters} letters, an invalid word or a strike topples it.`}>
          <span aria-hidden="true">🧱</span>{blocks}/{V.jengaBlocks} · <strong className="text-neon-yellow">HOLD TO CASH +{pot}</strong> · NEXT +{next} · {V.jengaMinLetters}+ LETTERS
        </HoldChip>
      : <Chip key="jenga" icon="🧱" label={`Jenga: play a ${V.jengaMinLetters}+ letter word to add the first block, worth ${next}.`}>FIRST BLOCK +{next} · {V.jengaMinLetters}+ LETTERS OR IT FALLS</Chip>);
  }
  if (a.inception) {
    const each = prizeFor(V.inceptionPerWord, levelFor((gameState?.log ?? []).filter(e => e.type === 'word' && (e as { status?: string }).status === 'valid').length));
    chips.push(<Chip key="inception" icon="🌀" label={`Inception: every real word hiding inside your next ${a.inception.words} words pays ${each}`}>WORDS INSIDE WORDS +{each} EACH · {a.inception.words} LEFT</Chip>);
  }
  if (a.centerSquare?.board) chips.push(<CenterSquareBoard key="centerSquare" board={a.centerSquare.board} got={a.centerSquare.got} words={a.centerSquare.words} />);
  // v7.71.1: Hadouken! waits for a boss on its own; it shows in the Gear menu, not here.
  if (a.priceIsRight) chips.push(<Chip key="price" icon="🏷️" label={`Bid: ${a.priceIsRight.bid} or more for ${a.priceIsRight.prize}, miss and lose ${a.priceIsRight.miss ?? 0}`}>{a.priceIsRight.bid}+ → +{a.priceIsRight.prize}{a.priceIsRight.miss ? ` / -${a.priceIsRight.miss}` : ''}</Chip>);
  if (a.psychicFriends && typeof a.psychicFriends.letters === 'number') chips.push(<Chip key="psychic" icon="🔮" label={`Psychic call: ${a.psychicFriends.letters}${a.psychicFriends.orMore ? ' or more' : ''} letters for ${a.psychicFriends.prize}`}>CALLED: {a.psychicFriends.letters}{a.psychicFriends.orMore ? '+' : ''} LETTERS · +{a.psychicFriends.prize}</Chip>);
  if (!chips.length) return null;
  return <div className="flex flex-wrap justify-center gap-1" aria-label="PowerPlay trackers">{chips}</div>;
};

/**
 * Greatest Hits (v7.52.0): the word closest to its next record, once it has 2 plays. v7.87.0 (the
 * owner's ask): it sits right above the tiles, where the player is looking while picking letters.
 */
export const HitsChip: React.FC<{ gameState: GameState | null }> = ({ gameState }) => {
  const hit = hitInProgress(gameState?.log ?? [], gameState?.hitsClaimed ?? []);
  if (!hit) return null;
  const left = hit.tier.letters - hit.plays;
  return (
    <div className="flex justify-center">
      <span data-testid="hits-chip" className="flex items-center gap-1.5 rounded-full bg-neon-yellow/20 ring-2 ring-neon-yellow px-3 py-1 text-base font-semibold text-white whitespace-nowrap shadow-[0_0_12px_rgba(250,204,21,0.45)] max-w-full overflow-hidden"
        aria-label={`Greatest Hits: ${hit.word} played ${hit.plays} of ${hit.tier.letters} times. ${left} more to go ${hit.tier.title} for ${hit.tier.points} points`}>
        <span aria-hidden="true">{hit.tier.icon}</span><span className="font-tile tracking-wide">{hit.word}</span> {hit.plays}/{hit.tier.letters} · {left === 1 ? 'ONE MORE' : `${left} MORE`} FOR {hit.tier.title} +{hit.tier.points.toLocaleString()}
      </span>
    </div>
  );
};

export default PowerPlayTrackers;
