import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { MAX_PARALLEL_TIMERS, Task } from '../../types';
import { formatElapsedHMS } from '../../utils/timerUtils';
import { getEligibleProjectsForTaskEntry } from '../../utils/projectUtils';
import {
  Play,
  Square,
  Clock,
  ChevronDown,
  Trash2,
  AlertTriangle,
  Plus,
  X
} from 'lucide-react';

interface ActiveTimersMenuProps {
  onTimerCompleted?: (task: Task) => void;
}

export const ActiveTimersMenu: React.FC<ActiveTimersMenuProps> = ({ onTimerCompleted }) => {
  const {
    currentUser,
    businessUnits,
    projects,
    myActiveTimers,
    lastUsedBuId,
    lastUsedProjectId,
    startTaskTimer,
    stopTaskTimer,
    discardTaskTimer
  } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [title, setTitle] = useState('');
  const [buId, setBuId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [billable, setBillable] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyTimerId, setBusyTimerId] = useState<string | null>(null);
  const [confirmDiscardId, setConfirmDiscardId] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Tick every second while at least 1 timer runs or menu is open
  useEffect(() => {
    if (myActiveTimers.length === 0 && !isOpen) return;
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [myActiveTimers.length, isOpen]);

  // Default BU & Project to last-used or first active BU (re-syncs if seed BU is replaced by live Firestore BUs)
  useEffect(() => {
    const hasValidBu = Boolean(buId && businessUnits.some(b => b.id === buId && b.active));
    if (!hasValidBu && businessUnits.length > 0) {
      const validLastBu = businessUnits.find(b => b.id === lastUsedBuId && b.active);
      const fallbackBu = validLastBu || businessUnits.find(b => b.active) || businessUnits[0];
      if (fallbackBu) {
        setBuId(fallbackBu.id);
        setProjectId('');
      }
    }
  }, [buId, businessUnits, lastUsedBuId]);

  useEffect(() => {
    if (buId && buId === lastUsedBuId && lastUsedProjectId && !projectId) {
      const eligible = getEligibleProjectsForTaskEntry(projects, buId, currentUser);
      if (eligible.some(p => p.id === lastUsedProjectId)) {
        setProjectId(lastUsedProjectId);
      }
    }
  }, [buId, lastUsedBuId, lastUsedProjectId, projectId, projects, currentUser]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const eligibleProjects = useMemo(
    () => getEligibleProjectsForTaskEntry(projects, buId || undefined, currentUser),
    [projects, buId, currentUser]
  );

  const isAtParallelLimit = myActiveTimers.length >= MAX_PARALLEL_TIMERS;
  const primaryTimer = myActiveTimers[myActiveTimers.length - 1] || null;

  const handleQuickStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg('Please enter a task title.');
      return;
    }
    if (!buId) {
      setErrorMsg('Please select a Business Unit.');
      return;
    }

    setIsStarting(true);
    try {
      const res = await startTaskTimer({
        title: title.trim(),
        buId,
        projectId: projectId || undefined,
        billable
      });
      if (!res.success) {
        setErrorMsg(res.error || 'Could not start timer.');
      } else {
        setTitle('');
      }
    } finally {
      setIsStarting(false);
    }
  };

  const handleStopTimer = async (timerId: string) => {
    setErrorMsg(null);
    setBusyTimerId(timerId);
    try {
      const res = await stopTaskTimer(timerId);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to stop and log timer.');
      } else if (res.task) {
        onTimerCompleted?.(res.task);
      }
    } finally {
      setBusyTimerId(null);
    }
  };

  const handleDiscardTimer = async (timerId: string) => {
    setErrorMsg(null);
    setBusyTimerId(timerId);
    try {
      await discardTaskTimer(timerId);
      setConfirmDiscardId(null);
    } finally {
      setBusyTimerId(null);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Top Bar Trigger */}
      <button
        type="button"
        onClick={() => {
          setErrorMsg(null);
          setIsOpen(!isOpen);
        }}
        aria-expanded={isOpen}
        aria-label={
          myActiveTimers.length > 0
            ? `Active task timers (${myActiveTimers.length} of ${MAX_PARALLEL_TIMERS} running)`
            : 'Start live task timer'
        }
        className={`inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
          myActiveTimers.length > 0
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100 shadow-2xs'
            : 'bg-white border-slate-200 text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700'
        }`}
      >
        {myActiveTimers.length > 0 && primaryTimer ? (
          <>
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
            </span>
            <span className="hidden xl:inline max-w-[110px] truncate text-emerald-950 font-semibold">
              {primaryTimer.title}
            </span>
            <span className="font-mono tabular-nums font-bold text-emerald-800">
              {formatElapsedHMS(nowMs - primaryTimer.startedAtMs)}
            </span>
            <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-bold rounded-md bg-emerald-700 text-white">
              {myActiveTimers.length}/{MAX_PARALLEL_TIMERS}
            </span>
          </>
        ) : (
          <>
            <Play className="w-3.5 h-3.5 text-indigo-600 fill-indigo-600/15" />
            <span className="hidden sm:inline">Start Timer</span>
          </>
        )}
        <ChevronDown className="w-3.5 h-3.5 opacity-60" />
      </button>

      {/* Dropdown Popover */}
      {isOpen && (
        <div className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto mt-2 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600" />
              <div>
                <h4 className="text-xs font-bold text-slate-900">Live Task Timers</h4>
                <p className="text-[11px] text-slate-500">
                  Runs in backend · Up to {MAX_PARALLEL_TIMERS} parallel tasks
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums font-bold ${
                  isAtParallelLimit
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-200/70 text-slate-700'
                }`}
              >
                {myActiveTimers.length}/{MAX_PARALLEL_TIMERS} active
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close live timers menu"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/50"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
            {errorMsg && (
              <div className="p-2.5 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Active Running Timers List */}
            {myActiveTimers.length > 0 && (
              <div className="space-y-2">
                {myActiveTimers.map(timer => {
                  const bu = businessUnits.find(b => b.id === timer.buId);
                  const proj = timer.projectId
                    ? projects.find(p => p.id === timer.projectId)
                    : null;
                  const elapsed = formatElapsedHMS(nowMs - timer.startedAtMs);
                  const isBusy = busyTimerId === timer.id;

                  return (
                    <div
                      key={timer.id}
                      className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {timer.title}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="font-semibold text-slate-700">
                              {bu?.code || 'BU'}
                            </span>
                            {proj && (
                              <>
                                <span>·</span>
                                <span className="truncate max-w-[140px]">
                                  {proj.code}
                                </span>
                              </>
                            )}
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              Started {timer.startTime}
                            </span>
                          </div>
                        </div>
                        <span className="text-sm font-mono tabular-nums font-bold text-emerald-700 shrink-0">
                          {elapsed}
                        </span>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        {confirmDiscardId === timer.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDiscardTimer(timer.id)}
                              className="px-2 py-1 text-[11px] font-semibold bg-rose-600 text-white rounded-lg hover:bg-rose-700 whitespace-nowrap shrink-0"
                            >
                              Confirm Discard
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDiscardId(null)}
                              className="px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDiscardId(timer.id)}
                            aria-label={`Discard timer ${timer.title}`}
                            title="Cancel timer without logging"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Discard</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStopTimer(timer.id)}
                          aria-label={`End and log ${timer.title}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-2xs transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <Square className="w-3 h-3 fill-white" />
                          <span>{isBusy ? 'Saving...' : 'End & Log'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick Start Form */}
            <form onSubmit={handleQuickStart} className="pt-2 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="quick-timer-title"
                  className="text-[11px] font-bold uppercase tracking-wider text-slate-600"
                >
                  Quick Start New Task Timer
                </label>
              </div>

              {isAtParallelLimit ? (
                <div className="p-2.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl">
                  Maximum {MAX_PARALLEL_TIMERS} parallel timers active. End or discard a running task above to start a new one.
                </div>
              ) : (
                <>
                  <input
                    id="quick-timer-title"
                    type="text"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    placeholder="What are you working on now?"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    required
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Timer Business Unit"
                      value={buId}
                      onChange={e => {
                        setBuId(e.target.value);
                        setProjectId('');
                      }}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                      required
                    >
                      {businessUnits
                        .filter(b => b.active)
                        .map(b => (
                          <option key={b.id} value={b.id}>
                            {b.code} - {b.name}
                          </option>
                        ))}
                    </select>

                    <select
                      aria-label="Timer Project"
                      value={projectId}
                      onChange={e => setProjectId(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    >
                      <option value="">General BU (No Project)</option>
                      {eligibleProjects.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.code} - {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={billable}
                        onChange={e => setBillable(e.target.checked)}
                        className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                      />
                      <span>Billable</span>
                    </label>

                    <button
                      type="submit"
                      disabled={isStarting}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-2xs transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isStarting ? 'Starting...' : 'Start Task'}</span>
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
