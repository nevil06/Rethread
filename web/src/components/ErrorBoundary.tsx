import { Component, type ErrorInfo, type ReactNode } from "react";

/** Catches a crash inside one page so the rest of the app (menu, other pages) keeps working.
 * Keyed by the route in App.tsx, so moving to another page clears the error. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Page crashed", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div data-error-boundary className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-xl font-semibold">This page hit a problem</h1>
        <p className="mt-2 text-sm text-charcoal-500">The rest of Rethread still works. Reload to try again, or pick another page from the menu.</p>
        <p className="mt-3 font-mono text-xs text-charcoal-400">{this.state.error.message}</p>
        <button onClick={() => window.location.reload()}
          className="mt-6 rounded-xl bg-forest-600 px-4 py-2 text-sm font-medium text-white hover:bg-forest-700">Reload page</button>
      </div>
    );
  }
}
