import React, { useState } from 'react';
import { CHARMS_LIST } from '../data/charms';
import { VIDEO_STORE } from '../config/gameplay';
import { soundService } from '../services/soundService';
import { PortraitCard, kindFor, typeLineFor } from './ParchmentCard';

// v7.101.0 (the owner's design, "Game Night"): the start screen's logo. WORD NERD is spelled in the game's
// keycap tiles on a wooden rack, with a hand of charm cards fanned out behind it, on a tooled-leather word
// board. The rack always sits in front of the cards, so the name is never covered (the owner's ask). Tap a
// card to read it up close.

/** The charms in the fan: one of each kind of thing a run can build. */
export const FAN_CHARM_IDS = ['stonks', 'needForSpeed', 'keymaster', 'hammPiggyBank', 'glassJoe'] as const;
const SKIES: Record<string, [string, string]> = {
  stonks: ['#4f7a4a', '#16261a'], needForSpeed: ['#5a7fb0', '#141f36'], keymaster: ['#7a5aa8', '#1c1230'],
  hammPiggyBank: ['#a0566a', '#2c1018'], glassJoe: ['#9a3b3b', '#240c0c'],
};
const LETTERS: [string, number][][] = [[['W', 4], ['O', 1], ['R', 1], ['D', 2]], [['N', 1], ['E', 1], ['R', 1], ['D', 2]]];

const LogoRack: React.FC = () => {
  const [inspect, setInspect] = useState<string | null>(null);
  const fan = FAN_CHARM_IDS.map(id => CHARMS_LIST.find(c => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c);
  const card = (id: string, width: number, small: boolean) => {
    const c = fan.find(x => x.id === id)!;
    const kind = kindFor(c, false);
    return <PortraitCard kind={kind} icon={c.icon} name={c.name} type={typeLineFor(c, kind)} text={small ? undefined : c.description}
      flavor={small ? undefined : c.flavorText} cost={c.breaks ? VIDEO_STORE.prices.fragile : VIDEO_STORE.prices.charm}
      width={width} small={small} shine={c.id === 'keymaster'} sky={SKIES[c.id]} />;
  };
  return (
    <div className="relative w-full flex flex-col items-center" data-testid="logo-rack">
      <h1 className="sr-only">Word Nerd</h1>
      <div className="absolute inset-x-1 top-0 bottom-3" aria-hidden="true">
        <div className="leather-inlay">
          <span className="prem" style={{ left: 9, top: 9, background: 'rgba(107,29,29,.8)' }}>3W</span>
          <span className="prem" style={{ right: 43, top: 77, background: 'rgba(42,85,96,.8)' }}>2L</span>
          <span className="prem" style={{ left: 43, bottom: 43, background: 'rgba(90,42,70,.8)' }}>2W</span>
          <span className="prem" style={{ right: 9, bottom: 9, background: 'rgba(29,63,91,.8)' }}>3L</span>
        </div>
      </div>
      <div className="relative h-[134px] w-[300px] mt-1 origin-bottom [@media(max-height:700px)]:h-[100px] [@media(max-height:700px)]:scale-75" data-testid="logo-fan">
        {fan.map((c, i) => (
          <button key={c.id} type="button" aria-label={`Read the ${c.name} charm`}
            onClick={() => { soundService.playUIClick(); setInspect(c.id); }}
            className="absolute left-1/2 bottom-[-6px] -ml-[43px] outline-none focus-visible:ring-2 focus-visible:ring-white rounded-lg"
            style={{ transform: `rotate(${(i - 2) * 12}deg)`, transformOrigin: '50% 150%', zIndex: 5 - Math.abs(i - 2) }}>
            {card(c.id, 86, true)}
          </button>
        ))}
      </div>
      <div className="logo-rack -mt-4" aria-hidden="true">
        {LETTERS.map((row, r) => (
          <div key={r} className="flex gap-[5px] justify-center">
            {row.map(([ch, pts], i) => <span key={i} className="rack-tile"><i>{ch}</i><sub>{pts}</sub></span>)}
          </div>
        ))}
      </div>
      {inspect && (
        <div className="fixed inset-0 z-[60] grid place-items-center content-center gap-3 bg-[#0b0603e6] animate-fade-in p-4" role="dialog" aria-modal="true"
          aria-label="Charm card" onClick={() => setInspect(null)} data-testid="logo-inspect">
          {card(inspect, 270, false)}
          <p className="font-rpg text-xs tracking-[.2em] text-[#b9a88a]">TAP ANYWHERE TO PUT IT BACK</p>
        </div>
      )}
    </div>
  );
};

export default LogoRack;
