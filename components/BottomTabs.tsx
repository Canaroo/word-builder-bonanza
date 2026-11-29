import React from 'react';

// The bottom tab bar (v7.31): the same five destinations on every menu screen, in the thumb zone.
// v7.101.0: a leather bar with brass labels, to match the Game Night table.
export type TabId = 'play' | 'top50' | 'collect' | 'shop' | 'me';

const TABS: { id: TabId; icon: string; label: string }[] = [
  { id: 'play', icon: '🏠', label: 'PLAY' },
  { id: 'top50', icon: '🏆', label: 'TOP 50' },
  { id: 'collect', icon: '📼', label: 'COLLECT' },
  { id: 'shop', icon: '🛒', label: 'SHOP' },
  { id: 'me', icon: '🪪', label: 'ME' },
];

const BottomTabs: React.FC<{ current: TabId | null; onTab: (tab: TabId) => void }> = ({ current, onTab }) => (
  <nav className="leather-bar sticky bottom-0 z-20 shrink-0 grid grid-cols-5" aria-label="Menu">
    {TABS.map(tab => (
      <button key={tab.id} type="button" onClick={() => onTab(tab.id)} aria-current={current === tab.id ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-1 py-2 min-h-[3.5rem] ${current === tab.id ? 'text-[#ffe2a0]' : 'text-[#b99a6a] hover:text-[#f6e2b5]'}`}>
        <span className={`text-xl leading-none ${current === tab.id ? '[filter:drop-shadow(0_0_6px_#ffcf6a)]' : '[filter:sepia(.35)_drop-shadow(0_1px_0_#000)]'}`} aria-hidden="true">{tab.icon}</span>
        <span className="font-rpg font-bold text-[9.5px] tracking-[.1em] leading-none">{tab.label}</span>
      </button>
    ))}
  </nav>
);

export default BottomTabs;
