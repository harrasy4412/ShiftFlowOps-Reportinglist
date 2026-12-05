import React from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

const WORKSPACE_STORAGE_KEY = 'shiftflow_ops_workspace_v23';

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unknown rendering error',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ShiftFlow Ops UI Error:', error, info);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  handleResetLocalCache = (): void => {
    try {
      localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 text-slate-900">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="font-display text-lg font-bold tracking-tight text-slate-900">
                  Terjadi Kesalahan Tampilan
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Aplikasi mengalami kendala saat memproses data tampilan atau sinkronisasi Database.
                  Muat ulang halaman atau reset cache lokal untuk memulihkan tampilan.
                </p>
              </div>
            </div>

            {this.state.errorMessage && (
              <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-700 break-words">
                {this.state.errorMessage}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={this.handleResetLocalCache}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Reset Cache Lokal
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c3d68] transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Muat Ulang Halaman
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
