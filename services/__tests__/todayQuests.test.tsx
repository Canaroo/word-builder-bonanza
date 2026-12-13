// @vitest-environment jsdom
// v8.26.0: the start screen's Today's Quests checklist (the owner's pick, "B · Play + Today's Quests").
import { describe, it, expect, afterEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { todayQuests, type QuestInput } from '../todayQuests';
import TodayQuests from '../../components/TodayQuests';

const base: QuestInput = {
  canSpin: true, powerWord: null, powerBonus: 250, dailyState: 'new', dailyNumber: 37,
  missionsDone: 1, missionsTotal: 3, resetHour: 8,
};

let root: Root | null = null; let host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });
const render = (el: React.ReactElement) => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(el));
  return host;
};

describe('todayQuests', () => {
  it('pushes the unspun Power Word: a red dot, a SPIN pill and its real bonus', () => {
    const { quests, done, header } = todayQuests(base);
    expect(quests.map(q => q.id)).toEqual(['power', 'daily', 'missions']);
    const power = quests[0];
    expect(power).toMatchObject({ done: false, hot: true, action: 'SPIN', pill: true, title: 'Spin your Power Word' });
    expect(power.sub).toContain('+250 points');
    expect(done).toBe(0);
    expect(header).toBe('0 of 3 · new at 8 AM');
  });

  it('ticks the Power Word once spun and names the word', () => {
    const power = todayQuests({ ...base, canSpin: false, powerWord: 'soju' }).quests[0];
    expect(power).toMatchObject({ done: true, hot: false, title: 'Power Word: SOJU', pill: false });
  });

  it('shows each Daily state', () => {
    const daily = (s: Partial<QuestInput>) => todayQuests({ ...base, ...s }).quests[1];
    expect(daily({ dailyState: 'new' })).toMatchObject({ done: false, title: 'Play Daily Challenge #37' });
    expect(daily({ dailyState: 'resume', dailyResume: 'LV 3 · 4,210 PTS' })).toMatchObject({ done: false, action: 'RESUME', sub: 'Unfinished: LV 3 · 4,210 PTS.' });
    expect(daily({ dailyState: 'done', dailyScore: 13473, dailyRank: 1 })).toMatchObject({ done: true, sub: '13,473 · #1 today', action: 'Share ›' });
    expect(daily({ dailyState: 'started' })).toMatchObject({ done: true });
  });

  it('counts missions and ticks them when all are done', () => {
    expect(todayQuests(base).quests[2]).toMatchObject({ done: false, mark: '1/3', sub: '1 of 3 done.' });
    const all = todayQuests({ ...base, canSpin: false, powerWord: 'soju', dailyState: 'done', dailyScore: 9, missionsDone: 3 });
    expect(all.quests[2]).toMatchObject({ done: true, sub: 'All done! New ones at 8 AM.' });
    expect(all.done).toBe(3);
  });
});

describe('<TodayQuests>', () => {
  it('renders one button per quest and reports which was tapped', () => {
    const onQuest = vi.fn();
    const q = todayQuests(base);
    const el = render(<TodayQuests quests={q.quests} header={q.header} onQuest={onQuest} missionsDone={1} missionsTotal={3} />);
    expect(el.querySelector('[data-testid="quests-count"]')?.textContent).toBe('0 of 3 · new at 8 AM');
    expect(el.querySelector('[data-testid="quest-power"] .quest-dot')).toBeTruthy();
    expect(el.querySelector('[data-testid="quest-power"] .quest-go.is-hot')?.textContent).toBe('SPIN');
    expect(el.querySelectorAll('[data-testid="quest-missions"] .quest-bar.is-on')).toHaveLength(1);
    act(() => (el.querySelector('[data-testid="quest-power"]') as HTMLButtonElement).click());
    act(() => (el.querySelector('[data-testid="quest-missions"]') as HTMLButtonElement).click());
    expect(onQuest.mock.calls.map(c => c[0])).toEqual(['power', 'missions']);
  });

  it('can lock the Daily row (no player name yet)', () => {
    const q = todayQuests(base);
    const el = render(<TodayQuests quests={q.quests} header={q.header} onQuest={() => {}} disabled={['daily']} missionsDone={1} missionsTotal={3} />);
    expect((el.querySelector('[data-testid="quest-daily"]') as HTMLButtonElement).disabled).toBe(true);
  });
});
