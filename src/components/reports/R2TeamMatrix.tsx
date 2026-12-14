import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { ReportFilter, Task, User, BusinessUnit, Project } from '../../types';
import { ReportFilterBar, ReportPrintHeader } from './ReportFilterBar';
import {
  formatMinutesToHours,
  toDhakaDateString
} from '../../utils/timeUtils';
import { exportToExcel, exportToCSV } from '../../utils/exportUtils';
import { X, Clock, Layers } from 'lucide-react';

export const R2TeamMatrix: React.FC = () => {
  const { users, businessUnits, projects, tasks } = useApp();
  const todayStr = toDhakaDateString();

  const [filter, setFilter] = useState<ReportFilter>(() => {
    const ym = todayStr.slice(0, 7);
    const parts = todayStr.split('-').map(Number);
    const lastDay = new Date(Date.UTC(parts[0], parts[1], 0)).getUTCDate();
    return {
      dateRangePreset: 'this_month',
      startDate: `${ym}-01`,
      endDate: `${ym}-${String(lastDay).padStart(2, '0')}`,
      selectedUserIds: [], // All
      buId: 'all',
      projectId: 'all',
      billableFilter: 'all'
    };
  });

  const [dimension, setDimension] = useState<'bu' | 'project'>('bu');
  const [selectedCell, setSelectedCell] = useState<{
    userId: string;
    targetId: string;
    userName: string;
    targetName: string;
    tasks: Task[];
  } | null>(null);

  // Lookups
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

  // Scoped tasks based on date, user, billable
  const scopedTasks = useMemo(() => {
    let list = [...tasks];
    if (filter.selectedUserIds.length > 0) {
      list = list.filter(t => filter.selectedUserIds.includes(t.userId));
    }
    list = list.filter(t => t.date >= filter.startDate && t.date <= filter.endDate);

    if (filter.buId && filter.buId !== 'all') {
      list = list.filter(t => t.buId === filter.buId);
    }
    if (filter.projectId && filter.projectId !== 'all') {
      list = list.filter(t => t.projectId === filter.projectId);
    }
    if (filter.billableFilter === 'billable') {
      list = list.filter(t => t.billable);
    } else if (filter.billableFilter === 'non_billable') {
      list = list.filter(t => !t.billable);
    }
    return list;
  }, [tasks, filter]);

  // Determine active columns (BUs or Projects)
  const columns = useMemo(() => {
    if (dimension === 'bu') {
      return businessUnits
        .filter(bu => bu.active || scopedTasks.some(t => t.buId === bu.id))
        .map(bu => ({ id: bu.id, name: bu.name, code: bu.code, color: bu.color }));
    } else {
      return projects
        .filter(p => p.active || scopedTasks.some(t => t.projectId === p.id))
        .map(p => ({ id: p.id, name: p.name, code: p.code, color: '#6366f1' }));
    }
  }, [dimension, businessUnits, projects, scopedTasks]);

  // Matrix data: Map[userId][columnId] = minutes
  const { matrixData, rowTotals, colTotals, grandTotal } = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    const rTotals: Record<string, number> = {};
    const cTotals: Record<string, number> = {};
    let gTotal = 0;

    users.forEach(u => {
      map[u.id] = {};
      rTotals[u.id] = 0;
      columns.forEach(col => {
        map[u.id][col.id] = 0;
        if (cTotals[col.id] === undefined) cTotals[col.id] = 0;
      });
    });

    scopedTasks.forEach(t => {
      const colId = dimension === 'bu' ? t.buId : t.projectId;
      if (map[t.userId] && colId && map[t.userId][colId] !== undefined) {
        map[t.userId][colId] += t.durationMinutes || 0;
        rTotals[t.userId] += t.durationMinutes || 0;
        cTotals[colId] += t.durationMinutes || 0;
        gTotal += t.durationMinutes || 0;
      }
    });

    return {
      matrixData: map,
      rowTotals: rTotals,
      colTotals: cTotals,
      grandTotal: gTotal
    };
  }, [users, columns, scopedTasks, dimension]);

  const handleCellClick = (userId: string, targetId: string) => {
    const user = userMap[userId];
    const targetName =
      dimension === 'bu' ? buMap[targetId]?.name || targetId : projectMap[targetId]?.name || targetId;

    const matchingTasks = scopedTasks.filter(t => {
      if (t.userId !== userId) return false;
      return dimension === 'bu' ? t.buId === targetId : t.projectId === targetId;
    });

    if (matchingTasks.length === 0) return;

    setSelectedCell({
      userId,
      targetId,
      userName: user?.name || userId,
      targetName,
      tasks: matchingTasks
    });
  };

  // Export handlers
  const handleExportExcel = () => {
    const rows = users.map(u => {
      const row: Record<string, any> = {
        TeamMember: u.name,
        Email: u.email
      };
      columns.forEach(col => {
        const mins = matrixData[u.id]?.[col.id] || 0;
        row[col.code || col.name] = (mins / 60).toFixed(2);
      });
      row['TotalHours'] = ((rowTotals[u.id] || 0) / 60).toFixed(2);
      return row;
    });
    exportToExcel(rows, `R2_Team_Matrix_${dimension}_${todayStr}`);
  };

  const handleExportCSV = () => {
    const rows = users.map(u => {
      const row: Record<string, any> = {
        TeamMember: u.name,
        Email: u.email
      };
      columns.forEach(col => {
        const mins = matrixData[u.id]?.[col.id] || 0;
        row[col.code || col.name] = (mins / 60).toFixed(2);
      });
      row['TotalHours'] = ((rowTotals[u.id] || 0) / 60).toFixed(2);
      return row;
    });
    exportToCSV(rows, `R2_Team_Matrix_${dimension}_${todayStr}`);
  };

  return (
    <div className="space-y-6">
      <ReportPrintHeader title="R2. Team Matrix" filter={filter} />

      <ReportFilterBar
        filter={filter}
        onChange={setFilter}
        onExportExcel={handleExportExcel}
        onExportCSV={handleExportCSV}
        reportTitle="R2. Team Matrix"
      />

      {/* Switch Dimension */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800">
            Hours Allocation Matrix (Person × {dimension === 'bu' ? 'Business Unit' : 'Project'})
          </h3>
          <p className="text-xs text-slate-500">
            Click any non-empty cell to view the detailed tasks contributing to those hours.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
          <button
            onClick={() => setDimension('bu')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              dimension === 'bu'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Columns: Business Units
          </button>
          <button
            onClick={() => setDimension('project')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              dimension === 'project'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Columns: Projects
          </button>
        </div>
      </div>

      {/* Matrix Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden print:border-none">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4 sticky left-0 bg-slate-100/90 z-10 min-w-[160px]">
                  Team Member
                </th>
                {columns.map(col => (
                  <th
                    key={col.id}
                    className="py-3 px-3 text-center min-w-[110px] whitespace-nowrap"
                    title={col.name}
                  >
                    <div className="font-bold">{col.code}</div>
                    <div className="text-[10px] text-slate-500 font-normal truncate max-w-[110px]">
                      {col.name}
                    </div>
                  </th>
                ))}
                <th className="py-3 px-4 text-right font-bold bg-slate-200/60 min-w-[100px]">
                  Total Hours
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map(u => {
                const rowTotal = rowTotals[u.id] || 0;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 sticky left-0 bg-white font-medium text-slate-900 whitespace-nowrap border-r border-slate-100">
                      <div>{u.name}</div>
                      <div className="text-[10px] text-slate-400 capitalize">
                        {u.role === 'admin' ? 'Admin' : u.role === 'boss' ? 'Boss' : 'Member'} {!u.active ? '(inactive)' : ''}
                      </div>
                    </td>

                    {columns.map(col => {
                      const mins = matrixData[u.id]?.[col.id] || 0;
                      const hasHours = mins > 0;

                      return (
                        <td
                          key={col.id}
                          onClick={() => hasHours && handleCellClick(u.id, col.id)}
                          className={`py-3 px-3 text-center font-mono font-medium transition-colors ${
                            hasHours
                              ? 'cursor-pointer hover:bg-indigo-50 text-indigo-700 font-bold bg-indigo-50/20'
                              : 'text-slate-300'
                          }`}
                        >
                          {hasHours ? formatMinutesToHours(mins) : '—'}
                        </td>
                      );
                    })}

                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 bg-slate-50">
                      {formatMinutesToHours(rowTotal)}
                    </td>
                  </tr>
                );
              })}

              {/* Column Totals Row */}
              <tr className="bg-slate-900 text-white font-bold border-t-2 border-slate-900">
                <td className="py-3.5 px-4 sticky left-0 bg-slate-900 z-10 uppercase tracking-wider">
                  Total
                </td>
                {columns.map(col => (
                  <td key={col.id} className="py-3.5 px-3 text-center font-mono text-emerald-400">
                    {formatMinutesToHours(colTotals[col.id] || 0)}
                  </td>
                ))}
                <td className="py-3.5 px-4 text-right font-mono text-emerald-300">
                  {formatMinutesToHours(grandTotal)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Drilldown Modal when clicking a cell */}
      {selectedCell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h4 className="font-bold text-slate-800 text-sm">
                  {selectedCell.userName} · {selectedCell.targetName}
                </h4>
                <p className="text-xs text-slate-500">
                  {selectedCell.tasks.length} tasks totaling{' '}
                  <strong className="font-mono text-indigo-600">
                    {formatMinutesToHours(
                      selectedCell.tasks.reduce((sum, t) => sum + (t.durationMinutes || 0), 0)
                    )}
                  </strong>
                </p>
              </div>
              <button
                onClick={() => setSelectedCell(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2">
              {selectedCell.tasks.map(t => (
                <div
                  key={t.id}
                  className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900">{t.title}</div>
                    {t.description && (
                      <div className="text-[11px] text-slate-500">{t.description}</div>
                    )}
                    <div className="text-[10px] text-slate-400 font-mono">
                      Date: {t.date} {t.startTime && `(${t.startTime} - ${t.endTime})`} ·{' '}
                      {t.billable ? 'Billable' : 'Non-Billable'}
                    </div>
                  </div>
                  <div className="text-right font-mono font-bold text-slate-800 shrink-0">
                    {formatMinutesToHours(t.durationMinutes)}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 border-t border-slate-100 bg-slate-50 text-right">
              <button
                onClick={() => setSelectedCell(null)}
                className="px-4 py-1.5 text-xs font-semibold bg-slate-800 text-white rounded-xl hover:bg-slate-900"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
