import React from 'react';

interface ErrorBoundaryProps {
  /** Shown on the error screen's main button; returns the player to a safe screen. */
  onRecover: () => void;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  /** v7.109.1: what to copy for a report (version, message, stack, which components). */
  details?: string;
  copied?: boolean;
}

const LAST_ERROR_KEY = 'wordNerdLastError';

/**
 * Catches a crash anywhere in a screen and shows a way out instead of a blank page.
 * The error is kept in localStorage (wordNerdLastError) so it can be reported.
 */
export default class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Game screen crashed:', error, info.componentStack);
    // v7.109.1 (the owner hit a crash we couldn't reproduce): keep where it happened, both in code and on screen, so
    // a player can copy it and send it. The stack lines map back to the source with a sourcemap built from the same version.
    const record = {
      at: new Date().toISOString(),
      version: __APP_VERSION__,
      message: String(error?.message ?? error),
      stack: String(error?.stack ?? '').slice(0, 2000),
      components: String(info?.componentStack ?? '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 12).join(' < '),
    };
    try { localStorage.setItem(LAST_ERROR_KEY, JSON.stringify(record)); } catch { /* storage unavailable */ }
    this.setState({ details: `Word Nerd ${record.version} · ${record.at}\n${record.message}\n\nWhere: ${record.components}\n\n${record.stack}` });
  }

  private recover = () => {
    this.setState({ error: null });
    this.props.onRecover();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 text-center" role="alert">
        <div className="text-6xl" aria-hidden="true">📼</div>
        <h1 className="font-display text-3xl neon-text-pink leading-tight">TRACKING ERROR</h1>
        <p className="text-slate-200 max-w-xs">
          The tape got chewed up. Something went wrong on our end, not yours. Your high scores and collection are safe.
        </p>
        <p className="osd-text text-base text-slate-500 break-words max-w-xs">ERR: {String(error.message || error).slice(0, 120)}</p>
        <button
          type="button"
          onClick={this.recover}
          className="arcade-btn font-display uppercase tracking-wide rounded-xl px-6 py-3 text-lg bg-gradient-to-b from-[#ffe17a] to-neon-yellow text-crt-900"
          style={{ ['--btn-edge' as string]: '#a8860f' }}
        >
          ⏏ Eject to Menu
        </button>
        <button type="button" onClick={() => location.reload()} className="osd-text text-lg text-[#e8c98a] underline">
          RELOAD THE GAME
        </button>
        {this.state.details && (
          <button type="button" data-testid="copy-crash" className="osd-text text-sm text-slate-400 underline mt-2"
            onClick={() => {
              const text = this.state.details!;
              const done = () => this.setState({ copied: true });
              try { navigator.clipboard.writeText(text).then(done, () => { window.prompt('Copy these crash details:', text); }); }
              catch { window.prompt('Copy these crash details:', text); }
            }}>
            {this.state.copied ? '✓ COPIED: PASTE IT TO THE DEVELOPER' : '📋 COPY CRASH DETAILS'}
          </button>
        )}
      </div>
    );
  }
}
