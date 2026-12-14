import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { MAX_PARALLEL_TIMERS, Task } from '../../types';
import {
  calculateDurationFromTimes,
  formatMinutesToHours,
  checkTaskOverlap,
  checkDailyOvertime,
  toDhakaDateString,
  getDayScheduleType,
  getExpectedHoursForDate
} from '../../utils/timeUtils';
import { canStartNewTimer } from '../../utils/timerUtils';
import { getEligibleProjectsForTaskEntry } from '../../utils/projectUtils';
import {
  getFrequentlyUsedTasks,
  getUserTaskTemplates,
  applyTaskTemplateToFormValues,
  FrequentTaskPreset,
  ResolvedTaskTemplate
} from '../../utils/taskTemplateUtils';
import { TaskTemplatesSection } from './TaskTemplatesSection';
import { X, AlertTriangle, Clock, CheckCircle2, Trash2, Play } from 'lucide-react';

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  taskToEdit?: Task | null;
  initialDate?: string;
  initialTime?: string;
  initialBuId?: string;
  initialProjectId?: string;
  initialTitle?: string;
  initialEntryMode?: 'manual' | 'timer';
  onSaved?: (info: { title: string; date: string; isEdit: boolean; isTimerStart?: boolean }) => void;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  onClose,
  taskToEdit,
  initialDate,
  initialTime,
  initialBuId,
  initialProjectId,
  initialTitle,
  initialEntryMode,
  onSaved
}) => {
  const {
    currentUser,
    users,
    businessUnits,
    projects,
    tasks,
    activeTimers,
    taskTemplates,
    lastUsedBuId,
    lastUsedProjectId,
    workSchedule,
    canManage,
    addTask,
    startTaskTimer,
    updateTask,
    deleteTask,
    saveTaskTemplate,
    deleteTaskTemplate,
    markTaskTemplateUsed
  } = useApp();

  const isEditing = Boolean(taskToEdit);
  const isAdmin = canManage;
  const [entryMode, setEntryMode] = useState<'manual' | 'timer'>(initialEntryMode || 'manual');

  // Form states
  const [targetUserId, setTargetUserId] = useState<string>(
    taskToEdit?.userId || currentUser.id
  );
  const [date, setDate] = useState<string>(
    taskToEdit?.date || initialDate || toDhakaDateString()
  );
  const [startTime, setStartTime] = useState<string>(
    taskToEdit?.startTime || initialTime || '09:00'
  );
  const [endTime, setEndTime] = useState<string>(
    taskToEdit?.endTime || '11:00'
  );
  const [manualDuration, setManualDuration] = useState<string>(
    taskToEdit ? String(taskToEdit.durationMinutes) : '120'
  );
  const [useTimeInputs, setUseTimeInputs] = useState<boolean>(true);
  const [title, setTitle] = useState<string>(taskToEdit?.title || initialTitle || '');
  const [description, setDescription] = useState<string>(taskToEdit?.description || '');
  const [buId, setBuId] = useState<string>(
    taskToEdit?.buId || (businessUnits[0]?.id || '')
  );
  const [projectId, setProjectId] = useState<string>(
    taskToEdit?.projectId || ''
  );
  const [billable, setBillable] = useState<boolean>(
    taskToEdit ? taskToEdit.billable : true
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [selectedPresetKey, setSelectedPresetKey] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [isTemplateComposerOpen, setIsTemplateComposerOpen] = useState(false);

  // Sync state when editing task or modal opens
  useEffect(() => {
    if (!isOpen) return;
    if (taskToEdit) {
      setEntryMode('manual');
      setTargetUserId(taskToEdit.userId);
      setDate(taskToEdit.date);
      setStartTime(taskToEdit.startTime || '09:00');
      setEndTime(taskToEdit.endTime || '11:00');
      setManualDuration(String(taskToEdit.durationMinutes));
      setUseTimeInputs(
        Boolean(
          taskToEdit.startTime &&
            taskToEdit.endTime &&
            calculateDurationFromTimes(taskToEdit.startTime, taskToEdit.endTime) > 0
        )
      );
      setTitle(taskToEdit.title);
      setDescription(taskToEdit.description || '');
      setBuId(taskToEdit.buId);
      setProjectId(taskToEdit.projectId || '');
      setBillable(taskToEdit.billable);
    } else {
      const rememberedBu =
        !initialBuId && lastUsedBuId
          ? businessUnits.find(b => b.id === lastUsedBuId && b.active)?.id
          : undefined;
      const defaultBuId =
        initialBuId || rememberedBu || businessUnits.find(b => b.active)?.id || businessUnits[0]?.id || '';
      const defaultProjId =
        initialProjectId || (!initialBuId && defaultBuId === lastUsedBuId ? lastUsedProjectId : '') || '';

      setEntryMode(initialEntryMode || 'manual');
      setTargetUserId(currentUser.id);
      setDate(initialDate || toDhakaDateString());
      setStartTime(initialTime || '09:00');
      setEndTime('11:00');
      setManualDuration('120');
      setUseTimeInputs(true);
      setTitle(initialTitle || '');
      setDescription('');
      setBuId(defaultBuId);
      setProjectId(defaultProjId);
      setBillable(true);
    }
    setError(null);
    setConfirmDelete(false);
    setSelectedPresetKey(null);
    setSelectedTemplateId(null);
    setIsTemplateComposerOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskToEdit, isOpen, initialDate, initialTime, initialBuId, initialProjectId, initialTitle, initialEntryMode, currentUser.id]);

  // Keep BU selection valid if live Firestore businessUnits replace initial seed BUs while modal is open
  useEffect(() => {
    if (!isOpen || isEditing || businessUnits.length === 0) return;
    const isValid = Boolean(buId && businessUnits.some(b => b.id === buId && b.active));
    if (!isValid) {
      const rememberedBu =
        !initialBuId && lastUsedBuId
          ? businessUnits.find(b => b.id === lastUsedBuId && b.active)?.id
          : undefined;
      const fallback =
        initialBuId || rememberedBu || businessUnits.find(b => b.active)?.id || businessUnits[0]?.id || '';
      if (fallback) {
        setBuId(fallback);
        setProjectId('');
      }
    }
  }, [isOpen, isEditing, buId, businessUnits, initialBuId, lastUsedBuId]);

  // Compute duration in minutes
  const computedDurationMinutes = useMemo(() => {
    if (useTimeInputs) {
      return calculateDurationFromTimes(startTime, endTime);
    } else {
      const parsed = parseInt(manualDuration, 10);
      return isNaN(parsed) || parsed < 0 ? 0 : parsed;
    }
  }, [useTimeInputs, startTime, endTime, manualDuration]);

  // Eligible projects under the selected BU (scoped to assigned projects for members)
  const eligibleProjects = useMemo(() => {
    const effectiveUser = isAdmin ? users.find(u => u.id === targetUserId) : currentUser;
    return getEligibleProjectsForTaskEntry(projects, buId || undefined, effectiveUser);
  }, [projects, buId, isAdmin, targetUserId, currentUser, users]);

  // Check overlap with existing tasks for this user on this date
  const hasOverlapWarning = useMemo(() => {
    if (!useTimeInputs || !startTime || !endTime) return false;
    const sameDayUserTasks = tasks.filter(
      t => t.userId === targetUserId && t.date === date
    );
    return checkTaskOverlap(sameDayUserTasks, {
      id: taskToEdit?.id,
      startTime,
      endTime
    });
  }, [useTimeInputs, startTime, endTime, tasks, targetUserId, date, taskToEdit]);

  // Check if daily hours exceed 10 hours (600 mins)
  const hasDailyOvertimeWarning = useMemo(() => {
    const existingDayMinutes = tasks
      .filter(t => t.userId === targetUserId && t.date === date && t.id !== taskToEdit?.id)
      .reduce((sum, t) => sum + (t.durationMinutes || 0), 0);
    return checkDailyOvertime(existingDayMinutes, computedDurationMinutes, 600);
  }, [tasks, targetUserId, date, taskToEdit, computedDurationMinutes]);

  // Timer slot status for selected assignee
  const effectiveTimerUserId = isAdmin ? targetUserId : currentUser.id;
  const timerGuard = useMemo(
    () => canStartNewTimer(activeTimers, effectiveTimerUserId, MAX_PARALLEL_TIMERS),
    [activeTimers, effectiveTimerUserId]
  );

  // Is member locked from modifying billable?
  const isBillableLockedForMember =
    !isAdmin && Boolean(taskToEdit?.billableChangedByAdmin);

  // Saved reusable Task Templates scoped to the selected user
  const savedTemplates = useMemo(() => {
    const effectiveUserId = isAdmin ? targetUserId : currentUser.id;
    const effectiveUser = isAdmin ? users.find(u => u.id === effectiveUserId) : currentUser;
    return getUserTaskTemplates(taskTemplates, effectiveUserId, {
      businessUnits,
      projects,
      user: effectiveUser
    });
  }, [taskTemplates, isAdmin, targetUserId, currentUser, users, businessUnits, projects]);

  // Frequently Used Tasks derived from the selected user's historical task logs
  const frequentPresets = useMemo(() => {
    if (isEditing) return [];
    const effectiveUserId = isAdmin ? targetUserId : currentUser.id;
    const effectiveUser = isAdmin ? users.find(u => u.id === effectiveUserId) : currentUser;
    return getFrequentlyUsedTasks(tasks, effectiveUserId, {
      businessUnits,
      projects,
      user: effectiveUser,
      limit: 6
    });
  }, [isEditing, isAdmin, targetUserId, currentUser, users, tasks, businessUnits, projects]);

  const applySavedTemplate = (tpl: ResolvedTaskTemplate) => {
    const effectiveUser = isAdmin ? users.find(u => u.id === targetUserId) : currentUser;
    const nextValues = applyTaskTemplateToFormValues(tpl, {
      projects,
      user: effectiveUser,
      currentBillable: billable,
      isBillableLocked: isBillableLockedForMember,
      fallbackDurationMinutes: computedDurationMinutes
    });

    setSelectedTemplateId(tpl.id);
    setSelectedPresetKey(null);
    setTitle(nextValues.title);
    setDescription(nextValues.description);
    setBuId(nextValues.buId);
    setProjectId(nextValues.projectId);
    if (tpl.defaultDurationMinutes && tpl.defaultDurationMinutes > 0) {
      setManualDuration(String(tpl.defaultDurationMinutes));
      setUseTimeInputs(false);
    }
    setBillable(nextValues.billable);
    setError(null);
    markTaskTemplateUsed(tpl.id);
  };

  const applyFrequentPreset = (preset: FrequentTaskPreset) => {
    setSelectedPresetKey(preset.key);
    setSelectedTemplateId(null);
    setTitle(preset.title);
    setDescription(preset.description || '');
    setBuId(preset.buId);
    setProjectId(preset.projectId || '');
    setManualDuration(String(preset.durationMinutes));
    setUseTimeInputs(false);
    if (!isBillableLockedForMember) {
      setBillable(preset.billable);
    }
    setError(null);
  };

  const handleSaveCurrentAsTemplate = async (customName?: string) => {
    const effectiveUserId = isAdmin ? targetUserId : currentUser.id;
    const res = await saveTaskTemplate({
      userId: effectiveUserId,
      name: customName,
      title: title.trim(),
      description: description.trim() || undefined,
      buId,
      projectId: projectId || undefined,
      defaultDurationMinutes: computedDurationMinutes > 0 ? computedDurationMinutes : undefined,
      billable
    });
    if (res.success && res.template) {
      setSelectedTemplateId(res.template.id);
    }
    return res;
  };

  const handleSavePresetAsTemplate = async (preset: FrequentTaskPreset) => {
    const effectiveUserId = isAdmin ? targetUserId : currentUser.id;
    return saveTaskTemplate({
      userId: effectiveUserId,
      name: preset.title,
      title: preset.title,
      description: preset.description || undefined,
      buId: preset.buId,
      projectId: preset.projectId,
      defaultDurationMinutes: preset.durationMinutes,
      billable: preset.billable
    });
  };

  const currentBuCode = businessUnits.find(b => b.id === buId)?.code || '';
  const currentProjectCode = eligibleProjects.find(p => p.id === projectId)?.code;

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }
    if (!buId) {
      setError('Business Unit is required.');
      return;
    }

    if (!isEditing && entryMode === 'timer') {
      setIsSubmitting(true);
      try {
        const res = await startTaskTimer({
          title: title.trim(),
          description: description.trim() || undefined,
          buId,
          projectId: projectId || undefined,
          billable,
          userId: isAdmin ? targetUserId : currentUser.id
        });
        if (!res.success) {
          setError(res.error || 'Failed to start live timer.');
          setIsSubmitting(false);
          return;
        }
        onSaved?.({ title: title.trim(), date: toDhakaDateString(), isEdit: false, isTimerStart: true });
        onClose();
      } catch (err: any) {
        setError(err?.message || 'An unexpected error occurred.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (computedDurationMinutes <= 0) {
      setError('Duration must be greater than 0 minutes. Check your start and end times.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEditing && taskToEdit) {
        const res = await updateTask(taskToEdit.id, {
          userId: isAdmin ? targetUserId : taskToEdit.userId,
          date,
          startTime: useTimeInputs ? startTime : undefined,
          endTime: useTimeInputs ? endTime : undefined,
          durationMinutes: computedDurationMinutes,
          title: title.trim(),
          description: description.trim(),
          buId,
          projectId: projectId || undefined,
          billable
        });
        if (!res.success) {
          setError(res.error || 'Failed to update task.');
          setIsSubmitting(false);
          return;
        }
        onSaved?.({ title: title.trim(), date, isEdit: true });
      } else {
        const res = await addTask({
          userId: isAdmin ? targetUserId : currentUser.id,
          date,
          startTime: useTimeInputs ? startTime : undefined,
          endTime: useTimeInputs ? endTime : undefined,
          durationMinutes: computedDurationMinutes,
          title: title.trim(),
          description: description.trim(),
          buId,
          projectId: projectId || undefined,
          billable
        });
        if (!res.success) {
          setError(res.error || 'Failed to create task.');
          setIsSubmitting(false);
          return;
        }
        onSaved?.({ title: title.trim(), date, isEdit: false });
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || 'An unexpected error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!taskToEdit) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await deleteTask(taskToEdit.id);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Timesheet Task' : 'Log New Task'}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/55 overflow-y-auto"
    >
      <div className="relative w-full max-w-xl max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-4">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-lg">
                {isEditing ? 'Edit Timesheet Task' : 'Log New Task'}
              </h3>
              <p className="text-xs text-slate-500">
                Timezone: Asia/Dhaka · {
                  getDayScheduleType(date, workSchedule) === 'half_day'
                    ? `Half Office (${getExpectedHoursForDate(date, workSchedule)}h)`
                    : getDayScheduleType(date, workSchedule) === 'non_working'
                    ? 'Weekend / Off'
                    : `Working Day (${getExpectedHoursForDate(date, workSchedule)}h)`
                }
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          {error && (
            <div className="p-3 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Saved Task Templates & Frequently Used Tasks Quick Insertion */}
          <TaskTemplatesSection
            isEditing={isEditing}
            templates={savedTemplates}
            frequentPresets={frequentPresets}
            activeTemplateId={selectedTemplateId}
            activePresetKey={selectedPresetKey}
            currentTitle={title}
            currentDescription={description}
            currentBuCode={currentBuCode}
            currentProjectCode={currentProjectCode}
            currentDurationMinutes={computedDurationMinutes}
            currentBillable={billable}
            onInsertTemplate={applySavedTemplate}
            onInsertFrequentPreset={applyFrequentPreset}
            onSaveTemplate={handleSaveCurrentAsTemplate}
            onSavePresetAsTemplate={handleSavePresetAsTemplate}
            onDeleteTemplate={deleteTaskTemplate}
            saveComposerOpen={isTemplateComposerOpen}
            onToggleSaveComposer={setIsTemplateComposerOpen}
          />

          {/* Mode Toggle for New Task: Manual Log vs Start Live Timer */}
          {!isEditing && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setEntryMode('manual');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-all ${
                  entryMode === 'manual'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-indigo-600" />
                <span>Log Duration / Time</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryMode('timer');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-all ${
                  entryMode === 'timer'
                    ? 'bg-white text-emerald-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Play className="w-3.5 h-3.5 text-emerald-600 fill-emerald-600/20" />
                <span>Start Live Timer ({timerGuard.currentCount}/{timerGuard.maxCount})</span>
              </button>
            </div>
          )}

          {/* Live Timer Notice Banner */}
          {!isEditing && entryMode === 'timer' && (
            <div
              className={`p-3 text-xs rounded-xl border flex items-start gap-2.5 ${
                timerGuard.allowed
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <Play className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <div>
                {timerGuard.allowed ? (
                  <span>
                    Timer starts immediately in the backend and keeps running until you click <strong>End</strong> from the top bar ({timerGuard.currentCount}/{timerGuard.maxCount} parallel slots in use).
                  </span>
                ) : (
                  <span>{timerGuard.reason}</span>
                )}
              </div>
            </div>
          )}

          {/* Overlap & Overtime Non-blocking Warnings */}
          {entryMode === 'manual' && hasOverlapWarning && (
            <div className="p-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-medium">Schedule Overlap:</strong> The selected time range ({startTime} - {endTime}) overlaps with another task already logged for this user on this day. (You may still submit if intentional).
              </div>
            </div>
          )}

          {entryMode === 'manual' && hasDailyOvertimeWarning && (
            <div className="p-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-medium">Long Working Day Notice:</strong> Total hours logged for this day will exceed 10 hours ({formatMinutesToHours(computedDurationMinutes)} added).
              </div>
            </div>
          )}

          {/* Admin User Assignee selection */}
          {isAdmin && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Team Member
              </label>
              <select
                value={targetUserId}
                onChange={e => setTargetUserId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                {users.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email}) {!u.active ? '(inactive)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Date & Duration inputs (Manual mode or Editing) */}
          {(isEditing || entryMode === 'manual') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Task Date
                </label>
                <div className="relative">
                  <input
                    type="date"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    required
                  />
                </div>
                {date && (
                  <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                    {getDayScheduleType(date, workSchedule) === 'half_day' ? (
                      <span className="text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md font-medium">
                        Thursday / Half Office Day ({getExpectedHoursForDate(date, workSchedule)}h expected)
                      </span>
                    ) : getDayScheduleType(date, workSchedule) === 'non_working' ? (
                      <span className="text-rose-800 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-md font-medium">
                        Weekend / Off Day (Work logging allowed)
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        Standard Working Day ({getExpectedHoursForDate(date, workSchedule)}h expected)
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Duration: <span className="text-indigo-600 font-bold font-mono tabular-nums">{formatMinutesToHours(computedDurationMinutes)}</span> ({computedDurationMinutes} min)
                  </label>
                  <button
                    type="button"
                    onClick={() => setUseTimeInputs(!useTimeInputs)}
                    className="text-xs text-indigo-600 hover:text-indigo-700 underline"
                  >
                    {useTimeInputs ? 'Direct minutes' : 'Start/End times'}
                  </button>
                </div>

                {useTimeInputs ? (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={startTime}
                      onChange={e => setStartTime(e.target.value)}
                      className="px-2.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-mono tabular-nums"
                    />
                    <input
                      type="time"
                      value={endTime}
                      onChange={e => setEndTime(e.target.value)}
                      className="px-2.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-mono tabular-nums"
                    />
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      type="number"
                      min="1"
                      max="1440"
                      value={manualDuration}
                      onChange={e => setManualDuration(e.target.value)}
                      placeholder="Duration in minutes (e.g. 120)"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-mono tabular-nums"
                    />
                  </div>
                )}

                {/* Quick 1-click Duration Chips */}
                <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                  {[
                    { label: '15m', mins: 15 },
                    { label: '30m', mins: 30 },
                    { label: '1h', mins: 60 },
                    { label: '2h', mins: 120 },
                    { label: '4h', mins: 240 }
                  ].map(preset => {
                    const isSelected = !useTimeInputs && Number(manualDuration) === preset.mins;
                    return (
                      <button
                        key={preset.mins}
                        type="button"
                        onClick={() => {
                          setUseTimeInputs(false);
                          setManualDuration(String(preset.mins));
                        }}
                        className={`px-2 py-0.5 text-[11px] font-mono font-semibold rounded-md border transition-colors ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* BU and Project Selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Business Unit <span className="text-rose-500">*</span>
              </label>
              <select
                value={buId}
                onChange={e => {
                  setBuId(e.target.value);
                  setProjectId(''); // reset project when BU changes
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                required
              >
                {businessUnits
                  .filter(bu => bu.active || bu.id === taskToEdit?.buId)
                  .map(bu => (
                    <option key={bu.id} value={bu.id}>
                      {bu.code} - {bu.name} {!bu.active ? '(inactive)' : ''}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Project (Optional)
              </label>
              <select
                value={projectId}
                onChange={e => setProjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              >
                <option value="">No Project (General BU Task)</option>
                {eligibleProjects.map(proj => (
                  <option key={proj.id} value={proj.id}>
                    {proj.code} - {proj.name} ({proj.status})
                  </option>
                ))}
              </select>
              {eligibleProjects.length === 0 && buId && (
                <p className="mt-1 text-[11px] text-slate-400">
                  {!isAdmin ? 'No assigned projects under this BU for this user.' : 'No active projects under this BU.'}
                </p>
              )}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Task Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. API Integration for Payment Gateway"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              required
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Description / Notes
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Detailed notes, Jira ticket references, deliverable details..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden resize-none"
            />
          </div>

          {/* Billable toggle */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
            <div>
              <label className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                Billable Task
                {isBillableLockedForMember && (
                  <span className="text-[11px] px-2 py-0.5 font-medium bg-amber-100 text-amber-800 rounded-md">
                    Admin Locked (Read-Only)
                  </span>
                )}
                {taskToEdit?.billableChangedByAdmin && (
                  <span className="text-[11px] text-indigo-600">
                    (Set by Admin)
                  </span>
                )}
              </label>
              <p className="text-xs text-slate-500 mt-0.5">
                Billable tasks count towards Business Unit billing charges.
              </p>
            </div>

            <input
              type="checkbox"
              checked={billable}
              disabled={isBillableLockedForMember}
              onChange={e => setBillable(e.target.checked)}
              className="w-5 h-5 text-indigo-600 rounded-md border-slate-300 focus:ring-indigo-500 cursor-pointer disabled:cursor-not-allowed"
            />
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            {isEditing ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl transition-colors ${
                    confirmDelete
                      ? 'bg-rose-600 text-white hover:bg-rose-700'
                      : 'text-rose-600 hover:text-rose-700 hover:bg-rose-50'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{confirmDelete ? 'Confirm Delete' : 'Delete Task'}</span>
                </button>
                {confirmDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="text-xs text-slate-500 hover:text-slate-700"
                  >
                    Cancel
                  </button>
                )}
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || (!isEditing && entryMode === 'timer' && !timerGuard.allowed)}
                className={`inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white rounded-xl shadow-xs transition-colors disabled:opacity-50 ${
                  !isEditing && entryMode === 'timer'
                    ? 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800'
                    : 'bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800'
                }`}
              >
                {isSubmitting ? (
                  <span>{entryMode === 'timer' ? 'Starting...' : 'Saving...'}</span>
                ) : !isEditing && entryMode === 'timer' ? (
                  <>
                    <Play className="w-4 h-4 fill-white" />
                    <span>Start Timer</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isEditing ? 'Save Changes' : 'Log Task'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
