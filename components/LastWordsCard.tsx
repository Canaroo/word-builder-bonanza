import React, { useEffect, useState } from 'react';
import type { GameState, Tile } from '../types';
import ArcadeButton from './ArcadeButton';
import { soundService } from '../services/soundService';
import { dictionaryService } from '../services/dictionaryService';
import { calculateScore } from '../services/gameUtils';
import { assignTilesToWord } from '../services/rackMatch';
import { LAST_WORDS, FINAL_JEOPARDY } from '../config/gameplay';
import { FINAL_CATEGORIES, finalBet, finalCategoryFor, finalCategorySolution, finalJeopardyTotal } from '../services/rules';
import { useArmDelay, END_CARD_ARM_MS } from './useArmDelay';

// Last Words (v7.42): the run is over, but the clock is stopped and the final hand is still on the
// table. One parting word, untimed, scores x3. A wrong guess costs nothing; "No last words" skips.
// It pays outside the run's words (no level, no offers, no time), then the run ends as usual.
export interface LastWordsResult { word: string; points: number }
/** v8.3.0: what the run-over card needs to tell the Final Jeopardy story (a word that fit, the clock). */
export interface LastWordsInfo { fitWord?: string; timedOut?: boolean }

/** A short bar that fills while taps are held off, so the wait reads as deliberate. */
export const ArmBar: React.FC = () => (
  <div className="w-full h-1 rounded-full bg-crt-950 overflow-hidden" aria-hidden="true">
    <div className="h-full bg-neon-yellow arm-fill" style={{ animationDuration: `${END_CARD_ARM_MS}ms` }} />
  </div>
);

const LastWordsCard: React.FC<{
  reason: 'strikes' | 'time';
  tiles: Tile[];
  gameState: GameState;
  /** 🐷 Hamm's savings lost because time ran out (v7.73.1). */
  piggyLost?: number;
  /** 💡 Final Jeopardy (v7.75.0): the category dealt when the run ended, and the bet once it's made (0 = no bet). */
  category?: string;
  bet?: number;
  onBet?: (bet: number) => void;
  /** v7.92.0: the category actually played, checked against the final hand and saved with the card ('none': no bet). */
  savedCategory?: string;
  onCategory?: (id: string) => void;
  /** v7.93.0: when the bet's clock runs out (epoch ms), saved with the card so a quit can't restart it. */
  deadline?: number;
  onDeadline?: (at: number) => void;
  onDone: (r: LastWordsResult | null, info?: LastWordsInfo) => void;
}> = ({ reason, tiles, gameState, piggyLost = 0, category, bet, onBet, savedCategory, onCategory, deadline, onDeadline, onDone }) => {
  const [picked, setPicked] = useState<number[]>([]);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LastWordsResult | null>(null);
  useEffect(() => { soundService.playPowerUp(); }, []);
  const armed = useArmDelay();

  const word = picked.map(i => tiles[i].letter).join('');
  // 💡 Final Jeopardy: bet before a tile can be tapped; the category only shows after the bet.
  // v7.92.0 (the owner's rule): the category must be one this final hand can actually make. The card
  // finds every everyday word the tiles spell, keeps the dealt category if one fits it, else picks one
  // that a word fits, and saves the choice ('none' when nothing fits: no bet is offered).
  const [words, setWords] = useState<string[] | null>(null);
  useEffect(() => {
    let alive = true;
    dictionaryService.playableWords(tiles.map(t => t.letter)).then(ws => { if (alive) setWords(ws); }).catch(() => { if (alive) setWords([]); });
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!words || savedCategory !== undefined || !onCategory) return;
    // A bet placed before this check (an older save) keeps the category it was placed on.
    onCategory(bet !== undefined ? (category ?? 'none') : finalCategoryFor(category ?? '', words));
  }, [words, savedCategory]); // eslint-disable-line react-hooks/exhaustive-deps
  const catId = savedCategory ?? (onCategory ? undefined : category);
  const cat = catId ? FINAL_CATEGORIES[catId] : undefined;
  const bets = FINAL_JEOPARDY.percents.map(p => ({ percent: p, amount: finalBet(gameState.score, p) })).filter(b => b.amount > 0);
  const dealing = !!category && catId === undefined;
  const betting = (!!cat || dealing) && !!onBet && bet === undefined && bets.length > 0;
  const placed = cat && bet && bet > 0 ? bet : 0;
  const fj = result && placed > 0 && cat ? finalJeopardyTotal(gameState.score, result.points, placed, cat.test(result.word)) : null;
  const fits = placed && word.length >= 3 ? cat!.test(word) : null;
  // v7.77.1: after a lost bet, show a word from these tiles that would have fit. Since v7.92.0 there
  // always is one: the category was picked because a word in this hand fits it.
  const fitWord = words && catId ? finalCategorySolution(catId, words) : undefined;
  const [skipped, setSkipped] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  // v7.93.0 (the owner's call): a bet makes it a challenge, FINAL_JEOPARDY.betSeconds to spell the last
  // word; no bet, no clock. The deadline is set once the bet is placed and saved with the card.
  useEffect(() => {
    if (placed > 0 && deadline === undefined && onDeadline) onDeadline(Date.now() + FINAL_JEOPARDY.betSeconds * 1000);
  }, [placed, deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  const [now, setNow] = useState(() => Date.now());
  const clockOn = placed > 0 && deadline !== undefined && !result && !skipped;
  useEffect(() => {
    if (!clockOn) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [clockOn]);
  const secsLeft = clockOn ? Math.max(0, Math.ceil((deadline! - now) / 1000)) : null;
  const lastTick = React.useRef<number | null>(null);
  useEffect(() => {
    if (secsLeft === null) return;
    if (secsLeft !== lastTick.current && secsLeft > 0 && secsLeft <= 10) soundService.playTick();
    lastTick.current = secsLeft;
    if (secsLeft === 0 && !busy) { soundService.playInvalidWord(); setTimedOut(true); setSkipped(true); }
  }, [secsLeft, busy]);
  // v8.3.0: a lost bet with no last word (skipped or the clock) also goes straight to the run-over card, once the
  // tiles have been checked for a word that would have fit.
  const sentSkip = React.useRef(false);
  useEffect(() => {
    if (!skipped || sentSkip.current || (cat && fitWord === undefined && words === null)) return;
    sentSkip.current = true;
    onDone(null, { timedOut, fitWord: fitWord ?? undefined });
  }, [skipped, words]); // eslint-disable-line react-hooks/exhaustive-deps
  const fitReveal = cat && (
    <div className="w-full rounded-lg bg-crt-950/80 ring-1 ring-[#d8b26a]/50 px-3 py-2" data-testid="fj-fit">
      {fitWord === undefined ? <p className="text-sm text-slate-300">Checking your tiles…</p>
        : fitWord ? (<>
          <p className="osd-text text-base text-[#e8c98a] leading-none">A WORD THAT FIT {cat.label}</p>
          <p className="font-tile font-extrabold text-2xl tracking-widest text-white">{fitWord}</p>
        </>) : <p className="text-sm text-slate-200 leading-snug">No word in these tiles fit {cat.label}.</p>}
    </div>
  );
  const submit = async () => {
    if (busy || result || word.length < 3) return;
    setBusy(true);
    const lower = word.toLowerCase();
    const ok = await dictionaryService.isValidWord(lower);
    setBusy(false);
    if (!ok) { setFlash(`${word}? Not a word. Try another.`); soundService.playInvalidWord(); setPicked([]); return; }
    const used = picked.map(i => tiles[i]);
    const base = calculateScore(lower, used, gameState).totalScore;
    const points = Math.max(0, Math.round(base * LAST_WORDS.multiplier));
    soundService.playMilestone();
    setResult({ word, points });
    // v8.3.0: the result goes straight to the run-over card (one card, not two).
    onDone({ word, points }, { fitWord: fitWord ?? undefined });
  };
  const canSpell = (w: string) => assignTilesToWord(w, tiles.map(t => t.letter));

  // v7.92.0 (the owner's ask: players missed the bet under the board): the bet is its own card, shown
  // before the Last Words board. It says what Final Jeopardy is in three steps, shows the final hand,
  // and offers the bets. The category stays hidden until the bet is placed.
  if (betting) return (
    <div className="sheet-overlay absolute inset-0 bg-crt-950/90 backdrop-blur-sm flex items-center justify-center z-50 p-3 animate-fade-in" role="dialog" aria-modal="true" aria-label="Final Jeopardy">
      <div className="sheet-box rounded-2xl px-4 py-5 max-w-md w-full flex flex-col items-center text-center gap-3 level-stage-in wood-panel ring-4 ring-[#c99a5a] shadow-[0_0_28px_rgba(201,154,90,0.4)]" data-testid="fj-bet-card">
        <p className="osd-text text-base tracking-[0.25em] text-slate-200">{reason === 'strikes' ? 'STRUCK OUT' : "TIME'S UP"} · ONE LAST CHANCE</p>
        <h2 className="font-display text-3xl leading-none"><span aria-hidden="true">💡 </span><span className="carved-title">FINAL JEOPARDY</span><span className="carved-rule" aria-hidden="true" /></h2>
        {/* v8.9.3 (the owner: players should see the score they're betting from): the score on a brass plaque. */}
        <div className="fj-score w-full rounded-xl bg-[#1a1008] ring-2 ring-[#d8b26a] px-3 py-1.5 flex items-baseline justify-center gap-3" data-testid="fj-score">
          <span className="osd-text text-sm tracking-[0.2em] text-[#e8c98a]">YOUR SCORE</span>
          <span className="font-osd text-4xl leading-none text-neon-yellow">{gameState.score.toLocaleString()}</span>
        </div>
        {piggyLost > 0 && <p className="text-sm text-neon-red leading-snug" data-testid="piggy-lost">🐷 Time ran out before you smashed Hamm: his {piggyLost.toLocaleString()} in savings are gone.</p>}
        {/* v7.109.0 (the owner: players tapped the tiles before choosing, and the category came as a surprise): beat 1 is
            only the choice. Each option is a box that says what it means, with its own button(s) inside it. The tiles show
            small, dimmed and locked, so nothing here looks tappable but the buttons. */}
        <p className="fj-lead text-[15px] text-slate-200 leading-snug">Your last word scores <strong className="text-neon-yellow">x{LAST_WORDS.multiplier}</strong> either way. First, choose:</p>
        <div className="w-full rounded-xl ring-2 ring-neon-yellow bg-neon-yellow/10 p-3 text-left flex flex-col gap-2" data-testid="fj-choice">
          <p className="font-display text-xl leading-none text-neon-yellow">⏱ Bet some points</p>
          <ul className="fj-steps text-[15px] text-white leading-snug flex flex-col gap-1" data-testid="fj-steps">
            <li>💡 A secret <strong>category</strong> flips over, like "5+ LETTERS".</li>
            <li>⏱ You get <strong>{FINAL_JEOPARDY.betSeconds} seconds</strong> to spell a word that fits it.</li>
            <li>✔ Fits: <strong className="text-neon-green">you win the bet</strong>. ✘ Misses or time runs out: <strong className="text-neon-red">you lose it</strong>.</li>
          </ul>
          <p className="fj-always text-[13px] text-[#e8c98a] leading-snug">Your tiles can always make a word that fits.</p>
          {(!armed || dealing) && <ArmBar />}
          <div className={`grid gap-2 ${bets.length > 1 ? 'grid-cols-2' : ''}`}>
            {bets.map(b => (
              <ArcadeButton key={b.percent} color="yellow" variant={b.percent === bets[bets.length - 1].percent ? undefined : 'outline'} disabled={!armed || dealing}
                data-testid="fj-bet" className="!h-auto !py-2 !px-2"
                onClick={() => { if (!armed || dealing) return; soundService.playPowerUp(); onBet!(b.amount); }}>
                <span className="flex flex-col items-center leading-tight"><span>Bet {b.amount.toLocaleString()}</span><span className="text-[0.7em] opacity-80 normal-case tracking-normal">{b.percent}% of your score{b.amount === FINAL_JEOPARDY.cap ? ', max' : ''}</span></span>
              </ArcadeButton>
            ))}
            {/* v8.9.3: where each bet leaves the score (before the last word's own points). */}
            {bets.map(b => (
              <p key={`odds-${b.percent}`} className="text-[13px] leading-tight text-center text-slate-200" data-testid="fj-bet-odds">
                <span className="text-neon-green">✔ {(gameState.score + b.amount).toLocaleString()}</span>
                <span className="text-slate-400"> · </span>
                <span className="text-neon-red">✘ {Math.max(0, gameState.score - b.amount).toLocaleString()}</span>
              </p>
            ))}
          </div>
          {bets.length > 0 && <p className="fj-odds-note text-[12px] leading-tight text-slate-300 text-center -mt-1">✔ win / ✘ lose, plus your last word's points.</p>}
        </div>
        <div className="w-full rounded-xl ring-1 ring-white/25 bg-white/5 px-3 py-2.5 text-left flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="font-display text-lg leading-none text-slate-100">🛋️ No bet</p>
            <p className="text-[14px] text-white leading-snug mt-1">No category, no clock. Your <strong className="text-neon-yellow">{gameState.score.toLocaleString()}</strong> is safe.</p>
          </div>
          <ArcadeButton color="slate" variant="outline" size="sm" className="shrink-0" disabled={!armed || dealing} data-testid="fj-no-bet" onClick={() => { if (armed && !dealing) onBet!(0); }}>Just spell</ArcadeButton>
        </div>
        <div className="w-full" aria-label="Your final hand, locked until you choose">
          <p className="osd-text text-sm text-slate-400 tracking-wider mb-1">🔒 YOUR TILES · YOU SPELL AFTER YOU CHOOSE</p>
          <div className="flex justify-center gap-1 opacity-70 pointer-events-none select-none" data-testid="fj-locked-tiles">
            {tiles.map(t => (
              <span key={t.id} className="w-8 h-8 rounded grid place-items-center font-tile font-extrabold text-base bg-[#3a2715] text-[#e8d7b0] ring-1 ring-white/10">{t.letter}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="sheet-overlay absolute inset-0 bg-crt-950/90 backdrop-blur-sm flex items-center justify-center z-50 p-3 animate-fade-in" role="dialog" aria-modal="true" aria-label="Last Words">
      <div className="sheet-box wood-panel ring-4 ring-[#c99a5a] shadow-[0_10px_28px_rgba(0,0,0,0.6)] rounded-2xl px-4 py-5 max-w-md w-full flex flex-col items-center text-center gap-3 level-stage-in">
        <p className="osd-text text-lg tracking-[0.3em] text-neon-red">{reason === 'strikes' ? 'STRUCK OUT' : "TIME'S UP"}</p>
        <h2 className="font-display text-3xl leading-none"><span aria-hidden="true">🎤 </span><span className="carved-title">LAST WORDS</span><span className="carved-rule" aria-hidden="true" /></h2>
        {piggyLost > 0 && <p className="text-sm text-neon-red leading-snug" data-testid="piggy-lost">🐷 Time ran out before you smashed Hamm: his {piggyLost.toLocaleString()} in savings are gone.</p>}
        {result ? (
          <>
            <p className="font-tile font-extrabold text-3xl tracking-widest text-white">{result.word}</p>
            <p className="font-display text-3xl text-neon-green leading-tight" aria-live="polite">+{result.points.toLocaleString()}</p>
            <p className="text-slate-200">A parting shot at x{LAST_WORDS.multiplier}. Mic dropped.</p>
            {placed > 0 && (cat!.test(result.word)
              ? <p className="font-display text-2xl text-neon-green" data-testid="fj-result">💡 FINAL JEOPARDY: +{placed.toLocaleString()}</p>
              : <><p className="font-display text-2xl text-neon-red" data-testid="fj-result">💡 FINAL JEOPARDY: −{(-fj!.betChange).toLocaleString()}</p>{fitReveal}</>)}
            {/* v7.108.2 (the owner's report): the button showed only the word's points. With a bet it now shows the sum,
                worked out by the same helper that pays it (finalJeopardyTotal). */}
            {placed > 0 && (
              <p className="osd-text text-base text-slate-300" data-testid="fj-total">
                WORD +{result.points.toLocaleString()} · BET {fj!.betChange >= 0 ? '+' : '−'}{Math.abs(fj!.betChange).toLocaleString()} = {fj!.total >= 0 ? '+' : '−'}{Math.abs(fj!.total).toLocaleString()}
              </p>
            )}
            <ArcadeButton color={fj && fj.total < 0 ? 'slate' : 'green'} className="w-full" data-testid="fj-take" onClick={() => onDone(result)}>
              {fj ? (fj.total >= 0 ? `Take the +${fj.total.toLocaleString()}` : `Accept the −${(-fj.total).toLocaleString()}`) : `Take the ${result.points.toLocaleString()}`}
            </ArcadeButton>
          </>
        ) : skipped ? (
          // No last word after a bet: the bet is lost, but show a word that would have fit first.
          <>
            {timedOut && <p className="osd-text text-xl text-neon-red" data-testid="fj-timeout">⏱ TIME'S UP! The clock beat you to it.</p>}
            <p className="font-display text-2xl text-neon-red" data-testid="fj-result">💡 FINAL JEOPARDY: -{placed.toLocaleString()}</p>
            {fitReveal}
            <ArcadeButton color="slate" className="w-full" onClick={() => onDone(null)}>End the run</ArcadeButton>
          </>
        ) : betting ? null : (
          <>
            {/* v7.109.0: the category flips in as a big banner pinned at the top, the bet and the clock inside it, so what to
                do and how long is left are read together. */}
            {placed > 0 && (
              <div className="w-full rounded-xl parchment-panel ring-2 ring-[#c99a5a] px-3 py-2.5 fj-reveal shadow-[0_6px_16px_rgba(0,0,0,0.45)]" data-testid="fj-category">
                <p className="osd-text text-sm text-[#7a5a1e] leading-none tracking-[0.2em]">💡 THE CATEGORY IS</p>
                <p className="font-display text-[1.9rem] text-white leading-tight mt-1" data-testid="fj-category-label">{cat!.label}</p>
                <p className="text-[14px] text-slate-100 leading-snug mt-1">Spell a word that fits: <strong className="text-neon-green">win +{placed.toLocaleString()}</strong>. Miss: <strong className="text-red-300">lose {placed.toLocaleString()}</strong>.</p>
                {secsLeft !== null && (
                  <div className="mt-2" data-testid="fj-clock" aria-live="polite">
                    <div className="flex items-center gap-2">
                      <p className={`font-display text-2xl leading-none shrink-0 ${secsLeft <= 10 ? 'text-neon-red animate-pulse' : 'text-neon-yellow'}`}>⏱ {secsLeft} sec</p>
                      <div className="h-2 flex-1 rounded-full bg-crt-950 overflow-hidden">
                        <div className={`h-full transition-[width] duration-200 ${secsLeft <= 10 ? 'bg-neon-red' : 'bg-neon-yellow'}`} style={{ width: `${Math.min(100, (secsLeft / FINAL_JEOPARDY.betSeconds) * 100)}%` }} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            <p className="text-slate-200 leading-snug text-[15px]">
              {placed > 0 ? <>Tap your tiles to spell it. A fake word costs only time. It scores <strong className="text-neon-yellow">x{LAST_WORDS.multiplier}</strong> too.</>
                : <>No bet, no clock. Spell <strong className="text-white">one more word</strong> from your final hand: it scores <strong className="text-neon-yellow">x{LAST_WORDS.multiplier}</strong>.</>}
            </p>
            {/* v7.109.0: the word row itself says whether it fits the category, in green or red. */}
            <div className={`w-full min-h-[3rem] rounded-lg bg-crt-950 flex items-center justify-center gap-1 px-2 font-tile font-extrabold text-2xl tracking-widest text-white transition-shadow ${fits === true ? 'ring-2 ring-neon-green shadow-[0_0_14px_rgba(111,224,140,0.45)]' : fits === false ? 'ring-2 ring-neon-red/80' : 'ring-1 ring-white/15'}`} data-testid="fj-word" data-fits={fits === null ? undefined : String(fits)}>
              {word || <span className="text-slate-500 text-base font-sans font-normal">{placed > 0 ? `Spell a word for ${cat!.label}` : 'Tap tiles to build a word'}</span>}
            </div>
            <p className={`osd-text text-lg min-h-[1.5rem] ${fits === true && !flash && !busy ? 'text-neon-green' : fits === false && !flash && !busy ? 'text-neon-red' : 'text-neon-yellow'}`} aria-live="polite">{!armed ? 'GET READY…' : busy ? 'Checking…' : flash ?? (fits === true ? `✔ FITS ${cat!.label} · SUBMIT TO WIN +${placed.toLocaleString()}` : fits === false ? `✘ DOESN'T FIT ${cat!.label} YET` : '')}</p>
            {!armed && <ArmBar />}
            <div className="grid grid-cols-4 gap-1.5 w-full">
              {tiles.map((t, i) => (
                <button key={t.id} type="button"
                  disabled={!armed}
                  onPointerDown={e => { e.preventDefault(); if (!armed) return; setFlash(null); setPicked(p => (p.includes(i) ? p.filter(x => x !== i) : [...p, i])); }}
                  aria-label={`Last Words tile ${t.letter} with ${t.points} points`}
                  className={`relative h-14 rounded-lg grid place-items-center font-tile font-extrabold text-2xl tile-3d select-none touch-none ${picked.includes(i) ? 'bg-neon-yellow text-crt-900 -translate-y-1' : 'bg-[#f6e7c1] text-crt-900'}`}>
                  {t.letter}<span className="absolute bottom-0.5 right-1 font-osd text-xs">{t.points}</span>
                </button>
              ))}
            </div>
            <div className="w-full grid grid-cols-2 gap-2">
              <ArcadeButton color="slate" variant="outline" onClick={() => { setPicked([]); setFlash(null); }}>Clear</ArcadeButton>
              <ArcadeButton color="green" onClick={submit} disabled={!armed || word.length < 3 || busy || !canSpell(word)}>Submit</ArcadeButton>
            </div>
            <ArcadeButton variant="text" color="slate" disabled={!armed} onClick={() => { if (!armed) return; if (placed > 0) setSkipped(true); else onDone(null); }}>{placed > 0 ? `No last words (lose the ${placed.toLocaleString()} bet)` : 'No last words, end the run'}</ArcadeButton>
          </>
        )}
      </div>
    </div>
  );
};

export default LastWordsCard;
