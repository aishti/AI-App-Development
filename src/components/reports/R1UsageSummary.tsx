import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { ReportFilter, Task, BusinessUnit, Project, User } from '../../types';
import { ReportFilterBar, ReportPrintHeader } from './ReportFilterBar';
import {
  formatMinutesToHours,
  toDhakaDateString
} from '../../utils/timeUtils';
import { calculateTaskCharge, formatCurrencyBDT } from '../../utils/rateCalculator';
import { exportToExcel, exportToCSV } from '../../utils/exportUtils';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';
import {
  PieChart as PieIcon,
  Filter,
  CheckCircle,
  XCircle,
  ChevronDown,
  ChevronRight,
  Layers
} from 'lucide-react';

interface R1Props {
  onEditTask?: (task: Task) => void;
  forSelfOnly?: boolean;
}

export const R1UsageSummary: React.FC<R1Props> = ({ onEditTask, forSelfOnly = false }) => {
  const { currentUser, users, businessUnits, projects, tasks, rates, currencyMode, formatMoney, canManage } = useApp();
  const isAdmin = canManage;
  const todayStr = toDhakaDateString();

  // Default filter: this month
  const [filter, setFilter] = useState<ReportFilter>(() => {
    const ym = todayStr.slice(0, 7);
    const parts = todayStr.split('-').map(Number);
    const lastDay = new Date(Date.UTC(parts[0], parts[1], 0)).getUTCDate();
    return {
      dateRangePreset: 'this_month',
      startDate: `${ym}-01`,
      endDate: `${ym}-${String(lastDay).padStart(2, '0')}`,
      selectedUserIds: isAdmin ? [] : [currentUser.id],
      buId: 'all',
      projectId: 'all',
      billableFilter: 'all'
    };
  });

  // Drilldown filter for clicking a BU or project row
  const [activeDrilldown, setActiveDrilldown] = useState<{
    buId?: string;
    projectId?: string;
  } | null>(null);

  // Expanded tree states
  const [expandedBUs, setExpandedBUs] = useState<Record<string, boolean>>({});
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});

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

  // Filter tasks based on ReportFilterBar
  const scopedTasks = useMemo(() => {
    let list = [...tasks];

    // Restrict member to own tasks (or if forSelfOnly is active)
    if (forSelfOnly || !isAdmin) {
      list = list.filter(t => t.userId === currentUser.id);
    } else if (filter.selectedUserIds.length > 0) {
      list = list.filter(t => filter.selectedUserIds.includes(t.userId));
    }

    // Date range
    list = list.filter(t => t.date >= filter.startDate && t.date <= filter.endDate);

    // BU filter
    if (filter.buId && filter.buId !== 'all') {
      list = list.filter(t => t.buId === filter.buId);
    }

    // Project filter
    if (filter.projectId && filter.projectId !== 'all') {
      list = list.filter(t => t.projectId === filter.projectId);
    }

    // Billable
    if (filter.billableFilter === 'billable') {
      list = list.filter(t => t.billable);
    } else if (filter.billableFilter === 'non_billable') {
      list = list.filter(t => !t.billable);
    }

    return list;
  }, [tasks, isAdmin, currentUser.id, filter]);

  // Tasks filtered for the detail table with active drilldown applied
  const detailTasks = useMemo(() => {
    let list = [...scopedTasks];
    if (activeDrilldown?.buId) {
      list = list.filter(t => t.buId === activeDrilldown.buId);
    }
    if (activeDrilldown?.projectId) {
      list = list.filter(t => t.projectId === activeDrilldown.projectId);
    }
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [scopedTasks, activeDrilldown]);

  // Aggregate hierarchically: BU -> Project -> Person (if admin)
  const hierarchicalData = useMemo(() => {
    interface PersonNode {
      userId: string;
      totalMinutes: number;
      billableMinutes: number;
      nonBillableMinutes: number;
      taskCount: number;
      chargeBDT: number;
    }

    interface ProjectNode {
      projectId: string; // or 'none'
      name: string;
      totalMinutes: number;
      billableMinutes: number;
      nonBillableMinutes: number;
      taskCount: number;
      chargeBDT: number;
      people: Record<string, PersonNode>;
    }

    interface BUNode {
      buId: string;
      code: string;
      name: string;
      color: string;
      totalMinutes: number;
      billableMinutes: number;
      nonBillableMinutes: number;
      taskCount: number;
      chargeBDT: number;
      projects: Record<string, ProjectNode>;
    }

    const buNodes: Record<string, BUNode> = {};

    let grandTotalMin = 0;
    let grandBillableMin = 0;
    let grandNonBillableMin = 0;
    let grandTasks = 0;
    let grandCharge = 0;

    scopedTasks.forEach(task => {
      const bu = buMap[task.buId] || {
        id: task.buId,
        code: 'OTHER',
        name: 'Other',
        color: '#64748b',
        active: true
      };

      if (!buNodes[bu.id]) {
        buNodes[bu.id] = {
          buId: bu.id,
          code: bu.code,
          name: bu.name,
          color: bu.color,
          totalMinutes: 0,
          billableMinutes: 0,
          nonBillableMinutes: 0,
          taskCount: 0,
          chargeBDT: 0,
          projects: {}
        };
      }

      const pId = task.projectId || 'none';
      const pName = task.projectId
        ? projectMap[task.projectId]?.name || task.projectId
        : 'General / No Project';

      if (!buNodes[bu.id].projects[pId]) {
        buNodes[bu.id].projects[pId] = {
          projectId: pId,
          name: pName,
          totalMinutes: 0,
          billableMinutes: 0,
          nonBillableMinutes: 0,
          taskCount: 0,
          chargeBDT: 0,
          people: {}
        };
      }

      if (!buNodes[bu.id].projects[pId].people[task.userId]) {
        buNodes[bu.id].projects[pId].people[task.userId] = {
          userId: task.userId,
          totalMinutes: 0,
          billableMinutes: 0,
          nonBillableMinutes: 0,
          taskCount: 0,
          chargeBDT: 0
        };
      }

      const min = task.durationMinutes || 0;
      const charge = task.billable ? calculateTaskCharge(task, rates, users, projects) : 0;

      // Update person
      const pPerson = buNodes[bu.id].projects[pId].people[task.userId];
      pPerson.totalMinutes += min;
      pPerson.taskCount += 1;
      pPerson.chargeBDT += charge;
      if (task.billable) pPerson.billableMinutes += min;
      else pPerson.nonBillableMinutes += min;

      // Update project
      const pNode = buNodes[bu.id].projects[pId];
      pNode.totalMinutes += min;
      pNode.taskCount += 1;
      pNode.chargeBDT += charge;
      if (task.billable) pNode.billableMinutes += min;
      else pNode.nonBillableMinutes += min;

      // Update BU
      const bNode = buNodes[bu.id];
      bNode.totalMinutes += min;
      bNode.taskCount += 1;
      bNode.chargeBDT += charge;
      if (task.billable) bNode.billableMinutes += min;
      else bNode.nonBillableMinutes += min;

      // Update grand totals
      grandTotalMin += min;
      grandTasks += 1;
      grandCharge += charge;
      if (task.billable) grandBillableMin += min;
      else grandNonBillableMin += min;
    });

    return {
      buNodes: Object.values(buNodes),
      grandTotalMin,
      grandBillableMin,
      grandNonBillableMin,
      grandTasks,
      grandCharge
    };
  }, [scopedTasks, buMap, projectMap, rates, users, projects]);

  // Chart data: Hours per BU, billable vs non-billable
  const chartData = useMemo(() => {
    return hierarchicalData.buNodes.map(bu => ({
      name: bu.code,
      fullName: bu.name,
      BillableHours: parseFloat((bu.billableMinutes / 60).toFixed(1)),
      NonBillableHours: parseFloat((bu.nonBillableMinutes / 60).toFixed(1))
    }));
  }, [hierarchicalData]);

  // Toggles for tree nodes
  const toggleBU = (buId: string) => {
    setExpandedBUs(prev => ({ ...prev, [buId]: !prev[buId] }));
  };

  const toggleProject = (key: string) => {
    setExpandedProjects(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Export handlers
  const handleExportExcel = () => {
    const rows = detailTasks.map(t => {
      const u = userMap[t.userId];
      const bu = buMap[t.buId];
      const p = t.projectId ? projectMap[t.projectId] : null;
      const charge = calculateTaskCharge(t, rates, users, projects);
      return {
        Date: t.date,
        TeamMember: u?.name || t.userId,
        BusinessUnit: bu?.name || t.buId,
        Project: p?.name || 'General BU',
        TaskTitle: t.title,
        StartTime: t.startTime || '',
        EndTime: t.endTime || '',
        DurationHours: (t.durationMinutes / 60).toFixed(2),
        Billable: t.billable ? 'Yes' : 'No',
        ...(isAdmin ? { [`Charge_${currencyMode}`]: t.billable ? charge.toFixed(2) : '0.00' } : {})
      };
    });
    exportToExcel(rows, `R1_Usage_Summary_${todayStr}`);
  };

  const handleExportCSV = () => {
    const rows = detailTasks.map(t => {
      const u = userMap[t.userId];
      const bu = buMap[t.buId];
      const p = t.projectId ? projectMap[t.projectId] : null;
      const charge = calculateTaskCharge(t, rates, users, projects);
      return {
        Date: t.date,
        TeamMember: u?.name || t.userId,
        BusinessUnit: bu?.name || t.buId,
        Project: p?.name || 'General BU',
        TaskTitle: t.title,
        StartTime: t.startTime || '',
        EndTime: t.endTime || '',
        DurationHours: (t.durationMinutes / 60).toFixed(2),
        Billable: t.billable ? 'Yes' : 'No',
        ...(isAdmin ? { ChargeBDT: t.billable ? charge.toFixed(2) : '0.00' } : {})
      };
    });
    exportToCSV(rows, `R1_Usage_Summary_${todayStr}`);
  };

  return (
    <div className="space-y-6">
      <ReportPrintHeader title="R1. Usage Summary (BU and Project)" filter={filter} />

      <ReportFilterBar
        filter={filter}
        onChange={setFilter}
        onExportExcel={handleExportExcel}
        onExportCSV={handleExportCSV}
        reportTitle="R1. Usage Summary (BU and Project)"
        hidePeopleFilter={forSelfOnly}
      />

      {/* Top Chart Section: Stacked Bar Chart */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 print:border-none print:shadow-none">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Hours Logged per Business Unit (Billable vs Non-Billable)
            </h3>
            <p className="text-xs text-slate-500">
              Visual comparison across business units for the selected period
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium">
            <span className="flex items-center gap-1.5 text-emerald-700">
              <span className="w-3 h-3 rounded-sm bg-emerald-500" />
              Billable Hours
            </span>
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="w-3 h-3 rounded-sm bg-slate-300" />
              Non-Billable
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          {chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-slate-400 text-xs">
              No task data logged for this filter range.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 20, left: -10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value: any, name: any) => [
                    `${value} hrs`,
                    name === 'BillableHours' ? 'Billable' : 'Non-Billable'
                  ]}
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    borderRadius: '0.75rem',
                    border: 'none',
                    color: '#fff',
                    fontSize: '12px'
                  }}
                />
                <Bar
                  dataKey="BillableHours"
                  stackId="a"
                  fill="#10b981"
                  radius={[0, 0, 4, 4]}
                />
                <Bar
                  dataKey="NonBillableHours"
                  stackId="a"
                  fill="#94a3b8"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Hierarchical Breakdown Table: BU -> Project -> Person */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden print:border-none">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-800 text-sm">
              Usage Summary Grouped by BU → Project
            </h3>
            <p className="text-xs text-slate-500">
              Click any row to drilldown detail tasks list below. Subtotals per BU and grand total.
            </p>
          </div>
          {activeDrilldown && (
            <button
              onClick={() => setActiveDrilldown(null)}
              className="text-xs font-semibold px-3 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg transition-colors"
            >
              Reset Drilldown Filter ({detailTasks.length} tasks)
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Business Unit / Project / Person</th>
                <th className="py-3 px-4 text-center">Tasks</th>
                <th className="py-3 px-4 text-right">Total Hours</th>
                <th className="py-3 px-4 text-right">Billable</th>
                <th className="py-3 px-4 text-right">Non-Billable</th>
                <th className="py-3 px-4 text-center">Billable %</th>
                {isAdmin && <th className="py-3 px-4 text-right">Charge ({currencyMode === 'USD' ? '$ USD' : '৳ BDT'})</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hierarchicalData.buNodes.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="py-8 text-center text-slate-400">
                    No data for the current filter.
                  </td>
                </tr>
              ) : (
                hierarchicalData.buNodes.map(bu => {
                  const isBuExpanded = expandedBUs[bu.buId] !== false; // default expanded
                  const buBillablePercent =
                    bu.totalMinutes > 0
                      ? Math.round((bu.billableMinutes / bu.totalMinutes) * 100)
                      : 0;
                  const isBuSelected =
                    activeDrilldown?.buId === bu.buId && !activeDrilldown.projectId;

                  return (
                    <React.Fragment key={bu.buId}>
                      {/* BU Subtotal Row */}
                      <tr
                        onClick={() =>
                          setActiveDrilldown({ buId: bu.buId, projectId: undefined })
                        }
                        className={`cursor-pointer font-semibold transition-colors ${
                          isBuSelected
                            ? 'bg-indigo-50/80 text-indigo-950'
                            : 'bg-slate-50/60 hover:bg-slate-100/60 text-slate-900'
                        }`}
                      >
                        <td className="py-3 px-4 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              toggleBU(bu.buId);
                            }}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-600"
                          >
                            {isBuExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: bu.color }}
                          />
                          <span className="font-bold text-slate-900">
                            {bu.code} — {bu.name}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono">{bu.taskCount}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold">
                          {formatMinutesToHours(bu.totalMinutes)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-600">
                          {formatMinutesToHours(bu.billableMinutes)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-600">
                          {formatMinutesToHours(bu.nonBillableMinutes)}
                        </td>
                        <td className="py-3 px-4 text-center font-mono">
                          <span className="inline-block px-2 py-0.5 rounded-full text-[11px] bg-slate-200/80 text-slate-800 font-bold">
                            {buBillablePercent}%
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-4 text-right font-mono font-bold text-indigo-700">
                            {formatMoney(bu.chargeBDT)}
                          </td>
                        )}
                      </tr>

                      {/* Project Rows under BU */}
                      {isBuExpanded &&
                        Object.values(bu.projects).map(proj => {
                          const projKey = `${bu.buId}_${proj.projectId}`;
                          const isProjExpanded = Boolean(expandedProjects[projKey]);
                          const projBillPercent =
                            proj.totalMinutes > 0
                              ? Math.round((proj.billableMinutes / proj.totalMinutes) * 100)
                              : 0;
                          const isProjSelected =
                            activeDrilldown?.buId === bu.buId &&
                            activeDrilldown?.projectId === proj.projectId;

                          return (
                            <React.Fragment key={projKey}>
                              <tr
                                onClick={() =>
                                  setActiveDrilldown({
                                    buId: bu.buId,
                                    projectId: proj.projectId
                                  })
                                }
                                className={`cursor-pointer transition-colors ${
                                  isProjSelected
                                    ? 'bg-indigo-50/50 text-indigo-900 font-medium'
                                    : 'hover:bg-slate-50 text-slate-800'
                                }`}
                              >
                                <td className="py-2.5 px-4 pl-10 flex items-center gap-2">
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={e => {
                                        e.stopPropagation();
                                        toggleProject(projKey);
                                      }}
                                      className="p-1 rounded-md text-slate-400 hover:text-slate-600"
                                      title="Breakdown by team member"
                                    >
                                      {isProjExpanded ? (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      ) : (
                                        <ChevronRight className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                  <span className="text-slate-700">{proj.name}</span>
                                </td>
                                <td className="py-2.5 px-4 text-center font-mono text-slate-500">
                                  {proj.taskCount}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono font-medium">
                                  {formatMinutesToHours(proj.totalMinutes)}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-emerald-600">
                                  {formatMinutesToHours(proj.billableMinutes)}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-slate-500">
                                  {formatMinutesToHours(proj.nonBillableMinutes)}
                                </td>
                                <td className="py-2.5 px-4 text-center font-mono">
                                  {projBillPercent}%
                                </td>
                                {isAdmin && (
                                  <td className="py-2.5 px-4 text-right font-mono text-slate-800">
                                    {formatMoney(proj.chargeBDT)}
                                  </td>
                                )}
                              </tr>

                              {/* Breakdown by Person (Admin team-wise feature) */}
                              {isAdmin &&
                                isProjExpanded &&
                                Object.values(proj.people).map(person => {
                                  const u = userMap[person.userId];
                                  const personPercent =
                                    person.totalMinutes > 0
                                      ? Math.round(
                                          (person.billableMinutes / person.totalMinutes) * 100
                                        )
                                      : 0;

                                  return (
                                    <tr
                                      key={person.userId}
                                      className="bg-slate-50/40 text-slate-600 italic text-[11px]"
                                    >
                                      <td className="py-1.5 px-4 pl-18 flex items-center gap-2 not-italic">
                                        <span>↳ {u ? u.name : person.userId}</span>
                                      </td>
                                      <td className="py-1.5 px-4 text-center font-mono">
                                        {person.taskCount}
                                      </td>
                                      <td className="py-1.5 px-4 text-right font-mono">
                                        {formatMinutesToHours(person.totalMinutes)}
                                      </td>
                                      <td className="py-1.5 px-4 text-right font-mono text-emerald-600">
                                        {formatMinutesToHours(person.billableMinutes)}
                                      </td>
                                      <td className="py-1.5 px-4 text-right font-mono text-slate-500">
                                        {formatMinutesToHours(person.nonBillableMinutes)}
                                      </td>
                                      <td className="py-1.5 px-4 text-center font-mono">
                                        {personPercent}%
                                      </td>
                                      <td className="py-1.5 px-4 text-right font-mono">
                                        {formatMoney(person.chargeBDT)}
                                      </td>
                                    </tr>
                                  );
                                })}
                            </React.Fragment>
                          );
                        })}
                    </React.Fragment>
                  );
                })
              )}

              {/* Grand Total Row */}
              {hierarchicalData.buNodes.length > 0 && (
                <tr className="bg-slate-900 text-white font-bold border-t-2 border-slate-900">
                  <td className="py-3 px-4 uppercase tracking-wider">
                    Grand Total
                  </td>
                  <td className="py-3 px-4 text-center font-mono">
                    {hierarchicalData.grandTasks}
                  </td>
                  <td className="py-3 px-4 text-right font-mono">
                    {formatMinutesToHours(hierarchicalData.grandTotalMin)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-400">
                    {formatMinutesToHours(hierarchicalData.grandBillableMin)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-300">
                    {formatMinutesToHours(hierarchicalData.grandNonBillableMin)}
                  </td>
                  <td className="py-3 px-4 text-center font-mono">
                    {hierarchicalData.grandTotalMin > 0
                      ? Math.round(
                          (hierarchicalData.grandBillableMin /
                            hierarchicalData.grandTotalMin) *
                            100
                        )
                      : 0}
                    %
                  </td>
                  {isAdmin && (
                    <td className="py-3 px-4 text-right font-mono text-emerald-300">
                      {formatMoney(hierarchicalData.grandCharge)}
                    </td>
                  )}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail List of Every Task in Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden print:border-none">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-800 text-sm">
              Task Details ({detailTasks.length} entries)
            </h3>
            {activeDrilldown && (
              <p className="text-xs text-indigo-600 font-medium">
                Filtered by{' '}
                {activeDrilldown.buId && `BU: ${buMap[activeDrilldown.buId]?.name || activeDrilldown.buId}`}
                {activeDrilldown.projectId &&
                  ` · Project: ${projectMap[activeDrilldown.projectId]?.name || activeDrilldown.projectId}`}
              </p>
            )}
          </div>
          <span className="text-xs text-slate-400">
            Total Detail Hours:{' '}
            <strong className="font-mono text-slate-800">
              {formatMinutesToHours(
                detailTasks.reduce((acc, t) => acc + (t.durationMinutes || 0), 0)
              )}
            </strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Person</th>
                <th className="py-3 px-4">BU & Project</th>
                <th className="py-3 px-4">Task Title</th>
                <th className="py-3 px-4">Start - End</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Billable</th>
                {isAdmin && <th className="py-3 px-4 text-right">Charge (BDT)</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {detailTasks.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="py-8 text-center text-slate-400">
                    No task entries found.
                  </td>
                </tr>
              ) : (
                detailTasks.map(t => {
                  const u = userMap[t.userId];
                  const bu = buMap[t.buId];
                  const p = t.projectId ? projectMap[t.projectId] : null;
                  const charge = calculateTaskCharge(t, rates, users, projects);
                  return (
                    <tr
                      key={t.id}
                      onClick={() => onEditTask && onEditTask(t)}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        onEditTask ? 'cursor-pointer' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono font-medium text-slate-700 whitespace-nowrap">
                        {t.date}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                        {u?.name || t.userId}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-semibold text-slate-800">
                          {bu?.code || t.buId}
                        </span>
                        <span className="text-slate-400 text-[11px] block">
                          {p ? p.name : 'General BU'}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-xs font-medium text-slate-900">
                        {t.title}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {t.startTime && t.endTime ? `${t.startTime} - ${t.endTime}` : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatMinutesToHours(t.durationMinutes)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {t.billable ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            <CheckCircle className="w-3 h-3" /> Billable
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                            <XCircle className="w-3 h-3" /> Non-Billable
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {t.billable ? formatMoney(charge) : '—'}
                        </td>
                      )}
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
