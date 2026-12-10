import React, { useState } from 'react';
import ArcadeButton from './ArcadeButton';
import { Sec } from './Seconds';
import { CHARMS_LIST } from '../data/charms';
import { POWER_PLAYS_LIST } from '../data/powerPlays';
import { CHARM_SLOTS, VIDEO_STORE, GENRE_VALUES, COLLECTOR } from '../config/gameplay';
import { ParchmentRow, kindFor, type CardKind } from './ParchmentCard';
import { genreById, collectorInfo, restockCost, canAfford, tradeInValue, perStar, playsPerStar, starsOf, takeBackBlock, returnBlock, COLLECTOR_RULE, type Tape, type GenreId, type StoreLine } from '../data/videoStore';
import { introSeen, markIntro } from '../services/intros';
import { prizeFor } from '../services/rules';
import { setBoostFor } from '../data/charmSets';
import { SetNote } from './OfferModals';
import type { Charm, GameState } from '../types';

// 📼 The Video Store (v7.96.0, the owner's design; the approved mockup is the "Word Nerd Video Store"
// artifact). Opens after the level-up card on every other level with the run's clock paused. Every
// price comes off the clock; restock, trade in a charm for seconds back, or walk out for points.

const KIND: Record<Tape['kind'], { label: string; ring: string; text: string; bg: string }> = {
  charm: { label: 'NEW RELEASE', ring: 'ring-neon-green', text: 'text-neon-green', bg: 'bg-[#0d2a1e]' },
  powerPlay: { label: 'POWERPLAY', ring: 'ring-neon-purple', text: 'text-neon-purple', bg: 'bg-[#22113a]' },
  poster: { label: 'POSTER', ring: 'ring-neon-yellow', text: 'text-neon-yellow', bg: 'bg-[#2a2208]' },
  tile: { label: "COLLECTOR'S", ring: 'ring-[#c9cfd6]', text: 'text-[#e3e7ec]', bg: 'bg-[#22252b]' },
};

/** v7.102.0: the card frame and type line for a tape. */
const tapeKind = (tape: Tape): CardKind => {
  if (tape.kind === 'charm') return CHARMS_LIST.find(c => c.id === tape.id)?.breaks ? 'fragile' : 'charm';
  if (tape.kind === 'powerPlay') { const p = POWER_PLAYS_LIST.find(x => x.id === tape.id); return p ? kindFor(p, true) : 'powerPlay'; }
  return tape.kind;
};
const TAPE_TYPE: Record<Tape['kind'], (t: Tape) => [string, string]> = {
  charm: t => (CHARMS_LIST.find(c => c.id === t.id)?.breaks ? ['Charm', 'Fragile'] : ['Charm', 'Rest of the run']),
  powerPlay: () => ['PowerPlay', 'Pocket'],
  tile: () => ["Collector's Tile", 'Rest of the run'],
  poster: () => ['Genre poster', '+1 ★'],
};

interface TapeInfo { icon: string; name: string; text: string; fine?: string; flavor?: string; what: string }
export const tapeInfo = (tape: Tape, gs: Pick<GameState, 'genreStars' | 'genrePlays'>): TapeInfo | null => {
  if (tape.kind === 'charm') {
    const c = CHARMS_LIST.find(x => x.id === tape.id);
    return c ? { icon: c.icon, name: c.name, text: c.description, fine: c.finePrint, flavor: c.flavorText, what: c.breaks ? 'A fragile charm: it takes a slot for 5 words.' : 'A charm: it takes one of your 5 charm slots.' } : null;
  }
  if (tape.kind === 'powerPlay') {
    const p = POWER_PLAYS_LIST.find(x => x.id === tape.id);
    return p ? { icon: p.icon, name: p.name, text: p.description, fine: p.finePrint, flavor: p.flavorText, what: 'A PowerPlay: it goes in your pocket. Tap ▶ USE when you want it.' } : null;
  }
  if (tape.kind === 'poster') {
    const g = genreById(tape.id);
    if (!g) return null;
    const now = starsOf(gs, g.id as GenreId);
    const next = Math.min(GENRE_VALUES.maxStars, now + 1);
    return { icon: g.icon, name: `${g.name} ★${now} → ★${next}`, flavor: g.flavor,
      text: `Every word with ${g.rule} earns +${next * perStar(g.id as GenreId)} points for the rest of the run (now +${now * perStar(g.id as GenreId)}).`,
      fine: `Each ★ adds +${perStar(g.id as GenreId)}. Genres also gain a ★ on their own every ${playsPerStar(g.id as GenreId)} words that fit (${gs.genrePlays?.[g.id] ?? 0}/${playsPerStar(g.id as GenreId)} so far). Up to ★${GENRE_VALUES.maxStars}.`,
      what: 'A genre poster: it raises a genre one ★.' };
  }
  const t = collectorInfo(tape.id);
  return t ? { icon: t.icon, name: t.name, text: t.text, flavor: t.flavor, fine: COLLECTOR_RULE, what: `A Collector's Tile (up to ${COLLECTOR.max} a run).` } : null;
};

// v8.17.0: the welcome is a Game Night card (oak, brass rim, the rules on parchment); it was a neon pink box.
const StoreIntro: React.FC<{ onOk: () => void }> = ({ onOk }) => (
  <div className="absolute inset-0 z-20 bg-crt-950/90 flex items-center justify-center p-4" data-testid="store-intro">
    <div className="store-intro-card w-full max-w-sm rounded-2xl p-4 text-left flex flex-col gap-3">
      <p className="text-center text-[12px] font-semibold tracking-[0.2em] text-[#d8b26a]">NOW OPEN · EVERY OTHER LEVEL</p>
      <h2 className="font-display text-2xl carved-title text-center leading-tight -mt-1">📼 Welcome to the Video Store</h2>
      <div className="parchment-panel px-3 py-2.5">
        <p className="text-[15px] leading-snug mb-2">Your clock is paused while you shop.</p>
        <ul className="text-[15px] leading-snug space-y-1.5">
          <li><b>⏱ Your seconds are your money.</b> Every price comes off your clock. You can't spend below {VIDEO_STORE.keepAtLeast} seconds.</li>
          <li><b>📼 Tap a tape</b> to read the back of the box, then check it out. It's yours for the rest of the run: a charm, a PowerPlay, a genre poster or a Collector's Tile.</li>
          <li><b>🔄 Restock</b> for a new shelf, or <b>💵 trade in</b> a charm for seconds back.</li>
          <li><b>🚪 Walk out</b> with nothing for +{VIDEO_STORE.walkOut} points.</li>
        </ul>
        <p className="pc-flavor text-[14px] mt-2">No membership card needed.</p>
      </div>
      <ArcadeButton kind="main" className="w-full" data-testid="store-intro-ok" onClick={onOk}>Got it, let me shop</ArcadeButton>
    </div>
  </div>
);

const VideoStore: React.FC<{
  data: { level: number; shelf: Tape[]; sold?: number[]; lines?: StoreLine[]; deal?: number };
  clock: number;
  gameState: GameState;
  onRent: (index: number) => void;
  onRestock: () => void;
  onTradeIn: (charmId: string) => void;
  onUndoTrade: (line: number) => void;
  onLeave: () => void;
  onGear: () => void;
}> = ({ data, clock, gameState: gs, onRent, onRestock, onTradeIn, onUndoTrade, onLeave, onGear }) => {
  const [pick, setPick] = useState<number | null>(null);
  const [trading, setTrading] = useState(false);
  const [intro, setIntro] = useState(() => !introSeen('store'));
  const shelf = data.shelf ?? [];
  const sold = data.sold ?? [];
  const lines = data.lines ?? [];
  // 🏪 RST Video (v8.25.0): restocks are free for members (shelf prices are already halved when dealt).
  const restock = (gs.activeCharms ?? []).some(c => c.id === 'rstVideo') ? 0 : restockCost(Number(data.deal ?? 0));
  const charms = gs.activeCharms ?? [];
  const charmIds = charms.map(c => c.id);
  const full = charms.length >= CHARM_SLOTS;
  const spent = -lines.filter(l => l.d < 0).reduce((a, l) => a + l.d, 0);
  const back = lines.filter(l => l.d > 0).reduce((a, l) => a + l.d, 0);
  const startClock = clock + spent - back;
  const walkPts = prizeFor(VIDEO_STORE.walkOut, data.level);
  const bossNext = data.level % 3 === 0;
  const tape = pick !== null ? shelf[pick] : null;
  const isSold = pick !== null && sold.includes(pick);
  // v7.107.0: a poster you just checked out reads as what you got (★0 → ★1), not the next one up.
  const asBought = (t: Tape, gone: boolean) => (gone && t.kind === 'poster'
    ? { ...gs, genreStars: { ...(gs.genreStars ?? {}), [t.id]: Math.max(0, (gs.genreStars?.[t.id as GenreId] ?? 1) - 1) } }
    : gs);
  const info = tape ? tapeInfo(tape, asBought(tape, isSold)) : null;
  const detailBoost = tape?.kind === 'charm' && !isSold ? setBoostFor(tape.id, charmIds) : null;
  const blockedBy = !tape || isSold ? null
    : tape.kind === 'charm' && full ? `Your ${CHARM_SLOTS} charm slots are full. Trade one in first.`
    : tape.kind === 'charm' && charms.some(c => c.id === tape.id) ? 'You already have this charm.'
    : !canAfford(clock, tape.price) ? `That would leave you under ${VIDEO_STORE.keepAtLeast} seconds.` : null;
  const pocket = gs.availablePowerPlays?.[0];

  // v7.107.0 (the owner's design, the "Word Nerd Event Cards" mockup): a calmer store. Three steps along the top light
  // up as you go, the shelf, one card for the tape you picked, the receipt folded into one line, and a fixed bar at the
  // bottom whose main button is always the next step (Check out, then Done) and glows when it is.
  const checkedOut = lines.some(l => l.rent);
  const canCheckOut = !!tape && !isSold;
  const step = canCheckOut ? 2 : checkedOut ? 3 : 1;
  const hint = blockedBy ? blockedBy
    : canCheckOut ? "Just looking. Check out to keep it, or put it back. Nothing's spent yet."
    : isSold ? "It's yours. Pick another tape, or you're done."
    : checkedOut ? "All set? Tap Done to start the next level."
    : '👆 Tap a tape to read the box. Looking is free.';
  const Step: React.FC<{ n: number; label: string }> = ({ n, label }) => (
    <span className={`flex-1 text-center rounded-full py-1 text-[11px] font-bold tracking-wider ${step === n ? 'tab-on' : step > n ? 'bg-white/10 text-slate-300' : 'bg-black/30 text-slate-500 ring-1 ring-white/10'}`}>
      {step > n ? '✓ ' : `${n} · `}{label}
    </span>
  );
  return (
    <div className="absolute inset-0 z-50 flex flex-col wood-panel animate-fade-in" role="dialog" aria-modal="true" aria-label="The Video Store" data-testid="video-store">
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="w-full max-w-md mx-auto flex flex-col gap-2.5 px-3 pt-3 pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="osd-text text-sm leading-tight text-slate-400 tracking-wider">LEVEL {data.level} STARTS WHEN YOU LEAVE{bossNext ? ' · ⚠ BOSS LEVEL' : ''}</p>
              <h2 className="font-display text-[1.35rem] min-[375px]:text-[1.7rem] leading-tight carved-title mt-0.5 whitespace-nowrap">📼 Video Store</h2>
              <p className="text-[13px] text-slate-300 leading-snug">Prices come off your clock. It's paused while you shop.</p>
            </div>
            <div className={`shrink-0 rounded-xl ring-2 px-3 py-1.5 text-center bg-crt-950/80 ${clock < 20 ? 'ring-neon-red text-neon-red' : 'ring-[#d8b26a] text-[#e8c98a]'}`} data-testid="store-clock">
              <p className="osd-text text-xs leading-none tracking-widest text-slate-400">YOUR CLOCK</p>
              <p className="font-osd text-4xl leading-none mt-0.5 tabular-nums">{clock}<Sec /></p>
            </div>
          </div>

          <div className="flex gap-1.5" data-testid="store-steps" aria-label={`Step ${step} of 3`}>
            <Step n={1} label="PICK" /><Step n={2} label="CHECK OUT" /><Step n={3} label="DONE" />
          </div>

          <div className="grid grid-cols-3 gap-2" data-testid="store-shelf">
            {shelf.map((t, i) => {
              const k = KIND[t.kind];
              const gone = sold.includes(i);
              const ti = tapeInfo(t, asBought(t, gone));
              // v8.24.1: a charm tape that adds to a set you've started breathes like the charm offers do.
              const boost = t.kind === 'charm' && !gone ? setBoostFor(t.id, charmIds) : null;
              return (
                <button key={`${data.deal}-${i}`} type="button" data-testid="store-tape" onClick={() => { setPick(p => (p === i ? null : i)); setTrading(false); }} aria-pressed={pick === i}
                  data-set={boost?.kind}
                  className={`relative rounded-xl ring-2 ${pick === i ? 'ring-[#ffd57a] shadow-[0_0_16px_rgba(255,213,122,0.45)] -translate-y-0.5' : k.ring} ${k.bg} ${boost ? `set-tape set-tape-${boost.kind}` : ''} px-1.5 pt-2 pb-1.5 flex flex-col items-center text-center min-h-[8.5rem] transition-transform active:scale-95`}>
                  {boost && <span className="set-tape-badge" data-testid="store-set-badge" aria-label={boost.kind === 'complete' ? 'Completes a set' : 'Builds your set'}>🧩</span>}
                  <span className={`osd-text text-[11px] leading-none tracking-wider ${k.text}`}>{k.label}</span>
                  <span className="text-3xl leading-none mt-1.5" aria-hidden="true">{ti?.icon}</span>
                  <span className="text-[13px] leading-tight text-white mt-1 line-clamp-2">{ti?.name}</span>
                  <span className={`mt-auto osd-text text-base leading-none rounded px-1.5 py-0.5 ${gone ? 'bg-neon-green text-crt-950' : 'bg-neon-yellow text-crt-950'}`}>{gone ? '✓ YOURS' : <>−{t.price}<Sec /></>}</span>
                </button>
              );
            })}
          </div>

          <div data-testid="store-detail">
            {!tape || !info ? (
              <p className="parchment-panel text-center font-book text-[17px] px-4 py-5">Take one tape, a few, or none. Each one is yours for the rest of the run: a charm, a PowerPlay, a genre poster or a Collector's Tile.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                <ParchmentRow kind={tapeKind(tape)} icon={info.icon} name={info.name} type={TAPE_TYPE[tape.kind](tape)} text={info.text} fine={info.fine} flavor={info.flavor}
                  glow={detailBoost?.kind}
                  ribbon={detailBoost ? <><span aria-hidden="true">🧩</span> {detailBoost.kind === 'complete' ? 'COMPLETES A SET' : 'BUILDS YOUR SET'} · <b>+{detailBoost.pays} A WORD</b></> : undefined}
                  note={<><span className={KIND[tape.kind].text}>{info.what}</span>{tape.kind === 'charm' && !isSold && <SetNote charmId={tape.id} after={[...charmIds, tape.id]} />}</>} testId="store-card" />
                {tape.kind === 'powerPlay' && pocket && !isSold && <p className="text-neon-yellow text-[14px] leading-snug">This swaps out {pocket.icon} {pocket.name} from your pocket.</p>}
                {isSold && <p className="osd-text text-lg text-neon-green">✓ CHECKED OUT · IT'S YOURS <span className="text-slate-300 font-normal text-sm">(↩ Return it from the receipt until you tap Done)</span></p>}
              </div>
            )}
          </div>

          {trading && (
            <div className="rounded-xl bg-crt-900 ring-1 ring-[#d8b26a]/50 p-3 flex flex-col gap-1.5" data-testid="store-trade-list">
              <p className="text-slate-200 text-[14px] leading-snug">Sell a charm for seconds back: half its price, or all of it if it's upgraded ⭐. Its slot opens up.</p>
              {charms.map((c: Charm) => {
                const up = (gs.charmUpgrades ?? []).includes(c.id);
                return (
                  <button key={c.id} type="button" disabled={!!c.breaks} onClick={() => { onTradeIn(c.id); setTrading(false); }}
                    className="flex items-center justify-between gap-2 rounded-lg bg-crt-950/70 ring-1 ring-white/10 px-2.5 py-2 text-left disabled:opacity-40">
                    <span className="text-[15px] text-white truncate">{c.icon} {c.name}{up ? ' ⭐' : ''}</span>
                    <span className="shrink-0 osd-text text-base text-neon-green">{c.breaks ? "FRAGILE: CAN'T" : <>+{tradeInValue(c, up)}<Sec /></>}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* The receipt folds into one line; open it to return a tape or take back a trade-in (until Done). */}
          <details open className="rounded-md bg-[#f4f0e2] text-[#222] font-mono text-[13px] leading-snug shadow-inner" data-testid="store-receipt">
            <summary className="flex justify-between gap-2 px-3 py-2 cursor-pointer list-none font-bold [&::-webkit-details-marker]:hidden">
              <span>🧾 RECEIPT · {lines.length ? `${lines.length} ${lines.length === 1 ? 'LINE' : 'LINES'}` : 'EMPTY'}</span>
              <span>{startClock} → {clock} sec ▾</span>
            </summary>
            <div className="px-3 pb-2">
              <div className="border-t border-dashed border-[#888] mb-1" />
              {lines.length === 0 ? <p>NOTHING CHECKED OUT YET</p> : lines.map((l, i) => {
                // v7.96.10 / v7.100.4 (the owner's asks): a trade-in can be taken back, and a checkout returned, until Done.
                const block = l.trade ? takeBackBlock(l, clock, charms) : null;
                return (
                  <div key={i} className="py-1">
                    <p className="flex justify-between gap-2"><span className="truncate">{l.t}</span><span className="shrink-0">{l.d > 0 ? '+' : '−'}{Math.abs(l.d)} sec</span></p>
                    {l.rent && (() => {
                      const why = returnBlock(l, gs);
                      return (
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span className="text-[12px] text-[#555] leading-tight">{why ?? `Return it and get your ${-l.d} sec back.`}</span>
                          <button type="button" data-testid="store-return" disabled={!!why} onClick={() => onUndoTrade(i)}
                            className="shrink-0 rounded border-2 border-[#222] bg-white px-2 py-0.5 font-bold text-[13px] active:scale-95 disabled:opacity-40">↩ RETURN</button>
                        </div>
                      );
                    })()}
                    {l.trade && (
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span className="text-[12px] text-[#555] leading-tight">{block ?? `It goes back in a slot for −${l.d} sec.`}</span>
                        <button type="button" data-testid="store-take-back" disabled={!!block} onClick={() => onUndoTrade(i)}
                          className="shrink-0 rounded border-2 border-[#222] bg-white px-2 py-0.5 font-bold text-[13px] active:scale-95 disabled:opacity-40">↩ TAKE BACK</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </details>
        </div>
      </div>

      {/* The fixed bar: a hint, the next step, and three small tools. */}
      <div className="shrink-0 leather-bar px-3 pt-2.5 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-md mx-auto flex flex-col gap-2">
          <p className={`text-center text-[14px] font-semibold leading-snug ${blockedBy ? 'text-neon-red' : 'text-[#ffe2a0]'}`} data-testid={blockedBy ? 'store-blocked' : 'store-hint'}>{hint}</p>
          {canCheckOut ? (
            <>
              {/* v7.107.2 (the owner's ask: a picked tape felt locked in): putting it back is as big as checking out. */}
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
                <ArcadeButton variant="outline" color="yellow" size="md" className="w-full !px-1" data-testid="store-put-back" onClick={() => setPick(null)}>
                  ↩ Put back
                </ArcadeButton>
                <ArcadeButton color="green" size="md" className="w-full !px-1" data-testid="store-rent" disabled={!!blockedBy} onClick={() => onRent(pick!)}>
                  ▶ Check out −{tape!.price}<Sec />
                </ArcadeButton>
              </div>
              <button type="button" data-testid="store-leave" onClick={onLeave} className="text-[14px] text-slate-300 underline underline-offset-4 mx-auto">
                {lines.length ? "✓ I'm done, back to play" : `🚪 Walk out with nothing (+${walkPts} pts)`}
              </button>
            </>
          ) : (
            <ArcadeButton color="yellow" size="lg" className={`w-full ${lines.length ? 'brass-breathe' : ''}`} data-testid="store-leave" onClick={onLeave}>
              {lines.length ? '✓ Done · back to play' : `🚪 Walk out · +${walkPts} pts`}
            </ArcadeButton>
          )}
          <div className="grid grid-cols-3 gap-2">
            <button type="button" data-testid="store-restock" disabled={!canAfford(clock, restock)} onClick={() => { setPick(null); onRestock(); }}
              className="rounded-lg ring-1 ring-[#6b4524] bg-black/30 py-1.5 text-center disabled:opacity-40">
              <span className="block text-[13px] font-bold text-slate-100">🔄 Restock</span><span className="block text-[12px] text-slate-400">−{restock}<Sec /></span>
            </button>
            <button type="button" data-testid="store-trade" disabled={!charms.some(c => !c.breaks)} onClick={() => setTrading(t => !t)}
              className={`rounded-lg ring-1 py-1.5 text-center disabled:opacity-40 ${trading ? 'tab-on ring-[#7a5418]' : 'ring-[#6b4524] bg-black/30'}`}>
              <span className={`block text-[13px] font-bold ${trading ? '' : 'text-slate-100'}`}>💵 Trade in</span><span className={`block text-[12px] ${trading ? '' : 'text-slate-400'}`}>sell a charm</span>
            </button>
            <button type="button" data-testid="store-gear" onClick={onGear}
              className="rounded-lg ring-1 ring-[#6b4524] bg-black/30 py-1.5 text-center">
              <span className="block text-[13px] font-bold text-slate-100">🎒 Gear</span><span className="block text-[12px] text-slate-400">{charms.length}/{CHARM_SLOTS} charms</span>
            </button>
          </div>
        </div>
      </div>
      {intro && <StoreIntro onOk={() => { markIntro('store'); setIntro(false); }} />}
    </div>
  );
};

export default VideoStore;
