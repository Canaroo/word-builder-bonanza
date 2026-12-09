import { EventFrame, EventChips } from './EventCard';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import GameHud from './GameHud';
import { juice } from '../services/juice';
import ArcadeButton from './ArcadeButton';
import { MINI_GAME_VALUES as M, GATES, MAGNIFICENT_SEVEN } from '../config/gameplay';
import { MINI_GAMES } from '../data/miniGames';
import type { GameState, MiniGameId, Tile } from '../types';
import { scramble, BIG_ONE_WORDS, LADDER_FALLBACK } from '../data/gates';
import { wheelLetterPay, wheelBoard, wheelSolved } from '../services/rules';
import { WINNERS_CIRCLE_CLUES } from '../data/winnersCircle';
import { dictionaryService } from '../services/dictionaryService';
import { calculateScore } from '../services/gameUtils';
import { TILE_DISTRIBUTION } from '../constants';
import { soundService } from '../services/soundService';
import { dartPoints, dicePrize, bowlFirstBall, bowlSecondBall, bowlPrize, hoopShot, hoopsPrize, goalPrize, golfStroke, golfPrize, GOLF_CUP, ringTossPoints, riffPrize, strikerSwing, strikerPrize, pitStopPrize, coasterRide, coasterPrize, sealPrize, montePrize,
  lureCatch, lurePrize, dialDistance, dialCombo, dialPrize, wireBomb, wirePrize, eggKind, eggPoints, leapPrize, leapHit, LEAP_FROG, mathProblem, mathPoints, ladderMissDetail, ladderAnswers, villageHits, villagePay, type MathProblem, coasterZone, coasterMarks, type CoasterZone } from '../services/miniGameRules';
import HeroArt from './HeroArt';
import type { LureCatch, WireBomb, WireColor, EggKind } from '../services/miniGameRules';

// Arcade mini-games (v7.38.0). Spelling an arcade word (GAME, MOLE, CLAW, DART, GOAL, DICE, BOWL,
// TEE, NET) opens this card: an intro with Play or Skip, the game, then the result, which pays
// points through APPLY_MINIGAME. Progress is saved in the pop-up's data (like the gamble cards), so
// quitting mid-game and resuming carries on instead of starting over.

export interface MiniGameResult { points: number; headline: string; detail: string; /** Seconds for the run's clock, paid in full (v8.11.0: the Magnificent Seven's fiesta). */ seconds?: number }
type Finish = (r: MiniGameResult) => void;
/** What each game receives: the finish callback, the pop-up's data, and the run (the bonus stage scores with it). */
interface GameProps { finish: Finish; extra?: Record<string, any>; gameState?: GameState }

const Save = createContext<{ saved?: Record<string, unknown>; save?: (key: string, value: unknown) => void }>({});
function useSaved<T>(key: string, init: T | (() => T)): [T, (value: T) => void] {
  const { saved, save } = useContext(Save);
  const restored = !!saved && key in saved;
  const [value, setValue] = useState<T>(() => (restored ? (saved![key] as T) : typeof init === 'function' ? (init as () => T)() : init));
  // The opening deal (the riff, v7.46) is saved right away, so quitting and resuming can't redraw it.
  useEffect(() => { if (!restored) save?.(key, value); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [value, (next: T) => { setValue(next); save?.(key, next); }];
}

const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };
const tick = () => soundService.playTileClick();

/** Seconds since the component started (or `running` turned on), updated every animation frame. */
function useClock(running = true): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const start = performance.now() - t * 1000;
    const loop = (now: number) => { setT((now - start) / 1000); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]); // eslint-disable-line react-hooks/exhaustive-deps
  return t;
}

// --- GAME: Pong ---------------------------------------------------------------------------------
const PONG_W = 300, PONG_H = 360, PADDLE_W = 64, PADDLE_H = 9, BALL_R = 7, PLAYER_Y = PONG_H - 22, CPU_Y = 22;
const Pong: React.FC<{ finish: Finish }> = ({ finish }) => {
  const [score, setScore] = useSaved('pong', { me: 0, cpu: 0 });
  const [, setFrame] = useState(0);
  const me = useRef(PONG_W / 2), cpu = useRef(PONG_W / 2);
  const ball = useRef({ x: PONG_W / 2, y: PONG_H / 2, vx: 1.6, vy: 4.2, wait: 900 });
  const scoreRef = useRef(score);
  const svgRef = useRef<SVGSVGElement>(null);
  const done = useRef(false);
  // The CPU aims a little off, more so the longer a rally runs, so it can be beaten (a perfect
  // tracker used to rally forever at 0-0).
  const rally = useRef(0), cpuError = useRef(0);

  useEffect(() => {
    let raf = 0, last = performance.now();
    const serve = () => { const dir = Math.random() < 0.5 ? -1 : 1; rally.current = 0; cpuError.current = 0; ball.current = { x: PONG_W / 2, y: PONG_H / 2, vx: dir * (1.4 + Math.random()), vy: 4.2, wait: 700 }; };
    const point = (mine: boolean) => {
      const s = { me: scoreRef.current.me + (mine ? 1 : 0), cpu: scoreRef.current.cpu + (mine ? 0 : 1) };
      scoreRef.current = s; setScore(s); buzz(mine ? [20, 30, 20] : 60);
      if (mine) soundService.playMilestone();
      if (s.me >= M.pong.toWin || s.cpu >= M.pong.toWin) {
        done.current = true;
        const won = s.me >= M.pong.toWin;
        setTimeout(() => finish(won
          ? { points: M.pong.prize, headline: `YOU WIN ${s.me}-${s.cpu}! +${M.pong.prize}`, detail: 'Game on, and game over for the CPU.' }
          : { points: 0, headline: `CPU WINS ${s.cpu}-${s.me}`, detail: 'The computer got there first. No prize this time.' }), 700);
        return;
      }
      serve();
    };
    const loop = (now: number) => {
      const dt = Math.min(3, (now - last) / 16.67); last = now;
      const b = ball.current;
      if (!done.current) {
        if (b.wait > 0) b.wait -= dt * 16.67;
        else {
          b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx); }
          if (b.x > PONG_W - BALL_R) { b.x = PONG_W - BALL_R; b.vx = -Math.abs(b.vx); }
          const speed = Math.hypot(b.vx, b.vy);
          // Paddles: the bounce angle depends on where the ball hits.
          const hit = (px: number, down: boolean) => {
            let along = (b.x - px) / (PADDLE_W / 2);
            if (Math.abs(along) < 0.25) along = (along < 0 ? -1 : 1) * (0.25 + Math.random() * 0.2); // no dead-straight returns
            if (!down) { rally.current += 1; cpuError.current = (Math.random() * 2 - 1) * (14 + rally.current * 6); }
            const s = Math.min(9.5, speed * 1.1);
            b.vx = along * s * 0.75;
            b.vy = (down ? 1 : -1) * Math.sqrt(Math.max(1, s * s - b.vx * b.vx));
            tick(); buzz(6);
          };
          if (b.vy > 0 && b.y + BALL_R >= PLAYER_Y - PADDLE_H / 2 && b.y < PLAYER_Y && Math.abs(b.x - me.current) <= PADDLE_W / 2 + BALL_R) hit(me.current, false);
          if (b.vy < 0 && b.y - BALL_R <= CPU_Y + PADDLE_H / 2 && b.y > CPU_Y && Math.abs(b.x - cpu.current) <= PADDLE_W / 2 + BALL_R) hit(cpu.current, true);
          if (b.y > PONG_H + BALL_R) point(false);
          else if (b.y < -BALL_R) point(true);
        }
        // The CPU chases the ball only while it's coming its way, and not quite fast enough.
        const target = b.vy < 0 ? b.x + cpuError.current : PONG_W / 2;
        const step = 2.35 * dt;
        cpu.current += Math.max(-step, Math.min(step, target - cpu.current));
      }
      setFrame(f => f + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const aim = (clientX: number) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    // v8.13.0: the court fills the card, so the drawing is letterboxed inside the svg box.
    const k = Math.min(box.width / PONG_W, box.height / PONG_H);
    const left = box.left + (box.width - PONG_W * k) / 2;
    me.current = Math.max(PADDLE_W / 2, Math.min(PONG_W - PADDLE_W / 2, (clientX - left) / k));
  };
  const b = ball.current;
  return (
    <>
      <GameHud right={<span>FIRST TO {M.pong.toWin}</span>}><span>YOU {score.me} · CPU {score.cpu}</span></GameHud>
      {/* v8.13.0: a CRT in a wooden cabinet bezel; the court fills the card. */}
      <div className="arcade-board ev-grow pong-bezel" data-testid="pong-board">
        <svg ref={svgRef} viewBox={`0 0 ${PONG_W} ${PONG_H}`} className="pong-screen touch-none select-none"
          onPointerDown={e => { (e.target as Element).setPointerCapture?.(e.pointerId); aim(e.clientX); }} onPointerMove={e => aim(e.clientX)} role="img" aria-label={`Pong: you ${score.me}, CPU ${score.cpu}`}>
          <rect width={PONG_W} height={PONG_H} fill="#0c140e" />
          <text x={PONG_W / 2} y={PONG_H / 2 - 22} textAnchor="middle" fontSize={130} fontFamily="VT323, monospace" fill="#4a3f2a">{score.cpu}</text>
          <text x={PONG_W / 2} y={PONG_H / 2 + 96} textAnchor="middle" fontSize={130} fontFamily="VT323, monospace" fill="#4a3f2a">{score.me}</text>
          <line x1={0} x2={PONG_W} y1={PONG_H / 2} y2={PONG_H / 2} stroke="#d8c79a" strokeOpacity={0.35} strokeDasharray="8 10" strokeWidth={3} />
          <g className="pong-phosphor">
            <rect x={cpu.current - PADDLE_W / 2} y={CPU_Y - PADDLE_H / 2} width={PADDLE_W} height={PADDLE_H} rx={2} fill="#e0806a" />
            <rect x={me.current - PADDLE_W / 2} y={PLAYER_Y - PADDLE_H / 2} width={PADDLE_W} height={PADDLE_H} rx={2} fill="#ffe7a3" />
            <rect x={b.x - BALL_R} y={b.y - BALL_R} width={BALL_R * 2} height={BALL_R * 2} fill="#fff6dc" />
          </g>
          <text x={8} y={PONG_H - 6} fontSize={11} fill="#ffe7a3" fillOpacity={0.6} fontFamily="VT323, monospace">YOU</text>
          <text x={8} y={16} fontSize={11} fill="#e0806a" fillOpacity={0.6} fontFamily="VT323, monospace">CPU</text>
        </svg>
        <span className="pong-scan" aria-hidden="true" />
      </div>
      <p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">DRAG ANYWHERE ON THE SCREEN TO MOVE YOUR PADDLE</p>
    </>
  );
};

/** v8.13.0: a drawn mole (the gold one wears a crown), so Whac-A-Mole isn't a hamster. */
const MoleFace: React.FC<{ gold: boolean; bad?: boolean }> = ({ gold, bad }) => (
  <svg viewBox="0 0 60 56" className={`mole-face${bad ? ' mole-bad' : ''}`}>
    <path d="M6 56V30C6 14 16 4 30 4s24 10 24 26v26Z" fill={bad ? '#3a3040' : gold ? '#e6b54c' : '#7a5233'} stroke={bad ? '#120c16' : gold ? '#8a5a12' : '#3e2611'} strokeWidth="2" />
    <ellipse cx="30" cy="44" rx="14" ry="12" fill={bad ? '#6a5a70' : gold ? '#ffe7a3' : '#b88a60'} />
    {bad ? (<>
      {/* v8.22.0: the bad mole: a black bandit mask, red eyes and angry brows. */}
      <path d="M9 21c6-5 36-5 42 0v8c-6 4-36 4-42 0Z" fill="#0b0809" />
      <circle cx="21" cy="25" r="3.4" fill="#ff3b2f" /><circle cx="39" cy="25" r="3.4" fill="#ff3b2f" />
      <path d="M14 15l12 5M46 15l-12 5" stroke="#0b0809" strokeWidth="3" strokeLinecap="round" />
    </>) : (<>
      <circle cx="21" cy="24" r="3.2" fill="#140c06" /><circle cx="39" cy="24" r="3.2" fill="#140c06" />
      <circle cx="22" cy="23" r="1" fill="#fff" /><circle cx="40" cy="23" r="1" fill="#fff" />
    </>)}
    <ellipse cx="30" cy="33" rx="5.5" ry="4" fill="#e88f9a" stroke="#7a3340" strokeWidth="1" />
    <path d="M22 35h-10M22 38l-9 3M38 35h10M38 38l9 3" stroke={gold ? '#8a5a12' : '#2a1a0d'} strokeWidth="1" strokeLinecap="round" />
    {gold && <path d="M18 8l4 6 8-8 8 8 4-6v9H18Z" fill="#fff1a8" stroke="#8a5a12" strokeWidth="1.2" />}
  </svg>
);

/** v8.13.0: Find the Lady's card faces: card 0 is the queen of hearts, 1 and 2 are plain cards. */
const CARD_FACES = [{ rank: 'Q', suit: '♥', red: true }, { rank: '7', suit: '♣', red: false }, { rank: '4', suit: '♠', red: false }];
const CardFace: React.FC<{ card: number }> = ({ card }) => {
  const f = CARD_FACES[card];
  return (
    <span className={`monte-face ${f.red ? 'is-red' : ''}`} aria-hidden="true">
      <i className="mf-tl">{f.rank}<br />{f.suit}</i>
      <b>{card === 0 ? '👸' : f.suit}</b>
      <i className="mf-br">{f.rank}<br />{f.suit}</i>
    </span>
  );
};

// --- MOLE: Whac-A-Mole ---------------------------------------------------------------------------
const Mole: React.FC<{ finish: Finish }> = ({ finish }) => {
  const [progress, setProgress] = useSaved('mole', { left: M.mole.seconds * 1000, score: 0, bops: 0 });
  const [holes, setHoles] = useState<(null | { gold: boolean; bad?: boolean; until: number })[]>(Array(9).fill(null));
  const state = useRef(progress);
  const ended = useRef(false);
  useEffect(() => {
    let last = performance.now(), nextSpawn = 400, saveIn = 1000;
    const timer = setInterval(() => {
      const now = performance.now(), dt = now - last; last = now;
      const s = state.current;
      s.left = Math.max(0, s.left - dt);
      nextSpawn -= dt; saveIn -= dt;
      setHoles(h => {
        const next = h.map(m => (m && m.until < now ? null : m));
        if (nextSpawn <= 0 && s.left > 0) {
          const empty = next.map((m, i) => (m ? -1 : i)).filter(i => i >= 0);
          if (empty.length) {
            const bad = Math.random() < M.mole.badChance;
            next[empty[Math.floor(Math.random() * empty.length)]] = { bad, gold: !bad && Math.random() < M.mole.goldChance, until: now + M.mole.upMs + Math.random() * M.mole.upExtraMs };
          }
          nextSpawn = M.mole.spawnMs + Math.random() * M.mole.spawnExtraMs;
        }
        return next;
      });
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      if (s.left <= 0 && !ended.current) {
        ended.current = true; setProgress({ ...s });
        finish({ points: s.score, headline: s.score ? `${s.bops} BOPS! +${s.score}` : 'NO BOPS', detail: s.bops ? `You bopped ${s.bops} ${s.bops === 1 ? 'mole' : 'moles'} in ${M.mole.seconds} seconds.` : 'They were too quick this time.' });
      }
    }, 50);
    return () => clearInterval(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const bop = (i: number, at?: Element) => {
    const m = holes[i];
    if (!m || state.current.left <= 0 || ended.current) return;
    if (m.bad) {
      // v8.22.0: the bad mole ends the game on the spot; the points already bopped are kept.
      const s = state.current;
      if (at) juice.hit(at, 'OUCH!', 'bad');
      s.left = 0; ended.current = true; setProgress({ ...s });
      setHoles(h => h.map((x, j) => (j === i ? x : null)));
      finish({ points: s.score, headline: s.score ? `BAD MOLE! +${s.score}` : 'BAD MOLE!', detail: `You bopped the bad mole, so the game's over. ${s.bops ? `You keep your ${s.bops} ${s.bops === 1 ? 'bop' : 'bops'}.` : 'No bops to keep.'}` });
      return;
    }
    const got = m.gold ? M.mole.goldMole : M.mole.perMole;
    if (at) juice.hit(at, `+${got}`, m.gold ? 'gold' : 'good');
    state.current.score += got;
    state.current.bops += 1;
    setHoles(h => h.map((x, j) => (j === i ? null : x)));
    tick();
  };
  const s = state.current;
  return (
    <>
      <GameHud ms={s.left} total={M.mole.seconds * 1000} warnBelow={3000}><span>+{s.score}</span></GameHud>
      {/* v8.13.0: a lawn of dirt mounds; moles pop up out of the holes. */}
      <div className="arcade-board ev-grow mole-lawn" data-testid="mole-board">
        <div className="mole-grid">
          {holes.map((m, i) => (
            <button key={i} type="button" onPointerDown={e => { e.preventDefault(); bop(i, e.currentTarget); }} aria-label={m ? (m.bad ? 'Bad mole' : m.gold ? 'Gold mole' : 'Mole') : 'Empty hole'}
              className="mole-hole select-none touch-none">
              <span className="mole-pit" aria-hidden="true" />
              <span className="mole-slot" aria-hidden="true">{m && <MoleFace gold={m.gold} bad={m.bad} />}</span>
              <span className="mole-lip" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </>
  );
};

// --- CLAW: claw machine --------------------------------------------------------------------------
const CLAW_PRIZES = [
  { icon: '🧸', trophy: false }, { icon: '🐻', trophy: false }, { icon: '🏆', trophy: true }, { icon: '🦆', trophy: false }, { icon: '🐰', trophy: false },
];
const Claw: React.FC<{ finish: Finish }> = ({ finish }) => {
  const [pos, setPos] = useState(0);
  const [drop, setDrop] = useSaved<{ slot: number; slip: boolean } | null>('claw', null);
  const [stage, setStage] = useState<'aim' | 'down' | 'up' | 'done'>(drop ? 'done' : 'aim');
  const boxRef = useRef<HTMLDivElement>(null);
  const release = () => {
    if (drop) return;
    const slot = Math.round(pos);
    const prize = CLAW_PRIZES[slot];
    const slip = Math.random() < (prize.trophy ? M.claw.trophySlip : M.claw.plushSlip);
    setDrop({ slot, slip }); setStage('down'); soundService.playPowerUp();
    setTimeout(() => { tick(); buzz(15); setStage('up'); }, 700);
    setTimeout(() => { setStage('done'); buzz(slip ? 60 : [20, 30, 20]); if (!slip) soundService.playMilestone(); }, 1700);
  };
  useEffect(() => {
    if (stage !== 'done' || !drop) return;
    const prize = CLAW_PRIZES[drop.slot];
    const points = drop.slip ? 0 : prize.trophy ? M.claw.trophy : M.claw.plush;
    const t = setTimeout(() => finish(drop.slip
      ? { points: 0, headline: 'IT SLIPPED!', detail: `The claw had the ${prize.icon} and let go. Classic claw.` }
      : { points, headline: `GOT THE ${prize.icon}! +${points}`, detail: prize.trophy ? 'The trophy! The claw has chosen.' : 'A plush prize. The claw has chosen.' }), 900);
    return () => clearTimeout(t);
  }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps
  const x = drop ? drop.slot : pos;
  const aimAt = (clientX: number) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || drop) return;
    setPos(Math.max(0, Math.min(4, ((clientX - box.left) / box.width) * 5 - 0.5)));
  };
  const clawY = stage === 'down' ? '58%' : '4%';
  const carrying = drop && (stage === 'up' || (stage === 'done' && !drop.slip));
  return (
    <>
      <GameHud><span>🧸 +{M.claw.plush} · 🏆 +{M.claw.trophy}</span></GameHud>
      {/* v8.14.0: a claw machine cabinet: a marquee, glass, a gantry rail, a pile of prizes and a chute. */}
      <div className="arcade-board ev-grow claw-cab" data-testid="claw-board">
        <span className="claw-marquee" aria-hidden="true">GRAB-A-PRIZE</span>
        <div ref={boxRef} className="claw-glass touch-none select-none" onPointerDown={e => aimAt(e.clientX)} onPointerMove={e => { if (e.buttons) aimAt(e.clientX); }}>
          <span className="claw-rail" aria-hidden="true" />
          <div className="claw-arm" style={{ left: `${(x + 0.5) * 20}%`, top: clawY, transitionDuration: stage === 'aim' ? '60ms' : '700ms' }}>
            <span className="claw-cable" />
            <svg viewBox="0 0 40 30" className="claw-grip" aria-hidden="true"><rect x="14" y="0" width="12" height="8" rx="2" fill="#c9c3b0" stroke="#3a3a3a" />
              <path d={carrying || stage === 'down' ? 'M15 8 L8 22 L14 28 M25 8 L32 22 L26 28' : 'M15 8 L3 20 L8 28 M25 8 L37 20 L32 28'} fill="none" stroke="#c9c3b0" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {carrying && <div className="claw-carried">{CLAW_PRIZES[drop!.slot].icon}</div>}
          </div>
          <div className="claw-pile">
            {CLAW_PRIZES.map((p, i) => <span key={i} className={drop && drop.slot === i && (stage === 'up' || (stage === 'done' && !drop.slip)) ? 'opacity-0' : ''}>{p.icon}</span>)}
          </div>
        </div>
      </div>
      {!drop ? (
        <div className="w-full flex items-center gap-2">
          <ArcadeButton kind="choice" onClick={() => { tick(); setPos(p => Math.max(0, Math.round(p) - 1)); }} aria-label="Move the claw left">◀</ArcadeButton>
          <ArcadeButton kind="main" className="flex-1" onClick={release}>▼ Drop the Claw</ArcadeButton>
          <ArcadeButton kind="choice" onClick={() => { tick(); setPos(p => Math.min(4, Math.round(p) + 1)); }} aria-label="Move the claw right">▶</ArcadeButton>
        </div>
      ) : <p className="osd-text text-lg leading-none text-[#e8c98a]">{stage === 'done' ? (drop.slip ? 'IT SLIPPED…' : 'GOT IT!') : 'THE CLAW DESCENDS…'}</p>}
    </>
  );
};

// --- DART: darts --------------------------------------------------------------------------------
const BOARD_R = 120;
const Darts: React.FC<{ finish: Finish }> = ({ finish }) => {
  const [throws, setThrows] = useSaved<{ x: number; y: number; pts: number }[]>('darts', []);
  const svgRef = useRef<SVGSVGElement>(null);
  const t = useClock(throws.length < M.darts.darts);
  const cx = Math.sin(t * 1.7) * BOARD_R * 0.85, cy = Math.sin(t * 2.3 + 1) * BOARD_R * 0.75;
  const throwDart = () => {
    if (throws.length >= M.darts.darts) return;
    const x = cx + (Math.random() - 0.5) * 10, y = cy + (Math.random() - 0.5) * 10;
    const pts = dartPoints(Math.hypot(x, y), BOARD_R);
    const next = [...throws, { x, y, pts }];
    setThrows(next); tick(); buzz(pts >= M.darts.bull ? [20, 30, 20] : 12);
    const box = svgRef.current?.getBoundingClientRect();
    if (box) {
      const k = Math.min(box.width, box.height) / 280;
      const at = { x: box.left + box.width / 2 + x * k, y: box.top + box.height / 2 + y * k };
      if (pts) { juice.popNumber(at, `+${pts}`, pts >= M.darts.bull ? 'gold' : 'good'); juice.burst(at, { tone: pts >= M.darts.bull ? 'gold' : 'good', count: pts >= M.darts.bull ? 14 : 6 }); }
      else juice.popNumber(at, 'MISS', 'bad');
    }
    if (next.length >= M.darts.darts) {
      const sum = next.reduce((s, d) => s + d.pts, 0);
      setTimeout(() => finish({ points: sum, headline: sum ? `${sum} POINTS!` : 'ALL MISSES', detail: `Your darts: ${next.map(d => d.pts || 'miss').join(', ')}.` }), 700);
    }
  };
  const left = M.darts.darts - throws.length;
  return (
    <>
      <GameHud right={<span>{left} {left === 1 ? 'DART' : 'DARTS'} LEFT</span>}><span>+{throws.reduce((s, d) => s + d.pts, 0)}</span></GameHud>
      <EventChips chips={[
        { icon: '🔴', value: `+${M.darts.bull}`, label: 'bullseye', tone: 'good' },
        { icon: '🟢', value: `+${M.darts.inner}`, label: 'inner ring', tone: 'good' },
        { icon: '⚪', value: `+${M.darts.outer}`, label: 'outer ring', tone: 'info' },
      ]} />
      {/* v8.13.0: a real-looking board on a cork backboard; it fills the card. */}
      <div className="arcade-board ev-grow darts-wall" data-testid="darts-board">
        <svg ref={svgRef} viewBox="-140 -140 280 280" className="absolute inset-0 w-full h-full select-none" role="img" aria-label="Dartboard">
          <circle r={138} fill="url(#dart-cork)" />
          <defs>
            <radialGradient id="dart-cork"><stop offset="0.8" stopColor="#8a6438" /><stop offset="1" stopColor="#4e3418" /></radialGradient>
          </defs>
          <circle r={BOARD_R + 10} fill="#141010" />
          {Array.from({ length: 20 }, (_, i) => {
            const wedge = (r0: number, r1: number, fill: string) => {
              const a0 = ((i - 0.5) / 20) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 0.5) / 20) * Math.PI * 2 - Math.PI / 2;
              const p = (r: number, a: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
              return <path key={`${r0}-${i}`} d={`M${p(r0, a0)} L${p(r1, a0)} A${r1} ${r1} 0 0 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`} fill={fill} />;
            };
            return (
              <g key={i}>
                {wedge(BOARD_R * 0.45, BOARD_R, i % 2 ? '#e9dcb8' : '#1d1713')}
                {wedge(BOARD_R * 0.12, BOARD_R * 0.45, i % 2 ? '#2f7a45' : '#b8323c')}
              </g>
            );
          })}
          <circle r={BOARD_R * 0.12} fill="#b8323c" stroke="#2f7a45" strokeWidth={4} />
          {[0.12, 0.45, 1].map(r => <circle key={r} r={BOARD_R * r} fill="none" stroke="#cfc6ad" strokeWidth={1.4} />)}
          {throws.map((d, i) => (
            <g key={i} transform={`translate(${d.x} ${d.y})`} className="dart-stuck">
              <circle r={3.2} fill="#fff6dc" stroke="#2a1804" strokeWidth={1} />
              <path d="M0 0 L10 -16" stroke="#c9a24f" strokeWidth={3} strokeLinecap="round" />
              <path d="M8 -13 L18 -22 L12 -12 L19 -11 Z" fill="#b8323c" stroke="#2a1804" strokeWidth={0.8} />
            </g>
          ))}
          {throws.length < M.darts.darts && (
            <g transform={`translate(${cx} ${cy})`} fill="none">
              <g stroke="#120b06" strokeWidth={5}><circle r={10} /><line x1={-16} x2={16} /><line y1={-16} y2={16} /></g>
              <g stroke="#fff6dc" strokeWidth={2}><circle r={10} /><line x1={-16} x2={16} /><line y1={-16} y2={16} /></g>
            </g>
          )}
        </svg>
      </div>
      {throws.length < M.darts.darts && <><p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">TAP THROW WHEN THE CROSSHAIR IS ON THE MIDDLE</p><ArcadeButton kind="main" className="w-full" onClick={throwDart}>🎯 Throw!</ArcadeButton></>}
    </>
  );
};

// --- GOAL: penalty shootout ---------------------------------------------------------------------
const ZONES = [{ id: 'TL', x: 18, y: 25 }, { id: 'TR', x: 82, y: 25 }, { id: 'C', x: 50, y: 50 }, { id: 'BL', x: 18, y: 75 }, { id: 'BR', x: 82, y: 75 }];
const Goal: React.FC<{ finish: Finish }> = ({ finish }) => {
  const [kicks, setKicks] = useSaved<{ aim: number; keeper: number }[]>('goal', []);
  const [anim, setAnim] = useState(false);
  const last = kicks[kicks.length - 1];
  const goals = kicks.filter(k => k.aim !== k.keeper).length;
  const kick = (aim: number) => {
    if (anim || kicks.length >= M.goal.kicks) return;
    const keeper = Math.floor(Math.random() * ZONES.length);
    const next = [...kicks, { aim, keeper }];
    setKicks(next); setAnim(true); tick();
    setTimeout(() => {
      setAnim(false);
      const scored = aim !== keeper;
      buzz(scored ? [20, 30, 20] : 60);
      if (scored) soundService.playMilestone();
      if (next.length >= M.goal.kicks) {
        const g = next.filter(k => k.aim !== k.keeper).length;
        const pts = goalPrize(g);
        setTimeout(() => finish({ points: pts, headline: g === M.goal.kicks ? `HAT TRICK! +${pts}` : g ? `${g} ${g === 1 ? 'GOAL' : 'GOALS'}! +${pts}` : 'ALL SAVED', detail: `You scored ${g} of ${M.goal.kicks}.` }), 600);
      }
    }, 650);
  };
  const shot = last && !anim ? (last.aim !== last.keeper ? 'goal' : 'saved') : null;
  const keeperZone = last ? ZONES[last.keeper] : null;
  const dive = keeperZone ? (keeperZone.x < 40 ? -1 : keeperZone.x > 60 ? 1 : 0) : 0;
  return (
    <>
      <GameHud right={<span>KICK {Math.min(kicks.length + 1, M.goal.kicks)} OF {M.goal.kicks}</span>}><span>{goals} {goals === 1 ? 'GOAL' : 'GOALS'}</span></GameHud>
      {/* v8.13.0: a real goal: posts, a net, a striped pitch and a keeper who dives. */}
      <div className="arcade-board ev-grow goal-pitch" data-testid="goal-board">
        <div className="goal-frame">
          <div className="goal-net" aria-hidden="true" />
          {ZONES.map((z, i) => (
            <button key={z.id} type="button" onClick={() => kick(i)} disabled={anim || kicks.length >= M.goal.kicks} aria-label={`Kick to ${z.id}`}
              className="goal-target" style={{ left: `${z.x}%`, top: `${z.y}%` }}><span /></button>
          ))}
          <span className={`goal-keeper ${last ? 'goal-dived' : ''}`} aria-hidden="true"
            style={{ left: `${keeperZone ? keeperZone.x : 50}%`, top: `${keeperZone ? keeperZone.y : 62}%`, rotate: `${dive * 55}deg` }}>
            <i className="gk-glove gk-l" /><i className="gk-head" /><i className="gk-body" /><i className="gk-glove gk-r" />
          </span>
          {last && <span className="goal-ball" aria-hidden="true" style={{ left: `${ZONES[last.aim].x}%`, top: `${anim ? 125 : ZONES[last.aim].y}%`, scale: anim ? '1.4' : '1' }}>⚽</span>}
        </div>
        {!last && <span className="goal-spot" aria-hidden="true">⚽</span>}
        {shot && <span className={`goal-call ${shot === 'goal' ? 'is-goal' : 'is-saved'}`} aria-live="polite">{shot === 'goal' ? 'GOAL!' : 'SAVED!'}</span>}
      </div>
      <p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">{!last ? 'TAP A TARGET IN THE NET TO SHOOT THERE' : anim ? 'SHOOTS…' : kicks.length < M.goal.kicks ? 'PICK YOUR NEXT SPOT' : ''}</p>
    </>
  );
};

/** v8.14.0: a real die face with pips (it was the ⚀-⚅ characters). */
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const DieFace: React.FC<{ n: number }> = ({ n }) => (
  <span className="die-face" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[n]?.includes(i) ? 'on' : ''} />)}</span>
);

// --- DICE: roll, hold, reroll once ----------------------------------------------------------------
const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const Dice: React.FC<{ finish: Finish }> = ({ finish }) => {
  const [dice, setDice] = useSaved<number[] | null>('dice', null);
  const [rerolled, setRerolled] = useSaved('rerolled', false);
  const [held, setHeld] = useState([false, false, false]);
  const [rolling, setRolling] = useState(false);
  const [shown, setShown] = useState<number[]>(dice ?? [1, 1, 1]);
  const roll = (keep: boolean[]) => {
    const base = dice ?? [1, 1, 1];
    const result = base.map((d, i) => (keep[i] ? d : 1 + Math.floor(Math.random() * 6)));
    setRolling(true); soundService.playPowerUp();
    let n = 0;
    const spin = setInterval(() => { setShown(base.map((d, i) => (keep[i] ? d : 1 + Math.floor(Math.random() * 6)))); tick(); if (++n >= 8) { clearInterval(spin); setShown(result); setRolling(false); buzz(15); } }, 75);
    return result;
  };
  const first = () => { const r = roll([false, false, false]); setDice(r); };
  const settle = (final: number[]) => {
    const p = dicePrize(final);
    setTimeout(() => finish({ points: p.points, headline: `${p.label}! +${p.points}`, detail: `You rolled ${final.map(d => FACES[d - 1]).join(' ')}.` }), 800);
  };
  const second = () => { const r = roll(held); setDice(r); setRerolled(true); setTimeout(() => settle(r), 700); };
  const keepAll = () => { setRerolled(true); settle(dice!); };
  return (
    <>
      <GameHud right={<span>{!dice ? 'ROLL 1' : !rerolled ? 'ONE REROLL' : 'FINAL'}</span>}><span>🎲 3 DICE</span></GameHud>
      {/* v8.14.0: dice in a felt-lined wooden tray; kept dice sit up with a brass ring. */}
      <div className="arcade-board ev-grow dice-tray" data-testid="dice-board">
        <div className="dice-row">
          {shown.map((d, i) => (
            <button key={i} type="button" disabled={!dice || rerolled || rolling} onClick={() => { tick(); setHeld(h => h.map((x, j) => (j === i ? !x : x))); }}
              className={`die ${held[i] ? 'is-held' : ''} ${rolling && !held[i] ? 'cereal-shake' : ''}`}
              aria-label={`Die ${i + 1}: ${d}${held[i] ? ', kept' : ''}`}><DieFace n={d} />{held[i] && <span className="die-keep">KEEP</span>}</button>
          ))}
        </div>
      </div>
      {dice && !rerolled && !rolling && <p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">TAP DICE TO KEEP THEM, THEN REROLL THE REST</p>}
      {!dice ? <ArcadeButton kind="main" className="w-full" onClick={first}>🎲 Roll!</ArcadeButton>
        : !rerolled && !rolling ? (
          <div className="w-full flex flex-col gap-2">
            <ArcadeButton kind="main" className="w-full" onClick={second} disabled={held.every(Boolean)}>🎲 Reroll the rest</ArcadeButton>
            <ArcadeButton kind="quiet" className="w-full" onClick={keepAll}>Keep these</ArcadeButton>
          </div>
        ) : null}
    </>
  );
};

// --- BOWL: one frame ------------------------------------------------------------------------------
const PIN_SPOTS = [[0, 0], [-1, 1], [1, 1], [-2, 2], [0, 2], [2, 2], [-3, 3], [-1, 3], [1, 3], [3, 3]];
const Bowl: React.FC<{ finish: Finish }> = ({ finish }) => {
  const [balls, setBalls] = useSaved<{ aim: number; down: number[] }[]>('bowl', []);
  const [rolling, setRolling] = useState<number | null>(null);
  const over = balls.length === 2 || (balls.length === 1 && balls[0].down.length === 10);
  const t = useClock(!over && rolling === null);
  const aim = Math.sin(t * 2.4);
  const downSet = new Set(balls.flatMap(b => b.down));
  const roll = () => {
    if (over || rolling !== null) return;
    const offset = Math.abs(aim);
    const standing = PIN_SPOTS.map((_, i) => i).filter(i => !downSet.has(i));
    const count = balls.length === 0 ? bowlFirstBall(offset) : bowlSecondBall(offset, standing.length);
    // Which pins: the ones nearest the line the ball took.
    const down = [...standing].sort((a, b) => Math.abs(PIN_SPOTS[a][0] - aim * 3) - Math.abs(PIN_SPOTS[b][0] - aim * 3)).slice(0, count);
    setRolling(aim); soundService.playPowerUp();
    setTimeout(() => {
      const next = [...balls, { aim, down }];
      setBalls(next); setRolling(null); tick(); buzz(count >= 8 ? [20, 30, 20] : 15);
      const first = next[0].down.length, second = next[1]?.down.length ?? 0;
      if (first === 10 || next.length === 2) {
        const p = bowlPrize(first, second);
        if (first === 10 || first + second === 10) soundService.playMilestone();
        setTimeout(() => finish({ points: p.points, headline: `${p.label} +${p.points}`, detail: first === 10 ? 'All ten on the first ball.' : `First ball ${first}, second ball ${second}.` }), 800);
      }
    }, 900);
  };
  const laneX = (a: number) => 50 + a * 38;
  const standingNow = 10 - downSet.size;
  return (
    <>
      <GameHud right={<span>{balls.length === 0 ? 'BALL 1' : over ? 'FRAME OVER' : 'BALL 2'}</span>}><span>{balls.length === 0 ? '10 PINS' : `${standingNow} STANDING`}</span></GameHud>
      {/* v8.13.0: a maple lane with gutters, arrows and real pins; it fills the card. */}
      <div className="arcade-board ev-grow bowl-alley" data-testid="bowl-board">
        <div className="bowl-lane">
          <span className="bowl-gutter bowl-gutter-l" aria-hidden="true" /><span className="bowl-gutter bowl-gutter-r" aria-hidden="true" />
          <span className="bowl-arrows" aria-hidden="true">{[0, 1, 2, 3, 4].map(k => <i key={k} />)}</span>
          <span className="bowl-foul" aria-hidden="true" />
          {PIN_SPOTS.map(([x, y], i) => (
            <span key={i} className={`bowl-pin ${downSet.has(i) ? 'is-down' : ''}`} style={{ left: `${50 + x * 11}%`, top: `${7 + y * 7.5}%`, rotate: downSet.has(i) ? `${x < 0 ? -80 : 80}deg` : undefined }} aria-hidden="true">
              <svg viewBox="0 0 12 26"><path d="M6 0C9 0 9.5 3 9 5S7.6 8 7.6 9.5 11 14 11 19 9 26 6 26 1 23.5 1 19 4.4 11 4.4 9.5 3.4 7 3 5 3 0 6 0Z" fill="#fbf6ea" stroke="#5c3a1c" strokeWidth=".6" /><path d="M4.3 8.6h3.4v.9H4.3zM4.2 10.3h3.6v.9H4.2z" fill="#c0392b" /></svg>
            </span>
          ))}
          <span className="bowl-ball" style={{ left: `${laneX(rolling ?? aim)}%`, top: rolling !== null ? '4%' : '84%', transitionDuration: rolling !== null ? '850ms' : '0ms', scale: rolling !== null ? '0.75' : '1' }} aria-hidden="true" />
          {rolling === null && !over && <span className="bowl-aim" style={{ transform: `translateX(-50%) rotate(${aim * 28}deg)` }} aria-hidden="true" />}
        </div>
      </div>
      {!over && <><p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">TAP ROLL WHEN THE ARROW POINTS STRAIGHT UP</p><ArcadeButton kind="main" className="w-full" onClick={roll} disabled={rolling !== null}>🎳 Roll!</ArcadeButton></>}
    </>
  );
};

// --- TEE: mini golf -----------------------------------------------------------------------------
const Golf: React.FC<{ finish: Finish }> = ({ finish }) => {
  const [shots, setShots] = useSaved<{ power: number; pos: number; sunk: boolean }[]>('golf', []);
  const pos = shots.length ? shots[shots.length - 1].pos : 0;
  const sunk = shots.some(s => s.sunk);
  const over = sunk || shots.length >= M.golf.strokes;
  const remaining = Math.abs(100 - pos);
  const maxPower = Math.max(30, Math.min(130, remaining * 1.6));
  const t = useClock(!over);
  const power = ((1 - Math.cos(t * 2.4)) / 2) * maxPower;
  const swing = () => {
    if (over) return;
    const r = golfStroke(pos, power);
    const next = [...shots, { power, pos: r.pos, sunk: r.sunk }];
    setShots(next); tick(); buzz(r.sunk ? [20, 30, 20] : 10);
    if (r.sunk || next.length >= M.golf.strokes) {
      const prize = golfPrize(next.length, r.sunk);
      if (r.sunk) soundService.playMilestone();
      setTimeout(() => finish({ points: prize, headline: r.sunk ? (next.length === 1 ? `HOLE IN ONE! +${prize}` : `IN IN ${next.length}! +${prize}`) : 'NO PUTT FOR YOU', detail: r.sunk ? `Sunk in ${next.length} ${next.length === 1 ? 'stroke' : 'strokes'}.` : `Still ${Math.round(Math.abs(100 - r.pos))} away after ${M.golf.strokes} strokes.` }), 900);
    }
  };
  const x = (p: number) => 8 + Math.max(-5, Math.min(130, p)) * 0.72;
  return (
    <>
      <GameHud right={<span>{over ? (sunk ? 'IN THE CUP!' : 'OUT OF STROKES') : `STROKE ${shots.length + 1} OF ${M.golf.strokes}`}</span>}><span>⛳ PAR 1</span></GameHud>
      {/* v8.13.0: a putting green in a wooden frame, mowing stripes, a flag in the cup; it fills the card. */}
      <div className="arcade-board ev-grow golf-course" data-testid="golf-board">
        <div className="golf-green">
          <span className="golf-tee" style={{ left: `${x(0)}%` }} aria-hidden="true" />
          <span className="golf-cup" style={{ left: `${x(100)}%` }} aria-hidden="true" />
          <span className="golf-flag" style={{ left: `${x(100)}%` }} aria-hidden="true"><i /></span>
          {shots.map((s2, i) => <span key={i} className="golf-mark" style={{ left: `${x(s2.pos)}%` }} aria-hidden="true" />)}
          <span className={`golf-ball ${sunk ? 'is-sunk' : ''}`} style={{ left: `${x(sunk ? 100 : pos)}%` }} aria-hidden="true" />
        </div>
      </div>
      {!over && (
        <>
          <div className="aim-meter" data-testid="golf-meter">
            <div className="am-fill" style={{ width: `${(power / maxPower) * 100}%` }} />
            {/* The target band sits on top of the fill so it's always visible. */}
            <div className="am-band" style={{ left: `${((remaining - GOLF_CUP) / maxPower) * 100}%`, width: `${((GOLF_CUP * 2) / maxPower) * 100}%` }}><span>CUP</span></div>
          </div>
          <p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">TAP PUTT WHEN THE BAR IS IN THE GREEN CUP BAND</p>
          <ArcadeButton kind="main" className="w-full" onClick={swing}>⛳ Putt!</ArcadeButton>
        </>
      )}
    </>
  );
};

// --- NET: free throws ---------------------------------------------------------------------------
const Hoops: React.FC<{ finish: Finish }> = ({ finish }) => {
  const [shots, setShots] = useSaved<('swish' | 'bank' | 'miss')[]>('hoops', []);
  const [flying, setFlying] = useState<null | 'swish' | 'bank' | 'miss'>(null);
  const over = shots.length >= M.hoops.shots;
  const t = useClock(!over && !flying);
  const needle = Math.sin(t * 3.1);
  const shoot = () => {
    if (over || flying) return;
    const r = hoopShot(Math.abs(needle));
    setFlying(r); tick();
    setTimeout(() => {
      const next = [...shots, r];
      setShots(next); setFlying(null); buzz(r === 'miss' ? 60 : [15, 25, 15]);
      if (r === 'swish') soundService.playMilestone();
      if (next.length >= M.hoops.shots) {
        const pts = hoopsPrize(next);
        const swishes = next.filter(s => s === 'swish').length;
        setTimeout(() => finish({ points: pts, headline: swishes === M.hoops.shots ? `NOTHING BUT NET! +${pts}` : pts ? `${pts} POINTS!` : 'BRICK CITY', detail: `Your shots: ${next.map(s => (s === 'swish' ? 'swish' : s === 'bank' ? 'off the glass' : 'miss')).join(', ')}.` }), 600);
      }
    }, 750);
  };
  const last = flying ?? shots[shots.length - 1];
  return (
    <>
      <GameHud right={<span>SHOT {Math.min(shots.length + 1, M.hoops.shots)} OF {M.hoops.shots}</span>}><span>+{hoopsPrize(shots)}</span></GameHud>
      {/* v8.13.0: a backboard, an orange rim with a net and a wooden floor; it fills the card. */}
      <div className="arcade-board ev-grow hoops-gym" data-testid="hoops-board">
        <div className="hoops-board"><span className="hoops-square" /></div>
        <span className="hoops-rim" aria-hidden="true" />
        <span className={`hoops-net ${flying && flying !== 'miss' ? 'is-swish' : ''}`} aria-hidden="true" />
        <span className="hoops-floor" aria-hidden="true"><i /></span>
        <span className="hoops-ball" style={{ left: flying ? (flying === 'miss' ? '74%' : '50%') : '50%', top: flying ? (flying === 'miss' ? '34%' : flying === 'bank' ? '16%' : '24%') : '74%', transitionDuration: flying ? '650ms' : '0ms', scale: flying ? '0.72' : '1' }} aria-hidden="true">🏀</span>
        {!flying && last && <span className={`hoops-call ${last === 'miss' ? 'is-miss' : ''}`}>{last === 'swish' ? 'SWISH!' : last === 'bank' ? 'OFF THE GLASS' : 'MISS'}</span>}
      </div>
      {!over && (
        <>
          <div className="aim-meter" data-testid="hoops-meter">
            <div className="am-zone" style={{ left: '32.5%', width: '35%' }} />
            <div className="am-band" style={{ left: '42.5%', width: '15%' }}><span>SWISH</span></div>
            <div className="am-needle" style={{ left: `${50 + needle * 49}%` }} />
          </div>
          <p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">TAP SHOOT WHEN THE LINE IS IN THE GREEN</p>
          <ArcadeButton kind="main" className="w-full" onClick={shoot} disabled={!!flying}>🏀 Shoot!</ArcadeButton>
        </>
      )}
    </>
  );
};


// --- v7.46.0 arcade games ---------------------------------------------------------------------

// RING: ring toss (the darts board as a carnival bottle).
const RingToss: React.FC<{ finish: Finish }> = ({ finish }) => {
  const R = M.ringToss;
  const [tosses, setTosses] = useSaved<{ x: number; y: number; pts: number }[]>('rings', []);
  const t = useClock(tosses.length < R.rings);
  const cx = Math.sin(t * 1.5 + 0.4) * BOARD_R * 0.8, cy = Math.sin(t * 2.1) * BOARD_R * 0.7;
  const toss = () => {
    if (tosses.length >= R.rings) return;
    const x = cx + (Math.random() - 0.5) * 12, y = cy + (Math.random() - 0.5) * 12;
    const pts = ringTossPoints(Math.hypot(x, y), BOARD_R);
    const next = [...tosses, { x, y, pts }];
    setTosses(next); tick(); buzz(pts >= R.ringer ? [20, 30, 20] : 12);
    if (pts >= R.ringer) soundService.playMilestone();
    if (next.length >= R.rings) {
      const sum = next.reduce((a, d) => a + d.pts, 0);
      const label = (p: number) => (p >= R.ringer ? 'ringer' : p >= R.rim ? 'rim' : p > 0 ? 'close' : 'miss');
      setTimeout(() => finish({ points: sum, headline: sum ? `${sum} POINTS!` : 'NO PRIZE', detail: `Your rings: ${next.map(d => label(d.pts)).join(', ')}.` }), 700);
    }
  };
  const left = R.rings - tosses.length;
  return (
    <>
      <GameHud right={<span>{left} {left === 1 ? 'RING' : 'RINGS'} LEFT</span>}><span>+{tosses.reduce((a, d) => a + d.pts, 0)}</span></GameHud>
      {/* v8.14.0: a carnival booth: striped awning, a wooden backboard, a bottle on a crate, rope rings. */}
      <div className="arcade-board ev-grow toss-booth" data-testid="ringtoss-board">
        <svg viewBox="-140 -140 280 280" className="absolute inset-0 w-full h-full select-none" role="img" aria-label="Ring toss: a bottle in the middle">
          <circle r={BOARD_R * 0.75} fill="none" stroke="#fff6dc" strokeOpacity={0.35} strokeWidth={1.5} strokeDasharray="4 6" />
          <circle r={BOARD_R * 0.4} fill="rgba(143,227,154,.12)" stroke="#8fe39a" strokeOpacity={0.6} strokeWidth={1.5} strokeDasharray="4 6" />
          <rect x={-22} y={14} width={44} height={22} rx={3} fill="#8a5a33" stroke="#3e2611" strokeWidth={2} />
          <path d="M-8 -34h16v10c0 4 6 8 6 16v24h-28v-24c0-8 6-12 6-16z" fill="#2f7a45" stroke="#123d20" strokeWidth={2} />
          <rect x={-6} y={-42} width={12} height={9} rx={2} fill="#c9a24f" />
          <rect x={-10} y={-6} width={20} height={12} rx={2} fill="#f4ead2" />
          {tosses.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={13} fill="none" stroke={d.pts >= M.ringToss.ringer ? '#8fe39a' : d.pts ? '#ffe7a3' : '#b8a47f'} strokeWidth={5} />)}
          {tosses.length < R.rings && (
            <g><circle cx={cx} cy={cy + 3} r={13} fill="none" stroke="rgba(0,0,0,.35)" strokeWidth={5} />
              <circle cx={cx} cy={cy} r={13} fill="none" stroke="#e0545e" strokeWidth={5} />
              <circle cx={cx} cy={cy} r={13} fill="none" stroke="#fff6dc" strokeWidth={1.5} strokeDasharray="5 5" /></g>
          )}
        </svg>
      </div>
      {tosses.length < R.rings && <><p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">TAP TOSS WHEN THE RING IS OVER THE BOTTLE</p><ArcadeButton kind="main" className="w-full" onClick={toss}>🎪 Toss!</ArcadeButton></>}
    </>
  );
};

// NOTE: repeat the riff.
const RIFF_PADS = [
  { label: 'Green', on: 'bg-neon-green', off: 'bg-neon-green/25' },
  { label: 'Red', on: 'bg-neon-red', off: 'bg-neon-red/25' },
  { label: 'Yellow', on: 'bg-neon-yellow', off: 'bg-neon-yellow/25' },
  { label: 'Blue', on: 'bg-neon-cyan', off: 'bg-neon-cyan/25' },
];
const Riff: React.FC<{ finish: Finish }> = ({ finish }) => {
  const R = M.riff;
  const maxLen = R.lengths[R.lengths.length - 1];
  const [seq] = useSaved<number[]>('riffSeq', () => Array.from({ length: maxLen }, () => Math.floor(Math.random() * 4)));
  const [state, setState] = useSaved('riff', { round: 0, cleared: 0 });
  const [phase, setPhase] = useState<'watch' | 'play' | 'done'>('watch');
  const [lit, setLit] = useState<number | null>(null);
  const [pos, setPos] = useState(0);
  const ended = useRef(false);
  const len = R.lengths[Math.min(state.round, R.lengths.length - 1)];
  const end = (cleared: number) => {
    if (ended.current) return; ended.current = true; setPhase('done');
    const pts = riffPrize(cleared);
    setTimeout(() => finish({ points: pts, headline: cleared >= R.lengths.length ? `ROCK GOD! +${pts}` : pts ? `${cleared} ${cleared === 1 ? 'RIFF' : 'RIFFS'}: +${pts}` : 'OFF KEY', detail: `You played back ${cleared} of ${R.lengths.length} riffs.` }), 700);
  };
  // Show the riff, one pad at a time.
  useEffect(() => {
    if (phase !== 'watch' || ended.current) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let i = 0; i < len; i++) {
      timers.push(setTimeout(() => { setLit(seq[i]); tick(); }, 500 + i * R.stepMs));
      timers.push(setTimeout(() => setLit(null), 500 + i * R.stepMs + R.stepMs * 0.6));
    }
    timers.push(setTimeout(() => { setPos(0); setPhase('play'); }, 500 + len * R.stepMs));
    return () => timers.forEach(clearTimeout);
  }, [phase, state.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const press = (pad: number) => {
    if (phase !== 'play' || ended.current) return;
    setLit(pad); setTimeout(() => setLit(l => (l === pad ? null : l)), 180);
    if (pad !== seq[pos]) { buzz(80); soundService.playInvalidWord(); end(state.cleared); return; }
    tick(); buzz(8);
    if (pos + 1 < len) { setPos(pos + 1); return; }
    const cleared = state.cleared + 1;
    soundService.playMilestone();
    if (cleared >= R.lengths.length) { setState({ round: cleared, cleared }); end(cleared); return; }
    setState({ round: cleared, cleared });
    setPhase('watch');
  };
  return (
    <>
      <GameHud right={<span>{len} NOTES</span>}><span>RIFF {Math.min(state.round + 1, R.lengths.length)} OF {R.lengths.length}</span></GameHud>
      {/* v8.14.0: four drum pads on a wooden console that fill the card. */}
      <div className="arcade-board ev-grow riff-deck" data-testid="riff-board">
        <p className={`riff-call ${phase === 'play' ? 'is-you' : ''}`} aria-live="polite">{phase === 'watch' ? 'WATCH AND LISTEN…' : phase === 'play' ? `YOUR TURN · ${pos}/${len}` : ''}</p>
        <div className="riff-pads">
          {RIFF_PADS.map((p, i) => (
            <button key={i} type="button" aria-label={`${p.label} pad`} onPointerDown={e => { e.preventDefault(); press(i); }}
              className={`riff-pad select-none touch-none ${lit === i ? `${p.on} is-lit` : p.off}`}><span /></button>
          ))}
        </div>
      </div>
    </>
  );
};

// NAIL: high striker.
const Striker: React.FC<{ finish: Finish }> = ({ finish }) => {
  const S = M.striker;
  const [swings, setSwings] = useSaved<('bell' | 'close' | 'low')[]>('striker', []);
  const [flying, setFlying] = useState<number | null>(null);
  const over = swings.length >= S.swings;
  const t = useClock(!over && flying === null);
  const power = (Math.sin(t * 3.4 - Math.PI / 2) + 1) / 2; // 0..1
  const swing = () => {
    if (over || flying !== null) return;
    const p = power, r = strikerSwing(p);
    setFlying(p); soundService.playPowerUp();
    setTimeout(() => {
      const next = [...swings, r];
      setSwings(next); setFlying(null); buzz(r === 'bell' ? [20, 40, 20] : 15);
      if (r === 'bell') soundService.playMilestone(); else tick();
      if (next.length >= S.swings) {
        const pts = strikerPrize(next);
        setTimeout(() => finish({ points: pts, headline: next.every(x => x === 'bell') ? `DING DING DING! +${pts}` : `${pts} POINTS!`, detail: `Your swings: ${next.map(x => (x === 'bell' ? 'bell' : x === 'close' ? 'so close' : 'low')).join(', ')}.` }), 600);
      }
    }, 800);
  };
  const height = flying ?? 0;
  return (
    <>
      <GameHud right={<span>SWING {Math.min(swings.length + 1, S.swings)} OF {S.swings}</span>}><span>+{strikerPrize(swings)}</span></GameHud>
      {/* v8.14.0: a fairground high striker: a tall tower, a bell, a puck that flies up the rail. */}
      <div className="arcade-board ev-grow striker-fair" data-testid="striker-board">
        <div className="striker-tower" aria-hidden="true">
          <span className={`striker-bell ${flying === null && swings.length && height > 0.86 ? 'is-rung' : ''}`}>🔔</span>
          <span className="striker-rail" />
          <span className="striker-zone" />
          {['HERO', 'STRONG', 'OKAY', 'WEAK'].map((t, i) => <span key={t} className="striker-mark" style={{ top: `${14 + i * 21}%` }}>{t}</span>)}
          <span className="striker-puck" style={{ bottom: `${4 + height * 84}%`, transitionDuration: flying !== null ? '650ms' : '0ms' }} />
          <span className="striker-base" />
        </div>
        {!over && (
          <div className="v-meter" aria-hidden="true">
            <div className="vm-zone" style={{ top: '10%', height: '25%' }} />
            <div className="vm-band" style={{ top: 0, height: '10%' }} />
            <div className="vm-needle" style={{ bottom: `${power * 100}%` }} />
          </div>
        )}
      </div>
      {!over && <><p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">TAP SWING WHEN THE LINE HITS THE GREEN AT THE TOP</p><ArcadeButton kind="main" className="w-full" onClick={swing} disabled={flying !== null}>🔨 Swing!</ArcadeButton></>}
    </>
  );
};

// TIRE: pit stop.
const PitStop: React.FC<{ finish: Finish }> = ({ finish }) => {
  const P = M.pitStop;
  const [left, setLeft] = useState<number[]>(() => Array(P.tires).fill(P.taps));
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [doneIn, setDoneIn] = useState<number | null>(null);
  const now = useClock(startedAt !== null && doneIn === null);
  const tap = (i: number) => {
    if (doneIn !== null || left[i] <= 0) return;
    const start = startedAt ?? performance.now();
    if (startedAt === null) setStartedAt(start);
    const next = left.map((n, j) => (j === i ? n - 1 : n));
    setLeft(next); tick(); buzz(6);
    if (next.every(n => n === 0)) {
      const secs = Math.round((performance.now() - start) / 100) / 10;
      setDoneIn(secs);
      const pts = pitStopPrize(secs);
      if (secs < P.tiers[0].under) soundService.playMilestone();
      setTimeout(() => finish({ points: pts, headline: `${secs.toFixed(1)} SECONDS: +${pts}`, detail: secs < P.tiers[0].under ? 'Ka-chow! Back on track before the field went by.' : 'All four on. Back out there!' }), 700);
    }
  };
  const shown = doneIn ?? (startedAt === null ? 0 : now);
  return (
    <>
      <GameHud right={<span>{startedAt === null ? 'TAP A TIRE TO START' : doneIn !== null ? 'GO GO GO!' : `${left.reduce((a, b) => a + b, 0)} TAPS TO GO`}</span>}>
        <span role="timer" aria-label={`${shown.toFixed(1)} seconds`}>{shown.toFixed(1)} <small className="font-sans text-xs lowercase">sec</small></span>
      </GameHud>
      {/* v8.14.0: a pit box on the asphalt, the car from above, four real tires to change. */}
      <div className="arcade-board ev-grow pit-lane" data-testid="pit-board">
        <div className="pit-box">
          <span className="pit-car" aria-hidden="true">🏎️</span>
          {left.map((n, i) => (
            <button key={i} type="button" aria-label={`Tire ${i + 1}: ${n} taps left`} onPointerDown={e => { e.preventDefault(); tap(i); }}
              className={`pit-tire select-none touch-none ${n === 0 ? 'is-done' : ''}`}
              style={{ left: i % 2 ? 'auto' : '2%', right: i % 2 ? '2%' : 'auto', top: i < 2 ? '6%' : 'auto', bottom: i < 2 ? 'auto' : '6%' }}>
              <b>{n === 0 ? '✓' : n}</b>
            </button>
          ))}
        </div>
      </div>
    </>
  );
};

// RIDE: loop the loop.
/**
 * v8.14.0: Loop the Loop's track. The car runs along the loop when a ride is settled: all the way round on a clean
 * or wobbly ride (wobbly shakes), halfway up and back on a stall, and off the top when it flies off.
 */
type Ride = 'clean' | 'wobbly' | 'stall' | 'fly';
const LOOP_PATH = 'M8 150 L118 150 C172 150 196 122 196 90 C196 52 168 30 140 30 C112 30 86 52 86 90 C86 126 112 150 164 150 L292 150';
const CoasterTrack: React.FC<{ ride: Ride | null; speed: number }> = ({ ride, speed }) => {
  const path = useRef<SVGPathElement>(null);
  const [car, setCar] = useState({ x: 22, y: 150, a: 0, o: 1 });
  useEffect(() => {
    const el = path.current;
    if (!ride || !el || typeof el.getTotalLength !== 'function') { setCar({ x: 22, y: 150, a: 0, o: 1 }); return; }
    const len = el.getTotalLength();
    const at = (f: number) => { const p = el.getPointAtLength(len * f), q = el.getPointAtLength(Math.min(len, len * f + 1)); return { x: p.x, y: p.y, a: Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI }; };
    const t0 = performance.now(); let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 950);
      let f = t, o = 1, dx = 0, dy = 0;
      if (ride === 'stall') f = t < 0.6 ? (t / 0.6) * 0.5 : 0.5 - ((t - 0.6) / 0.4) * 0.38;
      if (ride === 'fly') { f = Math.min(t, 0.56); if (t > 0.56) { const k = (t - 0.56) / 0.44; dx = -k * 60; dy = -k * 90; o = 1 - k; } }
      const p = at(0.04 + f * 0.92);
      const wob = ride === 'wobbly' ? Math.sin(t * 60) * 3 : 0;
      setCar({ x: p.x + dx, y: p.y + dy + wob, a: p.a, o });
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ride]);
  return (
    <svg viewBox="0 0 300 175" className="absolute inset-x-0 bottom-0 w-full h-full" aria-hidden="true" preserveAspectRatio="xMidYMax meet">
      {[40, 70, 100, 130, 160, 190, 220, 250].map(x => <line key={x} x1={x} x2={x} y1={150} y2={172} stroke="#5b3a1e" strokeWidth={3} />)}
      <path ref={path} d={LOOP_PATH} fill="none" stroke="#3e2611" strokeWidth={9} strokeLinecap="round" />
      <path d={LOOP_PATH} fill="none" stroke="#d8b26a" strokeWidth={3} strokeDasharray="2 6" strokeLinecap="round" />
      <g transform={`translate(${car.x} ${car.y}) rotate(${car.a})`} opacity={car.o}>
        <g transform={`translate(${ride ? 0 : speed * 4} 0)`}>
          <rect x={-13} y={-16} width={26} height={11} rx={3} fill="#b8323c" stroke="#4a0f12" strokeWidth={1.5} />
          <circle cx={-7} cy={-4} r={3.2} fill="#1d1713" /><circle cx={7} cy={-4} r={3.2} fill="#1d1713" />
          <circle cx={-3} cy={-19} r={3} fill="#e0b48a" /><circle cx={5} cy={-19} r={3} fill="#e0b48a" />
        </g>
      </g>
    </svg>
  );
};

const Coaster: React.FC<{ finish: Finish }> = ({ finish }) => {
  const C = M.coaster;
  const [rides, setRides] = useSaved<('clean' | 'wobbly' | 'stall' | 'flyoff')[]>('coaster', []);
  // v8.25.0: each ride's green is somewhere new and a little narrower. Rolled once and saved, so a quit can't reroll it.
  const [zones] = useSaved<CoasterZone[]>('coasterZones', () => Array.from({ length: C.rides }, (_, i) => coasterZone(i)));
  const marks = coasterMarks(zones[Math.min(rides.length, C.rides - 1)] ?? coasterZone(rides.length));
  const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
  const [holding, setHolding] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const over = rides.length >= C.rides;
  useClock(holding); // redraws while held
  const holdStart = useRef(0);
  // Each ride starts from zero (the shared clock would carry on from the last ride).
  const speed = holding ? Math.min(1, (performance.now() - holdStart.current) / C.fillMs) : 0;
  const lastSpeed = useRef(0);
  if (holding) lastSpeed.current = speed;
  const start = () => { if (over || result) return; holdStart.current = performance.now(); setHolding(true); soundService.playPowerUp(); };
  const release = () => {
    if (!holding) return;
    setHolding(false);
    const r = coasterRide(lastSpeed.current, { start: marks.start, width: marks.end - marks.start });
    setResult(r === 'clean' ? 'CLEAN LOOP!' : r === 'wobbly' ? 'MADE IT (WOBBLY)' : r === 'stall' ? 'STALLED' : 'FLEW OFF!');
    buzz(r === 'clean' ? [20, 40, 20] : r === 'wobbly' ? 20 : 70);
    if (r === 'clean') soundService.playMilestone(); else tick();
    setTimeout(() => {
      const next = [...rides, r];
      setRides(next); setResult(null);
      if (next.length >= C.rides) {
        const pts = coasterPrize(next);
        setTimeout(() => finish({ points: pts, headline: next.every(x => x === 'clean') ? `PERFECT RIDES! +${pts}` : pts ? `${pts} POINTS!` : 'RIDE CLOSED', detail: `Your rides: ${next.map(x => (x === 'clean' ? 'clean' : x === 'wobbly' ? 'wobbly' : x === 'stall' ? 'stalled' : 'flew off')).join(', ')}.` }), 400);
      }
    }, 1100);
  };
  const ride: Ride | null = result === 'CLEAN LOOP!' ? 'clean' : result === 'MADE IT (WOBBLY)' ? 'wobbly' : result === 'STALLED' ? 'stall' : result ? 'fly' : null;
  const shown = holding ? speed : 0;
  return (
    <>
      <GameHud right={<span>RIDE {Math.min(rides.length + 1, C.rides)} OF {C.rides}</span>}><span>+{coasterPrize(rides)}</span></GameHud>
      {/* v8.14.0: a night-sky theme park with a real loop; the car rides the loop when you let go. */}
      <div className="arcade-board ev-grow coaster-park" data-testid="coaster-board" aria-live="polite">
        <CoasterTrack ride={ride} speed={shown} />
        {result && <span className={`coaster-call ${ride === 'clean' || ride === 'wobbly' ? 'is-good' : 'is-bad'}`}>{result}</span>}
      </div>
      {!over && (
        <>
          <div className="aim-meter" aria-label="Speed">
            <div className="am-zone" style={{ left: pct(marks.wobbleFrom), width: pct(marks.start - marks.wobbleFrom) }} />
            <div className="am-band" data-testid="coaster-green" style={{ left: pct(marks.start), width: pct(marks.end - marks.start) }} />
            <div className="am-zone" style={{ left: pct(marks.end), width: pct(marks.flyFrom - marks.end) }} />
            <div className="am-danger" style={{ left: pct(marks.flyFrom), right: 0 }} />
            <div className="am-fill am-fill-soft" style={{ width: `${shown * 100}%` }} />
            <div className="am-needle" style={{ left: `${shown * 100}%` }} />
          </div>
          {/* v7.67.9: name the zones, so "let go in the green" makes sense. */}
          <div className="relative w-full h-3 osd-text text-[0.7rem] leading-none text-slate-400" aria-hidden="true">
            <span className="absolute left-0">STALL</span>
            <span className="absolute -translate-x-1/2 text-neon-green" style={{ left: pct((marks.start + marks.end) / 2) }}>CLEAN</span>
            <span className="absolute right-0 text-neon-red">FLY OFF</span>
          </div>
          <ArcadeButton kind="main" aria-label="Hold to build speed, let go to launch" className="w-full touch-none"
            onPointerDown={e => { e.preventDefault(); start(); }} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}>
            {holding ? 'LET GO IN THE GREEN!' : '🎢 HOLD TO GO'}
          </ArcadeButton>
        </>
      )}
    </>
  );
};

// SEAL: balance act.
const Seal: React.FC<{ finish: Finish }> = ({ finish }) => {
  const S = M.seal;
  const ball = useRef({ x: 0, v: 0 });
  const [, setFrame] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [started, setStarted] = useState(false);
  const done = useRef(false);
  useEffect(() => {
    if (!started) return;
    let raf = 0, last = performance.now(), total = 0, wobble = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (done.current) return;
      total += dt; wobble += dt;
      const b = ball.current;
      // The ball keeps rolling the way it leans, plus a random push now and then.
      b.v += b.x * 1.3 * dt + (Math.random() - 0.5) * 1.8 * dt;
      if (wobble > 0.9) { wobble = 0; b.v += (Math.random() - 0.5) * 0.5; }
      b.x += b.v * dt;
      setFrame(f => f + 1); setElapsed(total);
      if (Math.abs(b.x) > 1 || total >= S.seconds) {
        done.current = true;
        const secs = Math.floor(Math.min(total, S.seconds));
        const pts = sealPrize(total >= S.seconds ? S.seconds : secs);
        if (total >= S.seconds) soundService.playMilestone(); else { soundService.playInvalidWord(); buzz(70); }
        setTimeout(() => finish({ points: pts, headline: total >= S.seconds ? `TAKE A BOW! +${pts}` : `${secs} ${secs === 1 ? 'SECOND' : 'SECONDS'}: +${pts}`, detail: total >= S.seconds ? 'The ball never touched the water. Arf arf!' : 'The ball rolled off into the pool.' }), 600);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [started]); // eslint-disable-line react-hooks/exhaustive-deps
  const nudge = (dir: number) => { if (!started) setStarted(true); ball.current.v += dir * 0.55; tick(); buzz(5); };
  const x = ball.current.x;
  return (
    <>
      <GameHud right={<span>{started ? 'KEEP IT UP!' : 'TAP ◀ OR ▶'}</span>}><span>{Math.min(S.seconds, elapsed).toFixed(1)} / {S.seconds} <small className="font-sans text-xs lowercase">sec</small></span></GameHud>
      {/* v8.14.0: a circus ring: tent stripes, a spotlight, the seal on a star stool. */}
      <div className="arcade-board ev-grow seal-circus" data-testid="seal-board" aria-label={`Ball ${Math.abs(x) < 0.3 ? 'steady' : x < 0 ? 'leaning left' : 'leaning right'}`}>
        <span className="seal-spot" aria-hidden="true" />
        <span className="seal-ball" style={{ left: `${50 + x * 40}%`, rotate: `${x * 120}deg` }} aria-hidden="true">⚽</span>
        <span className="seal-seal" aria-hidden="true">🦭</span>
        <span className="seal-stool" aria-hidden="true" />
        <span className={`seal-tilt ${Math.abs(x) > 0.6 ? 'is-danger' : ''}`} aria-hidden="true"><i style={{ left: `${50 + x * 46}%` }} /></span>
      </div>
      <p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">{started ? 'PUSH THE BALL BACK TO THE MIDDLE!' : 'TAP ◀ OR ▶ TO START'}</p>
      <div className="w-full grid grid-cols-2 gap-2">
        <ArcadeButton kind="choice" aria-label="Nudge left" className="touch-none text-2xl" onPointerDown={e => { e.preventDefault(); nudge(-1); }}>◀</ArcadeButton>
        <ArcadeButton kind="choice" aria-label="Nudge right" className="touch-none text-2xl" onPointerDown={e => { e.preventDefault(); nudge(1); }}>▶</ArcadeButton>
      </div>
    </>
  );
};

// DEAL: find the lady.
const Monte: React.FC<{ finish: Finish }> = ({ finish }) => {
  const D = M.monte;
  const [state, setState] = useSaved('monte', { round: 0, finds: 0 });
  // slots[i] = which card (0 is the queen) sits in position i.
  const [slots, setSlots] = useState([0, 1, 2]);
  const [phase, setPhase] = useState<'show' | 'shuffle' | 'pick' | 'reveal'>('show');
  const [picked, setPicked] = useState<number | null>(null);
  const ended = useRef(false);
  // v7.96.8 (the owner: following the queen was nearly impossible): fewer, slower swaps with a pause
  // between them, and the two cards trading places arc past each other (one high, one low) instead of
  // sliding through each other. Was 5/7/9 swaps at 420/300/210 ms with no pause.
  const swapMs = D.swapMs[Math.min(state.round, 2)];
  const swaps = D.swaps[Math.min(state.round, 2)];
  const [lift, setLift] = useState<Record<number, number>>({});
  useEffect(() => {
    if (ended.current) return;
    setPicked(null); setPhase('show');
    const timers: ReturnType<typeof setTimeout>[] = [];
    timers.push(setTimeout(() => setPhase('shuffle'), 1300));
    let order = [0, 1, 2];
    for (let k = 0; k < swaps; k++) {
      timers.push(setTimeout(() => {
        const a = Math.floor(Math.random() * 3); let b = Math.floor(Math.random() * 2); if (b >= a) b++;
        const ca = order[a], cb = order[b];
        order = [...order]; [order[a], order[b]] = [order[b], order[a]];
        setSlots(order); setLift({ [ca]: -1, [cb]: 1 }); tick();
        timers.push(setTimeout(() => setLift({}), swapMs * D.moveShare));
      }, 1500 + k * swapMs));
    }
    timers.push(setTimeout(() => setPhase('pick'), 1500 + swaps * swapMs + 150));
    return () => timers.forEach(clearTimeout);
  }, [state.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (card: number) => {
    if (phase !== 'pick' || ended.current) return;
    setPicked(card); setPhase('reveal');
    const found = card === 0;
    if (found) { soundService.playMilestone(); buzz([20, 40, 20]); } else { soundService.playInvalidWord(); buzz(70); }
    const finds = state.finds + (found ? 1 : 0), round = state.round + 1;
    setTimeout(() => {
      if (round >= D.rounds) {
        ended.current = true; setState({ round, finds });
        const pts = montePrize(finds);
        finish({ points: pts, headline: finds >= D.rounds ? `SHARP EYES! +${pts}` : pts ? `${finds} OF ${D.rounds}: +${pts}` : 'THE HOUSE WINS', detail: `You found the queen ${finds} ${finds === 1 ? 'time' : 'times'} in ${D.rounds} rounds.` });
        return;
      }
      setState({ round, finds });
    }, 1200);
  };
  const faceUp = (card: number) => phase === 'show' || (phase === 'reveal' && (card === 0 || card === picked));
  return (
    <>
      <GameHud right={<span>♥ {state.finds} FOUND</span>}><span>ROUND {Math.min(state.round + 1, D.rounds)} OF {D.rounds}</span></GameHud>
      {/* v8.13.0: a felt table and real playing cards (the queen of hearts and two plain cards). */}
      <div className="arcade-board ev-grow monte-felt" data-testid="monte-board">
        <p className={`monte-call ${phase === 'reveal' ? (picked === 0 ? 'is-win' : 'is-miss') : ''}`} aria-live="polite">{phase === 'show' ? 'WATCH THE QUEEN…' : phase === 'shuffle' ? 'SHUFFLING…' : phase === 'pick' ? 'WHERE IS SHE?' : picked === 0 ? 'FOUND HER!' : 'NOT THIS TIME'}</p>
        <div className="monte-row">
          {[0, 1, 2].map(card => {
            const at = slots.indexOf(card);
            return (
              <button key={card} type="button" disabled={phase !== 'pick'} onClick={() => pick(card)} aria-label={phase === 'pick' ? `Card ${at + 1}` : faceUp(card) ? (card === 0 ? 'The queen' : 'A plain card') : 'A face-down card'}
                className={`monte-card ${faceUp(card) ? 'is-up' : ''} ${phase === 'pick' ? 'can-pick' : ''} ${phase === 'reveal' && card === picked ? (card === 0 ? 'is-right' : 'is-wrong') : ''}`}
                style={{ left: `${at * 35}%`, transitionDuration: `${swapMs * D.moveShare}ms`, transform: lift[card] ? `translateY(${lift[card] * 22}px) scale(${lift[card] < 0 ? 1.06 : 0.94})` : undefined, zIndex: lift[card] ? (lift[card] < 0 ? 2 : 1) : 0 }}>
                {faceUp(card) ? <CardFace card={card} /> : <span className="monte-back" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};

// --- 10,000 GATE: the password ------------------------------------------------------------------
const Password: React.FC<GameProps> = ({ finish, extra }) => {
  const answer = String(extra?.password ?? 'ARCADE').toUpperCase();
  const P = GATES.password;
  const [letters] = useSaved('letters', () => scramble(answer));
  const [progress, setProgress] = useSaved('pw', { left: P.seconds * 1000, hint: false });
  const [picked, setPicked] = useState<number[]>(() => (progress.hint ? [letters.indexOf(answer[0])] : []));
  const [checking, setChecking] = useState(false);
  const [wrong, setWrong] = useState(false);
  const left = useRef(progress.left);
  const hinted = useRef(progress.hint); // the timer saves from refs, so a hint taken mid-game isn't lost
  const [, setTick] = useState(0);
  const ended = useRef(false);
  const end = (r: MiniGameResult) => { if (ended.current) return; ended.current = true; finish(r); };

  useEffect(() => {
    let last = performance.now(), saveIn = 1000;
    const timer = setInterval(() => {
      const now = performance.now(); left.current = Math.max(0, left.current - (now - last)); saveIn -= now - last; last = now;
      setTick(t => t + 1);
      if (saveIn <= 0) { saveIn = 1000; setProgress({ left: left.current, hint: hinted.current }); }
      if (left.current <= 0) end({ points: P.miss, headline: `TIME! +${P.miss}`, detail: `The password was ${answer}. The gate creaks open anyway.` });
    }, 100);
    return () => clearInterval(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const guess = picked.map(i => letters[i]).join('');
  useEffect(() => {
    if (guess.length !== answer.length || checking || ended.current) return;
    const solved = (prize: number) => { soundService.playMilestone(); buzz([20, 30, 20]); end({ points: prize, headline: `ACCESS GRANTED! +${prize.toLocaleString()}`, detail: `${guess} opened the gate${progress.hint ? ' (with the hint)' : ''}.` }); };
    const prize = progress.hint ? P.hint : P.solve;
    if (guess === answer) { solved(prize); return; }
    setChecking(true);
    dictionaryService.isValidWord(guess.toLowerCase()).then(ok => {
      setChecking(false);
      if (ok) { solved(prize); return; }
      setWrong(true); buzz(60);
      setTimeout(() => { setWrong(false); setPicked(progress.hint ? [picked[0]] : []); }, 500);
    });
  }, [guess]); // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (i: number) => { if (picked.includes(i) || picked.length >= answer.length || ended.current) return; tick(); setPicked([...picked, i]); };
  const untap = (slot: number) => { if (progress.hint && slot === 0) return; tick(); setPicked(picked.filter((_, j) => j !== slot)); };
  const hint = () => {
    if (progress.hint || ended.current) return;
    soundService.playUIClick();
    const i = letters.indexOf(answer[0]);
    hinted.current = true;
    setProgress({ left: left.current, hint: true });
    setPicked([i, ...picked.filter(x => x !== i)].slice(0, 1));
  };
  return (
    <>
      <GameHud ms={left.current} total={P.seconds * 1000} warnBelow={5001}><span>🔐 {answer.length} LETTERS</span></GameHud>
      {/* The answer slots: tap a letter to take it back. */}
      <div className={`flex gap-1.5 ${wrong ? 'cereal-shake' : ''}`}>
        {Array.from({ length: answer.length }, (_, slot) => {
          const i = picked[slot];
          return (
            <button key={slot} type="button" onClick={() => untap(slot)} aria-label={i !== undefined ? `Slot ${slot + 1}: ${letters[i]}` : `Slot ${slot + 1}: empty`}
              className={`w-11 h-12 rounded-lg grid place-items-center font-tile font-extrabold text-2xl ring-2 ${i !== undefined ? (progress.hint && slot === 0 ? 'bg-neon-yellow text-crt-900 ring-neon-yellow' : 'bg-crt-800 text-white ring-[#d8b26a]') : 'bg-crt-950 ring-white/20 text-transparent'} ${wrong ? 'ring-neon-red' : ''}`}>
              {i !== undefined ? letters[i] : '·'}
            </button>
          );
        })}
      </div>
      {/* The scrambled letters */}
      <div className="flex gap-1.5">
        {letters.map((l, i) => (
          <button key={i} type="button" onPointerDown={e => { e.preventDefault(); tap(i); }} disabled={picked.includes(i)} aria-label={`Letter ${l}`}
            className="w-11 h-12 rounded-lg grid place-items-center font-tile font-extrabold text-2xl bg-[#f6e7c1] text-crt-900 tile-3d disabled:opacity-20 select-none touch-none">
            {l}
          </button>
        ))}
      </div>
      <p className="text-slate-400 text-sm min-h-[1.25rem]">{checking ? 'Checking…' : wrong ? 'Not the password. Try again!' : 'Tap the letters in order.'}</p>
      {!progress.hint && <ArcadeButton color="yellow" variant="outline" size="sm" className="w-full" onClick={hint}>💡 Hint · prize drops to +{P.hint}</ArcadeButton>}
    </>
  );
};

// --- 30,000 GATE: the bonus stage ---------------------------------------------------------------
const BAG = Object.entries(TILE_DISTRIBUTION).flatMap(([letter, { count }]) => Array(count).fill(letter) as string[]);
const VOWELS = BAG.filter(l => 'AEIOU'.includes(l)), CONSONANTS = BAG.filter(l => !'AEIOU'.includes(l));
// Plain Math.random (not the tile stream), so the Daily Run's shared deal isn't disturbed. A vowel
// is replaced by a vowel and a consonant by a consonant, so the hand stays playable.
const stageTile = (vowel: boolean): Tile => {
  const pool = vowel ? VOWELS : CONSONANTS;
  const letter = pool[Math.floor(Math.random() * pool.length)];
  return { id: `bs-${Math.random().toString(36).slice(2)}`, letter, points: TILE_DISTRIBUTION[letter]?.points ?? 0 };
};
const isVowel = (t: Tile) => 'AEIOU'.includes(t.letter);
/** A fresh stage hand: 4 vowels and the rest consonants, mixed. */
const stageHand = (size: number): Tile[] => Array.from({ length: size }, (_, i) => stageTile(i < 4)).sort(() => Math.random() - 0.5);
const BonusStage: React.FC<GameProps> = ({ finish, gameState }) => {
  const B = GATES.bonusStage;
  const [progress, setProgress] = useSaved('stage', { left: B.seconds * 1000, total: 0, words: [] as { word: string; points: number }[] });
  const [hand, setHand] = useState<Tile[]>(() => stageHand(B.handSize));
  const [picked, setPicked] = useState<number[]>([]);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const state = useRef(progress);
  const ended = useRef(false);
  const [, setTick] = useState(0);
  useEffect(() => {
    let last = performance.now(), saveIn = 1000;
    const timer = setInterval(() => {
      const now = performance.now(), s = state.current;
      s.left = Math.max(0, s.left - (now - last)); saveIn -= now - last; last = now;
      setTick(t => t + 1);
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      if (s.left <= 0 && !ended.current) {
        ended.current = true; setProgress({ ...s });
        finish({ points: s.total, headline: s.total ? `BONUS STAGE: +${s.total.toLocaleString()}` : 'TIME UP', detail: s.words.length ? `${s.words.length} ${s.words.length === 1 ? 'word' : 'words'} at x${B.multiplier}: ${s.words.map(w => `${w.word} ${w.points}`).join(', ')}.` : 'No words this time.' });
      }
    }, 100);
    return () => clearInterval(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const word = picked.map(i => hand[i].letter).join('');
  const submit = async () => {
    if (busy || ended.current || word.length < 3) return;
    const lower = word.toLowerCase();
    if (state.current.words.some(w => w.word === word)) { setFlash('Already played'); buzz(40); setPicked([]); return; }
    setBusy(true);
    const ok = await dictionaryService.isValidWord(lower);
    setBusy(false);
    if (ended.current) return;
    if (!ok) { setFlash(`${word}? Not a word`); buzz(60); setPicked([]); return; }
    const tiles = picked.map(i => hand[i]);
    const base = gameState ? calculateScore(lower, tiles, gameState).totalScore : tiles.reduce((s, t) => s + t.points, 0);
    // The stage bonus keeps a word worth playing even with few point charms (a bare 3-letter word was worth 9).
    const points = Math.max(0, Math.round((base + word.length * B.perLetter) * B.multiplier));
    state.current.total += points;
    state.current.words = [...state.current.words, { word, points }];
    setProgress({ ...state.current });
    setFlash(`${word} +${points}`); tick(); buzz(15);
    setHand(h => h.map((t, i) => (picked.includes(i) ? stageTile(isVowel(t)) : t)));
    setPicked([]);
  };
  const s = state.current;
  return (
    <>
      <GameHud ms={s.left} total={B.seconds * 1000} warnBelow={8000}><span>+{s.total.toLocaleString()}</span></GameHud>
      <p className="osd-text text-lg text-neon-green min-h-[1.5rem]" aria-live="polite">{flash ?? `+${B.perLetter} A LETTER · EVERY WORD x${B.multiplier}`}</p>
      <div className="w-full min-h-[3rem] rounded-lg bg-crt-950 ring-1 ring-white/15 flex items-center justify-center gap-1 px-2 font-tile font-extrabold text-2xl tracking-widest text-white">{word || <span className="text-slate-600 text-base font-sans font-normal">Tap tiles to build a word</span>}</div>
      <div className="grid grid-cols-5 gap-1.5 w-full">
        {hand.map((t, i) => (
          <button key={t.id} type="button" onPointerDown={e => { e.preventDefault(); if (!ended.current) { tick(); setFlash(null); setPicked(p => (p.includes(i) ? p.filter(x => x !== i) : [...p, i])); } }}
            aria-label={`Tile ${t.letter} with ${t.points} points`}
            className={`relative aspect-square rounded-lg grid place-items-center font-tile font-extrabold text-2xl tile-3d select-none touch-none ${picked.includes(i) ? 'bg-neon-yellow text-crt-900 -translate-y-1' : 'bg-[#f6e7c1] text-crt-900'}`}>
            {t.letter}<span className="absolute bottom-0.5 right-1 font-osd text-xs">{t.points}</span>
          </button>
        ))}
      </div>
      <div className="w-full grid grid-cols-3 gap-2">
        <ArcadeButton color="slate" variant="outline" onClick={() => { tick(); setPicked([]); setFlash(null); }}>Clear</ArcadeButton>
        <ArcadeButton color="slate" variant="outline" onClick={() => { tick(); setPicked([]); setHand(h => [...h].sort(() => Math.random() - 0.5)); }}>Mix</ArcadeButton>
        <ArcadeButton color="green" onClick={submit} disabled={word.length < 3 || busy}>Submit</ArcadeButton>
      </div>
    </>
  );
};


// --- 50,000 and 70,000 gates (v7.49) -------------------------------------------------------------

/** Tiles for a gate hand, from letters. */
export const gateTiles = (letters: string[]): Tile[] =>
  letters.map(l => ({ id: `g-${Math.random().toString(36).slice(2)}`, letter: l, points: TILE_DISTRIBUTION[l]?.points ?? 1 }));
const shuffled = <T,>(xs: T[]): T[] => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** A hand of `size` tiles that can spell a common word of `min`+ letters (dealt in if luck won't). */
const dealLadderHand = async (min: number, size: number): Promise<{ hand: string[]; answer: string }> => {
  for (let tries = 0; tries < 12; tries++) {
    const hand = stageHand(size).map(t => t.letter);
    const w = await dictionaryService.findPlayableWord(hand, { minLength: min, longest: true });
    if (w && w.length >= min) return { hand, answer: w.toUpperCase() };
  }
  const pool = LADDER_FALLBACK[Math.min(8, Math.max(3, min))];
  const word = pool[Math.floor(Math.random() * pool.length)];
  const fill = Array.from({ length: Math.max(0, size - word.length) }, (_, i) => stageTile(i % 3 === 0).letter);
  // v8.8.2: the word that proves the rung could be climbed, shown if the clock runs out.
  return { hand: shuffled([...word, ...fill]), answer: word.toUpperCase() };
};

/** Shared word builder for the gate games: tap tiles, Clear, Submit. */
export const WordPad: React.FC<{ tiles: Tile[]; disabled?: boolean; onSubmit: (word: string) => void; busy?: boolean; flash?: string | null }> = ({ tiles, disabled, onSubmit, busy, flash }) => {
  const [picked, setPicked] = useState<number[]>([]);
  useEffect(() => setPicked([]), [tiles]);
  const word = picked.map(i => tiles[i].letter).join('');
  return (
    <>
      <div className="wp-word w-full min-h-[3rem] rounded-lg bg-crt-950 ring-1 ring-white/15 flex items-center justify-center px-2 font-tile font-extrabold text-2xl tracking-widest text-white">{word || <span className="text-slate-600 text-base font-sans font-normal">Tap tiles to build a word</span>}</div>
      <p className="wp-flash osd-text text-lg text-neon-yellow min-h-[1.5rem]" aria-live="polite">{busy ? 'Checking…' : flash ?? ''}</p>
      <div className="grid grid-cols-5 gap-1.5 w-full">
        {tiles.map((t, i) => (
          <button key={t.id} type="button" disabled={disabled} onPointerDown={e => { e.preventDefault(); if (disabled) return; tick(); setPicked(p => (p.includes(i) ? p.filter(x => x !== i) : [...p, i])); }}
            aria-label={`Tile ${t.letter} with ${t.points} points`}
            className={`wp-tile relative aspect-square rounded-lg grid place-items-center font-tile font-extrabold text-2xl tile-3d select-none touch-none ${picked.includes(i) ? 'bg-neon-yellow text-crt-900 -translate-y-1' : 'bg-[#f6e7c1] text-crt-900'}`}>
            {t.letter}<span className="absolute bottom-0.5 right-1 font-osd text-xs">{t.points}</span>
          </button>
        ))}
      </div>
      <div className="w-full grid grid-cols-2 gap-2">
        <ArcadeButton color="slate" variant="outline" onClick={() => setPicked([])} disabled={disabled}>Clear</ArcadeButton>
        <ArcadeButton color="green" onClick={() => { if (word.length >= 3) { onSubmit(word); setPicked([]); } }} disabled={disabled || busy || word.length < 3}>Submit</ArcadeButton>
      </div>
    </>
  );
};

// 50,000: the Word Ladder.
const Ladder: React.FC<GameProps> = ({ finish }) => {
  const L = GATES.ladder;
  const [state, setState] = useSaved('ladder', { rung: 0, pot: 0 });
  const [tiles, setTiles] = useState<Tile[] | null>(null);
  // Resuming mid-ladder goes back to the bank-or-climb choice, never into a half-run rung.
  const [phase, setPhase] = useState<'deal' | 'climb' | 'choice' | 'done'>(() => (state.rung > 0 ? 'choice' : 'deal'));
  const [left, setLeft] = useState(L.secondsPerRung * 1000);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const ended = useRef(false);
  /** A word this rung's tiles can make (v8.8.2): revealed if the clock runs out. */
  const answer = useRef({ answer: '', longest: '' });
  const need = L.rungs[Math.min(state.rung, L.rungs.length - 1)];
  const end = (points: number, headline: string, detail: string) => { if (ended.current) return; ended.current = true; setPhase('done'); finish({ points, headline, detail }); };
  // Deal a hand for the rung, then start its clock.
  useEffect(() => {
    if (phase !== 'deal' || ended.current) return;
    let alive = true;
    dealLadderHand(need, L.handSize).then(async h => {
      if (!alive) return;
      // v8.8.2: the words to reveal if the clock runs out (a word of the rung's length, and the longest).
      const found = ladderAnswers(await dictionaryService.playableWords(h.hand, need).catch(() => []), need);
      answer.current = { answer: found.answer || h.answer, longest: found.longest || h.answer };
      if (!alive) return;
      setTiles(gateTiles(h.hand)); setLeft(L.secondsPerRung * 1000); setFlash(null); setPhase('climb');
    });
    return () => { alive = false; };
  }, [phase, state.rung]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase !== 'climb') return;
    let last = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      setLeft(l => {
        const n = Math.max(0, l - (now - last)); last = now;
        if (n <= 0 && !ended.current) { soundService.playInvalidWord(); buzz(80); end(0, "YOU SLIPPED! YOU'RE OUT", ladderMissDetail(need, state.pot, answer.current.answer, answer.current.longest)); }
        return n;
      });
    }, 100);
    return () => clearInterval(t);
  }, [phase, state.rung]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async (word: string) => {
    if (phase !== 'climb' || ended.current) return;
    if (word.length < need) { setFlash(`Needs ${need}+ letters`); buzz(40); return; }
    setBusy(true);
    const ok = await dictionaryService.isValidWord(word.toLowerCase());
    setBusy(false);
    if (ended.current) return;
    if (!ok) { setFlash(`${word}? Not a word`); buzz(60); return; }
    const pot = L.pots[state.rung];
    soundService.playMilestone(); buzz([20, 30, 20]);
    const rung = state.rung + 1;
    setState({ rung, pot });
    if (rung >= L.rungs.length) { end(pot, `TOP OF THE LADDER! +${pot.toLocaleString()}`, `${word} cleared the ${need}-letter rung. You climbed all ${L.rungs.length}.`); return; }
    setFlash(`${word}! Pot: ${pot.toLocaleString()}`);
    setPhase('choice');
  };
  const nextNeed = L.rungs[Math.min(state.rung, L.rungs.length - 1)];
  return (
    <>
      <div className="w-full flex items-end justify-center gap-1" aria-label={`Rung ${Math.min(state.rung + 1, L.rungs.length)} of ${L.rungs.length}`}>
        {L.rungs.map((r, i) => (
          <div key={r} className={`flex-1 rounded-md text-center osd-text text-sm leading-tight py-1 ${i < state.rung ? 'bg-neon-green text-crt-900' : i === state.rung ? 'bg-neon-yellow text-crt-900' : 'bg-crt-950 text-slate-500 ring-1 ring-white/10'}`}>
            {r}+<br />{L.pots[i] >= 1000 ? `${L.pots[i] / 1000}K` : L.pots[i]}
          </div>
        ))}
      </div>
      <p className="font-display text-xl text-neon-yellow">POT {state.pot.toLocaleString()}</p>
      {phase === 'choice' ? (
        <>
          <p className="text-slate-200 leading-snug">Next rung: a word of <strong className="text-white">{nextNeed}+ letters</strong> for <strong className="text-neon-yellow">{L.pots[state.rung].toLocaleString()}</strong>. Miss it and you lose the {state.pot.toLocaleString()}.</p>
          <ArcadeButton color="green" className="w-full" onClick={() => end(state.pot, `BANKED +${state.pot.toLocaleString()}`, `You stopped after ${state.rung} ${state.rung === 1 ? 'rung' : 'rungs'}. The next one needed ${nextNeed} letters.`)}>💰 Bank {state.pot.toLocaleString()}</ArcadeButton>
          <ArcadeButton kind="quiet" className="w-full" onClick={() => { soundService.playPowerUp(); setPhase('deal'); }}>🪜 Climb: {nextNeed}+ letters for {L.pots[state.rung].toLocaleString()}</ArcadeButton>
        </>
      ) : (
        <>
          <GameHud ms={left} total={L.secondsPerRung * 1000} warnBelow={5000}><span>RUNG: {need}+ LETTERS</span></GameHud>
          {tiles ? <WordPad tiles={tiles} disabled={phase !== 'climb'} busy={busy} flash={flash} onSubmit={submit} /> : <p className="osd-text text-lg text-slate-400">DEALING…</p>}
        </>
      )}
    </>
  );
};

// 70,000: the Big One.
const BigOne: React.FC<GameProps> = ({ finish, extra }) => {
  const B = GATES.bigOne;
  const [deal] = useSaved('bigOne', () => {
    const word = BIG_ONE_WORDS[Math.floor(Math.random() * BIG_ONE_WORDS.length)];
    const extras = Array.from({ length: B.extraTiles }, (_, i) => stageTile(i === 0).letter);
    let letters = shuffled([...word, ...extras]);
    for (let k = 0; k < 20 && letters.join('').includes(word.slice(0, 4)); k++) letters = shuffled(letters);
    return { word, letters };
  });
  const tiles = React.useMemo(() => gateTiles(deal.letters), [deal]);
  const [best, setBest] = useSaved('bigBest', '');
  const [left, setLeft] = useState(B.seconds * 1000);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const ended = useRef(false);
  const bestRef = useRef(best);
  const prizeFor = (len: number) => (len >= 8 ? B.prizes[8] : B.prizes[len] ?? 0);
  const end = (w: string) => {
    if (ended.current) return; ended.current = true;
    const pts = prizeFor(w.length);
    finish({ points: pts, headline: w.length >= 8 ? `FOUND IT! +${pts.toLocaleString()}` : pts ? `${w}: +${pts.toLocaleString()}` : 'TIME!', detail: `The hidden word was ${deal.word}.${w ? ` Your longest: ${w} (${w.length} letters).` : ''}${extra?.badgeNew ? ' 💎 70K Club flair earned: it goes on your locker door when the run ends.' : ''}` });
  };
  useEffect(() => {
    let last = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      setLeft(l => { const n = Math.max(0, l - (now - last)); last = now; if (n <= 0) end(bestRef.current); return n; });
    }, 100);
    return () => clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async (word: string) => {
    if (ended.current) return;
    if (word.length <= bestRef.current.length) { setFlash(`Beat ${bestRef.current.length} letters`); return; }
    setBusy(true);
    const ok = await dictionaryService.isValidWord(word.toLowerCase());
    setBusy(false);
    if (ended.current) return;
    if (!ok) { setFlash(`${word}? Not a word`); buzz(60); return; }
    bestRef.current = word; setBest(word); tick(); buzz(15);
    if (word.length >= 8) { soundService.playMilestone(); end(word); return; }
    setFlash(`${word}: ${prizeFor(word.length) ? `+${prizeFor(word.length).toLocaleString()} so far` : 'keep going'}`);
  };
  return (
    <>
      {extra?.badgeNew && <p className="osd-text text-lg text-[#e8c98a] leading-tight">💎 70K CLUB FLAIR EARNED!</p>}
      <GameHud ms={left} total={B.seconds * 1000} warnBelow={10000}><span>BEST: {best || '—'}</span></GameHud>
      <WordPad tiles={tiles} busy={busy} flash={flash} onSubmit={submit} />
    </>
  );
};

// --- v7.56.0 arcade games ------------------------------------------------------------------------

// LURE: Gone Fishin'. Cast, wait for the dip, tap fast.
const CATCH_ART: Record<LureCatch, { icon: string; label: string }> = {
  whopper: { icon: '🦈', label: 'WHOPPER!' }, keeper: { icon: '🐟', label: 'A KEEPER' }, minnow: { icon: '🦐', label: 'A MINNOW' },
  gone: { icon: '💨', label: 'IT GOT AWAY' }, early: { icon: '🫧', label: 'TOO SOON!' },
};
const CATCH_NAME: Record<LureCatch, string> = { whopper: 'whopper', keeper: 'keeper', minnow: 'minnow', gone: 'got away', early: 'too soon' };
const Lure: React.FC<{ finish: Finish }> = ({ finish }) => {
  const L = M.lure;
  const [state, setState] = useSaved<{ catches: LureCatch[] }>('lure', { catches: [] });
  const [phase, setPhase] = useState<'ready' | 'wait' | 'bite' | 'result'>('ready');
  const [last, setLast] = useState<LureCatch | null>(null);
  const dipAt = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ended = useRef(false);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);
  const land = (c: LureCatch) => {
    clear();
    setLast(c); setPhase('result');
    if (c === 'whopper' || c === 'keeper') { soundService.playMilestone(); buzz([20, 30, 20]); } else if (c === 'minnow') { tick(); buzz(15); } else { soundService.playInvalidWord(); buzz(60); }
    const catches = [...state.catches, c];
    setState({ catches });
    timers.current.push(setTimeout(() => {
      if (catches.length >= L.casts) {
        ended.current = true;
        const pts = lurePrize(catches);
        const fish = catches.filter(x => x === 'whopper' || x === 'keeper' || x === 'minnow').length;
        finish({ points: pts, headline: catches.every(x => x === 'whopper') ? `BIGGER BOAT! +${pts}` : pts ? `${fish} FISH: +${pts}` : 'NOT A BITE', detail: catches.map(x => `${CATCH_ART[x].icon} ${CATCH_NAME[x]}`).join(' · ') });
      } else setPhase('ready');
    }, 1300));
  };
  const cast = () => {
    if (phase !== 'ready' || ended.current) return;
    tick(); setPhase('wait'); setLast(null);
    const wait = L.waitMs[0] + Math.random() * (L.waitMs[1] - L.waitMs[0]);
    timers.current.push(setTimeout(() => {
      dipAt.current = performance.now(); setPhase('bite'); buzz(25);
      timers.current.push(setTimeout(() => land('gone'), L.minnowMs + 40));
    }, wait));
  };
  const reel = () => {
    if (phase === 'wait') land('early');
    else if (phase === 'bite') land(lureCatch(performance.now() - dipAt.current));
  };
  const cast_n = Math.min(state.catches.length + (phase === 'result' ? 0 : 1), L.casts);
  return (
    <>
      <GameHud right={<span>CAST {cast_n} OF {L.casts}</span>}><span>+{lurePrize(state.catches)}</span></GameHud>
      {/* v8.14.0: a lake at dusk: sky, hills, reeds, a dock, and a red-and-white bobber that dips on a bite. */}
      <button type="button" onPointerDown={e => { e.preventDefault(); if (phase === 'ready') cast(); else reel(); }} disabled={phase === 'result'}
        aria-label={phase === 'ready' ? 'Cast your line' : phase === 'bite' ? 'Reel it in now' : 'Wait for the bite'}
        className="arcade-board ev-grow lure-lake select-none touch-none" data-testid="lure-board">
        <span className="lure-hills" aria-hidden="true" />
        <span className="lure-water" aria-hidden="true" />
        <span className="lure-reeds" aria-hidden="true" />
        <span className="lure-dock" aria-hidden="true" />
        {(phase === 'wait' || phase === 'bite') && (
          <>
            <span className="lure-line" style={{ height: phase === 'bite' ? '64%' : '55%' }} aria-hidden="true" />
            <span className={`lure-bobber ${phase === 'wait' ? 'is-wait' : 'is-bite'}`} style={{ top: phase === 'bite' ? '64%' : '55%' }} aria-hidden="true" />
            <span className="lure-ripple" aria-hidden="true" />
            {phase === 'bite' && <span className="lure-splash" aria-hidden="true">💦</span>}
          </>
        )}
        {phase === 'result' && last && <span className="lure-catch animate-bounce-in-up" aria-hidden="true">{CATCH_ART[last].icon}</span>}
        {phase === 'ready' && <span className="lure-rod" aria-hidden="true">🎣</span>}
      </button>
      <p className={`osd-text text-xl leading-none min-h-[1.5rem] ${phase === 'bite' ? 'text-neon-green animate-pulse' : 'text-[#e8c98a]'}`} aria-live="polite" data-testid="arcade-hint">
        {phase === 'ready' ? 'TAP THE LAKE TO CAST' : phase === 'wait' ? 'WAIT FOR IT…' : phase === 'bite' ? 'TAP NOW!' : last ? CATCH_ART[last].label : ''}
      </p>
    </>
  );
};

// DIAL: Safecracker. Turn the dial; the light glows near a number and clicks on it.
const Dial: React.FC<{ finish: Finish }> = ({ finish }) => {
  const D = M.dial;
  const [state, setState] = useSaved('dial', () => ({ combo: dialCombo(), found: 0, left: D.seconds * 1000 }));
  const [num, setNum] = useState(0);
  const [flash, setFlash] = useState<'hit' | 'miss' | null>(null);
  const [, setFrame] = useState(0);
  const rot = useRef(0); // degrees
  const drag = useRef<{ angle: number } | null>(null);
  const live = useRef(state);
  const lock = useRef(0);
  const ended = useRef(false);
  const lastNum = useRef(0);
  const step = 360 / D.size;
  const end = (s: typeof state) => {
    if (ended.current) return;
    ended.current = true;
    const pts = dialPrize(s.found);
    finish({ points: pts, headline: s.found >= D.numbers ? `SAFE CRACKED! +${pts}` : s.found ? `${s.found} OF ${D.numbers}: +${pts}` : 'STILL LOCKED', detail: s.found >= D.numbers ? `The combination was ${s.combo.join('-')}.` : `The combination was ${s.combo.join('-')}. You found ${s.found}.` });
  };
  useEffect(() => {
    let last = performance.now(), saveIn = 1000;
    const timer = setInterval(() => {
      const now = performance.now(), dt = now - last; last = now;
      const s = live.current;
      if (ended.current) return;
      s.left = Math.max(0, s.left - dt); saveIn -= dt;
      if (saveIn <= 0) { saveIn = 1000; setState({ ...s }); }
      setFrame(f => f + 1); // redraw the countdown
      if (s.left <= 0) { setState({ ...s }); end(s); }
    }, 100);
    return () => clearInterval(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const target = live.current.combo[Math.min(live.current.found, D.numbers - 1)];
  const setRotation = (deg: number) => {
    rot.current = deg;
    const n = ((Math.round(deg / step) % D.size) + D.size) % D.size;
    if (n !== lastNum.current) {
      lastNum.current = n; setNum(n);
      if (dialDistance(n, target) === 0) { soundService.playMilestone(); buzz([12, 20, 12]); } else tick();
    }
  };
  const angleOf = (e: React.PointerEvent) => {
    const r = (e.currentTarget as Element).getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
  };
  const onDown = (e: React.PointerEvent) => { e.preventDefault(); (e.currentTarget as Element).setPointerCapture?.(e.pointerId); drag.current = { angle: angleOf(e) }; };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || ended.current) return;
    const a = angleOf(e);
    let d = a - drag.current.angle; if (d > 180) d -= 360; if (d < -180) d += 360;
    drag.current.angle = a;
    setRotation(rot.current - d); // the dial follows your finger
  };
  const nudge = (dir: number) => { if (!ended.current) setRotation(Math.round(rot.current / step) * step + dir * step); };
  const set = () => {
    if (ended.current || performance.now() < lock.current) return;
    const s = live.current;
    if (dialDistance(num, target) === 0) {
      s.found += 1; setState({ ...s }); setFlash('hit'); soundService.playPowerUp(); buzz([20, 40, 20]);
      setTimeout(() => setFlash(null), 500);
      if (s.found >= D.numbers) end(s);
    } else {
      lock.current = performance.now() + 600; setFlash('miss'); soundService.playInvalidWord(); buzz(50);
      setTimeout(() => setFlash(null), 500);
    }
  };
  const dist = dialDistance(num, target);
  const glow = dist <= D.glow ? (D.glow + 1 - dist) / (D.glow + 1) : 0;
  const s = live.current;
  return (
    <>
      <GameHud ms={s.left} total={D.seconds * 1000} warnBelow={5000}>
        <span className="sr-only">{s.found} / {D.numbers} found</span>
        {Array.from({ length: D.numbers }, (_, i) => <span key={i} className={`safe-slot ${i < s.found ? 'is-open' : ''}`} aria-hidden="true">{i < s.found ? s.combo[i] : '??'}</span>)}
      </GameHud>
      {/* v8.14.0: a steel safe door with bolts and a handle; the dial sits in the middle and fills it. */}
      <div className="arcade-board ev-grow safe-door" data-testid="dial-board">
        <i className="safe-bolt" /><i className="safe-bolt" /><i className="safe-bolt" /><i className="safe-bolt" />
        <span className="safe-pointer" aria-hidden="true">▼</span>
      <div className="safe-dial relative select-none touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        role="slider" aria-label="Safe dial" aria-valuemin={0} aria-valuemax={D.size - 1} aria-valuenow={num}>
        <div className="absolute inset-0 rounded-full bg-gradient-to-br from-slate-500 to-slate-800 ring-4 ring-slate-900 shadow-inner" style={{ transform: `rotate(${-rot.current}deg)` }}>
          {Array.from({ length: D.size }, (_, i) => (
            <span key={i} className="absolute left-1/2 top-0 h-1/2 origin-bottom" style={{ transform: `translateX(-50%) rotate(${i * step}deg)` }}>
              <span className={`block mx-auto ${i % 5 === 0 ? 'w-0.5 h-3 bg-white' : 'w-px h-2 bg-white/60'}`} />
              {i % 10 === 0 && <span className="block text-[0.6rem] text-white font-display mt-0.5 -translate-x-[1px]">{i}</span>}
            </span>
          ))}
        </div>
        <div className="absolute inset-[30%] rounded-full grid place-items-center ring-2 ring-slate-900 transition-[background-color,box-shadow] duration-100"
          style={{ backgroundColor: flash === 'miss' ? '#7f1d1d' : `rgba(61, 255, 122, ${0.12 + glow * 0.75})`, boxShadow: glow ? `0 0 ${8 + glow * 24}px rgba(61,255,122,${glow})` : 'none' }}>
          <span className="flex flex-col items-center leading-none">
            <span className="font-display text-2xl text-white tabular-nums">{num}</span>
            {dist === 0 && !flash && <span className="osd-text text-sm text-white">ON IT</span>}
          </span>
        </div>
      </div>
      </div>
      {/* v7.67.8 (a player found the rules unclear): say plainly how close you are and when to tap SET. */}
      <p className="osd-text text-base leading-none text-slate-400">FINDING SECRET NUMBER {Math.min(s.found + 1, D.numbers)} OF {D.numbers}</p>
      <p className={`osd-text text-xl leading-none min-h-[1.5rem] ${flash === 'hit' || (dist === 0 && !flash) ? 'text-neon-green' : flash === 'miss' ? 'text-neon-red' : glow ? 'text-neon-yellow' : 'text-[#e8c98a]'}`} aria-live="polite" data-testid="dial-hint">
        {flash === 'hit' ? (s.found >= D.numbers ? '🔓 CRACKED IT!' : `✅ GOT IT! NOW FIND NUMBER ${s.found + 1}`)
          : flash === 'miss' ? '❌ NOT ON IT YET: KEEP TURNING'
          : dist === 0 ? '🎯 ON IT! TAP 🔓 SET'
          : dist === 1 ? '🔥 HOT! ONE MORE NOTCH'
          : glow ? '♨️ WARM: YOU\'RE CLOSE'
          : '❄️ COLD: KEEP TURNING'}
      </p>
      <div className="w-full grid grid-cols-[1fr_2fr_1fr] gap-2">
        <ArcadeButton kind="choice" aria-label="Turn down one" className="touch-none text-2xl" onPointerDown={e => { e.preventDefault(); nudge(-1); }}>◀</ArcadeButton>
        <ArcadeButton kind="go" className={dist === 0 && !flash ? 'animate-pulse ring-4 ring-neon-green' : ''} onClick={set}>🔓 SET</ArcadeButton>
        <ArcadeButton kind="choice" aria-label="Turn up one" className="touch-none text-2xl" onPointerDown={e => { e.preventDefault(); nudge(1); }}>▶</ArcadeButton>
      </div>
    </>
  );
};

// WIRE: Cut the Wire. Read the manual, cut the one it means.
const WIRE_HEX: Record<WireColor, string> = { red: '#ff4d4d', blue: '#3d8bff', green: '#3dff7a', yellow: '#ffe27a', white: '#f1f5f9' };
const Wire: React.FC<{ finish: Finish }> = ({ finish }) => {
  const W = M.wire;
  const [state, setState] = useSaved<{ round: number; defused: number; bomb: WireBomb }>('wire', () => ({ round: 0, defused: 0, bomb: wireBomb(0) }));
  const [left, setLeft] = useState(W.seconds * 1000);
  const [cut, setCut] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<'defused' | 'boom' | null>(null);
  const ended = useRef(false);
  const resolved = useRef(false);
  const resolve = (i: number | null) => {
    if (resolved.current || ended.current) return;
    resolved.current = true;
    const ok = i === state.bomb.answer;
    setCut(i); setOutcome(ok ? 'defused' : 'boom');
    if (ok) { soundService.playMilestone(); buzz([20, 40, 20]); } else { soundService.playInvalidWord(); buzz([80, 40, 120]); }
    const defused = state.defused + (ok ? 1 : 0), round = state.round + 1;
    setTimeout(() => {
      if (round >= W.bombs) {
        ended.current = true;
        setState({ round, defused, bomb: state.bomb });
        const pts = wirePrize(defused);
        finish({ points: pts, headline: defused >= W.bombs ? `ALL CLEAR! +${pts}` : pts ? `${defused} OF ${W.bombs} DEFUSED: +${pts}` : 'KA-BOOM', detail: defused >= W.bombs ? 'Three bombs, three clean snips. Cool under pressure.' : `You defused ${defused} of ${W.bombs} bombs.` });
        return;
      }
      setState({ round, defused, bomb: wireBomb(round) });
    }, 1300);
  };
  useEffect(() => {
    if (ended.current) return;
    resolved.current = false; setCut(null); setOutcome(null); setLeft(W.seconds * 1000);
    const start = performance.now();
    const t = setInterval(() => {
      const l = Math.max(0, W.seconds * 1000 - (performance.now() - start));
      setLeft(l);
      if (l <= 0) { clearInterval(t); resolve(null); }
    }, 100);
    return () => clearInterval(t);
  }, [state.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const b = state.bomb;
  return (
    <>
      <GameHud ms={outcome ? 0 : left} total={W.seconds * 1000} warnBelow={3000}><span>BOMB {Math.min(state.round + 1, W.bombs)}/{W.bombs} · ✂️ {state.defused}</span></GameHud>
      <div className="w-full rounded-lg bg-[#f5ecd2] text-crt-900 px-3 py-2 text-left shadow ring-1 ring-black/20">
        <p className="text-[0.65rem] font-bold tracking-widest opacity-60">📖 BOMB MANUAL, PAGE {state.round + 1}</p>
        <p className="font-semibold text-lg leading-snug">{b.text}</p>
      </div>
      {/* v8.14.0: a riveted steel bomb case, an LED timer, the wires running from terminal to terminal. */}
      <div className={`arcade-board ev-grow bomb-case ${outcome === 'boom' ? 'is-boom' : outcome === 'defused' ? 'is-defused' : ''}`} data-testid="wire-board">
        <i className="bomb-rivet" /><i className="bomb-rivet" /><i className="bomb-rivet" /><i className="bomb-rivet" />
        <div className="bomb-led"><span>{outcome === 'defused' ? '-- --' : `0:0${Math.ceil(left / 1000)}`}</span></div>
        <div className="bomb-wires">
          {b.wires.map((c, i) => (
            <button key={i} type="button" disabled={!!outcome} onPointerDown={e => { e.preventDefault(); if (!outcome) { tick(); resolve(i); } }} aria-label={`Cut the ${c} wire (wire ${i + 1})`}
              className="bomb-wire select-none touch-none">
              <span className="bw-post" aria-hidden="true" />
              <span className={`bw-cable ${cut === i ? 'is-cut' : ''}`} style={{ backgroundColor: WIRE_HEX[c] }} aria-hidden="true" />
              <span className="bw-post" aria-hidden="true" />
              <span className="bw-label">{c}</span>
            </button>
          ))}
        </div>
        {outcome === 'boom' && <span className="absolute inset-0 grid place-items-center text-7xl animate-bounce-in-up" aria-hidden="true">💥</span>}
      </div>
      <p className="osd-text text-lg leading-none min-h-[1.25rem] text-[#e8c98a]" aria-live="polite" data-testid="arcade-hint">{outcome === 'defused' ? '✂️ DEFUSED!' : outcome === 'boom' ? (cut === null ? 'OUT OF TIME. BOOM!' : `WRONG WIRE. It was ${b.wires[b.answer].toUpperCase()}.`) : 'TAP A WIRE TO CUT IT'}</p>
    </>
  );
};

// NEST: Egg Drop. Slide the nest under the falling eggs.
const EGG_ICON: Record<EggKind, string> = { egg: '🥚', golden: '🥚', rotten: '🤢' };
const Nest: React.FC<{ finish: Finish }> = ({ finish }) => {
  const N = M.nest;
  const [progress, setProgress] = useSaved('nest', { left: N.seconds * 1000, score: 0, eggs: 0, golden: 0, rotten: 0 });
  const live = useRef(progress);
  const nestX = useRef(50);
  const eggs = useRef<{ id: number; x: number; y: number; vy: number; kind: EggKind }[]>([]);
  const pops = useRef<{ id: number; x: number; text: string; until: number }[]>([]);
  const fieldRef = useRef<HTMLDivElement>(null);
  const [, setFrame] = useState(0);
  const ended = useRef(false);
  useEffect(() => {
    let raf = 0, last = performance.now(), nextSpawn = 300, saveIn = 1000, nextId = 1;
    const loop = (now: number) => {
      const dt = Math.min(50, now - last); last = now;
      const s = live.current;
      if (ended.current) return;
      s.left = Math.max(0, s.left - dt); nextSpawn -= dt; saveIn -= dt;
      const pace = 1 + (1 - s.left / (N.seconds * 1000)) * 0.6; // eggs fall faster as the clock runs down
      if (nextSpawn <= 0 && s.left > 600) {
        eggs.current.push({ id: nextId++, x: 8 + Math.random() * 84, y: -6, vy: (38 + Math.random() * 18) * pace, kind: eggKind(Math.random()) });
        nextSpawn = N.spawnMs[0] + Math.random() * (N.spawnMs[1] - N.spawnMs[0]);
      }
      const keep: typeof eggs.current = [];
      for (const e of eggs.current) {
        e.y += e.vy * dt / 1000;
        if (e.y >= 84 && e.y <= 94 && Math.abs(e.x - nestX.current) <= 12) {
          const pts = eggPoints(e.kind);
          s.score = Math.max(0, s.score + pts);
          if (e.kind === 'golden') s.golden += 1; else if (e.kind === 'rotten') s.rotten += 1; else s.eggs += 1;
          pops.current.push({ id: e.id, x: e.x, text: pts > 0 ? `+${pts}` : `${pts}`, until: now + 600 });
          if (e.kind === 'rotten') { soundService.playInvalidWord(); buzz(50); } else if (e.kind === 'golden') { soundService.playMilestone(); buzz([15, 25, 15]); } else { tick(); buzz(8); }
          continue;
        }
        if (e.y < 104) keep.push(e);
      }
      eggs.current = keep;
      pops.current = pops.current.filter(p => p.until > now);
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      setFrame(f => f + 1);
      if (s.left <= 0) {
        ended.current = true; setProgress({ ...s });
        const n = s.eggs + s.golden;
        finish({ points: s.score, headline: s.score ? `${n} ${n === 1 ? 'EGG' : 'EGGS'}: +${s.score}` : 'SCRAMBLED', detail: `${s.eggs} ${s.eggs === 1 ? 'egg' : 'eggs'}${s.golden ? `, ${s.golden} golden` : ''}${s.rotten ? `, ${s.rotten} rotten` : ''} in ${N.seconds} seconds.` });
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const steer = (e: React.PointerEvent) => {
    const r = fieldRef.current?.getBoundingClientRect();
    if (!r) return;
    nestX.current = Math.max(10, Math.min(90, ((e.clientX - r.left) / r.width) * 100));
  };
  const s = live.current;
  return (
    <>
      <GameHud ms={s.left} total={N.seconds * 1000} warnBelow={3000}><span>+{s.score}</span></GameHud>
      <div ref={fieldRef} data-testid="nest-board" className="arcade-board ev-grow nest-farm select-none touch-none"
        onPointerDown={e => { e.preventDefault(); (e.currentTarget as Element).setPointerCapture?.(e.pointerId); steer(e); }} onPointerMove={steer}
        role="application" aria-label="Egg Drop: drag left and right to move the nest">
        {eggs.current.map(e => (
          <span key={e.id} className="absolute text-2xl leading-none -translate-x-1/2" aria-hidden="true"
            style={{ left: `${e.x}%`, top: `${e.y}%`, filter: e.kind === 'golden' ? 'sepia(1) saturate(5) hue-rotate(5deg) drop-shadow(0 0 6px #ffd84d)' : undefined }}>{EGG_ICON[e.kind]}</span>
        ))}
        {pops.current.map(p => (
          <span key={`p${p.id}`} className={`absolute -translate-x-1/2 font-display text-lg ${p.text.startsWith('-') ? 'text-neon-red' : 'text-neon-yellow'}`} style={{ left: `${p.x}%`, top: `${60 + (p.id % 3) * 6}%` }} aria-hidden="true">{p.text}</span>
        ))}
        <span className="nest-coop" aria-hidden="true" />
        <span className="nest-grass" aria-hidden="true" />
        <div className="nest-basket" style={{ left: `${nestX.current}%` }} aria-hidden="true" />
      </div>
      <p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">DRAG ANYWHERE TO MOVE THE NEST</p>
    </>
  );
};

// LEAP: Road Hop. Hop across five lanes of traffic.
const LEAP_CARS = ['🚗', '🚕', '🚙', '🚌', '🚚'];
const leapLanes = () => Array.from({ length: M.leap.lanes }, (_, i) => {
  const dir = i % 2 === 0 ? -1 : 1;
  const speed = 20 + i * 4 + Math.random() * 6; // percent of the road per second
  const w = i === 3 ? 20 : 14;
  const offset = Math.random() * 50;
  return { dir, speed, w, icon: LEAP_CARS[i], cars: [offset, offset + 50] };
});
const Leap: React.FC<{ finish: Finish }> = ({ finish }) => {
  const P = M.leap;
  const [progress, setProgress] = useSaved('leap', { left: P.seconds * 1000, best: 0, splats: 0 });
  const live = useRef(progress);
  const lanes = useRef(leapLanes());
  const frog = useRef(0); // 0 is the curb, 1-5 the lanes, lanes + 1 the far side
  const splatUntil = useRef(0);
  const [, setFrame] = useState(0);
  const ended = useRef(false);
  const end = (home: boolean) => {
    if (ended.current) return;
    ended.current = true;
    const s = live.current;
    setProgress({ ...s });
    const pts = leapPrize(s.best, home);
    finish({ points: pts, headline: home ? `MADE IT ACROSS! +${pts}` : pts ? `${s.best} ${s.best === 1 ? 'LANE' : 'LANES'}: +${pts}` : 'STUCK ON THE CURB', detail: home ? `All ${P.lanes} lanes${s.splats ? ` after ${s.splats} ${s.splats === 1 ? 'splat' : 'splats'}` : ' without a scratch'}. Ribbit!` : `Your best was lane ${s.best} of ${P.lanes}.` });
  };
  useEffect(() => {
    let raf = 0, last = performance.now(), saveIn = 1000;
    const loop = (now: number) => {
      const dt = Math.min(50, now - last) / 1000; last = now;
      if (ended.current) return;
      const s = live.current;
      s.left = Math.max(0, s.left - dt * 1000); saveIn -= dt * 1000;
      for (const l of lanes.current) l.cars = l.cars.map(x => { let n = x + l.dir * l.speed * dt; if (n > 100) n -= 100 + l.w; if (n < -l.w) n += 100 + l.w; return n; });
      const f = frog.current;
      if (f >= 1 && f <= P.lanes && now > splatUntil.current) {
        const l = lanes.current[f - 1];
        if (l.cars.some(x => leapHit(x, l.w))) {
          frog.current = 0; splatUntil.current = now + 500; s.splats += 1;
          soundService.playInvalidWord(); buzz([60, 30, 60]);
        }
      }
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      setFrame(x => x + 1);
      if (s.left <= 0) { end(false); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hop = () => {
    if (ended.current || performance.now() < splatUntil.current) return;
    frog.current += 1; tick(); buzz(6);
    const s = live.current;
    if (frog.current <= P.lanes && frog.current > s.best) s.best = frog.current;
    if (frog.current > P.lanes) { s.best = P.lanes; soundService.playMilestone(); buzz([20, 40, 20]); end(true); }
  };
  const s = live.current;
  const splat = performance.now() < splatUntil.current;
  const rows = Array.from({ length: P.lanes + 2 }, (_, i) => P.lanes + 1 - i); // top (far side) to bottom (curb)
  return (
    <>
      <GameHud ms={s.left} total={P.seconds * 1000} warnBelow={4000}><span>Lane {s.best}/{P.lanes} · +{leapPrize(s.best, false)}</span></GameHud>
      {/* v8.14.0: asphalt lanes with lane lines, a grass verge to start from and the far side to reach; it fills the card. */}
      <div className="arcade-board ev-grow leap-road" data-testid="leap-board" aria-label={`Road Hop: you are ${frog.current === 0 ? 'on the curb' : `in lane ${frog.current} of ${P.lanes}`}`}>
        {rows.map(r => {
          const lane = r >= 1 && r <= P.lanes ? lanes.current[r - 1] : null;
          return (
            <div key={r} className={`leap-row ${r === P.lanes + 1 ? 'is-goal' : r === 0 ? 'is-curb' : 'is-lane'} ${lane && r < P.lanes ? 'has-line' : ''}`}>
              {r === P.lanes + 1 && <span className="absolute inset-0 grid place-items-center osd-text text-sm text-neon-green/80">🏁 THE OTHER SIDE</span>}
              {lane?.cars.map((x, k) => (
                <span key={k} className="absolute top-1/2 -translate-y-1/2 text-2xl leading-none text-center" style={{ left: `${x}%`, width: `${lane.w}%`, transform: `translateY(-50%) ${lane.dir > 0 ? 'scaleX(-1)' : ''}` }} aria-hidden="true">{lane.icon}</span>
              ))}
              {frog.current === r && (
                <span className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 text-2xl leading-none z-10" style={{ left: `${LEAP_FROG.x}%` }} aria-hidden="true">{splat ? '💥' : '🐸'}</span>
              )}
            </div>
          );
        })}
      </div>
<p className="osd-text text-base leading-none text-[#e8c98a]" data-testid="arcade-hint">HOP WHEN THE LANE ABOVE YOUR FROG IS CLEAR</p>
      <ArcadeButton kind="main" aria-label="Hop forward" className="w-full touch-none text-2xl" onPointerDown={e => { e.preventDefault(); hop(); }}>⬆ Hop</ArcadeButton>
    </>
  );
};

// MATH (v7.64.0): Mathletes. A 10-second quiz; tap the right answer of four.
const MathQuiz: React.FC<{ finish: Finish }> = ({ finish }) => {
  const Q = M.math;
  const [progress, setProgress] = useSaved<{ left: number; score: number; right: number; wrong: number; streak: number; best: number; problem: MathProblem }>(
    'math', () => ({ left: Q.seconds * 1000, score: 0, right: 0, wrong: 0, streak: 0, best: 0, problem: mathProblem(Math.random, false) }));
  const live = useRef(progress);
  const [flash, setFlash] = useState<{ ok: boolean; text: string; key: number } | null>(null);
  const [, setFrame] = useState(0);
  const ended = useRef(false);
  const end = () => {
    if (ended.current) return;
    ended.current = true;
    const s = live.current;
    setProgress({ ...s });
    finish({
      points: s.score,
      headline: s.right ? `${s.right} RIGHT: +${s.score}` : 'THE LIMIT DOES NOT EXIST',
      detail: s.right ? `${s.right} right${s.wrong ? `, ${s.wrong} wrong` : ''} in ${Q.seconds} seconds. Best streak: ${s.best} in a row.` : 'No right answers this time. Fetch is never going to happen.',
    });
  };
  useEffect(() => {
    let raf = 0, last = performance.now(), saveIn = 1000;
    const loop = (now: number) => {
      const dt = Math.min(50, now - last); last = now;
      if (ended.current) return;
      const s = live.current;
      s.left = Math.max(0, s.left - dt); saveIn -= dt;
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      setFrame(f => f + 1);
      if (s.left <= 0) { end(); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = (choice: number) => {
    if (ended.current) return;
    const s = live.current;
    if (choice === s.problem.answer) {
      s.streak += 1; s.right += 1; s.best = Math.max(s.best, s.streak);
      const pts = mathPoints(s.streak);
      s.score += pts;
      setFlash({ ok: true, text: `+${pts}${s.streak > 1 ? ` · ${s.streak} IN A ROW` : ''}`, key: Date.now() });
      tick(); buzz(8);
    } else {
      s.wrong += 1; s.streak = 0;
      setFlash({ ok: false, text: `${s.problem.a} ${s.problem.op} ${s.problem.b} = ${s.problem.answer}`, key: Date.now() });
      soundService.playInvalidWord(); buzz(40);
    }
    s.problem = mathProblem(Math.random, s.right >= Q.hardAfter);
    setProgress({ ...s });
  };
  const s = live.current;
  const p = s.problem;
  return (
    <>
      <GameHud ms={s.left} total={Q.seconds * 1000} warnBelow={3000}><span>+{s.score}</span></GameHud>
      {/* v8.14.0: the sum is chalk on a green chalkboard in a wooden frame. */}
      <div className="arcade-board ev-grow math-board" data-testid="math-board" aria-live="polite" aria-label={`${p.a} ${p.op === '+' ? 'plus' : 'minus'} ${p.b}`}>
        <span className="math-streak">{s.streak > 0 ? `🔥 ${s.streak} IN A ROW · NEXT +${mathPoints(s.streak + 1)}` : `NEXT +${mathPoints(1)}`}</span>
        <span className="math-sum">{p.a} {p.op === '-' ? '−' : '+'} {p.b} <em>= ?</em></span>
        <p key={flash?.key} className={`math-flash ${flash ? (flash.ok ? 'is-ok message-pop' : 'is-bad message-pop') : ''}`}>{flash ? (flash.ok ? `✔ ${flash.text}` : `✘ ${flash.text}`) : ' '}</p>
        <span className="math-tray" aria-hidden="true"><i /><i /></span>
      </div>
      <div className="grid grid-cols-2 gap-2 w-full">
        {p.choices.map(c => (
          <button key={`${p.a}${p.op}${p.b}-${c}`} type="button" data-testid="math-choice" onPointerDown={e => { e.preventDefault(); answer(c); }} onClick={e => { if (e.detail === 0) answer(c); }}
            aria-label={`Answer ${c}`}
            className="math-choice select-none touch-none">{c}</button>
        ))}
      </div>
    </>
  );
};

// SPIN (v7.74.0): 🎡 Spin & Solve, a Wheel of Fortune puzzle. The word and every spin are saved,
// so a quit can't reroll them. Only a solved puzzle pays; BANKRUPT wipes the pot.
type WheelState = { word: string; shown: string[]; pot: number; left: number; phase: 'spin' | 'spinning' | 'call' | 'vowel' | 'solve' | 'done';
  wedge: number; rot: number; guess: string[]; spins: number; result?: 'solved' | 'wrong' | 'time' };
const WHEEL_CONSONANTS = 'BCDFGHJKLMNPQRSTVWXYZ'.split('');
const VOWEL_KEYS = 'AEIOU'.split('');
const WEDGE_LABEL = (v: number) => (v === 0 ? 'BANKRUPT' : v < 0 ? 'FREE SPIN' : String(v));
const WEDGE_COLORS = ['#ff4d6d', '#ffb347', '#4dd2ff', '#7cff6b', '#111111', '#c77dff', '#ffe066', '#ff8fab', '#3dffa0', '#ffffff'];
const Wheel: React.FC<GameProps> = ({ finish }) => {
  const W = M.wheel;
  const [state, setState] = useSaved<WheelState>('wheel', () => ({
    word: BIG_ONE_WORDS[Math.floor(Math.random() * BIG_ONE_WORDS.length)], shown: [], pot: 0, left: W.seconds * 1000,
    phase: 'spin', wedge: -1, rot: 0, guess: [], spins: 0 }));
  const live = useRef<WheelState>(state.phase === 'spinning' ? { ...state, phase: 'call' } : state);
  const [flash, setFlash] = useState<string | null>(null);
  const [, setFrame] = useState(0);
  const save = () => setState({ ...live.current });
  const done = (result: 'solved' | 'wrong' | 'time') => {
    const s = live.current; if (s.phase === 'done') return;
    s.phase = 'done'; s.result = result; s.shown = [...new Set([...s.shown, ...s.word])]; save();
    const pts = result === 'solved' ? s.pot + W.solveBonus : 0;
    if (result === 'solved') { soundService.playMilestone(); buzz([20, 40, 20]); } else { soundService.playInvalidWord(); buzz(80); }
    finish({ points: pts,
      headline: result === 'solved' ? `SOLVED! +${pts}` : result === 'wrong' ? 'NOT THE PUZZLE' : "TIME'S UP",
      detail: result === 'solved' ? `${s.word}: your ${s.pot} pot plus ${W.solveBonus} for solving.` : `The puzzle was ${s.word}.${s.pot ? ` The ${s.pot} pot only pays when you solve.` : ''}` });
  };
  // The clock.
  useEffect(() => {
    let last = performance.now(), saveIn = 1000;
    const t = setInterval(() => {
      const s = live.current; if (s.phase === 'done') return;
      const now = performance.now(); s.left = Math.max(0, s.left - (now - last)); saveIn -= now - last; last = now;
      if (saveIn <= 0) { saveIn = 1000; save(); }
      if (s.left <= 0) done('time'); else setFrame(f => f + 1);
    }, 100);
    return () => clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const spin = () => {
    const s = live.current; if (s.phase !== 'spin') return;
    const i = Math.floor(Math.random() * W.wedges.length);
    const slice = 360 / W.wedges.length;
    // Land wedge i under the pointer at the top: a few full turns, then its middle at 0°.
    const target = s.rot - (s.rot % 360) + 360 * 4 + (360 - (i * slice + slice / 2));
    s.wedge = i; s.rot = target; s.phase = 'spinning'; s.spins += 1; save(); tick(); buzz(15);
    setTimeout(() => {
      const v = W.wedges[i];
      if (v === 0) { s.pot = 0; s.phase = 'spin'; setFlash('💸 BANKRUPT! Your pot is gone.'); soundService.playInvalidWord(); buzz(120); }
      else if (v < 0) { s.phase = 'spin'; setFlash('🎟️ FREE SPIN! Go again.'); soundService.playPowerUp(); }
      else { s.phase = 'call'; setFlash(`${v} a letter: pick a consonant`); }
      save();
    }, 1700);
  };
  const call = (c: string) => {
    const s = live.current; if (s.phase !== 'call' || s.shown.includes(c)) return;
    const pay = wheelLetterPay(s.word, c, W.wedges[s.wedge]);
    const n = [...s.word].filter(x => x === c).length;
    s.shown = [...s.shown, c]; s.pot += pay; s.phase = 'spin';
    setFlash(n ? `${n} ${c}${n > 1 ? "'s" : ''}! +${pay}` : `No ${c}'s. Spin again.`);
    if (n) { tick(); buzz(15); } else buzz(40);
    save();
    if (wheelSolved(s.word, s.shown)) done('solved');
  };
  const vowel = (v: string) => {
    const s = live.current; if (s.phase !== 'vowel' || s.shown.includes(v)) return;
    const n = [...s.word].filter(x => x === v).length;
    s.shown = [...s.shown, v]; s.pot -= W.vowelCost; s.phase = 'spin';
    setFlash(n ? `${n} ${v}${n > 1 ? "'s" : ''}! (-${W.vowelCost})` : `No ${v}'s. (-${W.vowelCost})`);
    save();
    if (wheelSolved(s.word, s.shown)) done('solved');
  };
  const typeGuess = (c: string) => {
    const s = live.current; if (s.phase !== 'solve') return;
    const blanks = wheelBoard(s.word, s.shown).filter(x => !x).length;
    if (s.guess.length >= blanks) return;
    s.guess = [...s.guess, c]; tick(); save();
    if (s.guess.length === blanks) {
      let k = 0;
      const attempt = wheelBoard(s.word, s.shown).map(x => x || s.guess[k++]).join('');
      done(attempt === s.word ? 'solved' : 'wrong');
    }
  };
  const s = live.current;
  const board = wheelBoard(s.word, s.shown);
  let gi = 0;
  const shownBoard = board.map(x => x || (s.phase === 'solve' ? s.guess[gi++] ?? '' : ''));
  const slice = 360 / W.wedges.length;
  return (
    <>
      <GameHud ms={s.left} total={W.seconds * 1000} warnBelow={10000}><span>POT {s.pot}</span></GameHud>
      {/* v8.14.0: a game-show stage: the puzzle board in a brass frame and a bigger wheel under a spotlight. */}
      <div className="arcade-board ev-grow wheel-stage">
      <div className="wheel-puzzle" data-testid="wheel-board" aria-label={`Puzzle: ${board.map(x => x || 'blank').join(' ')}`}>
        {shownBoard.map((x, i) => (
          <span key={i} className={`w-9 h-11 rounded grid place-items-center font-tile font-extrabold text-2xl ${board[i] ? 'bg-white text-crt-900' : x ? 'bg-neon-yellow text-crt-900' : 'bg-[#1d4a3e] ring-1 ring-[#d8b26a]/60'}`}>{x}</span>
        ))}
      </div>
      <div className="relative wheel-disc" aria-hidden="true">
        <span className="absolute left-1/2 -translate-x-1/2 -top-2 z-10 text-2xl leading-none">🔻</span>
        <div className="w-full h-full rounded-full ring-4 ring-[#c99a5a] shadow-[0_8px_18px_rgba(0,0,0,0.55)] relative overflow-hidden"
          style={{ transform: `rotate(${s.rot}deg)`, transition: s.phase === 'spinning' ? 'transform 1.6s cubic-bezier(0.15, 0.85, 0.25, 1)' : 'none',
            background: `conic-gradient(${W.wedges.map((_, i) => `${WEDGE_COLORS[i % WEDGE_COLORS.length]} ${i * slice}deg ${(i + 1) * slice}deg`).join(', ')})` }}>
          {W.wedges.map((v, i) => (
            <span key={i} className={`absolute left-1/2 top-1/2 font-display leading-none ${v === 0 ? 'text-white text-[8px]' : v < 0 ? 'text-crt-900 text-[8px]' : 'text-crt-900 text-[11px]'}`}
              style={{ transform: `translate(-50%, -50%) rotate(${i * slice + slice / 2}deg) translateY(-56px)` }}>{WEDGE_LABEL(v)}</span>
          ))}
        </div>
      </div>
      </div>
      <p className="osd-text text-lg text-[#e8c98a] min-h-[1.5rem]" data-testid="arcade-hint" aria-live="polite">
        {flash ?? (s.phase === 'spin' ? 'TAP SPIN, THEN PICK A CONSONANT' : '')}
      </p>
      {s.phase === 'call' && (
        <div className="grid grid-cols-7 gap-1 w-full" data-testid="wheel-consonants">
          {WHEEL_CONSONANTS.map(c => <button key={c} type="button" disabled={s.shown.includes(c)} onClick={() => call(c)}
            className="rounded-md py-1.5 font-tile font-extrabold text-lg bg-[#f6e7c1] text-crt-900 disabled:opacity-25 active:scale-95">{c}</button>)}
        </div>
      )}
      {s.phase === 'vowel' && (
        <div className="grid grid-cols-5 gap-1 w-full">
          {VOWEL_KEYS.map(c => <button key={c} type="button" disabled={s.shown.includes(c)} onClick={() => vowel(c)}
            className="rounded-md py-2 font-tile font-extrabold text-xl bg-[#d8b26a]/20 ring-1 ring-[#d8b26a] text-white disabled:opacity-25 active:scale-95">{c}</button>)}
        </div>
      )}
      {s.phase === 'solve' && (
        <>
          <p className="text-slate-200 text-sm">Type the missing letters, left to right.</p>
          <div className="grid grid-cols-7 gap-1 w-full" data-testid="wheel-solve-keys">
            {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => <button key={c} type="button" onClick={() => typeGuess(c)}
              className="rounded-md py-1.5 font-tile font-extrabold text-lg bg-[#f6e7c1] text-crt-900 active:scale-95">{c}</button>)}
          </div>
          <ArcadeButton color="slate" variant="outline" className="w-full" onClick={() => { s.guess = s.guess.slice(0, -1); save(); }}>⌫ Back</ArcadeButton>
        </>
      )}
      {(s.phase === 'spin' || s.phase === 'spinning') && (
        <div className="grid grid-cols-3 gap-2 w-full">
          <ArcadeButton color="yellow" onClick={spin} disabled={s.phase !== 'spin'}>🎡 Spin</ArcadeButton>
          <ArcadeButton kind="quiet" onClick={() => { s.phase = 'vowel'; save(); }} disabled={s.phase !== 'spin' || s.pot < W.vowelCost || VOWEL_KEYS.every(v => s.shown.includes(v))}>Vowel -{W.vowelCost}</ArcadeButton>
          <ArcadeButton color="green" variant="outline" onClick={() => { s.phase = 'solve'; s.guess = []; save(); }} disabled={s.phase !== 'spin'}>Solve</ArcadeButton>
        </div>
      )}
    </>
  );
};

// 20,000 (v7.76.0): 🔺 Winner's Circle, the $25,000 Pyramid. Three clues, one shared clock. Each
// answer is hidden in an 8-tile board (its letters plus extras, never dealt in order). The clues and
// boards are dealt once and saved with progress, so a quit can't redeal them.
type WinnersClue = { word: string; clue: string; letters: string[] };
type WinnersState = { clues: WinnersClue[]; idx: number; solved: boolean[]; left: number; over: boolean };
export const dealWinners = (rand: () => number = Math.random): WinnersClue[] => {
  const W = GATES.winners;
  const pool = [...WINNERS_CIRCLE_CLUES];
  const picked: (readonly [string, string])[] = [];
  while (picked.length < W.rungs.length && pool.length) picked.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return picked.map(([word, clue]) => {
    let letters: string[] = [];
    for (let k = 0; k < 20; k++) {
      const extras = Array.from({ length: W.extraTiles }, () => BAG[Math.floor(rand() * BAG.length)]);
      letters = [...word, ...extras];
      for (let i = letters.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [letters[i], letters[j]] = [letters[j], letters[i]]; }
      if (!letters.join('').includes(word)) break;
    }
    return { word, clue, letters };
  });
};
const Winners: React.FC<GameProps> = ({ finish }) => {
  const W = GATES.winners;
  const [state, setState] = useSaved<WinnersState>('winners', () => ({ clues: dealWinners(), idx: 0, solved: [], left: W.seconds * 1000, over: false }));
  const live = useRef<WinnersState>(state);
  const [flash, setFlash] = useState<string | null>(null);
  const [, setFrame] = useState(0);
  const save = () => setState({ ...live.current });
  const total = (s: WinnersState) => s.solved.reduce((t, ok, i) => t + (ok ? W.rungs[i] : 0), 0) + (s.solved.length === W.rungs.length && s.solved.every(Boolean) ? W.sweep : 0);
  const end = () => {
    const s = live.current; if (s.over) return;
    s.over = true; save();
    const pts = total(s);
    const sweep = s.solved.length === W.rungs.length && s.solved.every(Boolean);
    const right = s.solved.filter(Boolean).length;
    if (pts) soundService.playMilestone(); else soundService.playInvalidWord();
    finish({ points: pts, headline: sweep ? `TOP OF THE PYRAMID! +${pts.toLocaleString()}` : pts ? `${right} OF ${W.rungs.length}: +${pts.toLocaleString()}` : "TIME'S UP",
      detail: `The answers: ${s.clues.map((c, i) => `${c.word}${s.solved[i] ? ' ✔' : ''}`).join(', ')}.${sweep ? ` All three: +${W.sweep} more.` : ''}` });
  };
  useEffect(() => {
    let last = performance.now(), saveIn = 1000;
    const t = setInterval(() => {
      const s = live.current; if (s.over) return;
      const now = performance.now(); s.left = Math.max(0, s.left - (now - last)); saveIn -= now - last; last = now;
      if (saveIn <= 0) { saveIn = 1000; save(); }
      if (s.left <= 0) end(); else setFrame(f => f + 1);
    }, 100);
    return () => clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const next = (ok: boolean) => {
    const s = live.current;
    s.solved = [...s.solved, ok]; s.idx += 1; save();
    if (s.idx >= s.clues.length) end();
  };
  const submit = (word: string) => {
    const s = live.current; if (s.over) return;
    const c = s.clues[s.idx];
    if (word === c.word) { tick(); buzz([15, 30, 15]); setFlash(`✔ ${word}! +${W.rungs[s.idx]}`); next(true); }
    else { buzz(40); setFlash(`${word}? Not it. Read the clue again.`); }
  };
  const s = live.current;
  const c = s.clues[Math.min(s.idx, s.clues.length - 1)];
  const tiles = React.useMemo(() => gateTiles(c.letters), [s.idx]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <GameHud ms={s.left} total={W.seconds * 1000} warnBelow={10000}><span>+{total(s)}</span></GameHud>
      <div className="flex flex-col items-center gap-1 w-full" data-testid="winners-pyramid" aria-label={`Clue ${Math.min(s.idx + 1, W.rungs.length)} of ${W.rungs.length}`}>
        {[...W.rungs.keys()].reverse().map(i => (
          <div key={i} style={{ width: `${45 + (W.rungs.length - 1 - i) * 18}%` }}
            className={`wc-rung rounded-md py-1 text-center font-display text-sm ${s.solved[i] === true ? 'bg-neon-green text-crt-900' : s.solved[i] === false ? 'bg-crt-950 text-slate-500 ring-1 ring-white/10 line-through' : i === s.idx ? 'bg-neon-yellow text-crt-900 animate-pulse' : 'bg-crt-950 text-slate-400 ring-1 ring-white/15'}`}>
            {i === W.rungs.length - 1 ? '🔺 ' : ''}+{W.rungs[i]}
          </div>
        ))}
      </div>
      {!s.over && (
        <>
          <div className="w-full rounded-lg parchment-panel px-3 py-2" data-testid="winners-clue">
            <p className="osd-text text-base text-[#e8c98a] leading-none">CLUE {s.idx + 1} OF {W.rungs.length} · {c.word.length} LETTERS</p>
            <p className="text-white text-base leading-snug">{c.clue}</p>
          </div>
          <WordPad tiles={tiles} flash={flash} onSubmit={submit} />
          <ArcadeButton color="slate" variant="text" onClick={() => { setFlash(`Passed. It was ${c.word}.`); buzz(30); next(false); }}>Pass (gives up this clue's prize)</ArcadeButton>
        </>
      )}
    </>
  );
};

// --- 🤠 The Magnificent Seven: Defend the Village (v8.11.0) ---------------------------------------
// Level 7's event. A fresh 10-tile hand (plain Math.random, like the Bonus Stage, so the Daily's deal is
// untouched), 45 seconds on its own clock. Each real word knocks out a bandit a letter, double for 7+.
const Village: React.FC<GameProps> = ({ finish }) => {
  const S = MAGNIFICENT_SEVEN;
  const [progress, setProgress] = useSaved('village', { left: S.seconds * 1000, downed: 0, words: [] as { word: string; hits: number }[] });
  // The hand is saved too, so a quit and resume can't deal a better one.
  const [letters, setLetters] = useSaved<string[]>('villageHand', () => stageHand(S.handSize).map(t => t.letter));
  const tiles = React.useMemo(() => gateTiles(letters), [letters]);
  const [flash, setFlash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const state = useRef(progress);
  const ended = useRef(false);
  const [, setTick] = useState(0);
  const end = () => {
    if (ended.current) return;
    ended.current = true;
    const s = state.current; setProgress({ ...s });
    const pay = villagePay(s.downed);
    const list = s.words.length ? ` ${s.words.map(w => `${w.word} ${w.hits}`).join(', ')}.` : '';
    finish(pay.cleared
      ? { points: pay.points, seconds: pay.seconds, headline: `VILLAGE SAVED! +${pay.points.toLocaleString()}`,
          detail: `All ${S.bandits} bandits ran for the hills: ${S.bandits} x ${S.perBandit}, + ${S.fiestaPoints} for the fiesta.${list}` }
      : { points: pay.points, headline: pay.points ? `${pay.bandits} BANDITS DOWN: +${pay.points.toLocaleString()}` : 'THE BANDITS RODE OFF',
          detail: pay.bandits ? `You knocked out ${pay.bandits} of ${S.bandits} bandits, +${S.perBandit} each. Drive off all ${S.bandits} for the fiesta: +${S.fiestaPoints} and +${S.fiestaSeconds} sec.${list}` : 'No bandits down this time. The village will remember the effort.' });
  };
  useEffect(() => {
    let last = performance.now(), saveIn = 1000;
    const timer = setInterval(() => {
      const now = performance.now(), s = state.current;
      if (ended.current) return;
      s.left = Math.max(0, s.left - (now - last)); saveIn -= now - last; last = now;
      setTick(t => t + 1);
      if (saveIn <= 0) { saveIn = 1000; setProgress({ ...s }); }
      if (s.left <= 0) end();
    }, 100);
    return () => clearInterval(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (word: string) => {
    if (busy || ended.current || word.length < 3) return;
    if (state.current.words.some(w => w.word === word)) { setFlash(`${word}: already fired`); buzz(40); return; }
    setBusy(true);
    const ok = await dictionaryService.isValidWord(word.toLowerCase());
    setBusy(false);
    if (ended.current) return;
    if (!ok) { setFlash(`${word}? Missed!`); buzz(60); return; }
    const s = state.current;
    const hits = Math.min(villageHits(word), S.bandits - s.downed);
    s.downed += hits;
    s.words = [...s.words, { word, hits }];
    setProgress({ ...s });
    setFlash(word.length >= S.volleyLetters ? `💥 VOLLEY! ${word} downs ${hits}` : `🔫 ${word} downs ${hits}`);
    soundService.playPunch(); buzz(15);
    // Fired tiles are replaced, a vowel by a vowel and a consonant by a consonant.
    const left = [...letters];
    for (const ch of word) { const i = left.indexOf(ch); if (i >= 0) left[i] = stageTile('AEIOU'.includes(ch)).letter; }
    setLetters(left);
    if (s.downed >= S.bandits) end();
  };
  const s = state.current;
  return (
    <>
      <GameHud ms={s.left} total={S.seconds * 1000} warnBelow={10000}><span data-testid="village-left">{S.bandits - s.downed} LEFT</span></GameHud>
      <div className="village-gang w-full grid grid-cols-10 gap-0.5 rounded-lg bg-[#24160b] ring-1 ring-[#d8b26a]/50 p-1.5" aria-label={`${S.bandits - s.downed} of ${S.bandits} bandits left`} data-testid="village-gang">
        {Array.from({ length: S.bandits }, (_, i) => (
          <span key={i} aria-hidden="true" className={`village-bandit text-center text-lg leading-tight ${i < s.downed ? 'is-down' : ''}`}>{i < s.downed ? '💨' : '🏇'}</span>
        ))}
      </div>
      <p className="osd-text text-sm text-slate-300 leading-tight">+{S.perBandit} A BANDIT · {S.volleyLetters}+ LETTERS COUNT DOUBLE</p>
      <WordPad tiles={tiles} busy={busy} flash={flash} disabled={ended.current} onSubmit={submit} />
    </>
  );
};

const GAMES: Record<MiniGameId, React.FC<GameProps>> = { pong: Pong, mole: Mole, claw: Claw, darts: Darts, goal: Goal, dice: Dice, bowl: Bowl, golf: Golf, hoops: Hoops, password: Password, bonusStage: BonusStage,
  ringToss: RingToss, riff: Riff, striker: Striker, pitStop: PitStop, coaster: Coaster, seal: Seal, monte: Monte,
  lure: Lure, dial: Dial, wire: Wire, nest: Nest, leap: Leap, math: MathQuiz, wheel: Wheel,
  ladder: Ladder, bigOne: BigOne, winners: Winners, village: Village };

/** The arcade card: intro (Play or Skip), the game, then the result. */
const MiniGameCard: React.FC<{
  id: MiniGameId; title: string; word?: string; firstFind?: boolean;
  /** The pop-up's data (a gate's score, the password). */
  extra?: Record<string, any>; gameState?: GameState;
  saved?: Record<string, unknown>; onSave?: (key: string, value: unknown) => void;
  onDone: (r: MiniGameResult | null) => void;
}> = ({ id, title, word, firstFind, extra, gameState, saved, onSave, onDone }) => {
  const info = MINI_GAMES[id];
  const Game = GAMES[id];
  return (
    <Save.Provider value={{ saved, save: onSave }}>
      <MiniGameFrame info={info} title={title} word={word} firstFind={firstFind} extra={extra} gameState={gameState} Game={Game} onDone={onDone} />
    </Save.Provider>
  );
};

const MiniGameFrame: React.FC<{ info: typeof MINI_GAMES[MiniGameId]; title: string; word?: string; firstFind?: boolean; extra?: Record<string, any>; gameState?: GameState; Game?: React.FC<GameProps>; onDone: (r: MiniGameResult | null) => void }> = ({ info, title, word, firstFind, extra, gameState, Game, onDone }) => {
  const gate = typeof extra?.gate === 'number' ? extra.gate as number : null;
  /** v8.11.0: a level event (the Magnificent Seven), not an arcade secret. */
  const event = !!extra?.event;
  const [phase, setPhase] = useSaved<'intro' | 'play' | 'done'>('phase', 'intro');
  const [result, setResult] = useSaved<MiniGameResult | null>('result', null);
  if (!info || !Game) return null;
  // v7.106.0 (the owner's design): arcade games and score gates sit in the event-card frame. The intro shows the game
  // in the art window and its rules on parchment; the game is the centrepiece while you play; the result gets a plaque.
  return (
    <EventFrame theme={gate || event ? 'gold' : 'teal'} label={info.name}
      kicker={gate ? `🚪 The ${gate.toLocaleString()} gate` : event ? `🤠 Level ${MAGNIFICENT_SEVEN.level} event` : '🕹️ Arcade bonus'}
      title={<><span aria-hidden="true">{info.icon} </span>{info.name}</>}>
        {phase === 'intro' && (
          <>
            {gate && <p className="text-slate-100 text-base">You crossed <strong className="text-neon-yellow">{gate.toLocaleString()}</strong> points!</p>}
            {word && event && <p className="text-slate-100 text-base" data-testid="village-call"><strong className="text-white tracking-widest">{word}</strong>: {word.length} letters on level {MAGNIFICENT_SEVEN.level}. The village sent for seven guns, and they rode in!</p>}
            {word && !event && <p className="text-slate-100 text-base">You spelled <strong className="text-white tracking-widest">{word}</strong>! {firstFind && <span className="osd-text text-sm bg-neon-pink text-white px-1.5 py-0.5 rounded">NEW SECRET</span>}</p>}
            {!gate && !event && title && <p className="osd-text text-base text-slate-300 leading-none">{title}</p>}
            <div className={`ev-art mg-intro-art ev-scene-${gate || event ? 'gold' : 'teal'}${event ? ' mg-event-art' : ''}`}><HeroArt emoji={info.icon} /></div>
            <div className="ev-body parchment-panel">
              {info.flavor && <p className={`pc-flavor text-[1rem] mb-2${event ? ' mg-event-flavor' : ''}`}>{info.flavor}</p>}
              <p>{info.rules}</p>
              <p className="mt-2 font-display text-[1rem]"><strong>{info.prize}</strong></p>
            </div>
            <ArcadeButton color="yellow" size="lg" className="w-full" onClick={() => { soundService.playPowerUp(); setPhase('play'); }}>▶ Play</ArcadeButton>
            <ArcadeButton color="slate" variant="text" className="mx-auto" onClick={() => { soundService.playUIClick(); onDone(null); }}>Skip</ArcadeButton>
          </>
        )}
        {phase === 'play' && (
          // The usual result card shows the payout, so the game hands its result straight on.
          <Game finish={r => { setResult(r); setPhase('done'); onDone(r); }} extra={extra} gameState={gameState} />
        )}
        {phase === 'done' && result && (
          <>
            <div className={`ev-art ev-scene-${result.points ? 'green' : 'arcane'}`}>
              <HeroArt emoji={info.icon} />
              <div className="ev-stat" aria-live="polite"><b>{result.headline}</b></div>
            </div>
            <div className="ev-body parchment-panel"><p>{result.detail}</p></div>
            <ArcadeButton color={result.points ? 'green' : 'slate'} size="lg" className="w-full" onClick={() => onDone(result)}>{result.points ? `Take the ${result.points}${result.seconds ? ` + ${result.seconds} sec` : ''}` : 'Continue'}</ArcadeButton>
          </>
        )}
    </EventFrame>
  );
};

export default MiniGameCard;
