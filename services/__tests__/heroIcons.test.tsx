// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MINI_GAME_ICONS, SECRET_ICONS, BOSS_ICONS, iconForEmoji } from '../../data/heroIcons';
import { GAME_ICONS } from '../../data/gameIcons';
import { MINI_GAMES } from '../../data/miniGames';
import { SECRET_BONUSES } from '../../data/secretBonuses';
import { BOSSES } from '../../data/bosses';
import HeroArt from '../../components/HeroArt';

describe('v8.18.0 drawn hero art', () => {
  it('gives every arcade game, gate and event a drawn icon that ships', () => {
    for (const id of Object.keys(MINI_GAMES)) expect(GAME_ICONS[MINI_GAME_ICONS[id as keyof typeof MINI_GAME_ICONS]], id).toBeTruthy();
  });
  it('only maps real arcade secrets and real bosses', () => {
    const arcade = new Set(SECRET_BONUSES.filter(b => !b.media || b.media === 'arcade').map(b => b.id));
    for (const id of Object.keys(SECRET_ICONS)) expect(arcade.has(id), id).toBe(true);
    const names = new Set(BOSSES.map(b => b.name));
    for (const n of Object.keys(BOSS_ICONS)) expect(names.has(n), n).toBe(true);
  });
  it('looks up generic emoji with or without the variation selector', () => {
    expect(iconForEmoji('☠️')).toBe('skull-crossed-bones');
    expect(iconForEmoji('☠')).toBe('skull-crossed-bones');
    expect(iconForEmoji('😗')).toBeUndefined();
  });
  it('draws the icon when there is one and keeps the emoji when there is not', () => {
    const drawn = renderToStaticMarkup(<HeroArt emoji="💣" icon="unlit-bomb" />);
    expect(drawn).toContain('ev-hero-drawn');
    expect(drawn).toContain('<svg');
    expect(drawn).not.toContain('💣');
    const kept = renderToStaticMarkup(<HeroArt emoji="😗" />);
    expect(kept).not.toContain('<svg');
    expect(kept).toContain('😗');
  });
});
