import { ActiveTimer, MAX_PARALLEL_TIMERS, Task } from '../types';
import { toDhakaDateString } from './timeUtils';

/**
 * Formats Date into 24h "HH:mm" string in Asia/Dhaka timezone.
 */
export function toDhakaTimeString(date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  return formatter.format(date);
}

/**
 * Formats elapsed milliseconds as "HH:MM:SS" for live ticking indicators.
 */
export function formatElapsedHMS(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Returns active running timers belonging to a specific user, sorted oldest-first.
 */
export function getUserActiveTimers(timers: ActiveTimer[], userId: string): ActiveTimer[] {
  return timers
    .filter(t => t.userId === userId)
    .sort((a, b) => a.startedAtMs - b.startedAtMs);
}

/**
 * Checks whether a user can start another parallel live timer (limit: 3 at a time).
 */
export function canStartNewTimer(
  timers: ActiveTimer[],
  userId: string,
  maxParallel = MAX_PARALLEL_TIMERS
): { allowed: boolean; currentCount: number; maxCount: number; reason?: string } {
  const currentCount = getUserActiveTimers(timers, userId).length;
  if (currentCount >= maxParallel) {
    return {
      allowed: false,
      currentCount,
      maxCount: maxParallel,
      reason: `Maximum ${maxParallel} parallel running tasks reached. End one active timer before starting another.`
    };
  }
  return {
    allowed: true,
    currentCount,
    maxCount: maxParallel
  };
}

/**
 * Builds a backend-persisted ActiveTimer record anchored to current Asia/Dhaka time and epoch ms.
 */
export function buildActiveTimer(
  input: {
    title: string;
    description?: string;
    buId: string;
    projectId?: string;
    billable?: boolean;
  },
  userId: string,
  nowMs = Date.now()
): ActiveTimer {
  const nowDate = new Date(nowMs);
  const cleanTitle = input.title.trim();
  const cleanDesc = input.description?.trim();
  const cleanProj = input.projectId?.trim();

  return {
    id: `timer-${nowMs}-${Math.random().toString(36).substring(2, 7)}`,
    userId,
    title: cleanTitle,
    description: cleanDesc ? cleanDesc : undefined,
    buId: input.buId,
    projectId: cleanProj ? cleanProj : undefined,
    billable: input.billable !== undefined ? input.billable : true,
    startedAtMs: nowMs,
    startDate: toDhakaDateString(nowDate),
    startTime: toDhakaTimeString(nowDate),
    createdAt: `${toDhakaDateString(nowDate)} ${toDhakaTimeString(nowDate)}`
  };
}

/**
 * Converts a running ActiveTimer into a finalized Task payload ready for logging in `tasks`.
 * Uses exact elapsed minutes (clamped to at least 1 minute so short runs still persist and remain editable).
 */
export function finalizeTimerToTaskInput(
  timer: ActiveTimer,
  endedAtMs = Date.now()
): Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'updatedBy'> {
  const elapsedMs = Math.max(0, endedAtMs - timer.startedAtMs);
  const durationMinutes = Math.max(1, Math.round(elapsedMs / 60000));
  const endTime = toDhakaTimeString(new Date(endedAtMs));

  return {
    userId: timer.userId,
    date: timer.startDate,
    startTime: timer.startTime,
    endTime,
    durationMinutes,
    title: timer.title,
    description: timer.description || '',
    buId: timer.buId,
    projectId: timer.projectId,
    billable: timer.billable
  };
}
