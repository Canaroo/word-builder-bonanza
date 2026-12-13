import React from 'react';
import type { Quest, QuestId } from '../services/todayQuests';

// v8.26.0 (the owner's pick): Today's Quests, a parchment checklist under PLAY on the start screen. Each row is one
// button: a tick box, what to do, and its action (SPIN, RESUME, Share ›). The unspun Power Word gets a red dot and a
// pulsing SPIN so it reads as "tap me first". Rules and words come from `todayQuests` (services/todayQuests.ts).

interface Props {
  quests: Quest[];
  header: string;
  onQuest: (id: QuestId) => void;
  /** Rows that can't be tapped yet (the Daily before a player has a name). */
  disabled?: QuestId[];
  missionsDone: number;
  missionsTotal: number;
  missionsOpen?: boolean;
}

const TodayQuests: React.FC<Props> = ({ quests, header, onQuest, disabled = [], missionsDone, missionsTotal, missionsOpen }) => (
  <section className="quest-card w-full px-3.5 pt-2.5 pb-0.5 text-left" aria-label="Today's quests" data-testid="today-quests">
    <div className="flex items-baseline justify-between gap-2 pb-1.5 border-b border-[#c9a866]">
      <h2 className="font-rpg font-black text-[15px] tracking-[.1em] text-[#3a2a16]">TODAY'S QUESTS</h2>
      <span className="font-book font-semibold text-[14px] text-[#6a5233]" data-testid="quests-count">{header}</span>
    </div>
    {quests.map(q => (
      <button key={q.id} type="button" className="quest-row w-full flex items-center gap-3 py-2 text-left" data-testid={`quest-${q.id}`}
        data-done={q.done} disabled={disabled.includes(q.id) || (q.id === 'power' && !q.action)} onClick={() => onQuest(q.id)}
        aria-label={q.label} aria-expanded={q.id === 'missions' ? !!missionsOpen : undefined}>
        <span className={`quest-check ${q.done ? 'is-done' : ''}`} aria-hidden="true">
          {q.done ? '✔' : q.mark}
          {q.hot && <span className="quest-dot" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-rpg font-extrabold text-[15px] leading-tight text-[#3a2a16]">{q.title}</span>
          <span className="block font-book text-[15px] [@media(max-height:700px)]:text-[14px] leading-snug text-[#5a4328]">{q.sub}</span>
          {q.id === 'missions' && !q.done && missionsTotal > 0 && (
            <span className="flex gap-1 mt-1" aria-hidden="true">
              {Array.from({ length: missionsTotal }, (_, i) => <span key={i} className={`quest-bar ${i < missionsDone ? 'is-on' : ''}`} />)}
            </span>
          )}
        </span>
        {q.action && (q.pill
          ? <span className={`quest-go ${q.hot ? 'is-hot' : ''}`} aria-hidden="true">{q.action}</span>
          : <span className="font-rpg font-extrabold text-[14px] text-[#8a5a10] shrink-0" aria-hidden="true">{q.id === 'missions' ? (missionsOpen ? '▴' : '▾') : q.action}</span>)}
      </button>
    ))}
  </section>
);

export default TodayQuests;
