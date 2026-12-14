import React, { useState, useEffect } from 'react';
import {
  Bookmark,
  BookmarkPlus,
  Check,
  History,
  Layers,
  Trash2,
  X
} from 'lucide-react';
import { FrequentTaskPreset, ResolvedTaskTemplate } from '../../utils/taskTemplateUtils';
import { formatMinutesToHours } from '../../utils/timeUtils';

interface TaskTemplatesSectionProps {
  isEditing: boolean;
  templates: ResolvedTaskTemplate[];
  frequentPresets: FrequentTaskPreset[];
  activeTemplateId: string | null;
  activePresetKey: string | null;
  // Current form values for saving a new template
  currentTitle: string;
  currentDescription: string;
  currentBuCode: string;
  currentProjectCode?: string;
  currentDurationMinutes: number;
  currentBillable: boolean;
  // Handlers
  onInsertTemplate: (template: ResolvedTaskTemplate) => void;
  onInsertFrequentPreset: (preset: FrequentTaskPreset) => void;
  onSaveTemplate: (customName?: string) => Promise<{ success: boolean; error?: string; isUpdate?: boolean }>;
  onSavePresetAsTemplate: (preset: FrequentTaskPreset) => Promise<{ success: boolean; error?: string }>;
  onDeleteTemplate: (templateId: string) => Promise<{ success: boolean; error?: string }>;
  saveComposerOpen?: boolean;
  onToggleSaveComposer?: (open: boolean) => void;
}

export const TaskTemplatesSection: React.FC<TaskTemplatesSectionProps> = ({
  isEditing,
  templates,
  frequentPresets,
  activeTemplateId,
  activePresetKey,
  currentTitle,
  currentDescription,
  currentBuCode,
  currentProjectCode,
  currentDurationMinutes,
  currentBillable,
  onInsertTemplate,
  onInsertFrequentPreset,
  onSaveTemplate,
  onSavePresetAsTemplate,
  onDeleteTemplate,
  saveComposerOpen = false,
  onToggleSaveComposer
}) => {
  const [activeTab, setActiveTab] = useState<'templates' | 'frequent'>('templates');
  const [templateNameDraft, setTemplateNameDraft] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Sync draft template name whenever save composer opens
  useEffect(() => {
    if (saveComposerOpen) {
      setTemplateNameDraft((currentTitle || currentDescription || '').trim().slice(0, 100));
      setFeedback(null);
      setActiveTab('templates');
    }
  }, [saveComposerOpen, currentTitle, currentDescription]);

  const handleOpenComposer = () => {
    setFeedback(null);
    if (!currentTitle.trim() && !currentDescription.trim()) {
      setActiveTab('templates');
      setFeedback({
        type: 'error',
        text: 'Enter a task title or description below first, then save it as a template.'
      });
      return;
    }
    setActiveTab('templates');
    onToggleSaveComposer?.(true);
  };

  const handleConfirmSave = async () => {
    setFeedback(null);
    setIsSaving(true);
    try {
      const res = await onSaveTemplate(templateNameDraft.trim() || undefined);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Could not save template.' });
        return;
      }
      onToggleSaveComposer?.(false);
      setTemplateNameDraft('');
      setFeedback({
        type: 'success',
        text: res.isUpdate
          ? 'Updated existing matching template.'
          : 'Saved to Task Templates for 1-click insertion.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePromotePreset = async (preset: FrequentTaskPreset) => {
    setFeedback(null);
    const res = await onSavePresetAsTemplate(preset);
    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'Could not save preset as template.' });
      return;
    }
    setActiveTab('templates');
    setFeedback({
      type: 'success',
      text: `Saved "${preset.title}" to Task Templates.`
    });
  };

  const handleDelete = async (tpl: ResolvedTaskTemplate) => {
    setFeedback(null);
    const res = await onDeleteTemplate(tpl.id);
    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'Could not delete template.' });
      return;
    }
    setFeedback({ type: 'success', text: `Removed template "${tpl.name || tpl.title}".` });
  };

  return (
    <section
      aria-label="Task Templates and Frequently Used Tasks"
      className="p-3.5 bg-slate-50/90 border border-slate-200 rounded-xl space-y-2.5"
    >
      {/* Header Row with Tabs + Save Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Quick fill sources"
          className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'templates'}
            onClick={() => setActiveTab('templates')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'templates'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5 text-indigo-600" />
            <span>Task Templates ({templates.length})</span>
          </button>

          {!isEditing && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'frequent'}
              onClick={() => setActiveTab('frequent')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'frequent'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5 text-slate-500" />
              <span>Frequently Used ({frequentPresets.length})</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            if (saveComposerOpen) {
              onToggleSaveComposer?.(false);
            } else {
              handleOpenComposer();
            }
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {saveComposerOpen ? (
            <>
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </>
          ) : (
            <>
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save as Template</span>
            </>
          )}
        </button>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`px-2.5 py-1.5 text-xs rounded-lg flex items-center justify-between gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-50 text-rose-700 border border-rose-200'
              : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss template notice"
            className="text-current opacity-70 hover:opacity-100 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Save Current Combination Bar */}
      {saveComposerOpen && (
        <div className="p-2.5 bg-white border border-indigo-200 rounded-xl space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="task-template-name-input"
              className="text-xs font-semibold text-slate-800"
            >
              Template Name
            </label>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
              {currentBuCode || 'No BU'}
              {currentProjectCode ? ` · ${currentProjectCode}` : ''}
              {currentDurationMinutes > 0 ? ` · ${formatMinutesToHours(currentDurationMinutes)}` : ''}
              {currentBillable ? ' · Billable' : ' · Non-billable'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="task-template-name-input"
              type="text"
              value={templateNameDraft}
              onChange={e => setTemplateNameDraft(e.target.value)}
              placeholder="e.g. Daily Standup (Polar)"
              maxLength={100}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
            />
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={isSaving}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Confirm Save'}
            </button>
          </div>
        </div>
      )}

      {/* Tab Panel 1: Saved Task Templates */}
      {activeTab === 'templates' && (
        <div>
          {templates.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {templates.map(tpl => {
                const isSelected = activeTemplateId === tpl.id;
                const displayName = tpl.name || tpl.title;
                return (
                  <div
                    key={tpl.id}
                    className={`group rounded-xl border transition-colors flex items-stretch overflow-hidden ${
                      isSelected
                        ? 'bg-indigo-50 border-indigo-400 ring-1 ring-indigo-300'
                        : 'bg-white border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onInsertTemplate(tpl)}
                      aria-label={`Insert template ${displayName}`}
                      className="flex-1 min-w-0 text-left p-2.5 hover:bg-indigo-50/40 transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {displayName}
                        </span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        )}
                      </div>
                      {tpl.description && (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {tpl.description}
                        </p>
                      )}
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        <span className="font-medium text-slate-700">{tpl.buCode}</span>
                        {tpl.projectCode ? ` · ${tpl.projectCode}` : ''}
                        {tpl.defaultDurationMinutes ? (
                          <>
                            {' · '}
                            <span className="font-mono tabular-nums">
                              {formatMinutesToHours(tpl.defaultDurationMinutes)}
                            </span>
                          </>
                        ) : null}
                        {' · '}
                        <span>{tpl.billable ? 'Billable' : 'Non-billable'}</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(tpl)}
                      aria-label={`Delete template ${displayName}`}
                      title={`Delete template "${displayName}"`}
                      className="px-2.5 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 border-l border-slate-100 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-2 flex items-center gap-2 text-xs text-slate-500">
              <Layers className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                No saved templates yet. Fill Title, Description, BU &amp; Project below and click{' '}
                <strong className="text-slate-700">Save as Template</strong> for 1-click insertion.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Tab Panel 2: Frequently Used Tasks from History */}
      {!isEditing && activeTab === 'frequent' && (
        <div>
          {frequentPresets.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {frequentPresets.map(preset => {
                const isSelected = activePresetKey === preset.key;
                return (
                  <div
                    key={preset.key}
                    className={`rounded-xl border transition-colors flex items-stretch overflow-hidden ${
                      isSelected
                        ? 'bg-indigo-50 border-indigo-400 ring-1 ring-indigo-300'
                        : 'bg-white border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onInsertFrequentPreset(preset)}
                      aria-label={`Pre-fill ${preset.title}`}
                      className="flex-1 min-w-0 text-left p-2.5 hover:bg-indigo-50/40 transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {preset.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        <span className="font-medium text-slate-700">{preset.buCode}</span>
                        {preset.projectCode ? ` · ${preset.projectCode}` : ''} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatMinutesToHours(preset.durationMinutes)}
                        </span>
                        {' · '}
                        <span className="font-mono tabular-nums">{preset.count}×</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePromotePreset(preset)}
                      aria-label={`Save ${preset.title} as template`}
                      title="Save to Task Templates"
                      className="px-2.5 flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 border-l border-slate-100 transition-colors shrink-0"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-1">
              Frequent tasks from your past logs will appear here for 1-click filling.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
