import { withSecChildren } from './Seconds';
import React from 'react';

export type ArcadeButtonColor = 'yellow' | 'cyan' | 'pink' | 'green' | 'red' | 'purple' | 'slate' | 'oak';
type Size = 'sm' | 'md' | 'lg';

// Face colour and the darker "edge" shown beneath the button.
// v7.101.1 (Game Night): enamel plaques. Each colour keeps its meaning (yellow = main, green = go, red = risk...)
// but sits on a metal face with an inked rim; text stays dark on light faces and white on deep ones (4.5:1 or better).
const COLORS: Record<ArcadeButtonColor, { face: string; edge: string }> = {
  yellow: { face: 'bg-gradient-to-b from-[#ffe7a3] via-[#e6b54c] to-[#c99432] text-[#2a1804]', edge: '#6b4512' },
  cyan: { face: 'bg-gradient-to-b from-[#bfeefa] via-[#6fd0ea] to-[#3aa8c8] text-[#06222c]', edge: '#1d5f73' },
  pink: { face: 'bg-gradient-to-b from-[#e0679f] via-[#b83a77] to-[#93285c] text-white', edge: '#5a1236' },
  green: { face: 'bg-gradient-to-b from-[#b6f0b8] via-[#6fcf7c] to-[#3f9a55] text-[#0b2410]', edge: '#1f5a2c' },
  red: { face: 'bg-gradient-to-b from-[#e0545e] via-[#b8323c] to-[#8f1f28] text-white', edge: '#4a0f12' },
  purple: { face: 'bg-gradient-to-b from-[#b48ae0] via-[#8a5cc4] to-[#6a3fa3] text-white', edge: '#2e1650' },
  slate: { face: 'bg-gradient-to-b from-[#5b3a1e] to-[#3e2611] text-[#f6e2b5]', edge: '#1a0f06' },
  // v8.12.0: a choice between equals (Higher / Lower, Hit / Stand): dark oak with brass lettering and rim.
  oak: { face: 'bg-gradient-to-b from-[#6b4524] via-[#4a2e15] to-[#331f0e] text-[#f3d892] ring-2 ring-inset ring-[#d8b26a]/70', edge: '#1a0f06' },
};

/**
 * v8.12.0: what a button does picks its look, so colour always means the same thing:
 *   main   the one thing to do next (brass),
 *   go     take a win, play on (green),
 *   risk   it can cost you (red),
 *   choice one of two or more equal options (oak with brass),
 *   quiet  a second action (outline),
 *   link   Cancel, Not yet (text).
 * Use `kind` for new buttons; `color` + `variant` still work for older ones.
 */
export type ButtonKind = 'main' | 'go' | 'risk' | 'choice' | 'quiet' | 'link';
export const KIND_LOOK: Record<ButtonKind, { color: ArcadeButtonColor; variant: 'solid' | 'outline' | 'text' }> = {
  main: { color: 'yellow', variant: 'solid' },
  go: { color: 'green', variant: 'solid' },
  risk: { color: 'red', variant: 'solid' },
  choice: { color: 'oak', variant: 'solid' },
  quiet: { color: 'cyan', variant: 'outline' },
  link: { color: 'slate', variant: 'text' },
};

// The three button tiers used across the game (v7.31):
//   solid (default): the one main action on a screen, a chunky arcade push button;
//   outline: other actions, in the same color family but quieter;
//   text: low-key links (Cancel, Not yet).
export type ArcadeButtonVariant = 'solid' | 'outline' | 'text';
// Full class strings (not built from parts) so Tailwind keeps them.
const OUTLINE: Record<ArcadeButtonColor, string> = {
  yellow: 'ring-neon-yellow/80 text-neon-yellow hover:bg-neon-yellow/10',
  cyan: 'ring-[#d8b26a]/80 text-[#e8c98a] hover:bg-[#d8b26a]/10',
  pink: 'ring-[#c9774a]/80 text-[#e6a07a] hover:bg-[#c9774a]/10', // v8.4.3: copper, not neon pink
  green: 'ring-neon-green/80 text-neon-green hover:bg-neon-green/10',
  red: 'ring-neon-red/80 text-neon-red hover:bg-neon-red/10',
  purple: 'ring-[#d8b26a]/80 text-[#e8c98a] hover:bg-[#d8b26a]/10', // v8.4.3: brass, not neon purple
  slate: 'ring-white/25 text-slate-200 hover:bg-white/5',
  oak: 'ring-[#d8b26a]/80 text-[#e8c98a] hover:bg-[#d8b26a]/10',
};
const TEXT: Record<ArcadeButtonColor, string> = {
  yellow: 'text-neon-yellow', cyan: 'text-[#e8c98a]', pink: 'text-[#e6a07a]', green: 'text-neon-green',
  red: 'text-neon-red', purple: 'text-[#e8c98a]', slate: 'text-slate-400', oak: 'text-[#e8c98a]',
};

const SIZES: Record<Size, string> = {
  sm: 'px-3 py-2 text-sm',
  md: 'px-3 py-2.5 sm:py-3 text-sm min-[375px]:text-base sm:text-lg',
  lg: 'px-6 py-3.5 sm:py-4 text-xl sm:text-2xl',
};

interface ArcadeButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  color?: ArcadeButtonColor;
  size?: Size;
  variant?: ArcadeButtonVariant;
  kind?: ButtonKind;
}

/** Chunky arcade push button that presses down when tapped. */
const ArcadeButton = React.forwardRef<HTMLButtonElement, ArcadeButtonProps>(({ color: colorProp = 'yellow', size = 'md', variant: variantProp = 'solid', kind, className = '', style, children, ...props }, ref) => {
  const color = kind ? KIND_LOOK[kind].color : colorProp;
  const variant = kind ? KIND_LOOK[kind].variant : variantProp;
  const { face, edge } = COLORS[color];
  if (variant !== 'solid') {
    const look = variant === 'outline'
      ? `rounded-xl ring-2 bg-crt-950/50 ${OUTLINE[color]} ${SIZES[size]} disabled:ring-white/10 disabled:text-slate-600`
      : `rounded-lg underline underline-offset-4 decoration-1 px-2 py-1 osd-text text-lg normal-case tracking-normal ${TEXT[color]} hover:brightness-125 disabled:text-slate-600`;
    return (
      <button
        ref={ref}
        type="button"
        data-kind={kind}
        {...props}
        style={style}
        className={`font-display uppercase tracking-wide flex items-center justify-center gap-2 select-none whitespace-nowrap max-w-full overflow-hidden transition-colors active:translate-y-px disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${look} ${className}`}
      >
        {withSecChildren(children)}
      </button>
    );
  }
  return (
    <button
      ref={ref}
      type="button"
      data-kind={kind}
      {...props}
      style={{ ['--btn-edge' as string]: edge, ...style }}
      className={`arcade-btn enamel-btn font-display uppercase tracking-wide rounded-xl flex items-center justify-center gap-2 select-none whitespace-nowrap max-w-full overflow-hidden disabled:cursor-not-allowed disabled:from-crt-700 disabled:to-crt-700 disabled:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-crt-900 ${face} ${SIZES[size]} ${className}`}
    >
      {withSecChildren(children)}
    </button>
  );
});
ArcadeButton.displayName = 'ArcadeButton';

export default ArcadeButton;

/**
 * A button label with an item name that may be long ("Keep 🗺️ Where in the World Is Carmen
 * Sandiego?"): the action word always shows, and the name shortens with "…" to fit (v7.55.1).
 */
export const NamedLabel: React.FC<{ action: string; icon?: string; name: string }> = ({ action, icon, name }) => (
  <>
    <span className="shrink-0">{action}</span>
    <span className="min-w-0 truncate" title={name}>{icon ? `${icon} ` : ''}{name}</span>
  </>
);
