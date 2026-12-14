import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  collection,
  doc,
  onSnapshot
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import {
  seedFirestoreIfEmpty,
  provisionFirebaseAuthAccount,
  signOutPortalUser,
  firestoreSetDoc,
  firestoreUpdateDoc,
  firestoreDeleteDoc
} from '../lib/firestoreSync';
import { resolveInitialAuthState, ensureSuperAdminInUsers } from '../utils/authUtils';
import { stripUndefinedFields } from '../utils/firestoreUtils';
import {
  User,
  BusinessUnit,
  Project,
  Rate,
  Holiday,
  Task,
  AuditLogEntry,
  UserRole,
  CurrencyMode,
  DayScheduleType,
  WorkScheduleConfig,
  ActiveTimer,
  TaskTemplate,
  MAX_PARALLEL_TIMERS,
  SUPER_ADMIN_EMAIL,
  DEFAULT_USER_PASSWORD
} from '../types';
import {
  SEED_USERS,
  SEED_BUS,
  SEED_PROJECTS,
  SEED_RATES,
  SEED_HOLIDAYS,
  SEED_TASKS,
  SEED_AUDIT_LOGS
} from '../data/seedData';
import {
  applyProjectStatusChange,
  canCreateProject,
  prepareNewProjectInput,
  isProjectCodeUnique
} from '../utils/projectUtils';
import { toDhakaDateString, DEFAULT_WORK_SCHEDULE } from '../utils/timeUtils';
import {
  buildActiveTimer,
  canStartNewTimer,
  finalizeTimerToTaskInput,
  getUserActiveTimers
} from '../utils/timerUtils';
import { validateAndPrepareTaskTemplate } from '../utils/taskTemplateUtils';
import {
  formatCurrency,
  formatRateWithCurrency,
  calculateTaskCharge,
  DEFAULT_EXCHANGE_RATE_BDT_PER_USD
} from '../utils/rateCalculator';

interface AppContextType {
  currentUser: User;
  users: User[];
  businessUnits: BusinessUnit[];
  projects: Project[];
  rates: Rate[];
  holidays: Holiday[];
  tasks: Task[];
  auditLogs: AuditLogEntry[];
  isDemoDataActive: boolean;

  // Role permissions
  isAdmin: boolean;
  isBoss: boolean;
  canManage: boolean;

  // Work Schedule & Working Days Configuration
  workSchedule: WorkScheduleConfig;
  updateWorkSchedule: (newSchedule: Partial<WorkScheduleConfig>) => Promise<{ success: boolean; error?: string }>;
  updateDayScheduleType: (dayIndex: number, type: DayScheduleType) => Promise<{ success: boolean; error?: string }>;
  resetWorkSchedule: () => Promise<{ success: boolean; error?: string }>;

  // Currency & Exchange Rate
  currencyMode: CurrencyMode;
  setCurrencyMode: (mode: CurrencyMode) => void;
  exchangeRate: number; // BDT per 1 USD
  updateExchangeRate: (rate: number) => Promise<{ success: boolean; error?: string }>;
  formatMoney: (amountBDT: number) => string;
  formatRateMoney: (rateBDT: number) => string;
  calculateCharge: (task: Task) => number;

  // Auth & Actions
  isAuthenticated: boolean;
  signInUser: (user: User) => void;
  signOutUser: () => Promise<void>;
  switchUser: (user: User) => void;
  updateUserProfile: (updates: { name?: string; designation?: string; phone?: string; notes?: string }) => Promise<{ success: boolean; error?: string }>;

  addTask: (task: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'updatedBy'>) => Promise<{ success: boolean; task?: Task; error?: string }>;
  updateTask: (taskId: string, updates: Partial<Task>) => Promise<{ success: boolean; error?: string }>;
  deleteTask: (taskId: string) => Promise<{ success: boolean; error?: string }>;
  bulkUpdateBillable: (taskIds: string[], billable: boolean) => Promise<{ success: boolean; error?: string }>;

  // Live Parallel Task Timers (Backend-persisted in Firestore)
  activeTimers: ActiveTimer[];
  myActiveTimers: ActiveTimer[];
  lastUsedBuId: string;
  lastUsedProjectId: string;
  startTaskTimer: (input: {
    title: string;
    description?: string;
    buId: string;
    projectId?: string;
    billable?: boolean;
    userId?: string;
  }) => Promise<{ success: boolean; timer?: ActiveTimer; error?: string }>;
  stopTaskTimer: (timerId: string) => Promise<{ success: boolean; task?: Task; error?: string }>;
  discardTaskTimer: (timerId: string) => Promise<{ success: boolean; error?: string }>;

  // Saved Reusable Task Templates (Firestore-persisted)
  taskTemplates: TaskTemplate[];
  saveTaskTemplate: (input: {
    id?: string;
    userId?: string;
    name?: string;
    title: string;
    description?: string;
    buId: string;
    projectId?: string;
    defaultDurationMinutes?: number;
    billable?: boolean;
  }) => Promise<{ success: boolean; template?: TaskTemplate; isUpdate?: boolean; error?: string }>;
  deleteTaskTemplate: (templateId: string) => Promise<{ success: boolean; error?: string }>;
  markTaskTemplateUsed: (templateId: string) => Promise<void>;

  addProject: (project: Omit<Project, 'id'>) => Promise<{ success: boolean; error?: string }>;
  updateProject: (projectId: string, updates: Partial<Project>) => Promise<{ success: boolean; error?: string }>;
  
  addBusinessUnit: (bu: Omit<BusinessUnit, 'id'>) => Promise<{ success: boolean; error?: string }>;
  updateBusinessUnit: (buId: string, updates: Partial<BusinessUnit>) => Promise<{ success: boolean; error?: string }>;

  addRate: (rate: Omit<Rate, 'id'>) => Promise<{ success: boolean; error?: string }>;
  updateRate: (rateId: string, updates: Partial<Rate>) => Promise<{ success: boolean; error?: string }>;

  addHoliday: (holiday: Omit<Holiday, 'id'>) => Promise<{ success: boolean; error?: string }>;
  deleteHoliday: (holidayId: string) => Promise<{ success: boolean; error?: string }>;

  addUser: (name: string, email: string, role: UserRole, designation?: string, phone?: string) => Promise<{ success: boolean; error?: string }>;
  updateUserRole: (userId: string, role: UserRole) => Promise<{ success: boolean; error?: string }>;
  updateUserDesignation: (userId: string, designation: string) => Promise<{ success: boolean; error?: string }>;
  toggleUserActive: (userId: string) => Promise<{ success: boolean; error?: string }>;
  deleteUser: (userId: string) => Promise<{ success: boolean; error?: string }>;

  resetDemoData: () => void;
  clearAllDemoData: () => void;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Initialize state from local cache or seed data
  const [users, setUsers] = useState<User[]>(() => {
    const saved = localStorage.getItem('tt_users');
    const parsed: User[] = saved ? JSON.parse(saved) : SEED_USERS;
    return ensureSuperAdminInUsers(parsed, SEED_USERS[0]);
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const storedFlag = localStorage.getItem('tt_is_signed_in');
    const search = typeof window !== 'undefined' ? window.location.search : '';
    return resolveInitialAuthState(storedFlag, search);
  });

  const [currentUser, setCurrentUser] = useState<User>(() => {
    const savedId = localStorage.getItem('tt_current_user_id');
    const found = users.find(u => u.id === savedId && u.active);
    return found || users[0] || SEED_USERS[0];
  });

  const [businessUnits, setBusinessUnits] = useState<BusinessUnit[]>(() => {
    const saved = localStorage.getItem('tt_bus');
    return saved ? JSON.parse(saved) : SEED_BUS;
  });

  const [projects, setProjects] = useState<Project[]>(() => {
    const saved = localStorage.getItem('tt_projects');
    return saved ? JSON.parse(saved) : SEED_PROJECTS;
  });

  const [rates, setRates] = useState<Rate[]>(() => {
    const saved = localStorage.getItem('tt_rates');
    return saved ? JSON.parse(saved) : SEED_RATES;
  });

  const [holidays, setHolidays] = useState<Holiday[]>(() => {
    const saved = localStorage.getItem('tt_holidays');
    return saved ? JSON.parse(saved) : SEED_HOLIDAYS;
  });

  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem('tt_tasks');
    return saved ? JSON.parse(saved) : SEED_TASKS;
  });

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => {
    const saved = localStorage.getItem('tt_audit_logs');
    return saved ? JSON.parse(saved) : SEED_AUDIT_LOGS;
  });

  const [activeTimers, setActiveTimers] = useState<ActiveTimer[]>(() => {
    const saved = localStorage.getItem('tt_active_timers');
    try {
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [taskTemplates, setTaskTemplates] = useState<TaskTemplate[]>(() => {
    const saved = localStorage.getItem('tt_task_templates');
    try {
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [lastUsedBuId, setLastUsedBuId] = useState<string>(() => {
    return localStorage.getItem('tt_last_bu_id') || '';
  });

  const [lastUsedProjectId, setLastUsedProjectId] = useState<string>(() => {
    return localStorage.getItem('tt_last_project_id') || '';
  });

  const [isDemoDataActive, setIsDemoDataActive] = useState<boolean>(() => {
    return localStorage.getItem('tt_demo_cleared') !== 'true';
  });

  const [currencyMode, setCurrencyMode] = useState<CurrencyMode>(() => {
    const saved = localStorage.getItem('tt_currency_mode');
    return (saved === 'USD' || saved === 'BDT') ? (saved as CurrencyMode) : 'BDT';
  });

  const [exchangeRate, setExchangeRate] = useState<number>(() => {
    const saved = localStorage.getItem('tt_exchange_rate');
    const parsed = saved ? parseFloat(saved) : DEFAULT_EXCHANGE_RATE_BDT_PER_USD;
    return (!isNaN(parsed) && parsed > 0) ? parsed : DEFAULT_EXCHANGE_RATE_BDT_PER_USD;
  });

  const [workSchedule, setWorkSchedule] = useState<WorkScheduleConfig>(() => {
    const saved = localStorage.getItem('tt_work_schedule');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_WORK_SCHEDULE,
          ...parsed,
          days: { ...DEFAULT_WORK_SCHEDULE.days, ...(parsed.days || {}) }
        };
      } catch (e) {
        console.error('Failed to parse saved work schedule', e);
      }
    }
    return DEFAULT_WORK_SCHEDULE;
  });

  // Role permissions
  const isAdmin = currentUser.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() || currentUser.role === 'admin';
  const isBoss = currentUser.role === 'boss';
  const canManage = isAdmin || isBoss;

  // --- Real-Time Firestore Synchronization for Shared Common DB ---
  useEffect(() => {
    let unsubs: (() => void)[] = [];

    async function initFirestore() {
      // 1. Ensure initial collections exist in Firestore
      await seedFirestoreIfEmpty();

      // 2. Real-time listeners for common DB
      try {
        // Users collection
        const unsubUsers = onSnapshot(collection(db, 'users'), snapshot => {
          if (!snapshot.empty) {
            const rawList: User[] = [];
            snapshot.forEach(docSnap => rawList.push(docSnap.data() as User));
            const hadSuperAdmin = rawList.some(u => u.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase());
            const list = ensureSuperAdminInUsers(rawList, SEED_USERS[0]);
            if (!hadSuperAdmin) {
              firestoreSetDoc('users', SEED_USERS[0].id, SEED_USERS[0]).catch(() => {});
            }
            setUsers(list);
            localStorage.setItem('tt_users', JSON.stringify(list));
            // Keep currentUser in sync with updated profile
            setCurrentUser(prev => {
              const matching = list.find(u => u.id === prev.id || u.email.toLowerCase() === prev.email.toLowerCase());
              return matching || prev;
            });
          }
        }, err => console.info('[Firestore] Users listener notice:', err.message));
        unsubs.push(unsubUsers);

        // Business Units collection
        const unsubBus = onSnapshot(collection(db, 'businessUnits'), snapshot => {
          if (!snapshot.empty) {
            const list: BusinessUnit[] = [];
            snapshot.forEach(docSnap => list.push(docSnap.data() as BusinessUnit));
            setBusinessUnits(list);
            localStorage.setItem('tt_bus', JSON.stringify(list));
          }
        }, err => console.info('[Firestore] BU listener notice:', err.message));
        unsubs.push(unsubBus);

        // Projects collection
        const unsubProjects = onSnapshot(collection(db, 'projects'), snapshot => {
          if (!snapshot.empty) {
            const list: Project[] = [];
            snapshot.forEach(docSnap => list.push(docSnap.data() as Project));
            setProjects(list);
            localStorage.setItem('tt_projects', JSON.stringify(list));
          }
        }, err => console.info('[Firestore] Projects listener notice:', err.message));
        unsubs.push(unsubProjects);

        // Rates collection
        const unsubRates = onSnapshot(collection(db, 'rates'), snapshot => {
          if (!snapshot.empty) {
            const list: Rate[] = [];
            snapshot.forEach(docSnap => list.push(docSnap.data() as Rate));
            setRates(list);
            localStorage.setItem('tt_rates', JSON.stringify(list));
          }
        }, err => console.info('[Firestore] Rates listener notice:', err.message));
        unsubs.push(unsubRates);

        // Holidays collection
        const unsubHolidays = onSnapshot(collection(db, 'holidays'), snapshot => {
          if (!snapshot.empty) {
            const list: Holiday[] = [];
            snapshot.forEach(docSnap => list.push(docSnap.data() as Holiday));
            setHolidays(list);
            localStorage.setItem('tt_holidays', JSON.stringify(list));
          }
        }, err => console.info('[Firestore] Holidays listener notice:', err.message));
        unsubs.push(unsubHolidays);

        // Tasks collection
        const unsubTasks = onSnapshot(collection(db, 'tasks'), snapshot => {
          if (!snapshot.empty) {
            const list: Task[] = [];
            snapshot.forEach(docSnap => list.push(docSnap.data() as Task));
            setTasks(list);
            localStorage.setItem('tt_tasks', JSON.stringify(list));
          }
        }, err => console.info('[Firestore] Tasks listener notice:', err.message));
        unsubs.push(unsubTasks);

        // Audit Logs collection
        const unsubLogs = onSnapshot(collection(db, 'auditLog'), snapshot => {
          if (!snapshot.empty) {
            const list: AuditLogEntry[] = [];
            snapshot.forEach(docSnap => list.push(docSnap.data() as AuditLogEntry));
            list.sort((a, b) => b.changedAt.localeCompare(a.changedAt));
            setAuditLogs(list);
            localStorage.setItem('tt_audit_logs', JSON.stringify(list));
          }
        }, err => console.info('[Firestore] Audit listener notice:', err.message));
        unsubs.push(unsubLogs);

        // Active Running Timers collection (always mirrors server state including empty)
        const unsubTimers = onSnapshot(collection(db, 'activeTimers'), snapshot => {
          const list: ActiveTimer[] = [];
          snapshot.forEach(docSnap => list.push(docSnap.data() as ActiveTimer));
          setActiveTimers(list);
          localStorage.setItem('tt_active_timers', JSON.stringify(list));
        }, err => console.info('[Firestore] ActiveTimers listener notice:', err.message));
        unsubs.push(unsubTimers);

        // Saved Reusable Task Templates collection (always mirrors server state including empty)
        const unsubTemplates = onSnapshot(collection(db, 'taskTemplates'), snapshot => {
          const list: TaskTemplate[] = [];
          snapshot.forEach(docSnap => list.push(docSnap.data() as TaskTemplate));
          setTaskTemplates(list);
          localStorage.setItem('tt_task_templates', JSON.stringify(list));
        }, err => console.info('[Firestore] TaskTemplates listener notice:', err.message));
        unsubs.push(unsubTemplates);

        // Settings: Work Schedule
        const unsubSchedule = onSnapshot(doc(db, 'settings', 'workSchedule'), snap => {
          if (snap.exists()) {
            const data = snap.data() as WorkScheduleConfig;
            setWorkSchedule(data);
            localStorage.setItem('tt_work_schedule', JSON.stringify(data));
          }
        }, err => console.info('[Firestore] WorkSchedule listener notice:', err.message));
        unsubs.push(unsubSchedule);

        // Settings: Currency & Exchange Rate
        const unsubCurrency = onSnapshot(doc(db, 'settings', 'currency'), snap => {
          if (snap.exists()) {
            const data = snap.data();
            if (data?.exchangeRate) {
              setExchangeRate(data.exchangeRate);
              localStorage.setItem('tt_exchange_rate', String(data.exchangeRate));
            }
          }
        }, err => console.info('[Firestore] Currency listener notice:', err.message));
        unsubs.push(unsubCurrency);
      } catch (err) {
        console.warn('[Firestore] Real-time listeners initialization notice:', err);
      }
    }

    initFirestore();

    return () => {
      unsubs.forEach(unsub => unsub());
    };
  }, []);

  // Sync state to local storage backup
  useEffect(() => {
    localStorage.setItem('tt_currency_mode', currencyMode);
  }, [currencyMode]);

  useEffect(() => {
    localStorage.setItem('tt_exchange_rate', String(exchangeRate));
  }, [exchangeRate]);

  useEffect(() => {
    localStorage.setItem('tt_work_schedule', JSON.stringify(workSchedule));
  }, [workSchedule]);

  useEffect(() => {
    localStorage.setItem('tt_current_user_id', currentUser.id);
  }, [currentUser]);

  const addAuditLog = (
    entity: AuditLogEntry['entity'],
    entityId: string,
    field: string,
    oldValue: string,
    newValue: string
  ) => {
    const newEntry: AuditLogEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      entity,
      entityId,
      field,
      oldValue,
      newValue,
      changedBy: currentUser.email || currentUser.name,
      changedAt: `${toDhakaDateString()} ${new Date().toLocaleTimeString('en-US', { hour12: false })}`
    };
    setAuditLogs(prev => [newEntry, ...prev]);
    firestoreSetDoc('auditLog', newEntry.id, newEntry);
  };

  const updateWorkSchedule = async (newSchedule: Partial<WorkScheduleConfig>) => {
    if (!canManage) {
      return { success: false, error: 'Only an Admin or Boss can modify the work schedule.' };
    }

    const updated: WorkScheduleConfig = {
      ...workSchedule,
      ...newSchedule,
      days: { ...workSchedule.days, ...(newSchedule.days || {}) },
      updatedAt: toDhakaDateString(),
      updatedBy: currentUser.name
    };

    setWorkSchedule(updated);
    addAuditLog('holiday', 'schedule-config', 'workSchedule', JSON.stringify(workSchedule.days), JSON.stringify(updated.days));
    await firestoreSetDoc('settings', 'workSchedule', updated);
    return { success: true };
  };

  const updateDayScheduleType = async (dayIndex: number, type: DayScheduleType) => {
    if (!canManage) {
      return { success: false, error: 'Only an Admin or Boss can configure off-days and working days.' };
    }

    const prevType = workSchedule.days[dayIndex];
    const updatedDays = { ...workSchedule.days, [dayIndex]: type };
    const updated: WorkScheduleConfig = {
      ...workSchedule,
      days: updatedDays,
      updatedAt: toDhakaDateString(),
      updatedBy: currentUser.name
    };

    setWorkSchedule(updated);
    addAuditLog('holiday', `day-${dayIndex}`, 'scheduleType', prevType || 'working', type);
    await firestoreSetDoc('settings', 'workSchedule', updated);
    return { success: true };
  };

  const resetWorkSchedule = async () => {
    if (!canManage) {
      return { success: false, error: 'Only an Admin or Boss can reset the work schedule.' };
    }

    setWorkSchedule(DEFAULT_WORK_SCHEDULE);
    addAuditLog('holiday', 'schedule-config', 'reset', 'custom', 'default-schedule');
    await firestoreSetDoc('settings', 'workSchedule', DEFAULT_WORK_SCHEDULE);
    return { success: true };
  };

  const updateExchangeRate = async (newRate: number) => {
    if (!canManage) {
      return { success: false, error: 'Only an Admin or Boss can update the USD/BDT conversion rate.' };
    }
    if (isNaN(newRate) || newRate <= 0) {
      return { success: false, error: 'Conversion rate must be a positive number (e.g. 120 BDT per 1 USD).' };
    }

    addAuditLog('rate', 'exchange_rate', 'bdtPerUsd', `${exchangeRate}`, `${newRate}`);
    setExchangeRate(newRate);
    await firestoreSetDoc('settings', 'currency', {
      currencyMode,
      exchangeRate: newRate,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.email
    });
    return { success: true };
  };

  const formatMoney = (amountBDT: number): string => {
    return formatCurrency(amountBDT, currencyMode, exchangeRate);
  };

  const formatRateMoney = (rateBDT: number): string => {
    return formatRateWithCurrency(rateBDT, currencyMode, exchangeRate);
  };

  const calculateCharge = (task: Task): number => {
    return calculateTaskCharge(task, rates, users, projects);
  };

  const signInUser = (user: User) => {
    setCurrentUser(user);
    setIsAuthenticated(true);
    localStorage.setItem('tt_current_user_id', user.id);
    localStorage.setItem('tt_is_signed_in', 'true');
  };

  const signOutUser = async () => {
    await signOutPortalUser();
    setIsAuthenticated(false);
    localStorage.removeItem('tt_is_signed_in');
    localStorage.removeItem('tt_current_user_id');
  };

  const switchUser = (user: User) => {
    setCurrentUser(user);
    setIsAuthenticated(true);
    localStorage.setItem('tt_current_user_id', user.id);
    localStorage.setItem('tt_is_signed_in', 'true');
  };

  const updateUserProfile = async (updates: { name?: string; designation?: string; phone?: string; notes?: string }) => {
    const updatedUser: User = {
      ...currentUser,
      ...updates
    };

    setCurrentUser(updatedUser);
    setUsers(prev => prev.map(u => (u.id === currentUser.id ? updatedUser : u)));
    addAuditLog('user', currentUser.id, 'profile_updated', currentUser.name, updates.name || currentUser.name);

    await firestoreUpdateDoc('users', currentUser.id, updates);
    return { success: true };
  };

  const rememberTaskDefaults = (buId: string, projectId?: string) => {
    if (buId) {
      setLastUsedBuId(buId);
      localStorage.setItem('tt_last_bu_id', buId);
    }
    const nextProj = projectId || '';
    setLastUsedProjectId(nextProj);
    localStorage.setItem('tt_last_project_id', nextProj);
  };

  // --- Task Operations ---
  const addTask = async (taskData: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'updatedBy'>) => {
    if (taskData.durationMinutes <= 0) {
      return { success: false, error: 'Duration must be greater than 0.' };
    }
    if (!taskData.buId) {
      return { success: false, error: 'Business Unit is required.' };
    }

    const nowStr = `${toDhakaDateString()} ${new Date().toLocaleTimeString('en-US', { hour12: false })}`;
    const newTask: Task = stripUndefinedFields({
      ...taskData,
      id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      billableChangedByAdmin: false,
      createdAt: nowStr,
      updatedAt: nowStr,
      updatedBy: currentUser.id
    });

    rememberTaskDefaults(taskData.buId, taskData.projectId);

    setTasks(prev => {
      const next = [newTask, ...prev];
      localStorage.setItem('tt_tasks', JSON.stringify(next));
      return next;
    });
    await firestoreSetDoc('tasks', newTask.id, newTask);
    return { success: true, task: newTask };
  };

  // --- Parallel Backend Live Timers ---
  const myActiveTimers = React.useMemo(
    () => getUserActiveTimers(activeTimers, currentUser.id),
    [activeTimers, currentUser.id]
  );

  const startTaskTimer = async (input: {
    title: string;
    description?: string;
    buId: string;
    projectId?: string;
    billable?: boolean;
    userId?: string;
  }) => {
    if (!input.title.trim()) {
      return { success: false, error: 'Task title is required to start a timer.' };
    }
    if (!input.buId) {
      return { success: false, error: 'Business Unit is required to start a timer.' };
    }

    const targetId = isAdmin && input.userId ? input.userId : currentUser.id;
    const guard = canStartNewTimer(activeTimers, targetId, MAX_PARALLEL_TIMERS);
    if (!guard.allowed) {
      return { success: false, error: guard.reason };
    }

    const newTimer: ActiveTimer = stripUndefinedFields(
      buildActiveTimer(input, targetId, Date.now())
    );

    rememberTaskDefaults(input.buId, input.projectId);

    setActiveTimers(prev => {
      const next = [...prev, newTimer];
      localStorage.setItem('tt_active_timers', JSON.stringify(next));
      return next;
    });

    await firestoreSetDoc('activeTimers', newTimer.id, newTimer);
    return { success: true, timer: newTimer };
  };

  const stopTaskTimer = async (timerId: string) => {
    const existingTimer = activeTimers.find(t => t.id === timerId);
    if (!existingTimer) {
      return { success: false, error: 'Active timer not found.' };
    }
    if (!canManage && existingTimer.userId !== currentUser.id) {
      return { success: false, error: 'Access denied: You can only stop your own running timers.' };
    }

    const taskInput = finalizeTimerToTaskInput(existingTimer, Date.now());
    const taskRes = await addTask(taskInput);
    if (!taskRes.success) {
      return { success: false, error: taskRes.error || 'Failed to save completed timer task.' };
    }

    setActiveTimers(prev => {
      const next = prev.filter(t => t.id !== timerId);
      localStorage.setItem('tt_active_timers', JSON.stringify(next));
      return next;
    });
    await firestoreDeleteDoc('activeTimers', timerId);
    return { success: true, task: taskRes.task };
  };

  const discardTaskTimer = async (timerId: string) => {
    const existingTimer = activeTimers.find(t => t.id === timerId);
    if (!existingTimer) {
      return { success: false, error: 'Active timer not found.' };
    }
    if (!canManage && existingTimer.userId !== currentUser.id) {
      return { success: false, error: 'Access denied: You can only cancel your own timers.' };
    }

    setActiveTimers(prev => {
      const next = prev.filter(t => t.id !== timerId);
      localStorage.setItem('tt_active_timers', JSON.stringify(next));
      return next;
    });
    await firestoreDeleteDoc('activeTimers', timerId);
    return { success: true };
  };

  // --- Saved Reusable Task Templates ---
  const saveTaskTemplate = async (input: {
    id?: string;
    userId?: string;
    name?: string;
    title: string;
    description?: string;
    buId: string;
    projectId?: string;
    defaultDurationMinutes?: number;
    billable?: boolean;
  }) => {
    const targetOwnerId = canManage && input.userId ? input.userId : currentUser.id;
    const ownerUser = users.find(u => u.id === targetOwnerId) || currentUser;

    const prepared = validateAndPrepareTaskTemplate(
      { ...input, userId: targetOwnerId },
      taskTemplates,
      {
        businessUnits,
        projects,
        user: ownerUser
      }
    );
    if (!prepared.ok) {
      return { success: false, error: prepared.error };
    }

    const savedTemplate = prepared.template;
    setTaskTemplates(prev => {
      const existsIdx = prev.findIndex(t => t.id === savedTemplate.id);
      const next =
        existsIdx >= 0
          ? prev.map(t => (t.id === savedTemplate.id ? savedTemplate : t))
          : [savedTemplate, ...prev];
      localStorage.setItem('tt_task_templates', JSON.stringify(next));
      return next;
    });

    await firestoreSetDoc('taskTemplates', savedTemplate.id, savedTemplate);
    return { success: true, template: savedTemplate, isUpdate: prepared.isUpdate };
  };

  const deleteTaskTemplate = async (templateId: string) => {
    const existing = taskTemplates.find(t => t.id === templateId);
    if (!existing) {
      return { success: false, error: 'Task template not found.' };
    }
    if (!canManage && existing.userId !== currentUser.id) {
      return { success: false, error: 'Access denied: You can only delete your own templates.' };
    }

    setTaskTemplates(prev => {
      const next = prev.filter(t => t.id !== templateId);
      localStorage.setItem('tt_task_templates', JSON.stringify(next));
      return next;
    });

    await firestoreDeleteDoc('taskTemplates', templateId);
    return { success: true };
  };

  const markTaskTemplateUsed = async (templateId: string) => {
    const existing = taskTemplates.find(t => t.id === templateId);
    if (!existing) return;

    const nextCount = (existing.usageCount || 0) + 1;
    const nowIso = new Date().toISOString().slice(0, 40);

    setTaskTemplates(prev => {
      const next = prev.map(t =>
        t.id === templateId ? { ...t, usageCount: nextCount, updatedAt: nowIso } : t
      );
      localStorage.setItem('tt_task_templates', JSON.stringify(next));
      return next;
    });

    await firestoreUpdateDoc('taskTemplates', templateId, {
      usageCount: nextCount,
      updatedAt: nowIso
    });
  };

  const updateTask = async (taskId: string, updates: Partial<Task>) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) {
      return { success: false, error: 'Task not found.' };
    }

    // Role check: Members can only update their own tasks
    if (!canManage && existing.userId !== currentUser.id) {
      return { success: false, error: 'Access denied: You can only edit your own tasks.' };
    }

    // Member constraint: If admin changed billable, member cannot alter it
    if (!canManage && existing.billableChangedByAdmin) {
      if (updates.billable !== undefined && updates.billable !== existing.billable) {
        return {
          success: false,
          error: 'Billable status was modified by an admin or boss and cannot be altered by a team member.'
        };
      }
    }

    const nowStr = `${toDhakaDateString()} ${new Date().toLocaleTimeString('en-US', { hour12: false })}`;
    const finalUpdates: Partial<Task> = { ...updates, updatedAt: nowStr, updatedBy: currentUser.id };

    if (canManage && updates.billable !== undefined && updates.billable !== existing.billable) {
      finalUpdates.billableChangedByAdmin = true;
      addAuditLog('task', taskId, 'billable', String(existing.billable), String(updates.billable));
    }

    setTasks(prev => {
      const next = prev.map(t => {
        if (t.id !== taskId) return t;
        const merged = { ...t, ...finalUpdates };
        if ('projectId' in finalUpdates && finalUpdates.projectId === undefined) delete merged.projectId;
        if ('startTime' in finalUpdates && finalUpdates.startTime === undefined) delete merged.startTime;
        if ('endTime' in finalUpdates && finalUpdates.endTime === undefined) delete merged.endTime;
        return merged;
      });
      localStorage.setItem('tt_tasks', JSON.stringify(next));
      return next;
    });
    await firestoreUpdateDoc('tasks', taskId, finalUpdates);
    return { success: true };
  };

  const deleteTask = async (taskId: string) => {
    const existing = tasks.find(t => t.id === taskId);
    if (!existing) return { success: false, error: 'Task not found.' };

    if (!canManage && existing.userId !== currentUser.id) {
      return { success: false, error: 'Access denied: You can only delete your own tasks.' };
    }

    setTasks(prev => {
      const next = prev.filter(t => t.id !== taskId);
      localStorage.setItem('tt_tasks', JSON.stringify(next));
      return next;
    });
    await firestoreDeleteDoc('tasks', taskId);
    return { success: true };
  };

  const bulkUpdateBillable = async (taskIds: string[], billable: boolean) => {
    if (!canManage) {
      return { success: false, error: 'Only an Admin or Boss can perform bulk actions.' };
    }

    const nowStr = `${toDhakaDateString()} ${new Date().toLocaleTimeString('en-US', { hour12: false })}`;
    taskIds.forEach(id => {
      const task = tasks.find(t => t.id === id);
      if (task && task.billable !== billable) {
        addAuditLog('task', id, 'billable', String(task.billable), String(billable));
        firestoreUpdateDoc('tasks', id, {
          billable,
          billableChangedByAdmin: true,
          updatedAt: nowStr,
          updatedBy: currentUser.id
        });
      }
    });

    setTasks(prev => {
      const next = prev.map(t =>
        taskIds.includes(t.id)
          ? {
              ...t,
              billable,
              billableChangedByAdmin: true,
              updatedAt: nowStr,
              updatedBy: currentUser.id
            }
          : t
      );
      localStorage.setItem('tt_tasks', JSON.stringify(next));
      return next;
    });
    return { success: true };
  };

  // --- Project Operations ---
  const addProject = async (projectData: Omit<Project, 'id'>) => {
    if (!canCreateProject(currentUser.role)) {
      return { success: false, error: 'You do not have permission to create projects.' };
    }
    const trimmedCode = (projectData.code || '').trim();
    if (!trimmedCode) {
      return { success: false, error: 'Project code is required.' };
    }
    if (!isProjectCodeUnique(projects, trimmedCode)) {
      return {
        success: false,
        error: `Project code "${trimmedCode}" already exists. Every project code must be unique.`
      };
    }

    const prepared = prepareNewProjectInput({ ...projectData, code: trimmedCode }, currentUser);
    const newProject: Project = stripUndefinedFields({
      ...prepared,
      id: `proj-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`
    });

    setProjects(prev => {
      const next = [...prev, newProject];
      localStorage.setItem('tt_projects', JSON.stringify(next));
      return next;
    });
    addAuditLog('project', newProject.id, 'created', '', `${newProject.code} - ${newProject.name}`);
    await firestoreSetDoc('projects', newProject.id, newProject);
    return { success: true };
  };

  const updateProject = async (projectId: string, updates: Partial<Project>) => {
    if (!canManage) {
      return { success: false, error: 'Only an Admin or Boss can modify projects.' };
    }

    const existing = projects.find(p => p.id === projectId);
    if (!existing) return { success: false, error: 'Project not found.' };

    let adjustedUpdates = { ...updates };
    if (updates.code !== undefined) {
      const trimmedCode = updates.code.trim();
      if (!trimmedCode) {
        return { success: false, error: 'Project code cannot be empty.' };
      }
      if (!isProjectCodeUnique(projects, trimmedCode, projectId)) {
        return {
          success: false,
          error: `Project code "${trimmedCode}" is already used by another project. Project codes must be unique.`
        };
      }
      adjustedUpdates.code = trimmedCode;
      if (trimmedCode !== existing.code) {
        addAuditLog('project', projectId, 'code', existing.code, trimmedCode);
      }
    }

    if (updates.shortName !== undefined) {
      const trimmedShort = updates.shortName.trim();
      adjustedUpdates.shortName = trimmedShort ? trimmedShort : undefined;
    }

    if (updates.status && updates.status !== existing.status) {
      adjustedUpdates = applyProjectStatusChange(
        { ...existing, ...adjustedUpdates },
        updates.status,
        toDhakaDateString()
      );
      addAuditLog('project', projectId, 'status', existing.status, updates.status);
    }

    if (updates.percentComplete !== undefined && updates.percentComplete !== existing.percentComplete) {
      addAuditLog('project', projectId, 'percentComplete', `${existing.percentComplete}%`, `${updates.percentComplete}%`);
    }

    setProjects(prev => {
      const next = prev.map(p => (p.id === projectId ? ({ ...p, ...stripUndefinedFields(adjustedUpdates) } as Project) : p));
      localStorage.setItem('tt_projects', JSON.stringify(next));
      return next;
    });
    await firestoreUpdateDoc('projects', projectId, adjustedUpdates);
    return { success: true };
  };

  // --- BU Operations ---
  const addBusinessUnit = async (buData: Omit<BusinessUnit, 'id'>) => {
    if (!canManage) return { success: false, error: 'Admin or Boss only' };
    const newBU: BusinessUnit = {
      ...buData,
      id: `bu-${Date.now()}`
    };
    setBusinessUnits(prev => [...prev, newBU]);
    addAuditLog('bu', newBU.id, 'created', '', newBU.name);
    await firestoreSetDoc('businessUnits', newBU.id, newBU);
    return { success: true };
  };

  const updateBusinessUnit = async (buId: string, updates: Partial<BusinessUnit>) => {
    if (!canManage) return { success: false, error: 'Admin or Boss only' };
    setBusinessUnits(prev => prev.map(b => (b.id === buId ? { ...b, ...updates } : b)));
    await firestoreUpdateDoc('businessUnits', buId, updates);
    return { success: true };
  };

  // --- Rate Operations ---
  const addRate = async (rateData: Omit<Rate, 'id'>) => {
    if (!canManage) return { success: false, error: 'Admin or Boss only' };
    const newRate: Rate = {
      ...rateData,
      id: `rate-${Date.now()}`
    };
    setRates(prev => [...prev, newRate]);
    addAuditLog('rate', newRate.id, 'created', '', `${newRate.amountPerHour} BDT/h (Effective: ${newRate.effectiveFrom})`);
    await firestoreSetDoc('rates', newRate.id, newRate);
    return { success: true };
  };

  const updateRate = async (rateId: string, updates: Partial<Rate>) => {
    if (!canManage) return { success: false, error: 'Admin or Boss only' };
    const existing = rates.find(r => r.id === rateId);
    if (!existing) return { success: false, error: 'Rate not found.' };

    if (updates.amountPerHour && updates.amountPerHour !== existing.amountPerHour) {
      addAuditLog('rate', rateId, 'amountPerHour', String(existing.amountPerHour), String(updates.amountPerHour));
    }

    setRates(prev => prev.map(r => (r.id === rateId ? { ...r, ...updates } : r)));
    await firestoreUpdateDoc('rates', rateId, updates);
    return { success: true };
  };

  // --- Holiday Operations ---
  const addHoliday = async (holData: Omit<Holiday, 'id'>) => {
    if (!canManage) return { success: false, error: 'Admin or Boss only' };
    const newHoliday: Holiday = {
      ...holData,
      id: `hol-${Date.now()}`
    };
    setHolidays(prev => [...prev, newHoliday]);
    addAuditLog('holiday', newHoliday.id, 'created', '', `${newHoliday.name} (${newHoliday.date})`);
    await firestoreSetDoc('holidays', newHoliday.id, newHoliday);
    return { success: true };
  };

  const deleteHoliday = async (holidayId: string) => {
    if (!canManage) return { success: false, error: 'Admin or Boss only' };
    setHolidays(prev => prev.filter(h => h.id !== holidayId));
    await firestoreDeleteDoc('holidays', holidayId);
    return { success: true };
  };

  // --- User Management ---
  const addUser = async (
    name: string,
    email: string,
    role: UserRole,
    designation?: string,
    phone?: string
  ) => {
    if (!canManage) return { success: false, error: 'Only an Admin or Boss can add users.' };
    if (!name || !email) return { success: false, error: 'Name and email are required.' };

    const cleanEmail = email.trim().toLowerCase();
    const emailExists = users.some(u => u.email.toLowerCase() === cleanEmail);
    if (emailExists) {
      return { success: false, error: 'A user with this email already exists.' };
    }

    // Role assignment rule: Admin role can ONLY belong to aishti@gmail.com
    if (role === 'admin' && cleanEmail !== SUPER_ADMIN_EMAIL.toLowerCase()) {
      return {
        success: false,
        error: `Admin role is strictly restricted to ${SUPER_ADMIN_EMAIL}. You can assign Boss or Member role.`
      };
    }

    const newUser: User = {
      id: `user-${Date.now()}`,
      name: name.trim(),
      email: cleanEmail,
      role: cleanEmail === SUPER_ADMIN_EMAIL.toLowerCase() ? 'admin' : role,
      designation: designation || 'Senior Software Engineer',
      phone: phone || '',
      active: true,
      avatar: `https://images.unsplash.com/photo-${1534528741775 + (users.length % 50)}?w=100&auto=format&fit=crop&q=80`
    };

    setUsers(prev => [...prev, newUser]);
    addAuditLog('user', newUser.id, 'created', '', `${newUser.name} (${newUser.role} - ${newUser.designation})`);

    // 1. Persist to Firestore
    await firestoreSetDoc('users', newUser.id, newUser);

    // 2. Automatically provision user in Firebase Auth with DEFAULT_USER_PASSWORD: Team_Code_2026
    provisionFirebaseAuthAccount(cleanEmail, DEFAULT_USER_PASSWORD).catch(err => {
      console.warn('[FirebaseAuth] Auto-provision notice:', err);
    });

    return { success: true };
  };

  const updateUserDesignation = async (userId: string, designation: string) => {
    if (!canManage) return { success: false, error: 'Admin or Boss only' };
    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) return { success: false, error: 'User not found.' };

    addAuditLog('user', userId, 'designation', targetUser.designation || 'None', designation);
    setUsers(prev => prev.map(u => (u.id === userId ? { ...u, designation } : u)));

    if (currentUser.id === userId) {
      setCurrentUser(prev => ({ ...prev, designation }));
    }
    await firestoreUpdateDoc('users', userId, { designation });
    return { success: true };
  };

  const updateUserRole = async (userId: string, role: UserRole) => {
    if (!canManage) return { success: false, error: 'Admin or Boss only' };

    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) return { success: false, error: 'User not found.' };

    // Invariant: Admin Role belongs to aishti@gmail.com only
    if (role === 'admin' && targetUser.email.toLowerCase() !== SUPER_ADMIN_EMAIL.toLowerCase()) {
      return {
        success: false,
        error: `Admin role is strictly restricted to ${SUPER_ADMIN_EMAIL}. You can assign Boss or Member role.`
      };
    }

    // Invariant: Cannot demote the super admin aishti@gmail.com
    if (targetUser.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() && role !== 'admin') {
      return {
        success: false,
        error: `Action blocked: ${SUPER_ADMIN_EMAIL} is the system owner and must remain Admin.`
      };
    }

    addAuditLog('user', userId, 'role', targetUser.role, role);
    setUsers(prev => prev.map(u => (u.id === userId ? { ...u, role } : u)));

    if (currentUser.id === userId) {
      setCurrentUser(prev => ({ ...prev, role }));
    }
    await firestoreUpdateDoc('users', userId, { role });
    return { success: true };
  };

  const toggleUserActive = async (userId: string) => {
    if (!canManage) return { success: false, error: 'Admin or Boss only' };

    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) return { success: false, error: 'User not found.' };

    // Invariant: Cannot deactivate the super admin
    if (targetUser.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() && targetUser.active) {
      return {
        success: false,
        error: `Action blocked: Cannot deactivate ${SUPER_ADMIN_EMAIL} (System Admin).`
      };
    }

    const newActive = !targetUser.active;
    addAuditLog('user', userId, 'active', String(targetUser.active), String(newActive));
    setUsers(prev => prev.map(u => (u.id === userId ? { ...u, active: newActive } : u)));
    await firestoreUpdateDoc('users', userId, { active: newActive });
    return { success: true };
  };

  const deleteUser = async (userId: string) => {
    if (!canManage) return { success: false, error: 'Admin or Boss only' };

    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) return { success: false, error: 'User not found.' };

    // Invariant: Cannot delete the super admin
    if (targetUser.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
      return {
        success: false,
        error: `Action blocked: Cannot remove ${SUPER_ADMIN_EMAIL} (System Admin).`
      };
    }

    if (currentUser.id === userId) {
      return {
        success: false,
        error: 'Action blocked: You cannot delete your own currently active account.'
      };
    }

    addAuditLog('user', userId, 'deleted', `${targetUser.name} (${targetUser.email})`, 'removed');
    setUsers(prev => prev.filter(u => u.id !== userId));
    await firestoreDeleteDoc('users', userId);
    return { success: true };
  };

  // --- Demo Controls ---
  const resetDemoData = () => {
    localStorage.removeItem('tt_demo_cleared');
    localStorage.removeItem('tt_users');
    localStorage.removeItem('tt_bus');
    localStorage.removeItem('tt_projects');
    localStorage.removeItem('tt_rates');
    localStorage.removeItem('tt_holidays');
    localStorage.removeItem('tt_tasks');
    localStorage.removeItem('tt_currency_mode');
    localStorage.removeItem('tt_exchange_rate');
    localStorage.removeItem('tt_work_schedule');
    setCurrencyMode('BDT');
    setExchangeRate(DEFAULT_EXCHANGE_RATE_BDT_PER_USD);
    setWorkSchedule(DEFAULT_WORK_SCHEDULE);
    setUsers(SEED_USERS);
    setCurrentUser(SEED_USERS[0]);
    setBusinessUnits(SEED_BUS);
    setProjects(SEED_PROJECTS);
    setRates(SEED_RATES);
    setHolidays(SEED_HOLIDAYS);
    setTasks(SEED_TASKS);
    setAuditLogs(SEED_AUDIT_LOGS);
    setIsDemoDataActive(true);
  };

  const clearAllDemoData = () => {
    localStorage.setItem('tt_demo_cleared', 'true');
    setTasks([]);
    setProjects([]);
    setAuditLogs([]);
    setIsDemoDataActive(false);
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        users,
        businessUnits,
        projects,
        rates,
        holidays,
        tasks,
        auditLogs,
        isDemoDataActive,
        isAdmin,
        isBoss,
        canManage,
        workSchedule,
        updateWorkSchedule,
        updateDayScheduleType,
        resetWorkSchedule,
        currencyMode,
        setCurrencyMode,
        exchangeRate,
        updateExchangeRate,
        formatMoney,
        formatRateMoney,
        calculateCharge,
        isAuthenticated,
        signInUser,
        signOutUser,
        switchUser,
        updateUserProfile,
        addTask,
        updateTask,
        deleteTask,
        bulkUpdateBillable,
        activeTimers,
        myActiveTimers,
        lastUsedBuId,
        lastUsedProjectId,
        startTaskTimer,
        stopTaskTimer,
        discardTaskTimer,
        taskTemplates,
        saveTaskTemplate,
        deleteTaskTemplate,
        markTaskTemplateUsed,
        addProject,
        updateProject,
        addBusinessUnit,
        updateBusinessUnit,
        addRate,
        updateRate,
        addHoliday,
        deleteHoliday,
        addUser,
        updateUserRole,
        updateUserDesignation,
        toggleUserActive,
        deleteUser,
        resetDemoData,
        clearAllDemoData
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
