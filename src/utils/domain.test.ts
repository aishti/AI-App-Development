import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMinutesToHours,
  formatMinutesDetailed,
  calculateDurationFromTimes,
  checkTaskOverlap,
  checkDailyOvertime,
  isWeekendFriday,
  getWorkWeekDays,
  DEFAULT_WORK_SCHEDULE,
  getDayScheduleType,
  isWeekendOrNonWorking,
  isHalfOfficeDay,
  getExpectedHoursForDate,
  calculateMissingDaysInMonth
} from './timeUtils';
import { WorkScheduleConfig } from '../types';
import {
  getEffectiveRate,
  calculateTaskCharge,
  formatCurrencyBDT,
  formatCurrency,
  convertBDTtoUSD,
  convertUSDtoBDT
} from './rateCalculator';
import {
  isProjectOverdue,
  applyProjectStatusChange,
  getEligibleProjectsForTaskEntry,
  isUserAssignedToProject,
  getProjectsVisibleToUser,
  canCreateProject,
  prepareNewProjectInput,
  resolveBusinessUnitCodePrefix,
  sanitizeProjectShortName,
  isProjectCodeUnique,
  generateUniqueProjectCode
} from './projectUtils';
import { stripUndefinedFields } from './firestoreUtils';
import {
  formatElapsedHMS,
  canStartNewTimer,
  buildActiveTimer,
  finalizeTimerToTaskInput,
  getUserActiveTimers
} from './timerUtils';
import {
  getFrequentlyUsedTasks,
  validateAndPrepareTaskTemplate,
  getUserTaskTemplates,
  applyTaskTemplateToFormValues
} from './taskTemplateUtils';
import { Rate, Project, Task, TaskTemplate, User, BusinessUnit, MAX_PARALLEL_TIMERS } from '../types';

test('timeUtils: formatMinutesToHours and formatMinutesDetailed', () => {
  assert.equal(formatMinutesToHours(90), '1:30');
  assert.equal(formatMinutesToHours(0), '0:00');
  assert.equal(formatMinutesToHours(450), '7:30');

  assert.equal(formatMinutesDetailed(90), '1h 30m');
  assert.equal(formatMinutesDetailed(120), '2 hrs');
  assert.equal(formatMinutesDetailed(45), '45 mins');
});

test('timeUtils: calculateDurationFromTimes', () => {
  assert.equal(calculateDurationFromTimes('09:00', '12:30'), 210); // 3.5 hrs = 210 mins
  assert.equal(calculateDurationFromTimes('13:15', '14:45'), 90);
  assert.equal(calculateDurationFromTimes('10:00', '09:00'), 0); // invalid backwards
});

test('timeUtils: checkTaskOverlap detects conflicting windows', () => {
  const existing = [
    { id: 't1', startTime: '09:00', endTime: '11:00' },
    { id: 't2', startTime: '13:00', endTime: '15:00' }
  ];

  // Overlaps with t1 (10:00 - 12:00)
  assert.equal(checkTaskOverlap(existing, { startTime: '10:00', endTime: '12:00' }), true);

  // Does not overlap (11:00 - 13:00)
  assert.equal(checkTaskOverlap(existing, { startTime: '11:00', endTime: '13:00' }), false);

  // Same task updating itself should not trigger overlap with self
  assert.equal(checkTaskOverlap(existing, { id: 't1', startTime: '09:00', endTime: '11:30' }), false);
});

test('timeUtils: checkDailyOvertime triggers above 10 hours', () => {
  assert.equal(checkDailyOvertime(500, 120), true); // 620 > 600
  assert.equal(checkDailyOvertime(400, 150), false); // 550 <= 600
});

test('timeUtils: work week runs Saturday to Friday and Friday is weekend', () => {
  // Let's test with 2026-10-21 (which is Wednesday)
  const week = getWorkWeekDays('2026-10-21');
  assert.equal(week.length, 7);
  assert.equal(week[0].dayName, 'Saturday');
  assert.equal(week[0].dateStr, '2026-10-17');
  assert.equal(week[6].dayName, 'Friday');
  assert.equal(week[6].dateStr, '2026-10-23');
  assert.equal(week[6].isFriday, true);
  assert.equal(isWeekendFriday('2026-10-23'), true);
  assert.equal(isWeekendFriday('2026-10-20'), false);
});

test('rateCalculator: effective date lookups and charges', () => {
  const mockRates: Rate[] = [
    { id: 'r1', scope: 'default', amountPerHour: 1200, effectiveFrom: '2025-01-01' },
    { id: 'r2', scope: 'default', amountPerHour: 1500, effectiveFrom: '2026-06-01' },
    { id: 'r3', scope: 'proj-special', amountPerHour: 2000, effectiveFrom: '2026-01-01' },
    { id: 'r4', scope: 'proj-special', amountPerHour: 2500, effectiveFrom: '2026-09-01' },
  ];

  // Old date default: 2025-05-10 -> 1200
  const rateOld = getEffectiveRate('2025-05-10', undefined, mockRates);
  assert.equal(rateOld.amountPerHour, 1200);

  // New date default: 2026-07-15 -> 1500
  const rateNew = getEffectiveRate('2026-07-15', undefined, mockRates);
  assert.equal(rateNew.amountPerHour, 1500);

  // Project-specific before Sept: 2026-03-01 -> 2000
  const rateProjEarly = getEffectiveRate('2026-03-01', 'proj-special', mockRates);
  assert.equal(rateProjEarly.amountPerHour, 2000);

  // Project-specific after Sept: 2026-10-01 -> 2500
  const rateProjLate = getEffectiveRate('2026-10-01', 'proj-special', mockRates);
  assert.equal(rateProjLate.amountPerHour, 2500);

  // Task charge calculation: 2 hours (120 mins) billable at 2500 = 5000
  const mockTask: Task = {
    id: 'tk1',
    userId: 'u1',
    date: '2026-10-01',
    durationMinutes: 120,
    title: 'Development',
    buId: 'bu1',
    projectId: 'proj-special',
    billable: true
  };
  const charge = calculateTaskCharge(mockTask, mockRates);
  assert.equal(charge, 5000);

  assert.equal(formatCurrencyBDT(5000), '৳5,000.00');
});

test('rateCalculator: hourly billing rates per designation and project', () => {
  const mockRates: Rate[] = [
    { id: 'r-std', scope: 'default', amountPerHour: 1800, effectiveFrom: '2026-01-01' },
    { id: 'r-sr-dev', scope: 'default', amountPerHour: 2200, effectiveFrom: '2026-01-01', designation: 'Senior Software Engineer' },
    { id: 'r-lead', scope: 'default', amountPerHour: 2600, effectiveFrom: '2026-01-01', designation: 'Lead Solution Architect' },
    { id: 'r-prj-sr-dev', scope: 'proj-fin', amountPerHour: 2500, effectiveFrom: '2026-01-01', designation: 'Senior Software Engineer' }
  ];

  // 1. Default designation rate
  const resSr = getEffectiveRate('2026-05-01', undefined, mockRates, 'Senior Software Engineer');
  assert.equal(resSr.amountPerHour, 2200);

  // 2. Project-specific designation rate
  const resPrjSr = getEffectiveRate('2026-05-01', 'proj-fin', mockRates, 'Senior Software Engineer');
  assert.equal(resPrjSr.amountPerHour, 2500);

  // 3. Project without designation override falls back to default designation rate
  const resPrjLead = getEffectiveRate('2026-05-01', 'proj-fin', mockRates, 'Lead Solution Architect');
  assert.equal(resPrjLead.amountPerHour, 2600);

  // 4. Unknown designation falls back to standard default
  const resUnknown = getEffectiveRate('2026-05-01', undefined, mockRates, 'Intern');
  assert.equal(resUnknown.amountPerHour, 1800);
});

test('rateCalculator: project creation & resource planning with custom cost or default cost fallback', () => {
  const mockRates: Rate[] = [
    { id: 'r-std', scope: 'default', amountPerHour: 1800, effectiveFrom: '2026-01-01' },
    { id: 'r-desig-qa', scope: 'default', amountPerHour: 1700, effectiveFrom: '2026-01-01', designation: 'QA Automation Engineer' },
    { id: 'r-desig-dev', scope: 'default', amountPerHour: 2200, effectiveFrom: '2026-01-01', designation: 'Senior Software Engineer' }
  ];

  const mockUsers: User[] = [
    { id: 'u-qa', name: 'Nusrat', email: 'qa@co.com', role: 'member', designation: 'QA Automation Engineer', active: true },
    { id: 'u-dev', name: 'Rahim', email: 'dev@co.com', role: 'member', designation: 'Senior Software Engineer', active: true }
  ];

  const mockProject: Project = {
    id: 'proj-portal',
    name: 'Customer Portal',
    code: 'PRJ-101',
    buId: 'bu1',
    status: 'In Progress',
    percentComplete: 50,
    startDate: '2026-01-01',
    targetEndDate: '2026-12-31',
    ownerUserId: 'u-dev',
    resources: [
      // Resource 1 has explicit custom ratePerHour
      { userId: 'u-qa', designation: 'QA Automation Engineer', budgetHours: 100, ratePerHour: 1950 },
      // Resource 2 has NO custom ratePerHour (undefined) -> must assign default designation cost
      { userId: 'u-dev', designation: 'Senior Software Engineer', budgetHours: 150 }
    ],
    active: true
  };

  // Case 1: Custom rate assigned to project resource
  const rateQa = getEffectiveRate('2026-06-01', mockProject.id, mockRates, 'QA Automation Engineer', 'u-qa', mockProject);
  assert.equal(rateQa.amountPerHour, 1950);
  assert.equal(rateQa.source, 'project_resource');

  // Case 2: No per-hour cost defined on resource -> default designation cost (2200) is assigned!
  const rateDev = getEffectiveRate('2026-06-01', mockProject.id, mockRates, 'Senior Software Engineer', 'u-dev', mockProject);
  assert.equal(rateDev.amountPerHour, 2200);
  assert.equal(rateDev.source, 'default_designation');

  // Task charge calculation using users and project
  const taskDev: Task = {
    id: 't-dev-1',
    userId: 'u-dev',
    date: '2026-06-01',
    durationMinutes: 180, // 3 hours
    title: 'Portal API',
    buId: 'bu1',
    projectId: mockProject.id,
    billable: true
  };
  const devCharge = calculateTaskCharge(taskDev, mockRates, mockUsers, [mockProject]);
  assert.equal(devCharge, 3 * 2200); // 6600 BDT
});

test('rateCalculator: USD currency conversion and dual view formatting', () => {
  const exchangeRate = 120; // 1 USD = 120 BDT

  // 1. Conversion helpers
  assert.equal(convertBDTtoUSD(12000, exchangeRate), 100);
  assert.equal(convertUSDtoBDT(100, exchangeRate), 12000);

  // 2. Format in BDT
  assert.equal(formatCurrency(12000, 'BDT', exchangeRate), '৳12,000.00');

  // 3. Format in USD
  assert.equal(formatCurrency(12000, 'USD', exchangeRate), '$100.00');
  assert.equal(formatCurrency(1800, 'USD', exchangeRate), '$15.00');
});

test('projectUtils: status transitions and eligibility', () => {
  const p: Partial<Project> = {
    id: 'p1',
    name: 'Portal V2',
    status: 'In Progress',
    percentComplete: 60
  };

  const completed = applyProjectStatusChange(p, 'Completed', '2026-10-21');
  assert.equal(completed.status, 'Completed');
  assert.equal(completed.percentComplete, 100);
  assert.equal(completed.actualEndDate, '2026-10-21');

  // Overdue check
  const overdueProject: Project = {
    id: 'p2',
    name: 'Overdue Project',
    code: 'OD-01',
    buId: 'bu-1',
    status: 'In Progress',
    percentComplete: 50,
    startDate: '2026-08-01',
    targetEndDate: '2026-10-15', // Past date relative to 2026-10-21
    ownerUserId: 'u1',
    active: true
  };
  assert.equal(isProjectOverdue(overdueProject, '2026-10-21'), true);

  // Completed project is never overdue even if targetEndDate was in the past
  const completedProject: Project = { ...overdueProject, status: 'Completed' };
  assert.equal(isProjectOverdue(completedProject, '2026-10-21'), false);

  // Task entry eligibility
  const allProjects: Project[] = [
    { ...overdueProject, id: '1', status: 'In Progress', active: true, ownerUserId: 'u1', resources: [{ userId: 'u2', budgetHours: 50 }] },
    { ...overdueProject, id: '2', status: 'Not Started', active: true, ownerUserId: 'u3', resources: [{ userId: 'u4', budgetHours: 30 }] },
    { ...overdueProject, id: '3', status: 'On Hold', active: true, ownerUserId: 'u2' },
    { ...overdueProject, id: '4', status: 'Completed', active: true },
    { ...overdueProject, id: '5', status: 'Cancelled', active: true },
    { ...overdueProject, id: '6', status: 'In Progress', active: false },
  ];
  const eligible = getEligibleProjectsForTaskEntry(allProjects);
  assert.equal(eligible.length, 3);
  assert.deepEqual(eligible.map(e => e.id), ['1', '2', '3']);

  // Project assignment checks
  assert.equal(isUserAssignedToProject(allProjects[0], 'u1'), true, 'u1 is owner');
  assert.equal(isUserAssignedToProject(allProjects[0], 'u2'), true, 'u2 is resource');
  assert.equal(isUserAssignedToProject(allProjects[0], 'u3'), false, 'u3 is not assigned to project 1');

  // Member project visibility: Only assigned projects
  const memberUser: User = { id: 'u2', name: 'Member 2', email: 'm2@test.com', role: 'member', active: true };
  const memberVisible = getProjectsVisibleToUser(allProjects, memberUser);
  assert.deepEqual(memberVisible.map(p => p.id), ['1', '3']);

  // Member eligible task entry projects: Only active + non-completed + assigned
  const memberEligible = getEligibleProjectsForTaskEntry(allProjects, undefined, memberUser);
  assert.deepEqual(memberEligible.map(p => p.id), ['1', '3']);

  // Super Admin visibility: All projects
  const adminUser: User = { id: 'u-admin', name: 'Super Admin', email: 'aishti@gmail.com', role: 'admin', active: true };
  const adminVisible = getProjectsVisibleToUser(allProjects, adminUser);
  assert.equal(adminVisible.length, 6, 'Admin sees all projects');

  // Boss visibility: All projects
  const bossUser: User = { id: 'u-boss', name: 'Boss', email: 'boss@test.com', role: 'boss', active: true };
  const bossVisible = getProjectsVisibleToUser(allProjects, bossUser);
  assert.equal(bossVisible.length, 6, 'Boss sees all projects');
});

test('timeUtils: default Bangladesh work schedule (Saturday start, Friday weekend, Thursday half office)', () => {
  // 2026-10-22 is Thursday (half office), 2026-10-23 is Friday (weekend), 2026-10-24 is Saturday (working)
  const thuSched = getDayScheduleType('2026-10-22', DEFAULT_WORK_SCHEDULE);
  const friSched = getDayScheduleType('2026-10-23', DEFAULT_WORK_SCHEDULE);
  const satSched = getDayScheduleType('2026-10-24', DEFAULT_WORK_SCHEDULE);

  assert.equal(thuSched, 'half_day');
  assert.equal(friSched, 'non_working');
  assert.equal(satSched, 'working');

  assert.equal(isHalfOfficeDay('2026-10-22', DEFAULT_WORK_SCHEDULE), true);
  assert.equal(isWeekendOrNonWorking('2026-10-23', DEFAULT_WORK_SCHEDULE), true);
  assert.equal(isWeekendOrNonWorking('2026-10-24', DEFAULT_WORK_SCHEDULE), false);

  assert.equal(getExpectedHoursForDate('2026-10-22', DEFAULT_WORK_SCHEDULE), 4);
  assert.equal(getExpectedHoursForDate('2026-10-23', DEFAULT_WORK_SCHEDULE), 0);
  assert.equal(getExpectedHoursForDate('2026-10-24', DEFAULT_WORK_SCHEDULE), 8);

  // Week structure starts on Saturday
  const week = getWorkWeekDays('2026-10-21', DEFAULT_WORK_SCHEDULE);
  assert.equal(week.length, 7);
  assert.equal(week[0].dayName, 'Saturday');
  assert.equal(week[0].expectedHours, 8);
  assert.equal(week[5].dayName, 'Thursday');
  assert.equal(week[5].isHalfDay, true);
  assert.equal(week[5].expectedHours, 4);
  assert.equal(week[6].dayName, 'Friday');
  assert.equal(week[6].isWeekend, true);
  assert.equal(week[6].expectedHours, 0);
});

test('timeUtils: user customizable work schedule and missing days evaluation', () => {
  // Custom schedule: Sunday start, Friday and Saturday off (5-day week), Wednesday half day (5 hours)
  const customSchedule: WorkScheduleConfig = {
    startDayIndex: 0, // Sunday
    defaultFullDayHours: 7.5,
    defaultHalfDayHours: 5,
    days: {
      0: 'working',
      1: 'working',
      2: 'working',
      3: 'half_day', // Wed
      4: 'working',
      5: 'non_working', // Fri
      6: 'non_working'  // Sat
    }
  };

  // 2026-10-21 is Wednesday
  assert.equal(getDayScheduleType('2026-10-21', customSchedule), 'half_day');
  assert.equal(getExpectedHoursForDate('2026-10-21', customSchedule), 5);
  // 2026-10-24 is Saturday
  assert.equal(getDayScheduleType('2026-10-24', customSchedule), 'non_working');
  assert.equal(getExpectedHoursForDate('2026-10-24', customSchedule), 0);

  // Missing days calculation:
  // Month: 2026-10, only tasks logged on 2026-10-01 (Thu)
  // Non-working days (Friday & Saturday) are excluded from missing days count
  const mockTasks: Task[] = [
    {
      id: 't1',
      userId: 'u1',
      date: '2026-10-04', // Sun (working)
      durationMinutes: 450,
      title: 'Dev',
      buId: 'bu1',
      billable: true
    }
  ];

  // Up to 2026-10-07 (Wednesday)
  const result = calculateMissingDaysInMonth(
    2026,
    10,
    mockTasks,
    [],
    customSchedule,
    '2026-10-07'
  );

  // Days 1..7:
  // 10-01: Thu (working) -> missing
  // 10-02: Fri (non_working) -> skipped
  // 10-03: Sat (non_working) -> skipped
  // 10-04: Sun (working) -> has task -> not missing
  // 10-05: Mon (working) -> missing
  // 10-06: Tue (working) -> missing
  // 10-07: Wed (half_day) -> missing
  // Total missing should be 4: [2026-10-01, 2026-10-05, 2026-10-06, 2026-10-07]
  assert.equal(result.count, 4);
  assert.deepEqual(result.missingDates, [
    '2026-10-01',
    '2026-10-05',
    '2026-10-06',
    '2026-10-07'
  ]);
});

test('firestoreUtils: stripUndefinedFields removes undefined recursively while preserving falsy primitives', () => {
  const rawTask: Task = {
    id: 'tk-99',
    userId: 'u1',
    date: '2026-11-16',
    startTime: undefined,
    endTime: undefined,
    durationMinutes: 120,
    title: 'General BU Work',
    description: '',
    buId: 'bu-1',
    projectId: undefined,
    billable: false
  };

  const cleanTask = stripUndefinedFields(rawTask);
  assert.equal('startTime' in cleanTask, false);
  assert.equal('endTime' in cleanTask, false);
  assert.equal('projectId' in cleanTask, false);
  assert.equal(cleanTask.billable, false);
  assert.equal(cleanTask.description, '');
  assert.equal(cleanTask.durationMinutes, 120);

  const rawProj: Project = {
    id: 'prj-99',
    name: 'Sanitized Project',
    code: 'PRJ-99',
    buId: 'bu-1',
    status: 'In Progress',
    percentComplete: 0,
    startDate: '2026-11-16',
    targetEndDate: '2026-12-31',
    actualEndDate: undefined,
    budgetHours: undefined,
    ownerUserId: 'u1',
    resources: [
      { userId: 'u1', designation: 'Dev', budgetHours: 40, ratePerHour: undefined },
      { userId: 'u2', designation: 'QA', budgetHours: 20, ratePerHour: 1700 }
    ],
    active: true
  };

  const cleanProj = stripUndefinedFields(rawProj);
  assert.equal('actualEndDate' in cleanProj, false);
  assert.equal('budgetHours' in cleanProj, false);
  assert.equal(cleanProj.percentComplete, 0);
  assert.equal('ratePerHour' in cleanProj.resources![0], false);
  assert.equal(cleanProj.resources![1].ratePerHour, 1700);
});

test('projectUtils: Member and Boss project creation and creator visibility', () => {
  assert.equal(canCreateProject('admin'), true);
  assert.equal(canCreateProject('boss'), true);
  assert.equal(canCreateProject('member'), true);

  const memberUser: User = {
    id: 'u-mem',
    name: 'Hasan Member',
    email: 'member@company.com',
    role: 'member',
    designation: 'Senior Software Engineer',
    active: true
  };

  const bossUser: User = {
    id: 'u-boss',
    name: 'Tariq Boss',
    email: 'boss@company.com',
    role: 'boss',
    designation: 'CEO',
    active: true
  };

  // Member creates project assigning someone else as owner without adding self explicitly:
  // custom ratePerHour must be stripped AND creator stays assigned so project remains visible to member
  const memberInput: Omit<Project, 'id'> = {
    name: 'Member Portal Initiative',
    code: 'PRJ-MEM-1',
    buId: 'bu-1',
    status: 'In Progress',
    percentComplete: 10,
    startDate: '2026-11-16',
    targetEndDate: '2026-12-31',
    ownerUserId: 'u-boss',
    resources: [
      { userId: 'u-boss', designation: 'CEO', budgetHours: 10, ratePerHour: 5000 }
    ],
    active: true
  };

  const preparedMemberProj = prepareNewProjectInput(memberInput, memberUser);
  assert.equal('ratePerHour' in preparedMemberProj.resources![0], false, 'Member cannot set custom ratePerHour');
  assert.equal(
    preparedMemberProj.resources!.some(r => r.userId === memberUser.id),
    true,
    'Member creator remains assigned so they can view and log hours on the project'
  );

  const materializedMemberProj: Project = { ...preparedMemberProj, id: 'prj-mem-1' };
  assert.equal(getProjectsVisibleToUser([materializedMemberProj], memberUser).length, 1);
  assert.equal(getEligibleProjectsForTaskEntry([materializedMemberProj], 'bu-1', memberUser).length, 1);

  // Boss creates project with custom ratePerHour -> preserved cleanly
  const preparedBossProj = prepareNewProjectInput(memberInput, bossUser);
  assert.equal(preparedBossProj.resources![0].ratePerHour, 5000, 'Boss keeps custom ratePerHour');
});

test('projectUtils: BU prefix mapping, short name code generation, and global uniqueness', () => {
  const buCodexa: BusinessUnit = { id: 'bu-c', name: 'Codexa Ltd.', code: 'Codexa', color: '#495af8', active: true };
  const buUrban: BusinessUnit = { id: 'bu-u', name: 'UDDL', code: 'URBAN', color: '#43bd32', active: true };
  const buPolar: BusinessUnit = { id: 'bu-p', name: 'DIIL', code: 'Polar', color: '#eb2424', active: true };
  const buRtm: BusinessUnit = { id: 'bu-r', name: 'RTM', code: 'RTM', color: '#7c65cd', active: true };
  const buInter: BusinessUnit = { id: 'bu-i', name: 'Interstoff', code: 'Interstoff', color: '#c8fc14', active: true };

  // Prefix resolution for existing BUs
  assert.equal(resolveBusinessUnitCodePrefix(buCodexa), 'COD');
  assert.equal(resolveBusinessUnitCodePrefix(buUrban), 'Urban');
  assert.equal(resolveBusinessUnitCodePrefix(buPolar), 'POL');
  assert.equal(resolveBusinessUnitCodePrefix(buRtm), 'RTM');
  assert.equal(resolveBusinessUnitCodePrefix(buInter), 'INT');

  // Short name sanitization
  assert.equal(sanitizeProjectShortName('hrms'), 'HRMS');
  assert.equal(sanitizeProjectShortName('  Net 317_v2 '), 'NET-317-V2');

  const existing: Pick<Project, 'id' | 'code'>[] = [
    { id: 'p1', code: 'COD-001' },
    { id: 'p2', code: 'COD-HRMS' },
    { id: 'p3', code: 'Urban-001' },
    { id: 'p4', code: 'POL-26-001' }
  ];

  // Auto-generate with Short Name
  assert.equal(
    generateUniqueProjectCode({ bu: buCodexa, shortName: 'Portal', existingProjects: existing }),
    'COD-PORTAL'
  );
  assert.equal(
    generateUniqueProjectCode({ bu: buUrban, shortName: 'Net 317', existingProjects: existing }),
    'Urban-NET-317'
  );
  assert.equal(
    generateUniqueProjectCode({ bu: buPolar, shortName: 'Apsis', existingProjects: existing }),
    'POL-APSIS'
  );

  // Collision auto-increment (COD-HRMS already exists -> COD-HRMS-02)
  assert.equal(
    generateUniqueProjectCode({ bu: buCodexa, shortName: 'hrms', existingProjects: existing }),
    'COD-HRMS-02'
  );

  const existingWith02 = [...existing, { id: 'p5', code: 'cod-hrms-02' }];
  assert.equal(
    generateUniqueProjectCode({ bu: buCodexa, shortName: 'HRMS', existingProjects: existingWith02 }),
    'COD-HRMS-03'
  );

  // Blank short name falls back to sequential unique code (COD-001 exists -> COD-002)
  assert.equal(
    generateUniqueProjectCode({ bu: buCodexa, shortName: '', existingProjects: existing }),
    'COD-002'
  );

  // Global uniqueness checks (case-insensitive & edit exclusion)
  assert.equal(isProjectCodeUnique(existing, 'cod-hrms'), false);
  assert.equal(isProjectCodeUnique(existing, '  URBAN-001 '), false);
  assert.equal(isProjectCodeUnique(existing, 'COD-HRMS', 'p2'), true);
  assert.equal(isProjectCodeUnique(existing, 'COD-CRM'), true);
  assert.equal(isProjectCodeUnique(existing, '   '), false);
});

test('timerUtils: elapsed formatting, parallel limit of 3, and finalize to editable Task', () => {
  assert.equal(formatElapsedHMS(0), '00:00:00');
  assert.equal(formatElapsedHMS(65000), '00:01:05');
  assert.equal(formatElapsedHMS(3661000), '01:01:01');
  assert.equal(MAX_PARALLEL_TIMERS, 3);

  const t0 = Date.UTC(2026, 10, 17, 4, 0, 0); // 10:00 Asia/Dhaka
  const timer1 = buildActiveTimer({ title: 'API Work', buId: 'bu-1', projectId: 'p1', billable: true }, 'u1', t0);
  const timer2 = buildActiveTimer({ title: 'DB Review', buId: 'bu-1', billable: false }, 'u1', t0 + 1000);
  const timer3 = buildActiveTimer({ title: 'Client Call', buId: 'bu-2', billable: true }, 'u1', t0 + 2000);
  const otherUserTimer = buildActiveTimer({ title: 'Other User', buId: 'bu-1' }, 'u2', t0 + 3000);

  assert.equal(timer1.startTime, '10:00');
  assert.equal(timer1.startDate, '2026-11-17');

  assert.equal(canStartNewTimer([timer1, timer2], 'u1').allowed, true);
  assert.equal(canStartNewTimer([timer1, timer2, timer3], 'u1').allowed, false);
  assert.equal(canStartNewTimer([timer1, timer2, timer3], 'u1').currentCount, 3);
  assert.equal(canStartNewTimer([timer1, timer2, timer3, otherUserTimer], 'u2').allowed, true);
  assert.equal(getUserActiveTimers([timer3, timer1, otherUserTimer, timer2], 'u1').map(t => t.title).join(','), 'API Work,DB Review,Client Call');

  // Stop timer1 after 47 minutes
  const finalized = finalizeTimerToTaskInput(timer1, t0 + 47 * 60000);
  assert.equal(finalized.durationMinutes, 47);
  assert.equal(finalized.startTime, '10:00');
  assert.equal(finalized.endTime, '10:47');
  assert.equal(finalized.date, '2026-11-17');
  assert.equal(finalized.buId, 'bu-1');
  assert.equal(finalized.projectId, 'p1');
  assert.equal(finalized.billable, true);

  // Brief run (< 30s) clamps safely to >= 1 minute so it persists & remains editable
  const briefFinalized = finalizeTimerToTaskInput(timer2, t0 + 1000 + 12000);
  assert.equal(briefFinalized.durationMinutes, 1);
  assert.equal(briefFinalized.billable, false);
});

test('taskTemplateUtils: getFrequentlyUsedTasks ranks frequent tasks and resolves active BUs & eligible projects', () => {
  const bus: BusinessUnit[] = [
    { id: 'bu-cod', name: 'Codexa Ltd.', code: 'Codexa', color: '#495af8', active: true },
    { id: 'bu-pol', name: 'DIIL', code: 'Polar', color: '#eb2424', active: true },
    { id: 'bu-old', name: 'Archived BU', code: 'OLD', color: '#64748b', active: false }
  ];
  const member: User = { id: 'u1', name: 'Member One', email: 'm1@co.com', role: 'member', active: true };
  const projects: Project[] = [
    {
      id: 'p-apsis',
      name: 'SCM - ERP - Apsis',
      code: 'POL-002',
      buId: 'bu-pol',
      status: 'In Progress',
      percentComplete: 60,
      startDate: '2026-01-01',
      targetEndDate: '2026-12-30',
      ownerUserId: 'u1',
      active: true
    },
    {
      id: 'p-done',
      name: 'Closed Project',
      code: 'COD-099',
      buId: 'bu-cod',
      status: 'Completed',
      percentComplete: 100,
      startDate: '2026-01-01',
      targetEndDate: '2026-06-01',
      ownerUserId: 'u1',
      active: true
    }
  ];

  const historicalTasks: Task[] = [
    { id: 't1', userId: 'u1', date: '2026-11-10', durationMinutes: 25, title: 'Daily Meetup', description: 'Morning sync', buId: 'bu-pol', projectId: 'p-apsis', billable: true, createdAt: '2026-11-10 10:00:00' },
    { id: 't2', userId: 'u1', date: '2026-11-12', durationMinutes: 30, title: 'daily meetup ', description: '', buId: 'bu-pol', projectId: 'p-apsis', billable: false, createdAt: '2026-11-12 10:00:00' },
    { id: 't3', userId: 'u1', date: '2026-11-18', durationMinutes: 20, title: 'Daily Meetup', description: 'Updated scrum', buId: 'bu-pol', projectId: 'p-apsis', billable: true, createdAt: '2026-11-18 10:20:00' },
    { id: 't4', userId: 'u1', date: '2026-11-17', durationMinutes: 60, title: 'Code Review', description: 'PR checks', buId: 'bu-cod', billable: true, createdAt: '2026-11-17 14:00:00' },
    { id: 't5', userId: 'u1', date: '2026-11-11', durationMinutes: 45, title: 'Code Review', buId: 'bu-cod', billable: true, createdAt: '2026-11-11 11:00:00' },
    { id: 't6', userId: 'u1', date: '2026-11-16', durationMinutes: 90, title: 'Completed Proj Task', buId: 'bu-cod', projectId: 'p-done', billable: true },
    { id: 't7', userId: 'u1', date: '2026-11-15', durationMinutes: 30, title: 'Archived BU Task', buId: 'bu-old', billable: true },
    { id: 't8', userId: 'u2', date: '2026-11-18', durationMinutes: 120, title: 'Other User Frequent', buId: 'bu-cod', billable: true },
    { id: 't9', userId: 'u2', date: '2026-11-17', durationMinutes: 120, title: 'Other User Frequent', buId: 'bu-cod', billable: true }
  ];

  const presets = getFrequentlyUsedTasks(historicalTasks, 'u1', {
    businessUnits: bus,
    projects,
    user: member,
    limit: 5
  });

  // Excludes archived BU task and other user's tasks -> 3 distinct presets for u1
  assert.equal(presets.length, 3);
  assert.equal(presets[0].title, 'Daily Meetup');
  assert.equal(presets[0].count, 3);
  assert.equal(presets[0].durationMinutes, 20);
  assert.equal(presets[0].description, 'Updated scrum');
  assert.equal(presets[0].buCode, 'Polar');
  assert.equal(presets[0].projectId, 'p-apsis');
  assert.equal(presets[0].projectCode, 'POL-002');

  assert.equal(presets[1].title, 'Code Review');
  assert.equal(presets[1].count, 2);
  assert.equal(presets[1].durationMinutes, 60);

  // Completed project task keeps BU preset but clears ineligible projectId safely
  assert.equal(presets[2].title, 'Completed Proj Task');
  assert.equal(presets[2].projectId, undefined);

  // Unknown user has empty presets
  assert.equal(getFrequentlyUsedTasks(historicalTasks, 'nonexistent').length, 0);
});

test('taskTemplateUtils: validateAndPrepareTaskTemplate, getUserTaskTemplates, and applyTaskTemplateToFormValues', () => {
  const bus: BusinessUnit[] = [
    { id: 'bu-cod', name: 'Codexa Ltd.', code: 'Codexa', color: '#495af8', active: true },
    { id: 'bu-pol', name: 'DIIL', code: 'Polar', color: '#eb2424', active: true },
    { id: 'bu-old', name: 'Archived BU', code: 'OLD', color: '#64748b', active: false }
  ];
  const member: User = { id: 'u1', name: 'Member One', email: 'm1@co.com', role: 'member', active: true };
  const otherMember: User = { id: 'u2', name: 'Member Two', email: 'm2@co.com', role: 'member', active: true };
  const projects: Project[] = [
    {
      id: 'p-apsis',
      name: 'SCM - ERP - Apsis',
      code: 'POL-002',
      buId: 'bu-pol',
      status: 'In Progress',
      percentComplete: 60,
      startDate: '2026-01-01',
      targetEndDate: '2026-12-30',
      ownerUserId: 'u1',
      active: true
    },
    {
      id: 'p-unassigned',
      name: 'Private Codexa Project',
      code: 'COD-900',
      buId: 'bu-cod',
      status: 'In Progress',
      percentComplete: 25,
      startDate: '2026-01-01',
      targetEndDate: '2026-12-30',
      ownerUserId: 'u2',
      active: true
    }
  ];

  // Reject missing title & description
  const missingTitleRes = validateAndPrepareTaskTemplate(
    { userId: 'u1', title: '  ', description: '', buId: 'bu-pol' },
    [],
    { businessUnits: bus, projects, user: member }
  );
  assert.equal(missingTitleRes.ok, false);

  // Reject inactive BU
  const badBuRes = validateAndPrepareTaskTemplate(
    { userId: 'u1', title: 'Sync', buId: 'bu-old' },
    [],
    { businessUnits: bus, projects, user: member }
  );
  assert.equal(badBuRes.ok, false);

  // Reject unassigned project for member
  const badProjRes = validateAndPrepareTaskTemplate(
    { userId: 'u1', title: 'Sync', buId: 'bu-cod', projectId: 'p-unassigned' },
    [],
    { businessUnits: bus, projects, user: member }
  );
  assert.equal(badProjRes.ok, false);

  // Valid creation saves description, BU, project, duration, and billable
  const validRes = validateAndPrepareTaskTemplate(
    {
      userId: 'u1',
      name: 'Morning Polar Scrum',
      title: 'Daily Meetup',
      description: 'Review ERP blockers and daily deliverables',
      buId: 'bu-pol',
      projectId: 'p-apsis',
      defaultDurationMinutes: 30,
      billable: true
    },
    [],
    { businessUnits: bus, projects, user: member, nowIso: '2026-11-18T08:00:00Z' }
  );
  assert.equal(validRes.ok, true);
  if (!validRes.ok) return;
  assert.equal(validRes.isUpdate, false);
  assert.equal(validRes.template.name, 'Morning Polar Scrum');
  assert.equal(validRes.template.buId, 'bu-pol');
  assert.equal(validRes.template.projectId, 'p-apsis');
  assert.equal(validRes.template.defaultDurationMinutes, 30);

  // Re-saving same combo updates instead of duplicating
  const secondRes = validateAndPrepareTaskTemplate(
    {
      userId: 'u1',
      name: 'Morning Polar Scrum v2',
      title: 'daily meetup',
      description: 'Review ERP blockers and daily deliverables',
      buId: 'bu-pol',
      projectId: 'p-apsis',
      defaultDurationMinutes: 45,
      billable: false
    },
    [validRes.template],
    { businessUnits: bus, projects, user: member, nowIso: '2026-11-18T09:00:00Z' }
  );
  assert.equal(secondRes.ok, true);
  if (!secondRes.ok) return;
  assert.equal(secondRes.isUpdate, true);
  assert.equal(secondRes.template.id, validRes.template.id);
  assert.equal(secondRes.template.defaultDurationMinutes, 45);
  assert.equal(secondRes.template.billable, false);

  // Filtering & sorting across multiple templates
  const templates: TaskTemplate[] = [
    secondRes.template,
    {
      id: 'tpl-cod',
      userId: 'u1',
      name: 'General Codexa Dev',
      title: 'Backend Refactor',
      description: 'Clean up service layer',
      buId: 'bu-cod',
      defaultDurationMinutes: 90,
      billable: true,
      usageCount: 5,
      createdAt: '2026-11-10T08:00:00Z',
      updatedAt: '2026-11-15T08:00:00Z'
    },
    {
      id: 'tpl-other',
      userId: otherMember.id,
      name: 'Other User Template',
      title: 'Private Task',
      buId: 'bu-cod',
      billable: true,
      usageCount: 10,
      createdAt: '2026-11-10T08:00:00Z',
      updatedAt: '2026-11-15T08:00:00Z'
    }
  ];

  const resolvedList = getUserTaskTemplates(templates, 'u1', {
    businessUnits: bus,
    projects,
    user: member
  });
  assert.equal(resolvedList.length, 2);
  assert.equal(resolvedList[0].id, 'tpl-cod'); // Higher usageCount comes first
  assert.equal(resolvedList[0].buCode, 'Codexa');
  assert.equal(resolvedList[1].projectCode, 'POL-002');

  // 1-click insertion mapper respects admin-locked billable in edit mode
  const formValues = applyTaskTemplateToFormValues(resolvedList[1], {
    projects,
    user: member,
    isBillableLocked: true,
    currentBillable: true
  });
  assert.equal(formValues.title, 'daily meetup');
  assert.equal(formValues.description, 'Review ERP blockers and daily deliverables');
  assert.equal(formValues.buId, 'bu-pol');
  assert.equal(formValues.projectId, 'p-apsis');
  assert.equal(formValues.billable, true);
});



