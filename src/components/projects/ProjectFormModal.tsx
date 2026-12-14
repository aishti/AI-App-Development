import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Project, ProjectResource, ProjectStatus } from '../../types';
import { getEffectiveRate } from '../../utils/rateCalculator';
import {
  generateUniqueProjectCode,
  isProjectCodeUnique,
  resolveBusinessUnitCodePrefix
} from '../../utils/projectUtils';
import { toDhakaDateString } from '../../utils/timeUtils';
import { Plus, Trash2, X, Briefcase, AlertTriangle, RefreshCw, CheckCircle2 } from 'lucide-react';

interface ProjectFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingProject?: Project | null;
  onSuccess?: (message: string) => void;
}

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
  isOpen,
  onClose,
  editingProject = null,
  onSuccess
}) => {
  const {
    currentUser,
    users,
    businessUnits,
    projects,
    rates,
    exchangeRate,
    canManage,
    addProject,
    updateProject
  } = useApp();

  const [projName, setProjName] = useState('');
  const [projShortName, setProjShortName] = useState('');
  const [projCode, setProjCode] = useState('');
  const [isCodeCustom, setIsCodeCustom] = useState(false);
  const [projBuId, setProjBuId] = useState('');
  const [projStatus, setProjStatus] = useState<ProjectStatus>('In Progress');
  const [projPercent, setProjPercent] = useState<number>(0);
  const [projStartDate, setProjStartDate] = useState(toDhakaDateString());
  const [projTargetEndDate, setProjTargetEndDate] = useState(toDhakaDateString());
  const [projActualEndDate, setProjActualEndDate] = useState('');
  const [projBudgetHours, setProjBudgetHours] = useState('');
  const [projOwnerUserId, setProjOwnerUserId] = useState(currentUser.id);
  const [projResources, setProjResources] = useState<ProjectResource[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize fields only when modal opens or editing target changes
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (editingProject) {
      setProjName(editingProject.name);
      setProjShortName(editingProject.shortName || '');
      setProjCode(editingProject.code);
      setIsCodeCustom(true);
      setProjBuId(editingProject.buId || businessUnits[0]?.id || '');
      setProjStatus(editingProject.status);
      setProjPercent(editingProject.percentComplete);
      setProjStartDate(editingProject.startDate);
      setProjTargetEndDate(editingProject.targetEndDate);
      setProjActualEndDate(editingProject.actualEndDate || '');
      setProjBudgetHours(editingProject.budgetHours ? String(editingProject.budgetHours) : '');
      setProjOwnerUserId(editingProject.ownerUserId || currentUser.id);
      setProjResources(editingProject.resources ? editingProject.resources.map(r => ({ ...r })) : []);
    } else {
      const defaultBu = businessUnits.find(b => b.active) || businessUnits[0];
      const defaultBuId = defaultBu?.id || '';
      setProjName('');
      setProjShortName('');
      setIsCodeCustom(false);
      setProjBuId(defaultBuId);
      setProjCode(
        generateUniqueProjectCode({
          bu: defaultBu,
          shortName: '',
          existingProjects: projects
        })
      );
      setProjStatus('In Progress');
      setProjPercent(0);
      setProjStartDate(toDhakaDateString());
      setProjTargetEndDate(toDhakaDateString());
      setProjActualEndDate('');
      setProjBudgetHours('');
      setProjOwnerUserId(currentUser.id);
      setProjResources([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingProject?.id]);

  // Auto-update generated Project Code when BU or Short Name changes (unless manually customized)
  useEffect(() => {
    if (!isOpen || isCodeCustom) return;
    const selectedBu = businessUnits.find(b => b.id === projBuId) || null;
    const generated = generateUniqueProjectCode({
      bu: selectedBu,
      shortName: projShortName,
      existingProjects: projects,
      excludeProjectId: editingProject?.id
    });
    setProjCode(generated);
  }, [isOpen, isCodeCustom, projBuId, projShortName, businessUnits, projects, editingProject?.id]);

  const selectedBu = useMemo(
    () => businessUnits.find(b => b.id === projBuId) || null,
    [businessUnits, projBuId]
  );
  const buPrefix = resolveBusinessUnitCodePrefix(selectedBu);

  const conflictingProject = useMemo(() => {
    const trimmed = projCode.trim().toLowerCase();
    if (!trimmed) return null;
    return (
      projects.find(
        p => p.id !== editingProject?.id && (p.code || '').trim().toLowerCase() === trimmed
      ) || null
    );
  }, [projects, projCode, editingProject?.id]);

  const codeIsUnique = Boolean(projCode.trim()) && isProjectCodeUnique(projects, projCode, editingProject?.id);

  if (!isOpen) return null;

  const handleRegenerateCode = () => {
    setIsCodeCustom(false);
    const generated = generateUniqueProjectCode({
      bu: selectedBu,
      shortName: projShortName,
      existingProjects: projects,
      excludeProjectId: editingProject?.id
    });
    setProjCode(generated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!projBuId) {
      setErrorMsg('Business Unit is required.');
      return;
    }
    if (!editingProject && !projShortName.trim()) {
      setErrorMsg('Short Name is required for new project code generation.');
      return;
    }
    if (!projCode.trim() || !projName.trim()) {
      setErrorMsg('Project Code and Project Name are required.');
      return;
    }
    if (!codeIsUnique) {
      setErrorMsg(
        `Project Code "${projCode.trim()}" is already assigned to ${conflictingProject?.name || 'another project'}. Please use a unique code.`
      );
      return;
    }

    const parsedBudget = projBudgetHours ? parseFloat(projBudgetHours) : undefined;
    const budgetVal = parsedBudget !== undefined && !isNaN(parsedBudget) ? parsedBudget : undefined;

    setIsSubmitting(true);
    try {
      if (editingProject) {
        const res = await updateProject(editingProject.id, {
          name: projName.trim(),
          shortName: projShortName.trim() || undefined,
          code: projCode.trim(),
          buId: projBuId,
          status: projStatus,
          percentComplete: projPercent,
          startDate: projStartDate,
          targetEndDate: projTargetEndDate,
          actualEndDate: projActualEndDate || undefined,
          budgetHours: budgetVal,
          ownerUserId: projOwnerUserId,
          resources: projResources
        });
        if (!res.success) {
          setErrorMsg(res.error || 'Failed to update project.');
          setIsSubmitting(false);
          return;
        }
        onSuccess?.(`Project ${projCode.trim()} updated.`);
      } else {
        const res = await addProject({
          name: projName.trim(),
          shortName: projShortName.trim(),
          code: projCode.trim(),
          buId: projBuId,
          status: projStatus,
          percentComplete: projPercent,
          startDate: projStartDate,
          targetEndDate: projTargetEndDate,
          actualEndDate: projActualEndDate || undefined,
          budgetHours: budgetVal,
          ownerUserId: projOwnerUserId || currentUser.id,
          resources: projResources,
          active: true
        });
        if (!res.success) {
          setErrorMsg(res.error || 'Failed to create project.');
          setIsSubmitting(false);
          return;
        }
        onSuccess?.(`Project ${projCode.trim()} created.`);
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'An unexpected error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden my-8">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
              <Briefcase className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                {editingProject ? 'Edit Project' : 'New Project'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {canManage
                  ? 'Configure project timeline, team allocations, and billing costs.'
                  : 'Create a new project and allocate team members. Standard designation rates apply.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="project-bu" className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Business Unit <span className="text-rose-500">*</span>
              </label>
              <select
                id="project-bu"
                value={projBuId}
                onChange={e => setProjBuId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                required
              >
                {businessUnits
                  .filter(bu => bu.active || bu.id === editingProject?.buId)
                  .map(bu => (
                    <option key={bu.id} value={bu.id}>
                      {bu.code} - {bu.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label htmlFor="project-short-name" className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Short Name {!editingProject && <span className="text-rose-500">*</span>}
              </label>
              <input
                id="project-short-name"
                type="text"
                required={!editingProject}
                maxLength={24}
                value={projShortName}
                onChange={e => setProjShortName(e.target.value)}
                placeholder="e.g. HRMS or PORTAL"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl uppercase font-mono placeholder:normal-case placeholder:font-sans focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label htmlFor="project-code" className="block text-xs font-semibold text-slate-600 uppercase">
                Project Code (Auto-Generated Unique) <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-slate-500">
                  Prefix: <strong className="text-slate-700">{buPrefix}</strong>
                </span>
                {isCodeCustom && (
                  <button
                    type="button"
                    onClick={handleRegenerateCode}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap shrink-0"
                    title="Auto-generate unique code from BU and Short Name"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Auto-generate</span>
                  </button>
                )}
              </div>
            </div>
            <input
              id="project-code"
              type="text"
              required
              maxLength={30}
              value={projCode}
              onChange={e => {
                setIsCodeCustom(true);
                setProjCode(e.target.value);
              }}
              placeholder={`e.g. ${buPrefix}-HRMS`}
              className={`w-full px-3 py-2 text-sm border rounded-xl font-mono focus:ring-2 focus:outline-hidden ${
                projCode.trim() && !codeIsUnique
                  ? 'border-rose-400 bg-rose-50/40 text-rose-900 focus:ring-rose-500'
                  : 'border-slate-300 bg-slate-50/60 text-slate-900 focus:ring-indigo-500'
              }`}
            />
            {projCode.trim() && (
              <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                {codeIsUnique ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="text-emerald-700 font-medium">
                      Unique code verified{!isCodeCustom ? ' (auto-generated from BU + Short Name)' : ''}.
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span className="text-rose-700 font-medium">
                      Already used by &ldquo;{conflictingProject?.name}&rdquo;. Must be unique.
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="project-name" className="block text-xs font-semibold text-slate-600 uppercase mb-1">
              Project Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="project-name"
              type="text"
              required
              value={projName}
              onChange={e => setProjName(e.target.value)}
              placeholder="e.g. Cloud Migration Phase 1"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Status
              </label>
              <select
                value={projStatus}
                onChange={e => {
                  const st = e.target.value as ProjectStatus;
                  setProjStatus(st);
                  if (st === 'Completed') {
                    setProjPercent(100);
                    if (!projActualEndDate) setProjActualEndDate(toDhakaDateString());
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                <option value="Not Started">Not Started</option>
                <option value="In Progress">In Progress</option>
                <option value="On Hold">On Hold</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Percent Complete ({projPercent}%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={projPercent}
                onChange={e => setProjPercent(parseInt(e.target.value, 10) || 0)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-mono tabular-nums focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Start Date
              </label>
              <input
                type="date"
                required
                value={projStartDate}
                onChange={e => setProjStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Target End Date
              </label>
              <input
                type="date"
                required
                value={projTargetEndDate}
                onChange={e => setProjTargetEndDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Budget Hours (Optional)
              </label>
              <input
                type="number"
                min="0"
                value={projBudgetHours}
                onChange={e => setProjBudgetHours(e.target.value)}
                placeholder="e.g. 250"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-mono tabular-nums focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Owner
              </label>
              <select
                value={projOwnerUserId}
                onChange={e => setProjOwnerUserId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                {users.filter(u => u.active || u.id === projOwnerUserId).map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Assigned Resources & Per-Resource Hourly Cost */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Assigned Resources {canManage ? '& Hourly Billing Costs' : '& Budget Hours'}
                </label>
                <p className="text-[11px] text-slate-500">
                  {canManage
                    ? 'Allocate budget hours and optional custom rate per member. Unset rates default to designation rate.'
                    : 'Allocate team members and budget hours. Standard designation rates are assigned automatically.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const firstU = users.find(u => u.id === currentUser.id) || users[0];
                  setProjResources(prev => [
                    ...prev,
                    {
                      userId: firstU?.id || '',
                      designation: firstU?.designation || 'Senior Software Engineer',
                      budgetHours: 40,
                      ratePerHour: undefined
                    }
                  ]);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Resource</span>
              </button>
            </div>

            {projResources.length === 0 ? (
              <div className="p-3 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
                No extra resources assigned yet. Click &ldquo;Add Resource&rdquo; to plan team budget hours.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {projResources.map((res, idx) => {
                  const u = users.find(x => x.id === res.userId);
                  const defaultRate = getEffectiveRate(
                    toDhakaDateString(),
                    editingProject?.id,
                    rates,
                    res.designation || u?.designation,
                    res.userId
                  ).amountPerHour;

                  return (
                    <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-800 flex items-center justify-center text-[10px]">
                            {idx + 1}
                          </span>
                          <span>Resource Allocation</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setProjResources(prev => prev.filter((_, i) => i !== idx))}
                          className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition-colors"
                          title="Remove resource"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] uppercase font-semibold text-slate-500 mb-0.5">
                            Member
                          </label>
                          <select
                            value={res.userId}
                            onChange={e => {
                              const selId = e.target.value;
                              const selUser = users.find(x => x.id === selId);
                              setProjResources(prev =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        userId: selId,
                                        designation: selUser?.designation || item.designation
                                      }
                                    : item
                                )
                              );
                            }}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            {users.filter(usr => usr.active || usr.id === res.userId).map(usr => (
                              <option key={usr.id} value={usr.id}>
                                {usr.name} ({usr.designation || 'Member'})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] uppercase font-semibold text-slate-500 mb-0.5">
                            Designation
                          </label>
                          <input
                            type="text"
                            value={res.designation || ''}
                            onChange={e => {
                              const val = e.target.value;
                              setProjResources(prev =>
                                prev.map((item, i) => (i === idx ? { ...item, designation: val } : item))
                              );
                            }}
                            placeholder="e.g. Lead Software Engineer"
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] uppercase font-semibold text-slate-500 mb-0.5">
                            Budget Hours
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={res.budgetHours}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setProjResources(prev =>
                                prev.map((item, i) => (i === idx ? { ...item, budgetHours: val } : item))
                              );
                            }}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white font-mono tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] uppercase font-semibold text-slate-500 mb-0.5">
                            Hourly Cost (BDT){canManage ? ' - Optional' : ' (Default)'}
                          </label>
                          {canManage ? (
                            <>
                              <input
                                type="number"
                                min="0"
                                step="50"
                                value={res.ratePerHour !== undefined ? res.ratePerHour : ''}
                                onChange={e => {
                                  const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                                  setProjResources(prev =>
                                    prev.map((item, i) => (i === idx ? { ...item, ratePerHour: val } : item))
                                  );
                                }}
                                placeholder={`Default: ৳${defaultRate}/hr`}
                                className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white font-mono tabular-nums"
                              />
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {res.ratePerHour ? (
                                  <span className="text-emerald-700 font-semibold font-mono tabular-nums">
                                    Custom: ৳{res.ratePerHour}/hr (~${(res.ratePerHour / exchangeRate).toFixed(2)}/hr)
                                  </span>
                                ) : (
                                  <span className="font-mono tabular-nums text-slate-500">
                                    Default cost: ৳{defaultRate}/hr (~${(defaultRate / exchangeRate).toFixed(2)}/hr)
                                  </span>
                                )}
                              </div>
                            </>
                          ) : (
                            <div className="px-2 py-1.5 text-[11px] bg-slate-100 border border-slate-200 rounded-lg font-mono tabular-nums text-slate-600">
                              ৳{defaultRate}/hr (~${(defaultRate / exchangeRate).toFixed(2)}/hr)
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                <div className="p-2.5 bg-indigo-50/70 border border-indigo-100 rounded-xl text-xs text-indigo-900 flex justify-between font-semibold font-mono tabular-nums">
                  <span>Total Allocated Hours: {projResources.reduce((s, r) => s + (r.budgetHours || 0), 0)}h</span>
                  <span>Project Budget: {projBudgetHours ? `${projBudgetHours}h` : 'None'}</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isSubmitting ? 'Saving...' : 'Save Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
