import React from 'react';
import { useApp } from '../../context/AppContext';
import {
  Calendar,
  CheckSquare,
  Briefcase,
  BarChart3,
  Clock,
  LayoutDashboard,
  Users,
  FileSpreadsheet,
  Settings,
  ShieldAlert,
  ChevronRight,
  LogOut,
  Bot
} from 'lucide-react';

export type NavTab =
  | 'my_calendar'
  | 'my_tasks'
  | 'my_projects'
  | 'my_report'
  | 'my_timesheet'
  | 'dashboard'
  | 'team_view'
  | 'r1_usage'
  | 'r2_matrix'
  | 'r3_bu_charges'
  | 'r4_weekly'
  | 'r5_projects'
  | 'settings'
  | 'audit_log';

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenProfile?: () => void;
  onOpenAssistant?: (tab?: 'chat' | 'guide') => void;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  onOpenProfile,
  onOpenAssistant,
  isOpenMobile = false,
  onCloseMobile
}) => {
  const { currentUser, canManage, isAdmin, isBoss, signOutUser } = useApp();

  const handleSelect = (tab: NavTab) => {
    onSelectTab(tab);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <aside
      className={`shrink-0 bg-white md:min-h-[calc(100vh-4rem)] border-r border-slate-200 p-4 space-y-6 ${
        isOpenMobile ? 'block w-full' : 'hidden md:block md:w-64'
      }`}
    >
      {/* Member Navigation Section */}
      <div className="space-y-1">
        <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          My Workspace
        </div>

        <button
          onClick={() => handleSelect('my_calendar')}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
            currentTab === 'my_calendar'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4" />
            <span>My Calendar</span>
          </div>
          {currentTab === 'my_calendar' && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
        </button>

        <button
          onClick={() => handleSelect('my_tasks')}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
            currentTab === 'my_tasks'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <CheckSquare className="w-4 h-4" />
            <span>My Tasks</span>
          </div>
          {currentTab === 'my_tasks' && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
        </button>

        <button
          onClick={() => handleSelect('my_projects')}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
            currentTab === 'my_projects'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Briefcase className="w-4 h-4" />
            <span>My Projects</span>
          </div>
          {currentTab === 'my_projects' && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
        </button>

        <button
          onClick={() => handleSelect('my_report')}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
            currentTab === 'my_report'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-4 h-4" />
            <span>My Report (R1)</span>
          </div>
          {currentTab === 'my_report' && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
        </button>

        <button
          onClick={() => handleSelect('my_timesheet')}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
            currentTab === 'my_timesheet'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4" />
            <span>My Timesheet (R4)</span>
          </div>
          {currentTab === 'my_timesheet' && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
        </button>

        {onOpenProfile && (
          <button
            onClick={onOpenProfile}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl text-slate-700 hover:bg-slate-100 transition-all"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-4 h-4 flex items-center justify-center font-bold text-indigo-600">👤</span>
              <span>My Profile & Password</span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 opacity-40" />
          </button>
        )}

        {onOpenAssistant && (
          <button
            type="button"
            onClick={() => {
              onOpenAssistant('chat');
              if (onCloseMobile) onCloseMobile();
            }}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 transition-all"
          >
            <div className="flex items-center gap-2.5">
              <Bot className="w-4 h-4 text-indigo-600" />
              <span>AI Assistant &amp; Guide</span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
          </button>
        )}
      </div>

      {/* Management Navigation Section (Admin & Boss) */}
      {canManage && (
        <div className="space-y-1 pt-4 border-t border-slate-100">
          <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Management</span>
            <span className="text-[9px] bg-indigo-50 text-indigo-700 px-1.5 py-0.2 rounded-sm font-bold">
              {isAdmin ? 'System Admin' : 'Boss'}
            </span>
          </div>

          <button
            onClick={() => onSelectTab('dashboard')}
            className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
              currentTab === 'dashboard'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <LayoutDashboard className="w-4 h-4" />
              <span>Project Dashboard (R5)</span>
            </div>
            {currentTab === 'dashboard' && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
          </button>

          <button
            onClick={() => onSelectTab('team_view')}
            className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
              currentTab === 'team_view'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4" />
              <span>Team View & Actions</span>
            </div>
            {currentTab === 'team_view' && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
          </button>

          {/* Sub-Reports */}
          <div className="pt-2 pl-2 space-y-1">
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Reports Suite (R1 - R5)
            </div>

            <button
              onClick={() => onSelectTab('r1_usage')}
              className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                currentTab === 'r1_usage'
                  ? 'bg-indigo-50 text-indigo-700 font-bold'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>R1. Usage Summary</span>
            </button>

            <button
              onClick={() => onSelectTab('r2_matrix')}
              className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                currentTab === 'r2_matrix'
                  ? 'bg-indigo-50 text-indigo-700 font-bold'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>R2. Team Matrix</span>
            </button>

            <button
              onClick={() => onSelectTab('r3_bu_charges')}
              className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                currentTab === 'r3_bu_charges'
                  ? 'bg-indigo-50 text-indigo-700 font-bold'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>R3. BU Charge Report</span>
            </button>

            <button
              onClick={() => onSelectTab('r4_weekly')}
              className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                currentTab === 'r4_weekly'
                  ? 'bg-indigo-50 text-indigo-700 font-bold'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>R4. Weekly Timesheet</span>
            </button>

            <button
              onClick={() => onSelectTab('r5_projects')}
              className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                currentTab === 'r5_projects'
                  ? 'bg-indigo-50 text-indigo-700 font-bold'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>R5. Project Status</span>
            </button>
          </div>

          {/* Settings & Audit */}
          <div className="pt-3 border-t border-slate-100 space-y-1">
            <button
              onClick={() => onSelectTab('settings')}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
                currentTab === 'settings'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Settings className="w-4 h-4" />
                <span>Portal Settings</span>
              </div>
              {currentTab === 'settings' && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
            </button>

            <button
              onClick={() => onSelectTab('audit_log')}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
                currentTab === 'audit_log'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4" />
                <span>Audit Trail</span>
              </div>
              {currentTab === 'audit_log' && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
            </button>
          </div>
        </div>
      )}

      <div className="pt-4 border-t border-slate-100">
        <button
          type="button"
          onClick={async () => {
            if (onCloseMobile) onCloseMobile();
            await signOutUser();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl text-rose-700 hover:bg-rose-50 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};
