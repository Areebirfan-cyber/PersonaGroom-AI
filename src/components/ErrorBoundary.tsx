import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { BrandMonogram } from './BrandMonogram';
import { safeStorageGet } from '../lib/security';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Log minimal diagnostic metadata without exposing internals to the UI
    console.error('[PersonaGroomAI] Unexpected runtime error caught by boundary:', error?.name, info?.componentStack?.slice(0, 200));
  }

  private handleReload = () => {
    try {
      window.location.reload();
    } catch {
      this.setState({ hasError: false });
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const storedTheme = safeStorageGet('persona_theme') || safeStorageGet('personagroom_theme') || 'dark';
    const themeClass =
      storedTheme === 'light'
        ? 'theme-light'
        : storedTheme === 'emerald'
        ? 'theme-emerald'
        : 'theme-dark';

    return (
      <div
        className={`${themeClass} min-h-[100dvh] w-full flex items-center justify-center p-4 bg-background text-foreground`}
        style={{ background: 'var(--page-bg)' }}
      >
        <div className="liquid-glass-card w-full max-w-md rounded-3xl border border-border p-6 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="flex flex-col items-center gap-3">
            <BrandMonogram className="w-14 h-14 border-primary/40 bg-secondary text-primary" />
            <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-3 py-1 text-[11px] font-semibold text-primary">
              <ShieldAlert size={13} />
              <span>Studio Recovery Shield</span>
            </div>
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
              PersonaGroomAI hit a temporary hiccup
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Your saved looks, digital wardrobe, and preferences remain safe. Tap below to restore your styling studio cleanly.
            </p>
          </div>

          <button
            type="button"
            onClick={this.handleReload}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-brand px-5 py-3 text-sm font-bold text-primary-foreground shadow-lg transition hover:opacity-95 cursor-pointer"
          >
            <RefreshCw size={16} />
            <span>Reload PersonaGroomAI</span>
          </button>
        </div>
      </div>
    );
  }
}
