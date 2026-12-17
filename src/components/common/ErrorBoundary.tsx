import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Logo } from '../brand/Logo';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function isDocEnglish(): boolean {
  return typeof document !== 'undefined' && document.documentElement.lang === 'en';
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
    const isEn = isDocEnglish();
    return {
      hasError: true,
      message:
        error.message ||
        (isEn ? 'An unexpected error occurred in the application.' : 'حدث خطأ غير متوقع في التطبيق.'),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const isEn = isDocEnglish();
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--hc-bg)] text-[var(--hc-text)]">
          <div className="max-w-lg w-full rounded-2xl p-8 hc-glass text-center space-y-5">
            <div className="flex justify-center">
              <Logo variant="icon" size={56} locale={isEn ? 'en' : 'ar'} />
            </div>
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-700 dark:text-rose-400">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold">
              {isEn ? 'Oops, something went wrong!' : 'عفواً، حصل عطل بسيط!'}
            </h1>
            <p className="text-sm text-[var(--hc-muted)] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-bold text-sm hover:brightness-105 transition-all"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? 'Reload Page' : 'إعادة تحميل الصفحة'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
