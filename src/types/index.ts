export type CurrencyMode = 'BDT' | 'USD';

export const DESIGNATIONS = [
  'Senior Project Manager',
  'Lead Solution Architect',
  'Lead Software Engineer',
  'Senior Software Engineer',
  'Full Stack Developer',
  'QA Automation Engineer',
  'UI/UX Product Designer',
  'Junior Software Engineer',
  'DevOps & Cloud Engineer'
] as const;

export type Designation = typeof DESIGNATIONS[number] | string;

export const SUPER_ADMIN_EMAIL = 'aishti@gmail.com';
export const DEFAULT_USER_PASSWORD = 'Team_Code_2026';

export type UserRole = 'admin' | 'boss' | 'member';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  designation?: string;
  phone?: string;
  notes?: string;
  active: boolean;
  avatar?: string;
  passwordChangedAt?: string;
}

export interface BusinessUnit {
  id: string;
  name: string;
  code: string;
  color: string;
  active: boolean;
}

export type ProjectStatus = 'Not Started' | 'In Progress' | 'On Hold' | 'Completed' | 'Cancelled';

export interface ProjectResource {
  userId: string;
  designation?: string;
  budgetHours: number;
  ratePerHour?: number; // Custom rate in BDT/hr. If undefined/empty, falls back to designation/project default rate.
}

export interface Project {
  id: string;
  name: string;
  shortName?: string;
  code: string;
  buId: string;
  status: ProjectStatus;
  percentComplete: number; // 0 - 100
  startDate: string; // YYYY-MM-DD
  targetEndDate: string; // YYYY-MM-DD
  actualEndDate?: string; // YYYY-MM-DD
  budgetHours?: number;
  ownerUserId: string;
  resources?: ProjectResource[];
  active: boolean;
}

export interface Rate {
  id: string;
  amountPerHour: number; // In BDT
  effectiveFrom: string; // YYYY-MM-DD
  scope: 'default' | string; // 'default' or projectId
  designation?: string; // Optional designation scope. If undefined or 'all', applies to all designations in scope.
}

export interface ExchangeRateConfig {
  bdtPerUsd: number; // e.g. 120 (1 USD = 120 BDT)
  updatedAt?: string;
  updatedBy?: string;
}

export interface Holiday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
}

export type DayScheduleType = 'working' | 'half_day' | 'non_working';

export interface WorkScheduleConfig {
  startDayIndex: number; // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat (Default 6: Saturday)
  defaultFullDayHours: number; // e.g. 8
  defaultHalfDayHours: number; // e.g. 4
  standardHours?: number; // alias for defaultFullDayHours
  halfDayHours?: number; // alias for defaultHalfDayHours
  days: Record<number, DayScheduleType>; // Map of day index 0..6 to schedule type
  updatedAt?: string;
  updatedBy?: string;
}

export interface Task {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  durationMinutes: number;
  title: string;
  description?: string;
  buId: string;
  projectId?: string;
  billable: boolean;
  billableChangedByAdmin?: boolean;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const MAX_PARALLEL_TIMERS = 3;

export interface ActiveTimer {
  id: string;
  userId: string;
  title: string;
  description?: string;
  buId: string;
  projectId?: string;
  billable: boolean;
  startedAtMs: number;
  startDate: string; // YYYY-MM-DD in Asia/Dhaka when started
  startTime: string; // HH:mm in Asia/Dhaka when started
  createdAt: string;
}

export interface TaskTemplate {
  id: string;
  userId: string;
  name: string; // Template display label
  title: string;
  description?: string;
  buId: string;
  projectId?: string;
  defaultDurationMinutes?: number;
  billable: boolean;
  usageCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  entity: 'task' | 'project' | 'user' | 'rate' | 'bu' | 'holiday';
  entityId: string;
  field: string;
  oldValue: string;
  newValue: string;
  changedBy: string;
  changedAt: string;
}

export type CalendarViewType = 'month' | 'week' | 'day';

export interface ReportFilter {
  dateRangePreset: 'today' | 'this_week' | 'this_month' | 'last_month' | 'custom';
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  selectedUserIds: string[]; // empty means all if admin, or restricted to current user
  buId?: string; // 'all' or specific
  projectId?: string; // 'all' or specific
  billableFilter: 'all' | 'billable' | 'non_billable';
}
