/**
 * v8.12.0: the "juice" kit, small bursts of feedback for a hit, a catch or a win:
 *   burst(at)        sparks fly out from a point,
 *   popNumber(at, t) a number (+50, −50) jumps up and fades,
 *   shake(strength)  the board jolts (reuses the boss-fight shake),
 *   haptic(pattern)  a buzz on phones that support it (off with the sound).
 * Everything is drawn in one fixed layer above the app and cleans itself up. With reduced motion,
 * bursts and shakes are skipped and numbers only fade. Nothing here blocks taps.
 */
import { soundService } from './soundService';

export type JuiceTone = 'good' | 'bad' | 'gold' | 'info';
export type JuiceAt = Element | { x: number; y: number };

export const TONE_COLORS: Record<JuiceTone, string[]> = {
  good: ['#8fe39a', '#c8f5c8', '#ffe2a0'],
  bad: ['#ff8a80', '#e0545e', '#ffb199'],
  gold: ['#ffe7a3', '#e6b54c', '#fff6d8'],
  info: ['#bfeefa', '#e8c98a', '#ffffff'],
};

const reduced = () => {
  try { return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** Where a burst starts: the middle of an element, or a point in screen pixels. */
export const pointOf = (at: JuiceAt): { x: number; y: number } => {
  if ('getBoundingClientRect' in at) {
    const r = at.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return at;
};

/** Evenly spread directions with a little wobble, so a burst looks round but never identical. */
export const sparkVectors = (count: number, spread: number, rand: () => number = Math.random) =>
  Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.6;
    const d = spread * (0.55 + rand() * 0.45);
    return { dx: Math.cos(a) * d, dy: Math.sin(a) * d - spread * 0.25 };
  });

let layer: HTMLDivElement | null = null;
const getLayer = () => {
  if (typeof document === 'undefined') return null;
  if (layer && document.body.contains(layer)) return layer;
  layer = document.createElement('div');
  layer.className = 'juice-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.testid = 'juice-layer';
  document.body.appendChild(layer);
  return layer;
};

const animate = (el: HTMLElement, frames: Keyframe[], ms: number) => {
  const done = () => el.remove();
  if (typeof el.animate === 'function') {
    const a = el.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    a.onfinish = done;
    // Safety net: some browsers drop onfinish when the tab is hidden.
    setTimeout(done, ms + 200);
  } else {
    setTimeout(done, ms);
  }
};

/** Sparks fly out from a point. */
export const burst = (at: JuiceAt, opts: { tone?: JuiceTone; count?: number; spread?: number } = {}) => {
  if (reduced()) return 0;
  const root = getLayer();
  if (!root) return 0;
  const { x, y } = pointOf(at);
  const colors = TONE_COLORS[opts.tone ?? 'gold'];
  const vectors = sparkVectors(opts.count ?? 10, opts.spread ?? 46);
  vectors.forEach(({ dx, dy }, i) => {
    const s = document.createElement('span');
    s.className = 'juice-spark';
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.background = colors[i % colors.length];
    root.appendChild(s);
    animate(s, [
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.3)`, opacity: 0 },
    ], 520 + (i % 3) * 60);
  });
  return vectors.length;
};

/** A number (or a short word) jumps up from a point and fades. */
export const popNumber = (at: JuiceAt, text: string, tone: JuiceTone = 'gold') => {
  const root = getLayer();
  if (!root) return null;
  const { x, y } = pointOf(at);
  const el = document.createElement('span');
  el.className = `juice-pop juice-${tone}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  root.appendChild(el);
  animate(el, reduced()
    ? [{ opacity: 1, transform: 'translate(-50%,-50%)' }, { opacity: 0, transform: 'translate(-50%,-50%)' }]
    : [
      { opacity: 0, transform: 'translate(-50%,-30%) scale(.6)' },
      { opacity: 1, transform: 'translate(-50%,-90%) scale(1.15)', offset: 0.25 },
      { opacity: 1, transform: 'translate(-50%,-120%) scale(1)', offset: 0.6 },
      { opacity: 0, transform: 'translate(-50%,-170%) scale(.95)' },
    ], 800);
  return el;
};

/** The board jolts. 'big' for a jackpot or a bust. */
export const shake = (strength: 'small' | 'big' = 'small') => {
  if (reduced() || typeof document === 'undefined') return;
  const el = document.getElementById('main-container');
  if (!el) return;
  const cls = strength === 'big' ? 'boss-shake-big' : 'boss-shake';
  el.classList.remove('boss-shake', 'boss-shake-big');
  void el.offsetWidth; // restart the animation
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 500);
};

export const haptic = (pattern: number | number[]) => soundService.haptic(pattern);

/** The usual combo for a hit: a number, sparks and a tap of vibration. */
export const hit = (at: JuiceAt, text: string, tone: JuiceTone = 'good') => {
  popNumber(at, text, tone);
  burst(at, { tone, count: tone === 'bad' ? 6 : 10 });
  haptic(tone === 'bad' ? [40, 30, 40] : 15);
  if (tone === 'bad') shake('small');
};


/**
 * v8.16.0: what the word on the stage does when it's submitted. The stage clears in the same moment,
 * so the word's tiles are copied into the juice layer at their spot and animated there:
 *   'valid':   the tiles lift off and fade one after another, with sparks (a bigger burst for a long word
 *              or one that fills a meter);
 *   'invalid': the tiles shake, go red and drop away. No board shake (that stays for bosses and big losses).
 * Returns how many tiles it copied. Reduced motion: nothing moves (the sounds and the score pop still say it).
 */
/** v8.16.0: wordFx draws inside the board (under any pop-up the word opens), not in the top juice layer. */
const boardLayer = () => {
  // The app frame holds the board and its pop-ups (z-50), so a layer at z-30 inside it sits under every pop-up.
  const host = (document.querySelector('[data-app-frame]') as HTMLElement | null) ?? document.body;
  let el = host.querySelector(':scope > .juice-board') as HTMLDivElement | null;
  if (!el) {
    el = document.createElement('div');
    el.className = 'juice-board';
    el.setAttribute('aria-hidden', 'true');
    host.appendChild(el);
  }
  const r = host === document.body ? { left: 0, top: 0 } : host.getBoundingClientRect();
  return { el, dx: -r.left + (host.scrollLeft ?? 0), dy: -r.top + (host.scrollTop ?? 0) };
};

export const wordFx = (kind: 'valid' | 'invalid', opts: { big?: boolean } = {}) => {
  if (reduced() || typeof document === 'undefined') return 0;
  const stage = document.querySelector('[data-testid="word-stage"]');
  if (!stage) return 0;
  const { el: root, dx, dy } = boardLayer();
  const tiles = Array.from(stage.querySelectorAll('.stage-tile')) as HTMLElement[];
  tiles.forEach((t, i) => {
    const r = t.getBoundingClientRect();
    const ghost = t.cloneNode(true) as HTMLElement;
    ghost.classList.remove('tile-land');
    ghost.classList.add('juice-ghost', kind === 'valid' ? 'juice-ghost-good' : 'juice-ghost-bad');
    ghost.removeAttribute('data-testid');
    ghost.querySelectorAll('[data-testid]').forEach(el => el.removeAttribute('data-testid'));
    Object.assign(ghost.style, { left: `${r.left + dx}px`, top: `${r.top + dy}px`, width: `${r.width}px`, height: `${r.height}px` });
    root.appendChild(ghost);
    if (kind === 'valid') {
      const delay = i * 45;
      setTimeout(() => animate(ghost, [
        { transform: 'translateY(0) scale(1)', opacity: 1 },
        { transform: 'translateY(-10px) scale(1.08)', opacity: 1, offset: 0.3 },
        { transform: 'translateY(-46px) scale(.8)', opacity: 0 },
      ], 520), delay);
      setTimeout(() => ghost.remove(), delay + 900);
    } else {
      animate(ghost, [
        { transform: 'translateX(0)', opacity: 1 },
        { transform: 'translateX(-7px)', opacity: 1, offset: 0.12 },
        { transform: 'translateX(7px)', opacity: 1, offset: 0.26 },
        { transform: 'translateX(-5px)', opacity: 1, offset: 0.4 },
        { transform: 'translateX(4px)', opacity: 1, offset: 0.54 },
        { transform: 'translateX(0) translateY(0)', opacity: 1, offset: 0.68 },
        { transform: 'translateY(26px) rotate(4deg)', opacity: 0 },
      ], 620);
    }
  });
  if (kind === 'valid') {
    const at = stage.getBoundingClientRect();
    const x = at.left + at.width / 2 + dx, y = at.top + at.height / 2 + dy;
    const colors = TONE_COLORS.gold;
    sparkVectors(opts.big ? 22 : 10, opts.big ? 90 : 56).forEach(({ dx: sx, dy: sy }, i) => {
      const s = document.createElement('span');
      s.className = 'juice-spark';
      Object.assign(s.style, { left: `${x}px`, top: `${y}px`, background: colors[i % colors.length] });
      root.appendChild(s);
      animate(s, [
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${sx}px), calc(-50% + ${sy}px)) scale(.3)`, opacity: 0 },
      ], 520 + (i % 3) * 60);
    });
  }
  return tiles.length;
};

export const juice = { burst, popNumber, shake, haptic, hit, wordFx };
export default juice;
