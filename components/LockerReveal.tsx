// The end-of-run locker reveal (v7.110.0, the owner's design). After Game Over, if the run won Boss Bling
// or earned flair, the locker slides in: the dial spins, the door clangs open, a button flips out and is
// pinned onto the jacket (CLICK!), then each sticker rises out, the door slams and it's slapped onto the
// door (WHAM!). Hardest flair last. Every main button waits 1 s (the tap guard), so a player still
// tapping the board can't skip it.
import React, { useEffect, useRef, useState } from 'react';
import { flairById, FLAIR_TIER_LABEL, rateText, flairForYear, yearOf, type Flair, type FlairYear } from '../data/flair';
import { bossById, type Boss } from '../data/bosses';
import { LockerDoor, type LockerData } from './Locker';
import { FlairSticker, BlingFace, BlingCoin, RIM_LABEL, stickerSpot } from './LockerArt';
import type { BlingWin } from '../services/flair';
import ArcadeButton from './ArcadeButton';
import { soundService } from '../services/soundService';

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, reduced() ? 0 : ms));
const TIER_ORDER = { easy: 0, mid: 1, hard: 2 } as const;
const TIER_CHIP = { easy: 'lk-tier-easy', mid: 'lk-tier-mid', hard: 'lk-tier-hard', early: 'lk-tier-easy', late: 'lk-tier-hard' } as const;

export type Step =
  | { kind: 'bling'; boss: Boss; win: BlingWin }
  | { kind: 'flair'; flair: Flair };

/**
 * v8.1.0 (the owner: a big first run meant 39 animations to tap through). From this many items, the reveal plays
 * the rarest one in full, then asks: see the rest one by one, or stick them all on at once.
 */
export const REVEAL_CHOICE_FROM = 3;
const BLING_RANK = { early: 0, mid: 1, late: 2 } as const;
/** How rare an item is: easy/early 0, mid 1, hard/late 2; later school years count a little more, and a tie goes to the boss pin. */
export const revealRank = (s: Step): number => s.kind === 'bling' ? BLING_RANK[s.boss.tier] + 0.05 : TIER_ORDER[s.flair.tier] + (yearOf(s.flair) - 1) * 0.01;
/** The reveal's order: the rarest item first (the showcase), then boss pins, then stickers easiest to hardest. */
export const revealOrder = (steps: readonly Step[]): Step[] => {
  if (steps.length < 2) return steps.slice();
  let best = 0;
  steps.forEach((st, i) => { if (revealRank(st) > revealRank(steps[best])) best = i; });
  return [steps[best], ...steps.filter((_, i) => i !== best)];
};
const nameOf = (s: Step) => s.kind === 'bling' ? `I Beat ${s.boss.name}` : s.flair.name;
const countText = (list: readonly Step[]) => {
  const pins = list.filter(x => x.kind === 'bling').length, stickers = list.length - pins;
  return [pins ? `${pins} boss pin${pins > 1 ? 's' : ''}` : '', stickers ? `${stickers} sticker${stickers > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ');
};

export const LockerReveal: React.FC<{
  locker: LockerData;
  newFlair: readonly string[];
  newBling: readonly BlingWin[];
  onDone: () => void;
  onOpenLocker: () => void;
}> = ({ locker, newFlair, newBling, onDone, onOpenLocker }) => {
  const steps: Step[] = revealOrder([
    ...newBling.map(win => ({ kind: 'bling' as const, boss: bossById(win.id)!, win })).filter(s => s.boss),
    ...newFlair.map(id => flairById(id)).filter((f): f is Flair => !!f)
      .sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]).map(flair => ({ kind: 'flair' as const, flair })),
  ]);
  const [hideFlair, setHideFlair] = useState<string[]>(() => newFlair.slice());
  const [hideBling, setHideBling] = useState<string[]>(() => newBling.map(b => b.id));
  const [index, setIndex] = useState(-1);
  // The sticker sheet on the door: the one the current sticker belongs to (v7.111).
  const [year, setYear] = useState<FlairYear>(1);
  const [phase, setPhase] = useState<'intro' | 'card' | 'flying' | 'choice' | 'done'>('intro');
  // 'all': the player chose to see every item (after the choice, or with fewer than REVEAL_CHOICE_FROM).
  const [seeAll, setSeeAll] = useState(false);
  const [armed, setArmed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const present = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const go = useRef<() => void>(() => {});
  useEffect(() => () => { alive.current = false; }, []);

  const step = index >= 0 ? steps[index] : null;
  const door = () => stage.current?.querySelector('.lk-door') as HTMLElement | null;
  const lock = () => stage.current?.querySelector('.lk-lock') as HTMLElement | null;

  const openDoor = async () => {
    const d = door();
    if (!d || d.classList.contains('lk-open')) return;
    const l = lock();
    if (l) { l.classList.remove('lk-spin'); void l.offsetWidth; l.classList.add('lk-spin'); }
    soundService.playUIClick();
    await wait(800);
    d.classList.remove('lk-slam'); d.classList.add('lk-open');
    soundService.playShimmer?.();
    await wait(450);
  };

  // Show step i: open the door, raise the item, then the card (its button wakes after 1 s).
  const show = async (i: number) => {
    const s = steps[i];
    if (!s) { setPhase('done'); return; }
    setIndex(i); setPhase('intro'); setArmed(false);
    if (s.kind === 'flair') setYear(yearOf(s.flair));
    await openDoor();
    if (!alive.current) return;
    present.current?.classList.remove('lk-up'); void present.current?.offsetWidth;
    present.current?.classList.add('lk-up');
    await wait(s.kind === 'bling' ? 900 : 500);
    if (!alive.current) return;
    setPhase('card');
    await wait(1000);
    if (alive.current) setArmed(true);
  };

  // The item flies to its spot: a button onto the jacket (door open), a sticker onto the door (door slams).
  const place = async () => {
    if (!step || !root.current || !stage.current || !present.current) return;
    setPhase('flying'); setArmed(false);
    soundService.playUIClick();
    const isBling = step.kind === 'bling';
    if (!isBling) { const d = door(); if (d) { d.classList.add('lk-slam'); d.classList.remove('lk-open'); } await wait(200); }
    const target = stage.current.querySelector(isBling ? `.lk-pin[data-boss="${step.boss.id}"]` : `.lk-slot[data-flair="${step.flair.id}"]`) as HTMLElement | null;
    const rootR = root.current.getBoundingClientRect(), from = present.current.getBoundingClientRect();
    const to = target?.getBoundingClientRect() ?? from;
    const fly = document.createElement('div');
    fly.className = 'lk-fly';
    Object.assign(fly.style, { left: `${from.left - rootR.left}px`, top: `${from.top - rootR.top}px`, width: `${from.width}px`, height: `${from.width}px` });
    // The flying copy is the same art, cloned from the presented item.
    const art = present.current.querySelector(isBling ? '.lk-coin-face svg' : 'svg');
    if (art) fly.appendChild(art.cloneNode(true));
    root.current.appendChild(fly);
    present.current.classList.remove('lk-up');
    present.current.style.opacity = '0';
    const dx = (to.left + to.width / 2) - (from.left + from.width / 2), dy = (to.top + to.height / 2) - (from.top + from.width / 2), sc = to.width / Math.max(1, from.width);
    const r = isBling ? 0 : stickerSpot(flairForYear(yearOf(step.flair)).findIndex(f => f.id === step.flair.id)).r;
    const frames = isBling
      ? [{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * .5}px,${dy * .5 - 60}px) scale(${(1 + sc) / 1.4}) rotate(-20deg)`, offset: .55 }, { transform: `translate(${dx}px,${dy}px) scale(${sc})` }]
      : [{ transform: 'translate(0,0) scale(1) rotate(-4deg)' }, { transform: `translate(${dx * .6}px,${dy * .6 - 40}px) scale(${(1 + sc) / 1.6}) rotate(200deg)`, offset: .6 }, { transform: `translate(${dx}px,${dy}px) scale(${sc}) rotate(${360 + r}deg)` }];
    try { await fly.animate(frames, { duration: reduced() ? 1 : isBling ? 560 : 520, easing: 'cubic-bezier(.45,0,.75,.45)', fill: 'forwards' }).finished; } catch { /* no WAAPI */ }
    fly.remove();
    if (present.current) present.current.style.opacity = '';
    if (!alive.current) return;
    if (isBling) setHideBling(h => h.filter(id => id !== step.boss.id)); else setHideFlair(h => h.filter(id => id !== step.flair.id));
    // Impact: the word, sparkles or dust, a jiggle or a shake.
    await new Promise(requestAnimationFrame);
    const placed = stage.current?.querySelector(isBling ? `.lk-pin[data-boss="${step.boss.id}"]` : `.lk-slot[data-flair="${step.flair.id}"]`) as HTMLElement | null;
    placed?.classList.add(isBling ? 'lk-pop' : 'lk-slap');
    const cx = to.left - rootR.left + to.width / 2, cy = to.top - rootR.top + to.height / 2;
    const bang = document.createElement('div');
    bang.className = `lk-bang ${isBling ? 'lk-bang-click' : 'lk-bang-wham'}`;
    bang.textContent = isBling ? 'CLICK!' : 'WHAM!';
    Object.assign(bang.style, { left: `${cx}px`, top: `${cy - (isBling ? 26 : 30)}px` });
    root.current?.appendChild(bang);
    if (!reduced()) for (let k = 0; k < (isBling ? 8 : 10); k++) {
      const bit = document.createElement('div');
      bit.className = isBling ? 'lk-spark' : 'lk-dust';
      if (isBling) bit.textContent = '✦';
      const a = k / (isBling ? 8 : 10) * Math.PI * 2;
      Object.assign(bit.style, { left: `${cx - 5}px`, top: `${cy - 6}px` });
      root.current?.appendChild(bit);
      bit.animate([{ transform: 'translate(0,0) scale(.5)', opacity: 1 }, { transform: `translate(${Math.cos(a) * 44}px,${Math.sin(a) * 44}px) scale(1.1)`, opacity: 0 }], { duration: 650, easing: 'ease-out' }).finished.then(() => bit.remove(), () => bit.remove());
    }
    const shaker = isBling ? stage.current?.querySelector('.lk-jacket') : stage.current?.querySelector('.lk-locker');
    const cls = isBling ? 'lk-jiggle' : 'lk-shake';
    if (shaker) { shaker.classList.remove(cls); void (shaker as HTMLElement).offsetWidth; shaker.classList.add(cls); }
    soundService.playMilestone?.();
    soundService.haptic?.(isBling ? 20 : 35);
    await wait(950);
    bang.remove();
    if (!alive.current) return;
    // After the showcase, a big haul asks first (v8.1.0).
    if (index === 0 && steps.length >= REVEAL_CHOICE_FROM && !seeAll) { setPhase('choice'); return; }
    show(index + 1);
  };
  go.current = place;

  // "Stick them all on" (v8.1.0): every item still waiting lands in one quick beat: the pins click onto the
  // jacket together (door open), then the door slams and the stickers land with one WHAM. About 1.5 sec.
  const landAll = async (from: number) => {
    const rest = steps.slice(from);
    setPhase('flying'); setArmed(false);
    if (present.current) present.current.style.opacity = '0';
    const burst = async (isBling: boolean) => {
      await new Promise(requestAnimationFrame);
      const sel = isBling ? '.lk-pin' : '.lk-slot';
      const ids = rest.filter(x => x.kind === (isBling ? 'bling' : 'flair')).map(x => x.kind === 'bling' ? x.boss.id : x.flair.id);
      ids.forEach(id => stage.current?.querySelector(`${sel}[data-${isBling ? 'boss' : 'flair'}="${id}"]`)?.classList.add(isBling ? 'lk-pop' : 'lk-slap'));
      const shaker = isBling ? stage.current?.querySelector('.lk-jacket') : stage.current?.querySelector('.lk-locker');
      const cls = isBling ? 'lk-jiggle' : 'lk-shake';
      if (shaker) { shaker.classList.remove(cls); void (shaker as HTMLElement).offsetWidth; shaker.classList.add(cls); }
      if (root.current && stage.current) {
        const rootR = root.current.getBoundingClientRect(), st = stage.current.getBoundingClientRect();
        const bang = document.createElement('div');
        bang.className = `lk-bang ${isBling ? 'lk-bang-click' : 'lk-bang-wham'}`;
        bang.textContent = isBling ? `CLICK ×${ids.length}!` : `WHAM ×${ids.length}!`;
        Object.assign(bang.style, { left: `${st.left - rootR.left + st.width / 2}px`, top: `${st.top - rootR.top + st.height * 0.4}px` });
        root.current.appendChild(bang);
        setTimeout(() => bang.remove(), reduced() ? 0 : 900);
      }
      soundService.playMilestone?.();
      soundService.haptic?.(isBling ? 20 : 35);
    };
    const pins = rest.filter(x => x.kind === 'bling'), stickers = rest.filter(x => x.kind === 'flair');
    if (pins.length) {
      await openDoor();
      if (!alive.current) return;
      setHideBling(h => h.filter(id => !pins.some(x => x.kind === 'bling' && x.boss.id === id)));
      await burst(true);
      await wait(stickers.length ? 650 : 900);
      if (!alive.current) return;
    }
    if (stickers.length) {
      // The door shows the sheet of the rarest sticker that's landing.
      const top = stickers.reduce((a, b) => revealRank(b) > revealRank(a) ? b : a);
      if (top.kind === 'flair') setYear(yearOf(top.flair));
      const d = door(); if (d) { d.classList.add('lk-slam'); d.classList.remove('lk-open'); }
      await wait(200);
      setHideFlair(h => h.filter(id => !stickers.some(x => x.kind === 'flair' && x.flair.id === id)));
      await burst(false);
      await wait(900);
    }
    if (present.current) present.current.style.opacity = '';
    if (alive.current) setPhase('done');
  };

  useEffect(() => { const t = setTimeout(() => show(0), reduced() ? 0 : 450); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const count = steps.length;
  const blingCount = newBling.length, flairCount = steps.length - blingCount;
  const summary = [blingCount ? `${blingCount} button${blingCount > 1 ? 's' : ''} on your jacket` : '', flairCount ? `${flairCount} sticker${flairCount > 1 ? 's' : ''} on your door` : ''].filter(Boolean).join(' and ');

  return (
    <div ref={root} className="lk-reveal" role="dialog" aria-modal="true" aria-label="Your locker" data-testid="locker-reveal">
      <div className="lk-kick">{phase === 'done' || phase === 'choice' ? 'YOUR LOCKER' : step?.kind === 'bling' ? `BOSS BLING${count > 1 ? ` · ${index + 1} OF ${count}` : ''}` : `NEW FLAIR${count > 1 ? ` · ${index + 1} OF ${count}` : ''}`}</div>
      <div className="lk-big">{phase === 'done' ? 'All pinned and stuck!' : phase === 'choice' ? 'What a haul!' : step?.kind === 'bling' ? 'You beat a boss!' : index > 0 && steps[index - 1]?.kind === 'flair' ? 'And another one!' : 'You earned flair!'}</div>
      <div ref={stage} className="lk-stage">
        <LockerDoor locker={locker} hideFlair={hideFlair} hideBling={hideBling} year={year} />
        <div ref={present} className="lk-present" aria-hidden="true">
          {step?.kind === 'bling' && <BlingCoin key={`b-${index}`} boss={step.boss} facts={{ ...step.win }} className="lk-flip" />}
          {step?.kind === 'flair' && <FlairSticker key={`f-${index}`} flair={step.flair} />}
        </div>
      </div>
      {phase === 'card' && step && (
        <div className="lk-card" data-testid="locker-reveal-card">
          {step.kind === 'bling' ? <>
            <div><span className={`lk-tier ${TIER_CHIP[step.boss.tier]}`}>{RIM_LABEL[step.boss.tier]}</span></div>
            <div className="lk-card-name">I Beat {step.boss.name}</div>
            <div className="lk-card-ref">{step.boss.source} · Level {step.win.level}</div>
            <div className="lk-card-why"><b>Earned for:</b> landing {step.win.hits} of {step.win.need} hits on {step.boss.name}'s rule, {step.boss.rule}.{step.win.grudge ? ' A grudge match, settled.' : ''}</div>
          </> : <>
            <div><span className={`lk-tier ${TIER_CHIP[step.flair.tier]}`}>{FLAIR_TIER_LABEL[step.flair.tier]}</span></div>
            <div className="lk-card-name">{step.flair.name}</div>
            <div className="lk-card-ref">{step.flair.ref}</div>
            <div className="lk-card-why"><b>Earned for:</b> {step.flair.why}</div>
            <div className="lk-card-rate">{step.flair.id === 'valedictorian' ? 'One player a day does this.' : `${rateText(step.flair)} do this.`}</div>
          </>}
          <ArcadeButton className="w-full mt-1" disabled={!armed} data-testid="locker-place" onClick={() => go.current()}>
            {!armed ? 'READ ME…' : step.kind === 'bling' ? 'Pin it on! 📌' : 'Slap it on! 👊'}
          </ArcadeButton>
          {armed && index > 0 && count - index >= 2 && (
            <button type="button" className="lk-skip" data-testid="locker-skip"
              onClick={() => { soundService.playUIClick(); landAll(index); }}>
              Skip the rest · stick all {count - index} on now
            </button>
          )}
        </div>
      )}
      {phase === 'choice' && (
        <div className="lk-card" data-testid="locker-reveal-choice">
          <div className="lk-card-name">You've got {count - 1} more!</div>
          <div className="lk-card-why">{countText(steps.slice(1)).replace(/^./, c => c.toUpperCase())}. Watch each one land, or stick them all on now. You can read every one in your locker any time.</div>
          <div className="flex gap-2 mt-1">
            <ArcadeButton variant="outline" className="flex-1" data-testid="locker-see-all"
              onClick={() => { soundService.playUIClick(); setSeeAll(true); show(1); }}>▶ Watch all</ArcadeButton>
            <ArcadeButton className="flex-1" data-testid="locker-stick-all"
              onClick={() => { soundService.playUIClick(); landAll(1); }}>👊 Stick all on</ArcadeButton>
          </div>
        </div>
      )}
      {phase === 'done' && (
        <div className="lk-card" data-testid="locker-reveal-done">
          <div className="lk-card-name" style={{ fontSize: 18 }}>{summary.charAt(0).toUpperCase() + summary.slice(1)}</div>
          {count >= REVEAL_CHOICE_FROM && (
            <ul className="lk-got" data-testid="locker-reveal-list">
              {steps.map(x => <li key={x.kind === 'bling' ? `b-${x.boss.id}` : x.flair.id}>{x.kind === 'bling' ? '📌' : '🏷️'} {nameOf(x)}</li>)}
            </ul>
          )}
          <div className="lk-card-why">Tap any sticker in your locker to read it or wear it by your name. Your friends can visit your locker from the Top 50.</div>
          <div className="flex gap-2 mt-1">
            <ArcadeButton variant="outline" className="flex-1" data-testid="locker-reveal-open" onClick={() => { soundService.playUIClick(); onOpenLocker(); }}>🔒 My locker</ArcadeButton>
            <ArcadeButton className="flex-1" data-testid="locker-reveal-continue" onClick={() => { soundService.playUIClick(); onDone(); }}>Continue</ArcadeButton>
          </div>
        </div>
      )}
    </div>
  );
};

export default LockerReveal;
