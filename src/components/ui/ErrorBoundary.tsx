import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('UI ErrorBoundary caught an error:', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      window.location.assign('/');
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <section
          role="alert"
          className="min-h-[60vh] flex items-center justify-center px-4 py-16 bg-[var(--bg)]"
        >
          <div className="max-w-md w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="font-mono text-xs font-semibold text-[var(--danger)]">Unexpected Error</p>
            <h1 className="mt-2 font-display text-2xl font-bold text-[var(--text)]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[var(--text-muted)] leading-relaxed">
              This view encountered a display error. Return to the home page or try refreshing.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 px-5 py-2.5 rounded-lg bg-[var(--sun-500)] text-[var(--ink-950)] text-sm font-semibold hover:bg-[var(--sun-300)] transition-colors cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
