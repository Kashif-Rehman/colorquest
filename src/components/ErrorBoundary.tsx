import { Component, ErrorInfo, ReactNode } from 'react';
import { Icon } from './Icon';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected display error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ColorQuest Atlas ErrorBoundary:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-bg text-ink flex items-center justify-center p-6 font-body">
          <div className="max-w-md w-full bg-surface-lowest border border-outline-variant rounded-[20px] p-7 studio-shadow flex flex-col items-center text-center gap-4">
            <div className="w-14 h-14 rounded-[16px] bg-primary/15 text-primary flex items-center justify-center">
              <Icon name="healing" className="text-[30px]" />
            </div>
            <div className="flex flex-col gap-1.5">
              <h1 className="font-headline text-[22px] font-semibold text-ink">
                Studio hit a small snag
              </h1>
              <p className="text-[14px] text-ink-muted">
                Your painted artworks are safely saved on this device. Reload the studio to pick up right where you left off.
              </p>
            </div>
            <div className="w-full flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full h-11 rounded-[12px] bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-container transition-colors"
              >
                Reload Studio
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="w-full h-10 rounded-[12px] bg-surface-low text-ink border border-outline-variant text-[13px] font-semibold hover:bg-surface transition-colors"
              >
                Try Returning
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
