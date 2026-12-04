import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, errorMessage: null};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FBF9F5] px-4 text-[#1C1917]">
          <div className="max-w-md w-full rounded-2xl border border-[#E6E0D6] bg-white p-6 sm:p-8 text-center space-y-4">
            <h1 className="text-2xl font-serif font-semibold">Something went wrong</h1>
            <p className="text-sm text-[#57534E] leading-relaxed">
              We encountered an unexpected problem loading SGPC Media. Please reload the page to
              continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium hover:bg-[#143D31] transition-colors cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
