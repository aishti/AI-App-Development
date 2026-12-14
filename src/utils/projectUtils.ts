import { BusinessUnit, Project, ProjectStatus, Task } from '../types';
import { toDhakaDateString } from './timeUtils';

/**
 * Standardized BU-to-project-code prefixes requested for existing BUs.
 * Matched case-insensitively against BusinessUnit code or name.
 */
export const BU_PROJECT_CODE_PREFIXES: Record<string, string> = {
  codexa: 'COD',
  urban: 'Urban',
  polar: 'POL'
};

/**
 * Resolves the canonical project code prefix for a Business Unit.
 * Existing mapping:
 *  - codexa -> COD
 *  - URBAN  -> Urban
 *  - Polar  -> POL
 * Other BUs use their normalized code (short codes preserved up to 4 chars, longer names truncated to 3 uppercase alphanumeric chars).
 */
export function resolveBusinessUnitCodePrefix(
  bu?: Pick<BusinessUnit, 'code' | 'name'> | null
): string {
  if (!bu) return 'PRJ';

  const codeLower = (bu.code || '').trim().toLowerCase();
  const nameLower = (bu.name || '').trim().toLowerCase();

  for (const [key, mappedPrefix] of Object.entries(BU_PROJECT_CODE_PREFIXES)) {
    if (
      codeLower === key ||
      codeLower.startsWith(key) ||
      nameLower === key ||
      nameLower.startsWith(key)
    ) {
      return mappedPrefix;
    }
  }

  const rawSource = (bu.code || bu.name || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!rawSource) return 'PRJ';
  if (rawSource.length <= 4) return rawSource;
  return rawSource.slice(0, 3);
}

/**
 * Sanitizes a user-entered short name into an uppercase code token.
 * Example: "Smart App 2" -> "SMART-APP-2" (capped at 12 chars).
 */
export function sanitizeProjectShortName(shortName: string): string {
  return shortName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 12)
    .replace(/-+$/g, '');
}

/**
 * Checks whether a candidate project code is globally unique across all projects (case-insensitive).
 */
export function isProjectCodeUnique(
  projects: Pick<Project, 'id' | 'code'>[],
  candidateCode: string,
  excludeProjectId?: string
): boolean {
  const normalized = candidateCode.trim().toLowerCase();
  if (!normalized) return false;
  return !projects.some(
    p => p.id !== excludeProjectId && (p.code || '').trim().toLowerCase() === normalized
  );
}

/**
 * Generates a unique project code from the BU prefix and project short name.
 * Format: <PREFIX>-<SHORTNAME> (or <PREFIX>-<SHORTNAME>-02, -03... if already taken).
 * When shortName is blank, falls back to sequential <PREFIX>-001, <PREFIX>-002, etc.
 */
export function generateUniqueProjectCode(params: {
  bu?: Pick<BusinessUnit, 'code' | 'name'> | null;
  shortName: string;
  existingProjects: Pick<Project, 'id' | 'code'>[];
  excludeProjectId?: string;
}): string {
  const prefix = resolveBusinessUnitCodePrefix(params.bu);
  const shortToken = sanitizeProjectShortName(params.shortName || '');

  if (!shortToken) {
    let seq = 1;
    while (true) {
      const candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
      if (isProjectCodeUnique(params.existingProjects, candidate, params.excludeProjectId)) {
        return candidate;
      }
      seq += 1;
    }
  }

  const baseCandidate = `${prefix}-${shortToken}`;
  if (isProjectCodeUnique(params.existingProjects, baseCandidate, params.excludeProjectId)) {
    return baseCandidate;
  }

  let suffix = 2;
  while (true) {
    const candidate = `${baseCandidate}-${String(suffix).padStart(2, '0')}`;
    if (isProjectCodeUnique(params.existingProjects, candidate, params.excludeProjectId)) {
      return candidate;
    }
    suffix += 1;
  }
}

/**
 * Checks whether a project is overdue
 */
export function isProjectOverdue(project: Project, currentDateStr = toDhakaDateString()): boolean {
  if (project.status === 'Completed' || project.status === 'Cancelled') {
    return false;
  }
  if (!project.targetEndDate) {
    return false;
  }
  return project.targetEndDate < currentDateStr;
}

/**
 * Checks whether a user is assigned to a project.
 * A user is assigned if:
 * 1. They are the project owner (ownerUserId === userId), OR
 * 2. They are explicitly listed in project resources (resources.some(r => r.userId === userId))
 */
export function isUserAssignedToProject(project: Project, userId: string): boolean {
  if (project.ownerUserId === userId) return true;
  if (project.resources && project.resources.some(r => r.userId === userId)) return true;
  return false;
}

/**
 * Returns projects that a specific user has permission to view:
 * - Super Admin (aishti@gmail.com) and Bosses have full visibility across all projects
 * - Regular members only see projects to which they are assigned
 */
export function getProjectsVisibleToUser(
  projects: Project[],
  user: { id: string; role: 'admin' | 'boss' | 'member'; email?: string }
): Project[] {
  if (user.role === 'admin' || user.role === 'boss' || user.email?.toLowerCase() === 'aishti@gmail.com') {
    return projects;
  }
  return projects.filter(p => isUserAssignedToProject(p, user.id));
}

/**
 * Returns eligible projects that can be chosen during task entry
 * "Only active projects with status Not Started, In Progress or On Hold appear when adding a task."
 * If user is a regular member, only projects they are assigned to appear.
 */
export function getEligibleProjectsForTaskEntry(
  projects: Project[],
  buId?: string,
  user?: { id: string; role: 'admin' | 'boss' | 'member'; email?: string }
): Project[] {
  const allowedStatuses: ProjectStatus[] = ['Not Started', 'In Progress', 'On Hold'];
  return projects.filter(p => {
    if (!p.active) return false;
    if (!allowedStatuses.includes(p.status)) return false;
    if (buId && p.buId !== buId) return false;
    if (user && user.role === 'member' && user.email?.toLowerCase() !== 'aishti@gmail.com') {
      if (!isUserAssignedToProject(p, user.id)) return false;
    }
    return true;
  });
}

/**
 * Applies business logic rules when project status changes
 * "Setting status to Completed sets % complete to 100 and fills actual end date"
 */
export function applyProjectStatusChange(
  current: Partial<Project>,
  newStatus: ProjectStatus,
  currentDateStr = toDhakaDateString()
): Partial<Project> {
  const updated: Partial<Project> = {
    ...current,
    status: newStatus
  };

  if (newStatus === 'Completed') {
    updated.percentComplete = 100;
    if (!updated.actualEndDate) {
      updated.actualEndDate = currentDateStr;
    }
  } else if (current.status === 'Completed') {
    // If transitioning away from completed, clear actualEndDate if desired or keep
  }

  return updated;
}

/**
 * Calculates total logged hours for a project across tasks
 */
export function calculateProjectLoggedMinutes(projectId: string, tasks: Task[]): number {
  return tasks
    .filter(t => t.projectId === projectId)
    .reduce((sum, t) => sum + (t.durationMinutes || 0), 0);
}

/**
 * Calculates budget used percentage
 */
export function calculateBudgetUsage(
  loggedMinutes: number,
  budgetHours?: number
): { loggedHours: number; budgetHours?: number; percentageUsed: number } {
  const loggedHours = loggedMinutes / 60;
  if (!budgetHours || budgetHours <= 0) {
    return { loggedHours, budgetHours, percentageUsed: 0 };
  }
  const percentageUsed = Math.round((loggedHours / budgetHours) * 100);
  return { loggedHours, budgetHours, percentageUsed };
}

/**
 * Checks if a user role is permitted to add new projects.
 * Admin, Boss, and Member roles can all create new projects.
 */
export function canCreateProject(role: 'admin' | 'boss' | 'member'): boolean {
  return role === 'admin' || role === 'boss' || role === 'member';
}

/**
 * Normalizes a new project payload before saving:
 * - Trims code and optional shortName
 * - Defaults ownerUserId to the creator if unspecified.
 * - For members, strips custom per-hour rate overrides on resources (rate overrides remain Boss/Admin only)
 *   and ensures the creator remains assigned/owner so the created project stays visible to them.
 */
export function prepareNewProjectInput(
  projectData: Omit<Project, 'id'>,
  creator: { id: string; role: 'admin' | 'boss' | 'member'; designation?: string; email?: string }
): Omit<Project, 'id'> {
  const canModifyRates =
    creator.role === 'admin' ||
    creator.role === 'boss' ||
    creator.email?.toLowerCase() === 'aishti@gmail.com';

  const ownerUserId = projectData.ownerUserId || creator.id;
  let resources = (projectData.resources || []).map(r => {
    const sanitized = { ...r };
    if (!canModifyRates) {
      delete sanitized.ratePerHour;
    }
    return sanitized;
  });

  const isCreatorAssigned =
    ownerUserId === creator.id || resources.some(r => r.userId === creator.id);

  if (!canModifyRates && !isCreatorAssigned) {
    resources = [
      ...resources,
      {
        userId: creator.id,
        designation: creator.designation || 'Team Member',
        budgetHours: 0
      }
    ];
  }

  const trimmedShort = projectData.shortName?.trim();

  return {
    ...projectData,
    code: projectData.code.trim(),
    shortName: trimmedShort ? trimmedShort : undefined,
    ownerUserId,
    resources
  };
}

