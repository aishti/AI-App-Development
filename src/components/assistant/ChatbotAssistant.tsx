import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { Task, ActiveTimer } from '../../types';
import {
  buildWorkspaceLearningSummary,
  findMatchingBusinessUnit,
  findMatchingProject,
  resolveBotTaskInput,
  resolveBotTimerInput,
  AddTaskToolArgs,
  StartTimerToolArgs
} from '../../utils/chatbotContextUtils';
import { formatMinutesToHours } from '../../utils/timeUtils';
import { QuickTaskProjectGuide } from './QuickTaskProjectGuide';
import { NavTab } from '../layout/Sidebar';
import {
  MessageSquare,
  BookOpen,
  X,
  Send,
  RotateCcw,
  CheckCircle2,
  Play,
  AlertTriangle,
  Briefcase,
  Edit2,
  Loader2,
  Bot
} from 'lucide-react';

interface GeminiPart {
  text?: string;
  functionCall?: {
    id?: string;
    name?: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    id?: string;
    name?: string;
    response?: Record<string, unknown>;
  };
  [key: string]: unknown;
}

interface GeminiContent {
  role?: string;
  parts?: GeminiPart[];
}

interface ActionReceipt {
  id: string;
  kind: 'task_added' | 'timer_started' | 'portal_opened';
  title: string;
  subtitle: string;
  task?: Task;
  timer?: ActiveTimer;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  receipts?: ActionReceipt[];
}

interface ChatbotAssistantProps {
  isOpen: boolean;
  initialTab?: 'chat' | 'guide';
  onOpen: (tab?: 'chat' | 'guide') => void;
  onClose: () => void;
  onEditTask: (task: Task) => void;
  onOpenLogTask: (opts?: {
    date?: string;
    buId?: string;
    projectId?: string;
    title?: string;
    entryMode?: 'manual' | 'timer';
  }) => void;
  onOpenNewProject: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onTaskLoggedFromBot?: (task: Task) => void;
}

function renderFormattedInline(text: string): React.ReactNode[] {
  // Safe inline renderer supporting **bold** and `code` without dangerouslySetInnerHTML
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 text-[11px] font-mono bg-slate-200/70 text-slate-800 rounded"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedMessageText({ text, isUser }: { text: string; isUser: boolean }) {
  if (isUser) {
    return <p className="text-xs leading-relaxed whitespace-pre-wrap">{text}</p>;
  }

  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-800">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={i} className="h-1" />;
        }
        if (/^[-*]\s+/.test(trimmed)) {
          const content = trimmed.replace(/^[-*]\s+/, '');
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span aria-hidden="true" className="text-indigo-600 font-bold leading-5">
                •
              </span>
              <span className="flex-1">{renderFormattedInline(content)}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(trimmed)) {
          const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
          if (match) {
            return (
              <div key={i} className="flex items-start gap-1.5 pl-1">
                <span className="font-mono text-[11px] font-semibold text-indigo-700 shrink-0 mt-0.5 tabular-nums">
                  {match[1]}
                </span>
                <span className="flex-1">{renderFormattedInline(match[2])}</span>
              </div>
            );
          }
        }
        if (/^#{1,3}\s+/.test(trimmed)) {
          const headingText = trimmed.replace(/^#{1,3}\s+/, '');
          return (
            <div key={i} className="font-semibold text-slate-900 pt-0.5">
              {renderFormattedInline(headingText)}
            </div>
          );
        }
        return <p key={i}>{renderFormattedInline(line)}</p>;
      })}
    </div>
  );
}

export const ChatbotAssistant: React.FC<ChatbotAssistantProps> = ({
  isOpen,
  initialTab = 'chat',
  onOpen,
  onClose,
  onEditTask,
  onOpenLogTask,
  onOpenNewProject,
  onNavigateTab,
  onTaskLoggedFromBot
}) => {
  const {
    currentUser,
    businessUnits,
    projects,
    tasks,
    activeTimers,
    workSchedule,
    lastUsedBuId,
    lastUsedProjectId,
    addTask,
    startTaskTimer
  } = useApp();

  const [activeTab, setActiveTab] = useState<'chat' | 'guide'>(initialTab);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const storageKey = `tt_chat_v1_${currentUser.id}`;

  const workspaceSummary = useMemo(
    () =>
      buildWorkspaceLearningSummary({
        currentUser,
        businessUnits,
        projects,
        tasks,
        activeTimers,
        workSchedule,
        lastUsedBuId,
        lastUsedProjectId
      }),
    [
      currentUser,
      businessUnits,
      projects,
      tasks,
      activeTimers,
      workSchedule,
      lastUsedBuId,
      lastUsedProjectId
    ]
  );

  const buildWelcomeMessage = (): ChatMessage => {
    const firstBu = workspaceSummary.businessUnits[0]?.code || 'Polar';
    const topFreq = workspaceSummary.frequentTasks[0];
    const projCount = workspaceSummary.eligibleProjects.length;
    const loggedHours = formatMinutesToHours(workspaceSummary.todayLoggedMinutes);

    const learnedDetail = topFreq
      ? `Your top recurring task is **${topFreq.title}** (${topFreq.buCode}${
          topFreq.projectCode ? ` · ${topFreq.projectCode}` : ''
        }, ${topFreq.durationMinutes}m).`
      : `You have ${workspaceSummary.businessUnits.length} active Business Units and ${projCount} eligible project${
          projCount === 1 ? '' : 's'
        } ready.`;

    return {
      id: 'msg-welcome',
      role: 'assistant',
      text: `Hi **${currentUser.name}** — I've learned from your workspace data (${loggedHours}h logged today across ${workspaceSummary.todayTaskCount} tasks). ${learnedDetail}\n\nTell me any task to log (e.g., \`Log 45m for Daily Meetup under ${firstBu}\`), ask me to start a live timer, or switch to **Quick Guide** for step-by-step shortcuts on adding tasks and projects.`,
      timestamp: workspaceSummary.currentTimeDhaka
    };
  };

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage issues
    }
    return [buildWelcomeMessage()];
  });

  // Separate structured Gemini conversation history preserving model functionCalls & thoughtSignatures
  const [geminiContents, setGeminiContents] = useState<GeminiContent[]>(() => {
    try {
      const saved = localStorage.getItem(`${storageKey}_api`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Re-load thread when active user switches
  useEffect(() => {
    try {
      const savedMsgs = localStorage.getItem(storageKey);
      const savedApi = localStorage.getItem(`${storageKey}_api`);
      if (savedMsgs) {
        const parsed = JSON.parse(savedMsgs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        } else {
          setMessages([buildWelcomeMessage()]);
        }
      } else {
        setMessages([buildWelcomeMessage()]);
      }
      if (savedApi) {
        const parsedApi = JSON.parse(savedApi);
        setGeminiContents(Array.isArray(parsedApi) ? parsedApi : []);
      } else {
        setGeminiContents([]);
      }
    } catch {
      setMessages([buildWelcomeMessage()]);
      setGeminiContents([]);
    }
    setChatError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id]);

  // Keep localStorage persisted
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
  }, [messages, storageKey]);

  // Refresh untouched welcome message as live Firestore snapshots arrive
  useEffect(() => {
    setMessages(prev => {
      if (prev.length === 1 && prev[0].id === 'msg-welcome') {
        return [buildWelcomeMessage()];
      }
      return prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceSummary]);

  useEffect(() => {
    try {
      localStorage.setItem(`${storageKey}_api`, JSON.stringify(geminiContents.slice(-40)));
    } catch {
      // ignore
    }
  }, [geminiContents, storageKey]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'chat') return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending, isOpen, activeTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const executeToolCall = async (
    name: string,
    args: Record<string, unknown>
  ): Promise<{ response: Record<string, unknown>; receipt?: ActionReceipt }> => {
    if (name === 'add_task') {
      const resolved = resolveBotTaskInput(args as AddTaskToolArgs, {
        currentUser,
        businessUnits,
        projects,
        tasks,
        activeTimers,
        lastUsedBuId,
        lastUsedProjectId,
        todayDate: workspaceSummary.todayDate
      });

      if (!resolved.ok) {
        return {
          response: { ok: false, error: resolved.error }
        };
      }

      const saveRes = await addTask(resolved.taskInput);
      if (!saveRes.success || !saveRes.task) {
        return {
          response: { ok: false, error: saveRes.error || 'Could not save task to timesheet.' }
        };
      }

      onTaskLoggedFromBot?.(saveRes.task);

      const durationLabel = `${formatMinutesToHours(saveRes.task.durationMinutes)} (${saveRes.task.durationMinutes}m)`;
      return {
        response: {
          ok: true,
          taskId: saveRes.task.id,
          title: saveRes.task.title,
          date: saveRes.task.date,
          durationMinutes: saveRes.task.durationMinutes,
          buCode: resolved.meta.buCode,
          projectCode: resolved.meta.projectCode || null,
          billable: saveRes.task.billable
        },
        receipt: {
          id: `rcpt-${saveRes.task.id}`,
          kind: 'task_added',
          title: saveRes.task.title,
          subtitle: `${resolved.meta.buCode}${
            resolved.meta.projectCode ? ` · ${resolved.meta.projectCode}` : ''
          } · ${durationLabel} · ${saveRes.task.date}`,
          task: saveRes.task
        }
      };
    }

    if (name === 'start_live_timer') {
      const resolved = resolveBotTimerInput(args as StartTimerToolArgs, {
        currentUser,
        businessUnits,
        projects,
        tasks,
        activeTimers,
        lastUsedBuId,
        lastUsedProjectId,
        todayDate: workspaceSummary.todayDate
      });

      if (!resolved.ok) {
        return { response: { ok: false, error: resolved.error } };
      }

      const timerRes = await startTaskTimer(resolved.timerInput);
      if (!timerRes.success || !timerRes.timer) {
        return {
          response: { ok: false, error: timerRes.error || 'Failed to start live timer.' }
        };
      }

      return {
        response: {
          ok: true,
          timerId: timerRes.timer.id,
          title: timerRes.timer.title,
          buCode: resolved.meta.buCode,
          projectCode: resolved.meta.projectCode || null,
          startTime: timerRes.timer.startTime
        },
        receipt: {
          id: `rcpt-${timerRes.timer.id}`,
          kind: 'timer_started',
          title: timerRes.timer.title,
          subtitle: `Live timer started at ${timerRes.timer.startTime} · ${resolved.meta.buCode}${
            resolved.meta.projectCode ? ` · ${resolved.meta.projectCode}` : ''
          }`,
          timer: timerRes.timer
        }
      };
    }

    if (name === 'open_portal_action') {
      const action = String(args.action || '');
      let buId: string | undefined;
      let projectId: string | undefined;

      if (typeof args.prefillBuIdentifier === 'string' && args.prefillBuIdentifier.trim()) {
        buId = findMatchingBusinessUnit(args.prefillBuIdentifier, businessUnits).bu?.id;
      }
      if (typeof args.prefillProjectIdentifier === 'string' && args.prefillProjectIdentifier.trim()) {
        const matchedProj = findMatchingProject(
          args.prefillProjectIdentifier,
          projects,
          buId,
          currentUser
        ).project;
        if (matchedProj) {
          projectId = matchedProj.id;
          if (!buId) buId = matchedProj.buId;
        }
      }

      if (action === 'open_log_task' || action === 'open_start_timer') {
        onOpenLogTask({
          date: typeof args.prefillDate === 'string' ? args.prefillDate : undefined,
          buId,
          projectId,
          title: typeof args.prefillTitle === 'string' ? args.prefillTitle : undefined,
          entryMode: action === 'open_start_timer' ? 'timer' : 'manual'
        });
        return {
          response: { ok: true, opened: action },
          receipt: {
            id: `rcpt-${Date.now()}`,
            kind: 'portal_opened',
            title: action === 'open_start_timer' ? 'Opened Live Timer Form' : 'Opened Log Task Modal',
            subtitle: 'Pre-filled form is ready for you.'
          }
        };
      }

      if (action === 'open_new_project') {
        onOpenNewProject();
        return {
          response: { ok: true, opened: 'open_new_project' },
          receipt: {
            id: `rcpt-${Date.now()}`,
            kind: 'portal_opened',
            title: 'Opened New Project Form',
            subtitle: 'Choose BU + Short Name to generate a unique project code.'
          }
        };
      }

      if (
        action === 'navigate_my_projects' ||
        action === 'navigate_my_tasks' ||
        action === 'navigate_my_calendar'
      ) {
        const tabMap: Record<string, NavTab> = {
          navigate_my_projects: 'my_projects',
          navigate_my_tasks: 'my_tasks',
          navigate_my_calendar: 'my_calendar'
        };
        onNavigateTab(tabMap[action]);
        return {
          response: { ok: true, navigatedTo: tabMap[action] }
        };
      }

      return { response: { ok: false, error: `Unknown portal action: ${action}` } };
    }

    return { response: { ok: false, error: `Unsupported tool "${name}".` } };
  };

  const sendMessageToGemini = async (rawText: string, options?: { isRetry?: boolean }) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    setActiveTab('chat');
    setChatError(null);
    setLastFailedPrompt(null);

    const timeLabel = workspaceSummary.currentTimeDhaka;
    const isDuplicateLastUser =
      options?.isRetry &&
      messages.length > 0 &&
      messages[messages.length - 1].role === 'user' &&
      messages[messages.length - 1].text === trimmed;

    const nextMessages = isDuplicateLastUser
      ? messages
      : [
          ...messages,
          {
            id: `msg-${Date.now()}-u`,
            role: 'user' as const,
            text: trimmed,
            timestamp: timeLabel
          }
        ];

    if (!isDuplicateLastUser) {
      setMessages(nextMessages);
      setInputText('');
    }
    setIsSending(true);

    let workingContents: GeminiContent[] = [
      ...geminiContents,
      { role: 'user', parts: [{ text: trimmed }] }
    ];

    try {
      const collectedReceipts: ActionReceipt[] = [];
      let finalReplyText = '';

      // Up to 3 tool execution hops
      for (let hop = 0; hop < 3; hop++) {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: workingContents,
            workspaceSummary
          })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || `Assistant returned status ${res.status}.`);
        }

        const modelContent: GeminiContent | null = data.modelContent || null;
        if (modelContent) {
          workingContents = [...workingContents, modelContent];
        } else if (data.replyText) {
          workingContents = [
            ...workingContents,
            { role: 'model', parts: [{ text: data.replyText }] }
          ];
        }

        const functionCalls: Array<{ id?: string; name?: string; args?: Record<string, unknown> }> =
          Array.isArray(data.functionCalls) ? data.functionCalls : [];

        if (functionCalls.length === 0) {
          finalReplyText = data.replyText || finalReplyText;
          break;
        }

        // Execute all requested tool calls and send functionResponses back
        const responseParts: GeminiPart[] = [];
        for (const fc of functionCalls) {
          if (!fc.name) continue;
          const result = await executeToolCall(fc.name, fc.args || {});
          if (result.receipt) {
            collectedReceipts.push(result.receipt);
          }
          responseParts.push({
            functionResponse: {
              id: fc.id,
              name: fc.name,
              response: result.response
            }
          });
        }

        workingContents = [...workingContents, { role: 'user', parts: responseParts }];

        if (hop === 2 && !finalReplyText) {
          finalReplyText = 'Completed the requested workspace action.';
        }
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        text:
          finalReplyText.trim() ||
          (collectedReceipts.length > 0
            ? 'Done — your workspace has been updated.'
            : 'I could not generate a response. Please try rephrasing.'),
        timestamp: workspaceSummary.currentTimeDhaka,
        receipts: collectedReceipts.length > 0 ? collectedReceipts : undefined
      };

      setMessages([...nextMessages, assistantMsg]);
      setGeminiContents(workingContents);
    } catch (err: any) {
      setChatError(err?.message || 'Could not reach the assistant.');
      setLastFailedPrompt(trimmed);
    } finally {
      setIsSending(false);
    }
  };

  const handleResetChat = () => {
    setChatError(null);
    setLastFailedPrompt(null);
    setGeminiContents([]);
    setMessages([buildWelcomeMessage()]);
  };

  const handleTryFromGuide = (prompt: string) => {
    setActiveTab('chat');
    setInputText(prompt);
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const starterPrompts = useMemo(() => {
    const firstBu = workspaceSummary.businessUnits[0]?.code || 'Polar';
    const topPreset = workspaceSummary.frequentTasks[0];
    return [
      topPreset
        ? `Log ${topPreset.durationMinutes}m "${topPreset.title}" under ${topPreset.buCode} today`
        : `Log 30m "Daily Standup" under ${firstBu} today`,
      'How do I easily add a task and a project?',
      'What patterns have you learned from my tasks?'
    ];
  }, [workspaceSummary]);

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => onOpen('chat')}
        aria-label="Open AI Task Assistant"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-semibold rounded-2xl shadow-lg transition-colors whitespace-nowrap shrink-0"
      >
        <Bot className="w-4 h-4 shrink-0" />
        <span>Task Assistant</span>
      </button>
    );
  }

  return (
    <section
      role="dialog"
      aria-label="Task Assistant & Quick Guide"
      className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 w-[calc(100vw-2rem)] sm:w-[440px] h-[min(640px,calc(100vh-5.5rem))] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
    >
      {/* Panel Header */}
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate">
              Task Assistant
            </h3>
            <p className="text-[11px] text-slate-500 truncate font-mono tabular-nums">
              {workspaceSummary.businessUnits.length} BUs · {workspaceSummary.eligibleProjects.length} projects · {workspaceSummary.frequentTasks.length} patterns
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeTab === 'chat' && (
            <button
              type="button"
              onClick={handleResetChat}
              aria-label="Clear conversation"
              title="Start a fresh conversation"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assistant"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mode Switcher Tabs: Chat | Quick Guide */}
      <div className="px-4 py-2 bg-white border-b border-slate-100 shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'chat'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
            <span>Chat &amp; Add Tasks</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'guide'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
            <span>Quick Guide</span>
          </button>
        </div>
      </div>

      {activeTab === 'guide' ? (
        <QuickTaskProjectGuide
          summary={workspaceSummary}
          onTryChatPrompt={handleTryFromGuide}
          onOpenLogTask={() => {
            onOpenLogTask({ entryMode: 'manual' });
          }}
          onOpenStartTimer={() => {
            onOpenLogTask({ entryMode: 'timer' });
          }}
          onOpenNewProject={() => {
            onOpenNewProject();
          }}
          onNavigateTab={tab => {
            onNavigateTab(tab);
          }}
        />
      ) : (
        <>
          {/* Scrollable Conversation Thread */}
          <div
            data-testid="chat-message-thread"
            className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-white"
          >
            {messages.map(msg => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${
                      isUser
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    <FormattedMessageText text={msg.text} isUser={isUser} />

                    {/* Executed Action Receipts */}
                    {msg.receipts && msg.receipts.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200 space-y-2">
                        {msg.receipts.map(rcpt => (
                          <div
                            key={rcpt.id}
                            className="p-2.5 bg-white border border-slate-200 rounded-xl space-y-1.5"
                          >
                            <div className="flex items-start gap-2">
                              {rcpt.kind === 'task_added' ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              ) : rcpt.kind === 'timer_started' ? (
                                <Play className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              ) : (
                                <Briefcase className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-slate-900 truncate">
                                  {rcpt.title}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                  {rcpt.subtitle}
                                </div>
                              </div>
                            </div>

                            {rcpt.task && (
                              <div className="flex items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => onEditTask(rcpt.task!)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                                >
                                  <Edit2 className="w-3 h-3" />
                                  <span>Edit Task</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onNavigateTab('my_tasks')}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                                >
                                  <span>View My Tasks</span>
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono tabular-nums mt-1 px-1">
                    {isUser ? 'You' : 'Assistant'} · {msg.timestamp}
                  </span>
                </div>
              );
            })}

            {/* Starter Suggestions (shown when conversation hasn't started yet) */}
            {messages.length <= 1 && !isSending && (
              <div className="pt-1 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Quick Actions
                </div>
                <div className="flex flex-col gap-1.5">
                  {starterPrompts.map(prompt => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessageToGemini(prompt)}
                      className="text-left px-3 py-2 text-xs font-medium text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100/80 border border-indigo-200/70 rounded-xl transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isSending && (
              <div className="flex items-start">
                <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl flex items-center gap-2 text-xs text-slate-600">
                  <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
                  <span>Checking your data &amp; preparing response...</span>
                </div>
              </div>
            )}

            {chatError && (
              <div
                role="alert"
                className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{chatError}</span>
                </div>
                {lastFailedPrompt && (
                  <button
                    type="button"
                    onClick={() => sendMessageToGemini(lastFailedPrompt, { isRetry: true })}
                    className="px-2.5 py-1 text-[11px] font-semibold text-rose-800 bg-white border border-rose-300 hover:bg-rose-100 rounded-lg transition-colors"
                  >
                    Retry Last Message
                  </button>
                )}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={e => {
              e.preventDefault();
              sendMessageToGemini(inputText);
            }}
            className="p-3 border-t border-slate-200 bg-slate-50/80 shrink-0"
          >
            <div className="flex items-center gap-2">
              <label htmlFor="chatbot-message-input" className="sr-only">
                Ask Task Assistant or log a task
              </label>
              <input
                ref={inputRef}
                id="chatbot-message-input"
                type="text"
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                placeholder="Ask a question or log a task (e.g. Log 1h Daily Meetup)..."
                disabled={isSending}
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isSending || !inputText.trim()}
                aria-label="Send message"
                className="p-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
};
