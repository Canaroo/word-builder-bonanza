// v7.105.0: how a plain notice (info, word bonus, game-over summary) looks as an event card. The game opens these
// with only a title and some text, so this reads them: the frame (theme), the emoji for the art window, the title
// without its emoji, the key number for the plaque, and rule lines ("- 30-second clock") as icon rows.
import type { EventTheme } from '../components/EventCard';

export interface EventLook {
  theme: EventTheme;
  kicker: string;
  hero: string;
  title: string;
  stat?: { value: string; label: string };
  intro: string;
  rows: { icon: string; text: string }[];
  action: string;
  golden: boolean;
}

const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|️|‍|\s)+/u;
const EMOJI_END = /(?:\p{Extended_Pictographic}|\p{Emoji_Component}|️|‍|\s)+$/u;
const firstEmoji = (s: string) => s.match(/\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*/u)?.[0] ?? '';

const DEFAULT_HERO: Record<EventTheme, string> = { gold: '🌟', bronze: '🏅', ice: '⏱️', green: '🎁', red: '💥', pink: '🔮', arcane: '📜', teal: '💎' };
const KICKER: Record<EventTheme, string> = { gold: 'Event', bronze: 'Bonus', ice: 'Time', green: 'Reward', red: 'Ouch', pink: 'Secret', arcane: 'Heads up', teal: 'Tile' };

const rowIcon = (t: string) => {
  const s = t.toLowerCase();
  if (/clock|second|sec\b|time/.test(s)) return '⏱';
  if (/strike/.test(s)) return '🛡️';
  if (/golden tile|★/.test(s)) return '★';
  if (/x\d|score|points/.test(s)) return '✖';
  if (/word/.test(s)) return '🎯';
  return '❦';
};

export const eventLook = (rawTitle: string, content: unknown, data?: { reward?: { points?: number } } | null, type?: string): EventLook => {
  const title0 = String(rawTitle ?? '');
  const text = typeof content === 'string' ? content : '';
  const hay = `${title0} ${text}`.toLowerCase();
  const points = Number(data?.reward?.points) || 0;
  const golden = /golden round/.test(hay);
  const theme: EventTheme = golden ? 'gold'
    : /time'?s up|strike|lost|wiped|too slow|shatter|broke|ouch/.test(hay) ? 'red'
    : /frozen|freeze|❄|chill|clock|hourglass/.test(hay) ? 'ice'
    : /chain|combo|⛓/.test(hay) ? 'bronze'
    : type === 'word-bonus' ? 'pink'
    : points > 0 || /\+\d[\d,]*\s*points?/i.test(text) ? 'green'
    : 'arcane';
  const hero = firstEmoji(title0) || DEFAULT_HERO[theme];
  const title = title0.replace(EMOJI, '').replace(EMOJI_END, '').trim() || title0;
  let stat: EventLook['stat'];
  if (points > 0) stat = { value: `+${points.toLocaleString()}`, label: 'points' };
  else {
    const p = text.match(/([+-]?\d[\d,]*)[\s-]*(?:point|pts)/i);
    const sec = text.match(/(\d+)[\s-]*(?:seconds?|sec)\b/i);
    // v7.107.1: the sign comes from the text, once ("+300 points" was shown as "++300").
    // v8.9.0: "worth 0 points" (JOKER's wild tile) isn't a prize, so it gets no plaque.
    if (p && !golden && /[1-9]/.test(p[1])) stat = { value: `${p[1].startsWith('-') ? '−' : '+'}${p[1].replace(/^[+-]/, '')}`, label: 'points' };
    else if (sec && !golden) stat = { value: sec[1], label: 'sec' };
  }
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  // v8.0.3: a row that starts with its own emoji ("- ⭐ Upgraded: +175") uses it as the icon.
  const rows = lines.filter(l => l.startsWith('- ')).map(l => {
    const t = l.slice(2), lead = /^(\p{Extended_Pictographic}(?:\uFE0F)?)\s+/u.exec(t);
    return lead ? { icon: lead[1], text: t.slice(lead[0].length) } : { icon: rowIcon(l), text: t };
  });
  const intro = lines.filter(l => !l.startsWith('- ')).join(' ');
  const action = golden ? '★ Go for Gold' : stat?.label === 'points' && stat.value.startsWith('+') ? `Collect ${stat.value}` : 'Continue';
  return { theme, kicker: type === 'word-bonus' ? 'Secret word' : KICKER[theme], hero, title, stat, intro, rows, action, golden };
};
