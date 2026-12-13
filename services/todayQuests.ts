// v8.26.0 (the owner's pick, "B · Play + Today's Quests"): the start screen's checklist of what's waiting today.
// Three quests, each a row with a tick box and one action: spin the Power Word, play the Daily Challenge, finish
// today's missions. Pure, so the words and the count are tested without rendering the start screen.

export type DailyState = 'new' | 'resume' | 'done' | 'started';
export type QuestId = 'power' | 'daily' | 'missions';

export interface QuestInput {
  /** The Power Word can be spun today (not spun yet). */
  canSpin: boolean;
  /** Today's word once spun (null when it isn't known). */
  powerWord: string | null;
  /** What playing the Power Word in a run pays (`powerWordBonusFor(streak)`). */
  powerBonus: number;
  dailyState: DailyState;
  dailyNumber: number;
  dailyScore?: number;
  dailyRank?: number;
  /** "LV 3 · 4,210 PTS" for an unfinished Daily. */
  dailyResume?: string;
  missionsDone: number;
  missionsTotal: number;
  /** The hour the quests reset (8 AM). */
  resetHour: number;
}

export interface Quest {
  id: QuestId;
  done: boolean;
  /** Draws the eye: a red dot on the box and a pulsing action (only the unspun Power Word). */
  hot: boolean;
  /** What the empty box shows before it's ticked ("1/3" for missions). */
  mark: string;
  title: string;
  sub: string;
  /** The action on the right: a brass pill when `pill`, else a plain label. */
  action: string;
  pill: boolean;
  /** For screen readers: what tapping the row does. */
  label: string;
}

export const todayQuests = (q: QuestInput): { quests: Quest[]; done: number; header: string } => {
  const power: Quest = q.canSpin
    ? { id: 'power', done: false, hot: true, mark: '', title: 'Spin your Power Word', sub: `A secret word. Play it in a run for +${q.powerBonus} points.`,
        action: 'SPIN', pill: true, label: `Spin for today's Power Word, worth ${q.powerBonus} points in a run` }
    : q.powerWord
      ? { id: 'power', done: true, hot: false, mark: '', title: `Power Word: ${q.powerWord.toUpperCase()}`, sub: `Play it in any run for +${q.powerBonus} points.`,
          action: '›', pill: false, label: `Today's Power Word is ${q.powerWord}. Show info` }
      : { id: 'power', done: true, hot: false, mark: '', title: 'Power Word spun', sub: `A new one at ${q.resetHour} AM.`,
          action: '', pill: false, label: 'Power Word already spun today' };

  const n = q.dailyNumber;
  const daily: Quest =
    q.dailyState === 'resume'
      ? { id: 'daily', done: false, hot: false, mark: '…', title: `Finish Daily Challenge #${n}`, sub: `Unfinished${q.dailyResume ? `: ${q.dailyResume}` : ''}.`,
          action: 'RESUME', pill: true, label: `Resume Daily Challenge number ${n}` }
      : q.dailyState === 'done'
        ? { id: 'daily', done: true, hot: false, mark: '', title: `Daily Challenge #${n}`,
            sub: `${(q.dailyScore ?? 0).toLocaleString()}${q.dailyRank ? ` · #${q.dailyRank} today` : ''}`,
            action: 'Share ›', pill: false, label: `Daily Challenge number ${n} done. Share your score` }
        : q.dailyState === 'started'
          ? { id: 'daily', done: true, hot: false, mark: '', title: `Daily Challenge #${n}`, sub: 'Your scored try is used. Replays are practice.',
              action: '›', pill: false, label: `Practice Daily Challenge number ${n}` }
          : { id: 'daily', done: false, hot: false, mark: '', title: `Play Daily Challenge #${n}`, sub: 'Same tiles for everyone, one scored try.',
              action: '›', pill: false, label: `Play Daily Challenge number ${n}` };

  const allMissions = q.missionsTotal > 0 && q.missionsDone >= q.missionsTotal;
  const missions: Quest = {
    id: 'missions', done: allMissions, hot: false, mark: `${q.missionsDone}/${q.missionsTotal}`, title: "Today's missions",
    sub: allMissions ? `All done! New ones at ${q.resetHour} AM.` : `${q.missionsDone} of ${q.missionsTotal} done.`,
    action: '›', pill: false, label: `Missions: ${q.missionsDone} of ${q.missionsTotal} done. Show them`,
  };

  const quests = [power, daily, missions];
  const done = quests.filter(x => x.done).length;
  return { quests, done, header: `${done} of ${quests.length} · new at ${q.resetHour} AM` };
};
