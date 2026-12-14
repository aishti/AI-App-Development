import { BusinessUnit, Project, Task, TaskTemplate, User } from '../types';
import { getEligibleProjectsForTaskEntry } from './projectUtils';
import { stripUndefinedFields } from './firestoreUtils';

export interface FrequentTaskPreset {
  key: string;
  title: string;
  description: string;
  buId: string;
  buCode: string;
  projectId?: string;
  projectCode?: string;
  durationMinutes: number;
  billable: boolean;
  count: number;
  lastDate: string;
}

export interface ResolvedTaskTemplate extends TaskTemplate {
  buCode: string;
  buName: string;
  projectCode?: string;
  projectName?: string;
}

/**
 * Validates and prepares a saved TaskTemplate record matching firebase-blueprint constraints.
 * Prevents duplicate title + description + BU + project templates by updating an existing match when appropriate.
 */
export function validateAndPrepareTaskTemplate(
  input: {
    id?: string;
    userId: string;
    name?: string;
    title: string;
    description?: string;
    buId: string;
    projectId?: string;
    defaultDurationMinutes?: number;
    billable?: boolean;
  },
  existingTemplates: TaskTemplate[],
  options: {
    businessUnits: BusinessUnit[];
    projects: Project[];
    user?: User;
    nowIso?: string;
  }
):
  | { ok: true; template: TaskTemplate; isUpdate: boolean }
  | { ok: false; error: string } {
  const cleanTitle = (input.title || '').trim().slice(0, 200);
  const cleanDescription = (input.description || '').trim().slice(0, 2000);
  const cleanName = (input.name?.trim() || cleanTitle || cleanDescription).slice(0, 100);

  if (!cleanTitle && !cleanDescription) {
    return {
      ok: false,
      error: 'Enter at least a task title or description before saving a template.'
    };
  }
  const effectiveTitle = cleanTitle || cleanDescription.slice(0, 200);

  if (!input.userId) {
    return { ok: false, error: 'User account is required to save a template.' };
  }

  const bu = options.businessUnits.find(b => b.id === input.buId && b.active);
  if (!bu) {
    return { ok: false, error: 'Please select an active Business Unit for this template.' };
  }

  let resolvedProjectId: string | undefined;
  if (input.projectId) {
    const eligibleProjects = getEligibleProjectsForTaskEntry(
      options.projects,
      bu.id,
      options.user
    );
    const matchingProject = eligibleProjects.find(p => p.id === input.projectId);
    if (!matchingProject) {
      return {
        ok: false,
        error: 'Selected project is not active or not assigned under this Business Unit.'
      };
    }
    resolvedProjectId = matchingProject.id;
  }

  const parsedDuration =
    typeof input.defaultDurationMinutes === 'number' && !isNaN(input.defaultDurationMinutes)
      ? Math.round(input.defaultDurationMinutes)
      : undefined;
  const cleanDuration =
    parsedDuration && parsedDuration > 0 && parsedDuration <= 1440 ? parsedDuration : undefined;

  const nowIso = (options.nowIso || new Date().toISOString()).slice(0, 40);

  // Check if editing by explicit ID or matching identical combo (case-insensitive) for this user
  const byId = input.id
    ? existingTemplates.find(t => t.id === input.id && t.userId === input.userId)
    : undefined;
  const byCombo = existingTemplates.find(
    t =>
      t.userId === input.userId &&
      t.title.trim().toLowerCase() === effectiveTitle.toLowerCase() &&
      (t.description || '').trim().toLowerCase() === cleanDescription.toLowerCase() &&
      t.buId === bu.id &&
      (t.projectId || '') === (resolvedProjectId || '')
  );
  const existing = byId || byCombo;

  const template: TaskTemplate = stripUndefinedFields({
    id:
      existing?.id ||
      `tpl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    userId: input.userId,
    name: cleanName,
    title: effectiveTitle,
    description: cleanDescription || undefined,
    buId: bu.id,
    projectId: resolvedProjectId,
    defaultDurationMinutes: cleanDuration,
    billable: typeof input.billable === 'boolean' ? input.billable : true,
    usageCount: existing?.usageCount ?? 0,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso
  });

  return {
    ok: true,
    template,
    isUpdate: Boolean(existing)
  };
}

/**
 * Returns saved TaskTemplates owned by `userId`, enriched with BU & project metadata
 * and sorted by most frequently inserted (`usageCount` desc), then most recently updated.
 */
export function getUserTaskTemplates(
  templates: TaskTemplate[],
  userId: string,
  options?: {
    businessUnits?: BusinessUnit[];
    projects?: Project[];
    user?: User;
  }
): ResolvedTaskTemplate[] {
  if (!userId || !Array.isArray(templates) || templates.length === 0) return [];

  const businessUnits = options?.businessUnits;
  const projects = options?.projects;

  const activeBuMap = new Map<string, BusinessUnit>();
  if (businessUnits && businessUnits.length > 0) {
    businessUnits.forEach(bu => {
      if (bu.active) activeBuMap.set(bu.id, bu);
    });
  }

  const eligibleProjectMap = new Map<string, Project>();
  if (projects && projects.length > 0) {
    const eligible = getEligibleProjectsForTaskEntry(projects, undefined, options?.user);
    eligible.forEach(p => eligibleProjectMap.set(p.id, p));
  }

  const resolved: ResolvedTaskTemplate[] = [];

  templates.forEach(tpl => {
    if (tpl.userId !== userId) return;
    if (businessUnits && businessUnits.length > 0 && !activeBuMap.has(tpl.buId)) {
      return;
    }

    const bu = activeBuMap.get(tpl.buId);
    const validProj =
      tpl.projectId && projects && projects.length > 0
        ? eligibleProjectMap.get(tpl.projectId)
        : undefined;
    const resolvedProjectId =
      projects && projects.length > 0
        ? validProj && validProj.buId === tpl.buId
          ? validProj.id
          : undefined
        : tpl.projectId;

    resolved.push({
      ...tpl,
      projectId: resolvedProjectId,
      buCode: bu?.code || tpl.buId,
      buName: bu?.name || tpl.buId,
      projectCode: validProj && validProj.buId === tpl.buId ? validProj.code : undefined,
      projectName: validProj && validProj.buId === tpl.buId ? validProj.name : undefined
    });
  });

  return resolved.sort((a, b) => {
    const usageDiff = (b.usageCount || 0) - (a.usageCount || 0);
    if (usageDiff !== 0) return usageDiff;
    const updatedCmp = (b.updatedAt || '').localeCompare(a.updatedAt || '');
    if (updatedCmp !== 0) return updatedCmp;
    return (a.name || a.title).localeCompare(b.name || b.title);
  });
}

/**
 * Produces normalized form field values when a user clicks a TaskTemplate in TaskModal.
 */
export function applyTaskTemplateToFormValues(
  template: Pick<
    TaskTemplate,
    'title' | 'description' | 'buId' | 'projectId' | 'defaultDurationMinutes' | 'billable'
  >,
  options?: {
    projects?: Project[];
    user?: User;
    currentBillable?: boolean;
    isBillableLocked?: boolean;
    fallbackDurationMinutes?: number;
  }
): {
  title: string;
  description: string;
  buId: string;
  projectId: string;
  durationMinutes?: number;
  billable: boolean;
} {
  let validProjectId = template.projectId || '';
  if (validProjectId && options?.projects && options.projects.length > 0) {
    const eligible = getEligibleProjectsForTaskEntry(
      options.projects,
      template.buId,
      options.user
    );
    if (!eligible.some(p => p.id === validProjectId)) {
      validProjectId = '';
    }
  }

  return {
    title: template.title,
    description: template.description || '',
    buId: template.buId,
    projectId: validProjectId,
    durationMinutes:
      template.defaultDurationMinutes && template.defaultDurationMinutes > 0
        ? template.defaultDurationMinutes
        : options?.fallbackDurationMinutes,
    billable: options?.isBillableLocked
      ? Boolean(options.currentBillable)
      : Boolean(template.billable)
  };
}

/**
 * Derives a ranked list of frequently used task presets from a user's historical task logs.
 * Groups by case-insensitive title + Business Unit + Project, sorting by usage count desc,
 * then most recent date desc.
 */
export function getFrequentlyUsedTasks(
  tasks: Task[],
  userId: string,
  options?: {
    businessUnits?: BusinessUnit[];
    projects?: Project[];
    user?: User;
    limit?: number;
  }
): FrequentTaskPreset[] {
  if (!userId || !Array.isArray(tasks) || tasks.length === 0) return [];

  const limit = options?.limit ?? 6;
  const businessUnits = options?.businessUnits;
  const projects = options?.projects;

  const activeBuMap = new Map<string, BusinessUnit>();
  if (businessUnits && businessUnits.length > 0) {
    businessUnits.forEach(bu => {
      if (bu.active) activeBuMap.set(bu.id, bu);
    });
  }

  const eligibleProjectMap = new Map<string, Project>();
  if (projects && projects.length > 0) {
    const eligible = getEligibleProjectsForTaskEntry(projects, undefined, options?.user);
    eligible.forEach(p => eligibleProjectMap.set(p.id, p));
  }

  type GroupAccumulator = {
    key: string;
    title: string;
    description: string;
    buId: string;
    buCode: string;
    projectId?: string;
    projectCode?: string;
    durationMinutes: number;
    billable: boolean;
    count: number;
    lastDate: string;
    lastCreatedAt: string;
  };

  const groups = new Map<string, GroupAccumulator>();

  tasks.forEach(task => {
    if (task.userId !== userId) return;
    const trimmedTitle = task.title?.trim();
    if (!trimmedTitle || !task.buId) return;

    // Skip tasks belonging to BUs that no longer exist or are inactive (when BU catalog is provided)
    if (businessUnits && businessUnits.length > 0 && !activeBuMap.has(task.buId)) {
      return;
    }

    const validProj =
      task.projectId && projects && projects.length > 0
        ? eligibleProjectMap.get(task.projectId)
        : undefined;
    const resolvedProjectId =
      projects && projects.length > 0
        ? validProj?.id
        : task.projectId || undefined;

    const groupKey = `${trimmedTitle.toLowerCase()}::${task.buId}::${resolvedProjectId || ''}`;
    const buCode = activeBuMap.get(task.buId)?.code || task.buId;
    const projectCode = validProj?.code;
    const taskDate = task.date || '';
    const taskCreatedAt = task.createdAt || '';

    const existing = groups.get(groupKey);
    if (!existing) {
      groups.set(groupKey, {
        key: groupKey,
        title: trimmedTitle,
        description: task.description?.trim() || '',
        buId: task.buId,
        buCode,
        projectId: resolvedProjectId,
        projectCode,
        durationMinutes: Math.max(1, task.durationMinutes || 60),
        billable: Boolean(task.billable),
        count: 1,
        lastDate: taskDate,
        lastCreatedAt: taskCreatedAt
      });
    } else {
      existing.count += 1;
      const isNewer =
        taskDate > existing.lastDate ||
        (taskDate === existing.lastDate && taskCreatedAt > existing.lastCreatedAt);

      if (isNewer) {
        existing.lastDate = taskDate;
        existing.lastCreatedAt = taskCreatedAt;
        existing.title = trimmedTitle;
        existing.durationMinutes = Math.max(1, task.durationMinutes || existing.durationMinutes);
        existing.billable = Boolean(task.billable);
        if (task.description?.trim()) {
          existing.description = task.description.trim();
        }
      } else if (!existing.description && task.description?.trim()) {
        existing.description = task.description.trim();
      }
    }
  });

  return Array.from(groups.values())
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (b.lastDate !== a.lastDate) return b.lastDate.localeCompare(a.lastDate);
      return a.title.localeCompare(b.title);
    })
    .slice(0, limit)
    .map(({ lastCreatedAt: _ignored, ...preset }) => preset);
}
