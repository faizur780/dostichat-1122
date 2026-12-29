import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let message = 'Something went wrong while loading your chats.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) message = parsed.error;
    } catch {
      if (error.message) message = error.message;
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('DostiChat UI Error:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F6F5] dark:bg-[#0B141A] p-6">
          <div className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
            <h1 className="text-xl font-semibold text-[#111B21] dark:text-slate-100">
              Connection Interrupted
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 break-words">
              {this.state.message}
            </p>
            <button
              onClick={this.handleReload}
              className="mt-6 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B6E5C] hover:bg-[#09594A] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
