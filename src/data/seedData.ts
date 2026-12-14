import { User, BusinessUnit, Project, Rate, Holiday, Task, AuditLogEntry } from '../types';

export const SEED_USERS: User[] = [
  {
    id: 'user-admin-aishti',
    name: 'Aishti (PM)',
    email: 'aishti@gmail.com',
    role: 'admin',
    designation: 'Senior Project Manager',
    active: true,
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop&q=80'
  },
  {
    id: 'user-admin-boss',
    name: 'Rahman Chowdhury (Boss)',
    email: 'boss@company.com',
    role: 'boss',
    designation: 'Lead Solution Architect',
    active: true,
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&auto=format&fit=crop&q=80'
  },
  {
    id: 'user-member-tanvir',
    name: 'Tanvir Ahmed',
    email: 'tanvir.ahmed@company.com',
    role: 'member',
    designation: 'Lead Software Engineer',
    active: true,
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80'
  },
  {
    id: 'user-member-rahim',
    name: 'Rahim Islam',
    email: 'rahim.islam@company.com',
    role: 'member',
    designation: 'Senior Software Engineer',
    active: true,
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop&q=80'
  },
  {
    id: 'user-member-nusrat',
    name: 'Nusrat Jahan',
    email: 'nusrat.jahan@company.com',
    role: 'member',
    designation: 'QA Automation Engineer',
    active: true,
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&auto=format&fit=crop&q=80'
  },
  {
    id: 'user-member-farhana',
    name: 'Farhana Haque',
    email: 'farhana.haque@company.com',
    role: 'member',
    designation: 'UI/UX Product Designer',
    active: true,
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&auto=format&fit=crop&q=80'
  },
  {
    id: 'user-member-karim',
    name: 'Karim Hossain',
    email: 'karim.hossain@company.com',
    role: 'member',
    designation: 'Full Stack Developer',
    active: true,
    avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=100&auto=format&fit=crop&q=80'
  },
  {
    id: 'user-member-sadia',
    name: 'Sadia Akter',
    email: 'sadia.akter@company.com',
    role: 'member',
    designation: 'Senior Software Engineer',
    active: true,
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&auto=format&fit=crop&q=80'
  },
  {
    id: 'user-member-sumon',
    name: 'Sumon Ali',
    email: 'sumon.ali@company.com',
    role: 'member',
    designation: 'Junior Software Engineer',
    active: true,
    avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=100&auto=format&fit=crop&q=80'
  }
];

export const SEED_BUS: BusinessUnit[] = [
  {
    id: 'bu-fin',
    name: 'Financial Services & Fintech',
    code: 'BU-FIN',
    color: '#2563eb', // Blue
    active: true
  },
  {
    id: 'bu-health',
    name: 'Healthcare & Life Sciences',
    code: 'BU-HEALTH',
    color: '#059669', // Emerald
    active: true
  },
  {
    id: 'bu-retail',
    name: 'E-Commerce & Retail Tech',
    code: 'BU-RETAIL',
    color: '#7c3aed', // Purple
    active: true
  }
];

export const SEED_PROJECTS: Project[] = [
  {
    id: 'proj-mbg',
    name: 'Mobile Banking Gateway',
    code: 'MBG-101',
    buId: 'bu-fin',
    status: 'In Progress',
    percentComplete: 75,
    startDate: '2026-06-01',
    targetEndDate: '2026-11-15',
    budgetHours: 350,
    ownerUserId: 'user-member-tanvir',
    resources: [
      { userId: 'user-member-tanvir', designation: 'Lead Software Engineer', budgetHours: 200, ratePerHour: 2600 },
      { userId: 'user-admin-aishti', designation: 'Senior Project Manager', budgetHours: 100, ratePerHour: 2500 },
      { userId: 'user-member-karim', designation: 'Full Stack Developer', budgetHours: 50 } // No custom rate -> defaults to designation rate
    ],
    active: true
  },
  {
    id: 'proj-mlp',
    name: 'Fintech Micro-Lending Portal',
    code: 'MLP-102',
    buId: 'bu-fin',
    status: 'Not Started',
    percentComplete: 0,
    startDate: '2026-11-01',
    targetEndDate: '2026-12-30',
    budgetHours: 200,
    ownerUserId: 'user-member-karim',
    resources: [
      { userId: 'user-member-karim', designation: 'Full Stack Developer', budgetHours: 150 },
      { userId: 'user-member-nusrat', designation: 'QA Automation Engineer', budgetHours: 50 }
    ],
    active: true
  },
  {
    id: 'proj-tpa',
    name: 'Telehealth Patient App',
    code: 'TPA-201',
    buId: 'bu-health',
    status: 'In Progress',
    percentComplete: 45,
    startDate: '2026-08-01',
    targetEndDate: '2026-10-15', // Overdue!
    budgetHours: 400,
    ownerUserId: 'user-member-rahim',
    resources: [
      { userId: 'user-member-rahim', designation: 'Senior Software Engineer', budgetHours: 250, ratePerHour: 2300 },
      { userId: 'user-member-farhana', designation: 'UI/UX Product Designer', budgetHours: 150 } // Defaults to UI/UX rate
    ],
    active: true
  },
  {
    id: 'proj-hit',
    name: 'Hospital Inventory Tracker',
    code: 'HIT-202',
    buId: 'bu-health',
    status: 'Completed',
    percentComplete: 100,
    startDate: '2026-07-01',
    targetEndDate: '2026-10-05',
    actualEndDate: '2026-10-08',
    budgetHours: 180,
    ownerUserId: 'user-member-nusrat',
    resources: [
      { userId: 'user-member-nusrat', designation: 'QA Automation Engineer', budgetHours: 100, ratePerHour: 1700 },
      { userId: 'user-member-rahim', designation: 'Senior Software Engineer', budgetHours: 80, ratePerHour: 2200 }
    ],
    active: true
  },
  {
    id: 'proj-ctp',
    name: 'Clinical Trial Portal',
    code: 'CTP-203',
    buId: 'bu-health',
    status: 'On Hold',
    percentComplete: 30,
    startDate: '2026-08-15',
    targetEndDate: '2026-11-20',
    budgetHours: 250,
    ownerUserId: 'user-member-farhana',
    resources: [
      { userId: 'user-member-farhana', designation: 'UI/UX Product Designer', budgetHours: 150 },
      { userId: 'user-member-sumon', designation: 'Junior Software Engineer', budgetHours: 100 }
    ],
    active: true
  },
  {
    id: 'proj-orh',
    name: 'Omnichannel Retail Hub',
    code: 'ORH-301',
    buId: 'bu-retail',
    status: 'In Progress',
    percentComplete: 60,
    startDate: '2026-09-01',
    targetEndDate: '2026-11-30',
    budgetHours: 300,
    ownerUserId: 'user-member-sadia',
    resources: [
      { userId: 'user-member-sadia', designation: 'Senior Software Engineer', budgetHours: 180, ratePerHour: 2200 },
      { userId: 'user-member-sumon', designation: 'Junior Software Engineer', budgetHours: 120, ratePerHour: 1200 }
    ],
    active: true
  },
  {
    id: 'proj-waa',
    name: 'Warehouse Automation API',
    code: 'WAA-302',
    buId: 'bu-retail',
    status: 'Cancelled',
    percentComplete: 15,
    startDate: '2026-07-15',
    targetEndDate: '2026-09-30',
    budgetHours: 120,
    ownerUserId: 'user-member-sumon',
    resources: [
      { userId: 'user-member-sumon', designation: 'Junior Software Engineer', budgetHours: 120 }
    ],
    active: true
  },
  {
    id: 'proj-lre',
    name: 'Loyalty Rewards Engine',
    code: 'LRE-303',
    buId: 'bu-retail',
    status: 'Not Started',
    percentComplete: 0,
    startDate: '2026-11-10',
    targetEndDate: '2026-12-15',
    budgetHours: 160,
    ownerUserId: 'user-member-tanvir',
    resources: [
      { userId: 'user-member-tanvir', designation: 'Lead Software Engineer', budgetHours: 160 }
    ],
    active: true
  }
];

export const SEED_RATES: Rate[] = [
  // Default general baseline rates
  {
    id: 'rate-default-v1',
    amountPerHour: 1500,
    effectiveFrom: '2025-01-01',
    scope: 'default'
  },
  {
    id: 'rate-default-v2',
    amountPerHour: 1800,
    effectiveFrom: '2026-10-01',
    scope: 'default'
  },
  // Default designation rates
  {
    id: 'rate-desig-pm',
    amountPerHour: 2500,
    effectiveFrom: '2026-01-01',
    scope: 'default',
    designation: 'Senior Project Manager'
  },
  {
    id: 'rate-desig-arch',
    amountPerHour: 3000,
    effectiveFrom: '2026-01-01',
    scope: 'default',
    designation: 'Lead Solution Architect'
  },
  {
    id: 'rate-desig-lead',
    amountPerHour: 2600,
    effectiveFrom: '2026-01-01',
    scope: 'default',
    designation: 'Lead Software Engineer'
  },
  {
    id: 'rate-desig-sr-dev',
    amountPerHour: 2200,
    effectiveFrom: '2026-01-01',
    scope: 'default',
    designation: 'Senior Software Engineer'
  },
  {
    id: 'rate-desig-fs-dev',
    amountPerHour: 1800,
    effectiveFrom: '2026-01-01',
    scope: 'default',
    designation: 'Full Stack Developer'
  },
  {
    id: 'rate-desig-uiux',
    amountPerHour: 2000,
    effectiveFrom: '2026-01-01',
    scope: 'default',
    designation: 'UI/UX Product Designer'
  },
  {
    id: 'rate-desig-qa',
    amountPerHour: 1700,
    effectiveFrom: '2026-01-01',
    scope: 'default',
    designation: 'QA Automation Engineer'
  },
  {
    id: 'rate-desig-jr-dev',
    amountPerHour: 1200,
    effectiveFrom: '2026-01-01',
    scope: 'default',
    designation: 'Junior Software Engineer'
  },
  // Project-specific designation rates
  {
    id: 'rate-mbg-special',
    amountPerHour: 2400,
    effectiveFrom: '2026-06-01',
    scope: 'proj-mbg',
    designation: 'Senior Software Engineer'
  },
  {
    id: 'rate-tpa-special',
    amountPerHour: 2300,
    effectiveFrom: '2026-08-01',
    scope: 'proj-tpa',
    designation: 'Senior Software Engineer'
  }
];

export const SEED_HOLIDAYS: Holiday[] = [
  { id: 'hol-1', date: '2026-02-21', name: 'International Mother Language Day' },
  { id: 'hol-2', date: '2026-03-26', name: 'Independence Day' },
  { id: 'hol-3', date: '2026-04-14', name: 'Pohela Boishakh (Bengali New Year)' },
  { id: 'hol-4', date: '2026-05-01', name: 'May Day' },
  { id: 'hol-5', date: '2026-10-19', name: 'Durga Puja Bijoya Dashami' },
  { id: 'hol-6', date: '2026-12-16', name: 'Victory Day' },
  { id: 'hol-7', date: '2026-12-25', name: 'Christmas Day' }
];

export const SEED_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'audit-1',
    entity: 'rate',
    entityId: 'rate-default-v2',
    field: 'amountPerHour',
    oldValue: '1500',
    newValue: '1800',
    changedBy: 'aishti@gmail.com',
    changedAt: '2026-09-28 10:15:00'
  },
  {
    id: 'audit-2',
    entity: 'project',
    entityId: 'proj-hit',
    field: 'status',
    oldValue: 'In Progress',
    newValue: 'Completed',
    changedBy: 'aishti@gmail.com',
    changedAt: '2026-10-08 17:30:00'
  },
  {
    id: 'audit-3',
    entity: 'task',
    entityId: 'task-admin-override-1',
    field: 'billable',
    oldValue: 'false',
    newValue: 'true',
    changedBy: 'aishti@gmail.com',
    changedAt: '2026-10-12 14:00:00'
  },
  {
    id: 'audit-4',
    entity: 'user',
    entityId: 'user-member-tanvir',
    field: 'role',
    oldValue: 'member',
    newValue: 'member',
    changedBy: 'boss@company.com',
    changedAt: '2026-08-01 09:00:00'
  }
];

// Helper to generate 4 weeks of tasks (from late Sept to late Oct 2026)
export function generateSeedTasks(): Task[] {
  const tasks: Task[] = [];
  let taskIdCounter = 1;

  // Let's create realistic date ranges for 4 weeks:
  // Week 1: 2026-09-26 (Sat) to 2026-10-02 (Fri)
  // Week 2: 2026-10-03 (Sat) to 2026-10-09 (Fri)
  // Week 3: 2026-10-10 (Sat) to 2026-10-16 (Fri)
  // Week 4: 2026-10-17 (Sat) to 2026-10-23 (Fri)

  const userAssignments = [
    { userId: 'user-admin-aishti', defaultBu: 'bu-fin', defaultProj: 'proj-mbg', speed: 8 },
    { userId: 'user-member-tanvir', defaultBu: 'bu-fin', defaultProj: 'proj-mbg', speed: 8.5 },
    { userId: 'user-member-rahim', defaultBu: 'bu-health', defaultProj: 'proj-tpa', speed: 8 },
    { userId: 'user-member-nusrat', defaultBu: 'bu-health', defaultProj: 'proj-hit', speed: 7.5 },
    { userId: 'user-member-farhana', defaultBu: 'bu-health', defaultProj: 'proj-ctp', speed: 8 },
    { userId: 'user-member-karim', defaultBu: 'bu-fin', defaultProj: 'proj-mlp', speed: 7 },
    { userId: 'user-member-sadia', defaultBu: 'bu-retail', defaultProj: 'proj-orh', speed: 8.5 },
    { userId: 'user-member-sumon', defaultBu: 'bu-retail', defaultProj: 'proj-orh', speed: 8 }
  ];

  const dates = [
    // Week 1
    '2026-09-26', '2026-09-27', '2026-09-28', '2026-09-29', '2026-09-30', '2026-10-01', /* 10-02 is Fri */
    // Week 2
    '2026-10-03', '2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', /* 10-09 is Fri */
    // Week 3
    '2026-10-10', '2026-10-11', '2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', /* 10-16 is Fri */
    // Week 4
    '2026-10-17', '2026-10-18', /* 10-19 is Durga Puja holiday */ '2026-10-20', '2026-10-21'
  ];

  dates.forEach((dateStr, dateIdx) => {
    userAssignments.forEach((ua, userIdx) => {
      // Simulate some missing days for users so R4 shows missing days!
      // Tanvir missed 2026-10-05
      if (ua.userId === 'user-member-tanvir' && dateStr === '2026-10-05') return;
      // Karim missed 2026-10-12 and 2026-10-13
      if (ua.userId === 'user-member-karim' && (dateStr === '2026-10-12' || dateStr === '2026-10-13')) return;
      // Sadia had amber day (<8 hrs) on 2026-10-07
      const isShortDay = ua.userId === 'user-member-sadia' && dateStr === '2026-10-07';

      // Morning task: Main project work (Billable)
      const morningDuration = isShortDay ? 300 : 330; // 5h or 5.5h (330m)
      tasks.push({
        id: `demo-task-${taskIdCounter++}`,
        userId: ua.userId,
        date: dateStr,
        startTime: '09:30',
        endTime: isShortDay ? '14:30' : '15:00',
        durationMinutes: morningDuration,
        title: `${ua.defaultProj === 'proj-mbg' ? 'Payment Gateway integration & API security' :
                 ua.defaultProj === 'proj-tpa' ? 'Video consultation UI & WebRTC diagnostics' :
                 ua.defaultProj === 'proj-hit' ? 'Vaccine batch tracking & barcode logic' :
                 ua.defaultProj === 'proj-ctp' ? 'Trial consent workflow & ethics approval' :
                 ua.defaultProj === 'proj-orh' ? 'Cart microservice & POS synchronizer' : 'Core Architecture Development'}`,
        description: 'Implemented business logic modules, unit tests, and resolved review tickets.',
        buId: ua.defaultBu,
        projectId: ua.defaultProj,
        billable: true,
        billableChangedByAdmin: false,
        createdAt: `${dateStr} 09:30:00`,
        updatedAt: `${dateStr} 15:00:00`,
        updatedBy: ua.userId
      });

      // Afternoon task 1: BU General or Project Polish (Billable or Non-billable)
      if (!isShortDay) {
        const isNonBillable = (dateIdx + userIdx) % 4 === 0;
        const afternoonDuration = 150; // 2.5 hours = 150 min -> total 480 min (8h)
        tasks.push({
          id: `demo-task-${taskIdCounter++}`,
          userId: ua.userId,
          date: dateStr,
          startTime: '15:30',
          endTime: '18:00',
          durationMinutes: afternoonDuration,
          title: isNonBillable ? 'Sprint Retrospective & Team Sync' : 'Code review, test automation & deployment prep',
          description: isNonBillable ? 'Internal engineering retrospective and knowledge share.' : 'Pull request reviews and staging deployment tests.',
          buId: ua.defaultBu,
          projectId: isNonBillable ? undefined : ua.defaultProj,
          billable: !isNonBillable,
          billableChangedByAdmin: false,
          createdAt: `${dateStr} 15:30:00`,
          updatedAt: `${dateStr} 18:00:00`,
          updatedBy: ua.userId
        });
      }
    });
  });

  // Specifically add one task where an admin changed billable
  const sampleAdminTask = tasks.find(t => t.userId === 'user-member-rahim' && t.date === '2026-10-14');
  if (sampleAdminTask) {
    sampleAdminTask.id = 'task-admin-override-1';
    sampleAdminTask.billable = true;
    sampleAdminTask.billableChangedByAdmin = true;
  }

  return tasks;
}

export const SEED_TASKS: Task[] = generateSeedTasks();
