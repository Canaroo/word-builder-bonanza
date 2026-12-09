import { withSec } from './Seconds';
import React from 'react';
import ArcadeButton, { type ArcadeButtonColor } from './ArcadeButton';
import type { LevelUpInfo } from '../services/rules';

// Level-ups get a look no other pop-up uses: a full-screen takeover lit in the level tier's color.
// An ordinary level says LEVEL UP, a new tier (levels 4, 7, 11) says NOW ENTERING with a crown, and
// a boss level (3, 6, 9...) is always red: a "WARNING" before the boss shows up.
// Full class strings (not built from parts) so Tailwind keeps them.
const TONE: Record<LevelUpInfo['tone'], { text: string; border: string; glow: string; chip: string; button: ArcadeButtonColor; wash: string }> = {
  cyan: { text: 'text-neon-cyan', border: 'border-neon-cyan', glow: 'shadow-[0_0_28px_rgba(34,228,255,0.55)]', chip: 'bg-neon-cyan text-crt-900', button: 'cyan', wash: 'from-[#06323d] via-crt-950 to-crt-950' },
  yellow: { text: 'text-neon-yellow', border: 'border-neon-yellow', glow: 'shadow-[0_0_28px_rgba(255,210,63,0.55)]', chip: 'bg-neon-yellow text-crt-900', button: 'yellow', wash: 'from-[#3d3106] via-crt-950 to-crt-950' },
  orange: { text: 'text-neon-orange', border: 'border-neon-orange', glow: 'shadow-[0_0_30px_rgba(255,138,42,0.6)]', chip: 'bg-neon-orange text-crt-900', button: 'yellow', wash: 'from-[#4a2106] via-crt-950 to-crt-950' },
  red: { text: 'text-neon-red', border: 'border-neon-red', glow: 'shadow-[0_0_32px_rgba(255,71,87,0.65)]', chip: 'bg-neon-red text-white', button: 'red', wash: 'from-[#4a0b14] via-crt-950 to-crt-950' },
};

const Changes: React.FC<{ info: LevelUpInfo; text: string; hideBossNow?: boolean }> = ({ info, text, hideBossNow = false }) => (
  <ul className="w-full space-y-1.5 my-4 text-left" aria-label="What changed">
    {info.overtime && (
      <li className="rounded-lg bg-neon-orange/15 ring-2 ring-neon-orange px-3 py-2 text-center">
        <span className="font-display text-xl text-neon-orange block leading-tight">⏰ OVERTIME</span>
        <span className="text-sm text-slate-200 leading-snug">From here on, every level the clock speeds up more and words earn less time.</span>
      </li>
    )}
    {info.changes.map(c => (
      <li key={c.label} className="flex items-center gap-2 rounded-lg bg-crt-950/70 ring-1 ring-white/10 px-3 py-2">
        <span aria-hidden="true">{c.icon}</span>
        <span className="flex-1 text-slate-200">{c.label}</span>
        <span className="osd-text text-lg leading-none text-slate-500 tabular-nums">{withSec(c.from)}</span>
        <span className="text-slate-500" aria-label="becomes">→</span>
        <span className={`osd-text text-lg leading-none font-bold tabular-nums ${text}`}>{withSec(c.to)}</span>
      </li>
    ))}
    {info.boss && !(hideBossNow && info.boss === 'now') && (
      <li className="rounded-lg bg-neon-red/15 ring-1 ring-neon-red/60 px-3 py-2 text-center font-bold text-neon-red">
        👹 {info.boss === 'now' ? 'Boss round starts now!' : 'Boss round next level!'}
      </li>
    )}
  </ul>
);

const LevelUpCard: React.FC<{ info: LevelUpInfo; onClose: () => void }> = ({ info, onClose }) => {
  const t = TONE[info.tone];

  // v8.17.0: the takeovers are Game Night: a boss level is iron and blood-red enamel, a new tier is the oak table
  // lit in the tier's colour. They were neon with CRT scanlines.
  if (info.boss === 'now') {
    const r = TONE.red;
    return (
      <div className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 text-center takeover-gn takeover-boss level-takeover" role="dialog" aria-label={`Level ${info.level}: boss level`} data-testid="boss-warning">
        <p className="takeover-band" data-testid="takeover-band">⚠ WARNING ⚠</p>
        <span className="takeover-emoji mt-4" aria-hidden="true">👹</span>
        <h2 className="font-display text-5xl leading-none mt-3 mb-1 carved-title takeover-stamp">Boss Level</h2>
        <p className="font-osd text-3xl leading-none text-[#e8c98a]">LEVEL {info.level} · {info.tier}</p>
        <div className="w-full max-w-sm"><Changes info={info} text={r.text} hideBossNow /></div>
        <ArcadeButton kind="risk" size="lg" className="w-full max-w-sm" onClick={onClose}>⚔️ Face the boss</ArcadeButton>
      </div>
    );
  }

  if (info.newTier) {
    return (
      <div className={`absolute inset-0 z-50 flex flex-col items-center justify-center p-6 text-center takeover-gn takeover-${info.tone} level-takeover`} role="dialog" aria-label={`Level ${info.level}: now entering ${info.tier}`} data-testid="tier-takeover">
        <p className="text-sm font-semibold tracking-[0.3em] text-[#d8b26a]">NOW ENTERING</p>
        <span className="takeover-emoji mt-3" aria-hidden="true">👑</span>
        <h2 className={`font-display text-5xl leading-none my-2 takeover-stamp ${t.text}`}>{info.tier}</h2>
        <p className="font-osd text-3xl leading-none text-[#e8c98a]">LEVEL {info.level}</p>
        <div className="w-full max-w-sm"><Changes info={info} text={t.text} /></div>
        <ArcadeButton kind="main" size="lg" className="w-full max-w-sm" onClick={onClose}>Continue</ArcadeButton>
      </div>
    );
  }

  // v8.25.0: an ordinary level uses the same oak-table takeover as a new tier (it was a gold event card with a
  // sunburst, which read as a different, older style next to the takeovers). The kicker, star and "Level N" title
  // tell it apart from a new tier's crown and tier name.
  return (
    <div className={`absolute inset-0 z-50 flex flex-col items-center justify-center p-6 text-center takeover-gn takeover-${info.tone} level-takeover`} role="dialog" aria-label={`Level ${info.level}`} data-testid="level-takeover">
      <p className="text-sm font-semibold tracking-[0.3em] text-[#d8b26a]">LEVEL UP</p>
      <span className="takeover-emoji mt-3" aria-hidden="true">⭐</span>
      <h2 className={`font-display text-5xl leading-none my-2 takeover-stamp ${t.text}`} data-testid="level-medal">Level {info.level}</h2>
      <p className="font-osd text-3xl leading-none text-[#e8c98a]">{info.tier}</p>
      <div className="w-full max-w-sm"><Changes info={info} text={t.text} /></div>
      <ArcadeButton kind="main" size="lg" className="w-full max-w-sm" onClick={onClose}>Continue</ArcadeButton>
    </div>
  );
};

export default LevelUpCard;
