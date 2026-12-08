'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Badge from '@/components/tokens/Badge';
import BulkAddStudentsModal from '@/components/tokens/BulkAddStudentsModal';
import {
  getStudentsBundle,
  createIntern,
  updateStudent,
  deleteStudent,
  type StudentRecord,
} from '@/lib/tokens/actions';
import { UNDERGRAD_DEPARTMENTS, POSTGRAD_DEPARTMENTS } from '@/lib/tokens/departmentUtils';

const years = ['All', '1', '2', '3', '4', '5'];
const PAGE_SIZE = 10;

type View = 'list' | 'detail';
type CategoryTab = 'all' | 'students' | 'interns';

const isInternRecord = (s: StudentRecord) => s.category === 'Intern' || s.courseType === 'Intern' || s.id.startsWith('INT-');

const inputClass =
  'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';
const filterClass =
  'border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white';

export default function Students() {
  const [studentList, setStudentList] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [categoryTab, setCategoryTab] = useState<CategoryTab>('all');
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [view, setView] = useState<View>('list');
  const [selected, setSelected] = useState<StudentRecord | null>(null);

  // Add members
  const [showAddStudents, setShowAddStudents] = useState(false);
  const [showAddIntern, setShowAddIntern] = useState(false);
  const [internForm, setInternForm] = useState({ startupName: '', name: '', id: '' });
  const [internError, setInternError] = useState('');
  const [isSavingIntern, setIsSavingIntern] = useState(false);

  // Edit / delete
  const [studentToEdit, setStudentToEdit] = useState<StudentRecord | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    courseType: 'Bachelor',
    department: '',
    year: '1',
    email: '',
    phone: '',
    status: 'Active',
  });
  const [editError, setEditError] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [studentToDelete, setStudentToDelete] = useState<StudentRecord | null>(null);
  const [isMakingCards, setIsMakingCards] = useState(false);

  const [toast, setToast] = useState('');
  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(''), 3000);
  };

  const loadData = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    try {
      const bundle = await getStudentsBundle();
      setStudentList(bundle.students);
    } catch (error) {
      console.error(error);
      showToast('Error loading registry records.');
    } finally {
      setLoading(false);
    }
  }, []);

  const initialLoadRef = useRef(false);
  useEffect(() => {
    if (!initialLoadRef.current) {
      initialLoadRef.current = true;
      void loadData();
    }
  }, [loadData]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, courseFilter, deptFilter, yearFilter, categoryTab]);

  const studentCount = studentList.filter(s => !isInternRecord(s)).length;
  const internCount = studentList.length - studentCount;

  const filtered = useMemo(
    () =>
      studentList.filter(s => {
        const isIntern = isInternRecord(s);
        if (categoryTab === 'students' && isIntern) return false;
        if (categoryTab === 'interns' && !isIntern) return false;

        const q = search.toLowerCase();
        const matchQ =
          !q ||
          s.id.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          (s.phone && s.phone.includes(q)) ||
          (s.startupName && s.startupName.toLowerCase().includes(q)) ||
          (s.department && s.department.toLowerCase().includes(q));
        const matchCourse = courseFilter === 'All' || (s.courseType || 'Bachelor') === courseFilter;
        const matchDept = deptFilter === 'All' || s.department === deptFilter;
        const matchYear = yearFilter === 'All' || String(s.year) === yearFilter;
        return matchQ && matchCourse && matchDept && matchYear;
      }),
    [studentList, categoryTab, search, courseFilter, deptFilter, yearFilter],
  );

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const paginatedStudents = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  // Printable ID cards (8 per A4 page) with a scannable QR for the mess, for whoever the filters show.
  const handleDownloadIdCards = async () => {
    if (filtered.length === 0) {
      showToast('No members to print. Adjust the filters first.');
      return;
    }
    setIsMakingCards(true);
    try {
      const { generateStudentIdBadgesPdf } = await import('@/lib/tokens/generateStudentIdPdf');
      const doc = await generateStudentIdBadgesPdf(
        filtered.map(m => ({ id: m.id, name: m.name, department: m.department, year: m.year })),
      );
      doc.save(`id-cards-${filtered.length}-members.pdf`);
    } catch (error) {
      console.error('ID card generation failed:', error);
      showToast('Could not generate the ID cards.');
    } finally {
      setIsMakingCards(false);
    }
  };

  const handleSaveIntern = async () => {
    setInternError('');
    if (!internForm.startupName.trim()) return setInternError('Startup / Company Name is required.');

    setIsSavingIntern(true);
    try {
      const res = await createIntern({
        startupName: internForm.startupName,
        name: internForm.name || undefined,
        id: internForm.id || undefined,
      });
      if (res.success && res.student) {
        const added = res.student;
        showToast(res.message);
        setStudentList(prev => [added, ...prev.filter(s => s.id !== added.id)]);
        setInternForm({ startupName: '', name: '', id: '' });
        setShowAddIntern(false);
        void loadData(true);
      } else {
        setInternError(res.message);
      }
    } finally {
      setIsSavingIntern(false);
    }
  };

  const handleOpenEdit = (student: StudentRecord) => {
    setStudentToEdit(student);
    setEditForm({
      name: student.name,
      courseType: student.courseType || 'Bachelor',
      department: isInternRecord(student) ? student.startupName || student.department : student.department,
      year: String(student.year || 1),
      email: student.email,
      phone: student.phone || '',
      status: student.status,
    });
    setEditError('');
  };

  const handleSaveEdit = async () => {
    if (!studentToEdit) return;
    const isIntern = isInternRecord(studentToEdit);
    if (!editForm.name.trim() && !isIntern) return setEditError('Full Name is required.');
    if (!isIntern && !editForm.department) return setEditError('Department is required.');
    if (!isIntern && !editForm.email.trim()) return setEditError('Email Address is required.');
    if (isIntern && !editForm.department.trim()) return setEditError('Startup / Company Name is required.');

    setIsSavingEdit(true);
    setEditError('');
    try {
      const res = await updateStudent(studentToEdit.id, {
        name: editForm.name,
        courseType: isIntern ? 'Intern' : editForm.courseType,
        department: editForm.department,
        year: Number(editForm.year) || 1,
        email: editForm.email,
        phone: editForm.phone || null,
        status: editForm.status,
      });
      if (res.success && res.student) {
        const updated = res.student;
        showToast(res.message);
        setStudentList(prev => prev.map(s => (s.id === updated.id ? updated : s)));
        if (selected?.id === updated.id) setSelected(updated);
        setStudentToEdit(null);
        void loadData(true);
      } else {
        setEditError(res.message);
      }
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'Server error while saving changes.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!studentToDelete) return;
    try {
      const res = await deleteStudent(studentToDelete.id);
      showToast(res.message);
      if (res.success) {
        const removed = studentToDelete.id;
        setStudentList(prev => prev.filter(s => s.id !== removed));
        if (selected?.id === removed) {
          setSelected(null);
          setView('list');
        }
        void loadData(true);
      }
    } catch {
      showToast('Error deleting member.');
    } finally {
      setStudentToDelete(null);
    }
  };

  if (view === 'detail' && selected) {
    const isIntern = isInternRecord(selected);
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <button onClick={() => setView('list')} className="text-sm text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer">
            ← Back to Registry
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleOpenEdit(selected)}
              className="px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
            >
              ✏️ Edit Member
            </button>
            <button
              onClick={() => setStudentToDelete(selected)}
              className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-xs"
            >
              🗑 Delete
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 max-w-xl">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-lg">
              {isIntern ? '💼' : selected.name[0]}
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-lg leading-tight">{selected.name}</h3>
              <span className="font-mono text-xs text-indigo-700 font-bold">{selected.id}</span>
            </div>
          </div>

          <div className="text-xs space-y-2 pt-2 border-t border-slate-100">
            {[
              { l: 'Category', v: isIntern ? 'Startup Intern' : 'College Student' },
              { l: isIntern ? 'Startup / Company' : 'Department', v: selected.startupName || selected.department },
              { l: isIntern ? 'Role' : 'Year of Study', v: isIntern ? 'Intern' : `Year ${selected.year}` },
              { l: 'Email', v: selected.email },
              { l: 'Phone', v: selected.phone || '—' },
            ].map(row => (
              <div key={row.l} className="flex justify-between py-1 border-b border-slate-50">
                <span className="text-slate-500">{row.l}</span>
                <span className="text-slate-700 font-medium">{row.v}</span>
              </div>
            ))}
            <div className="flex justify-between items-center pt-2">
              <span className="text-slate-500">Status</span>
              <Badge status={selected.status} />
            </div>
          </div>
        </div>

        {renderModals()}
      </div>
    );
  }

  function renderModals() {
    const editingIntern = studentToEdit ? isInternRecord(studentToEdit) : false;
    return (
      <>
        {showAddStudents && (
          <BulkAddStudentsModal
            existingIds={new Set(studentList.map(s => s.id.toUpperCase()))}
            onClose={() => setShowAddStudents(false)}
            onSaved={saved => {
              showToast(`${saved.length} student${saved.length === 1 ? '' : 's'} registered successfully.`);
              setStudentList(prev => [...saved, ...prev.filter(p => !saved.some(n => n.id === p.id))]);
              void loadData(true);
            }}
          />
        )}

        {showAddIntern && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between p-5 border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl">💼</span>
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg leading-tight">Register Startup Intern</h3>
                    <p className="text-xs text-slate-500">Only the startup name is needed</p>
                  </div>
                </div>
                <button onClick={() => { setShowAddIntern(false); setInternError(''); }} className="text-slate-400 hover:text-slate-600 text-xl leading-none cursor-pointer">
                  ×
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900">
                  <strong className="font-semibold">Simple startup onboarding:</strong>
                  <p className="mt-0.5 text-slate-600">
                    Only the startup name is needed. Any ID works: scan or type the card&apos;s ID and it becomes theirs. Leave the ID empty to
                    generate one (INT-0001, INT-0002, …). You can also skip this and register an unknown ID straight from the Daily Food List
                    when it is scanned.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Startup / Company Name *</label>
                  <input
                    type="text"
                    value={internForm.startupName}
                    onChange={e => setInternForm(p => ({ ...p, startupName: e.target.value }))}
                    placeholder="e.g. SkyRobotics Hub, AgriTech Innovations"
                    className={inputClass}
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">ID (optional)</label>
                  <input
                    type="text"
                    value={internForm.id}
                    onChange={e => setInternForm(p => ({ ...p, id: e.target.value }))}
                    placeholder="Scan or type any ID, or leave empty to generate one"
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Intern Name (optional)</label>
                  <input
                    type="text"
                    value={internForm.name}
                    onChange={e => setInternForm(p => ({ ...p, name: e.target.value }))}
                    placeholder="Leave empty to use the startup name"
                    className={inputClass}
                  />
                </div>

                {internError && (
                  <p className="text-xs text-rose-600 bg-rose-50 p-2.5 rounded-lg border border-rose-200">{internError}</p>
                )}
              </div>

              <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => { setShowAddIntern(false); setInternError(''); }}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveIntern}
                  disabled={isSavingIntern}
                  className="px-4 py-2 text-sm text-white rounded-lg transition-colors font-medium shadow-xs cursor-pointer disabled:opacity-50 bg-amber-600 hover:bg-amber-700"
                >
                  {isSavingIntern ? 'Saving...' : 'Save Startup Intern'}
                </button>
              </div>
            </div>
          </div>
        )}

        {studentToEdit && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between p-5 border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-800 text-lg">Quick Edit Member</h3>
                  <span className="font-mono text-xs bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-200 font-semibold">
                    {studentToEdit.id}
                  </span>
                </div>
                <button onClick={() => { setStudentToEdit(null); setEditError(''); }} className="text-slate-400 hover:text-slate-600 text-xl leading-none cursor-pointer">
                  ×
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Full Name {editingIntern ? '(optional)' : '*'}</label>
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                {editingIntern ? (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Startup / Company Name *</label>
                    <input
                      type="text"
                      value={editForm.department}
                      onChange={e => setEditForm(p => ({ ...p, department: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Department *</label>
                      <select
                        value={editForm.department}
                        onChange={e => setEditForm(p => ({ ...p, department: e.target.value }))}
                        className={`${inputClass} bg-white`}
                      >
                        <option value="">Select…</option>
                        <optgroup label="Bachelor Programs">
                          {UNDERGRAD_DEPARTMENTS.map(d => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Master & Integrated Programs">
                          {POSTGRAD_DEPARTMENTS.map(d => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </optgroup>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Course Type</label>
                        <select
                          value={editForm.courseType}
                          onChange={e => setEditForm(p => ({ ...p, courseType: e.target.value }))}
                          className={`${inputClass} bg-white`}
                        >
                          <option value="Bachelor">Bachelor</option>
                          <option value="Master">Master</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Year of Study</label>
                        <select
                          value={editForm.year}
                          onChange={e => setEditForm(p => ({ ...p, year: e.target.value }))}
                          className={`${inputClass} bg-white`}
                        >
                          {['1', '2', '3', '4', '5'].map(y => (
                            <option key={y} value={y}>Year {y}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Email Address {editingIntern ? '(optional)' : '*'}
                  </label>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={e => setEditForm(p => ({ ...p, email: e.target.value }))}
                    placeholder="e.g. member@sairam.edu.in or intern@startup.com"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Phone Number</label>
                    <input
                      type="text"
                      value={editForm.phone}
                      onChange={e => setEditForm(p => ({ ...p, phone: e.target.value }))}
                      placeholder="9876543210"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Status *</label>
                    <select
                      value={editForm.status}
                      onChange={e => setEditForm(p => ({ ...p, status: e.target.value }))}
                      className={`${inputClass} bg-white`}
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                {editError && (
                  <p className="text-xs text-rose-600 bg-rose-50 p-2.5 rounded-lg border border-rose-200">{editError}</p>
                )}
              </div>

              <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => { setStudentToEdit(null); setEditError(''); }}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  disabled={isSavingEdit}
                  className="px-4 py-2 text-sm bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white rounded-lg transition-colors font-medium shadow-xs cursor-pointer"
                >
                  {isSavingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        )}

        {studentToDelete && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
              <h3 className="font-semibold text-slate-800 text-lg mb-2">Delete Member?</h3>
              <p className="text-sm text-slate-500 mb-4">
                Are you sure you want to delete <span className="font-bold text-slate-800">{studentToDelete.name}</span> (
                <span className="font-mono text-indigo-700">{studentToDelete.id}</span>)? Tokens already issued to them are kept.
              </p>
              <div className="flex justify-end gap-3">
                <button onClick={() => setStudentToDelete(null)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 text-sm bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-medium transition-colors cursor-pointer shadow-xs"
                >
                  Delete Member
                </button>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div className="fixed bottom-6 right-6 z-[60] bg-slate-900 text-white text-sm px-4 py-2.5 rounded-xl shadow-lg">{toast}</div>
        )}
      </>
    );
  }

  const tabClass = (active: boolean, activeColor = 'text-indigo-700') =>
    `flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
      active ? `bg-white ${activeColor} shadow-xs` : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Members &amp; Students Registry</h1>
          <p className="text-sm text-slate-500 mt-1">Manage college students and startup interns who use the incubation mess.</p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={handleDownloadIdCards}
            disabled={isMakingCards}
            className="bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 border border-slate-300 text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer shadow-xs inline-flex items-center gap-1.5"
            title="Download printable ID cards for the members shown"
          >
            <span>🪪</span>
            <span>{isMakingCards ? 'Preparing…' : 'ID Cards (PDF)'}</span>
          </button>
          {categoryTab !== 'interns' && (
            <button
              onClick={() => setShowAddStudents(true)}
              className="bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer shadow-xs inline-flex items-center gap-1.5"
            >
              <span>+</span>
              <span>Add Student</span>
            </button>
          )}
          {categoryTab !== 'students' && (
            <button
              onClick={() => setShowAddIntern(true)}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer shadow-xs inline-flex items-center gap-1.5"
            >
              <span>+</span>
              <span>Add Startup Intern</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl w-fit">
        <button onClick={() => setCategoryTab('all')} className={tabClass(categoryTab === 'all')}>
          All Members ({studentList.length})
        </button>
        <button onClick={() => setCategoryTab('students')} className={tabClass(categoryTab === 'students')}>
          <span>🎓</span>
          <span>Students ({studentCount})</span>
        </button>
        <button onClick={() => setCategoryTab('interns')} className={tabClass(categoryTab === 'interns', 'text-amber-800')}>
          <span>💼</span>
          <span>Startup Interns ({internCount})</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by ID / Last 4 digits, Name, or Startup…"
          className={`${filterClass} w-80`}
        />
        {categoryTab !== 'interns' && (
          <>
            <select value={courseFilter} onChange={e => setCourseFilter(e.target.value)} className={filterClass}>
              <option value="All">All Course Types</option>
              <option value="Bachelor">Bachelor</option>
              <option value="Master">Master</option>
            </select>
            <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)} className={`${filterClass} max-w-xs`}>
              <option value="All">All Departments</option>
              <optgroup label="Bachelor Programs (B.E. / B.Tech)">
                {UNDERGRAD_DEPARTMENTS.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </optgroup>
              <optgroup label="Master & Integrated Programs (M.E. / M.Tech / MBA)">
                {POSTGRAD_DEPARTMENTS.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </optgroup>
            </select>
            <select value={yearFilter} onChange={e => setYearFilter(e.target.value)} className={filterClass}>
              {years.map(y => (
                <option key={y} value={y}>{y === 'All' ? 'All Years' : `Year ${y}`}</option>
              ))}
            </select>
          </>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-slate-400 text-sm">
            <div className="animate-spin w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full mx-auto mb-2"></div>
            Loading master registry...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <div className="text-3xl mb-3">👤</div>
            <div className="font-medium text-slate-700">{studentList.length === 0 ? 'No members yet' : 'No members found'}</div>
            <div className="text-sm text-slate-400 mt-1">
              {studentList.length === 0 ? 'Add students and startup interns to start building food lists.' : 'Try adjusting your search or filters.'}
            </div>
            <div className="mt-4 flex justify-center gap-2">
              {categoryTab !== 'interns' && (
                <button onClick={() => setShowAddStudents(true)} className="bg-indigo-700 text-white text-sm px-4 py-2 rounded-lg hover:bg-indigo-800 transition-colors cursor-pointer">
                  + Add Student
                </button>
              )}
              {categoryTab !== 'students' && (
                <button onClick={() => setShowAddIntern(true)} className="bg-amber-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-amber-700 transition-colors cursor-pointer">
                  + Add Startup Intern
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                <tr>
                  <th className="text-center py-3 px-3 w-12">S.No</th>
                  <th className="py-3 px-4">Member ID</th>
                  <th className="py-3 px-4">Member Name</th>
                  <th className="py-3 px-4">Affiliation / Dept</th>
                  <th className="py-3 px-4">Year / Role</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedStudents.map((s, idx) => {
                  const isIntern = isInternRecord(s);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 text-xs text-slate-500 font-medium text-center">{startIndex + idx + 1}</td>
                      <td className="py-3 px-4 text-xs font-mono font-bold">
                        <span className={isIntern ? 'text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200' : 'text-indigo-700'}>{s.id}</span>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        <div className="flex items-center gap-1.5">
                          <span>{s.name}</span>
                          {isIntern && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">💼 INTERN</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700">
                        {isIntern ? <span className="font-bold text-amber-900">{s.startupName || s.department}</span> : <span>{s.department}</span>}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {isIntern ? (
                          <span className="text-slate-500 font-mono text-[11px]">Startup Intern</span>
                        ) : (
                          <span>Year {s.year} · {s.courseType}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        <div>{s.phone || '—'}</div>
                        <div className="text-[11px] text-slate-400 font-mono truncate max-w-xs">{s.email}</div>
                      </td>
                      <td className="py-3 px-4"><Badge status={s.status} /></td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => handleOpenEdit(s)}
                          className="text-xs text-amber-700 hover:text-amber-900 font-semibold hover:underline mr-3 cursor-pointer inline-flex items-center gap-1"
                          title="Quick edit member details"
                        >
                          ✏️ Edit
                        </button>
                        <button
                          onClick={() => { setSelected(s); setView('detail'); }}
                          className="text-xs text-indigo-600 hover:text-indigo-800 font-medium hover:underline mr-3 cursor-pointer"
                        >
                          Profile
                        </button>
                        <button onClick={() => setStudentToDelete(s)} className="text-xs text-rose-600 hover:text-rose-800 font-medium hover:underline cursor-pointer">
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 bg-slate-50/50">
              <div>
                Showing <span className="font-semibold text-slate-800">{startIndex + 1}</span> to{' '}
                <span className="font-semibold text-slate-800">{Math.min(startIndex + PAGE_SIZE, filtered.length)}</span> of{' '}
                <span className="font-semibold text-slate-800">{filtered.length}</span> members
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed font-medium text-slate-700 transition-colors cursor-pointer"
                >
                  ← Previous
                </button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                    <button
                      key={p}
                      onClick={() => setCurrentPage(p)}
                      className={`w-7 h-7 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        currentPage === p ? 'bg-indigo-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-200/70'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <button
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed font-medium text-slate-700 transition-colors cursor-pointer"
                >
                  Next →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {renderModals()}
    </div>
  );
}
