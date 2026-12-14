import React from 'react';
import {
  MessageSquare,
  History,
  Play,
  Calendar,
  Briefcase,
  ArrowRight,
  CheckCircle2
} from 'lucide-react';
import { WorkspaceLearningSummary } from '../../utils/chatbotContextUtils';
import { formatMinutesToHours } from '../../utils/timeUtils';

interface QuickTaskProjectGuideProps {
  summary: WorkspaceLearningSummary;
  onTryChatPrompt: (prompt: string) => void;
  onOpenLogTask: () => void;
  onOpenStartTimer: () => void;
  onOpenNewProject: () => void;
  onNavigateTab: (tab: 'my_calendar' | 'my_tasks' | 'my_projects') => void;
}

export const QuickTaskProjectGuide: React.FC<QuickTaskProjectGuideProps> = ({
  summary,
  onTryChatPrompt,
  onOpenLogTask,
  onOpenStartTimer,
  onOpenNewProject,
  onNavigateTab
}) => {
  const sampleBu = summary.businessUnits[0]?.code || 'Polar';
  const topPreset = summary.frequentTasks[0];

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-slate-800">
      {/* Learned Snapshot Strip */}
      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-0.5">
        <div className="text-xs font-semibold text-slate-900">
          Your Workspace Snapshot
        </div>
        <p className="text-[11px] text-slate-600 leading-relaxed font-mono tabular-nums">
          {summary.businessUnits.length} active BUs · {summary.eligibleProjects.length} eligible projects · {formatMinutesToHours(summary.todayLoggedMinutes)}h/{summary.expectedDailyHours}h logged today
        </p>
      </div>

      {/* Section 1: Easy Ways to Add a Task */}
      <section aria-label="How to add a task easily" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            How to Easily Add a Task
          </h4>
          <button
            type="button"
            onClick={onOpenLogTask}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>Open Log Task</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="p-2.5 bg-white border border-slate-200 rounded-xl space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    01. Ask the AI Assistant (Fastest)
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                    Type plain English or Bangla, e.g.{' '}
                    <span className="font-mono text-slate-800">
                      &ldquo;Log 30m {topPreset ? topPreset.title : 'Daily Meetup'} under {topPreset?.buCode || sampleBu}&rdquo;
                    </span>
                    . The bot fills BU &amp; project from your history automatically.
                  </p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onTryChatPrompt(
                  topPreset
                    ? `Log ${topPreset.durationMinutes}m for "${topPreset.title}" under ${topPreset.buCode}${
                        topPreset.projectCode ? ` (${topPreset.projectCode})` : ''
                      } today`
                    : `Log 30m for "Daily Standup" under ${sampleBu} today`
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Try Example in Chat</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <History className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  02. 1-Click Task Templates &amp; Frequent History
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                  Inside <strong>Log Task</strong>, save reusable descriptions, BUs &amp; projects as <strong>Task Templates</strong> or click any preset card for 1-click log insertion.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenLogTask}
              className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Log Task
            </button>
          </div>

          <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Play className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  03. Start a Live Timer (Up to 3 Parallel)
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Click <strong>Start Timer</strong> in the top bar or inside Log Task. Click <strong>End &amp; Log</strong> later to save elapsed time automatically.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenStartTimer}
              className="px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Start Timer
            </button>
          </div>

          <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  04. Click Any Slot on My Calendar
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Click a day or time slot on <strong>My Calendar</strong> to open Log Task pre-filled with that date &amp; time, or tap duration chips (15m–4h).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('my_calendar')}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Calendar
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Easy Steps to Create a Project */}
      <section aria-label="How to create a project easily" className="space-y-2.5 pt-2 border-t border-slate-200">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            How to Easily Add a Project
          </h4>
          <button
            type="button"
            onClick={() => onNavigateTab('my_projects')}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>My Projects</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-3">
          <div className="flex items-start gap-2.5">
            <Briefcase className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div className="text-[11px] text-slate-600 space-y-1.5 leading-relaxed">
              <div>
                <strong className="text-slate-900">Step 1 — Open New Project:</strong> Click{' '}
                <strong>New Project</strong> below or inside <strong>My Projects</strong> (available for Members, Bosses &amp; Admins).
              </div>
              <div>
                <strong className="text-slate-900">Step 2 — BU + Short Name:</strong> Select a{' '}
                <strong>Business Unit</strong> and enter a <strong>Short Name</strong> (e.g.{' '}
                <span className="font-mono text-slate-800">HRMS</span>). The portal auto-generates a unique code (
                <span className="font-mono text-slate-800">COD-HRMS</span>,{' '}
                <span className="font-mono text-slate-800">Urban-...</span>,{' '}
                <span className="font-mono text-slate-800">POL-...</span>).
              </div>
              <div>
                <strong className="text-slate-900">Step 3 — Dates &amp; Save:</strong> Enter Project Name, Start/Target Dates, and optional team resources, then click <strong>Save Project</strong>. It immediately appears in task dropdowns.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenNewProject}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-2xs transition-colors whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Create New Project</span>
            </button>
            <button
              type="button"
              onClick={() => onTryChatPrompt('Walk me through creating a new project for my team')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <span>Ask Assistant for Help</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
