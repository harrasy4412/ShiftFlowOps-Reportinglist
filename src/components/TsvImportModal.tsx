import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';

export interface TsvPreviewResult {
  validCount: number;
  skippedCount: number;
  summary: string;
}

interface TsvImportModalProps {
  open: boolean;
  title: string;
  subtitle: string;
  placeholder: string;
  onPreview: (raw: string) => TsvPreviewResult;
  onApply: (raw: string, mode: 'replace' | 'merge') => void;
  mergeLabel: string;
  onClose: () => void;
}

export const TsvImportModal: React.FC<TsvImportModalProps> = ({
  open,
  title,
  subtitle,
  placeholder,
  onPreview,
  onApply,
  mergeLabel,
  onClose,
}) => {
  const [rawText, setRawText] = useState('');
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');
  const [fileName, setFileName] = useState('');

  const preview = useMemo(() => {
    if (!rawText.trim()) return null;
    return onPreview(rawText);
  }, [rawText, onPreview]);

  if (!open) return null;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirm = () => {
    if (!preview || preview.validCount === 0) return;
    onApply(rawText, mode);
    setRawText('');
    setFileName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tsv-import-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-2.5">
            <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-[#0F4C81]" />
            <div>
              <h2 id="tsv-import-title" className="text-sm font-semibold text-slate-900">
                {title}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close import dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5 text-[#0F4C81]" />
              <span>{fileName ? `File: ${fileName}` : 'Upload .txt / .tsv file'}</span>
              <input
                type="file"
                accept=".txt,.tsv,text/plain,text/tab-separated-values"
                onChange={handleFile}
                className="hidden"
              />
            </label>

            <div className="flex items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="tsv-import-mode"
                  checked={mode === 'replace'}
                  onChange={() => setMode('replace')}
                  className="accent-[#0F4C81]"
                />
                <span>Replace existing</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="tsv-import-mode"
                  checked={mode === 'merge'}
                  onChange={() => setMode('merge')}
                  className="accent-[#0F4C81]"
                />
                <span>{mergeLabel}</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Or paste tab-separated data directly from Excel
            </label>
            <textarea
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={placeholder}
              className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-800 focus:border-[#0F4C81] focus:outline-none"
            />
          </div>

          {preview && (
            <div
              className={`rounded-md border px-3 py-2 text-xs ${
                preview.validCount > 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <span className="font-mono-num font-semibold">{preview.validCount.toLocaleString()}</span> valid rows detected
              {preview.skippedCount > 0 ? (
                <>
                  {' '}· <span className="font-mono-num">{preview.skippedCount}</span> skipped
                </>
              ) : null}
              {preview.summary ? ` · ${preview.summary}` : ''}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!preview || preview.validCount === 0}
            onClick={handleConfirm}
            className="whitespace-nowrap rounded-md bg-[#0F4C81] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3d68] disabled:cursor-not-allowed disabled:opacity-45"
          >
            Import Data
          </button>
        </div>
      </div>
    </div>
  );
};
