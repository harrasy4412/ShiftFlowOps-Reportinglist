import React from 'react';

export function getStatusTextClass(status: string): string {
  const s = status.toUpperCase();
  if (s === 'OK' || s === 'AUTO') {
    return s === 'OK' ? 'text-emerald-700 font-semibold' : 'text-slate-600 font-medium';
  }
  if (
    s === 'CRITICAL' ||
    s.includes('CONFLICT') ||
    s.includes('LATE') ||
    s.includes('OVER') ||
    s.includes('UNASSIGNED')
  ) {
    return 'text-red-700 font-semibold';
  }
  if (s === 'WARNING' || s.includes('NON-PREF') || s === 'MANUAL') {
    return 'text-amber-700 font-semibold';
  }
  if (s === 'FIXED' || s === 'INFO') {
    return 'text-[#0F4C81] font-semibold';
  }
  return 'text-slate-500 font-medium';
}

export const StatusLabel: React.FC<{ value: string }> = ({ value }) => {
  return <span className={`text-xs tracking-wide ${getStatusTextClass(value)}`}>{value}</span>;
};
