import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMessage = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      if (parsed && typeof parsed.error === 'string') {
        displayMessage = `Firestore ${parsed.operationType ?? 'operation'} error${
          parsed.path ? ` (${parsed.path})` : ''
        }: ${parsed.error}`;
      }
    } catch {
      // Standard non-JSON Error message
    }
    return {
      hasError: true,
      message: displayMessage,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ALPHANOVA AI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#071024] text-white flex items-center justify-center p-6">
          <div className="w-full max-w-lg rounded-2xl bg-[#0B1730] border border-red-400/35 p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-950/80 border border-red-400/30 flex items-center justify-center text-red-300 shrink-0">
                <AlertCircle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold text-white">ALPHANOVA AI</h1>
                <p className="text-xs text-slate-300">Database or rendering error encountered</p>
              </div>
            </div>

            <div className="rounded-xl bg-[#071024] border border-white/10 p-4 text-xs text-red-200 font-mono break-words">
              {this.state.message}
            </div>

            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Reload Application</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
