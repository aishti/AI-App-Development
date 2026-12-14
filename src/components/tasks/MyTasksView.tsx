import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { MAX_PARALLEL_TIMERS, Task, BusinessUnit, Project } from '../../types';
import {
  formatMinutesToHours,
  formatMinutesDetailed,
  toDhakaDateString
} from '../../utils/timeUtils';
import { formatElapsedHMS } from '../../utils/timerUtils';
import { getEligibleProjectsForTaskEntry, getProjectsVisibleToUser } from '../../utils/projectUtils';
import { exportToExcel, exportToCSV } from '../../utils/exportUtils';
import {
  Search,
  Filter,
  Plus,
  Edit2,
  Trash2,
  Download,
  Calendar,
  CheckCircle,
  XCircle,
  Clock,
  Lock,
  Play,
  Square
} from 'lucide-react';

interface MyTasksViewProps {
  onAddTask: (date?: string) => void;
  onEditTask: (task: Task) => void;
}

export const MyTasksView: React.FC<MyTasksViewProps> = ({ onAddTask, onEditTask }) => {
  const {
    currentUser,
    tasks,
    businessUnits,
    projects,
    deleteTask,
    myActiveTimers,
    lastUsedBuId,
    lastUsedProjectId,
    startTaskTimer,
    stopTaskTimer
  } = useApp();

  // Quick start bar state
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBuId, setQuickBuId] = useState('');
  const [quickProjectId, setQuickProjectId] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Filters
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'this_week' | 'this_month' | 'last_month'>('this_month');
  const [selectedBuId, setSelectedBuId] = useState<string>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [billableFilter, setBillableFilter] = useState<'all' | 'billable' | 'non_billable'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [deleteConfirmTaskId, setDeleteConfirmTaskId] = useState<string | null>(null);

  const todayStr = toDhakaDateString();

  // Lookup maps
  const buMap = useMemo(() => {
    const map: Record<string, BusinessUnit> = {};
    businessUnits.forEach(bu => (map[bu.id] = bu));
    return map;
  }, [businessUnits]);

  const projectMap = useMemo(() => {
    const map: Record<string, Project> = {};
    projects.forEach(p => (map[p.id] = p));
    return map;
  }, [projects]);

  // Sync default quick BU / Project and live tick for running timers
  useEffect(() => {
    const hasValidBu = Boolean(quickBuId && businessUnits.some(b => b.id === quickBuId && b.active));
    if (!hasValidBu && businessUnits.length > 0) {
      const remembered = businessUnits.find(b => b.id === lastUsedBuId && b.active);
      const fallback = remembered || businessUnits.find(b => b.active) || businessUnits[0];
      if (fallback) {
        setQuickBuId(fallback.id);
        setQuickProjectId('');
      }
    }
  }, [quickBuId, businessUnits, lastUsedBuId]);

  useEffect(() => {
    if (quickBuId && quickBuId === lastUsedBuId && lastUsedProjectId && !quickProjectId) {
      const eligible = getEligibleProjectsForTaskEntry(projects, quickBuId, currentUser);
      if (eligible.some(p => p.id === lastUsedProjectId)) {
        setQuickProjectId(lastUsedProjectId);
      }
    }
  }, [quickBuId, lastUsedBuId, lastUsedProjectId, quickProjectId, projects, currentUser]);

  useEffect(() => {
    if (myActiveTimers.length === 0) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [myActiveTimers.length]);

  const quickEligibleProjects = useMemo(
    () => getEligibleProjectsForTaskEntry(projects, quickBuId || undefined, currentUser),
    [projects, quickBuId, currentUser]
  );

  const handleQuickStartSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickError(null);
    if (!quickTitle.trim()) {
      setQuickError('Enter a task title to start timing.');
      return;
    }
    const res = await startTaskTimer({
      title: quickTitle.trim(),
      buId: quickBuId,
      projectId: quickProjectId || undefined,
      billable: true
    });
    if (!res.success) {
      setQuickError(res.error || 'Could not start timer.');
    } else {
      setQuickTitle('');
    }
  };

  // Projects assigned to / visible to current user
  const visibleProjects = useMemo(() => {
    return getProjectsVisibleToUser(projects, currentUser);
  }, [projects, currentUser]);

  // Current user tasks filtered
  const filteredTasks = useMemo(() => {
    // Only own tasks for member
    let list = tasks.filter(t => t.userId === currentUser.id);

    // Date preset
    if (datePreset === 'today') {
      list = list.filter(t => t.date === todayStr);
    } else if (datePreset === 'this_week') {
      // Find past Saturday
      const parts = todayStr.split('-').map(Number);
      const todayDate = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
      const diffToSaturday = (todayDate.getUTCDay() + 1) % 7;
      const saturday = new Date(todayDate.getTime() - diffToSaturday * 24 * 60 * 60 * 1000);
      const friday = new Date(saturday.getTime() + 6 * 24 * 60 * 60 * 1000);
      const satStr = saturday.toISOString().split('T')[0];
      const friStr = friday.toISOString().split('T')[0];
      list = list.filter(t => t.date >= satStr && t.date <= friStr);
    } else if (datePreset === 'this_month') {
      const ym = todayStr.slice(0, 7);
      list = list.filter(t => t.date.startsWith(ym));
    } else if (datePreset === 'last_month') {
      const parts = todayStr.split('-').map(Number);
      const prevMonthDate = new Date(Date.UTC(parts[0], parts[1] - 2, 1));
      const ym = prevMonthDate.toISOString().slice(0, 7);
      list = list.filter(t => t.date.startsWith(ym));
    }

    // BU filter
    if (selectedBuId !== 'all') {
      list = list.filter(t => t.buId === selectedBuId);
    }

    // Project filter
    if (selectedProjectId !== 'all') {
      list = list.filter(t => t.projectId === selectedProjectId);
    }

    // Billable filter
    if (billableFilter === 'billable') {
      list = list.filter(t => t.billable);
    } else if (billableFilter === 'non_billable') {
      list = list.filter(t => !t.billable);
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        t =>
          t.title.toLowerCase().includes(q) ||
          (t.description && t.description.toLowerCase().includes(q))
      );
    }

    // Sort by date descending
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [
    tasks,
    currentUser.id,
    datePreset,
    todayStr,
    selectedBuId,
    selectedProjectId,
    billableFilter,
    searchQuery
  ]);

  // Totals
  const { totalMinutes, billableMinutes, nonBillableMinutes } = useMemo(() => {
    let total = 0;
    let billable = 0;
    let nonBillable = 0;
    filteredTasks.forEach(t => {
      total += t.durationMinutes || 0;
      if (t.billable) billable += t.durationMinutes || 0;
      else nonBillable += t.durationMinutes || 0;
    });
    return {
      totalMinutes: total,
      billableMinutes: billable,
      nonBillableMinutes: nonBillable
    };
  }, [filteredTasks]);

  const billablePercent =
    totalMinutes > 0 ? Math.round((billableMinutes / totalMinutes) * 100) : 0;

  // Export handlers
  const handleExportExcel = () => {
    const data = filteredTasks.map(t => ({
      Date: t.date,
      Title: t.title,
      BusinessUnit: buMap[t.buId]?.name || t.buId,
      Project: t.projectId ? projectMap[t.projectId]?.name || t.projectId : 'N/A',
      StartTime: t.startTime || '',
      EndTime: t.endTime || '',
      DurationHours: (t.durationMinutes / 60).toFixed(2),
      Billable: t.billable ? 'Yes' : 'No',
      AdminLocked: t.billableChangedByAdmin ? 'Yes' : 'No',
      Description: t.description || ''
    }));
    exportToExcel(data, `my_tasks_${todayStr}`);
  };

  const handleExportCSV = () => {
    const data = filteredTasks.map(t => ({
      Date: t.date,
      Title: t.title,
      BusinessUnit: buMap[t.buId]?.name || t.buId,
      Project: t.projectId ? projectMap[t.projectId]?.name || t.projectId : 'N/A',
      StartTime: t.startTime || '',
      EndTime: t.endTime || '',
      DurationHours: (t.durationMinutes / 60).toFixed(2),
      Billable: t.billable ? 'Yes' : 'No',
      AdminLocked: t.billableChangedByAdmin ? 'Yes' : 'No',
      Description: t.description || ''
    }));
    exportToCSV(data, `my_tasks_${todayStr}`);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            Total Hours
          </span>
          <span className="text-2xl font-bold font-mono text-slate-900 mt-1 block">
            {formatMinutesToHours(totalMinutes)}
          </span>
          <span className="text-xs text-slate-400">
            {filteredTasks.length} tasks logged
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wider block">
            Billable Hours
          </span>
          <span className="text-2xl font-bold font-mono text-emerald-600 mt-1 block">
            {formatMinutesToHours(billableMinutes)}
          </span>
          <span className="text-xs text-slate-400">
            {billablePercent}% of filtered tasks
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            Non-Billable
          </span>
          <span className="text-2xl font-bold font-mono text-slate-700 mt-1 block">
            {formatMinutesToHours(nonBillableMinutes)}
          </span>
          <span className="text-xs text-slate-400">
            Internal / Admin / Sync
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            Quick Action
          </span>
          <button
            onClick={() => onAddTask()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Log New Task</span>
          </button>
        </div>
      </div>

      {/* Quick Live Timer Bar */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Play className="w-4 h-4 text-emerald-600" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Quick Start Live Timer ({myActiveTimers.length}/{MAX_PARALLEL_TIMERS} parallel)
            </h2>
          </div>
          {quickError && <span className="text-xs text-rose-600 font-medium">{quickError}</span>}
        </div>

        <form onSubmit={handleQuickStartSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={quickTitle}
            onChange={e => setQuickTitle(e.target.value)}
            placeholder="Write task title and click Start Timer..."
            aria-label="Quick timer task title"
            className="md:col-span-5 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
          <select
            aria-label="Quick timer Business Unit"
            value={quickBuId}
            onChange={e => {
              setQuickBuId(e.target.value);
              setQuickProjectId('');
            }}
            className="md:col-span-3 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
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
            aria-label="Quick timer Project"
            value={quickProjectId}
            onChange={e => setQuickProjectId(e.target.value)}
            className="md:col-span-2 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">General BU</option>
            {quickEligibleProjects.map(p => (
              <option key={p.id} value={p.id}>
                {p.code}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={myActiveTimers.length >= MAX_PARALLEL_TIMERS}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>Start Timer</span>
          </button>
        </form>

        {myActiveTimers.length > 0 && (
          <div className="pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {myActiveTimers.map(timer => {
              const bu = buMap[timer.buId];
              const proj = timer.projectId ? projectMap[timer.projectId] : null;
              return (
                <div
                  key={timer.id}
                  className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{timer.title}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {bu?.code || 'BU'}
                      {proj ? ` · ${proj.code}` : ''} ·{' '}
                      <span className="font-mono tabular-nums font-bold text-emerald-700">
                        {formatElapsedHMS(nowMs - timer.startedAtMs)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await stopTaskTimer(timer.id);
                      if (res.success && res.task) {
                        onEditTask(res.task);
                      }
                    }}
                    title="End timer and edit or review logged task"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Square className="w-3 h-3 fill-white" />
                    <span>End</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Date range presets */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium">
            <button
              onClick={() => setDatePreset('all')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                datePreset === 'all'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Time
            </button>
            <button
              onClick={() => setDatePreset('today')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                datePreset === 'today'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setDatePreset('this_week')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                datePreset === 'this_week'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              This Week
            </button>
            <button
              onClick={() => setDatePreset('this_month')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                datePreset === 'this_month'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              This Month
            </button>
            <button
              onClick={() => setDatePreset('last_month')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                datePreset === 'last_month'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Last Month
            </button>
          </div>

          {/* Export buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Dropdown Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Business Unit
            </label>
            <select
              value={selectedBuId}
              onChange={e => setSelectedBuId(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">All Business Units</option>
              {businessUnits.map(bu => (
                <option key={bu.id} value={bu.id}>
                  {bu.code} - {bu.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Project
            </label>
            <select
              value={selectedProjectId}
              onChange={e => setSelectedProjectId(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">All Projects</option>
              {visibleProjects.map(p => (
                <option key={p.id} value={p.id}>
                  {p.code} - {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Billable Status
            </label>
            <select
              value={billableFilter}
              onChange={e => setBillableFilter(e.target.value as any)}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">All Statuses</option>
              <option value="billable">Billable Only</option>
              <option value="non_billable">Non-Billable Only</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Search Tasks
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search title or notes..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            </div>
          </div>
        </div>
      </div>

      {/* Task Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Task & Description</th>
                <th className="py-3 px-4">BU & Project</th>
                <th className="py-3 px-4">Time Window</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Billable</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="font-medium text-slate-600">No tasks matched your filter.</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Try clearing filters or click &ldquo;Log New Task&rdquo; to add your hours.
                    </p>
                    {tasks.some(t => t.userId === currentUser.id) && (
                      <button
                        type="button"
                        onClick={() => {
                          setDatePreset('all');
                          setSelectedBuId('all');
                          setSelectedProjectId('all');
                          setBillableFilter('all');
                          setSearchQuery('');
                        }}
                        className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors"
                      >
                        Show All Logged Tasks
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredTasks.map(task => {
                  const bu = buMap[task.buId];
                  const proj = task.projectId ? projectMap[task.projectId] : null;

                  return (
                    <tr key={task.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-medium text-slate-700 whitespace-nowrap">
                        {task.date}
                      </td>

                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-semibold text-slate-900">{task.title}</div>
                        {task.description && (
                          <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {task.description}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: bu?.color || '#3b82f6' }}
                          />
                          <span className="font-medium text-slate-800">
                            {bu ? bu.code : 'BU'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[140px]">
                          {proj ? proj.name : 'General BU'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {task.startTime && task.endTime
                          ? `${task.startTime} - ${task.endTime}`
                          : 'Manual'}
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatMinutesToHours(task.durationMinutes)}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          {task.billable ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                              <CheckCircle className="w-3 h-3" />
                              Billable
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                              <XCircle className="w-3 h-3" />
                              Non-Billable
                            </span>
                          )}
                          {task.billableChangedByAdmin && (
                            <span
                              title="Locked by Admin: Cannot be altered by member"
                              className="p-1 rounded-sm text-amber-600 hover:bg-amber-50"
                            >
                              <Lock className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => onEditTask(task)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                            title="Edit task"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          {deleteConfirmTaskId === task.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteTask(task.id);
                                  setDeleteConfirmTaskId(null);
                                }}
                                className="px-2 py-1 text-[10px] font-bold bg-rose-600 text-white rounded-lg hover:bg-rose-700"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmTaskId(null)}
                                className="px-1.5 py-1 text-[10px] font-semibold text-slate-500 hover:text-slate-800"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmTaskId(task.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Delete task"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
