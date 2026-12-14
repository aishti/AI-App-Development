import React from 'react';
import { useApp } from '../../context/AppContext';
import { ReportFilter, User, BusinessUnit, Project } from '../../types';
import { Download, Printer, Filter, Calendar } from 'lucide-react';
import { toDhakaDateString } from '../../utils/timeUtils';
import { getProjectsVisibleToUser } from '../../utils/projectUtils';

interface ReportFilterBarProps {
  filter: ReportFilter;
  onChange: (updated: ReportFilter) => void;
  onExportExcel: () => void;
  onExportCSV: () => void;
  reportTitle: string;
  hidePeopleFilter?: boolean;
}

export const ReportFilterBar: React.FC<ReportFilterBarProps> = ({
  filter,
  onChange,
  onExportExcel,
  onExportCSV,
  reportTitle,
  hidePeopleFilter = false
}) => {
  const { currentUser, users, businessUnits, projects, canManage } = useApp();
  const isAdmin = canManage;
  const todayStr = toDhakaDateString();

  const handleDatePreset = (preset: ReportFilter['dateRangePreset']) => {
    let start = todayStr;
    let end = todayStr;

    if (preset === 'today') {
      start = todayStr;
      end = todayStr;
    } else if (preset === 'this_week') {
      const parts = todayStr.split('-').map(Number);
      const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
      const diffToSaturday = (d.getUTCDay() + 1) % 7;
      const sat = new Date(d.getTime() - diffToSaturday * 24 * 60 * 60 * 1000);
      const fri = new Date(sat.getTime() + 6 * 24 * 60 * 60 * 1000);
      start = sat.toISOString().split('T')[0];
      end = fri.toISOString().split('T')[0];
    } else if (preset === 'this_month') {
      const ym = todayStr.slice(0, 7);
      start = `${ym}-01`;
      const parts = todayStr.split('-').map(Number);
      const lastDay = new Date(Date.UTC(parts[0], parts[1], 0)).getUTCDate();
      end = `${ym}-${String(lastDay).padStart(2, '0')}`;
    } else if (preset === 'last_month') {
      const parts = todayStr.split('-').map(Number);
      const prevMonth = new Date(Date.UTC(parts[0], parts[1] - 2, 1));
      const ym = prevMonth.toISOString().slice(0, 7);
      const lastDay = new Date(Date.UTC(parts[0], parts[1] - 1, 0)).getUTCDate();
      start = `${ym}-01`;
      end = `${ym}-${String(lastDay).padStart(2, '0')}`;
    }

    onChange({
      ...filter,
      dateRangePreset: preset,
      startDate: start,
      endDate: end
    });
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 space-y-4 print:hidden">
      {/* Top bar: Presets + Export buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Date presets */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium">
          <button
            onClick={() => handleDatePreset('today')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              filter.dateRangePreset === 'today'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Today
          </button>
          <button
            onClick={() => handleDatePreset('this_week')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              filter.dateRangePreset === 'this_week'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            This Week
          </button>
          <button
            onClick={() => handleDatePreset('this_month')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              filter.dateRangePreset === 'this_month'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            This Month
          </button>
          <button
            onClick={() => handleDatePreset('last_month')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              filter.dateRangePreset === 'last_month'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Last Month
          </button>
          <button
            onClick={() => onChange({ ...filter, dateRangePreset: 'custom' })}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              filter.dateRangePreset === 'custom'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Custom
          </button>
        </div>

        {/* Export & Print actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            onClick={onExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Filter inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
        {/* Date range custom picker */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Date Range
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="date"
              value={filter.startDate}
              onChange={e =>
                onChange({ ...filter, dateRangePreset: 'custom', startDate: e.target.value })
              }
              className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            />
            <input
              type="date"
              value={filter.endDate}
              onChange={e =>
                onChange({ ...filter, dateRangePreset: 'custom', endDate: e.target.value })
              }
              className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            />
          </div>
        </div>

        {/* People selection: Member is locked to themselves */}
        {!hidePeopleFilter && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              People Filter
            </label>
            {isAdmin ? (
              <select
                value={
                  filter.selectedUserIds.length === 0
                    ? 'all'
                    : filter.selectedUserIds[0]
                }
                onChange={e =>
                  onChange({
                    ...filter,
                    selectedUserIds: e.target.value === 'all' ? [] : [e.target.value]
                  })
                }
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
              >
                <option value="all">Team-wise (Everyone)</option>
                {users.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name} {!u.active ? '(inactive)' : ''}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                disabled
                value={`${currentUser.name} (Myself)`}
                className="w-full px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-500 cursor-not-allowed"
              />
            )}
          </div>
        )}

        {/* Business Unit filter */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Business Unit
          </label>
          <select
            value={filter.buId || 'all'}
            onChange={e =>
              onChange({
                ...filter,
                buId: e.target.value,
                projectId: 'all' // reset project
              })
            }
            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          >
            <option value="all">All Business Units</option>
            {businessUnits.map(bu => (
              <option key={bu.id} value={bu.id}>
                {bu.code} - {bu.name}
              </option>
            ))}
          </select>
        </div>

        {/* Project filter */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Project
          </label>
          <select
            value={filter.projectId || 'all'}
            onChange={e => onChange({ ...filter, projectId: e.target.value })}
            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          >
            <option value="all">All Projects</option>
            {getProjectsVisibleToUser(projects, currentUser)
              .filter(p => !filter.buId || filter.buId === 'all' || p.buId === filter.buId)
              .map(p => (
                <option key={p.id} value={p.id}>
                  {p.code} - {p.name}
                </option>
              ))}
          </select>
        </div>
      </div>
    </div>
  );
};

export const ReportPrintHeader: React.FC<{
  title: string;
  filter: ReportFilter;
}> = ({ title, filter }) => {
  const { currentUser, users } = useApp();
  const todayStr = toDhakaDateString();

  return (
    <div className="hidden print:block mb-6 border-b-2 border-slate-900 pb-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-600 mt-1">
            Team Timesheet & Project Portal · Timezone: Asia/Dhaka
          </p>
        </div>
        <div className="text-right text-xs text-slate-500">
          <p>Generated: {todayStr}</p>
          <p>Generated By: {currentUser.name} ({currentUser.email})</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs font-mono text-slate-600 bg-slate-100 p-2.5 rounded-lg">
        <span>Period: {filter.startDate} to {filter.endDate}</span>
        <span>
          People:{' '}
          {filter.selectedUserIds.length === 0
            ? 'Team-wise (All Members)'
            : users.find(u => u.id === filter.selectedUserIds[0])?.name || 'Selected'}
        </span>
        <span>BU: {filter.buId && filter.buId !== 'all' ? filter.buId : 'All'}</span>
        <span>Billable: {filter.billableFilter}</span>
      </div>
    </div>
  );
};
