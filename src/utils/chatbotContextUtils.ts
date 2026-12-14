import {
  ActiveTimer,
  BusinessUnit,
  MAX_PARALLEL_TIMERS,
  Project,
  Task,
  User,
  WorkScheduleConfig
} from '../types';
import { getEligibleProjectsForTaskEntry } from './projectUtils';
import { getFrequentlyUsedTasks, FrequentTaskPreset } from './taskTemplateUtils';
import {
  calculateDurationFromTimes,
  getExpectedHoursForDate,
  toDhakaDateString
} from './timeUtils';
import { canStartNewTimer, getUserActiveTimers } from './timerUtils';

export interface LearnedBusinessUnitSummary {
  id: string;
  code: string;
  name: string;
}

export interface LearnedProjectSummary {
  id: string;
  code: string;
  shortName?: string;
  name: string;
  buId: string;
  buCode: string;
  status: Project['status'];
  percentComplete: number;
  budgetHours?: number;
  targetEndDate?: string;
}

export interface LearnedRecentTaskSummary {
  id: string;
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  durationMinutes: number;
  buId: string;
  buCode: string;
  projectId?: string;
  projectCode?: string;
  billable: boolean;
  description?: string;
}

export interface LearnedRunningTimerSummary {
  id: string;
  title: string;
  buCode: string;
  projectCode?: string;
  startTime: string;
  elapsedMinutes: number;
}

export interface WorkspaceLearningSummary {
  todayDate: string;
  currentTimeDhaka: string;
  currentUser: {
    id: string;
    name: string;
    email: string;
    role: User['role'];
    designation?: string;
  };
  expectedDailyHours: number;
  todayLoggedMinutes: number;
  todayTaskCount: number;
  lastUsedBuId: string;
  lastUsedProjectId: string;
  businessUnits: LearnedBusinessUnitSummary[];
  eligibleProjects: LearnedProjectSummary[];
  frequentTasks: FrequentTaskPreset[];
  recentTasks: LearnedRecentTaskSummary[];
  runningTimers: LearnedRunningTimerSummary[];
  maxParallelTimers: number;
}

export interface BotToolResolutionContext {
  currentUser: User;
  users?: User[];
  businessUnits: BusinessUnit[];
  projects: Project[];
  tasks: Task[];
  activeTimers: ActiveTimer[];
  lastUsedBuId?: string;
  lastUsedProjectId?: string;
  todayDate?: string;
}

export interface AddTaskToolArgs {
  title?: string;
  description?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
  buIdentifier?: string;
  projectIdentifier?: string;
  billable?: boolean;
}

export interface StartTimerToolArgs {
  title?: string;
  description?: string;
  buIdentifier?: string;
  projectIdentifier?: string;
  billable?: boolean;
}

function getCurrentDhakaHHmm(nowMs: number): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(new Date(nowMs));
  } catch {
    const d = new Date(nowMs);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

/**
 * Builds a structured snapshot of what exists in the portal for the current user so the Gemini assistant
 * can learn from historical tasks, active BUs, eligible projects, schedule expectations, and live timers.
 */
export function buildWorkspaceLearningSummary(params: {
  currentUser: User;
  businessUnits: BusinessUnit[];
  projects: Project[];
  tasks: Task[];
  activeTimers: ActiveTimer[];
  workSchedule: WorkScheduleConfig;
  lastUsedBuId?: string;
  lastUsedProjectId?: string;
  nowMs?: number;
}): WorkspaceLearningSummary {
  const nowMs = params.nowMs ?? Date.now();
  const todayDate = toDhakaDateString(new Date(nowMs));
  const currentTimeDhaka = getCurrentDhakaHHmm(nowMs);

  const activeBUs = params.businessUnits.filter(b => b.active);
  const buById = new Map(params.businessUnits.map(b => [b.id, b]));

  const eligibleProjectsRaw = getEligibleProjectsForTaskEntry(
    params.projects,
    undefined,
    params.currentUser
  );
  const projectById = new Map(params.projects.map(p => [p.id, p]));

  const userTasks = params.tasks.filter(t => t.userId === params.currentUser.id);
  const todayUserTasks = userTasks.filter(t => t.date === todayDate);
  const todayLoggedMinutes = todayUserTasks.reduce(
    (sum, t) => sum + (t.durationMinutes || 0),
    0
  );

  const frequentTasks = getFrequentlyUsedTasks(params.tasks, params.currentUser.id, {
    businessUnits: params.businessUnits,
    projects: params.projects,
    user: params.currentUser,
    limit: 8
  });

  const sortedRecentRaw = [...userTasks].sort((a, b) => {
    const dateCmp = (b.date || '').localeCompare(a.date || '');
    if (dateCmp !== 0) return dateCmp;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  const recentTasks: LearnedRecentTaskSummary[] = sortedRecentRaw.slice(0, 12).map(t => {
    const bu = buById.get(t.buId);
    const proj = t.projectId ? projectById.get(t.projectId) : undefined;
    return {
      id: t.id,
      title: t.title,
      date: t.date,
      startTime: t.startTime,
      endTime: t.endTime,
      durationMinutes: t.durationMinutes,
      buId: t.buId,
      buCode: bu?.code || t.buId,
      projectId: proj?.id,
      projectCode: proj?.code,
      billable: Boolean(t.billable),
      description: t.description?.trim() ? t.description.trim().slice(0, 160) : undefined
    };
  });

  const runningTimers = getUserActiveTimers(params.activeTimers, params.currentUser.id).map(
    timer => {
      const bu = buById.get(timer.buId);
      const proj = timer.projectId ? projectById.get(timer.projectId) : undefined;
      return {
        id: timer.id,
        title: timer.title,
        buCode: bu?.code || timer.buId,
        projectCode: proj?.code,
        startTime: timer.startTime,
        elapsedMinutes: Math.max(0, Math.round((nowMs - timer.startedAtMs) / 60000))
      };
    }
  );

  return {
    todayDate,
    currentTimeDhaka,
    currentUser: {
      id: params.currentUser.id,
      name: params.currentUser.name,
      email: params.currentUser.email,
      role: params.currentUser.role,
      designation: params.currentUser.designation
    },
    expectedDailyHours: getExpectedHoursForDate(todayDate, params.workSchedule),
    todayLoggedMinutes,
    todayTaskCount: todayUserTasks.length,
    lastUsedBuId: params.lastUsedBuId || '',
    lastUsedProjectId: params.lastUsedProjectId || '',
    businessUnits: activeBUs.map(b => ({ id: b.id, code: b.code, name: b.name })),
    eligibleProjects: eligibleProjectsRaw.map(p => ({
      id: p.id,
      code: p.code,
      shortName: p.shortName,
      name: p.name,
      buId: p.buId,
      buCode: buById.get(p.buId)?.code || p.buId,
      status: p.status,
      percentComplete: p.percentComplete,
      budgetHours: p.budgetHours,
      targetEndDate: p.targetEndDate
    })),
    frequentTasks,
    recentTasks,
    runningTimers,
    maxParallelTimers: MAX_PARALLEL_TIMERS
  };
}

/**
 * Matches a Business Unit identifier (ID, code, or name) against active Business Units.
 */
export function findMatchingBusinessUnit(
  identifier: string,
  businessUnits: BusinessUnit[]
): { bu?: BusinessUnit; error?: string } {
  const activeBUs = businessUnits.filter(b => b.active);
  const raw = identifier.trim().toLowerCase();
  if (!raw) {
    return { error: 'Business Unit identifier is empty.' };
  }

  // Exact match by id, code, or name
  const exact = activeBUs.find(
    b =>
      b.id.toLowerCase() === raw ||
      b.code.trim().toLowerCase() === raw ||
      b.name.trim().toLowerCase() === raw
  );
  if (exact) return { bu: exact };

  // Prefix / substring match
  const partialMatches = activeBUs.filter(
    b =>
      b.code.trim().toLowerCase().includes(raw) ||
      b.name.trim().toLowerCase().includes(raw) ||
      raw.includes(b.code.trim().toLowerCase()) ||
      raw.includes(b.name.trim().toLowerCase().split(/[\s-]+/)[0])
  );

  if (partialMatches.length === 1) {
    return { bu: partialMatches[0] };
  }
  if (partialMatches.length > 1) {
    const names = partialMatches.map(b => `${b.code} (${b.name})`).join(', ');
    return {
      error: `Multiple Business Units match "${identifier}": ${names}. Please clarify which one.`
    };
  }

  const available = activeBUs.map(b => `${b.code} (${b.name})`).join(', ');
  return {
    error: `Could not find active Business Unit "${identifier}". Available active BUs: ${available || 'none'}.`
  };
}

/**
 * Matches an eligible project for task entry by ID, code, shortName, or name.
 * Enforces RBAC via getEligibleProjectsForTaskEntry.
 */
export function findMatchingProject(
  identifier: string,
  projects: Project[],
  buId: string | undefined,
  user: User
): { project?: Project; error?: string } {
  const raw = identifier.trim().toLowerCase();
  if (!raw || ['none', 'no project', 'general', 'n/a'].includes(raw)) {
    return {};
  }

  const allEligible = getEligibleProjectsForTaskEntry(projects, undefined, user);
  const scopedEligible = buId ? allEligible.filter(p => p.buId === buId) : allEligible;
  const searchPool = scopedEligible.length > 0 ? scopedEligible : allEligible;

  const exact = searchPool.find(
    p =>
      p.id.toLowerCase() === raw ||
      p.code.trim().toLowerCase() === raw ||
      (p.shortName || '').trim().toLowerCase() === raw ||
      p.name.trim().toLowerCase() === raw
  );
  if (exact) {
    if (buId && exact.buId !== buId) {
      return {
        error: `Project ${exact.code} (${exact.name}) belongs to another Business Unit.`
      };
    }
    return { project: exact };
  }

  const partial = searchPool.filter(
    p =>
      p.code.trim().toLowerCase().includes(raw) ||
      (p.shortName || '').trim().toLowerCase().includes(raw) ||
      p.name.trim().toLowerCase().includes(raw)
  );

  if (partial.length === 1) {
    if (buId && partial[0].buId !== buId) {
      return {
        error: `Project ${partial[0].code} (${partial[0].name}) belongs to a different Business Unit.`
      };
    }
    return { project: partial[0] };
  }

  if (partial.length > 1) {
    return {
      error: `Multiple projects match "${identifier}": ${partial.map(p => `${p.code} - ${p.name}`).join(', ')}. Please specify the exact project code.`
    };
  }

  const available = (buId ? scopedEligible : allEligible)
    .slice(0, 8)
    .map(p => `${p.code} (${p.name})`)
    .join(', ');
  return {
    error: `Project "${identifier}" is not eligible or not assigned to you.${available ? ` Eligible projects: ${available}.` : ''}`
  };
}

function isValidYyyyMmDd(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function isValidHhMm(val: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim());
}

/**
 * Resolves and validates raw Gemini `add_task` tool arguments against live workspace data and historical defaults.
 */
export function resolveBotTaskInput(
  args: AddTaskToolArgs,
  context: BotToolResolutionContext
):
  | {
      ok: true;
      taskInput: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'updatedBy'>;
      meta: { buCode: string; buName: string; projectCode?: string; projectName?: string };
    }
  | { ok: false; error: string } {
  const title = (args.title || '').trim();
  if (!title) {
    return { ok: false, error: 'Task title is required.' };
  }

  const activeBUs = context.businessUnits.filter(b => b.active);
  if (activeBUs.length === 0) {
    return { ok: false, error: 'No active Business Units exist in the portal.' };
  }

  // Check learned historical presets matching the normalized title
  const frequentPresets = getFrequentlyUsedTasks(context.tasks, context.currentUser.id, {
    businessUnits: context.businessUnits,
    projects: context.projects,
    user: context.currentUser,
    limit: 25
  });
  const matchingPreset = frequentPresets.find(
    p => p.title.trim().toLowerCase() === title.toLowerCase()
  );

  // 1. Resolve BU if explicitly specified
  let resolvedBu: BusinessUnit | undefined;
  if (args.buIdentifier && args.buIdentifier.trim()) {
    const buRes = findMatchingBusinessUnit(args.buIdentifier, context.businessUnits);
    if (buRes.error) return { ok: false, error: buRes.error };
    resolvedBu = buRes.bu;
  }

  // 2. Resolve Project if specified
  let resolvedProject: Project | undefined;
  if (args.projectIdentifier && args.projectIdentifier.trim()) {
    const projRes = findMatchingProject(
      args.projectIdentifier,
      context.projects,
      resolvedBu?.id,
      context.currentUser
    );
    if (projRes.error) return { ok: false, error: projRes.error };
    resolvedProject = projRes.project;
    if (resolvedProject && !resolvedBu) {
      resolvedBu = activeBUs.find(b => b.id === resolvedProject!.buId);
    }
  }

  // 3. Fallback BU resolution from historical preset or lastUsedBuId or single active BU
  if (!resolvedBu && matchingPreset) {
    resolvedBu = activeBUs.find(b => b.id === matchingPreset.buId);
  }
  if (!resolvedBu && context.lastUsedBuId) {
    resolvedBu = activeBUs.find(b => b.id === context.lastUsedBuId);
  }
  if (!resolvedBu && activeBUs.length === 1) {
    resolvedBu = activeBUs[0];
  }

  if (!resolvedBu) {
    return {
      ok: false,
      error: `Please specify which Business Unit this task belongs to (${activeBUs.map(b => b.code).join(', ')}).`
    };
  }

  // If project wasn't provided explicitly, inherit from matching preset when BU matches
  if (!resolvedProject && !args.projectIdentifier && matchingPreset?.projectId && matchingPreset.buId === resolvedBu.id) {
    const eligible = getEligibleProjectsForTaskEntry(
      context.projects,
      resolvedBu.id,
      context.currentUser
    );
    resolvedProject = eligible.find(p => p.id === matchingPreset.projectId);
  }

  // 4. Date validation
  const dateStr = args.date?.trim() || context.todayDate || toDhakaDateString();
  if (!isValidYyyyMmDd(dateStr)) {
    return {
      ok: false,
      error: `Invalid date "${args.date}". Expected format YYYY-MM-DD.`
    };
  }

  // 5. Duration / Time range resolution
  const startTime = args.startTime?.trim();
  const endTime = args.endTime?.trim();
  let durationMinutes = 0;

  if (startTime || endTime) {
    if (!startTime || !endTime || !isValidHhMm(startTime) || !isValidHhMm(endTime)) {
      return {
        ok: false,
        error: 'Both startTime and endTime must be valid 24-hour HH:mm times (e.g. 09:00 and 10:30).'
      };
    }
    durationMinutes = calculateDurationFromTimes(startTime, endTime);
    if (durationMinutes <= 0) {
      return {
        ok: false,
        error: `End time (${endTime}) must be after start time (${startTime}).`
      };
    }
  } else if (typeof args.durationMinutes === 'number' && !isNaN(args.durationMinutes)) {
    durationMinutes = Math.round(args.durationMinutes);
  } else if (matchingPreset) {
    durationMinutes = matchingPreset.durationMinutes;
  }

  if (durationMinutes <= 0 || durationMinutes > 1440) {
    return {
      ok: false,
      error:
        'Please specify a valid duration in minutes (1–1440) or start/end times (HH:mm).'
    };
  }

  const description =
    args.description !== undefined
      ? args.description.trim()
      : matchingPreset?.description || '';

  const billable =
    typeof args.billable === 'boolean'
      ? args.billable
      : matchingPreset
      ? matchingPreset.billable
      : true;

  return {
    ok: true,
    taskInput: {
      userId: context.currentUser.id,
      date: dateStr,
      startTime: startTime && endTime ? startTime : undefined,
      endTime: startTime && endTime ? endTime : undefined,
      durationMinutes,
      title: title.slice(0, 200),
      description: description.slice(0, 2000),
      buId: resolvedBu.id,
      projectId: resolvedProject?.id,
      billable
    },
    meta: {
      buCode: resolvedBu.code,
      buName: resolvedBu.name,
      projectCode: resolvedProject?.code,
      projectName: resolvedProject?.name
    }
  };
}

/**
 * Resolves and validates Gemini `start_live_timer` tool arguments.
 */
export function resolveBotTimerInput(
  args: StartTimerToolArgs,
  context: BotToolResolutionContext
):
  | {
      ok: true;
      timerInput: {
        title: string;
        description?: string;
        buId: string;
        projectId?: string;
        billable: boolean;
        userId: string;
      };
      meta: { buCode: string; projectCode?: string };
    }
  | { ok: false; error: string } {
  const guard = canStartNewTimer(
    context.activeTimers,
    context.currentUser.id,
    MAX_PARALLEL_TIMERS
  );
  if (!guard.allowed) {
    return { ok: false, error: guard.reason || 'Parallel timer limit reached.' };
  }

  const title = (args.title || '').trim();
  if (!title) {
    return { ok: false, error: 'Task title is required to start a live timer.' };
  }

  const activeBUs = context.businessUnits.filter(b => b.active);
  let resolvedBu: BusinessUnit | undefined;

  if (args.buIdentifier?.trim()) {
    const buRes = findMatchingBusinessUnit(args.buIdentifier, context.businessUnits);
    if (buRes.error) return { ok: false, error: buRes.error };
    resolvedBu = buRes.bu;
  }

  let resolvedProject: Project | undefined;
  if (args.projectIdentifier?.trim()) {
    const projRes = findMatchingProject(
      args.projectIdentifier,
      context.projects,
      resolvedBu?.id,
      context.currentUser
    );
    if (projRes.error) return { ok: false, error: projRes.error };
    resolvedProject = projRes.project;
    if (resolvedProject && !resolvedBu) {
      resolvedBu = activeBUs.find(b => b.id === resolvedProject!.buId);
    }
  }

  const frequentPresets = getFrequentlyUsedTasks(context.tasks, context.currentUser.id, {
    businessUnits: context.businessUnits,
    projects: context.projects,
    user: context.currentUser,
    limit: 25
  });
  const matchingPreset = frequentPresets.find(
    p => p.title.trim().toLowerCase() === title.toLowerCase()
  );

  if (!resolvedBu && matchingPreset) {
    resolvedBu = activeBUs.find(b => b.id === matchingPreset.buId);
  }
  if (!resolvedBu && context.lastUsedBuId) {
    resolvedBu = activeBUs.find(b => b.id === context.lastUsedBuId);
  }
  if (!resolvedBu && activeBUs.length === 1) {
    resolvedBu = activeBUs[0];
  }
  if (!resolvedBu) {
    return {
      ok: false,
      error: `Please specify which Business Unit to start the timer under (${activeBUs.map(b => b.code).join(', ')}).`
    };
  }

  if (!resolvedProject && !args.projectIdentifier && matchingPreset?.projectId && matchingPreset.buId === resolvedBu.id) {
    const eligible = getEligibleProjectsForTaskEntry(
      context.projects,
      resolvedBu.id,
      context.currentUser
    );
    resolvedProject = eligible.find(p => p.id === matchingPreset.projectId);
  }

  const billable =
    typeof args.billable === 'boolean'
      ? args.billable
      : matchingPreset
      ? matchingPreset.billable
      : true;

  return {
    ok: true,
    timerInput: {
      title: title.slice(0, 200),
      description: args.description?.trim() || matchingPreset?.description || undefined,
      buId: resolvedBu.id,
      projectId: resolvedProject?.id,
      billable,
      userId: context.currentUser.id
    },
    meta: {
      buCode: resolvedBu.code,
      projectCode: resolvedProject?.code
    }
  };
}
