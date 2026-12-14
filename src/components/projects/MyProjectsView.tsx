import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Project, BusinessUnit } from '../../types';
import {
  getProjectsVisibleToUser,
  isUserAssignedToProject,
  isProjectOverdue,
  canCreateProject
} from '../../utils/projectUtils';
import { formatMinutesToHours, toDhakaDateString } from '../../utils/timeUtils';
import { ProjectFormModal } from './ProjectFormModal';
import {
  Briefcase,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  Search,
  Edit2
} from 'lucide-react';

interface MyProjectsViewProps {
  onOpenLogTask: (projectId?: string, buId?: string) => void;
}

export const MyProjectsView: React.FC<MyProjectsViewProps> = ({ onOpenLogTask }) => {
  const { currentUser, projects, businessUnits, tasks, canManage, users } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [buFilter, setBuFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showOnlyDirectlyAssigned, setShowOnlyDirectlyAssigned] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projectNotice, setProjectNotice] = useState<string | null>(null);

  const allowCreate = canCreateProject(currentUser.role);
  const todayStr = toDhakaDateString();

  // Map of BUs
  const buMap = useMemo(() => {
    const map: Record<string, BusinessUnit> = {};
    businessUnits.forEach(bu => (map[bu.id] = bu));
    return map;
  }, [businessUnits]);

  // Map of Users
  const userMap = useMemo(() => {
    const map: Record<string, any> = {};
    users.forEach(u => (map[u.id] = u));
    return map;
  }, [users]);

  // Compute visible projects based on user permissions
  const visibleProjects = useMemo(() => {
    if (!canManage) {
      // Regular members strictly see only projects they are assigned to
      return getProjectsVisibleToUser(projects, currentUser);
    }
    // Managers can toggle between their own assigned projects and all company projects
    if (showOnlyDirectlyAssigned) {
      return projects.filter(p => isUserAssignedToProject(p, currentUser.id));
    }
    return projects;
  }, [projects, currentUser, canManage, showOnlyDirectlyAssigned]);

  // Filtered by search, BU, status
  const filteredProjects = useMemo(() => {
    return visibleProjects.filter(p => {
      if (buFilter !== 'all' && p.buId !== buFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = p.name.toLowerCase().includes(q);
        const matchesShort = (p.shortName || '').toLowerCase().includes(q);
        const matchesCode = p.code.toLowerCase().includes(q);
        const bu = buMap[p.buId];
        const matchesBu = bu ? bu.name.toLowerCase().includes(q) || bu.code.toLowerCase().includes(q) : false;
        if (!matchesName && !matchesShort && !matchesCode && !matchesBu) return false;
      }
      return true;
    });
  }, [visibleProjects, buFilter, statusFilter, searchQuery, buMap]);

  // Total stats for the current user
  const stats = useMemo(() => {
    let totalAssigned = visibleProjects.length;
    let inProgress = visibleProjects.filter(p => p.status === 'In Progress').length;
    let completed = visibleProjects.filter(p => p.status === 'Completed').length;
    let overdue = visibleProjects.filter(p => isProjectOverdue(p, todayStr)).length;

    // Logged minutes by current user across assigned projects
    const myLoggedMinutes = tasks
      .filter(t => t.userId === currentUser.id && visibleProjects.some(p => p.id === t.projectId))
      .reduce((acc, t) => acc + (t.durationMinutes || 0), 0);

    return { totalAssigned, inProgress, completed, overdue, myLoggedMinutes };
  }, [visibleProjects, tasks, currentUser.id, todayStr]);

  const getStatusBadge = (status: Project['status']) => {
    switch (status) {
      case 'In Progress':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-50 text-blue-700 border border-blue-200">In Progress</span>;
      case 'Not Started':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-slate-100 text-slate-700 border border-slate-200">Not Started</span>;
      case 'On Hold':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-700 border border-amber-200">On Hold</span>;
      case 'Completed':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Completed</span>;
      case 'Cancelled':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-rose-50 text-rose-700 border border-rose-200">Cancelled</span>;
      default:
        return null;
    }
  };

  const handleOpenNewProject = () => {
    setProjectNotice(null);
    setEditingProject(null);
    setIsProjectModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <Briefcase className="w-5 h-5" />
            </span>
            <h1 className="text-xl font-bold text-slate-900">My Projects</h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {canManage
              ? 'Executive overview: All projects you supervise, manage, or create.'
              : 'Create new projects or log hours on projects assigned to you.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManage && (
            <button
              onClick={() => setShowOnlyDirectlyAssigned(!showOnlyDirectlyAssigned)}
              className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 ${
                showOnlyDirectlyAssigned
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {showOnlyDirectlyAssigned ? '✓ Showing My Personal Assignments' : 'Show Only My Personal Projects'}
            </button>
          )}

          {allowCreate && (
            <button
              type="button"
              onClick={handleOpenNewProject}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenLogTask()}
            className="px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Log Task</span>
          </button>
        </div>
      </div>

      {projectNotice && (
        <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{projectNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setProjectNotice(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Assigned Projects</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{stats.totalAssigned}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Active scope</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider">In Progress</div>
          <div className="text-2xl font-bold text-blue-700 mt-1 font-mono tabular-nums">{stats.inProgress}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Underway</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">Completed</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 font-mono tabular-nums">{stats.completed}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Finished delivery</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider">My Logged Hours</div>
          <div className="text-2xl font-bold text-indigo-900 mt-1 font-mono tabular-nums">{formatMinutesToHours(stats.myLoggedMinutes)}h</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Across your projects</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[220px] relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search projects by code or name..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* BU Filter */}
          <select
            value={buFilter}
            onChange={e => setBuFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden"
          >
            <option value="all">All Business Units</option>
            {businessUnits.map(bu => (
              <option key={bu.id} value={bu.id}>
                {bu.code} - {bu.name}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden"
          >
            <option value="all">All Statuses</option>
            <option value="In Progress">In Progress</option>
            <option value="Not Started">Not Started</option>
            <option value="On Hold">On Hold</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Projects List */}
      {filteredProjects.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-2xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Briefcase className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800">No Assigned Projects Found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {searchQuery || buFilter !== 'all' || statusFilter !== 'all'
              ? 'No projects match your current filters. Try clearing your search parameters.'
              : 'You have not been assigned to any projects yet. Click "New Project" below to create one.'}
          </p>
          {allowCreate && (
            <button
              type="button"
              onClick={handleOpenNewProject}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProjects.map(proj => {
            const bu = buMap[proj.buId];
            const isOverdue = isProjectOverdue(proj, todayStr);
            const isOwner = proj.ownerUserId === currentUser.id;
            const myResource = proj.resources?.find(r => r.userId === currentUser.id);

            // Logged minutes by this user on this project
            const userProjectMinutes = tasks
              .filter(t => t.userId === currentUser.id && t.projectId === proj.id)
              .reduce((sum, t) => sum + (t.durationMinutes || 0), 0);

            // Total logged minutes by all resources on this project
            const totalProjectMinutes = tasks
              .filter(t => t.projectId === proj.id)
              .reduce((sum, t) => sum + (t.durationMinutes || 0), 0);

            const ownerUser = userMap[proj.ownerUserId];

            return (
              <div
                key={proj.id}
                className="bg-white rounded-3xl border border-slate-200 p-5 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between space-y-4"
              >
                <div>
                  {/* Top Tags */}
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {bu && (
                        <span
                          className="px-2 py-0.5 rounded-lg text-[11px] font-bold text-white shadow-2xs"
                          style={{ backgroundColor: bu.color }}
                        >
                          {bu.code}
                        </span>
                      )}
                      <span className="text-xs font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">
                        {proj.code}
                      </span>
                      {isOwner && (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                          Project Owner
                        </span>
                      )}
                      {myResource && !isOwner && (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                          Assigned Resource
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isOverdue && (
                        <span className="px-2 py-0.5 text-[10px] font-bold text-rose-700 bg-rose-100 rounded-lg flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          <span>Overdue</span>
                        </span>
                      )}
                      {getStatusBadge(proj.status)}
                    </div>
                  </div>

                  {/* Project Title */}
                  <h3 className="font-bold text-slate-900 text-base leading-snug">
                    {proj.name}
                  </h3>
                  {ownerUser && (
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Managed by <span className="font-medium text-slate-700">{ownerUser.name}</span>
                    </p>
                  )}
                </div>

                {/* Progress bar */}
                <div className="space-y-1.5 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">Progress</span>
                    <span className="font-bold text-slate-900 font-mono">{proj.percentComplete}%</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        proj.percentComplete >= 100
                          ? 'bg-emerald-500'
                          : proj.percentComplete >= 60
                          ? 'bg-indigo-600'
                          : 'bg-blue-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, proj.percentComplete))}%` }}
                    />
                  </div>
                </div>

                {/* Meta Grid */}
                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100">
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Target End Date</div>
                    <div className="font-semibold text-slate-800 font-mono flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{proj.targetEndDate || 'Ongoing'}</span>
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">My Hours Logged</div>
                    <div className="font-semibold text-indigo-700 font-mono flex items-center gap-1 mt-0.5">
                      <Clock className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{formatMinutesToHours(userProjectMinutes)}h</span>
                      {myResource?.budgetHours && (
                        <span className="text-slate-400 text-[10px]">/ {myResource.budgetHours}h budget</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Action */}
                <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-100">
                  <div className="text-[11px] text-slate-400">
                    Total Project: <span className="font-mono font-medium text-slate-700">{formatMinutesToHours(totalProjectMinutes)}h</span>
                    {proj.budgetHours && ` of ${proj.budgetHours}h`}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => {
                          setProjectNotice(null);
                          setEditingProject(proj);
                          setIsProjectModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-700 hover:bg-slate-100 rounded-xl transition-colors"
                        title="Edit project"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenLogTask(proj.id, proj.buId)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Log Hours</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ProjectFormModal
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        editingProject={editingProject}
        onSuccess={msg => setProjectNotice(msg)}
      />
    </div>
  );
};

