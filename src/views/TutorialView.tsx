import React, { useMemo, useState } from 'react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { FORMULA_SECTIONS, TUTORIAL_SECTIONS } from '../data/seedData';

export const TutorialView: React.FC = () => {
  const [search, setSearch] = useState('');

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return TUTORIAL_SECTIONS;
    return TUTORIAL_SECTIONS.map((sec) => ({
      ...sec,
      items: sec.items.filter(
        (it) =>
          it.topic.toLowerCase().includes(q) ||
          it.item.toLowerCase().includes(q) ||
          it.fn.toLowerCase().includes(q) ||
          it.detail.toLowerCase().includes(q)
      ),
    })).filter((sec) => sec.items.length > 0);
  }, [search]);

  const filteredFormulas = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return FORMULA_SECTIONS;
    return FORMULA_SECTIONS.map((sec) => ({
      ...sec,
      items: sec.items.filter(
        (it) =>
          it.name.toLowerCase().includes(q) ||
          it.equation.toLowerCase().includes(q) ||
          it.variables.toLowerCase().includes(q) ||
          it.notes.toLowerCase().includes(q)
      ),
    })).filter((sec) => sec.items.length > 0);
  }, [search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Panduan Operasional, Rumus &amp; Referensi Parameter
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Dokumentasi lengkap alur kerja harian, rumus pembagian Load Matrix 3 faktor, pengurutan PIC, scoring, penalti, dan aturan penjadwalan.
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari topik, rumus, skor, atau parameter..."
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-[#0F4C81] focus:outline-none sm:w-72"
        />
      </div>

      {/* Mathematical Formulas Reference */}
      {filteredFormulas.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Notasi Rumus Matematis Lengkap (Load &amp; Pembagian PIC)
            </h2>
            <span className="font-mono-num text-[11px] text-slate-500">
              {filteredFormulas.reduce((s, sec) => s + sec.items.length, 0)} rumus
            </span>
          </div>

          {filteredFormulas.map((sec) => (
            <section
              key={sec.title}
              className="overflow-hidden rounded-lg border border-slate-200 bg-white"
            >
              <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
                <h3 className="text-sm font-bold text-slate-900">{sec.title}</h3>
                <p className="mt-0.5 text-xs text-slate-600">{sec.subtitle}</p>
              </div>
              <div className="divide-y divide-slate-100">
                {sec.items.map((f) => (
                  <div key={f.id} className="space-y-2 px-5 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F4C81]">{f.name}</span>
                      <span className="font-mono-num text-[11px] text-slate-400">{f.id}</span>
                    </div>
                    <pre className="overflow-x-auto rounded-md border border-slate-200 bg-slate-900 px-3.5 py-2.5 font-mono text-[11px] leading-relaxed text-slate-100 whitespace-pre">
                      {f.equation}
                    </pre>
                    <div className="text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">Variabel:</span>{' '}
                      <span className="font-mono-num">{f.variables}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{f.notes}</p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Operational Reference Tables */}
      <div className="space-y-6">
        {filteredSections.map((sec) => (
          <section key={sec.title} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
              <h2 className="text-sm font-bold text-slate-900">{sec.title}</h2>
            </div>
            <TopScrollContainer>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="w-44 px-4 py-2.5 font-semibold">Topik</th>
                    <th className="w-56 px-4 py-2.5 font-semibold">Item</th>
                    <th className="w-72 px-4 py-2.5 font-semibold">Fungsi</th>
                    <th className="px-4 py-2.5 font-semibold">Cara Mengatur & Pengaruhnya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sec.items.map((row, idx) => (
                    <tr key={`${row.topic}-${idx}`} className="align-top hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-semibold text-slate-900">{row.topic}</td>
                      <td className="px-4 py-3 font-medium text-[#0F4C81]">{row.item}</td>
                      <td className="px-4 py-3 leading-relaxed text-slate-700">{row.fn}</td>
                      <td className="px-4 py-3 leading-relaxed text-slate-600">{row.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TopScrollContainer>
          </section>
        ))}

        {filteredSections.length === 0 && filteredFormulas.length === 0 && (
          <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
            Tidak ada panduan atau rumus yang cocok dengan pencarian Anda.
          </div>
        )}
      </div>
    </div>
  );
};
