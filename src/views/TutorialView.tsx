import React, { useMemo, useState } from 'react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import { TUTORIAL_SECTIONS } from '../data/seedData';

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Panduan Operasional & Referensi Parameter
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Dokumentasi lengkap alur kerja harian, fungsi tombol, aturan penjadwalan, serta parameter Load Matrix.
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari topik, tombol, atau parameter..."
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-[#0F4C81] focus:outline-none sm:w-72"
        />
      </div>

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

        {filteredSections.length === 0 && (
          <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
            Tidak ada panduan yang cocok dengan pencarian Anda.
          </div>
        )}
      </div>
    </div>
  );
};
