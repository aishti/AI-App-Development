import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Project, ProjectStatus, BusinessUnit, User } from '../../types';
import {
  isProjectOverdue,
  calculateProjectLoggedMinutes,
  calculateBudgetUsage
} from '../../utils/projectUtils';
import {
  formatMinutesToHours,
  toDhakaDateString
} from '../../utils/timeUtils';
import { exportToExcel, exportToCSV } from '../../utils/exportUtils';
import { getEffectiveRate } from '../../utils/rateCalculator';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import {
  Download,
  Printer,
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  XCircle,
  HelpCircle,
  TrendingUp,
  FolderKanban,
  Filter,
  Users as UsersIcon,
  ChevronDown,
  ChevronRight
} from 'lucide-react';

interface R5Props {
  onSelectProject?: (project: Project) => void;
}

export const R5ProjectDashboard: React.FC<R5Props> = ({ onSelectProject }) => {
  const { projects, businessUnits, users, tasks, rates, currencyMode, formatMoney, exchangeRate } = useApp();
  const todayStr = toDhakaDateString();

  const [expandedProjId, setExpandedProjId] = useState<string | null>(null);

  // Filters
  const [filterBuId, setFilterBuId] = useState<string>('all');
  const [filterOwnerId, setFilterOwnerId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [includeInactive, setIncludeInactive] = useState<boolean>(false);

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

  // Status Colors & Badges
  const statusMeta: Record<
    ProjectStatus,
    { color: string; bg: string; text: string; icon: any }
  > = {
    'In Progress': {
      color: '#3b82f6', // blue
      bg: 'bg-blue-50 border-blue-200',
      text: 'text-blue-700',
      icon: Clock
    },
    'Not Started': {
      color: '#64748b', // slate
      bg: 'bg-slate-100 border-slate-200',
      text: 'text-slate-700',
      icon: HelpCircle
    },
    'On Hold': {
      color: '#f59e0b', // amber
      bg: 'bg-amber-50 border-amber-200',
      text: 'text-amber-800',
      icon: PauseCircle
    },
    Completed: {
      color: '#10b981', // emerald
      bg: 'bg-emerald-50 border-emerald-200',
      text: 'text-emerald-700',
      icon: CheckCircle2
    },
    Cancelled: {
      color: '#ef4444', // red
      bg: 'bg-rose-50 border-rose-200',
      text: 'text-rose-700',
      icon: XCircle
    }
  };

  // Filtered projects
  const filteredProjects = useMemo(() => {
    return projects.filter(p => {
      if (!includeInactive && !p.active) return false;
      if (filterBuId !== 'all' && p.buId !== filterBuId) return false;
      if (filterOwnerId !== 'all' && p.ownerUserId !== filterOwnerId) return false;
      if (filterStatus !== 'all' && p.status !== filterStatus) return false;
      return true;
    });
  }, [projects, includeInactive, filterBuId, filterOwnerId, filterStatus]);

  // Overall status counts & percentages
  const statusCounts = useMemo(() => {
    const allStatuses: ProjectStatus[] = [
      'In Progress',
      'Not Started',
      'On Hold',
      'Completed',
      'Cancelled'
    ];
    const total = filteredProjects.length;

    const counts: Record<ProjectStatus, { count: number; percent: number }> = {
      'In Progress': { count: 0, percent: 0 },
      'Not Started': { count: 0, percent: 0 },
      'On Hold': { count: 0, percent: 0 },
      Completed: { count: 0, percent: 0 },
      Cancelled: { count: 0, percent: 0 }
    };

    filteredProjects.forEach(p => {
      if (counts[p.status]) {
        counts[p.status].count += 1;
      }
    });

    allStatuses.forEach(st => {
      counts[st].percent = total > 0 ? Math.round((counts[st].count / total) * 100) : 0;
    });

    return { counts, total };
  }, [filteredProjects]);

  // Donut chart dataset
  const donutData = useMemo(() => {
    return (
      [
        'In Progress',
        'Not Started',
        'On Hold',
        'Completed',
        'Cancelled'
      ] as ProjectStatus[]
    )
      .map(st => ({
        name: st,
        value: statusCounts.counts[st].count,
        color: statusMeta[st].color
      }))
      .filter(item => item.value > 0);
  }, [statusCounts]);

  // BU x Status Matrix Breakdown
  const buStatusMatrix = useMemo(() => {
    const statuses: ProjectStatus[] = [
      'In Progress',
      'Not Started',
      'On Hold',
      'Completed',
      'Cancelled'
    ];

    const activeBUs = businessUnits.filter(
      bu => bu.active || filteredProjects.some(p => p.buId === bu.id)
    );

    const rows = activeBUs.map(bu => {
      const buProjects = filteredProjects.filter(p => p.buId === bu.id);
      const totalInBu = buProjects.length;

      const countsByStatus: Record<ProjectStatus, { count: number; percent: number }> = {
        'In Progress': { count: 0, percent: 0 },
        'Not Started': { count: 0, percent: 0 },
        'On Hold': { count: 0, percent: 0 },
        Completed: { count: 0, percent: 0 },
        Cancelled: { count: 0, percent: 0 }
      };

      buProjects.forEach(p => {
        if (countsByStatus[p.status]) countsByStatus[p.status].count += 1;
      });

      statuses.forEach(st => {
        countsByStatus[st].percent =
          totalInBu > 0 ? Math.round((countsByStatus[st].count / totalInBu) * 100) : 0;
      });

      return {
        bu,
        totalInBu,
        countsByStatus
      };
    });

    return { rows, statuses };
  }, [businessUnits, filteredProjects]);

  // Overdue count
  const overdueCount = useMemo(() => {
    return filteredProjects.filter(p => isProjectOverdue(p, todayStr)).length;
  }, [filteredProjects, todayStr]);

  // Export handlers
  const handleExportExcel = () => {
    const data = filteredProjects.map(p => {
      const loggedMins = calculateProjectLoggedMinutes(p.id, tasks);
      const { loggedHours, budgetHours, percentageUsed } = calculateBudgetUsage(
        loggedMins,
        p.budgetHours
      );
      const overdue = isProjectOverdue(p, todayStr);

      return {
        ProjectCode: p.code,
        ProjectName: p.name,
        BusinessUnit: buMap[p.buId]?.name || p.buId,
        Owner: userMap[p.ownerUserId]?.name || p.ownerUserId,
        Status: p.status,
        PercentComplete: `${p.percentComplete}%`,
        StartDate: p.startDate,
        TargetEndDate: p.targetEndDate,
        ActualEndDate: p.actualEndDate || '',
        HoursLogged: loggedHours.toFixed(1),
        BudgetHours: budgetHours || 'N/A',
        BudgetUsedPercent: `${percentageUsed}%`,
        IsOverdue: overdue ? 'Yes' : 'No',
        Active: p.active ? 'Yes' : 'No'
      };
    });
    exportToExcel(data, `R5_Project_Status_${todayStr}`);
  };

  const handleExportCSV = () => {
    const data = filteredProjects.map(p => {
      const loggedMins = calculateProjectLoggedMinutes(p.id, tasks);
      const { loggedHours, budgetHours, percentageUsed } = calculateBudgetUsage(
        loggedMins,
        p.budgetHours
      );
      const overdue = isProjectOverdue(p, todayStr);

      // Calculate total estimated resource budget cost
      let estimatedCost = 0;
      if (p.resources && p.resources.length > 0) {
        p.resources.forEach(res => {
          const u = userMap[res.userId];
          const effRate = getEffectiveRate(
            todayStr,
            p.id,
            rates,
            res.designation || u?.designation,
            res.userId,
            p
          ).amountPerHour;
          estimatedCost += res.budgetHours * effRate;
        });
      }

      // Determine project health status
      let healthStatus = 'On Track';
      if (p.status === 'Completed') {
        healthStatus = 'Completed';
      } else if (p.status === 'Cancelled') {
        healthStatus = 'Cancelled';
      } else if (overdue) {
        healthStatus = 'At Risk (Overdue)';
      } else if (percentageUsed > 100) {
        healthStatus = 'Budget Overrun';
      } else if (percentageUsed > 80) {
        healthStatus = 'Budget Alert';
      } else if (p.status === 'On Hold') {
        healthStatus = 'On Hold';
      }

      return {
        'Project Code': p.code,
        'Project Name': p.name,
        'Business Unit': buMap[p.buId]?.name || p.buId,
        'BU Code': buMap[p.buId]?.code || '',
        'Owner': userMap[p.ownerUserId]?.name || p.ownerUserId,
        'Status': p.status,
        'Health Status': healthStatus,
        'Percent Complete': `${p.percentComplete}%`,
        'Start Date': p.startDate,
        'Target End Date': p.targetEndDate,
        'Actual End Date': p.actualEndDate || '',
        'Is Overdue': overdue ? 'Yes' : 'No',
        'Budget Hours': budgetHours ?? 'N/A',
        'Hours Logged': loggedHours.toFixed(1),
        'Remaining Budget Hours': budgetHours ? (budgetHours - loggedHours).toFixed(1) : 'N/A',
        'Budget Used %': `${percentageUsed}%`,
        'Resources Allocated': p.resources?.length || 0,
        [`Estimated Budget Cost (${currencyMode})`]: formatMoney(estimatedCost),
        'Active': p.active ? 'Yes' : 'No'
      };
    });
    exportToCSV(data, `Project_Health_and_Budget_Report_${todayStr}`);
  };

  return (
    <div className="space-y-6">
      {/* Print header */}
      <div className="hidden print:block mb-6 border-b-2 border-slate-900 pb-4">
        <h1 className="text-2xl font-bold text-slate-900">
          R5. Project Status Dashboard
        </h1>
        <p className="text-sm text-slate-600">
          Team Timesheet & Project Portal · Generated: {todayStr}
        </p>
      </div>

      {/* Filter and Export Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Business Unit
            </label>
            <select
              value={filterBuId}
              onChange={e => setFilterBuId(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="all">All BUs</option>
              {businessUnits.map(bu => (
                <option key={bu.id} value={bu.id}>
                  {bu.code} - {bu.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Owner
            </label>
            <select
              value={filterOwnerId}
              onChange={e => setFilterOwnerId(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="all">All Owners</option>
              {users.map(u => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Status
            </label>
            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="all">All Statuses</option>
              <option value="In Progress">In Progress</option>
              <option value="Not Started">Not Started</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div className="flex items-center gap-2 pt-5">
            <input
              type="checkbox"
              id="incInactive"
              checked={includeInactive}
              onChange={e => setIncludeInactive(e.target.checked)}
              className="w-4 h-4 text-indigo-600 rounded-md border-slate-300"
            />
            <label htmlFor="incInactive" className="text-xs text-slate-700 cursor-pointer">
              Include Inactive Projects
            </label>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCSV}
            aria-label="Export to CSV"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export to CSV</span>
          </button>
          <button
            onClick={handleExportExcel}
            aria-label="Export to Excel"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            onClick={() => window.print()}
            aria-label="Print Report"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Status KPI Cards (Prompt: "Cards: number of projects in each status and its percentage of all projects (for example 'In Progress: 6 · 40%'), plus total projects.") */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            Total Projects
          </span>
          <span className="text-2xl font-bold font-mono text-slate-900 mt-1 block">
            {statusCounts.total}
          </span>
          {overdueCount > 0 && (
            <span className="text-[11px] font-semibold text-rose-600 flex items-center gap-1 mt-0.5">
              <AlertTriangle className="w-3 h-3" />
              {overdueCount} Overdue
            </span>
          )}
        </div>

        <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-200 shadow-2xs">
          <span className="text-xs font-semibold text-blue-700 uppercase tracking-wider block">
            In Progress
          </span>
          <span className="text-2xl font-bold font-mono text-blue-900 mt-1 block">
            {statusCounts.counts['In Progress'].count}
          </span>
          <span className="text-xs text-blue-600">
            {statusCounts.counts['In Progress'].percent}% of total
          </span>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider block">
            Not Started
          </span>
          <span className="text-2xl font-bold font-mono text-slate-800 mt-1 block">
            {statusCounts.counts['Not Started'].count}
          </span>
          <span className="text-xs text-slate-500">
            {statusCounts.counts['Not Started'].percent}% of total
          </span>
        </div>

        <div className="p-4 bg-amber-50/50 rounded-2xl border border-amber-200 shadow-2xs">
          <span className="text-xs font-semibold text-amber-800 uppercase tracking-wider block">
            On Hold
          </span>
          <span className="text-2xl font-bold font-mono text-amber-950 mt-1 block">
            {statusCounts.counts['On Hold'].count}
          </span>
          <span className="text-xs text-amber-700">
            {statusCounts.counts['On Hold'].percent}% of total
          </span>
        </div>

        <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-200 shadow-2xs">
          <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wider block">
            Completed
          </span>
          <span className="text-2xl font-bold font-mono text-emerald-900 mt-1 block">
            {statusCounts.counts['Completed'].count}
          </span>
          <span className="text-xs text-emerald-600">
            {statusCounts.counts['Completed'].percent}% of total
          </span>
        </div>

        <div className="p-4 bg-rose-50/50 rounded-2xl border border-rose-200 shadow-2xs">
          <span className="text-xs font-semibold text-rose-700 uppercase tracking-wider block">
            Cancelled
          </span>
          <span className="text-2xl font-bold font-mono text-rose-900 mt-1 block">
            {statusCounts.counts['Cancelled'].count}
          </span>
          <span className="text-xs text-rose-600">
            {statusCounts.counts['Cancelled'].percent}% of total
          </span>
        </div>
      </div>

      {/* Donut Chart & Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 lg:col-span-1 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Projects by Lifecycle Status
            </h3>
            <p className="text-xs text-slate-500">
              Breakdown of {filteredProjects.length} projects
            </p>
          </div>

          <div className="h-56 w-full flex items-center justify-center my-2">
            {donutData.length === 0 ? (
              <div className="text-xs text-slate-400">No project data</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {donutData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any, name: any) => [`${val} projects`, name]}
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      borderRadius: '0.75rem',
                      color: '#fff',
                      fontSize: '12px'
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '11px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="text-xs text-slate-400 text-center">
            {overdueCount > 0 ? (
              <span className="text-rose-600 font-semibold">
                ⚠️ {overdueCount} project(s) past target delivery date
              </span>
            ) : (
              <span className="text-emerald-600 font-medium">
                ✓ All active deliverables on schedule
              </span>
            )}
          </div>
        </div>

        {/* BU x Status Breakdown Table (Prompt requirement: "A breakdown table: BU × status with counts and percentages.") */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 lg:col-span-2 overflow-hidden flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Business Unit × Status Matrix
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              Project distribution across business units with status percentages
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">Business Unit</th>
                  <th className="py-2.5 px-2 text-center">In Progress</th>
                  <th className="py-2.5 px-2 text-center">Not Started</th>
                  <th className="py-2.5 px-2 text-center">On Hold</th>
                  <th className="py-2.5 px-2 text-center">Completed</th>
                  <th className="py-2.5 px-2 text-center">Cancelled</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {buStatusMatrix.rows.map(r => (
                  <tr key={r.bu.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-sans font-semibold text-slate-800">
                      {r.bu.code}
                    </td>
                    <td className="py-2.5 px-2 text-center text-blue-700 font-bold">
                      {r.countsByStatus['In Progress'].count} ({r.countsByStatus['In Progress'].percent}%)
                    </td>
                    <td className="py-2.5 px-2 text-center text-slate-600">
                      {r.countsByStatus['Not Started'].count}
                    </td>
                    <td className="py-2.5 px-2 text-center text-amber-700 font-medium">
                      {r.countsByStatus['On Hold'].count}
                    </td>
                    <td className="py-2.5 px-2 text-center text-emerald-700 font-bold">
                      {r.countsByStatus['Completed'].count}
                    </td>
                    <td className="py-2.5 px-2 text-center text-rose-600">
                      {r.countsByStatus['Cancelled'].count}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                      {r.totalInBu}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Main Project Status Table (Prompt: "Project table: project, BU, owner, status, % complete (progress bar), start date, target end date, hours logged, budget hours, budget used % (hours logged ÷ budget hours), and an 'Overdue' flag when the target end date has passed and the status is not Completed or Cancelled.") */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden print:border-none">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-800 text-sm">
              All Projects Status & Budget Tracking
            </h3>
            <p className="text-xs text-slate-500">
              Detailed breakdown of schedule, progress, hours, budget consumption and alerts.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 hidden sm:inline">
              Showing {filteredProjects.length} projects
            </span>
            <button
              onClick={handleExportCSV}
              aria-label="Export to CSV"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-white hover:bg-emerald-50 border border-emerald-200 rounded-lg transition-colors shadow-2xs"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export to CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/90 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Project & Code</th>
                <th className="py-3 px-4">BU</th>
                <th className="py-3 px-4">Owner</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 min-w-[140px]">% Complete</th>
                <th className="py-3 px-4">Target End</th>
                <th className="py-3 px-4 text-right">Hours Logged</th>
                <th className="py-3 px-4 text-right">Budget</th>
                <th className="py-3 px-4 text-right">Budget Used</th>
                <th className="py-3 px-4 text-center">Resources</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    No projects found for current filter.
                  </td>
                </tr>
              ) : (
                filteredProjects.map(p => {
                  const bu = buMap[p.buId];
                  const owner = userMap[p.ownerUserId];
                  const loggedMins = calculateProjectLoggedMinutes(p.id, tasks);
                  const { loggedHours, budgetHours, percentageUsed } = calculateBudgetUsage(
                    loggedMins,
                    p.budgetHours
                  );
                  const isOverdue = isProjectOverdue(p, todayStr);
                  const meta = statusMeta[p.status];
                  const resCount = p.resources?.length || 0;
                  const isExpanded = expandedProjId === p.id;

                  return (
                    <React.Fragment key={p.id}>
                      <tr
                        onClick={() => onSelectProject && onSelectProject(p)}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          onSelectProject ? 'cursor-pointer' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{p.name}</span>
                            {isOverdue && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 animate-pulse border border-rose-200">
                                <AlertTriangle className="w-3 h-3" />
                                OVERDUE
                              </span>
                            )}
                            {!p.active && (
                              <span className="text-[10px] font-medium text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-sm">
                                Inactive
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">{p.code}</div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-semibold text-slate-800">
                            {bu ? bu.code : p.buId}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap font-medium text-slate-700">
                          {owner ? owner.name : 'Unassigned'}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${meta.bg} ${meta.text}`}
                          >
                            <meta.icon className="w-3 h-3" />
                            {p.status}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  p.status === 'Completed'
                                    ? 'bg-emerald-500'
                                    : isOverdue
                                    ? 'bg-rose-500'
                                    : 'bg-indigo-600'
                                }`}
                                style={{ width: `${p.percentComplete}%` }}
                              />
                            </div>
                            <span className="font-mono font-bold text-slate-700 text-[11px] shrink-0">
                              {p.percentComplete}%
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap font-mono text-slate-600">
                          {p.targetEndDate}
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {loggedHours.toFixed(1)}h
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono text-slate-600 whitespace-nowrap">
                          {p.budgetHours ? `${p.budgetHours}h` : '—'}
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono whitespace-nowrap">
                          {p.budgetHours ? (
                            <span
                              className={`font-bold ${
                                percentageUsed > 100
                                  ? 'text-rose-600'
                                  : percentageUsed > 80
                                  ? 'text-amber-600'
                                  : 'text-emerald-600'
                              }`}
                            >
                              {percentageUsed}%
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          {resCount > 0 ? (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                setExpandedProjId(isExpanded ? null : p.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-100 transition-colors"
                            >
                              <UsersIcon className="w-3 h-3" />
                              <span>{resCount}</span>
                              {isExpanded ? (
                                <ChevronDown className="w-3 h-3" />
                              ) : (
                                <ChevronRight className="w-3 h-3" />
                              )}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>

                      {/* Expandable Project Resources Breakdown */}
                      {isExpanded && p.resources && p.resources.length > 0 && (
                        <tr className="bg-slate-50/70 border-b border-indigo-100/50">
                          <td colSpan={10} className="p-4 pl-10">
                            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-3">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                                  <UsersIcon className="w-3.5 h-3.5 text-indigo-600" />
                                  <span>Allocated Resources & Hourly Costing for {p.name}</span>
                                </span>
                                <span className="text-xs font-mono text-slate-500">
                                  Currency View: <strong className="text-indigo-700">{currencyMode}</strong> (1 USD = {exchangeRate} BDT)
                                </span>
                              </div>

                              <table className="w-full text-xs text-left">
                                <thead className="bg-slate-50 text-slate-500 font-semibold uppercase text-[10px]">
                                  <tr>
                                    <th className="py-2 px-3">Team Member</th>
                                    <th className="py-2 px-3">Designation</th>
                                    <th className="py-2 px-3 text-right">Budget Hours</th>
                                    <th className="py-2 px-3 text-right">Billing Rate / hr</th>
                                    <th className="py-2 px-3 text-right">Estimated Cost</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 font-mono">
                                  {p.resources.map((res, rIdx) => {
                                    const u = userMap[res.userId];
                                    const effRate = getEffectiveRate(
                                      todayStr,
                                      p.id,
                                      rates,
                                      res.designation || u?.designation,
                                      res.userId,
                                      p
                                    ).amountPerHour;
                                    const estCostBDT = res.budgetHours * effRate;

                                    return (
                                      <tr key={rIdx} className="hover:bg-slate-50/50">
                                        <td className="py-2 px-3 font-sans font-semibold text-slate-800 flex items-center gap-2">
                                          <img
                                            src={u?.avatar || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100'}
                                            alt={u?.name || res.userId}
                                            className="w-5 h-5 rounded-full object-cover"
                                          />
                                          <span>{u ? u.name : res.userId}</span>
                                        </td>
                                        <td className="py-2 px-3 font-sans text-slate-600">
                                          {res.designation || u?.designation || 'Specialist'}
                                        </td>
                                        <td className="py-2 px-3 text-right font-bold text-slate-900">
                                          {res.budgetHours}h
                                        </td>
                                        <td className="py-2 px-3 text-right font-bold text-indigo-700">
                                          {formatMoney(effRate)}/hr
                                          {res.ratePerHour ? (
                                            <span className="text-[10px] text-emerald-600 font-semibold ml-1">(custom)</span>
                                          ) : (
                                            <span className="text-[10px] text-slate-400 ml-1">(default)</span>
                                          )}
                                        </td>
                                        <td className="py-2 px-3 text-right font-bold text-slate-900">
                                          {formatMoney(estCostBDT)}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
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
