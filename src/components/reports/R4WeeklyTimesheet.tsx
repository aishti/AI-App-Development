import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Task, User, Holiday } from '../../types';
import {
  formatMinutesToHours,
  toDhakaDateString,
  getWorkWeekDays,
  isWeekendFriday,
  isHoliday,
  getDayScheduleType,
  getExpectedHoursForDate,
  calculateMissingDaysInMonth
} from '../../utils/timeUtils';
import { exportToExcel, exportToCSV } from '../../utils/exportUtils';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  Calendar,
  AlertCircle,
  X,
  CheckCircle2,
  Clock
} from 'lucide-react';

interface R4Props {
  forSelfOnly?: boolean;
}

export const R4WeeklyTimesheet: React.FC<R4Props> = ({ forSelfOnly = false }) => {
  const { currentUser, users, tasks, holidays, workSchedule, canManage } = useApp();
  const isAdmin = canManage;
  const todayStr = toDhakaDateString();

  const [anchorDate, setAnchorDate] = useState<string>(todayStr);

  // Cell modal
  const [activeCellTasks, setActiveCellTasks] = useState<{
    userName: string;
    dateStr: string;
    dayName: string;
    tasks: Task[];
  } | null>(null);

  // Compute 7-day week using dynamic workSchedule
  const weekDays = useMemo(() => {
    return getWorkWeekDays(anchorDate, workSchedule);
  }, [anchorDate, workSchedule]);

  const startDateStr = weekDays[0].dateStr;
  const endDateStr = weekDays[6].dateStr;

  // Month & Year of the anchor date for missing days calculation
  const anchorYear = useMemo(() => parseInt(anchorDate.split('-')[0], 10), [anchorDate]);
  const anchorMonth = useMemo(() => parseInt(anchorDate.split('-')[1], 10), [anchorDate]);

  // Team members to show: members see only self, admins see all (unless forSelfOnly is set)
  const visibleUsers = useMemo(() => {
    if (forSelfOnly || !isAdmin) {
      return users.filter(u => u.id === currentUser.id);
    }
    return users.filter(u => u.active || tasks.some(t => t.userId === u.id));
  }, [forSelfOnly, isAdmin, users, currentUser.id, tasks]);

  // Navigate week
  const handlePrevWeek = () => {
    const parts = anchorDate.split('-').map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    const prev = new Date(d.getTime() - 7 * 24 * 60 * 60 * 1000);
    setAnchorDate(prev.toISOString().split('T')[0]);
  };

  const handleNextWeek = () => {
    const parts = anchorDate.split('-').map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    const next = new Date(d.getTime() + 7 * 24 * 60 * 60 * 1000);
    setAnchorDate(next.toISOString().split('T')[0]);
  };

  const handleThisWeek = () => {
    setAnchorDate(todayStr);
  };

  // Lookup map: tasksByDateAndUser[userId][dateStr] = Task[]
  const tasksByUserAndDate = useMemo(() => {
    const map: Record<string, Record<string, Task[]>> = {};
    tasks.forEach(t => {
      if (!map[t.userId]) map[t.userId] = {};
      if (!map[t.userId][t.date]) map[t.userId][t.date] = [];
      map[t.userId][t.date].push(t);
    });
    return map;
  }, [tasks]);

  // Calculate missing days in the selected month per visible user
  const missingDaysPerUser = useMemo(() => {
    const map: Record<string, { count: number; missingDates: string[] }> = {};
    visibleUsers.forEach(u => {
      const uTasks = tasks.filter(t => t.userId === u.id);
      map[u.id] = calculateMissingDaysInMonth(
        anchorYear,
        anchorMonth,
        uTasks,
        holidays,
        workSchedule,
        todayStr
      );
    });
    return map;
  }, [visibleUsers, tasks, anchorYear, anchorMonth, holidays, workSchedule, todayStr]);

  // Cell status evaluator respecting dynamic work schedule (e.g. 4h for Thursday half office, 8h for full day)
  const getCellStatus = (dateStr: string, minutesLogged: number) => {
    const holiday = isHoliday(dateStr, holidays);
    const scheduleType = getDayScheduleType(dateStr, workSchedule);
    const expectedHours = getExpectedHoursForDate(dateStr, workSchedule);
    const expectedMinutes = expectedHours * 60;

    if (scheduleType === 'non_working' || holiday) {
      return {
        type: 'grey',
        label: scheduleType === 'non_working' ? 'Weekend / Off' : holiday ? `Holiday: ${holiday.name}` : '',
        bgClass: 'bg-slate-100 text-slate-500'
      };
    }

    // Working day in the future (after today)
    if (dateStr > todayStr && minutesLogged === 0) {
      return {
        type: 'future',
        label: 'Upcoming',
        bgClass: 'bg-slate-50 text-slate-400'
      };
    }

    // Working day with 0 hours logged
    if (minutesLogged === 0) {
      return {
        type: 'red',
        label: `Missing (0/${expectedHours}h)`,
        bgClass: 'bg-rose-100 text-rose-800 font-bold border border-rose-200'
      };
    }

    // Working day with less than expected hours
    if (minutesLogged < expectedMinutes) {
      return {
        type: 'amber',
        label: `Incomplete (<${expectedHours}h)`,
        bgClass: 'bg-amber-100 text-amber-900 font-bold border border-amber-200'
      };
    }

    // Standard >= expected hours
    return {
      type: 'green',
      label: `Complete (${expectedHours}h+)`,
      bgClass: 'bg-emerald-50 text-emerald-800 font-bold border border-emerald-100'
    };
  };

  const handleCellClick = (user: User, dateStr: string, dayName: string) => {
    const dayTasks = tasksByUserAndDate[user.id]?.[dateStr] || [];
    setActiveCellTasks({
      userName: user.name,
      dateStr,
      dayName,
      tasks: dayTasks
    });
  };

  // Export handlers
  const handleExportExcel = () => {
    const rows = visibleUsers.map(u => {
      const row: Record<string, any> = {
        TeamMember: u.name,
        Email: u.email
      };
      let weekTotal = 0;
      weekDays.forEach(d => {
        const dayTasks = tasksByUserAndDate[u.id]?.[d.dateStr] || [];
        const mins = dayTasks.reduce((sum, t) => sum + (t.durationMinutes || 0), 0);
        weekTotal += mins;
        row[`${d.dayShort}_${d.dateStr}`] = (mins / 60).toFixed(2);
      });
      row['WeekTotalHours'] = (weekTotal / 60).toFixed(2);
      row['MonthMissingDays'] = missingDaysPerUser[u.id]?.count || 0;
      return row;
    });
    exportToExcel(rows, `R4_Weekly_Timesheet_${startDateStr}_to_${endDateStr}`);
  };

  const handleExportCSV = () => {
    const rows = visibleUsers.map(u => {
      const row: Record<string, any> = {
        TeamMember: u.name,
        Email: u.email
      };
      let weekTotal = 0;
      weekDays.forEach(d => {
        const dayTasks = tasksByUserAndDate[u.id]?.[d.dateStr] || [];
        const mins = dayTasks.reduce((sum, t) => sum + (t.durationMinutes || 0), 0);
        weekTotal += mins;
        row[`${d.dayShort}_${d.dateStr}`] = (mins / 60).toFixed(2);
      });
      row['WeekTotalHours'] = (weekTotal / 60).toFixed(2);
      row['MonthMissingDays'] = missingDaysPerUser[u.id]?.count || 0;
      return row;
    });
    exportToCSV(rows, `R4_Weekly_Timesheet_${startDateStr}_to_${endDateStr}`);
  };

  return (
    <div className="space-y-6">
      {/* Print header */}
      <div className="hidden print:block mb-6 border-b-2 border-slate-900 pb-4">
        <h1 className="text-2xl font-bold text-slate-900">R4. Weekly Timesheet</h1>
        <p className="text-sm text-slate-600">
          Week: {startDateStr} (Saturday) to {endDateStr} (Friday) · Timezone: Asia/Dhaka
        </p>
      </div>

      {/* Week Navigator & Export bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              onClick={handlePrevWeek}
              aria-label="Previous week"
              className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:shadow-xs transition-all"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={handleThisWeek}
              className="px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-white hover:shadow-xs rounded-lg transition-all"
            >
              This Week
            </button>
            <button
              onClick={handleNextWeek}
              aria-label="Next week"
              className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:shadow-xs transition-all"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div>
            <h2 className="text-base font-bold text-slate-800">
              Week of {startDateStr} – {endDateStr}
            </h2>
            <p className="text-xs text-slate-500">
              Saturday to Friday · Weekend: Friday
            </p>
          </div>
        </div>

        {/* Legend & Export */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-rose-200 border border-rose-300" />
              <span className="text-slate-600">0h (Missing)</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-amber-200 border border-amber-300" />
              <span className="text-slate-600">&lt; Expected (Half {workSchedule?.defaultHalfDayHours ?? 4}h / Full {workSchedule?.defaultFullDayHours ?? 8}h)</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-emerald-200 border border-emerald-300" />
              <span className="text-slate-600">Complete</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-slate-200 border border-slate-300" />
              <span className="text-slate-600">Weekend / Off / Holiday</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>

      {/* Grid Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden print:border-none">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100/90 border-b border-slate-200 text-slate-700 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4 sticky left-0 bg-slate-100 z-10 min-w-[160px]">
                  Team Member
                </th>
                {weekDays.map(d => {
                  const hol = isHoliday(d.dateStr, holidays);
                  return (
                    <th
                      key={d.dateStr}
                      className={`py-3 px-2 text-center min-w-[95px] ${
                        d.isNonWorking
                          ? 'bg-rose-50/40 text-rose-800'
                          : d.isHalfDay
                          ? 'bg-amber-50/40 text-amber-900'
                          : ''
                      }`}
                    >
                      <div className="font-bold flex items-center justify-center gap-1">
                        <span>{d.dayShort}</span>
                        {d.isHalfDay && (
                          <span className="text-[9px] px-1 py-0.2 bg-amber-200/90 text-amber-900 rounded-xs font-semibold">
                            Half ({d.expectedHours}h)
                          </span>
                        )}
                        {d.isNonWorking && (
                          <span className="text-[9px] px-1 py-0.2 bg-rose-100 text-rose-700 rounded-xs font-normal">
                            Off
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono font-normal">
                        {d.dateStr.slice(5)}
                      </div>
                      {hol && (
                        <div
                          title={hol.name}
                          className="text-[9px] bg-amber-100 text-amber-800 rounded-sm px-1 mt-0.5 truncate max-w-[85px] mx-auto"
                        >
                          {hol.name}
                        </div>
                      )}
                    </th>
                  );
                })}
                <th className="py-3 px-4 text-right font-bold bg-slate-200/60 min-w-[100px]">
                  Weekly Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleUsers.map(user => {
                let userWeekTotalMinutes = 0;

                return (
                  <tr key={user.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4 sticky left-0 bg-white font-medium text-slate-900 border-r border-slate-100 whitespace-nowrap">
                      <div>{user.name}</div>
                      <div className="text-[10px] text-slate-400 capitalize">
                        {user.role === 'admin' ? 'Admin' : user.role === 'boss' ? 'Boss' : 'Member'} {!user.active ? '(inactive)' : ''}
                      </div>
                    </td>

                    {weekDays.map(d => {
                      const userDayTasks =
                        tasksByUserAndDate[user.id]?.[d.dateStr] || [];
                      const dayMinutes = userDayTasks.reduce(
                        (sum, t) => sum + (t.durationMinutes || 0),
                        0
                      );
                      userWeekTotalMinutes += dayMinutes;
                      const status = getCellStatus(d.dateStr, dayMinutes);

                      return (
                        <td
                          key={d.dateStr}
                          onClick={() => handleCellClick(user, d.dateStr, d.dayName)}
                          className="p-1.5 text-center align-middle"
                        >
                          <div
                            title={`${user.name} on ${d.dateStr}: ${formatMinutesToHours(dayMinutes)} (${status.label})`}
                            className={`py-2 px-1 rounded-xl text-xs font-mono transition-transform hover:scale-105 cursor-pointer shadow-2xs ${status.bgClass}`}
                          >
                            {dayMinutes > 0 ? formatMinutesToHours(dayMinutes) : '0:00'}
                          </div>
                        </td>
                      );
                    })}

                    <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 bg-slate-50">
                      {formatMinutesToHours(userWeekTotalMinutes)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Missing Days Per Person for the Month (prompt requirement: "Under the grid, a count of missing days per person for the selected month.") */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5">
        <div className="flex items-center gap-2 mb-3">
          <AlertCircle className="w-4 h-4 text-rose-600" />
          <h3 className="text-sm font-bold text-slate-800">
            Missing Working Days for Month ({anchorYear}-{String(anchorMonth).padStart(2, '0')})
          </h3>
          <span className="text-xs text-slate-400">
            (Excludes weekends / non-working days and company holidays up to today)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {visibleUsers.map(user => {
            const missing = missingDaysPerUser[user.id] || { count: 0, missingDates: [] };
            return (
              <div
                key={user.id}
                className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between"
              >
                <div>
                  <div className="font-semibold text-slate-800 text-xs">
                    {user.name}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
                    {user.email}
                  </div>
                </div>

                <div className="text-right">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold font-mono ${
                      missing.count > 0
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {missing.count} {missing.count === 1 ? 'day' : 'days'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cell Tasks Drilldown Modal */}
      {activeCellTasks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h4 className="font-bold text-slate-800 text-sm">
                  {activeCellTasks.userName}
                </h4>
                <p className="text-xs text-slate-500">
                  {activeCellTasks.dayName}, {activeCellTasks.dateStr} ·{' '}
                  <strong className="font-mono text-indigo-600">
                    {formatMinutesToHours(
                      activeCellTasks.tasks.reduce(
                        (sum, t) => sum + (t.durationMinutes || 0),
                        0
                      )
                    )}
                  </strong>{' '}
                  logged
                </p>
              </div>
              <button
                onClick={() => setActiveCellTasks(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2">
              {activeCellTasks.tasks.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-xs">
                  <Clock className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  <p className="font-medium text-slate-600">No tasks logged on this day.</p>
                </div>
              ) : (
                activeCellTasks.tasks.map(t => (
                  <div
                    key={t.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-800">
                      <span>{t.title}</span>
                      <span className="font-mono text-indigo-600">
                        {formatMinutesToHours(t.durationMinutes)}
                      </span>
                    </div>
                    {t.description && (
                      <p className="text-[11px] text-slate-500">{t.description}</p>
                    )}
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono">
                      {t.startTime && t.endTime && (
                        <span>
                          {t.startTime} - {t.endTime}
                        </span>
                      )}
                      <span>· {t.billable ? 'Billable' : 'Non-Billable'}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-100 text-right">
              <button
                onClick={() => setActiveCellTasks(null)}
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
