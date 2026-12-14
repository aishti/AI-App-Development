import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Task, User, BusinessUnit, Project } from '../../types';
import { CalendarView } from '../calendar/CalendarView';
import {
  formatMinutesToHours,
  toDhakaDateString
} from '../../utils/timeUtils';
import { calculateTaskCharge, formatCurrencyBDT } from '../../utils/rateCalculator';
import { exportToExcel, exportToCSV } from '../../utils/exportUtils';
import {
  Users,
  Calendar,
  List,
  Filter,
  CheckCircle,
  XCircle,
  Edit2,
  Trash2,
  Download,
  Search,
  CheckSquare,
  Square,
  DollarSign
} from 'lucide-react';

interface TeamViewProps {
  onAddTask: (date?: string) => void;
  onEditTask: (task: Task) => void;
}

export const TeamView: React.FC<TeamViewProps> = ({ onAddTask, onEditTask }) => {
  const {
    users,
    tasks,
    businessUnits,
    projects,
    rates,
    holidays,
    bulkUpdateBillable,
    deleteTask,
    currencyMode,
    formatMoney
  } = useApp();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]); // empty = everyone
  const [selectedBuId, setSelectedBuId] = useState<string>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [billableFilter, setBillableFilter] = useState<'all' | 'billable' | 'non_billable'>('all');
  const [datePreset, setDatePreset] = useState<'this_month' | 'today' | 'this_week' | 'last_month' | 'all'>('this_month');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Bulk selection states for list view
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);

  const todayStr = toDhakaDateString();

  // Maps
  const userMap = useMemo(() => {
    const map: Record<string, User> = {};
    users.forEach(u => (map[u.id] = u));
    return map;
  }, [users]);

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

  // Filter tasks
  const filteredTasks = useMemo(() => {
    let list = [...tasks];

    // User filter (multi-person or all)
    if (selectedUserIds.length > 0) {
      list = list.filter(t => selectedUserIds.includes(t.userId));
    }

    // Date preset
    if (datePreset === 'today') {
      list = list.filter(t => t.date === todayStr);
    } else if (datePreset === 'this_week') {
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
          userMap[t.userId]?.name.toLowerCase().includes(q) ||
          (t.description && t.description.toLowerCase().includes(q))
      );
    }

    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [
    tasks,
    selectedUserIds,
    datePreset,
    todayStr,
    selectedBuId,
    selectedProjectId,
    billableFilter,
    searchQuery,
    userMap
  ]);

  // Aggregate metrics
  const { totalMinutes, billableMinutes, nonBillableMinutes, totalCharge } = useMemo(() => {
    let totMin = 0;
    let billMin = 0;
    let nonBillMin = 0;
    let charge = 0;

    filteredTasks.forEach(t => {
      totMin += t.durationMinutes || 0;
      if (t.billable) {
        billMin += t.durationMinutes || 0;
        charge += calculateTaskCharge(t, rates, users, projects);
      } else {
        nonBillMin += t.durationMinutes || 0;
      }
    });

    return {
      totalMinutes: totMin,
      billableMinutes: billMin,
      nonBillableMinutes: nonBillMin,
      totalCharge: charge
    };
  }, [filteredTasks, rates, users, projects]);

  const billablePercent =
    totalMinutes > 0 ? Math.round((billableMinutes / totalMinutes) * 100) : 0;

  // Toggle user filter selection
  const handleToggleUserSelection = (userId: string) => {
    setSelectedUserIds(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  // Bulk actions
  const handleSelectAllTasks = () => {
    if (selectedTaskIds.length === filteredTasks.length) {
      setSelectedTaskIds([]);
    } else {
      setSelectedTaskIds(filteredTasks.map(t => t.id));
    }
  };

  const handleToggleTaskSelection = (taskId: string) => {
    setSelectedTaskIds(prev =>
      prev.includes(taskId) ? prev.filter(id => id !== taskId) : [...prev, taskId]
    );
  };

  const handleBulkSetBillable = async (billable: boolean) => {
    if (selectedTaskIds.length === 0) return;
    await bulkUpdateBillable(selectedTaskIds, billable);
    setSelectedTaskIds([]);
  };

  // Export handlers
  const handleExportExcel = () => {
    const data = filteredTasks.map(t => {
      const u = userMap[t.userId];
      const charge = calculateTaskCharge(t, rates, users, projects);
      return {
        Date: t.date,
        TeamMember: u ? `${u.name} (${u.email})` : t.userId,
        Title: t.title,
        BusinessUnit: buMap[t.buId]?.name || t.buId,
        Project: t.projectId ? projectMap[t.projectId]?.name || t.projectId : 'N/A',
        StartTime: t.startTime || '',
        EndTime: t.endTime || '',
        DurationHours: (t.durationMinutes / 60).toFixed(2),
        Billable: t.billable ? 'Yes' : 'No',
        [`Charge_${currencyMode}`]: t.billable ? charge.toFixed(2) : '0.00',
        Description: t.description || ''
      };
    });
    exportToExcel(data, `team_tasks_${todayStr}`);
  };

  const handleExportCSV = () => {
    const data = filteredTasks.map(t => {
      const u = userMap[t.userId];
      const charge = calculateTaskCharge(t, rates, users, projects);
      return {
        Date: t.date,
        TeamMember: u ? `${u.name} (${u.email})` : t.userId,
        Title: t.title,
        BusinessUnit: buMap[t.buId]?.name || t.buId,
        Project: t.projectId ? projectMap[t.projectId]?.name || t.projectId : 'N/A',
        StartTime: t.startTime || '',
        EndTime: t.endTime || '',
        DurationHours: (t.durationMinutes / 60).toFixed(2),
        Billable: t.billable ? 'Yes' : 'No',
        ChargeBDT: t.billable ? charge.toFixed(2) : '0.00',
        Description: t.description || ''
      };
    });
    exportToCSV(data, `team_tasks_${todayStr}`);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            Total Team Hours
          </span>
          <span className="text-2xl font-bold font-mono text-slate-900 mt-1 block">
            {formatMinutesToHours(totalMinutes)}
          </span>
          <span className="text-xs text-slate-400">
            {filteredTasks.length} tasks matched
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
            {billablePercent}% billable ratio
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
            Internal & support
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider block">
            Total BU Charge
          </span>
          <span className="text-2xl font-bold font-mono text-indigo-700 mt-1 block">
            {formatMoney(totalCharge)}
          </span>
          <span className="text-xs text-slate-400">
            Effective rates applied
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            View Switcher
          </span>
          <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            <button
              onClick={() => setViewMode('list')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-colors ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-colors ${
                viewMode === 'calendar'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Calendar</span>
            </button>
          </div>
        </div>
      </div>

      {/* People multi-select bar */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-indigo-600" />
            Filter by People ({selectedUserIds.length === 0 ? 'All Team Members' : `${selectedUserIds.length} Selected`})
          </span>
          {selectedUserIds.length > 0 && (
            <button
              onClick={() => setSelectedUserIds([])}
              className="text-xs text-indigo-600 hover:underline font-medium"
            >
              Reset to Everyone
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSelectedUserIds([])}
            className={`px-3 py-1.5 text-xs rounded-xl font-medium transition-all ${
              selectedUserIds.length === 0
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Everyone ({users.length})
          </button>
          {users.map(u => {
            const isSelected = selectedUserIds.includes(u.id);
            return (
              <button
                key={u.id}
                onClick={() => handleToggleUserSelection(u.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl font-medium transition-all ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {u.role !== 'member' && (
                  <span className={`text-[10px] px-1 rounded-sm ${isSelected ? 'bg-indigo-800' : u.role === 'admin' ? 'bg-indigo-100 text-indigo-700' : 'bg-purple-100 text-purple-700'}`}>
                    {u.role === 'admin' ? 'Admin' : 'Boss'}
                  </span>
                )}
                {!u.active && (
                  <span className="text-[10px] text-rose-500">
                    (inactive)
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Filters and Search Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Date Period
            </label>
            <select
              value={datePreset}
              onChange={e => setDatePreset(e.target.value as any)}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
            >
              <option value="today">Today</option>
              <option value="this_week">This Week (Sat - Fri)</option>
              <option value="this_month">This Month</option>
              <option value="last_month">Last Month</option>
              <option value="all">All Dates</option>
            </select>
          </div>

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
              Search Team Tasks
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search member, title..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            </div>
          </div>
        </div>
      </div>

      {/* --- RENDER CALENDAR OR LIST --- */}
      {viewMode === 'calendar' ? (
        <CalendarView
          tasks={filteredTasks}
          businessUnits={businessUnits}
          holidays={holidays}
          onAddTask={onAddTask}
          onEditTask={onEditTask}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          {/* Bulk Action Bar */}
          <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={handleSelectAllTasks}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
              >
                {selectedTaskIds.length === filteredTasks.length && filteredTasks.length > 0 ? (
                  <CheckSquare className="w-4 h-4 text-indigo-600" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                <span>Select All ({selectedTaskIds.length})</span>
              </button>

              {selectedTaskIds.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">Bulk Actions:</span>
                  <button
                    onClick={() => handleBulkSetBillable(true)}
                    className="px-2.5 py-1 text-xs font-semibold bg-emerald-100 text-emerald-800 rounded-lg hover:bg-emerald-200 transition-colors"
                  >
                    Mark Billable
                  </button>
                  <button
                    onClick={() => handleBulkSetBillable(false)}
                    className="px-2.5 py-1 text-xs font-semibold bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300 transition-colors"
                  >
                    Mark Non-Billable
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors shadow-2xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Excel</span>
              </button>
              <button
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors shadow-2xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 w-8"></th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Team Member</th>
                  <th className="py-3 px-4">Task & Notes</th>
                  <th className="py-3 px-4">BU & Project</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Billable</th>
                  <th className="py-3 px-4">Charge ({currencyMode === 'USD' ? '$ USD' : '৳ BDT'})</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      <p className="font-medium text-slate-600">No team tasks matched.</p>
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map(task => {
                    const u = userMap[task.userId];
                    const bu = buMap[task.buId];
                    const proj = task.projectId ? projectMap[task.projectId] : null;
                    const charge = calculateTaskCharge(task, rates, users, projects);
                    const isSelected = selectedTaskIds.includes(task.id);

                    return (
                      <tr
                        key={task.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isSelected ? 'bg-indigo-50/30' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <button
                            onClick={() => handleToggleTaskSelection(task.id)}
                            className="text-slate-400 hover:text-slate-600"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-indigo-600" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>

                        <td className="py-3.5 px-4 font-mono font-medium text-slate-700 whitespace-nowrap">
                          {task.date}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {u ? u.name : 'Unknown'}
                            {!u?.active && (
                              <span className="text-[10px] text-rose-500 ml-1">
                                (inactive)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">{u?.email}</div>
                        </td>

                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-medium text-slate-800">{task.title}</div>
                          {task.description && (
                            <div className="text-[11px] text-slate-500 line-clamp-1">
                              {task.description}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-medium text-slate-800">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: bu?.color || '#3b82f6' }}
                            />
                            {bu ? bu.code : task.buId}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {proj ? proj.name : 'General BU'}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {formatMinutesToHours(task.durationMinutes)}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <button
                            onClick={() =>
                              bulkUpdateBillable([task.id], !task.billable)
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold transition-transform active:scale-95 ${
                              task.billable
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                            title="Admin: Click to toggle billable status"
                          >
                            {task.billable ? (
                              <>
                                <CheckCircle className="w-3 h-3 text-emerald-600" />
                                Billable
                              </>
                            ) : (
                              <>
                                <XCircle className="w-3 h-3 text-slate-400" />
                                Non-Billable
                              </>
                            )}
                          </button>
                        </td>

                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {task.billable ? formatMoney(charge) : '—'}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => onEditTask(task)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                              title="Edit all fields as admin"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                if (confirm('Delete this task?')) {
                                  deleteTask(task.id);
                                }
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Delete task"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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
      )}
    </div>
  );
};
