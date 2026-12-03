import React from 'react';
import EventCard from './EventCard';
import ArcadeButton from './ArcadeButton';
import HeroArt from './HeroArt';
import { BOSS_ICONS } from '../data/heroIcons';

// v7.108.5 (the owner: the boss's stipulations got lost in a block of text; keep the grudge stats, but the goal comes
// first). The card leads with WHAT TO DO and WHAT IT TAKES: the rule as a big headline, then "N hits in your next 8
// words" on the plaque and in a three-box strip (hits, words, prize). The villain's taunt, and for a grudge match the
// line built from your own numbers, sits underneath as a quote. Breaking the rule never costs anything, and it says so.

export interface BossIntroData {
  icon: string; name: string; rule: string; description: string;
  hits: number; words: number; reward: { points: number; seconds: number };
  taunt: string; level: number; grudge: number; stakes?: { multiplier: number; points: number };
}

const Box: React.FC<{ big: React.ReactNode; small: string; tone?: string; testId?: string }> = ({ big, small, tone = 'text-[#3a2408]', testId }) => (
  <div className="rounded-lg bg-[#efe0bd] ring-1 ring-[#a8823c] px-1 py-1.5 text-center" data-testid={testId}>
    <p className={`font-display text-[1.45rem] leading-none ${tone}`}>{big}</p>
    <p className="text-[11px] font-bold tracking-wider text-[#6b5434] mt-1 leading-tight uppercase">{small}</p>
  </div>
);

const BossIntroCard: React.FC<{ data: BossIntroData; onClose: () => void }> = ({ data, onClose }) => {
  // Never crash on a card saved with missing fields: fall back to plain values.
  const d: BossIntroData = { ...data, reward: data?.reward ?? { points: 0, seconds: 0 }, hits: data?.hits ?? 0, words: data?.words ?? 0 };
  return (
  <div className="boss-intro-wrap contents"><EventCard theme="red" testId="boss-intro" label={`${d.grudge ? 'Grudge match' : 'Boss fight'}: ${d.name}`}
    kicker={`${d.grudge ? '⚔️ Grudge match' : 'Boss fight'} · Level ${d.level}`}
    title={d.name} hero={<HeroArt emoji={d.icon} icon={BOSS_ICONS[d.name]} />} compactArt
    extra={
      <div className="flex flex-col gap-2 text-left">
        {d.stakes && (
          <p className="rounded-lg bg-[#3a1d0a] ring-1 ring-neon-yellow/60 px-3 py-2 text-[14px] leading-snug text-neon-yellow" data-testid="boss-stakes">
            ⚔️ Settle the grudge: win and the Boss Bling pays x{d.stakes.multiplier}, <strong>+{d.stakes.points.toLocaleString()}</strong> points.
          </p>
        )}
        <p className="italic text-[14.5px] leading-snug text-slate-300 border-l-2 border-neon-red/60 pl-3" data-testid="boss-taunt">
          <span aria-hidden="true">{d.icon} </span>“{d.taunt}”
        </p>
      </div>
    }
    actions={<ArcadeButton color="yellow" size="lg" className="w-full" data-testid="boss-fight" onClick={onClose}>⚔️ Fight!</ArcadeButton>}>
    <p className="text-[11px] font-bold tracking-[0.18em] text-[#7a5c32] uppercase">To beat {d.name}</p>
    <p className="font-display text-[1.7rem] leading-tight text-[#6a1414] mt-0.5" data-testid="boss-rule">{d.rule}</p>
    <p className="text-[1.05rem] leading-snug mt-0.5">{d.description}</p>
    <div className="grid grid-cols-3 gap-1.5 mt-2.5" data-testid="boss-goal">
      <Box big={d.hits} small={d.hits === 1 ? 'hit to win' : 'hits to win'} tone="text-[#6a1414]" testId="boss-hits" />
      <Box big={d.words} small="words" />
      <Box big={`+${d.reward.points.toLocaleString()}`} small={`bling +${d.reward.seconds} sec`} tone="text-[#1f5a2c]" />
    </div>
    <p className="text-[0.95rem] leading-snug mt-2 text-[#5d4a30]">A word that breaks the rule still scores. It just doesn't count as a hit.</p>
  </EventCard></div>
  );
};

export default BossIntroCard;
