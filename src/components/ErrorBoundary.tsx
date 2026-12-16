import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '예기치 않은 오류가 발생했습니다.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-950 p-6 text-slate-100">
          <div className="max-w-md rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl">
            <h1 className="font-display text-xl font-bold text-white">오류가 발생했습니다</h1>
            <p className="mt-2 text-sm text-slate-300">
              게임 실행 또는 데이터 동기화 중 문제가 발생했습니다. 아래 버튼을 눌러 다시 시작해 주세요.
            </p>
            <div className="mt-4 max-h-28 overflow-auto rounded-lg bg-slate-950 p-3 font-mono-num text-xs text-rose-300">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              새로고침하여 복구
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
