'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  getReport,
  getStudentHistory,
  type ReportData,
  type ReportFilters,
  type StudentHistory,
} from '@/lib/tokens/actions';
import { formatISTDateDMY, getPreviousISTDateString, getTodayISTDateString } from '@/lib/tokens/timeUtils';

const field =
  'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500';
const th = 'px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500';

function daysBack(from: string, n: number): string {
  let d = from;
  for (let i = 0; i < n; i++) d = getPreviousISTDateString(d);
  return d;
}

function csvDownload(name: string, rows: (string | number)[][]) {
  const body = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const today = getTodayISTDateString();
  const [filters, setFilters] = useState<ReportFilters>({
    from: daysBack(today, 6),
    to: today,
    department: '',
    session: '',
  });
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<StudentHistory | null>(null);
  const [searching, setSearching] = useState(false);

  const load = useCallback(async (f: ReportFilters) => {
    setLoading(true);
    try {
      setData(await getReport(f));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(filters);
  }, [filters, load]);

  const set = (patch: Partial<ReportFilters>) => setFilters(f => ({ ...f, ...patch }));

  const preset = (days: number) => set({ from: daysBack(today, days - 1), to: today });

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      setHistory(await getStudentHistory(query));
    } finally {
      setSearching(false);
    }
  };

  const totals = data?.totals;
  const cards = [
    { label: 'Eligible (list entries)', value: totals?.eligible },
    { label: 'Tokens issued', value: totals?.tokens },
    { label: 'Breakfast / Lunch / Dinner', value: totals ? `${totals.breakfast} / ${totals.lunch} / ${totals.dinner}` : undefined },
    { label: 'Eligible without Dinner token', value: totals?.noDinnerToken },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
        <p className="text-sm text-slate-500 mt-1">Food list and token summaries for catering verification and audit.</p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="text-xs font-medium text-slate-600">
            From
            <input type="date" value={filters.from} max={filters.to} onChange={e => set({ from: e.target.value })} className={`${field} mt-1`} />
          </label>
          <label className="text-xs font-medium text-slate-600">
            To
            <input type="date" value={filters.to} min={filters.from} onChange={e => set({ to: e.target.value })} className={`${field} mt-1`} />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Department
            <select value={filters.department} onChange={e => set({ department: e.target.value })} className={`${field} mt-1`}>
              <option value="">All departments</option>
              {data?.departments.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600">
            Meal
            <select value={filters.session} onChange={e => set({ session: e.target.value as ReportFilters['session'] })} className={`${field} mt-1`}>
              <option value="">All meals</option>
              <option value="BREAKFAST">Breakfast</option>
              <option value="LUNCH">Lunch</option>
              <option value="DINNER">Dinner</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {[['Today', 1], ['Last 7 days', 7], ['Last 30 days', 30]].map(([label, n]) => (
            <button key={label as string} type="button" onClick={() => preset(n as number)} className="px-3 py-1.5 rounded-full border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer">
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map(c => (
          <div key={c.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">{c.label}</div>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{loading ? '…' : c.value ?? 0}</div>
          </div>
        ))}
      </div>

      {/* Daily summary */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <h2 className="font-semibold text-slate-900">Daily food summary</h2>
          <button
            type="button"
            disabled={!data?.daily.length}
            onClick={() =>
              csvDownload(`daily-summary_${filters.from}_to_${filters.to}.csv`, [
                ['Date', 'List status', 'Eligible', 'Breakfast', 'Lunch', 'Dinner', 'Total tokens', 'Eligible without Dinner token'],
                ...data!.daily.map(d => [d.date, d.listStatus, d.eligible, d.breakfast, d.lunch, d.dinner, d.totalTokens, d.noDinnerToken]),
              ])
            }
            className="text-xs font-medium text-indigo-700 hover:bg-indigo-50 px-3 py-1.5 rounded-lg disabled:opacity-40 cursor-pointer"
          >
            Export CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className={th}>Date</th><th className={th}>List</th><th className={th}>Eligible</th>
                <th className={th}>Breakfast</th><th className={th}>Lunch</th><th className={th}>Dinner</th>
                <th className={th}>Total tokens</th><th className={th}>No Dinner token</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!data?.daily.length && (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">{loading ? 'Loading…' : 'No food lists or tokens in this range.'}</td></tr>
              )}
              {data?.daily.map(d => (
                <tr key={d.date} className="tabular-nums">
                  <td className="px-4 py-2.5 font-medium text-slate-800">{formatISTDateDMY(d.date)}</td>
                  <td className="px-4 py-2.5 text-slate-600">{d.listStatus}</td>
                  <td className="px-4 py-2.5">{d.eligible}</td>
                  <td className="px-4 py-2.5">{d.breakfast}</td>
                  <td className="px-4 py-2.5">{d.lunch}</td>
                  <td className="px-4 py-2.5">{d.dinner}</td>
                  <td className="px-4 py-2.5 font-semibold">{d.totalTokens}</td>
                  <td className="px-4 py-2.5">{d.noDinnerToken}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Student history */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <h2 className="font-semibold text-slate-900">Member history</h2>
        <form onSubmit={search} className="flex gap-2">
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Roll number, last digits or name" className={field} />
          <button type="submit" disabled={searching || !query.trim()} className="px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-medium disabled:opacity-50 cursor-pointer">
            {searching ? 'Searching…' : 'Search'}
          </button>
        </form>

        {history && !history.found && <p className="text-sm text-slate-500">{history.message}</p>}

        {history?.found && history.student && (
          <div className="space-y-3">
            <div className="text-sm">
              <span className="font-bold text-slate-900">{history.student.name}</span>
              <span className="text-slate-500"> · {history.student.id} · {history.student.department}{history.student.year ? ` · Year ${history.student.year}` : ''}</span>
            </div>
            <div className="text-xs text-slate-600">
              On the food list for <b>{history.listDates.length}</b> day{history.listDates.length === 1 ? '' : 's'} · <b>{history.tokens.length}</b> token{history.tokens.length === 1 ? '' : 's'} issued
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr><th className={th}>Date</th><th className={th}>Meal</th><th className={th}>Token</th><th className={th}>Time</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!history.tokens.length && (
                  <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-400">No tokens issued yet.</td></tr>
                )}
                {history.tokens.map(t => (
                  <tr key={t.tokenNumber}>
                    <td className="px-4 py-2.5">{formatISTDateDMY(t.date)}</td>
                    <td className="px-4 py-2.5 capitalize">{t.session.toLowerCase()}</td>
                    <td className="px-4 py-2.5 font-mono">{t.tokenNumber}</td>
                    <td className="px-4 py-2.5">{t.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
