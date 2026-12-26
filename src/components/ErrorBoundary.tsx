import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let message = 'Something went wrong while rendering the app.';
    if (error.message && !error.message.startsWith('{')) {
      message = error.message;
    }
    return { hasError: true, message };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Uncaught app error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="arcade-backdrop flex min-h-[100dvh] items-center justify-center p-6 text-[#e8eefb]">
          <div className="w-full max-w-md rounded-2xl border border-[#ff2a85]/35 bg-[#0c1222] p-6 text-center shadow-2xl">
            <h1 className="text-xl font-bold text-white">Unexpected Error</h1>
            <p className="mt-2 text-sm text-[#a8b9db]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#00f0ff] px-6 py-2.5 text-sm font-semibold text-[#060913] hover:bg-[#5ceeff] cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
