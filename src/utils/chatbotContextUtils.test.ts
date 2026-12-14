import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkspaceLearningSummary,
  findMatchingBusinessUnit,
  findMatchingProject,
  resolveBotTaskInput,
  resolveBotTimerInput
} from './chatbotContextUtils';
import { DEFAULT_WORK_SCHEDULE } from './timeUtils';
import { ActiveTimer, BusinessUnit, Project, Task, User } from '../types';

const memberUser: User = {
  id: 'u-member',
  name: 'Tariqul Member',
  email: 'tariqul@example.com',
  role: 'member',
  designation: 'Full Stack Developer',
  active: true
};

const sampleBUs: BusinessUnit[] = [
  { id: 'bu-polar', code: 'Polar', name: 'Polar Ice Cream', color: '#0ea5e9', active: true },
  { id: 'bu-codexa', code: 'COD', name: 'Codexa Solutions', color: '#6366f1', active: true },
  { id: 'bu-old', code: 'OLD', name: 'Legacy BU', color: '#64748b', active: false }
];

const sampleProjects: Project[] = [
  {
    id: 'p-1',
    name: 'SCM - ERP - Apsis',
    shortName: 'SCM',
    code: 'POL-002',
    buId: 'bu-polar',
    status: 'In Progress',
    percentComplete: 45,
    startDate: '2026-01-01',
    targetEndDate: '2026-12-31',
    ownerUserId: 'u-boss',
    resources: [{ userId: 'u-member', budgetHours: 80 }],
    active: true
  },
  {
    id: 'p-secret',
    name: 'Executive Billing Core',
    shortName: 'EBC',
    code: 'COD-999',
    buId: 'bu-codexa',
    status: 'In Progress',
    percentComplete: 20,
    startDate: '2026-01-01',
    targetEndDate: '2026-12-31',
    ownerUserId: 'u-boss',
    resources: [],
    active: true
  },
  {
    id: 'p-done',
    name: 'Archived Portal',
    shortName: 'ARC',
    code: 'COD-001',
    buId: 'bu-codexa',
    status: 'Completed',
    percentComplete: 100,
    startDate: '2025-01-01',
    targetEndDate: '2025-12-31',
    ownerUserId: 'u-member',
    resources: [],
    active: true
  }
];

const sampleTasks: Task[] = [
  {
    id: 't-1',
    userId: 'u-member',
    date: '2026-11-17',
    durationMinutes: 25,
    title: 'Daily Meetup',
    description: 'Morning standup call',
    buId: 'bu-polar',
    projectId: 'p-1',
    billable: false,
    createdAt: '2026-11-17 09:30:00'
  },
  {
    id: 't-2',
    userId: 'u-member',
    date: '2026-11-18',
    durationMinutes: 30,
    title: 'Daily Meetup',
    description: 'Morning sync with QA',
    buId: 'bu-polar',
    projectId: 'p-1',
    billable: false,
    createdAt: '2026-11-18 09:30:00'
  },
  {
    id: 't-3',
    userId: 'u-member',
    date: '2026-11-18',
    durationMinutes: 90,
    title: 'API Integration',
    buId: 'bu-codexa',
    billable: true,
    createdAt: '2026-11-18 11:00:00'
  }
];

test('chatbotContextUtils: buildWorkspaceLearningSummary learns active BUs, scoped projects, history and today minutes', () => {
  const fixedNowMs = new Date('2026-11-18T06:00:00Z').getTime(); // 12:00 Asia/Dhaka on 2026-11-18
  const summary = buildWorkspaceLearningSummary({
    currentUser: memberUser,
    businessUnits: sampleBUs,
    projects: sampleProjects,
    tasks: sampleTasks,
    activeTimers: [],
    workSchedule: DEFAULT_WORK_SCHEDULE,
    lastUsedBuId: 'bu-polar',
    lastUsedProjectId: 'p-1',
    nowMs: fixedNowMs
  });

  assert.equal(summary.todayDate, '2026-11-18');
  assert.equal(summary.businessUnits.length, 2); // excludes inactive bu-old
  assert.equal(summary.eligibleProjects.length, 1); // excludes unassigned COD-999 and Completed COD-001
  assert.equal(summary.eligibleProjects[0].code, 'POL-002');
  assert.equal(summary.todayLoggedMinutes, 120); // 30 + 90 on 2026-11-18
  assert.equal(summary.todayTaskCount, 2);
  assert.equal(summary.frequentTasks[0].title, 'Daily Meetup');
  assert.equal(summary.frequentTasks[0].count, 2);
  assert.equal(summary.recentTasks[0].title, 'API Integration');
});

test('chatbotContextUtils: findMatchingBusinessUnit and findMatchingProject enforce active & RBAC rules', () => {
  const buByCode = findMatchingBusinessUnit('cod', sampleBUs);
  assert.equal(buByCode.bu?.id, 'bu-codexa');

  const buInactive = findMatchingBusinessUnit('OLD', sampleBUs);
  assert.ok(buInactive.error);

  const projAllowed = findMatchingProject('POL-002', sampleProjects, 'bu-polar', memberUser);
  assert.equal(projAllowed.project?.id, 'p-1');

  const projForbidden = findMatchingProject('COD-999', sampleProjects, 'bu-codexa', memberUser);
  assert.ok(projForbidden.error);

  const projCompleted = findMatchingProject('COD-001', sampleProjects, 'bu-codexa', memberUser);
  assert.ok(projCompleted.error);
});

test('chatbotContextUtils: resolveBotTaskInput resolves explicit times, project-inferred BU, and historical task defaults', () => {
  const baseCtx = {
    currentUser: memberUser,
    businessUnits: sampleBUs,
    projects: sampleProjects,
    tasks: sampleTasks,
    activeTimers: [],
    lastUsedBuId: 'bu-polar',
    todayDate: '2026-11-18'
  };

  // Case 1: Only title matching frequent historical task inherits BU, project, latest duration (30), billable (false), description
  const learnedRes = resolveBotTaskInput({ title: 'daily meetup' }, baseCtx);
  assert.equal(learnedRes.ok, true);
  if (learnedRes.ok) {
    assert.equal(learnedRes.taskInput.buId, 'bu-polar');
    assert.equal(learnedRes.taskInput.projectId, 'p-1');
    assert.equal(learnedRes.taskInput.durationMinutes, 30);
    assert.equal(learnedRes.taskInput.billable, false);
    assert.equal(learnedRes.taskInput.date, '2026-11-18');
  }

  // Case 2: Start/End time calculates exact minutes and infers BU from project identifier
  const timedRes = resolveBotTaskInput(
    {
      title: 'SCM Deployment Check',
      projectIdentifier: 'SCM',
      startTime: '14:00',
      endTime: '15:45',
      date: '2026-11-19'
    },
    baseCtx
  );
  assert.equal(timedRes.ok, true);
  if (timedRes.ok) {
    assert.equal(timedRes.taskInput.buId, 'bu-polar');
    assert.equal(timedRes.taskInput.projectId, 'p-1');
    assert.equal(timedRes.taskInput.durationMinutes, 105);
    assert.equal(timedRes.taskInput.date, '2026-11-19');
    assert.equal(timedRes.taskInput.startTime, '14:00');
    assert.equal(timedRes.taskInput.endTime, '15:45');
  }

  // Case 3: Novel task with missing duration fails cleanly instead of silently inventing minutes
  const missingDurationRes = resolveBotTaskInput(
    { title: 'Brand New Ad-hoc Review', buIdentifier: 'COD' },
    baseCtx
  );
  assert.equal(missingDurationRes.ok, false);
});

test('chatbotContextUtils: resolveBotTimerInput enforces MAX_PARALLEL_TIMERS limit', () => {
  const running: ActiveTimer[] = [1, 2, 3].map(n => ({
    id: `tm-${n}`,
    userId: 'u-member',
    title: `Task ${n}`,
    buId: 'bu-polar',
    billable: true,
    startedAtMs: Date.now() - 1000,
    startDate: '2026-11-18',
    startTime: '10:00',
    createdAt: '2026-11-18 10:00:00'
  }));

  const blocked = resolveBotTimerInput(
    { title: '4th Parallel Task', buIdentifier: 'Polar' },
    {
      currentUser: memberUser,
      businessUnits: sampleBUs,
      projects: sampleProjects,
      tasks: sampleTasks,
      activeTimers: running
    }
  );
  assert.equal(blocked.ok, false);

  const allowed = resolveBotTimerInput(
    { title: 'Database Tuning', buIdentifier: 'Codexa' },
    {
      currentUser: memberUser,
      businessUnits: sampleBUs,
      projects: sampleProjects,
      tasks: sampleTasks,
      activeTimers: running.slice(0, 2)
    }
  );
  assert.equal(allowed.ok, true);
  if (allowed.ok) {
    assert.equal(allowed.timerInput.buId, 'bu-codexa');
  }
});
