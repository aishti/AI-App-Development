import { Task, Holiday, DayScheduleType, WorkScheduleConfig } from '../types';

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export const DAY_SHORTS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Default Work Schedule for Bangladesh:
 * Weekday Starts on Saturday
 * Weekend: Friday (Non-Working)
 * Thursday: Half Office (4 hours)
 * Saturday - Wednesday: Full Working Days (8 hours)
 */
export const DEFAULT_WORK_SCHEDULE: WorkScheduleConfig = {
  startDayIndex: 6, // Weekday Starts on Saturday
  defaultFullDayHours: 8,
  defaultHalfDayHours: 4,
  days: {
    6: 'working',    // Saturday - Full working day
    0: 'working',    // Sunday - Full working day
    1: 'working',    // Monday - Full working day
    2: 'working',    // Tuesday - Full working day
    3: 'working',    // Wednesday - Full working day
    4: 'half_day',   // Thursday - Half Office
    5: 'non_working' // Friday - Weekend
  }
};

/**
 * Converts minutes to formatted string "h:mm" or "Xh Ym"
 */
export function formatMinutesToHours(minutes: number): string {
  if (isNaN(minutes) || minutes <= 0) return '0:00';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}:${mins.toString().padStart(2, '0')}`;
}

export function formatMinutesDetailed(minutes: number): string {
  if (isNaN(minutes) || minutes <= 0) return '0 hrs';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (mins === 0) return `${hours} hrs`;
  if (hours === 0) return `${mins} mins`;
  return `${hours}h ${mins}m`;
}

/**
 * Parses "H:MM" or numeric hours to minutes
 */
export function parseHoursInputToMinutes(input: string | number): number {
  if (typeof input === 'number') return Math.round(input * 60);
  if (!input) return 0;
  const trimmed = input.trim();
  if (trimmed.includes(':')) {
    const [h, m] = trimmed.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }
  const parsedFloat = parseFloat(trimmed);
  return isNaN(parsedFloat) ? 0 : Math.round(parsedFloat * 60);
}

/**
 * Calculates duration in minutes from HH:mm startTime and endTime
 */
export function calculateDurationFromTimes(startTime?: string, endTime?: string): number {
  if (!startTime || !endTime) return 0;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return 0;
  const startTotal = sh * 60 + sm;
  const endTotal = eh * 60 + em;
  const diff = endTotal - startTotal;
  return diff > 0 ? diff : 0;
}

/**
 * Checks if two time windows overlap on the same date
 */
export function checkTaskOverlap(
  existingTasks: Pick<Task, 'id' | 'startTime' | 'endTime'>[],
  newTask: { id?: string; startTime?: string; endTime?: string }
): boolean {
  if (!newTask.startTime || !newTask.endTime) return false;
  const [newStartH, newStartM] = newTask.startTime.split(':').map(Number);
  const [newEndH, newEndM] = newTask.endTime.split(':').map(Number);
  const newStart = newStartH * 60 + newStartM;
  const newEnd = newEndH * 60 + newEndM;

  if (newEnd <= newStart) return false;

  return existingTasks.some(task => {
    if (task.id && newTask.id && task.id === newTask.id) return false;
    if (!task.startTime || !task.endTime) return false;
    const [taskStartH, taskStartM] = task.startTime.split(':').map(Number);
    const [taskEndH, taskEndM] = task.endTime.split(':').map(Number);
    const taskStart = taskStartH * 60 + taskStartM;
    const taskEnd = taskEndH * 60 + taskEndM;

    // Overlap condition: max(start1, start2) < min(end1, end2)
    return Math.max(newStart, taskStart) < Math.min(newEnd, taskEnd);
  });
}

/**
 * Warns if total duration for a day exceeds threshold (default 10 hours = 600 minutes)
 */
export function checkDailyOvertime(
  existingDayMinutes: number,
  newMinutes: number,
  thresholdMinutes = 600
): boolean {
  return existingDayMinutes + newMinutes > thresholdMinutes;
}

/**
 * Return YYYY-MM-DD string for current local date in Asia/Dhaka or given Date
 */
export function toDhakaDateString(date = new Date()): string {
  // Use Intl to format in Asia/Dhaka
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return formatter.format(date);
}

/**
 * Get JS UTC Day index (0=Sun, 1=Mon, ..., 6=Sat) for a YYYY-MM-DD date string
 */
export function getDayIndex(dateStr: string): number {
  const parts = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.getUTCDay();
}

/**
 * Returns schedule type for date ('working' | 'half_day' | 'non_working')
 */
export function getDayScheduleType(
  dateStr: string,
  schedule: WorkScheduleConfig = DEFAULT_WORK_SCHEDULE
): DayScheduleType {
  const dayIdx = getDayIndex(dateStr);
  if (schedule.days && schedule.days[dayIdx] !== undefined) {
    return schedule.days[dayIdx];
  }
  // Fallbacks: Friday=non_working, Thursday=half_day, others=working
  if (dayIdx === 5) return 'non_working';
  if (dayIdx === 4) return 'half_day';
  return 'working';
}

/**
 * Check if a date string is non-working / weekend
 */
export function isWeekendOrNonWorking(
  dateStr: string,
  schedule: WorkScheduleConfig = DEFAULT_WORK_SCHEDULE
): boolean {
  return getDayScheduleType(dateStr, schedule) === 'non_working';
}

/**
 * Check if a date string is a Half Office day (e.g. Thursday)
 */
export function isHalfOfficeDay(
  dateStr: string,
  schedule: WorkScheduleConfig = DEFAULT_WORK_SCHEDULE
): boolean {
  return getDayScheduleType(dateStr, schedule) === 'half_day';
}

/**
 * Check if a date string is a full working day
 */
export function isWorkingDay(
  dateStr: string,
  schedule: WorkScheduleConfig = DEFAULT_WORK_SCHEDULE
): boolean {
  return getDayScheduleType(dateStr, schedule) === 'working';
}

/**
 * Get expected working hours for date based on schedule
 */
export function getExpectedHoursForDate(
  dateStr: string,
  schedule: WorkScheduleConfig = DEFAULT_WORK_SCHEDULE
): number {
  const type = getDayScheduleType(dateStr, schedule);
  if (type === 'non_working') return 0;
  if (type === 'half_day') return schedule.defaultHalfDayHours ?? 4;
  return schedule.defaultFullDayHours ?? 8;
}

/**
 * Check if a date string is a Friday (Asia/Dhaka weekend day)
 * Kept for backward compatibility
 */
export function isWeekendFriday(dateStr: string, schedule?: WorkScheduleConfig): boolean {
  if (schedule) {
    return isWeekendOrNonWorking(dateStr, schedule);
  }
  const dayIdx = getDayIndex(dateStr);
  return dayIdx === 5;
}

/**
 * Check if dateStr matches any official holiday
 */
export function isHoliday(dateStr: string, holidays: Holiday[]): Holiday | undefined {
  return holidays.find(h => h.date === dateStr);
}

export interface WorkWeekDay {
  dateStr: string;
  dayName: string;
  dayShort: string;
  dayIndex: number;
  type: DayScheduleType;
  isWeekend: boolean;
  isHalfDay: boolean;
  isFriday: boolean;
  isNonWorking: boolean;
  expectedHours: number;
  dateObj: Date;
}

/**
 * Get the 7 week days for a given date based on configured start day.
 * Default: starts on Saturday (day 6), Thursday is half Office, Friday is weekend.
 */
export function getWorkWeekDays(
  anchorDateStr: string,
  schedule: WorkScheduleConfig = DEFAULT_WORK_SCHEDULE
): WorkWeekDay[] {
  const parts = anchorDateStr.split('-').map(Number);
  const anchor = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const currentDay = anchor.getUTCDay(); // 0 is Sun, 6 is Sat, 5 is Fri

  const startDay = schedule.startDayIndex !== undefined ? schedule.startDayIndex : 6;
  const diffToStart = (currentDay - startDay + 7) % 7;
  const startTimestamp = anchor.getTime() - diffToStart * 24 * 60 * 60 * 1000;

  const days: WorkWeekDay[] = [];

  for (let i = 0; i < 7; i++) {
    const dayDate = new Date(startTimestamp + i * 24 * 60 * 60 * 1000);
    const dateStr = dayDate.toISOString().split('T')[0];
    const dayIndex = dayDate.getUTCDay();
    const type = getDayScheduleType(dateStr, schedule);
    const isWeekend = type === 'non_working';
    const isHalfDay = type === 'half_day';
    const expectedHours =
      type === 'non_working'
        ? 0
        : type === 'half_day'
        ? (schedule.defaultHalfDayHours ?? schedule.halfDayHours ?? 4)
        : (schedule.defaultFullDayHours ?? schedule.standardHours ?? 8);

    days.push({
      dateStr,
      dayName: DAY_NAMES[dayIndex],
      dayShort: DAY_SHORTS[dayIndex],
      dayIndex,
      type,
      isWeekend,
      isHalfDay,
      isFriday: dayIndex === 5,
      isNonWorking: isWeekend,
      expectedHours,
      dateObj: dayDate
    });
  }

  return days;
}

/**
 * Calculate missing days in a month for a user:
 * A missing day is a working or half-working day (not a holiday or weekend/non-working day)
 * that has 0 hours logged in the past or up to today.
 */
export function calculateMissingDaysInMonth(
  year: number,
  month: number, // 1 - 12
  userTasks: Task[],
  holidays: Holiday[],
  schedule: WorkScheduleConfig = DEFAULT_WORK_SCHEDULE,
  currentDateStr = toDhakaDateString()
): { count: number; missingDates: string[]; incompleteDates: string[] } {
  const missingDates: string[] = [];
  const incompleteDates: string[] = [];
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const dStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    
    // Only check days up to currentDateStr
    if (dStr > currentDateStr) continue;

    // Check if non-working day or holiday
    if (isWeekendOrNonWorking(dStr, schedule)) continue;
    if (isHoliday(dStr, holidays)) continue;

    // Check hours logged by user
    const dayTasks = userTasks.filter(t => t.date === dStr);
    const loggedMinutes = dayTasks.reduce((sum, t) => sum + (t.durationMinutes || 0), 0);
    const loggedHours = loggedMinutes / 60;
    const expectedHours = getExpectedHoursForDate(dStr, schedule);

    if (loggedMinutes === 0) {
      missingDates.push(dStr);
    } else if (loggedHours < expectedHours) {
      incompleteDates.push(dStr);
    }
  }

  return { count: missingDates.length, missingDates, incompleteDates };
}
