/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './services/**/*.{ts,tsx}',
    './data/**/*.{ts,tsx}',
    './ui/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      // Arcade + VHS design tokens. Use these instead of raw hex values in components.
      colors: {
        // v7.101.1 (Game Night): the accents are enamel shades of the old neons, as bright (so just as readable on
        // the dark panels) but less electric, so they sit with the brass and parchment. Meanings are unchanged.
        neon: {
          cyan: '#5cd6ec',
          pink: '#f0679f',
          yellow: '#ffd56b',
          green: '#6fe08c',
          purple: '#b78cf2',
          orange: '#ff9a48',
          red: '#ff5c66',
        },
        // v7.103.0 (readability pass): the muted text greys are warm and lighter, so they read on the oak panels.
        // Every step is 4.5:1 or better on crt-900 except 600/700 (disabled text and dividers only).
        slate: {
          50: '#fffaf0', 100: '#fbf3e4', 200: '#f1e6cf', 300: '#e6d8bd', 400: '#d2c09c', 500: '#b8a47f',
          600: '#8f7d5d', 700: '#5c4c33', 800: '#3a2d1d', 900: '#1a110a', 950: '#0e0905',
        },
        // v7.101.1 (Game Night): the dark panels are warm oak and ink instead of violet. Same darkness steps
        // as before, so text contrast on them is unchanged.
        crt: {
          950: '#0e0905',
          900: '#1a110a',
          800: '#2a1b0f',
          700: '#3a2715',
          600: '#4e3520',
        },
      },
      fontFamily: {
        display: ['Cinzel', 'Georgia', 'serif'], // titles, buttons (v7.101.1: carved Cinzel; was Bungee)
        osd: ['VT323', 'Roboto Mono', 'monospace'], // VCR on-screen display: HUD numbers, labels
        tile: ['Poppins', 'system-ui', 'sans-serif'], // tile letters: clear, unambiguous shapes (use with font-extrabold)
        rpg: ['Cinzel', 'Georgia', 'serif'], // v7.101.0: carved titles on cards, plaques and menus
        book: ['"Crimson Pro"', 'Georgia', 'serif'], // v7.101.0: card rules and flavor text
      },
      boxShadow: {
        'glow-cyan': '0 0 6px #22e4ff, 0 0 18px rgba(34, 228, 255, 0.45)',
        'glow-pink': '0 0 6px #ff3ea5, 0 0 18px rgba(255, 62, 165, 0.45)',
        'glow-yellow': '0 0 6px #ffd23f, 0 0 18px rgba(255, 210, 63, 0.45)',
      },
      dropShadow: {
        'glow-cyan': ['0 0 2px #22e4ff', '0 0 10px rgba(34, 228, 255, 0.7)'],
        'glow-pink': ['0 0 2px #ff3ea5', '0 0 10px rgba(255, 62, 165, 0.7)'],
        'glow-yellow': ['0 0 2px #ffd23f', '0 0 10px rgba(255, 210, 63, 0.7)'],
      },
    },
  },
  plugins: [],
};
