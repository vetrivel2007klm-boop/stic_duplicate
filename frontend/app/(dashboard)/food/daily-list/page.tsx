'use client';

import { useState, useEffect, useCallback, useRef, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Badge from '@/components/tokens/Badge';
import FoodRequestLetterModal from '@/components/tokens/FoodRequestLetterModal';
import TokenPrintSlip, { type TokenPrintData } from '@/components/tokens/TokenPrintSlip';
import TokenSlipModal from '@/components/tokens/TokenSlipModal';
import {
  getDailyFoodList,
  addStudentToDailyList,
  addBulkStudentsToDailyList,
  removeStudentFromDailyList,
  getDatewiseFoodLogs,
  getNightStayBatchAudit,
  scanStudentIntoDailyFoodList,
  finalizeFoodList,
  reopenFoodList,
  type FoodListDetails,
  type FoodListEntry,
  type DatewiseLogSummary,
  type NightStayBatchAuditDetails,
} from '@/lib/tokens/actions';
import { downloadFile, getStaffSession, tokenFetch } from '@/lib/tokens/actions';
import {
  getStudents,
  getStudentById,
  createIntern,
  type StudentRecord,
} from '@/lib/tokens/actions';
import { getTodayISTDateString, getNextISTDateString, formatISTDateDMY, formatISTTime } from '@/lib/tokens/timeUtils';

type ActiveTab = 'list' | 'logs';

interface CachedDailyFoodListPayload {
  date: string;
  list: FoodListDetails;
  students: StudentRecord[];
  tokens: any[];
  timestamp: number;
}

// Module-level in-memory cache that persists across Next.js client-side route transitions
const globalDateCache = new Map<string, FoodListDetails>();
let globalStudentsCache: StudentRecord[] = [];
let globalTokensCache: any[] = [];

function getInitialWorkingDate(searchParams: { get: (k: string) => string | null }, todayStr: string): string {
  // 1. Check URL query param ?date=YYYY-MM-DD
  const dateParam = searchParams.get('date');
  if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    return dateParam;
  }
  // 2. Check sessionStorage
  if (typeof window !== 'undefined') {
    try {
      const saved = sessionStorage.getItem('active_food_list_date');
      if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) {
        return saved;
      }
    } catch {}
  }
  // 3. Fallback to today
  return todayStr;
}

function getInitialFoodListData(targetDate: string): {
  list: FoodListDetails;
  students: StudentRecord[];
  tokens: any[];
} {
  // 1. Check in-memory global cache (survives client-side page transitions in 0ms)
  if (globalDateCache.has(targetDate)) {
    return {
      list: globalDateCache.get(targetDate)!,
      students: globalStudentsCache,
      tokens: globalTokensCache,
    };
  }

  // 2. Check sessionStorage for foodlist cache
  if (typeof window !== 'undefined') {
    try {
      const storedFoodList = sessionStorage.getItem('incubation_foodlist_cache');
      if (storedFoodList) {
        const parsed = JSON.parse(storedFoodList);
        if (parsed && parsed.date === targetDate && parsed.list) {
          globalDateCache.set(targetDate, parsed.list);
          if (parsed.students?.length) globalStudentsCache = parsed.students;
          if (parsed.tokens?.length) globalTokensCache = parsed.tokens;
          return {
            list: parsed.list,
            students: globalStudentsCache,
            tokens: globalTokensCache,
          };
        }
      }

      // 3. Fallback to dashboard cache (if user was on dashboard, data is already ready!)
      const storedDashboard = sessionStorage.getItem('incubation_dashboard_cache');
      if (storedDashboard) {
        const parsed = JSON.parse(storedDashboard);
        if (parsed && parsed.date === targetDate) {
          const list: FoodListDetails = parsed.foodList || {
            date: targetDate,
            status: 'Draft',
            finalizedBy: null,
            finalizedAt: null,
            entries: [],
          };
          globalDateCache.set(targetDate, list);
          if (parsed.students?.length) globalStudentsCache = parsed.students;
          if (parsed.tokens?.length) globalTokensCache = parsed.tokens;
          return {
            list,
            students: globalStudentsCache,
            tokens: globalTokensCache,
          };
        }
      }
    } catch (e) {
      console.error('Session cache read error:', e);
    }
  }

  // 4. Default instant empty draft (0ms load time, never block on spinner)
  const defaultList: FoodListDetails = {
    date: targetDate,
    status: 'Draft',
    finalizedBy: null,
    finalizedAt: null,
    entries: [],
  };
  globalDateCache.set(targetDate, defaultList);
  return {
    list: defaultList,
    students: globalStudentsCache,
    tokens: globalTokensCache,
  };
}

export default function DailyFoodListPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center">
          <div className="animate-spin w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full mx-auto mb-2"></div>
          <p className="text-sm text-slate-500">Loading food list & tokens...</p>
        </div>
      }
    >
      <DailyFoodListContent />
    </Suspense>
  );
}

function DailyFoodListContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const todayStr = useMemo(() => getTodayISTDateString(), []);
  const initialDate = useMemo(() => getInitialWorkingDate(searchParams, todayStr), [searchParams, todayStr]);
  const initialData = useMemo(() => getInitialFoodListData(initialDate), [initialDate]);

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'logs' || tabParam === 'tokens') return 'logs';
    return 'list';
  });

  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [currentList, setCurrentList] = useState<FoodListDetails>(() => initialData.list);
  const [studentRegistry, setStudentRegistry] = useState<StudentRecord[]>(() => initialData.students);
  // Never show a blocking full-page loading spinner if initial shell exists!
  const [loading, setLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Print Slip & Modal states
  const [selectedPrintToken, setSelectedPrintToken] = useState<TokenPrintData | null>(null);
  const [isSlipModalOpen, setIsSlipModalOpen] = useState(false);

  // Datewise logs state
  const [datewiseLogs, setDatewiseLogs] = useState<DatewiseLogSummary[]>([]);
  const [logsFilterMode, setLogsFilterMode] = useState<'all' | 'active'>('all');
  const [logsLoading, setLogsLoading] = useState(false);
  const [selectedBatchAudit, setSelectedBatchAudit] = useState<NightStayBatchAuditDetails | null>(null);
  const [batchAuditLoading, setBatchAuditLoading] = useState(false);
  const [showBatchAuditModal, setShowBatchAuditModal] = useState(false);

  // Modals state for daily list
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [showLetterModal, setShowLetterModal] = useState(false);

  // Dedicated Hardware Barcode Scanner State (<5ms instant UI)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('incubation_scanner_sound');
      return saved !== 'false';
    }
    return true;
  });
  const [lastScannedStudent, setLastScannedStudent] = useState<{
    studentId: string;
    studentName: string;
    time: string;
  } | null>(null);
  const [highlightedStudentId, setHighlightedStudentId] = useState<string | null>(null);

  const toggleSound = () => {
    setSoundEnabled(prev => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('incubation_scanner_sound', String(next));
      }
      return next;
    });
  };

  const selectedDateRef = useRef<string>(selectedDate);
  const currentCountRef = useRef<number>(currentList?.entries.length || 0);
  const inFlightScansRef = useRef<Map<string, FoodListEntry>>(new Map());
  // Mutation tracking refs to eliminate background poll race conditions & UI flicker
  const pendingDeletionsRef = useRef<Map<string, number>>(new Map()); // studentIdUpper -> timestamp
  const pendingAdditionsRef = useRef<Map<string, FoodListEntry>>(new Map()); // studentIdUpper -> FoodListEntry
  const activeMutationsCountRef = useRef<number>(0);
  const lastMutationTimestampRef = useRef<number>(0);

  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);

  useEffect(() => {
    currentCountRef.current = currentList?.entries.length || 0;
  }, [currentList]);

  const [searchId, setSearchId] = useState('');
  const [isSearchingStudent, setIsSearchingStudent] = useState(false);
  const [foundStudent, setFoundStudent] = useState<StudentRecord | null | 'not-found'>(null);
  // An ID nobody has registered yet: ask for the startup name, then it becomes that intern's ID.
  const [startupPrompt, setStartupPrompt] = useState<{ code: string } | null>(null);
  const [startupNameInput, setStartupNameInput] = useState('');
  const [startupError, setStartupError] = useState('');
  const [isRegisteringStartup, setIsRegisteringStartup] = useState(false);
  const [bulkSelected, setBulkSelected] = useState<string[]>([]);
  const [bulkSearch, setBulkSearch] = useState('');
  const [toast, setToast] = useState('');

  const audioCtxRef = useRef<AudioContext | null>(null);

  const isFinalized = currentList?.status === 'Finalized';

  const handleFinalizeList = async () => {
    const count = currentList?.entries.length || 0;
    if (count === 0) {
      showToast('Add at least one member before finalizing the list.');
      return;
    }
    if (!window.confirm(`Finalize the ${formatISTDateDMY(selectedDate)} list with ${count} member${count === 1 ? '' : 's'}?\n\nMembers can no longer be added or removed until it is unlocked.`)) return;
    const session = await getStaffSession();
    const res = await finalizeFoodList(selectedDate, session.user?.name || 'Staff Member');
    showToast(res.message);
    if (res.success) {
      setCurrentList(prev => {
        const updated: FoodListDetails = {
          ...prev,
          status: 'Finalized',
          finalizedBy: session.user?.name || 'Staff Member',
          finalizedAt: new Date().toLocaleString('en-IN'),
        };
        globalDateCache.set(selectedDate, updated);
        return updated;
      });
    }
  };

  const handleUnlockList = async () => {
    if (!window.confirm(`Unlock the ${formatISTDateDMY(selectedDate)} list? It becomes a Draft again and members can be changed.`)) return;
    const res = await reopenFoodList(selectedDate);
    showToast(res.message);
    if (res.success) {
      setCurrentList(prev => {
        const updated: FoodListDetails = { ...prev, status: 'Draft', finalizedBy: null, finalizedAt: null };
        globalDateCache.set(selectedDate, updated);
        return updated;
      });
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  // Play subtle feedback chime (respects soundEnabled toggle)
  const playChime = useCallback((type: 'success' | 'warning' | 'error') => {
    if (!soundEnabled) return;
    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'success') {
        osc.frequency.setValueAtTime(523.25, ctx.currentTime);
        osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.1);
        osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      } else if (type === 'warning') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(349.23, ctx.currentTime);
        osc.frequency.setValueAtTime(261.63, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      } else {
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
      }
    } catch {}
  }, [soundEnabled]);

  // Sync tab with URL while preserving selectedDate
  const switchTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    const params = new URLSearchParams(window.location.search);
    if (tab === 'list') {
      params.delete('tab');
    } else {
      params.set('tab', tab);
    }
    if (selectedDate && selectedDate !== todayStr) {
      params.set('date', selectedDate);
    }
    const query = params.toString();
    router.replace(query ? `?${query}` : window.location.pathname, { scroll: false });
  };

  // Load the member registry once on mount (cached in memory)
  useEffect(() => {
    let isMounted = true;
    if (globalStudentsCache.length === 0) {
      getStudents()
        .then(students => {
          if (isMounted) {
            globalStudentsCache = students;
            setStudentRegistry(students);
          }
        })
        .catch(err => console.error('Registry load error:', err));
    }
    return () => {
      isMounted = false;
    };
  }, []);

  // Lightning-fast food list loader (<30ms, or 0ms from client cache)
  const loadData = useCallback(async (date: string, isBackground = false) => {
    const cached = globalDateCache.get(date);
    if (cached) {
      if (selectedDateRef.current === date) {
        setCurrentList(cached);
      }
      isBackground = true;
    } else if (!isBackground) {
      setLoading(true);
    }

    if (isBackground) {
      setIsRefreshing(true);
    }

    try {
      const list = await getDailyFoodList(date);
      globalDateCache.set(date, list);
      if (selectedDateRef.current === date) {
        setCurrentList(list);
      }

      // Persist to session storage
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(
            'incubation_foodlist_cache',
            JSON.stringify({
              date,
              list,
              students: globalStudentsCache,
              tokens: globalTokensCache,
              timestamp: Date.now(),
            })
          );
        } catch {}
      }
    } catch (e) {
      console.error(e);
      if (!isBackground) {
        showToast('Failed to load food list data from server.');
      }
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Load Datewise Logs data
  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const logs = await getDatewiseFoodLogs();
      setDatewiseLogs(logs);
    } catch (e) {
      console.error('Error loading logs:', e);
    } finally {
      setLogsLoading(false);
    }
  }, []);

  // Load detailed student-level audit for a night stay batch
  const openBatchAudit = useCallback(async (date: string) => {
    setBatchAuditLoading(true);
    setShowBatchAuditModal(true);
    try {
      const details = await getNightStayBatchAudit(date);
      setSelectedBatchAudit(details);
    } catch (e) {
      console.error(e);
      showToast('Error loading batch audit details.');
    } finally {
      setBatchAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    selectedDateRef.current = selectedDate;

    // Persist active working date to sessionStorage
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('active_food_list_date', selectedDate);
      } catch {}

      // Synchronize browser URL query param without triggering full component remount
      const params = new URLSearchParams(window.location.search);
      if (selectedDate === todayStr) {
        params.delete('date');
      } else {
        params.set('date', selectedDate);
      }
      const query = params.toString();
      const newUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
      window.history.replaceState(null, '', newUrl);
    }

    const hasCached = globalDateCache.has(selectedDate);
    if (hasCached) {
      const cached = globalDateCache.get(selectedDate)!;
      setCurrentList(cached);
      setLoading(false);
      loadData(selectedDate, true);
    } else {
      loadData(selectedDate, false);
    }
  }, [selectedDate, todayStr, loadData]);

  useEffect(() => {
    if (activeTab === 'logs') {
      loadLogs();
    }
  }, [activeTab, loadLogs]);

  // Coordinated Micro-Poll to sync multi-operator list updates in background without race condition flicker
  useEffect(() => {
    let abortCtrl: AbortController | null = null;

    const pollInterval = setInterval(async () => {
      if (document.hidden) return;
      // Guard 1: Do not poll while an in-flight barcode scan is actively writing to DB
      if (inFlightScansRef.current.size > 0) return;
      // Guard 2: Do not poll while any user mutation (add, delete, bulk) is executing
      if (activeMutationsCountRef.current > 0) return;
      // Guard 3: Wait at least 3500ms cooldown after the last mutation so DB has fully committed
      if (Date.now() - lastMutationTimestampRef.current < 3500) return;

      const targetDate = selectedDateRef.current;
      const knownCount = currentCountRef.current;

      try {
        if (abortCtrl) abortCtrl.abort();
        abortCtrl = new AbortController();

        const res = await tokenFetch(`/api/tokens/food-list-sync?date=${targetDate}&knownCount=${knownCount}`, {
          signal: abortCtrl.signal,
        });
        if (!res.ok) return;
        const data = await res.json();

        // Expire old pending deletions (older than 12s)
        const now = Date.now();
        for (const [id, time] of pendingDeletionsRef.current.entries()) {
          if (now - time > 12000) {
            pendingDeletionsRef.current.delete(id);
          }
        }

        if (data.changed && data.entries) {
          // 1. NEVER resurrect an entry that was deleted locally and is in pendingDeletionsRef
          const serverFiltered = data.entries.filter(
            (e: any) => !pendingDeletionsRef.current.has(e.studentId.toUpperCase())
          );
          const serverIds = new Set(serverFiltered.map((e: any) => e.studentId.toUpperCase()));

          // 2. ALWAYS preserve entries that were added locally and are in pendingAdditionsRef
          const uncommittedAdds = Array.from(pendingAdditionsRef.current.values()).filter(
            e => !serverIds.has(e.studentId.toUpperCase()) && !pendingDeletionsRef.current.has(e.studentId.toUpperCase())
          );

          // 3. ALWAYS preserve in-flight scans
          const uncommittedScans = Array.from(inFlightScansRef.current.values()).filter(
            e => !serverIds.has(e.studentId.toUpperCase()) && !pendingDeletionsRef.current.has(e.studentId.toUpperCase())
          );

          const mergedEntries = [...uncommittedAdds, ...uncommittedScans, ...serverFiltered];

          const updated: FoodListDetails = {
            date: targetDate,
            status: data.status || 'Draft',
            finalizedBy: data.finalizedBy || null,
            finalizedAt: data.finalizedAt || null,
            entries: mergedEntries,
          };

          globalDateCache.set(targetDate, updated);
          if (selectedDateRef.current === targetDate) {
            setCurrentList(updated);
            currentCountRef.current = mergedEntries.length;
            setLoading(false);
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }, 4000);

    return () => {
      clearInterval(pollInterval);
      if (abortCtrl) abortCtrl.abort();
    };
  }, []);

  // Process Quick Scan with Instant In-Memory Optimistic UI Insertion (<5ms)
  const processQuickScan = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) return;

      if (currentList?.status === 'Finalized') {
        playChime('error');
        showToast('🔒 This list is finalized. Unlock it to add members.');
        return;
      }

      // 1. Instant duplicate check in currentList (<0.1ms)
      const currentEntries = currentList?.entries || [];
      if (currentEntries.some(e => e.studentId.toUpperCase() === code)) {
        playChime('warning');
        showToast(`ℹ️ Student ${code} is already on today's food list.`);
        return;
      }

      // 2. Instant institutional registry verification (<0.1ms)
      const digits = code.replace(/\D/g, '');
      const student =
        studentRegistry.find(s => 
          s.id.toUpperCase() === code || 
          s.id.toUpperCase() === `INT-${digits}` ||
          (digits.length >= 4 && s.phone && s.phone.endsWith(digits))
        ) ||
        globalStudentsCache.find(s => 
          s.id.toUpperCase() === code || 
          s.id.toUpperCase() === `INT-${digits}` ||
          (digits.length >= 4 && s.phone && s.phone.endsWith(digits))
        );

      const isIntern = student?.id.startsWith('INT-') || student?.courseType === 'Intern';

      // 3. Instant Optimistic UI Update (<5ms)
      const newEntry: FoodListEntry = {
        studentId: student?.id || code,
        studentName: student?.name || code,
        department: student?.department || '—',
        year: student?.year || 0,
        category: isIntern ? 'Intern' : 'Student',
        startupName: isIntern ? student?.department : undefined,
        addedBy: 'Barcode Scanner Gun',
        status: 'Eligible',
      };

      // Register in inFlightScansRef and pendingAdditionsRef so background sync poll never removes it
      pendingDeletionsRef.current.delete(code);
      inFlightScansRef.current.set(code, newEntry);
      pendingAdditionsRef.current.set(code, newEntry);
      activeMutationsCountRef.current++;
      lastMutationTimestampRef.current = Date.now();

      setCurrentList(prev => {
        const existing = prev?.entries || [];
        if (existing.some(e => e.studentId.toUpperCase() === code)) return prev;
        const updated: FoodListDetails = {
          date: selectedDate,
          status: (prev?.status || 'Draft') as 'Draft' | 'Finalized',
          finalizedBy: prev?.finalizedBy || null,
          finalizedAt: prev?.finalizedAt || null,
          entries: [newEntry, ...existing],
        };
        globalDateCache.set(selectedDate, updated);
        currentCountRef.current = updated.entries.length;
        return updated;
      });

      // Visual & Audio feedback
      setHighlightedStudentId(code);
      setTimeout(() => setHighlightedStudentId(null), 2500);

      const scanTimeStr = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setLastScannedStudent({
        studentId: student?.id || code,
        studentName: student?.name || code,
        time: scanTimeStr,
      });

      if (student) {
        playChime('success');
        showToast(`⚡ Scanned: ${student.name} approved for food list!`);
      } else {
        showToast(`Checking ${code}…`);
      }

      // 4. Background DB persistence
      try {
        const res = await scanStudentIntoDailyFoodList(code, selectedDate, 'Barcode Gun');
        inFlightScansRef.current.delete(code);
        lastMutationTimestampRef.current = Date.now();

        if (res.success) {
          if (res.entry) {
            pendingAdditionsRef.current.set(code, res.entry);
            // Update in place with refined server entry (e.g. normalized department/project)
            setCurrentList(prev => {
              if (!prev) return prev;
              const updatedEntries = prev.entries.map(e => e.studentId === code ? { ...e, ...res.entry } : e);
              const updated = { ...prev, entries: updatedEntries };
              globalDateCache.set(selectedDate, updated);
              currentCountRef.current = updated.entries.length;
              return updated;
            });
          }
        } else if (!res.alreadyAdded) {
          pendingAdditionsRef.current.delete(code);
          // Revert optimistic insertion if invalid student or server error
          setCurrentList(prev => {
            if (!prev) return prev;
            const filtered = prev.entries.filter(e => e.studentId !== code);
            const reverted = { ...prev, entries: filtered };
            globalDateCache.set(selectedDate, reverted);
            currentCountRef.current = reverted.entries.length;
            return reverted;
          });
          if (res.canRegisterStartup) {
            // Not registered yet: ask for the startup name instead of failing.
            setStartupNameInput('');
            setStartupError('');
            setStartupPrompt({ code });
            playChime('warning');
          } else {
            playChime('error');
            showToast(`❌ ${res.message}`);
          }
        }
      } catch (err) {
        inFlightScansRef.current.delete(code);
        pendingAdditionsRef.current.delete(code);
        console.error('Background scan error:', err);
      } finally {
        activeMutationsCountRef.current = Math.max(0, activeMutationsCountRef.current - 1);
        lastMutationTimestampRef.current = Date.now();
      }
    },
    [selectedDate, currentList, studentRegistry, playChime]
  );

  // Global Hardware USB / Bluetooth Barcode Gun Scanner Listener with Smart Burst Detection
  useEffect(() => {
    // A scanner "types" the whole code within a few ms per key. Keys are always buffered; a
    // buffer only counts as a scan if it ends with Enter and no gap was slower than a human.
    const NEW_BURST_GAP_MS = 100; // longer pause => start a fresh buffer
    const HUMAN_GAP_MS = 60; // gap this slow inside a buffer => it was typed by hand
    const MIN_SCAN_LENGTH = 3;

    let buffer = '';
    let lastKeyTime = 0;
    let slowTyping = false;
    // Value of the focused input before the buffer's first key. The first keys of a scan
    // land in the input before we can tell it's a scan, so we restore this afterwards.
    let startEl: HTMLInputElement | null = null;
    let startValue = '';

    const restoreInput = () => {
      if (!startEl) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      if (setter && startEl.value !== startValue) {
        setter.call(startEl, startValue);
        // Let React-controlled inputs (e.g. the search box) pick up the restored value
        startEl.dispatchEvent(new Event('input', { bubbles: true }));
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only listen when on Daily Food List tab
      if (activeTab !== 'list') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const now = Date.now();
      const gap = now - lastKeyTime;
      lastKeyTime = now;

      const target = e.target as HTMLElement;
      const isInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.key === 'Enter') {
        const isScan = buffer.length >= MIN_SCAN_LENGTH && !slowTyping && gap < NEW_BURST_GAP_MS;
        if (isScan) {
          e.preventDefault();
          restoreInput();
          if (isInput) (target as HTMLElement).blur();
          const scannedCode = buffer.trim().toUpperCase();
          buffer = '';
          startEl = null;
          processQuickScan(scannedCode);
        } else {
          buffer = '';
          startEl = null;
        }
        return;
      }

      if (e.key.length !== 1) return;

      if (buffer.length === 0 || gap > NEW_BURST_GAP_MS) {
        // Start of a new potential scan
        buffer = e.key;
        slowTyping = false;
        startEl = target instanceof HTMLInputElement ? target : null;
        startValue = startEl ? startEl.value : '';
        return;
      }

      if (gap > HUMAN_GAP_MS) slowTyping = true;
      buffer += e.key;

      // Once it's clearly a burst, stop the remaining characters reaching the input
      if (!slowTyping && buffer.length > MIN_SCAN_LENGTH && isInput) {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [activeTab, processQuickScan]);



  // Daily list actions
  const searchStudent = async () => {
    const query = searchId.trim();
    if (!query) return;
    setIsSearchingStudent(true);
    try {
      const upper = query.toUpperCase();
      const digits = query.replace(/\D/g, '');
      let s = studentRegistry.find(st =>
        st.id.toUpperCase() === upper ||
        st.id.toUpperCase() === `INT-${digits}` ||
        st.name.toUpperCase().includes(upper) ||
        (digits.length >= 4 && st.phone && st.phone.endsWith(digits))
      );

      if (!s) {
        s = (await getStudentById(query)) || undefined;
      }

      if (!s) {
        setFoundStudent('not-found');
        return;
      }
      setFoundStudent(s);
    } catch {
      setFoundStudent('not-found');
    } finally {
      setIsSearchingStudent(false);
    }
  };

  // Registers the scanned or typed ID as a startup intern (only the startup name is asked for) and adds it to the list.
  const handleRegisterStartup = async () => {
    if (!startupPrompt) return;
    const startup = startupNameInput.trim();
    if (!startup) {
      setStartupError('Enter the startup name.');
      return;
    }
    setIsRegisteringStartup(true);
    setStartupError('');
    try {
      const created = await createIntern({ id: startupPrompt.code, startupName: startup });
      if (!created.success || !created.student) {
        setStartupError(created.message);
        return;
      }
      const intern = created.student;
      const added = await addStudentToDailyList(selectedDate, intern.id, 'Staff Portal');
      globalStudentsCache = [intern, ...globalStudentsCache.filter(m => m.id !== intern.id)];
      setStudentRegistry(globalStudentsCache);
      showToast(added.success ? `✓ ${intern.id} registered for ${startup} and added to the food list.` : `Registered ${intern.id}, but: ${added.message}`);
      setStartupPrompt(null);
      setShowAddStudent(false);
      setFoundStudent(null);
      setSearchId('');
      await loadData(selectedDate, true);
    } catch {
      setStartupError('Server error while registering. Try again.');
    } finally {
      setIsRegisteringStartup(false);
    }
  };

  const handleAddStudent = async () => {
    if (!foundStudent || foundStudent === 'not-found') return;
    const studentIdUpper = foundStudent.id.toUpperCase();

    if (currentList?.entries.some(e => e.studentId.toUpperCase() === studentIdUpper)) {
      showToast(`${foundStudent.category || 'Member'} ${foundStudent.id} is already in the list for ${selectedDate}.`);
      setShowAddStudent(false);
      setFoundStudent(null);
      setSearchId('');
      return;
    }

    const isIntern = foundStudent.category === 'Intern' || foundStudent.courseType === 'Intern' || foundStudent.id.startsWith('INT-');

    // 1. Create entry for instant optimistic UI addition (0ms)
    const addedEntry: FoodListEntry = {
      studentId: foundStudent.id,
      studentName: foundStudent.name,
      department: foundStudent.department,
      year: typeof foundStudent.year === 'number' ? foundStudent.year : parseInt(foundStudent.year || '0', 10) || 0,
      category: isIntern ? 'Intern' : 'Student',
      startupName: isIntern ? foundStudent.department : undefined,
      addedBy: 'Staff Portal',
      status: 'Approved',
    };

    // 2. Lock mutation & record pending addition
    pendingDeletionsRef.current.delete(studentIdUpper);
    pendingAdditionsRef.current.set(studentIdUpper, addedEntry);
    activeMutationsCountRef.current++;
    lastMutationTimestampRef.current = Date.now();

    // 3. Optimistic state update
    setCurrentList(prev => {
      if (!prev) return prev;
      const filtered = (prev.entries || []).filter(e => e.studentId.toUpperCase() !== studentIdUpper);
      const updated: FoodListDetails = {
        ...prev,
        entries: [addedEntry, ...filtered],
      };
      globalDateCache.set(selectedDate, updated);
      currentCountRef.current = updated.entries.length;
      return updated;
    });

    setShowAddStudent(false);
    setFoundStudent(null);
    setSearchId('');

    // 4. Server persistence
    try {
      const res = await addStudentToDailyList(selectedDate, foundStudent.id);
      lastMutationTimestampRef.current = Date.now();
      if (res.success) {
        showToast(res.message);
        setTimeout(() => {
          pendingAdditionsRef.current.delete(studentIdUpper);
        }, 5000);
      } else {
        pendingAdditionsRef.current.delete(studentIdUpper);
        setCurrentList(prev => {
          if (!prev) return prev;
          const reverted: FoodListDetails = {
            ...prev,
            entries: (prev.entries || []).filter(e => e.studentId.toUpperCase() !== studentIdUpper),
          };
          globalDateCache.set(selectedDate, reverted);
          currentCountRef.current = reverted.entries.length;
          return reverted;
        });
        showToast(`❌ ${res.message}`);
      }
    } catch (err) {
      pendingAdditionsRef.current.delete(studentIdUpper);
      setCurrentList(prev => {
        if (!prev) return prev;
        const reverted: FoodListDetails = {
          ...prev,
          entries: (prev.entries || []).filter(e => e.studentId.toUpperCase() !== studentIdUpper),
        };
        globalDateCache.set(selectedDate, reverted);
        currentCountRef.current = reverted.entries.length;
        return reverted;
      });
      showToast('Server error while adding attendee to food list.');
    } finally {
      activeMutationsCountRef.current = Math.max(0, activeMutationsCountRef.current - 1);
      lastMutationTimestampRef.current = Date.now();
    }
  };

  const handleRemoveEntry = async (studentId: string) => {
    if (isFinalized) {
      showToast('🔒 This list is finalized. Unlock it to remove members.');
      return;
    }
    const studentIdUpper = studentId.toUpperCase();
    const existingEntry = currentList?.entries.find(e => e.studentId.toUpperCase() === studentIdUpper);

    // 1. Lock mutation & record pending deletion
    pendingAdditionsRef.current.delete(studentIdUpper);
    inFlightScansRef.current.delete(studentIdUpper);
    pendingDeletionsRef.current.set(studentIdUpper, Date.now());
    activeMutationsCountRef.current++;
    lastMutationTimestampRef.current = Date.now();

    // 2. Instant optimistic UI removal (0ms)
    setCurrentList(prev => {
      if (!prev) return prev;
      const filtered = (prev.entries || []).filter(e => e.studentId.toUpperCase() !== studentIdUpper);
      const updated: FoodListDetails = {
        ...prev,
        entries: filtered,
      };
      globalDateCache.set(selectedDate, updated);
      currentCountRef.current = updated.entries.length;
      return updated;
    });

    // 3. Server deletion
    try {
      const res = await removeStudentFromDailyList(selectedDate, studentId);
      lastMutationTimestampRef.current = Date.now();
      if (res.success) {
        showToast(res.message);
        setTimeout(() => {
          pendingDeletionsRef.current.delete(studentIdUpper);
        }, 6000);
      } else {
        pendingDeletionsRef.current.delete(studentIdUpper);
        if (existingEntry) {
          setCurrentList(prev => {
            if (!prev) return prev;
            const restored: FoodListDetails = {
              ...prev,
              entries: [existingEntry, ...(prev.entries || []).filter(e => e.studentId.toUpperCase() !== studentIdUpper)],
            };
            globalDateCache.set(selectedDate, restored);
            currentCountRef.current = restored.entries.length;
            return restored;
          });
        }
        showToast(`⚠️ ${res.message}`);
      }
    } catch (err) {
      pendingDeletionsRef.current.delete(studentIdUpper);
      if (existingEntry) {
        setCurrentList(prev => {
          if (!prev) return prev;
          const restored: FoodListDetails = {
            ...prev,
            entries: [existingEntry, ...(prev.entries || []).filter(e => e.studentId.toUpperCase() !== studentIdUpper)],
          };
          globalDateCache.set(selectedDate, restored);
          currentCountRef.current = restored.entries.length;
          return restored;
        });
      }
      showToast('Server error while removing student.');
    } finally {
      activeMutationsCountRef.current = Math.max(0, activeMutationsCountRef.current - 1);
      lastMutationTimestampRef.current = Date.now();
    }
  };

  // Members who can still be added in bulk: everyone not already on this date's list, filtered by the search box.
  const bulkCandidates = useMemo(() => {
    const onList = new Set((currentList?.entries ?? []).map(e => e.studentId.toUpperCase()));
    const q = bulkSearch.trim().toLowerCase();
    return studentRegistry.filter((s: StudentRecord) => {
      if (s.status !== 'Active' || onList.has(s.id.toUpperCase())) return false;
      return (
        !q ||
        s.id.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        (s.department || '').toLowerCase().includes(q) ||
        (s.startupName || '').toLowerCase().includes(q)
      );
    });
  }, [bulkSearch, currentList?.entries, studentRegistry]);

  const handleAddBulkStudents = async () => {
    if (bulkSelected.length === 0) return;

    const selectedUppers = bulkSelected.map(id => id.toUpperCase());

    // Instant optimistic UI addition for bulk selection (0ms)
    const addedEntries: FoodListEntry[] = bulkSelected.map(stId => {
      const found = studentRegistry.find((s: any) => s.id === stId);
      const isIntern = found?.category === 'Intern' || found?.courseType === 'Intern' || stId.startsWith('INT-');
      return {
        studentId: stId,
        studentName: found?.name || stId,
        department: found?.department || '',
        year: typeof found?.year === 'number' ? found.year : parseInt(found?.year || '0', 10) || 0,
        category: isIntern ? 'Intern' : 'Student',
        startupName: isIntern ? found?.department : undefined,
        addedBy: 'Staff Portal (Bulk Add)',
        status: 'Approved',
      };
    });

    // Lock mutation & record pending additions
    selectedUppers.forEach(uId => {
      pendingDeletionsRef.current.delete(uId);
    });
    addedEntries.forEach(entry => {
      pendingAdditionsRef.current.set(entry.studentId.toUpperCase(), entry);
    });
    activeMutationsCountRef.current++;
    lastMutationTimestampRef.current = Date.now();

    setCurrentList(prev => {
      if (!prev) return prev;
      const updated: FoodListDetails = {
        ...prev,
        entries: [...addedEntries, ...(prev.entries || []).filter(e => !selectedUppers.includes(e.studentId.toUpperCase()))],
      };
      globalDateCache.set(selectedDate, updated);
      currentCountRef.current = updated.entries.length;
      return updated;
    });

    const targets = [...bulkSelected];
    setBulkSelected([]);
    setBulkSearch('');
    setShowBulkAdd(false);

    try {
      const res = await addBulkStudentsToDailyList(selectedDate, targets);
      lastMutationTimestampRef.current = Date.now();
      showToast(res.message);
      setTimeout(() => {
        selectedUppers.forEach(uId => pendingAdditionsRef.current.delete(uId));
      }, 5000);
    } catch (err) {
      selectedUppers.forEach(uId => pendingAdditionsRef.current.delete(uId));
      showToast('Server error during bulk addition.');
      loadData(selectedDate);
    } finally {
      activeMutationsCountRef.current = Math.max(0, activeMutationsCountRef.current - 1);
      lastMutationTimestampRef.current = Date.now();
    }
  };

  // Pagination & Search states for 100+ student handling
  const [foodListPage, setFoodListPage] = useState(1);
  const [foodListPageSize, setFoodListPageSize] = useState<number>(20);
  const [foodListSearch, setFoodListSearch] = useState('');

  // Reset pagination when date or search query changes
  useEffect(() => {
    setFoodListPage(1);
  }, [selectedDate, foodListSearch]);

  // Instant in-memory search for Daily Food List across all fields (<0.5ms)
  const filteredFoodListEntries = useMemo(() => {
    const raw = currentList?.entries || [];
    if (!foodListSearch.trim()) return raw;
    const q = foodListSearch.trim().toLowerCase();
    return raw.filter(
      e =>
        e.studentId.toLowerCase().includes(q) ||
        e.studentName.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q) ||
        (e.startupName || '').toLowerCase().includes(q)
    );
  }, [currentList?.entries, foodListSearch]);

  const foodListEntries = filteredFoodListEntries;
  const foodListTotalPages = Math.ceil(foodListEntries.length / foodListPageSize) || 1;
  const foodListStartIndex = (foodListPage - 1) * foodListPageSize;
  const paginatedFoodList = foodListEntries.slice(foodListStartIndex, foodListStartIndex + foodListPageSize);

  // Smart pagination helper to prevent button overflow with 10+ pages
  const getVisiblePageNumbers = (current: number, total: number): (number | string)[] => {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, '...', total];
    if (current >= total - 3) return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
    return [1, '...', current - 1, current, current + 1, '...', total];
  };

  // Filtered datewise logs (All continuous calendar dates vs Only shifts with students)
  const displayedLogs = useMemo(() => {
    if (logsFilterMode === 'active') {
      return datewiseLogs.filter(l => l.totalEligible > 0 || l.date === todayStr);
    }
    return datewiseLogs;
  }, [datewiseLogs, logsFilterMode, todayStr]);

  return (
    <div className="space-y-6">
      {/* Thermal Receipt Print Slip Portal */}
      <TokenPrintSlip token={selectedPrintToken} />

      {/* Interactive Token Slip Modal */}
      <TokenSlipModal
        isOpen={isSlipModalOpen}
        token={selectedPrintToken}
        onClose={() => {
          setIsSlipModalOpen(false);
          setSelectedPrintToken(null);
        }}
      />

      {/* Page Title & Top Navigation Tabs */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Daily Food Management</h1>
            <p className="text-sm text-slate-500 mt-1">
              Approve student mess eligibility, monitor live issued tokens, and export verified records.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            {/* Segmented Subtab Switcher (Consolidated 2 Tabs) */}
            <div className="inline-flex p-1 bg-slate-100/90 rounded-xl border border-slate-200/80">
              <button
                onClick={() => switchTab('list')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'list'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>▤</span>
                <span>Daily Food List</span>
                {currentList && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-indigo-50 text-indigo-700">
                    {currentList.entries.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => switchTab('logs')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'logs'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>📊</span>
                <span>Datewise Logs &amp; Token Audit</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: DAILY FOOD LIST (ELIGIBILITY & MESS APPROVAL)                       */}
      {/* ========================================================================= */}
      {activeTab === 'list' && (
        <div className="space-y-4">
          {/* Hardware Barcode Scanner Banner */}
          <div className="bg-emerald-50/90 border border-emerald-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-950 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
                ⚡
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <strong className="font-bold text-emerald-950 text-sm">Hardware Barcode Scanner Active</strong>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-200/80 text-emerald-900 border border-emerald-300">
                    Hands-Free Ready
                  </span>
                </div>
                <p className="text-emerald-800 text-[11px] mt-0.5">
                  Point and scan any student barcode card directly. Keystrokes are captured automatically with instant verification.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {lastScannedStudent && (
                <div className="flex items-center gap-1.5 px-3 py-1 bg-white border border-emerald-300 rounded-lg text-xs font-semibold text-emerald-900 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span>Last: {lastScannedStudent.studentName} ({lastScannedStudent.studentId})</span>
                </div>
              )}

              <button
                type="button"
                onClick={toggleSound}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  soundEnabled 
                    ? 'bg-emerald-100/90 border-emerald-300 text-emerald-900 hover:bg-emerald-200' 
                    : 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
                }`}
                title={soundEnabled ? 'Beep chime enabled on scan' : 'Sound muted'}
              >
                <span>{soundEnabled ? '🔔 Sound On' : '🔕 Muted'}</span>
              </button>
            </div>
          </div>

          {/* Controls Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Date:</label>
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              />
              {selectedDate === todayStr ? (
                <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full">
                  Today
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className="px-2 py-0.5 text-[11px] font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-full transition-colors cursor-pointer"
                  title="Jump to Today's Food List"
                >
                  Jump to Today
                </button>
              )}

{isFinalized ? (
                <span
                  className="px-2.5 py-0.5 text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded-full flex items-center gap-1.5 shadow-2xs"
                  title={`Finalized${currentList?.finalizedBy ? ` by ${currentList.finalizedBy}` : ''}${currentList?.finalizedAt ? ` on ${currentList.finalizedAt}` : ''}`}
                >
                  <span>🔒 Finalized{currentList?.finalizedBy ? ` by ${currentList.finalizedBy}` : ''}{currentList?.finalizedAt ? ` · ${currentList.finalizedAt}` : ''}</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 rounded-full flex items-center gap-1.5 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  <span>Draft · open for changes</span>
                </span>
              )}

              {isRefreshing && (
                <span className="px-2 py-0.5 text-[11px] font-medium bg-slate-100 text-slate-500 rounded-full flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-ping"></span>
                  <span>Syncing...</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowBulkAdd(true)}
                disabled={isFinalized}
                title={isFinalized ? 'List is finalized. Unlock to make changes.' : undefined}
                className="border border-indigo-300 text-indigo-700 text-sm px-3.5 py-1.5 rounded-lg hover:bg-indigo-50 transition-colors font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                + Add Multiple
              </button>
              <button
                onClick={() => setShowAddStudent(true)}
                disabled={isFinalized}
                title={isFinalized ? 'List is finalized. Unlock to make changes.' : undefined}
                className="bg-indigo-700 text-white text-sm px-4 py-1.5 rounded-lg hover:bg-indigo-800 transition-colors font-medium shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                + Add Member
              </button>

              {isFinalized ? (
                <button
                  onClick={handleUnlockList}
                  className="border border-amber-300 text-amber-800 bg-amber-50 text-sm px-3.5 py-1.5 rounded-lg hover:bg-amber-100 transition-colors font-medium cursor-pointer"
                  title="Reopen this list as a Draft"
                >
                  🔓 Unlock
                </button>
              ) : (
                <button
                  onClick={handleFinalizeList}
                  className="bg-emerald-600 text-white text-sm px-4 py-1.5 rounded-lg hover:bg-emerald-700 transition-colors font-medium shadow-xs cursor-pointer"
                  title="Lock this list. Members can no longer be added or removed."
                >
                  ✓ Finalize List
                </button>
              )}

              <button
                onClick={() => {
                  if (!currentList || currentList.entries.length === 0) {
                    showToast('No students added yet for this date. Please add students first.');
                    return;
                  }
                  setShowLetterModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer shadow-xs"
                title="Generate and download official PDF request letter for college mess"
              >
                <svg className="w-4 h-4 text-rose-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                  />
                </svg>
                Mess Letter (PDF)
              </button>

              {/* Enhanced CSV Export Button */}
              <button
                type="button"
                onClick={() => void downloadFile(`/api/tokens/reports/export?type=foodlist&date=${selectedDate}&format=csv`, `daily-food-list-${selectedDate}.csv`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer shadow-xs"
                title="Export cleanly formatted CSV compatible with Excel (No ##### date overflow)"
              >
                <span>📥</span>
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Batch Headcount & Summary Metrics Strip for 100+ Students */}
          {currentList && currentList.entries.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-slate-600">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="font-bold text-slate-900 text-sm">{currentList.entries.length}</span>
                  <span className="font-medium text-slate-500">Members Approved</span>
                </div>
                <span className="text-slate-300">|</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-indigo-700">{new Set(currentList.entries.map(e => e.department)).size}</span>
                  <span className="text-slate-500">Depts / Startups</span>
                </div>
              </div>

              {foodListSearch && (
                <div className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/60 px-2.5 py-1 rounded-lg">
                  Showing {filteredFoodListEntries.length} of {currentList.entries.length} matches
                </div>
              )}
            </div>
          )}

          {/* Search & Density Controls Toolbar */}
          {currentList && currentList.entries.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-xl p-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-65 max-w-md">
                <input
                  type="text"
                  value={foodListSearch}
                  onChange={e => setFoodListSearch(e.target.value)}
                  placeholder="Search member roll no, intern code, name, dept or startup..."
                  className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition-all font-medium text-slate-800 placeholder:text-slate-400"
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">🔍</span>
                {foodListSearch && (
                  <button
                    type="button"
                    onClick={() => setFoodListSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold w-4 h-4 flex items-center justify-center rounded-full hover:bg-slate-200 cursor-pointer"
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-600">
                <div className="flex items-center gap-1.5">
                  <label className="font-semibold text-slate-500">Rows per page:</label>
                  <select
                    value={foodListPageSize}
                    onChange={e => {
                      setFoodListPageSize(Number(e.target.value));
                      setFoodListPage(1);
                    }}
                    className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-2xs"
                  >
                    <option value={15}>15</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                    <option value={500}>All ({currentList.entries.length})</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Students Table */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            {loading ? (
              <div className="py-16 text-center text-slate-400 text-sm">
                <div className="animate-spin w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full mx-auto mb-2"></div>
                Loading food list for {selectedDate}...
              </div>
            ) : !currentList || currentList.entries.length === 0 ? (
              <div className="py-16 text-center">
                <div className="text-3xl mb-3">🍽️</div>
                <div className="font-medium text-slate-700">No members in food list for this date</div>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  Scan student ID cards / intern codes using a USB gun or webcam, or click &ldquo;+ Add Member&rdquo; above.
                </p>
              </div>
            ) : filteredFoodListEntries.length === 0 ? (
              <div className="py-12 text-center text-slate-500">
                <div className="text-2xl mb-2">🔍</div>
                <div className="font-semibold text-slate-800">No members match &ldquo;{foodListSearch}&rdquo;</div>
                <p className="text-xs text-slate-400 mt-1">Try searching by roll number, intern code, name, or startup.</p>
                <button
                  type="button"
                  onClick={() => setFoodListSearch('')}
                  className="mt-3 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                >
                  Clear Search Filter
                </button>
              </div>
            ) : (
              <div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="px-3 py-3 text-center w-14">S.No</th>
                        <th className="px-4 py-3">Roll No / ID</th>
                        <th className="px-4 py-3">Member Name</th>
                        <th className="px-4 py-3">Type &amp; Dept / Startup</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedFoodList.map((entry, idx) => {
                        const isIntern = entry.category === 'Intern' || entry.studentId.startsWith('INT-');
                        return (
                          <tr
                            key={idx}
                            className={`transition-colors duration-500 ${
                              highlightedStudentId === entry.studentId
                                ? 'bg-emerald-100/90 ring-2 ring-emerald-400 font-semibold shadow-xs'
                                : 'hover:bg-slate-50/70'
                            }`}
                          >
                            <td className="px-3 py-3 text-center text-xs text-slate-500 font-medium">
                              {foodListStartIndex + idx + 1}
                            </td>
                            <td className="px-4 py-3 font-mono font-bold text-indigo-700">
                              <div className="flex items-center gap-1.5">
                                <span>{entry.studentId}</span>
                                {isIntern && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                    INTERN
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-900">
                              {entry.studentName}
                            </td>
                            <td className="px-4 py-3 text-slate-600 text-xs">
                              {isIntern ? (
                                <span className="text-amber-900 font-semibold flex items-center gap-1">
                                  <span>💼</span>
                                  <span>{entry.startupName || entry.department}</span>
                                </span>
                              ) : (
                                <span>
                                  {entry.department} {entry.year ? `· Yr ${entry.year}` : ''}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <Badge status="Eligible" />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                onClick={() => handleRemoveEntry(entry.studentId)}
                                disabled={isFinalized}
                                className="text-xs text-rose-600 hover:text-rose-800 font-medium px-2 py-1 rounded hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Tab 1 Pagination Controls */}
                {foodListEntries.length > 0 && (
                  <div className="px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 bg-slate-50/50">
                    <div>
                      Showing <span className="font-semibold text-slate-800">{foodListEntries.length > 0 ? foodListStartIndex + 1 : 0}</span> to{' '}
                      <span className="font-semibold text-slate-800">{Math.min(foodListStartIndex + foodListPageSize, foodListEntries.length)}</span> of{' '}
                      <span className="font-semibold text-slate-800">{foodListEntries.length}</span> students
                      {foodListSearch && (
                        <span className="ml-1 text-slate-400">
                          (filtered from {currentList?.entries.length || 0})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        disabled={foodListPage === 1}
                        onClick={() => setFoodListPage(p => Math.max(1, p - 1))}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed font-medium text-slate-700 transition-colors cursor-pointer"
                      >
                        ← Previous
                      </button>
                      <div className="flex items-center gap-1">
                        {getVisiblePageNumbers(foodListPage, foodListTotalPages).map((p, i) =>
                          p === '...' ? (
                            <span key={`dots-${i}`} className="px-1 text-slate-400">...</span>
                          ) : (
                            <button
                              key={p}
                              onClick={() => setFoodListPage(Number(p))}
                              className={`w-7 h-7 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                foodListPage === p
                                  ? 'bg-indigo-700 text-white shadow-xs'
                                  : 'text-slate-600 hover:bg-slate-200/70'
                              }`}
                            >
                              {p}
                            </button>
                          )
                        )}
                      </div>
                      <button
                        disabled={foodListPage >= foodListTotalPages}
                        onClick={() => setFoodListPage(p => Math.min(foodListTotalPages, p + 1))}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed font-medium text-slate-700 transition-colors cursor-pointer"
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: DATEWISE HISTORICAL LOGS & AUDIT (CONTINUOUS CALENDAR TIMELINE)     */}
      {/* ========================================================================= */}
      {activeTab === 'logs' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="font-semibold text-slate-800 text-base flex items-center gap-2">
                <span>📊</span>
                <span>Mess Turnout &amp; Food Token Audit</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Accurately tracking the 3-meal night-stay cycle (Dinner → Breakfast → Lunch) per incubation cohort.
              </p>
            </div>

            {/* Actions & Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setLogsFilterMode('all')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    logsFilterMode === 'all'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Days
                </button>
                <button
                  type="button"
                  onClick={() => setLogsFilterMode('active')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    logsFilterMode === 'active'
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Active Shifts Only
                </button>
              </div>

              <button
                onClick={loadLogs}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
              >
                ↻ Refresh
              </button>

              <button
                type="button"
                onClick={() => void downloadFile('/api/tokens/reports/export?type=logs&format=csv', 'food-turnout-historical-logs.csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-xs"
              >
                <span>📥</span>
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            {logsLoading ? (
              <div className="py-16 text-center text-slate-400 text-sm">
                <div className="animate-spin w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full mx-auto mb-2"></div>
                Analyzing historical night-stay cohorts...
              </div>
            ) : datewiseLogs.length === 0 ? (
              <div className="py-16 text-center">
                <div className="text-3xl mb-3">📅</div>
                <div className="font-medium text-slate-700">No historical logs found</div>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  Night-stay food lists and issued token logs will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Night-Stay Batch</th>
                      <th className="px-4 py-3">Shift Status</th>
                      <th className="px-4 py-3 text-center">Diners Approved</th>
                      <th className="px-4 py-3 text-center">Meal 1: Dinner</th>
                      <th className="px-4 py-3 text-center">Meal 2: Breakfast</th>
                      <th className="px-4 py-3 text-center">Meal 3: Lunch</th>
                      <th className="px-4 py-3">Cycle Turnout</th>
                      <th className="px-4 py-3 text-right">Audit &amp; Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedLogs.map((log, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3 font-semibold text-slate-900 text-sm">
                          <div className="flex items-center gap-1.5">
                            <span>{formatISTDateDMY(log.date)} Stay</span>
                            {log.date === todayStr && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded">
                                Tonight
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-normal mt-0.5">
                            Dinner ({formatISTDateDMY(log.date)}) → B&apos;fast &amp; Lunch ({formatISTDateDMY(log.nextDate)})
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              log.cycleStatus === 'Completed'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : log.cycleStatus === 'In Progress'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200 animate-pulse'
                                : log.cycleStatus === 'No Stay Cohort'
                                ? 'bg-slate-100 text-slate-500 border border-slate-200 font-medium'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {log.cycleStatus === 'No Stay Cohort' ? 'No Stay Shift' : log.cycleStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center font-mono font-bold text-slate-800">
                          {log.totalEligible}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {log.totalEligible > 0 ? (
                            <span className="px-2 py-1 rounded bg-purple-50 text-purple-900 border border-purple-200 text-xs font-semibold font-mono">
                              {log.dinnerCount} / {log.totalEligible}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono text-xs">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {log.totalEligible > 0 ? (
                            <span className="px-2 py-1 rounded bg-amber-50 text-amber-900 border border-amber-200 text-xs font-semibold font-mono">
                              {log.breakfastCount} / {log.totalEligible}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono text-xs">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {log.totalEligible > 0 ? (
                            <span className="px-2 py-1 rounded bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-semibold font-mono">
                              {log.lunchCount} / {log.totalEligible}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono text-xs">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {log.totalEligible > 0 ? (
                            <div className="flex items-center gap-2">
                              <div className="w-20 bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200">
                                <div
                                  className="bg-indigo-600 h-2 rounded-full transition-all"
                                  style={{ width: `${Math.min(100, log.turnoutPercentage)}%` }}
                                />
                              </div>
                              <span className="text-xs font-bold text-slate-800">
                                {log.turnoutPercentage}%
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                ({log.totalMealsServed}/{log.maxPossibleMeals})
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 font-mono text-xs">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openBatchAudit(log.date)}
                            className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs ${
                              log.totalEligible > 0
                                ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200 font-medium'
                            }`}
                          >
                            <span>📋</span>
                            <span>{log.totalEligible > 0 ? 'Batch Audit' : 'Audit (0)'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODALS & OVERLAYS                                                         */}
      {/* ========================================================================= */}

      {/* 1. Night Stay Batch Student-Level Audit Modal */}
      {showBatchAuditModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <div>
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <span>🌙</span>
                  <span>Night-Stay Cohort Audit: {selectedBatchAudit ? formatISTDateDMY(selectedBatchAudit.date) : 'Loading...'}</span>
                </h3>
                {selectedBatchAudit && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Cycle: Dinner ({formatISTDateDMY(selectedBatchAudit.date)}) → Breakfast &amp; Lunch ({formatISTDateDMY(selectedBatchAudit.nextDate)})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowBatchAuditModal(false);
                  setSelectedBatchAudit(null);
                }}
                className="w-8 h-8 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-600 flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {batchAuditLoading ? (
                <div className="py-20 text-center text-slate-400">
                  <div className="animate-spin w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full mx-auto mb-2"></div>
                  Loading student-level batch attendance...
                </div>
              ) : !selectedBatchAudit ? (
                <div className="py-16 text-center text-slate-500">
                  No audit details found for this batch.
                </div>
              ) : (
                <>
                  {/* Summary KPI Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                      <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Approved Diners</div>
                      <div className="text-lg font-black text-slate-900 mt-0.5">{selectedBatchAudit.totalEligible}</div>
                    </div>
                    <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 text-center">
                      <div className="text-[10px] font-bold text-purple-700 uppercase tracking-wider">Meal 1: Dinner</div>
                      <div className="text-lg font-black text-purple-900 mt-0.5">
                        {selectedBatchAudit.dinnerCount} / {selectedBatchAudit.totalEligible}
                      </div>
                    </div>
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                      <div className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">Meal 2: Breakfast</div>
                      <div className="text-lg font-black text-amber-900 mt-0.5">
                        {selectedBatchAudit.breakfastCount} / {selectedBatchAudit.totalEligible}
                      </div>
                    </div>
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-center">
                      <div className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Meal 3: Lunch</div>
                      <div className="text-lg font-black text-emerald-900 mt-0.5">
                        {selectedBatchAudit.lunchCount} / {selectedBatchAudit.totalEligible}
                      </div>
                    </div>
                    <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 text-center col-span-2 sm:col-span-1">
                      <div className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider">Cycle Turnout</div>
                      <div className="text-lg font-black text-indigo-900 mt-0.5">
                        {selectedBatchAudit.turnoutPercentage}%
                      </div>
                    </div>
                  </div>

                  {/* Student Attendance Roster Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                        <tr>
                          <th className="px-3 py-2.5">#</th>
                          <th className="px-3 py-2.5">Roll ID</th>
                          <th className="px-3 py-2.5">Student Name</th>
                          <th className="px-3 py-2.5 text-center">Meal 1: Dinner</th>
                          <th className="px-3 py-2.5 text-center">Meal 2: Breakfast</th>
                          <th className="px-3 py-2.5 text-center">Meal 3: Lunch</th>
                          <th className="px-3 py-2.5 text-center">Meals Claimed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {selectedBatchAudit.students.map((st, sIdx) => (
                          <tr key={st.studentId} className="hover:bg-slate-50 transition-colors">
                            <td className="px-3 py-2.5 text-slate-400 font-mono">{sIdx + 1}</td>
                            <td className="px-3 py-2.5 font-mono font-bold text-slate-900">{st.studentId}</td>
                            <td className="px-3 py-2.5 font-semibold text-slate-800">{st.studentName}</td>
                            <td className="px-3 py-2.5 text-center">
                              {st.dinner.issued ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-semibold text-[11px]">
                                    <span>✓</span>
                                    <span>{st.dinner.time || 'Claimed'}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedPrintToken({
                                        tokenNumber: st.dinner.tokenNumber || `INC-${st.studentId}-DIN`,
                                        studentId: st.studentId,
                                        studentName: st.studentName,
                                        department: st.department,
                                        year: st.year,
                                        date: st.dinner.date || selectedBatchAudit.date,
                                        time: st.dinner.time || '08:00 PM',
                                        session: 'DINNER',
                                      });
                                      setIsSlipModalOpen(true);
                                    }}
                                    className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                                    title={`View & Print Thermal Slip (#${st.dinner.tokenNumber || ''})`}
                                  >
                                    🧾
                                  </button>
                                </div>
                              ) : (
                                <span className="text-slate-400 font-mono">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              {st.breakfast.issued ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-[11px]">
                                    <span>✓</span>
                                    <span>{st.breakfast.time || 'Claimed'}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedPrintToken({
                                        tokenNumber: st.breakfast.tokenNumber || `INC-${st.studentId}-BRK`,
                                        studentId: st.studentId,
                                        studentName: st.studentName,
                                        department: st.department,
                                        year: st.year,
                                        date: st.breakfast.date || selectedBatchAudit.nextDate,
                                        time: st.breakfast.time || '08:00 AM',
                                        session: 'BREAKFAST',
                                      });
                                      setIsSlipModalOpen(true);
                                    }}
                                    className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                                    title={`View & Print Thermal Slip (#${st.breakfast.tokenNumber || ''})`}
                                  >
                                    🧾
                                  </button>
                                </div>
                              ) : (
                                <span className="text-slate-400 font-mono">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              {st.lunch.issued ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold text-[11px]">
                                    <span>✓</span>
                                    <span>{st.lunch.time || 'Claimed'}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedPrintToken({
                                        tokenNumber: st.lunch.tokenNumber || `INC-${st.studentId}-LUN`,
                                        studentId: st.studentId,
                                        studentName: st.studentName,
                                        department: st.department,
                                        year: st.year,
                                        date: st.lunch.date || selectedBatchAudit.nextDate,
                                        time: st.lunch.time || '12:30 PM',
                                        session: 'LUNCH',
                                      });
                                      setIsSlipModalOpen(true);
                                    }}
                                    className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                                    title={`View & Print Thermal Slip (#${st.lunch.tokenNumber || ''})`}
                                  >
                                    🧾
                                  </button>
                                </div>
                              ) : (
                                <span className="text-slate-400 font-mono">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                  st.mealsClaimed === 3
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : st.mealsClaimed > 0
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {st.mealsClaimed} / 3 Meals
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Official attendance record of Sri Sairam Techno Incubator Foundation
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowBatchAuditModal(false);
                  setSelectedBatchAudit(null);
                }}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}


      {/* 3. Add Single Member Modal (Streamlined 1-step) */}
      {showAddStudent && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-semibold text-slate-800 text-lg">Add Member to Daily Food List</h3>
            <p className="text-xs text-slate-500">
              Enter college student roll ID (e.g. 23CS101) or startup intern phone/code (e.g. INT-3210 or 3210).
            </p>
            <div className="flex gap-2">
              <input
                value={searchId}
                onChange={e => setSearchId(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && searchStudent()}
                placeholder="Roll No, 4-digit Intern Code, or Name..."
                className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                autoFocus
              />
              <button
                onClick={searchStudent}
                disabled={isSearchingStudent}
                className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center gap-1.5"
              >
                {isSearchingStudent ? (
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span>Search</span>
                )}
              </button>
            </div>

            {foundStudent === 'not-found' && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-2">
                <div>
                  <strong>{searchId.trim().toUpperCase()}</strong> is not registered yet. If this is a startup intern, register it now:
                  this ID becomes theirs and only the startup name is needed.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStartupNameInput('');
                    setStartupError('');
                    setStartupPrompt({ code: searchId.trim().toUpperCase() });
                  }}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Register as startup intern
                </button>
              </div>
            )}

            {foundStudent && foundStudent !== 'not-found' && (() => {
              const isIntern = foundStudent.category === 'Intern' || foundStudent.courseType === 'Intern' || foundStudent.id.startsWith('INT-');
              return (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-slate-900 text-sm">{foundStudent.name}</div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isIntern
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                      }`}
                    >
                      {isIntern ? '💼 STARTUP INTERN' : '🎓 STUDENT'}
                    </span>
                  </div>

                  <div className="text-slate-600 font-mono text-xs">
                    ID: <span className="font-bold text-indigo-700">{foundStudent.id}</span>
                    {isIntern ? (
                      <span className="ml-2 text-slate-500">
                        | Startup: <strong className="text-slate-800">{foundStudent.startupName || foundStudent.department}</strong>
                      </span>
                    ) : (
                      <span className="ml-2 text-slate-500">
                        | {foundStudent.department} · Yr {foundStudent.year}
                      </span>
                    )}
                  </div>

                  {foundStudent.phone && (
                    <div className="text-slate-500 text-[11px]">
                      Mobile: {foundStudent.phone}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                onClick={() => {
                  setShowAddStudent(false);
                  setFoundStudent(null);
                  setSearchId('');
                }}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddStudent}
                disabled={!foundStudent || foundStudent === 'not-found'}
                className="px-4 py-2 text-sm bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white rounded-lg font-medium transition-colors cursor-pointer"
              >
                Confirm Add to List
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Add Multiple Members Modal */}
      {showBulkAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="p-5 border-b border-slate-100">
              <h3 className="font-semibold text-slate-800 text-lg">Add Multiple Members</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tick the members to approve for {selectedDate} in one go. Members already on the list are not shown.
              </p>
            </div>
            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
              <input
                value={bulkSearch}
                onChange={e => setBulkSearch(e.target.value)}
                placeholder="Search by roll no, name, department or startup…"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  {bulkSelected.length} selected · {bulkCandidates.length} available
                </span>
                <button
                  onClick={() => {
                    const shown = bulkCandidates.map((s: StudentRecord) => s.id);
                    const allShownSelected = shown.length > 0 && shown.every(id => bulkSelected.includes(id));
                    setBulkSelected(prev =>
                      allShownSelected ? prev.filter(id => !shown.includes(id)) : Array.from(new Set([...prev, ...shown]))
                    );
                  }}
                  className="text-xs text-indigo-600 hover:underline cursor-pointer"
                >
                  {bulkCandidates.length > 0 && bulkCandidates.every((s: StudentRecord) => bulkSelected.includes(s.id)) ? 'Deselect shown' : 'Select all shown'}
                </button>
              </div>

              <div className="space-y-1.5 max-h-64 overflow-y-auto border border-slate-200 rounded-lg p-2.5">
                {bulkCandidates.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center">
                    {studentRegistry.length === 0 ? 'No members registered yet. Add them in Members first.' : 'No members match, or everyone is already on this list.'}
                  </p>
                ) : (
                  bulkCandidates.map((s: StudentRecord) => (
                    <label key={s.id} className="flex items-center gap-2.5 p-1.5 hover:bg-slate-50 rounded text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bulkSelected.includes(s.id)}
                        onChange={e => {
                          if (e.target.checked) setBulkSelected(prev => [...prev, s.id]);
                          else setBulkSelected(prev => prev.filter(id => id !== s.id));
                        }}
                        className="accent-indigo-600 rounded"
                      />
                      <span className="font-mono text-indigo-700 font-semibold">{s.id}</span>
                      <span className="text-slate-800 font-medium">{s.name}</span>
                      <span className="text-slate-400">({s.startupName || s.department})</span>
                    </label>
                  ))
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2.5 px-5 py-4 border-t border-slate-100">
              <button
                onClick={() => {
                  setShowBulkAdd(false);
                  setBulkSearch('');
                  setBulkSelected([]);
                }}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddBulkStudents}
                disabled={bulkSelected.length === 0}
                className="px-4 py-2 text-sm bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white rounded-lg font-medium transition-colors cursor-pointer"
              >
                Add {bulkSelected.length} Member{bulkSelected.length !== 1 ? 's' : ''}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Official Food Request Letter Modal */}
      <FoodRequestLetterModal
        isOpen={showLetterModal}
        onClose={() => setShowLetterModal(false)}
        foodDate={selectedDate}
        studentsList={(currentList?.entries ?? []).map(entry => ({
          studentId: entry.studentId,
          name: entry.studentName,
          department: entry.department,
          year: entry.year,
        }))}
      />

      {/* Register a new startup ID (scanned or typed) */}
      {startupPrompt && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[70] p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100">
              <h3 className="font-semibold text-slate-800 text-lg">New ID: {startupPrompt.code}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Not registered yet. Enter the startup name and this ID becomes the intern&apos;s ID. They are added to the {selectedDate} list.
              </p>
            </div>
            <div className="p-5 space-y-3">
              <label className="block text-sm font-medium text-slate-700">Startup / Company Name *</label>
              <input
                autoFocus
                value={startupNameInput}
                onChange={e => setStartupNameInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleRegisterStartup();
                  }
                }}
                placeholder="e.g. SkyRobotics Hub"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {startupError && <p className="text-xs text-rose-600 bg-rose-50 p-2 rounded-lg border border-rose-200">{startupError}</p>}
            </div>
            <div className="flex justify-end gap-2.5 px-5 py-4 border-t border-slate-100">
              <button onClick={() => setStartupPrompt(null)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">
                Cancel
              </button>
              <button
                onClick={() => void handleRegisterStartup()}
                disabled={isRegisteringStartup}
                className="px-4 py-2 text-sm bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg font-medium cursor-pointer"
              >
                {isRegisteringStartup ? 'Saving…' : 'Register & add to list'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Alert */}
      {toast && (
        <div className="fixed bottom-6 right-6 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-2xl z-50 border border-slate-700 max-w-sm flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2">
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
