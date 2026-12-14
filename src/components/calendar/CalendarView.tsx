import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Task, BusinessUnit, Holiday, CalendarViewType } from '../../types';
import {
  formatMinutesToHours,
  toDhakaDateString,
  isWeekendFriday,
  isHoliday,
  getWorkWeekDays,
  getDayScheduleType,
  getExpectedHoursForDate,
  DAY_NAMES,
  DAY_SHORTS
} from '../../utils/timeUtils';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar as CalendarIcon,
  Clock,
  Briefcase,
  Coffee
} from 'lucide-react';

interface CalendarViewProps {
  tasks: Task[];
  businessUnits: BusinessUnit[];
  holidays: Holiday[];
  onAddTask: (date?: string, time?: string) => void;
  onEditTask: (task: Task) => void;
  readOnly?: boolean;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  tasks,
  businessUnits,
  holidays,
  onAddTask,
  onEditTask,
  readOnly = false
}) => {
  const { workSchedule } = useApp();
  const [viewType, setViewType] = useState<CalendarViewType>('month');
  const [currentDateStr, setCurrentDateStr] = useState<string>(toDhakaDateString());

  const currentDate = useMemo(() => {
    const parts = currentDateStr.split('-').map(Number);
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  }, [currentDateStr]);

  const year = currentDate.getUTCFullYear();
  const month = currentDate.getUTCMonth(); // 0 - 11

  // Color lookup helper
  const buColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    businessUnits.forEach(bu => {
      map[bu.id] = bu.color || '#3b82f6';
    });
    return map;
  }, [businessUnits]);

  // Navigate functions
  const navigatePrevious = () => {
    if (viewType === 'month') {
      const prevMonth = new Date(Date.UTC(year, month - 1, 1));
      setCurrentDateStr(prevMonth.toISOString().split('T')[0]);
    } else if (viewType === 'week') {
      const prevWeek = new Date(currentDate.getTime() - 7 * 24 * 60 * 60 * 1000);
      setCurrentDateStr(prevWeek.toISOString().split('T')[0]);
    } else {
      const prevDay = new Date(currentDate.getTime() - 1 * 24 * 60 * 60 * 1000);
      setCurrentDateStr(prevDay.toISOString().split('T')[0]);
    }
  };

  const navigateNext = () => {
    if (viewType === 'month') {
      const nextMonth = new Date(Date.UTC(year, month + 1, 1));
      setCurrentDateStr(nextMonth.toISOString().split('T')[0]);
    } else if (viewType === 'week') {
      const nextWeek = new Date(currentDate.getTime() + 7 * 24 * 60 * 60 * 1000);
      setCurrentDateStr(nextWeek.toISOString().split('T')[0]);
    } else {
      const nextDay = new Date(currentDate.getTime() + 1 * 24 * 60 * 60 * 1000);
      setCurrentDateStr(nextDay.toISOString().split('T')[0]);
    }
  };

  const navigateToday = () => {
    setCurrentDateStr(toDhakaDateString());
  };

  // Month Grid Calculation based on workSchedule startDayIndex
  const startDayIndex = workSchedule?.startDayIndex ?? 6;

  const monthDays = useMemo(() => {
    if (viewType !== 'month') return [];

    const firstDayOfMonth = new Date(Date.UTC(year, month, 1));
    const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0));
    const totalDaysInMonth = lastDayOfMonth.getUTCDate();

    // JS getUTCDay(): Sun=0, Mon=1... Fri=5, Sat=6
    // Shift relative to configured startDayIndex
    const firstDayWeekday = firstDayOfMonth.getUTCDay();
    const leadingPaddingDays = (firstDayWeekday - startDayIndex + 7) % 7;

    const days = [];

    // Leading days from previous month
    const prevMonthLastDate = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let i = leadingPaddingDays - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDate - i;
      const prevMonthDate = new Date(Date.UTC(year, month - 1, dayNum));
      const dateStr = prevMonthDate.toISOString().split('T')[0];
      const sched = getDayScheduleType(dateStr, workSchedule);
      days.push({
        dateStr,
        dayNum,
        isCurrentMonth: false,
        scheduleType: sched,
        isNonWorking: sched === 'non_working',
        isHalfDay: sched === 'half_day',
        holiday: isHoliday(dateStr, holidays)
      });
    }

    // Days in current month
    for (let dayNum = 1; dayNum <= totalDaysInMonth; dayNum++) {
      const curDate = new Date(Date.UTC(year, month, dayNum));
      const dateStr = curDate.toISOString().split('T')[0];
      const sched = getDayScheduleType(dateStr, workSchedule);
      days.push({
        dateStr,
        dayNum,
        isCurrentMonth: true,
        scheduleType: sched,
        isNonWorking: sched === 'non_working',
        isHalfDay: sched === 'half_day',
        holiday: isHoliday(dateStr, holidays)
      });
    }

    // Trailing days to fill full grid rows
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const nextMonthDate = new Date(Date.UTC(year, month + 1, i));
      const dateStr = nextMonthDate.toISOString().split('T')[0];
      const sched = getDayScheduleType(dateStr, workSchedule);
      days.push({
        dateStr,
        dayNum: i,
        isCurrentMonth: false,
        scheduleType: sched,
        isNonWorking: sched === 'non_working',
        isHalfDay: sched === 'half_day',
        holiday: isHoliday(dateStr, holidays)
      });
    }

    return days;
  }, [year, month, holidays, viewType, workSchedule, startDayIndex]);

  // Tasks grouped by date
  const tasksByDate = useMemo(() => {
    const map: Record<string, Task[]> = {};
    tasks.forEach(t => {
      if (!map[t.date]) map[t.date] = [];
      map[t.date].push(t);
    });
    return map;
  }, [tasks]);

  const monthName = currentDate.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });

  // Week days for Week view using dynamic workSchedule
  const weekDays = useMemo(() => {
    return getWorkWeekDays(currentDateStr, workSchedule);
  }, [currentDateStr, workSchedule]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 border-b border-slate-100 bg-slate-50/50">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
            <button
              onClick={navigatePrevious}
              aria-label="Previous period"
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={navigateToday}
              className="px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Today
            </button>
            <button
              onClick={navigateNext}
              aria-label="Next period"
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <h2 className="text-lg font-bold text-slate-800">
            {viewType === 'month' && `${monthName} ${year}`}
            {viewType === 'week' && `Week of ${weekDays[0].dateStr} - ${weekDays[6].dateStr}`}
            {viewType === 'day' && currentDateStr}
          </h2>
          <span className="hidden sm:inline-block px-2.5 py-0.5 text-xs font-medium bg-indigo-50 text-indigo-700 rounded-full border border-indigo-100">
            Asia/Dhaka
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* View Type Switcher */}
          <div className="flex items-center bg-slate-200/80 p-0.5 rounded-xl text-xs font-medium">
            <button
              onClick={() => setViewType('month')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                viewType === 'month'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Month
            </button>
            <button
              onClick={() => setViewType('week')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                viewType === 'week'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Week
            </button>
            <button
              onClick={() => setViewType('day')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                viewType === 'day'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Day
            </button>
          </div>

          {!readOnly && (
            <button
              onClick={() => onAddTask(currentDateStr)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Task</span>
            </button>
          )}
        </div>
      </div>

      {/* --- MONTH VIEW --- */}
      {viewType === 'month' && (
        <div className="w-full overflow-x-auto">
          <div className="min-w-[760px]">
            {/* Weekday headers: based on configured startDayIndex */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100/70 text-center text-xs font-semibold uppercase tracking-wider py-2.5">
              {Array.from({ length: 7 }, (_, i) => {
                const dayIdx = (startDayIndex + i) % 7;
                const sched = workSchedule?.days[dayIdx] ?? 'working';
                return (
                  <span
                    key={dayIdx}
                    className={
                      sched === 'non_working'
                        ? 'text-rose-600 font-bold'
                        : sched === 'half_day'
                        ? 'text-amber-700 font-bold'
                        : 'text-slate-600'
                    }
                  >
                    {DAY_SHORTS[dayIdx]}
                    {sched === 'half_day' && ' (Half)'}
                    {sched === 'non_working' && ' (Off)'}
                  </span>
                );
              })}
            </div>

            {/* Calendar Cells */}
            <div className="grid grid-cols-7 auto-rows-[120px] divide-x divide-y divide-slate-100">
              {monthDays.map((cell, idx) => {
                const dayTasks = tasksByDate[cell.dateStr] || [];
                const dayMinutes = dayTasks.reduce((acc, t) => acc + (t.durationMinutes || 0), 0);
                const isToday = cell.dateStr === toDhakaDateString();

                return (
                  <div
                    key={idx}
                    onClick={() => !readOnly && onAddTask(cell.dateStr)}
                    className={`relative p-2 flex flex-col justify-between transition-colors cursor-pointer group ${
                      !cell.isCurrentMonth
                        ? 'bg-slate-50/40 text-slate-400'
                        : cell.isNonWorking
                        ? 'bg-rose-50/20 text-slate-800'
                        : cell.isHalfDay
                        ? 'bg-amber-50/25 text-slate-800'
                        : 'bg-white text-slate-800 hover:bg-slate-50/80'
                    }`}
                  >
                    {/* Header: Date number & Daily Hours total */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <span
                          className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full ${
                            isToday
                              ? 'bg-indigo-600 text-white'
                              : cell.isNonWorking
                              ? 'text-rose-600 font-semibold'
                              : cell.isHalfDay
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-700'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        {cell.isHalfDay && (
                          <span
                            title="Half Office Day"
                            className="text-[9px] font-semibold text-amber-700 bg-amber-100/90 border border-amber-200 px-1 py-0.2 rounded-xs"
                          >
                            Half
                          </span>
                        )}
                        {cell.holiday && (
                          <span
                            title={cell.holiday.name}
                            className="text-[10px] font-medium text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded-sm truncate max-w-[80px]"
                          >
                            {cell.holiday.name}
                          </span>
                        )}
                      </div>

                      {dayMinutes > 0 && (
                        <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {formatMinutesToHours(dayMinutes)}
                        </span>
                      )}
                    </div>

                    {/* Task Chips */}
                    <div className="mt-1 space-y-1 overflow-y-auto max-h-[75px] scrollbar-thin">
                      {dayTasks.slice(0, 3).map(task => {
                        const buColor = buColorMap[task.buId] || '#4f46e5';
                        return (
                          <div
                            key={task.id}
                            onClick={e => {
                              e.stopPropagation();
                              onEditTask(task);
                            }}
                            style={{ borderLeftColor: buColor }}
                            className="text-[11px] px-1.5 py-0.5 rounded-sm bg-white border border-slate-200 border-l-[3px] shadow-2xs truncate hover:shadow-xs transition-shadow flex items-center justify-between gap-1"
                          >
                            <span className="truncate font-medium text-slate-800">
                              {task.title}
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono shrink-0">
                              {formatMinutesToHours(task.durationMinutes)}
                            </span>
                          </div>
                        );
                      })}
                      {dayTasks.length > 3 && (
                        <div className="text-[10px] text-indigo-600 font-medium pl-1">
                          +{dayTasks.length - 3} more
                        </div>
                      )}
                    </div>

                    {/* Hover quick add hint */}
                    {!readOnly && (
                      <div className="opacity-0 group-hover:opacity-100 absolute bottom-1 right-1 text-slate-400">
                        <Plus className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* --- WEEK VIEW --- */}
      {viewType === 'week' && (
        <div className="w-full overflow-x-auto">
          <div className="min-w-[800px]">
            {/* Days header */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-100/70 text-center py-3">
              {weekDays.map((d, i) => {
                const dayTasks = tasksByDate[d.dateStr] || [];
                const dayMinutes = dayTasks.reduce((acc, t) => acc + (t.durationMinutes || 0), 0);
                const isToday = d.dateStr === toDhakaDateString();
                const hol = isHoliday(d.dateStr, holidays);

                return (
                  <div key={i} className="px-2">
                    <p
                      className={`text-xs font-semibold uppercase ${
                        d.isNonWorking
                          ? 'text-rose-600'
                          : d.isHalfDay
                          ? 'text-amber-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {d.dayShort}
                      {d.isHalfDay && ' (Half)'}
                      {d.isNonWorking && ' (Off)'}
                    </p>
                    <p
                      className={`text-sm font-bold ${
                        isToday ? 'text-indigo-600' : 'text-slate-800'
                      }`}
                    >
                      {d.dateStr.slice(8)}
                    </p>
                    {d.isHalfDay && (
                      <span className="inline-block text-[9px] font-semibold bg-amber-100 text-amber-800 px-1 rounded-sm">
                        Half ({d.expectedHours}h)
                      </span>
                    )}
                    {hol && (
                      <span className="inline-block text-[9px] bg-amber-100 text-amber-800 px-1 rounded-sm truncate max-w-[90px]">
                        {hol.name}
                      </span>
                    )}
                    <div className="mt-1">
                      <span className="text-xs font-mono font-bold text-slate-700 bg-white border border-slate-200 px-1.5 py-0.5 rounded-md shadow-2xs">
                        {formatMinutesToHours(dayMinutes)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Week Columns */}
            <div className="grid grid-cols-7 min-h-[450px] divide-x divide-slate-100 bg-slate-50/30">
              {weekDays.map((d, i) => {
                const dayTasks = tasksByDate[d.dateStr] || [];
                return (
                  <div
                    key={i}
                    onClick={() => !readOnly && onAddTask(d.dateStr)}
                    className={`p-2 space-y-2 cursor-pointer ${
                      d.isNonWorking
                        ? 'bg-rose-50/20'
                        : d.isHalfDay
                        ? 'bg-amber-50/15 hover:bg-amber-50/30'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    {dayTasks.map(task => {
                      const buColor = buColorMap[task.buId] || '#4f46e5';
                      return (
                        <div
                          key={task.id}
                          onClick={e => {
                            e.stopPropagation();
                            onEditTask(task);
                          }}
                          style={{ borderLeftColor: buColor }}
                          className="p-2.5 rounded-xl bg-white border border-slate-200 border-l-4 shadow-xs hover:shadow-md transition-all text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between text-slate-500 font-mono text-[10px]">
                            <span>
                              {task.startTime && task.endTime
                                ? `${task.startTime} - ${task.endTime}`
                                : 'Logged'}
                            </span>
                            <span className="font-bold text-slate-800">
                              {formatMinutesToHours(task.durationMinutes)}
                            </span>
                          </div>
                          <h4 className="font-semibold text-slate-800 line-clamp-2">
                            {task.title}
                          </h4>
                          {task.billable && (
                            <span className="inline-block text-[10px] px-1.5 py-0.2 bg-emerald-50 text-emerald-700 rounded-sm font-medium">
                              Billable
                            </span>
                          )}
                        </div>
                      );
                    })}

                    {!readOnly && dayTasks.length === 0 && (
                      <div className="h-full flex items-center justify-center text-slate-300 hover:text-slate-400">
                        <Plus className="w-5 h-5 opacity-40" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* --- DAY VIEW --- */}
      {viewType === 'day' && (
        <div className="p-6">
          <div className="max-w-3xl mx-auto space-y-4">
            <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-200">
              <div>
                <h3 className="font-bold text-slate-800 text-lg">
                  Tasks for {currentDateStr}
                </h3>
                <p className="text-xs text-slate-500">
                  {getDayScheduleType(currentDateStr, workSchedule) === 'half_day'
                    ? `Half Office Day (${getExpectedHoursForDate(currentDateStr, workSchedule)}h expected)`
                    : getDayScheduleType(currentDateStr, workSchedule) === 'non_working'
                    ? 'Weekend / Non-working Day'
                    : `Standard Working Day (${getExpectedHoursForDate(currentDateStr, workSchedule)}h expected)`}
                  {isHoliday(currentDateStr, holidays) && ` · Holiday: ${isHoliday(currentDateStr, holidays)?.name}`}
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold block">
                  Total Day Hours
                </span>
                <span className="text-xl font-bold font-mono text-indigo-600">
                  {formatMinutesToHours(
                    (tasksByDate[currentDateStr] || []).reduce(
                      (acc, t) => acc + (t.durationMinutes || 0),
                      0
                    )
                  )}
                </span>
              </div>
            </div>

            {/* List of Tasks for this Day */}
            <div className="space-y-3">
              {(tasksByDate[currentDateStr] || []).length === 0 ? (
                <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-white">
                  <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-600">
                    No tasks logged for this day.
                  </p>
                  {!readOnly && (
                    <button
                      onClick={() => onAddTask(currentDateStr)}
                      className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs"
                    >
                      <Plus className="w-4 h-4" />
                      Add Task
                    </button>
                  )}
                </div>
              ) : (
                (tasksByDate[currentDateStr] || []).map(task => {
                  const buColor = buColorMap[task.buId] || '#4f46e5';
                  return (
                    <div
                      key={task.id}
                      onClick={() => onEditTask(task)}
                      style={{ borderLeftColor: buColor }}
                      className="p-4 rounded-2xl bg-white border border-slate-200 border-l-4 shadow-xs hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-slate-800 text-sm">
                            {task.title}
                          </h4>
                          {task.billable ? (
                            <span className="text-[10px] font-medium px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full">
                              Billable
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full">
                              Non-Billable
                            </span>
                          )}
                        </div>
                        {task.description && (
                          <p className="text-xs text-slate-500 line-clamp-1">
                            {task.description}
                          </p>
                        )}
                        <div className="flex items-center gap-3 text-xs text-slate-400">
                          {task.startTime && task.endTime && (
                            <span className="font-mono">
                              {task.startTime} - {task.endTime}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-sm font-bold font-mono text-slate-800 block">
                          {formatMinutesToHours(task.durationMinutes)}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {task.durationMinutes} mins
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
