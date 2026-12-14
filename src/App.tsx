import React, { useState, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar, NavTab } from './components/layout/Sidebar';
import { CalendarView } from './components/calendar/CalendarView';
import { MyTasksView } from './components/tasks/MyTasksView';
import { TeamView } from './components/team/TeamView';
import { R1UsageSummary } from './components/reports/R1UsageSummary';
import { R2TeamMatrix } from './components/reports/R2TeamMatrix';
import { R3BuChargeReport } from './components/reports/R3BuChargeReport';
import { R4WeeklyTimesheet } from './components/reports/R4WeeklyTimesheet';
import { R5ProjectDashboard } from './components/reports/R5ProjectDashboard';
import { SettingsView } from './components/settings/SettingsView';
import { AuditLogView } from './components/audit/AuditLogView';
import { TaskModal } from './components/tasks/TaskModal';
import { AuthModal } from './components/auth/AuthModal';
import { HomePage } from './components/auth/HomePage';
import { ProfileModal } from './components/profile/ProfileModal';
import { MyProjectsView } from './components/projects/MyProjectsView';
import { ProjectFormModal } from './components/projects/ProjectFormModal';
import { ChatbotAssistant } from './components/assistant/ChatbotAssistant';
import { Task, Project } from './types';
import { testConnection } from './lib/firebase';

const MainAppContent: React.FC = () => {
  const { isAuthenticated, currentUser, tasks, businessUnits, holidays, canManage, isAdmin, isBoss } = useApp();

  // Active navigation tab
  const [currentTab, setCurrentTab] = useState<NavTab>(() => {
    return canManage ? 'dashboard' : 'my_calendar';
  });

  // Mobile navigation drawer state
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Reset landing tab cleanly on sign-in or role change
  const prevAuthRef = React.useRef(isAuthenticated);
  useEffect(() => {
    if (isAuthenticated && !prevAuthRef.current) {
      setCurrentTab(canManage ? 'dashboard' : 'my_calendar');
    } else if (!canManage && ['dashboard', 'team_view', 'r2_matrix', 'r3_bu_charges', 'r5_projects', 'settings', 'audit_log'].includes(currentTab)) {
      setCurrentTab('my_calendar');
    }
    prevAuthRef.current = isAuthenticated;
  }, [isAuthenticated, canManage, currentTab]);

  // Test Firestore connection on boot
  useEffect(() => {
    testConnection();
  }, []);

  // Modal states
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskToEdit, setTaskToEdit] = useState<Task | null>(null);
  const [modalInitialDate, setModalInitialDate] = useState<string | undefined>();
  const [modalInitialTime, setModalInitialTime] = useState<string | undefined>();
  const [modalInitialBuId, setModalInitialBuId] = useState<string | undefined>();
  const [modalInitialProjectId, setModalInitialProjectId] = useState<string | undefined>();
  const [modalInitialTitle, setModalInitialTitle] = useState<string | undefined>();
  const [modalInitialEntryMode, setModalInitialEntryMode] = useState<'manual' | 'timer'>('manual');
  const [isQuickProjectModalOpen, setIsQuickProjectModalOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [assistantInitialTab, setAssistantInitialTab] = useState<'chat' | 'guide'>('chat');
  const [taskToast, setTaskToast] = useState<string | null>(null);
  const [toastTask, setToastTask] = useState<Task | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'forgot' | 'modify_admin_password'>('signin');
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Handlers
  const handleOpenAddTask = (
    date?: string,
    time?: string,
    projectId?: string,
    buId?: string,
    title?: string,
    entryMode: 'manual' | 'timer' = 'manual'
  ) => {
    setTaskToEdit(null);
    setModalInitialDate(date);
    setModalInitialTime(time);
    setModalInitialProjectId(projectId);
    setModalInitialBuId(buId);
    setModalInitialTitle(title);
    setModalInitialEntryMode(entryMode);
    setIsTaskModalOpen(true);
  };

  const handleEditTask = (task: Task) => {
    setTaskToEdit(task);
    setModalInitialDate(undefined);
    setModalInitialTime(undefined);
    setModalInitialProjectId(undefined);
    setModalInitialBuId(undefined);
    setModalInitialTitle(undefined);
    setModalInitialEntryMode('manual');
    setIsTaskModalOpen(true);
  };

  const handleSelectProjectFromDashboard = (project: Project) => {
    // Navigate to settings with project selected, or filter team view
    setCurrentTab('settings');
  };

  // Filter tasks for member's calendar
  const myTasks = tasks.filter(t => t.userId === currentUser.id);

  if (!isAuthenticated) {
    return (
      <>
        <HomePage
          onOpenAdminSecurity={() => {
            setAuthModalMode('modify_admin_password');
            setIsAuthModalOpen(true);
          }}
        />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          initialMode={authModalMode}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Navbar
        onOpenAuth={() => {
          setAuthModalMode('signin');
          setIsAuthModalOpen(true);
        }}
        onOpenProfile={() => setIsProfileOpen(true)}
        onTimerCompleted={loggedTask => {
          setToastTask(loggedTask);
          setTaskToast(`Timer ended & logged "${loggedTask.title}" (${loggedTask.durationMinutes}m).`);
        }}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
      />

      <div className="flex-1 max-w-7xl w-full mx-auto flex flex-col md:flex-row">
        <Sidebar
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          onOpenProfile={() => setIsProfileOpen(true)}
          onOpenAssistant={(tab = 'chat') => {
            setAssistantInitialTab(tab);
            setIsAssistantOpen(true);
          }}
          isOpenMobile={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {/* Member Views */}
          {currentTab === 'my_calendar' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">My Calendar</h1>
                  <p className="text-xs text-slate-500">
                    Month, week, and day views of your logged tasks. Click any slot to add hours.
                  </p>
                </div>
              </div>
              <CalendarView
                tasks={myTasks}
                businessUnits={businessUnits}
                holidays={holidays}
                onAddTask={handleOpenAddTask}
                onEditTask={handleEditTask}
              />
            </div>
          )}

          {currentTab === 'my_tasks' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">My Task Timesheet</h1>
                <p className="text-xs text-slate-500">
                  Search, filter, edit and export your logged daily tasks and hours.
                </p>
              </div>
              <MyTasksView onAddTask={handleOpenAddTask} onEditTask={handleEditTask} />
            </div>
          )}

          {currentTab === 'my_projects' && (
            <MyProjectsView
              onOpenLogTask={(projectId, buId) => {
                handleOpenAddTask(undefined, undefined, projectId, buId);
              }}
            />
          )}

          {currentTab === 'my_report' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">My Usage Summary (R1)</h1>
                <p className="text-xs text-slate-500">
                  BU and Project summary for your logged tasks and hours.
                </p>
              </div>
              <R1UsageSummary onEditTask={handleEditTask} forSelfOnly={true} />
            </div>
          )}

          {currentTab === 'my_timesheet' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">My Weekly Timesheet (R4)</h1>
                <p className="text-xs text-slate-500">
                  Saturday to Friday daily hours and missing day tracker.
                </p>
              </div>
              <R4WeeklyTimesheet forSelfOnly={true} />
            </div>
          )}

          {/* Management Views (Admin & Boss) */}
          {canManage && currentTab === 'dashboard' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Project Status Dashboard (R5)
                </h1>
                <p className="text-xs text-slate-500">
                  Executive overview of project health, status distributions, budget consumption and delivery dates.
                </p>
              </div>
              <R5ProjectDashboard onSelectProject={handleSelectProjectFromDashboard} />
            </div>
          )}

          {canManage && currentTab === 'team_view' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Team Work & Timesheets</h1>
                <p className="text-xs text-slate-500">
                  Review all team tasks, switch between calendar and list, bulk modify billable status, and calculate charges.
                </p>
              </div>
              <TeamView onAddTask={handleOpenAddTask} onEditTask={handleEditTask} />
            </div>
          )}

          {canManage && currentTab === 'r1_usage' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  R1. Usage Summary (BU and Project)
                </h1>
                <p className="text-xs text-slate-500">
                  Aggregated hours grouped BU → Project, stacked bar chart, and detail drilldown.
                </p>
              </div>
              <R1UsageSummary onEditTask={handleEditTask} />
            </div>
          )}

          {canManage && currentTab === 'r2_matrix' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">R2. Team Matrix</h1>
                <p className="text-xs text-slate-500">
                  Matrix grid: One row per person, columns per BU or Project, with drilldown modal.
                </p>
              </div>
              <R2TeamMatrix />
            </div>
          )}

          {canManage && currentTab === 'r3_bu_charges' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">R3. BU Charge Report</h1>
                <p className="text-xs text-slate-500">
                  Calculate what to charge each Business Unit based on billable hours and effective rates.
                </p>
              </div>
              <R3BuChargeReport />
            </div>
          )}

          {canManage && currentTab === 'r4_weekly' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">R4. Weekly Timesheet</h1>
                <p className="text-xs text-slate-500">
                  Team timesheet grid (Saturday to Friday), color-coded missing/incomplete days and monthly penalty counter.
                </p>
              </div>
              <R4WeeklyTimesheet />
            </div>
          )}

          {canManage && currentTab === 'r5_projects' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  R5. Project Status Dashboard
                </h1>
                <p className="text-xs text-slate-500">
                  Project lifecycle status, progress percentages, budget usage and overdue flags.
                </p>
              </div>
              <R5ProjectDashboard onSelectProject={handleSelectProjectFromDashboard} />
            </div>
          )}

          {canManage && currentTab === 'settings' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Portal Administration & Settings</h1>
                <p className="text-xs text-slate-500">
                  Configure team members, business units, projects, billing rates, working days, holidays, and demo data.
                </p>
              </div>
              <SettingsView />
            </div>
          )}

          {canManage && currentTab === 'audit_log' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Audit Trail</h1>
                <p className="text-xs text-slate-500">
                  Track who modified what across tasks, project statuses, billable values and user roles.
                </p>
              </div>
              <AuditLogView />
            </div>
          )}
        </main>
      </div>

      {taskToast && (
        <div
          role="status"
          className="fixed top-20 right-5 z-50 flex items-center gap-3 px-4 py-3 bg-slate-900 text-white text-xs font-medium rounded-xl shadow-lg border border-slate-700"
        >
          <span>{taskToast}</span>
          {toastTask && (
            <button
              type="button"
              onClick={() => {
                handleEditTask(toastTask);
                setTaskToast(null);
                setToastTask(null);
              }}
              className="px-2 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-semibold whitespace-nowrap shrink-0"
            >
              Edit Task
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setTaskToast(null);
              setToastTask(null);
            }}
            className="text-slate-300 hover:text-white font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Task Modal */}
      <TaskModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        taskToEdit={taskToEdit}
        initialDate={modalInitialDate}
        initialTime={modalInitialTime}
        initialBuId={modalInitialBuId}
        initialProjectId={modalInitialProjectId}
        initialTitle={modalInitialTitle}
        initialEntryMode={modalInitialEntryMode}
        onSaved={({ title, date, isEdit, isTimerStart }) => {
          setToastTask(null);
          if (isTimerStart) {
            setTaskToast(`Live timer started for "${title}" — visible in top bar.`);
          } else {
            setTaskToast(`${isEdit ? 'Updated' : 'Logged'} task "${title}" (${date}).`);
          }
        }}
      />

      {/* Global Quick Project Creation Modal (accessible from Assistant / Quick Guide) */}
      <ProjectFormModal
        isOpen={isQuickProjectModalOpen}
        onClose={() => setIsQuickProjectModalOpen(false)}
        onSuccess={msg => {
          setToastTask(null);
          setTaskToast(msg);
        }}
      />

      {/* Data-Aware Multi-Turn Gemini Chatbot & Quick Guide */}
      <ChatbotAssistant
        isOpen={isAssistantOpen}
        initialTab={assistantInitialTab}
        onOpen={(tab = 'chat') => {
          setAssistantInitialTab(tab);
          setIsAssistantOpen(true);
        }}
        onClose={() => setIsAssistantOpen(false)}
        onEditTask={handleEditTask}
        onOpenLogTask={opts => {
          handleOpenAddTask(
            opts?.date,
            undefined,
            opts?.projectId,
            opts?.buId,
            opts?.title,
            opts?.entryMode || 'manual'
          );
        }}
        onOpenNewProject={() => setIsQuickProjectModalOpen(true)}
        onNavigateTab={setCurrentTab}
        onTaskLoggedFromBot={loggedTask => {
          setToastTask(loggedTask);
          setTaskToast(`Assistant logged "${loggedTask.title}" (${loggedTask.durationMinutes}m).`);
        }}
      />

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        initialMode={authModalMode}
      />

      {/* Profile & Change Password Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainAppContent />
    </AppProvider>
  );
}
