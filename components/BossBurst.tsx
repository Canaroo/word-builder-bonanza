// v8.2.0 (the owner's ask: a boss fight should feel like a fight). Each fight word flashes a comic-book burst over
// the board for about 0.8 sec: an original jagged starburst with halftone dots and speed lines. A hit says POW!,
// BAM!, WHAM!... with the count; a dodge is a smaller gray MISS! with a whoosh and the reason; the winning hit is a
// big K.O.!. It never blocks taps or pauses the clock. A hit shakes the board (not under reduced motion).
import React, { useEffect, useRef, useState } from 'react';
import type { GameState } from '../types';
import { soundService } from '../services/soundService';

export const BOSS_BURST_MS = 800;
/** A burst older than this (a resumed run) doesn't replay. */
const FRESH_MS = 1500;

type Fx = NonNullable<GameState['bossFx']>;

/** The jagged starburst outline: alternating long and short points around a circle (0-100 box). */
export const burstPoints = (points: number, outer = 48, inner = 34, wobble = 0.12): string =>
  Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = (i % 2 === 0 ? outer : inner) * (1 - wobble / 2 + ((i * 37) % 10) / 10 * wobble);
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');

const SHAPES = { hit: burstPoints(12), ko: burstPoints(16, 49, 30, 0.2), miss: burstPoints(9, 46, 38, 0.05) };

export const BossBurst: React.FC<{ fx?: Fx | null }> = ({ fx }) => {
  const [shown, setShown] = useState<Fx | null>(null);
  const last = useRef<number>(0);
  useEffect(() => {
    if (!fx || fx.at === last.current) return;
    last.current = fx.at;
    if (Date.now() - fx.at > FRESH_MS) return;
    setShown(fx);
    if (fx.kind === 'miss') soundService.playWhoosh?.(); else soundService.playPunch?.(fx.kind === 'ko');
    soundService.haptic?.(fx.kind === 'ko' ? [30, 40, 60] : fx.kind === 'hit' ? 30 : 0);
    const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const board = document.getElementById('main-container');
    if (board && fx.kind !== 'miss' && !reduced) {
      const cls = fx.kind === 'ko' ? 'boss-shake-big' : 'boss-shake';
      board.classList.remove('boss-shake', 'boss-shake-big'); void board.offsetWidth; board.classList.add(cls);
      setTimeout(() => board.classList.remove(cls), 500);
    }
    const t = setTimeout(() => setShown(s => (s?.at === fx.at ? null : s)), fx.kind === 'ko' ? BOSS_BURST_MS + 300 : BOSS_BURST_MS);
    return () => clearTimeout(t);
  }, [fx]);
  if (!shown) return null;
  return (
    <div className={`boss-burst boss-burst-${shown.kind}`} key={shown.at} aria-live="polite" data-testid="boss-burst" data-kind={shown.kind}>
      <div className="boss-burst-lines" aria-hidden="true" />
      <div className="boss-burst-pop">
        <svg viewBox="0 0 100 100" className="boss-burst-shape" aria-hidden="true">
          <defs>
            <pattern id={`dots-${shown.kind}`} width="4" height="4" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.9" className="boss-burst-dot" />
            </pattern>
          </defs>
          <polygon points={SHAPES[shown.kind]} className="boss-burst-fill" />
          <polygon points={SHAPES[shown.kind]} fill={`url(#dots-${shown.kind})`} />
          <polygon points={SHAPES[shown.kind]} className="boss-burst-edge" />
        </svg>
        <div className="boss-burst-text">
          <div className="boss-burst-word" data-testid="boss-burst-word">{shown.word}</div>
          <div className="boss-burst-line">{shown.line.charAt(0).toUpperCase() + shown.line.slice(1)}</div>
        </div>
      </div>
    </div>
  );
};

export default BossBurst;
