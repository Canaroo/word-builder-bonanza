import React, { useEffect } from 'react';
import { soundService } from '../services/soundService';
import { matchScorePattern, explainScoreBonus, type ScorePattern } from '../services/scoreBonus';
import { EasterEgg } from '../types';
import { getBonusMedia, BonusMedia } from '../data/bonusMedia';
import ArcadeButton from './ArcadeButton';
import { powerWordInfo } from '../services/rules';
import { EventFrame, EvSparks, CountUp } from './EventCard';
import HeroArt from './HeroArt';

interface BonusRevealProps {
  /** triggerScore: the score that matched, for score-number bonuses. */
  egg: EasterEgg & {
    triggerScore?: number;
    /** First time this bonus has ever been found on this device. */
    firstFind?: boolean;
    collection?: { found: number; total: number };
    /** v8.19.1: a power word's result this time, when the rule doesn't already say it. */
    powerResult?: string | null;
  };
  onClose: () => void;
}

/** The word that set it off, spelled out in tiles. */
const PlayedWord: React.FC<{ word: string }> = ({ word }) => (
  <div className="flex flex-col items-center gap-1.5">
    <div className="osd-text text-sm leading-none tracking-widest text-slate-500">YOU PLAYED</div>
    <div className="flex gap-1" aria-label={`You played ${word}`}>
      {word.split('').map((ch, i) => (
        <span key={i} style={{ ['--i' as string]: i }} className="ev-flip tile-3d w-9 h-10 rounded-md grid place-items-center font-tile font-extrabold text-2xl bg-gradient-to-b from-[#fff4d6] to-[#f5d48a] text-crt-900" aria-hidden="true">
          {ch}
        </span>
      ))}
    </div>
  </div>
);

/** The triggering score as a VCR readout, with the digits that matched lit up. */
const ScoreExplanation: React.FC<{ score: number; pattern: ScorePattern }> = ({ score, pattern }) => {
  const m = matchScorePattern(score, pattern);
  if (!m) return null;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="font-osd text-5xl leading-none tracking-widest tabular-nums" aria-hidden="true">
        <span className="text-slate-400">{m.before}</span>
        <span className="text-neon-yellow drop-shadow-glow-yellow underline decoration-4 underline-offset-4">{m.match}</span>
        <span className="text-slate-400">{m.after}</span>
      </div>
      <p className="font-book font-semibold text-[1.1rem] leading-snug">{explainScoreBonus(score, pattern)}</p>
    </div>
  );
};

// Bonus names carry decorative emoji and curly quotes, e.g. 🗡️ “Hero of Hyrule” 🛡️.
export const splitName = (name: string) => {
  const icon = name.match(/^\p{Extended_Pictographic}️?/u)?.[0] ?? '⭐';
  const title = name
    .replace(/\p{Extended_Pictographic}️?/gu, '')
    .replace(/[“”"]/g, '')
    .trim();
  return { icon, title };
};

const VhsCover: React.FC<{ icon: string; title: string; source?: string }> = ({ icon, title, source }) => (
  <div className="bonus-vhs relative mx-auto w-48 h-64 rounded-md bg-crt-950 p-2 shadow-[0_12px_30px_rgba(0,0,0,0.6)] border border-black">
    {/* Printed sleeve */}
    <div className="relative h-full rounded-sm overflow-hidden bg-gradient-to-br from-neon-pink via-neon-purple to-crt-800 flex flex-col">
      <div className="flex justify-between items-center px-2 pt-1.5 osd-text text-white text-lg leading-none">
        <span>▶ PLAY</span>
        <span className="text-neon-yellow">VHS</span>
      </div>
      <div className="flex-1 flex items-center justify-center text-7xl drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]">{icon}</div>
      <div className="bg-crt-950/80 px-2 py-2 text-center">
        <div className="font-display text-neon-yellow text-sm leading-tight break-words">{title}</div>
        {source && <div className="osd-text text-[#e8c98a] text-base leading-none mt-1">{source}</div>}
      </div>
      <div className="absolute top-9 -right-7 rotate-45 bg-neon-yellow text-crt-900 text-[9px] font-bold px-8 py-0.5 tracking-widest">BE KIND REWIND</div>
      <div className="vhs-tracking" />
    </div>
  </div>
);

const Cartridge: React.FC<{ icon: string; title: string; source?: string }> = ({ icon, title, source }) => (
  <div className="bonus-cart relative mx-auto w-52 h-56 rounded-t-xl rounded-b-md bg-gradient-to-b from-slate-400 to-slate-500 p-3 pt-6 shadow-[0_12px_30px_rgba(0,0,0,0.6)] border-b-8 border-slate-600">
    {/* Grip ridges */}
    <div className="absolute top-1.5 left-1/2 -translate-x-1/2 flex gap-1">
      {Array.from({ length: 9 }).map((_, i) => <span key={i} className="w-1.5 h-3 rounded-sm bg-slate-600/70" />)}
    </div>
    {/* Label */}
    <div className="bonus-cart-label relative h-full rounded-md overflow-hidden border-4 border-slate-700 bg-gradient-to-br from-neon-cyan via-[#3a7bff] to-neon-purple flex flex-col">
      <div className="flex-1 flex items-center justify-center text-6xl">{icon}</div>
      <div className="bg-crt-950/85 px-2 py-1.5 text-center">
        <div className="font-display text-white text-sm leading-tight break-words">{title}</div>
        {source && <div className="osd-text text-neon-yellow text-base leading-none mt-0.5">{source}</div>}
      </div>
    </div>
  </div>
);

const Disc: React.FC<{ icon: string; title: string; source?: string }> = ({ icon, title, source }) => (
  <div className="bonus-disc mx-auto w-56 flex flex-col items-center gap-3">
    <div
      className="cd-spin relative w-44 h-44 rounded-full shadow-[0_12px_30px_rgba(0,0,0,0.6)] flex items-center justify-center"
      style={{ background: 'conic-gradient(from 0deg, #d9d9e8, #ff3ea5, #ffd23f, #3dff8c, #22e4ff, #b45cff, #d9d9e8)' }}
    >
      <div className="absolute inset-3 rounded-full bg-[radial-gradient(circle,transparent_55%,rgba(255,255,255,0.35)_56%,transparent_70%)]" />
      <div className="w-16 h-16 rounded-full bg-crt-900 border-4 border-slate-300/70 flex items-center justify-center text-3xl">{icon}</div>
    </div>
    {/* v7.108.1 (the owner: the song title and artist were lost on the sunburst): a dark label plate, like the tape's. */}
    <div className="text-center rounded-lg bg-crt-950/90 ring-1 ring-white/20 px-4 py-2 shadow-[0_6px_14px_rgba(0,0,0,0.6)]" data-testid="disc-label">
      <div className="font-display text-neon-yellow text-base leading-tight">{title}</div>
      {source && <div className="osd-text text-[#e8c98a] text-lg leading-none mt-1">♪ {source}</div>}
    </div>
  </div>
);

const Marquee: React.FC<{ icon: string; title: string }> = ({ icon, title }) => (
  <div className="mx-auto w-full max-w-xs rounded-xl border-4 border-neon-pink shadow-glow-pink bg-crt-950 px-4 py-5 text-center">
    <div className="osd-text text-neon-yellow text-xl blink">★ BONUS ★</div>
    <div className="text-6xl my-2">{icon}</div>
    <div className="font-display neon-text-cyan text-lg leading-tight">{title}</div>
  </div>
);

const MEDIA_LABEL: Record<BonusMedia['media'], string> = {
  vhs: 'NOW PLAYING',
  cartridge: 'POWER ON',
  cd: 'TRACK 01',
  arcade: 'SECRET FOUND',
};

/** Power words: what this one does, and that it can be played again. */
const PowerWordPanel: React.FC<{ effect: NonNullable<EasterEgg['reward']['effect']>; result?: string | null }> = ({ effect, result }) => {
  const info = powerWordInfo(effect);
  return (
    <div className="w-full rounded-xl bg-neon-purple/15 ring-2 ring-neon-purple px-3 py-2.5 text-left">
      <div className="osd-text text-lg leading-none text-neon-purple">⚡ POWER WORD · {info.label}</div>
      <p className="text-white text-base leading-snug mt-1.5">{info.does}</p>
      {/* v8.19.1: what happened this time, when the rule above doesn't already say it (a fallback, the exact seconds). */}
      {result && <p className="text-neon-green text-base font-semibold leading-snug mt-1.5" data-testid="power-result">✔ {result}</p>}
      <p className="text-[#e8c98a] text-sm leading-snug mt-1">🔁 {info.again}</p>
    </div>
  );
};

/** Full-screen reveal for a pop-culture word bonus. */
const STINGS: Record<BonusMedia['media'], () => void> = {
  vhs: soundService.playVhsSting,
  cartridge: soundService.playCartridgeSting,
  cd: soundService.playCdSting,
  arcade: soundService.playCoinSting,
};

const BonusReveal: React.FC<BonusRevealProps> = ({ egg, onClose }) => {
  const { media, source } = getBonusMedia(egg.id);
  useEffect(() => { STINGS[media](); }, [egg.id, media]);
  const { icon, title } = splitName(egg.name);
  const props = { icon, title, source };
  const points = egg.reward.points ?? 0;
  const shuffles = egg.reward.shuffle ?? 0;
  const stat = points ? { value: `+${points.toLocaleString()}`, label: 'points' }
    : shuffles ? { value: `+${shuffles}`, label: shuffles === 1 ? 'shuffle' : 'shuffles' } : null;

  // v7.107.3 (the owner's ask: the secret reveal still had the old neon look): it's an event card now. A pink frame
  // (a secret), the tape, cartridge or disc in the art window with the prize on a plaque, the word and the clue on
  // parchment, and Continue at the foot.
  return (
    <EventFrame motion theme="pink" kicker={media === 'arcade' ? 'Secret found' : `${MEDIA_LABEL[media]} · Secret found`} title={title} label={`Bonus: ${title}`} testId="bonus-reveal">
      {egg.firstFind && (
        <p className="ev-ribbon tab-on rounded-full px-3 py-1 text-[13px] font-bold tracking-wider" data-testid="bonus-new">
          ★ NEW FOR YOUR COLLECTION{egg.collection ? ` · ${egg.collection.found}/${egg.collection.total}` : ''}
        </p>
      )}
      <div className={`ev-art ev-grow ev-scene-pink ${stat ? '' : 'pb-2'}`}>
        <EvSparks burst={media === 'arcade'} />
        <div className="bonus-art-item">
          {media === 'vhs' && <VhsCover {...props} />}
          {media === 'cartridge' && <Cartridge {...props} />}
          {media === 'cd' && <Disc {...props} />}
          {media === 'arcade' && <HeroArt emoji={icon} />}
        </div>
        {stat && <div className="ev-stat" data-testid="bonus-stat"><b><CountUp value={stat.value} /></b><span>{stat.label}</span></div>}
      </div>
      <div className="ev-body parchment-panel flex flex-col items-center gap-2.5">
        {egg.word && <PlayedWord word={egg.word} />}
        {egg.scorePattern && egg.triggerScore !== undefined && <ScoreExplanation score={egg.triggerScore} pattern={egg.scorePattern} />}
        <p className="pc-flavor text-[1.15rem] leading-snug">{egg.reward.message}</p>
      </div>
      {egg.reward.effect && <PowerWordPanel effect={egg.reward.effect} result={egg.powerResult} />}
      <ArcadeButton color="yellow" size="lg" className="ev-wake w-full mt-auto" onClick={onClose} autoFocus>
        {points ? <>▶ Collect +{points.toLocaleString()}</> : '▶ Continue'}
      </ArcadeButton>
    </EventFrame>
  );
};

export default BonusReveal;
