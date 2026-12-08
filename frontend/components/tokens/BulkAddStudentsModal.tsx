'use client';

import { useMemo, useState } from 'react';
import { createStudent, type StudentRecord } from '@/lib/tokens/actions';
import { UNDERGRAD_DEPARTMENTS, POSTGRAD_DEPARTMENTS } from '@/lib/tokens/departmentUtils';
import {
  academicYearStart,
  BACHELOR_DURATION_YEARS,
  MASTER_DURATION_YEARS,
  parseStudentId,
  studentEmailFromId,
} from '@/lib/tokens/studentIdParser';

interface Row {
  key: number;
  id: string;
  name: string;
  phone: string;
  department: string;
  /** Set once the user picks a department by hand, so ID edits stop overwriting it. */
  deptTouched: boolean;
  /** Server-side error from the last save attempt. */
  serverError?: string;
}

interface Props {
  existingIds: Set<string>;
  onClose: () => void;
  /** Called with every student saved, so the page can update its list. */
  onSaved: (students: StudentRecord[]) => void;
}

const INITIAL_ROWS = 5;
const DEFAULT_DEPT = '';

let rowKey = 0;
const blankRow = (): Row => ({
  key: ++rowKey,
  id: '',
  name: '',
  phone: '',
  department: DEFAULT_DEPT,
  deptTouched: false,
});

/** Re-derives department from the ID unless the user chose one manually. */
function withId(row: Row, rawId: string): Row {
  const id = rawId.toUpperCase().replace(/\s/g, '');
  const parsed = parseStudentId(id);
  return {
    ...row,
    id,
    serverError: undefined,
    department: !row.deptTouched && parsed?.department ? parsed.department : row.department,
  };
}

function validate(row: Row, allRows: Row[], existingIds: Set<string>): string | null {
  const parsed = parseStudentId(row.id);
  if (!parsed) return 'ID format: SIT23CS108 (B.E.) or SECP24ES01 (M.E.)';
  if (parsed.batchIssue === 'graduated') return `Batch ${parsed.joinYear} has completed the course`;
  if (parsed.batchIssue === 'future') return `Batch ${parsed.joinYear} hasn't joined yet`;
  if (existingIds.has(row.id)) return 'Already registered';
  if (allRows.some(r => r.key !== row.key && r.id === row.id)) return 'Duplicate in table';
  if (!row.name.trim()) return 'Name required';
  if (!row.department) return 'Select department';
  return null;
}

export default function BulkAddStudentsModal({ existingIds, onClose, onSaved }: Props) {
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: INITIAL_ROWS }, blankRow));
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const startYear = academicYearStart();
  const firstBatch = startYear - BACHELOR_DURATION_YEARS + 1;
  const firstMasterBatch = startYear - MASTER_DURATION_YEARS + 1;

  const update = (key: number, patch: Partial<Row>) =>
    setRows(rs => rs.map(r => (r.key === key ? { ...r, serverError: undefined, ...patch } : r)));

  /** Pasting several lines (from Excel / a list) into any ID cell fills one row per line. */
  const handlePaste = (key: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2 && !/[\t,]/.test(text)) return; // plain single value → normal typing
    e.preventDefault();

    const parsedLines = lines.map(l => {
      const [id = '', name = '', phone = ''] = l.split(/\t|,/).map(c => c.trim());
      return { id, name, phone };
    });

    setRows(rs => {
      const startIdx = rs.findIndex(r => r.key === key);
      const next = [...rs];
      parsedLines.forEach((p, i) => {
        const idx = startIdx + i;
        const base = next[idx] ?? blankRow();
        const filled = withId({ ...base, name: p.name || base.name, phone: p.phone || base.phone }, p.id);
        if (next[idx]) next[idx] = filled;
        else next.push(filled);
      });
      return next;
    });
  };

  const addRows = (n: number) => setRows(rs => [...rs, ...Array.from({ length: n }, blankRow)]);
  const removeRow = (key: number) =>
    setRows(rs => (rs.length > 1 ? rs.filter(r => r.key !== key) : [blankRow()]));

  const filledRows = useMemo(() => rows.filter(r => r.id || r.name.trim() || r.phone), [rows]);
  const errors = useMemo(
    () => new Map(filledRows.map(r => [r.key, r.serverError ?? validate(r, rows, existingIds)])),
    [filledRows, rows, existingIds],
  );
  const invalidCount = [...errors.values()].filter(Boolean).length;

  const handleSave = async () => {
    setShowErrors(true);
    if (filledRows.length === 0 || invalidCount > 0) return;

    setSaving(true);
    const saved: StudentRecord[] = [];
    const failed = new Map<number, string>();

    for (const r of filledRows) {
      const parsed = parseStudentId(r.id)!;
      try {
        const res = await createStudent({
          id: r.id,
          name: r.name.trim(),
          courseType: parsed.courseType,
          department: r.department,
          year: parsed.year,
          email: studentEmailFromId(r.id),
          phone: r.phone.trim() || undefined,
          status: 'Active',
        });
        if (res.success && res.student) saved.push(res.student);
        else failed.set(r.key, res.message || 'Failed to save');
      } catch (e: any) {
        failed.set(r.key, e?.message || 'Failed to save');
      }
    }

    setSaving(false);
    if (saved.length) onSaved(saved);

    if (failed.size === 0) {
      onClose();
    } else {
      // Keep only the rows that failed, with their error shown
      setRows(rs => rs.filter(r => failed.has(r.key)).map(r => ({ ...r, serverError: failed.get(r.key) })));
    }
  };

  const cell =
    'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white';

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-[1400px] max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">🎓</span>
            <div>
              <h3 className="font-bold text-slate-900 text-lg leading-tight">Add Students</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter the roll number — year, course, department and email fill in automatically. B.E. IDs have a 3-letter prefix (SIT23CS108), M.E. IDs a 4-letter one (SECP24ES01). Current batches: B.E. {firstBatch}–{startYear}, M.E. {firstMasterBatch}–{startYear}.
                You can paste a list (ID, name, phone) from Excel.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl leading-none cursor-pointer">
            ×
          </button>
        </div>

        <div className="px-8 py-5 overflow-auto">
          <table className="w-full min-w-[1350px] table-fixed text-left border-separate border-spacing-x-4 border-spacing-y-3 -mx-4">
            <colgroup>
              <col className="w-8" />
              <col className="w-40" />
              <col />
              <col className="w-16" />
              <col className="w-80" />
              <col className="w-44" />
              <col className="w-36" />
              <col className="w-8" />
            </colgroup>
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-500 [&>th]:pb-1">
                <th className="w-8 font-semibold">#</th>
                <th className="font-semibold">Roll No *</th>
                <th className="font-semibold">Full Name *</th>
                <th className="font-semibold">Year</th>
                <th className="font-semibold">Department *</th>
                <th className="font-semibold">Phone (optional)</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const parsed = parseStudentId(r.id);
                const err = errors.get(r.key);
                const showErr = err && (showErrors || r.serverError || (r.id.length >= 8 && parsed && !parsed.inCurrentBatches));
                return (
                  <tr key={r.key} className="align-top">
                    <td className="text-xs text-slate-400 pt-3">{i + 1}</td>
                    <td>
                      <input
                        value={r.id}
                        onChange={e => update(r.key, withId(r, e.target.value))}
                        onPaste={e => handlePaste(r.key, e)}
                        placeholder="SIT23CS108"
                        autoFocus={i === 0}
                        className={`${cell} font-mono uppercase ${showErr ? 'border-rose-400' : ''}`}
                      />
                      {parsed && <div className="text-[10px] text-slate-400 mt-0.5 font-mono truncate">{studentEmailFromId(r.id)}</div>}
                    </td>
                    <td>
                      <input
                        value={r.name}
                        onChange={e => update(r.key, { name: e.target.value })}
                        placeholder="e.g. Anand R"
                        className={cell}
                      />
                    </td>
                    <td className="pt-2.5">
                      {parsed?.inCurrentBatches ? (
                        <span className="inline-block px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold">
                          {parsed.courseType === 'Master' ? 'M.E. ' : ''}Yr {parsed.year}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td>
                      <select
                        value={r.department}
                        onChange={e => update(r.key, { department: e.target.value, deptTouched: true })}
                        className={`${cell} text-xs`}
                      >
                        <option value="">Select…</option>
                        {(parsed?.courseType === 'Master' ? POSTGRAD_DEPARTMENTS : UNDERGRAD_DEPARTMENTS).map(d => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        value={r.phone}
                        onChange={e => update(r.key, { phone: e.target.value })}
                        placeholder="9876543210"
                        className={cell}
                      />
                    </td>
                    <td className="pt-2">
                      <button
                        type="button"
                        onClick={() => removeRow(r.key)}
                        title="Remove row"
                        className="text-slate-300 hover:text-rose-500 text-lg leading-none cursor-pointer"
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {showErrors && invalidCount > 0 && (
            <ul className="mt-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3 space-y-0.5">
              {rows.map((r, i) => {
                const e = errors.get(r.key);
                return e ? (
                  <li key={r.key}>
                    Row {i + 1}{r.id ? ` (${r.id})` : ''}: {e}
                  </li>
                ) : null;
              })}
            </ul>
          )}

          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => addRows(1)} className="text-sm text-indigo-700 hover:bg-indigo-50 px-3 py-1.5 rounded-lg font-medium cursor-pointer">
              + Add row
            </button>
            <button type="button" onClick={() => addRows(5)} className="text-sm text-indigo-700 hover:bg-indigo-50 px-3 py-1.5 rounded-lg font-medium cursor-pointer">
              + Add 5 rows
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-100 shrink-0">
          <span className="text-xs text-slate-500">
            {filledRows.length} student{filledRows.length === 1 ? '' : 's'} to add
          </span>
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || filledRows.length === 0}
              className="px-4 py-2 text-sm text-white rounded-lg font-medium shadow-xs cursor-pointer disabled:opacity-50 bg-indigo-700 hover:bg-indigo-800 flex items-center gap-1.5"
            >
              {saving ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Saving…
                </>
              ) : (
                `Save ${filledRows.length || ''} Student${filledRows.length === 1 ? '' : 's'}`.replace('  ', ' ')
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
