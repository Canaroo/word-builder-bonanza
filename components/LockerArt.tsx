// Locker art (v7.110.0, the owner's design; mockup: the "Word Nerd Locker" artifact). Flair are die-cut
// stickers (easy: matte vinyl, mid: glossy, hard: holo foil); Boss Bling are retro pinback buttons with
// the villain's icon, "I BEAT" and their name, a rim metal by tier (bronze early, silver mid, gold late).
// All SVG, so they stay sharp at every size; ids come from useId so many can share a page.
import React, { useId } from 'react';
import type { Flair, FlairShape } from '../data/flair';
import type { Boss } from '../data/bosses';
import { BOSSES } from '../data/bosses';
import type { BlingFacts } from '../services/flair';

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const EMOJI_FONT = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";

const star = (n: number, R: number, r: number) => Array.from({ length: n * 2 }, (_, i) => {
  const a = Math.PI * i / n - Math.PI / 2, rr = i % 2 ? r : R;
  return `${i ? 'L' : 'M'}${(60 + rr * Math.cos(a)).toFixed(1)} ${(60 + rr * Math.sin(a)).toFixed(1)}`;
}).join('') + 'Z';
const poly = (n: number, R: number, rot: number) => Array.from({ length: n }, (_, i) => {
  const a = 2 * Math.PI * i / n + rot;
  return `${i ? 'L' : 'M'}${(60 + R * Math.cos(a)).toFixed(1)} ${(60 + R * Math.sin(a)).toFixed(1)}`;
}).join('') + 'Z';

export const STICKER_SHAPES: Record<FlairShape, string> = {
  circle: 'M60 6a54 54 0 1 0 .01 0Z',
  burst: star(12, 56, 44),
  shield: 'M60 6 L108 20 V58 C108 86 86 104 60 114 C34 104 12 86 12 58 V20 Z',
  hex: poly(6, 55, Math.PI / 6),
  heart: 'M60 110 C20 82 6 60 6 38 C6 20 20 8 36 8 C48 8 56 15 60 24 C64 15 72 8 84 8 C100 8 114 20 114 38 C114 60 100 82 60 110Z',
  ticket: 'M14 18 H106 a8 8 0 0 0 8 8 V48 a12 12 0 0 0 0 24 V94 a8 8 0 0 0 -8 8 H14 a8 8 0 0 0 -8 -8 V72 a12 12 0 0 0 0 -24 V26 a8 8 0 0 0 8 -8Z',
  diamond: 'M60 4 L114 60 L60 116 L6 60Z',
  square: 'M18 8 H102 Q112 8 112 18 V102 Q112 112 102 112 H18 Q8 112 8 102 V18 Q8 8 18 8Z',
  bolt: 'M72 2 L18 66 H52 L40 118 L102 46 H66 Z',
};

const cleanId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '');

/** A flair sticker. `ghost` draws the empty spot's dashed outline instead. */
export const FlairSticker: React.FC<{ flair: Flair; ghost?: boolean; className?: string }> = ({ flair: f, ghost, className }) => {
  const k = cleanId(useId());
  const d = STICKER_SHAPES[f.shape];
  if (ghost) return (
    <svg viewBox="-12 -12 144 144" className={className} aria-hidden="true">
      <path d={d} fill="#0b2340" fillOpacity=".35" stroke="#cfe2f5" strokeWidth="3" strokeDasharray="7 6" strokeLinejoin="round" />
      <text x="60" y="62" textAnchor="middle" dominantBaseline="central" fontFamily="'Permanent Marker', 'Bungee', cursive" fontSize="38" fill="#cfe2f5">?</text>
    </svg>
  );
  const holo = f.tier === 'hard', gloss = f.tier === 'mid';
  const long = f.short.length > 8, mid = f.short.length > 7;
  return (
    <svg viewBox="-12 -12 144 144" className={className} role="img" aria-label={`${f.name} sticker`}>
      <defs>
        <clipPath id={`${k}c`}><path d={d} /></clipPath>
        <linearGradient id={`${k}g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={f.colors[0]} /><stop offset="1" stopColor={f.colors[1]} /></linearGradient>
        {holo && (
          <linearGradient id={`${k}h`} x1="0" y1="0" x2="1" y2="1" spreadMethod="reflect">
            {['#ff5ec8', '#ffe45e', '#5effa6', '#5ed7ff', '#b35eff', '#ff5ec8'].map((c, i) => <stop key={i} offset={i / 5} stopColor={c} />)}
            {!reduced() && <animateTransform attributeName="gradientTransform" type="translate" values="-.6 -.6;.6 .6;-.6 -.6" dur="5s" repeatCount="indefinite" />}
          </linearGradient>
        )}
        <filter id={`${k}f`} x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="2.4" floodColor="#000" floodOpacity=".55" /></filter>
      </defs>
      <path d={d} fill="#fbfaf4" stroke="#fbfaf4" strokeWidth="16" strokeLinejoin="round" filter={`url(#${k}f)`} />
      <path d={d} fill={`url(#${k}g)`} />
      {holo && <path d={d} fill={`url(#${k}h)`} opacity=".5" style={{ mixBlendMode: 'screen' }} />}
      <g clipPath={`url(#${k}c)`}>
        {(gloss || holo) && <>
          <rect x="-40" y="20" width="220" height="16" fill="#fff" opacity={holo ? .35 : .28} transform="rotate(-28 60 60)" />
          <rect x="-40" y="42" width="220" height="5" fill="#fff" opacity=".22" transform="rotate(-28 60 60)" />
        </>}
        {f.tier === 'easy' && <path d={d} fill="none" stroke="#00000022" strokeWidth="6" />}
      </g>
      <text x="60" y="54" textAnchor="middle" dominantBaseline="central" fontSize="46" style={{ fontFamily: EMOJI_FONT }}>{f.icon}</text>
      <g transform="rotate(-4 60 96)">
        <rect x={long ? 4 : 14} y="85" width={long ? 112 : 92} height="22" rx="5" fill={f.band} stroke="#fbfaf4" strokeWidth="3" />
        <text x="60" y="97" textAnchor="middle" dominantBaseline="central" fill={f.bandInk ?? '#fff7e0'} fontFamily="Bungee, Impact, sans-serif" fontSize="13"
          {...(mid ? { textLength: long ? 102 : 84, lengthAdjust: 'spacingAndGlyphs' } : {})}>{f.short}</text>
      </g>
    </svg>
  );
};

// --- Boss Bling ---
const RIM: Record<Boss['tier'], [string, string, string]> = { early: ['#f2c79a', '#9a5a26', '#5a3010'], mid: ['#ffffff', '#a9b4bf', '#4f5a66'], late: ['#fff2a8', '#d9a53a', '#7a4e0c'] };
export const RIM_LABEL: Record<Boss['tier'], string> = { early: 'EARLY · BRONZE RIM', mid: 'MID · SILVER RIM', late: 'LATE · GOLD RIM' };
const FACE: [string, string][] = [['#ff5f8f', '#ffd84d'], ['#36c9b0', '#fff6d8'], ['#6b5cff', '#ff9de2'], ['#ff8a3d', '#fff2a1'], ['#2ab3ff', '#ffe066'], ['#9be35a', '#1f5a3a'], ['#ff4d4d', '#ffffff'], ['#b46bff', '#7dffd8']];
const bossIndex = (boss: Boss) => Math.max(0, BOSSES.findIndex(b => b.id === boss.id));

const Pattern: React.FC<{ i: number; color: string }> = ({ i, color }) => {
  const kind = i % 4;
  if (kind === 0) return <>{Array.from({ length: 16 }, (_, j) => {
    const t1 = j / 16 * Math.PI * 2, t2 = (j + .5) / 16 * Math.PI * 2;
    return <path key={j} d={`M50 50 L${50 + 70 * Math.cos(t1)} ${50 + 70 * Math.sin(t1)} L${50 + 70 * Math.cos(t2)} ${50 + 70 * Math.sin(t2)}Z`} fill={color} opacity=".55" />;
  })}</>;
  if (kind === 1) return <>{Array.from({ length: 16 }, (_, j) => <rect key={j} x={-60 + j * 14} y="-20" width="7" height="140" fill={color} opacity=".5" transform="rotate(30 50 50)" />)}</>;
  if (kind === 2) {
    const dots: React.ReactNode[] = [];
    for (let y = 4; y < 100; y += 9) for (let x = (y % 18 ? 4 : 8.5); x < 100; x += 9)
      dots.push(<circle key={`${x}-${y}`} cx={x} cy={y} r={Math.max(.4, 1.2 + 2.6 * (1 - Math.hypot(x - 50, y - 50) / 60))} fill={color} opacity=".6" />);
    return <>{dots}</>;
  }
  return <>{Array.from({ length: 7 }, (_, j) => <circle key={j} cx="50" cy="50" r={48 - j * 7} fill="none" stroke={color} strokeWidth="3.5" opacity=".5" />)}</>;
};

/** The front of a Boss Bling button. `ghost` is the empty stitched spot of a boss not beaten yet. */
export const BlingFace: React.FC<{ boss: Boss; grudge?: boolean; ghost?: boolean; className?: string }> = ({ boss, grudge, ghost, className }) => {
  const k = cleanId(useId());
  if (ghost) return (
    <svg viewBox="-4 -4 108 108" className={className} aria-hidden="true">
      <circle cx="50" cy="50" r="46" fill="#0b1c33" fillOpacity=".35" stroke="#e8b25a" strokeWidth="3" strokeDasharray="5 5" />
      <text x="50" y="52" textAnchor="middle" dominantBaseline="central" fontFamily="'Permanent Marker', 'Bungee', cursive" fontSize="34" fill="#f3e7cc">?</text>
    </svg>
  );
  const i = bossIndex(boss), rim = RIM[boss.tier], face = FACE[i % FACE.length];
  const name = boss.name.toUpperCase(), long = name.length > 11;
  return (
    <svg viewBox="-6 -6 112 112" className={className} role="img" aria-label={`Boss Bling: I beat ${boss.name}`}>
      <defs>
        <clipPath id={`${k}c`}><circle cx="50" cy="50" r="44" /></clipPath>
        <radialGradient id={`${k}r`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor={rim[0]} /><stop offset=".55" stopColor={rim[1]} /><stop offset="1" stopColor={rim[2]} /></radialGradient>
        <radialGradient id={`${k}g`} cx=".32" cy=".25" r=".6"><stop offset="0" stopColor="#fff" stopOpacity=".75" /><stop offset=".5" stopColor="#fff" stopOpacity=".12" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${k}s`} x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".7" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <path id={`${k}t`} d="M17 50 A33 33 0 0 1 83 50" />
        <path id={`${k}u`} d="M13 52 A37 37 0 0 0 87 52" />
        <filter id={`${k}f`} x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#000" floodOpacity=".6" /></filter>
      </defs>
      <circle cx="50" cy="50" r="49" fill={`url(#${k}r)`} filter={`url(#${k}f)`} />
      <circle cx="50" cy="50" r="44" fill={face[0]} />
      <g clipPath={`url(#${k}c)`}><Pattern i={i} color={face[1]} /></g>
      <circle cx="50" cy="50" r="23" fill="#fff8e6" stroke="#2b1d10" strokeWidth="2.5" />
      <text x="50" y="51.5" textAnchor="middle" dominantBaseline="central" fontSize="27" style={{ fontFamily: EMOJI_FONT }}>{boss.icon}</text>
      <text fontFamily="Bungee, Impact, sans-serif" fontSize="10.5" fill="#fff" stroke="#2b1d10" strokeWidth="2.6" paintOrder="stroke" letterSpacing="1">
        <textPath href={`#${k}t`} startOffset="50%" textAnchor="middle">I BEAT</textPath>
      </text>
      <text fontFamily="Bungee, Impact, sans-serif" fontSize={long ? 8.4 : 9.6} fill="#fff" stroke="#2b1d10" strokeWidth="2.4" paintOrder="stroke" dominantBaseline="hanging">
        <textPath href={`#${k}u`} startOffset="50%" textAnchor="middle" {...(long ? { textLength: 96, lengthAdjust: 'spacingAndGlyphs' } : {})}>{name}</textPath>
      </text>
      <g clipPath={`url(#${k}c)`}>
        <circle cx="50" cy="50" r="44" fill={`url(#${k}g)`} />
        <path d="M14 38 A38 38 0 0 1 46 10" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7" />
        <rect x="-60" y="-10" width="26" height="130" fill={`url(#${k}s)`} transform="rotate(25 50 50)">
          {!reduced() && <animate attributeName="x" values="-60;140;140" keyTimes="0;.35;1" dur={`${4 + (i % 5) * .6}s`} begin={`${(i % 7) * .45}s`} repeatCount="indefinite" />}
        </rect>
      </g>
      {grudge && (
        <g transform="rotate(-14 50 50)">
          <rect x="18" y="-4" width="64" height="15" rx="3" fill="#c2272d" stroke="#fff8e6" strokeWidth="2" />
          <text x="50" y="4" textAnchor="middle" dominantBaseline="central" fontFamily="Bungee, Impact, sans-serif" fontSize="8.5" fill="#fff8e6">GRUDGE</text>
        </g>
      )}
    </svg>
  );
};

const shortDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase();

/** The metal back of a button, printed with when and how it was won. */
export const BlingBack: React.FC<{ facts?: BlingFacts }> = ({ facts }) => {
  const k = cleanId(useId());
  return (
    <svg viewBox="-6 -6 112 112" aria-hidden="true">
      <defs><radialGradient id={`${k}m`} cx=".4" cy=".35" r=".8"><stop offset="0" stopColor="#f4f6f8" /><stop offset=".6" stopColor="#b9c1c9" /><stop offset="1" stopColor="#6d7781" /></radialGradient></defs>
      <circle cx="50" cy="50" r="49" fill={`url(#${k}m)`} />
      <circle cx="50" cy="50" r="40" fill="none" stroke="#8a949e" strokeWidth="1.5" />
      <path d="M18 62 Q50 50 82 40" fill="none" stroke="#5a636d" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="18" cy="62" r="4" fill="#5a636d" />
      <text x="50" y="30" textAnchor="middle" fontFamily="Bungee, Impact, sans-serif" fontSize="7" fill="#3a434c">WORD NERD · BOSS BLING</text>
      <text x="50" y="74" textAnchor="middle" fontFamily="Poppins, sans-serif" fontWeight="700" fontSize="7.5" fill="#2b333b">{facts?.at ? `PINNED ${shortDate(facts.at)}` : 'AN ORIGINAL'}</text>
      <text x="50" y="84" textAnchor="middle" fontFamily="Poppins, sans-serif" fontSize="6.8" fill="#2b333b">{facts?.level ? `LEVEL ${facts.level} · ${facts.hits} OF ${facts.need} HITS` : 'FROM THE BOSS BADGE DAYS'}</text>
      <text x="50" y="92" textAnchor="middle" fontFamily="Poppins, sans-serif" fontSize="5.6" fill="#4a535c">MADE IN THE ARCADE</text>
    </svg>
  );
};

/** A two-sided button for 3D flips (the reveal and the close-up). */
export const BlingCoin: React.FC<{ boss: Boss; facts?: BlingFacts; className?: string }> = ({ boss, facts, className = '' }) => (
  <div className={`lk-coin ${className}`}>
    <div className="lk-coin-face"><BlingFace boss={boss} grudge={facts?.grudge} /></div>
    <div className="lk-coin-face lk-coin-back"><BlingBack facts={facts} /></div>
  </div>
);

/** The denim jacket hanging inside the locker (the buttons sit on top of it). */
export const JacketArt: React.FC = () => {
  const k = cleanId(useId());
  const body = 'M95 40 L150 30 L205 40 L250 62 L292 290 L252 300 L228 150 L228 336 L72 336 L72 150 L48 300 L8 290 L50 62 Z';
  return (
    <svg viewBox="0 0 300 360" aria-hidden="true">
      <defs>
        <linearGradient id={`${k}d`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5a8bc4" /><stop offset="1" stopColor="#2c4f7d" /></linearGradient>
        <pattern id={`${k}w`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="#ffffff" strokeOpacity=".07" strokeWidth="2" /></pattern>
      </defs>
      <path d="M150 2 a9 9 0 1 1 9 9 L150 24 M150 24 L96 41 M150 24 L204 41" fill="none" stroke="#c9d2db" strokeWidth="3" strokeLinecap="round" />
      <path d={body} fill={`url(#${k}d)`} stroke="#1d3658" strokeWidth="2.5" strokeLinejoin="round" />
      <path d={body} fill={`url(#${k}w)`} />
      <path d="M100 46 L150 37 L200 46 L244 67 L284 284 M16 284 L56 67 L100 46" fill="none" stroke="#e8a94a" strokeWidth="1.3" strokeDasharray="4 3" />
      <path d="M76 98 Q150 112 224 98" fill="none" stroke="#e8a94a" strokeWidth="1.3" strokeDasharray="4 3" />
      <path d="M95 40 L150 84 L205 40 L192 35 L150 64 L108 35 Z" fill="#2a4a74" stroke="#e8a94a" strokeWidth="1.2" strokeDasharray="3 2.5" />
      <line x1="150" y1="84" x2="150" y2="336" stroke="#1d3658" strokeWidth="2.5" />
      {[118, 168, 218, 268].map(y => <circle key={y} cx="157" cy={y} r="4.6" fill="#c98a4a" stroke="#6b3e16" strokeWidth="1.4" />)}
      <rect x="72" y="312" width="156" height="24" fill="#2a4a74" stroke="#e8a94a" strokeWidth="1.2" strokeDasharray="4 3" />
      <path d="M10 278 L48 286 M290 278 L252 286" stroke="#e8a94a" strokeWidth="1.3" strokeDasharray="4 3" />
    </svg>
  );
};

/** Where each flair sits on the door (percent of the sticker area) and its tilt, in FLAIR order. */
const JIT = [[-3, 2, -8], [2, -3, 6], [-2, 3, -3], [3, 1, 9], [1, -2, 5], [-3, 2, -7], [2, 3, 3], [-1, -3, -10], [3, 2, -4], [-2, -1, 8], [1, 3, -6], [-3, -2, 4], [2, 1, 7], [-1, 3, -5], [3, -3, 10], [-2, 2, -9], [1, -1, 3], [-3, 3, -2], [2, -2, 6], [0, 2, -6]];
export const stickerSpot = (i: number) => { const j = JIT[i % JIT.length]; return { x: 12.5 + (i % 4) * 25 + j[0], y: 10 + Math.floor(i / 4) * 20 + j[1], r: j[2] }; };
/** Where each boss's button sits on the jacket (percent of the jacket), in BOSSES order. */
const PINS = [[94, 120], [128, 124], [172, 124], [206, 120], [94, 163], [128, 167], [172, 167], [206, 163], [94, 206], [128, 210], [172, 210], [206, 206], [94, 249], [128, 253], [172, 253], [206, 249], [94, 292], [128, 292], [172, 292], [206, 292], [40, 150], [33, 222], [260, 150], [267, 222]];
export const pinSpot = (i: number) => { const [x, y] = PINS[i % PINS.length]; return { x: x / 3, y: y / 3.6, r: JIT[i % JIT.length][2] }; };
