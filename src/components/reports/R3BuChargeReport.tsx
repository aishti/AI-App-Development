import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { ReportFilter, Task, User, BusinessUnit, Project } from '../../types';
import { ReportFilterBar, ReportPrintHeader } from './ReportFilterBar';
import {
  formatMinutesToHours,
  toDhakaDateString
} from '../../utils/timeUtils';
import { calculateTaskCharge, formatCurrencyBDT, getEffectiveRate } from '../../utils/rateCalculator';
import { exportToExcel, exportToCSV } from '../../utils/exportUtils';
import { ChevronDown, ChevronRight, DollarSign, Layers } from 'lucide-react';

export const R3BuChargeReport: React.FC = () => {
  const { users, businessUnits, projects, tasks, rates, currencyMode, formatMoney, exchangeRate } = useApp();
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
      billableFilter: 'billable' // Default to billable for charges
    };
  });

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

  // Scoped billable tasks
  const billableTasks = useMemo(() => {
    let list = tasks.filter(t => t.billable);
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
    return list;
  }, [tasks, filter]);

  // Hierarchical aggregation for BU -> Project -> Person
  const { buList, grandTotalHours, grandTotalCharge } = useMemo(() => {
    interface PersonItem {
      userId: string;
      hours: number;
      charge: number;
    }

    interface ProjectItem {
      projectId: string;
      name: string;
      hours: number;
      charge: number;
      people: Record<string, PersonItem>;
    }

    interface BUItem {
      buId: string;
      code: string;
      name: string;
      color: string;
      hours: number;
      charge: number;
      projects: Record<string, ProjectItem>;
    }

    const buRecord: Record<string, BUItem> = {};
    let gHours = 0;
    let gCharge = 0;

    billableTasks.forEach(task => {
      const bu = buMap[task.buId] || {
        id: task.buId,
        code: 'OTHER',
        name: 'Other',
        color: '#64748b'
      };

      if (!buRecord[bu.id]) {
        buRecord[bu.id] = {
          buId: bu.id,
          code: bu.code,
          name: bu.name,
          color: bu.color,
          hours: 0,
          charge: 0,
          projects: {}
        };
      }

      const pId = task.projectId || 'none';
      const pName = task.projectId
        ? projectMap[task.projectId]?.name || task.projectId
        : 'General BU';

      if (!buRecord[bu.id].projects[pId]) {
        buRecord[bu.id].projects[pId] = {
          projectId: pId,
          name: pName,
          hours: 0,
          charge: 0,
          people: {}
        };
      }

      if (!buRecord[bu.id].projects[pId].people[task.userId]) {
        buRecord[bu.id].projects[pId].people[task.userId] = {
          userId: task.userId,
          hours: 0,
          charge: 0
        };
      }

      const hours = (task.durationMinutes || 0) / 60;
      const charge = calculateTaskCharge(task, rates, users, projects);

      buRecord[bu.id].projects[pId].people[task.userId].hours += hours;
      buRecord[bu.id].projects[pId].people[task.userId].charge += charge;

      buRecord[bu.id].projects[pId].hours += hours;
      buRecord[bu.id].projects[pId].charge += charge;

      buRecord[bu.id].hours += hours;
      buRecord[bu.id].charge += charge;

      gHours += hours;
      gCharge += charge;
    });

    return {
      buList: Object.values(buRecord),
      grandTotalHours: gHours,
      grandTotalCharge: gCharge
    };
  }, [billableTasks, buMap, projectMap, rates, users, projects]);

  const toggleBU = (buId: string) => {
    setExpandedBUs(prev => ({ ...prev, [buId]: !prev[buId] }));
  };

  const toggleProject = (key: string) => {
    setExpandedProjects(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Export handlers
  const handleExportExcel = () => {
    const rows: Record<string, any>[] = [];
    buList.forEach(bu => {
      Object.values(bu.projects).forEach(proj => {
        Object.values(proj.people).forEach(person => {
          const u = userMap[person.userId];
          rows.push({
            BusinessUnitCode: bu.code,
            BusinessUnitName: bu.name,
            Project: proj.name,
            TeamMember: u?.name || person.userId,
            BillableHours: person.hours.toFixed(2),
            ChargeBDT: person.charge.toFixed(2)
          });
        });
      });
    });
    exportToExcel(rows, `R3_BU_Charge_Report_${todayStr}`);
  };

  const handleExportCSV = () => {
    const rows: Record<string, any>[] = [];
    buList.forEach(bu => {
      Object.values(bu.projects).forEach(proj => {
        Object.values(proj.people).forEach(person => {
          const u = userMap[person.userId];
          rows.push({
            BusinessUnitCode: bu.code,
            BusinessUnitName: bu.name,
            Project: proj.name,
            TeamMember: u?.name || person.userId,
            BillableHours: person.hours.toFixed(2),
            ChargeBDT: person.charge.toFixed(2)
          });
        });
      });
    });
    exportToCSV(rows, `R3_BU_Charge_Report_${todayStr}`);
  };

  return (
    <div className="space-y-6">
      <ReportPrintHeader title="R3. BU Charge Report" filter={filter} />

      <ReportFilterBar
        filter={filter}
        onChange={setFilter}
        onExportExcel={handleExportExcel}
        onExportCSV={handleExportCSV}
        reportTitle="R3. BU Charge Report"
      />

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
            Total Billable Hours
          </span>
          <span className="text-2xl font-bold font-mono text-slate-900 mt-1 block">
            {grandTotalHours.toFixed(2)} hrs
          </span>
          <span className="text-xs text-slate-400">
            {billableTasks.length} billable task entries
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider block">
            Total Charge to BUs
          </span>
          <span className="text-2xl font-bold font-mono text-indigo-700 mt-1 block">
            {formatMoney(grandTotalCharge)}
          </span>
          <span className="text-xs text-slate-400 font-medium">
            Active Currency: {currencyMode === 'USD' ? `USD ($) · 1 USD = ${exchangeRate} BDT` : 'BDT (৳)'}
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wider block">
            Blended Average Rate
          </span>
          <span className="text-2xl font-bold font-mono text-emerald-600 mt-1 block">
            {grandTotalHours > 0
              ? formatMoney(grandTotalCharge / grandTotalHours)
              : (currencyMode === 'USD' ? '$0.00' : '৳0.00')}
            /hr
          </span>
          <span className="text-xs text-slate-400">
            Weighted across project & designation rates
          </span>
        </div>
      </div>

      {/* Main Charge Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden print:border-none">
        <div className="p-4 bg-slate-50 border-b border-slate-200">
          <h3 className="font-bold text-slate-800 text-sm">
            Business Unit Invoicing & Charge Summary
          </h3>
          <p className="text-xs text-slate-500">
            Charge to a BU = Billable Hours × Rate effective on task date. Expand to drilldown by project and team member.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Business Unit / Project / Member</th>
                <th className="py-3 px-4 text-right">Billable Hours</th>
                <th className="py-3 px-4 text-right">Avg Effective Rate</th>
                <th className="py-3 px-4 text-right">Charge Amount ({currencyMode === 'USD' ? '$ USD' : '৳ BDT'})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {buList.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    No billable hours logged in this date range.
                  </td>
                </tr>
              ) : (
                buList.map(bu => {
                  const isBuExpanded = expandedBUs[bu.buId] !== false;
                  const buAvgRate = bu.hours > 0 ? bu.charge / bu.hours : 0;

                  return (
                    <React.Fragment key={bu.buId}>
                      {/* BU Header Row */}
                      <tr className="bg-slate-50/70 hover:bg-slate-100/70 font-semibold text-slate-900 transition-colors">
                        <td className="py-3 px-4 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleBU(bu.buId)}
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
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                          {bu.hours.toFixed(2)} hrs
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-600">
                          {formatMoney(buAvgRate)}/hr
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-indigo-700 text-sm">
                          {formatMoney(bu.charge)}
                        </td>
                      </tr>

                      {/* Projects under BU */}
                      {isBuExpanded &&
                        Object.values(bu.projects).map(proj => {
                          const projKey = `${bu.buId}_${proj.projectId}`;
                          const isProjExpanded = Boolean(expandedProjects[projKey]);
                          const projAvgRate = proj.hours > 0 ? proj.charge / proj.hours : 0;

                          return (
                            <React.Fragment key={projKey}>
                              <tr className="hover:bg-slate-50 text-slate-800 transition-colors">
                                <td className="py-2.5 px-4 pl-10 flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => toggleProject(projKey)}
                                    className="p-1 rounded-md text-slate-400 hover:text-slate-600"
                                  >
                                    {isProjExpanded ? (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <span className="font-medium text-slate-800">
                                    {proj.name}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-slate-700 font-medium">
                                  {proj.hours.toFixed(2)} hrs
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-slate-500">
                                  {formatMoney(projAvgRate)}/hr
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-800">
                                  {formatMoney(proj.charge)}
                                </td>
                              </tr>

                              {/* Person drilldown under project */}
                              {isProjExpanded &&
                                Object.values(proj.people).map(person => {
                                  const u = userMap[person.userId];
                                  const personAvgRate =
                                    person.hours > 0 ? person.charge / person.hours : 0;

                                  return (
                                    <tr
                                      key={person.userId}
                                      className="bg-slate-50/40 text-slate-600 text-[11px]"
                                    >
                                      <td className="py-1.5 px-4 pl-18 flex items-center gap-2">
                                        <span>↳ {u ? u.name : person.userId}</span>
                                      </td>
                                      <td className="py-1.5 px-4 text-right font-mono">
                                        {person.hours.toFixed(2)} hrs
                                      </td>
                                      <td className="py-1.5 px-4 text-right font-mono text-slate-400">
                                        {formatMoney(personAvgRate)}/hr
                                      </td>
                                      <td className="py-1.5 px-4 text-right font-mono">
                                        {formatMoney(person.charge)}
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

              {/* Grand Total */}
              {buList.length > 0 && (
                <tr className="bg-slate-900 text-white font-bold border-t-2 border-slate-900">
                  <td className="py-3 px-4 uppercase tracking-wider">Grand Total</td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-400">
                    {grandTotalHours.toFixed(2)} hrs
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-300">
                    {grandTotalHours > 0
                      ? formatMoney(grandTotalCharge / grandTotalHours)
                      : (currencyMode === 'USD' ? '$0.00' : '৳0.00')}
                    /hr
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-300 text-sm">
                    {formatMoney(grandTotalCharge)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
