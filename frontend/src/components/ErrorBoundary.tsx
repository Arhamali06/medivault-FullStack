import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Shows a recovery screen instead of a blank page when something in the app crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MediVault crashed.', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="crash" role="alert">
        <h1>Something went wrong</h1>
        <p>MediVault ran into a problem. Your data is safe. Reloading usually fixes it.</p>
        <div>
          <button type="button" className="mv-btn" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </main>
    );
  }
}
