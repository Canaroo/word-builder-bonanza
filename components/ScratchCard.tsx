import { EventFrame } from './EventCard';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { SCRATCH } from '../config/gameplay';
import { CHARMS_LIST } from '../data/charms';
import { POWER_PLAYS_LIST } from '../data/powerPlays';
import { prizeFor } from '../services/rules';
import { collectorInfo, COLLECTOR_RULE } from '../data/videoStore';
import { safeFirstScratch, skullOdds, withoutShards, type ScratchPrize } from '../services/scratch';
import { soundService } from '../services/soundService';
import ArcadeButton from './ArcadeButton';
import { Sec } from './Seconds';

// Scratch-off ticket (v7.66.0, the owner's design): dealt at levels 4, 7 and 11 (where the Fork
// was). Scratch a square to win what's under it; each new scratch REPLACES the prize you hold, so
// bank when you like it. Two squares hide a skull, which wipes it. The first scratch is safe.
// The deal comes in the pop-up's data (rolled once); scratched squares are saved, so a quit can't redo it.

const charmById = (id: string) => CHARMS_LIST.find(c => c.id === id);
const ppById = (id: string) => POWER_PLAYS_LIST.find(p => p.id === id);

/** The prize as the player reads it: a big line and a small kind label. */
export const scratchLabel = (p: ScratchPrize, level: number): { icon: string; big: React.ReactNode; small: string; plain: string } => {
  switch (p.kind) {
    case 'points': { const n = prizeFor(p.amount, level); return { icon: '💰', big: `+${n}`, small: 'POINTS', plain: `+${n} points` }; }
    case 'time': return { icon: '⏱️', big: <>+{p.amount}<Sec /></>, small: 'TIME', plain: `+${p.amount} seconds` };
    case 'shuffle': return { icon: '🔀', big: `+${p.amount}`, small: p.amount === 1 ? 'SHUFFLE' : 'SHUFFLES', plain: `+${p.amount} ${p.amount === 1 ? 'shuffle' : 'shuffles'}` };
    case 'challenge': return { icon: '🤔', big: `+${p.amount}`, small: 'STUCK?', plain: `+${p.amount} STUCK? check${p.amount > 1 ? 's' : ''}` };
    case 'charm': { const c = charmById(p.id); return { icon: c?.icon ?? '🍀', big: c?.name ?? 'Charm', small: 'CHARM', plain: `the ${c?.name ?? 'charm'} charm` }; }
    case 'powerplay': { const pp = ppById(p.id); return { icon: pp?.icon ?? '⚡', big: pp?.name ?? 'PowerPlay', small: 'POWERPLAY', plain: `the ${pp?.name ?? ''} PowerPlay` }; }
    case 'tile': { const t = collectorInfo(p.id); return { icon: t?.icon ?? '💿', big: t?.name ?? "Collector's Tile", small: "COLLECTOR'S TILE", plain: `the ${t?.name ?? "Collector's Tile"}` }; }
    default: return { icon: '💀', big: 'SKULL', small: '', plain: 'a skull' };
  }
};

// v8.20.0 (the owner's ask: it should feel like scratching): each covered square is a silver foil on a
// canvas that the player rubs off with a finger. The square is committed (and saved) on the first
// touch, so a quit can't reroll it, and nothing is "held" until enough silver is gone (FOIL_CLEAR):
// then the rest falls away and the prize lands. A keyboard press (or a test's click) reveals it at once.
export const FOIL_CLEAR = 0.42;   // share of the silver rubbed off that finishes the reveal
const FOIL_RELEASE = 0.28;        // lifting the finger past this much also finishes it
const FOIL_BRUSH = 0.2;           // brush width as a share of the square's width
// jsdom has no canvas (it logs an error on getContext); the card falls back to tap-to-reveal there.
const NO_CANVAS = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);

const drawFoil = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#d9dce3'); g.addColorStop(0.45, '#9aa1ad'); g.addColorStop(0.55, '#eceef2'); g.addColorStop(1, '#a3a9b5');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // Grain: tiny light and dark flecks, like the real latex.
  for (let k = 0; k < (w * h) / 40; k++) {
    ctx.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${0.15 + Math.random() * 0.25})` : `rgba(60,66,80,${0.08 + Math.random() * 0.15})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
  }
  const s = w / 90;
  ctx.fillStyle = 'rgba(40,44,56,0.62)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(12 * s)}px Poppins, sans-serif`;
  ctx.fillText('SCRATCH', w / 2, h / 2 - 7 * s);
  ctx.font = `600 ${Math.round(9 * s)}px Poppins, sans-serif`;
  ctx.fillStyle = 'rgba(40,44,56,0.45)';
  ctx.fillText('★ RUB ME ★', w / 2, h / 2 + 9 * s);
};

const Foil: React.FC<{ onStart: () => boolean; onCleared: () => void }> = ({ onStart, onCleared }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const st = useRef({ ok: false, started: false, down: false, done: false, last: null as null | { x: number; y: number }, moves: 0, noise: 0 });
  const [gone, setGone] = useState(false);
  const cleared = useRef(onCleared); cleared.current = onCleared;
  useLayoutEffect(() => {
    const c = ref.current; if (!c || NO_CANVAS) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.max(1, Math.round(c.offsetWidth * dpr)); c.height = Math.max(1, Math.round(c.offsetHeight * dpr));
    const ctx = c.getContext('2d'); if (!ctx) return;
    drawFoil(ctx, c.width, c.height);
    st.current.ok = true;
  }, []);
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget, r = c.getBoundingClientRect(); // the card may be scaled mid-entrance
    return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * c.width, y: ((e.clientY - r.top) / Math.max(1, r.height)) * c.height };
  };
  const rub = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const c = ref.current; const ctx = c?.getContext('2d'); if (!c || !ctx) return;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = c.width * FOIL_BRUSH;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x + 0.01, b.y); ctx.stroke();
  };
  const share = () => {
    const c = ref.current; const ctx = c?.getContext('2d'); if (!c || !ctx) return 0;
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let clear = 0, n = 0;
    for (let i = 3; i < d.length; i += 4 * 5) { n++; if (d[i] < 40) clear++; }
    return n ? clear / n : 0;
  };
  const finish = () => {
    const s = st.current; if (s.done) return; s.done = true; s.down = false;
    setGone(true);
    window.setTimeout(() => cleared.current(), 200); // let the last of the silver fall away first
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = st.current; if (s.done) return;
    if (!s.started) { if (!onStart()) return; s.started = true; }
    if (!s.ok) { finish(); return; } // no canvas: a touch reveals it
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ }
    s.down = true; s.last = point(e); rub(s.last, s.last);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = st.current; if (!s.down || s.done || !s.last) return;
    const p = point(e); rub(s.last, p); s.last = p;
    const now = performance.now();
    if (now - s.noise > 70) { s.noise = now; soundService.playScratch(); soundService.haptic(4); }
    if (++s.moves % 4 === 0 && share() >= FOIL_CLEAR) finish();
  };
  const up = () => {
    const s = st.current; if (!s.down) return; s.down = false;
    if (share() >= FOIL_RELEASE) finish();
  };
  return (
    <canvas ref={ref} data-testid="scratch-foil" aria-hidden="true"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      className={`absolute inset-0 w-full h-full rounded-lg touch-none transition-opacity duration-200 ${gone ? 'opacity-0 pointer-events-none' : ''} ${NO_CANVAS ? 'pointer-events-none' : ''}`} />
  );
};

interface Saved { opened?: number[]; squares?: ScratchPrize[]; banked?: boolean }

const ScratchCard: React.FC<{
  level: number;
  squares: ScratchPrize[];
  saved?: Saved;
  onSave?: (key: string, value: unknown) => void;
  onDone: (prize: ScratchPrize | null) => void;
}> = ({ level, squares: dealt, saved, onSave, onDone }) => {
  const [squares, setSquares] = useState<ScratchPrize[]>(() => withoutShards(saved?.squares ?? dealt));
  const [opened, setOpened] = useState<number[]>(saved?.opened ?? []);
  const [done, setDone] = useState(false);
  // v7.67.3 (the owner's ask): after a bank, the rest of the card turns over so you see what you passed up.
  const [banked, setBanked] = useState<boolean>(!!saved?.banked);
  // v7.67.4 (the owner's ask): tap a turned-over charm or PowerPlay to read what it does.
  const [info, setInfo] = useState<number | null>(null);
  // v8.20.0: the square being rubbed: committed and saved, but its prize isn't held until the silver is off.
  const [pending, setPending] = useState<number | null>(null);
  const squaresRef = useRef(squares); squaresRef.current = squares;
  const shown = pending === null ? opened : opened.filter(x => x !== pending);
  const last = shown.length ? shown[shown.length - 1] : -1;
  const held = last >= 0 ? squares[last] : null;
  const busted = held?.kind === 'skull';
  const { skulls, left } = skullOdds(squares, shown);
  const prizesLeft = left - skulls;
  const heldLabel = held && !busted ? scratchLabel(held, level) : null;
  // v8.11.7: a named prize (charm, PowerPlay, tile) is already shown big above, and its name ran off the button.
  const heldShort = held && (held.kind === 'charm' || held.kind === 'powerplay' || held.kind === 'tile') ? 'it' : heldLabel?.plain;
  const revealAll = banked || busted;
  const infoSq = info !== null ? squares[info] : null;
  const infoItem = infoSq?.kind === 'charm' ? (() => { const c = charmById(infoSq.id); return c && { kind: 'CHARM', icon: c.icon, name: c.name, description: c.description, flavor: c.flavorText }; })()
    : infoSq?.kind === 'tile' ? (() => { const t = collectorInfo(infoSq.id); return t && { kind: "COLLECTOR'S TILE", icon: t.icon, name: t.name, description: `${t.text} ${COLLECTOR_RULE}`, flavor: t.flavor }; })()
    : infoSq?.kind === 'powerplay' ? (() => { const p = ppById(infoSq.id); return p && { kind: 'POWERPLAY', icon: p.icon, name: p.name, description: p.description, flavor: p.flavorText }; })()
    : null;
  const bank = () => { if (done || !held || busted || pending !== null) return; soundService.playTileClick(); setBanked(true); onSave?.('banked', true); };

  /** Commit a square (the first touch): saved at once, so a quit can't reroll it. */
  const commit = (i: number): boolean => {
    if (done || busted || banked || opened.includes(i) || pending !== null) return false;
    if (opened.length === 0) {
      const next = safeFirstScratch(squares, i); // the first scratch is always safe
      if (next !== squares) { setSquares(next); squaresRef.current = next; onSave?.('squares', next); }
    }
    const o = [...opened, i];
    setOpened(o); onSave?.('opened', o);
    setPending(i);
    return true;
  };
  /** The silver is off: the prize lands. */
  const reveal = (i: number) => {
    setPending(p => (p === i ? null : p));
    if (squaresRef.current[i]?.kind === 'skull') { soundService.playInvalidWord(); try { navigator.vibrate?.([60, 30, 60]); } catch { /* */ } }
    else { soundService.playTileClick(); try { navigator.vibrate?.(10); } catch { /* */ } }
  };
  /** Keyboard (or a script's click): scratch it all at once. */
  const scratch = (i: number) => {
    if (pending === i) { reveal(i); return; }
    if (commit(i)) reveal(i);
  };
  const finish = (prize: ScratchPrize | null) => { if (done) return; setDone(true); onDone(prize); };

  return (
    <EventFrame theme="gold" kicker={`Level ${level} · Lucky ticket`} title="🎟️ Scratch-off" label="Scratch-off ticket">
        {info !== null && infoItem ? (
          <div className="parchment-panel w-full px-3 py-2 text-left relative" data-testid="scratch-info" aria-live="polite">
            <button type="button" onClick={() => setInfo(null)} className="absolute top-1 right-2 text-slate-300 text-lg leading-none px-1" aria-label="Close the description">✕</button>
            <p className="osd-text text-sm leading-none text-[#e8c98a]">{infoItem.kind}</p>
            <p className="font-display text-base text-white leading-tight mt-1 pr-5">{infoItem.icon} {infoItem.name}</p>
            <p className="font-book text-[17px] text-slate-200 leading-snug mt-1">{infoItem.description}</p>
            {infoItem.flavor && <p className="pc-flavor text-[14.5px] leading-snug mt-1">{infoItem.flavor}</p>}
          </div>
        ) : (
        <p className="text-slate-300 text-sm leading-snug">
          Rub the silver off a square to win what's under it. <strong className="text-white">Each new scratch replaces your prize</strong>, so stop when you like what you're holding.
          {' '}{SCRATCH.skulls} squares hide a 💀 that wipes it. Your first scratch is always safe.
        </p>
        )}

        {/* What you'd walk away with right now. */}
        <div className={`w-full rounded-xl px-3 py-2 ring-2 ${busted ? 'ring-neon-red bg-neon-red/10' : held ? 'ring-neon-green bg-neon-green/10' : 'ring-white/15 bg-crt-950/70'}`} data-testid="scratch-held" aria-live="polite">
          <p className="osd-text text-sm leading-none text-slate-400">{busted ? 'BUSTED' : banked ? 'YOU BANKED' : pending !== null ? 'SCRATCHING…' : "YOU'RE HOLDING"}</p>
          <p className="font-display text-xl leading-tight text-white mt-1">
            {busted ? '💀 Nothing this time' : heldLabel ? <>{heldLabel.icon} {heldLabel.big} <span className="osd-text text-base text-slate-300">{heldLabel.small}</span></> : <span className="text-slate-500">{pending !== null ? 'Keep rubbing!' : 'Nothing yet: scratch one!'}</span>}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 w-full max-w-[18rem]">
          {squares.map((sq, i) => {
            const committed = opened.includes(i);
            const rubbing = pending === i;
            const isOpen = committed && !rubbing;
            const missed = !committed && revealAll; // turned over after the bank or the bust
            const covered = !committed && !revealAll; // still under the silver
            const isHeld = i === last && !busted;
            const lbl = scratchLabel(sq, level);
            const readable = sq.kind === 'charm' || sq.kind === 'powerplay' || sq.kind === 'tile';
            return (
              <button key={i} type="button" data-testid="scratch-square" disabled={!rubbing && ((!(readable && (isOpen || missed)) && (isOpen || busted || banked || done)) || (covered && pending !== null))}
                onClick={e => { if (readable && (isOpen || missed)) { setInfo(info === i ? null : i); return; } if (e.detail === 0 || NO_CANVAS) scratch(i); }} aria-label={rubbing ? `Scratching square ${i + 1}` : isOpen ? `Square ${i + 1}: ${lbl.plain}` : missed ? `Square ${i + 1}, not scratched: ${lbl.plain}` : `Scratch square ${i + 1}`}
                className={`relative overflow-hidden aspect-square rounded-lg flex flex-col items-center justify-center px-1 select-none ${
                  missed ? `bg-crt-950/60 border-2 border-dashed ${sq.kind === 'skull' ? 'border-neon-red/60' : 'border-white/40'} opacity-75 level-stage-in`
                  : covered ? 'bg-[linear-gradient(135deg,#d6d9e0_0%,#9aa1ad_45%,#e8eaef_55%,#a3a9b5_100%)] text-crt-900 shadow-inner ring-1 ring-white/50'
                  : rubbing ? (sq.kind === 'skull' ? 'bg-[#3a0d0d] ring-2 ring-white/50' : 'bg-[#0f2a18] ring-2 ring-white/50')
                  : sq.kind === 'skull' ? 'bg-neon-red/20 ring-2 ring-neon-red'
                  : isHeld ? 'bg-neon-green/20 ring-2 ring-neon-green' : 'bg-crt-950/80 ring-1 ring-white/10 opacity-50'}`}>
                {covered ? (
                  <span className="osd-text text-lg leading-none text-crt-900/70">SCRATCH</span>
                ) : (
                  <>
                    <span className="text-2xl leading-none" aria-hidden="true">{lbl.icon}</span>
                    {sq.kind !== 'skull' && (sq.kind === 'charm' || sq.kind === 'powerplay' || sq.kind === 'tile'
                      ? <span className="text-[10px] leading-tight text-white line-clamp-2 mt-0.5">{lbl.big}</span>
                      : <span className="font-display text-sm leading-tight text-white mt-0.5">{lbl.big}</span>)}
                    {missed && <span className="osd-text text-xs leading-none text-slate-400 mt-0.5">{sq.kind === 'skull' ? 'DODGED' : 'MISSED'}</span>}
                    {readable && !rubbing && <span className={`osd-text text-xs leading-none mt-0.5 ${info === i ? 'text-[#e8c98a]' : 'text-[#e8c98a]/80'}`}>ⓘ READ</span>}
                  </>
                )}
                {(covered || rubbing) && !done && <Foil onStart={() => (rubbing ? true : commit(i))} onCleared={() => reveal(i)} />}
              </button>
            );
          })}
        </div>

        {revealAll && (
          <p className="text-slate-300 text-sm leading-snug" aria-live="polite">{busted ? "Here's what was under the rest of the card." : "Here's what you passed up. No regrets: you walked away with a prize."}</p>
        )}
        {!revealAll && (
          <p className="osd-text text-base leading-tight text-slate-300">
            {pending !== null ? 'RUB OFF THE SILVER!' : opened.length === 0 ? 'FIRST SCRATCH IS SAFE · RUB A SQUARE' : prizesLeft > 0 ? `NEXT SCRATCH: ${skulls} 💀 IN ${left} SQUARES` : 'NO PRIZES LEFT TO SCRATCH'}
          </p>
        )}

        {busted ? (
          <ArcadeButton color="red" className="w-full" onClick={() => finish(null)}>Tear it up</ArcadeButton>
        ) : banked && held ? (
          <ArcadeButton color="green" className="w-full" onClick={() => finish(held)}>Take {heldShort} ▶</ArcadeButton>
        ) : held && pending === null ? (
          <ArcadeButton color="green" className="w-full" onClick={bank}>✋ Bank it{heldShort === 'it' ? '' : `: ${heldShort}`}</ArcadeButton>
        ) : null}
    </EventFrame>
  );
};

export default ScratchCard;
