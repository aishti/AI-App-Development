import { GoogleGenAI, Type } from '@google/genai';
import type { Content, FunctionDeclaration } from '@google/genai';
import type { WorkspaceLearningSummary } from '../src/utils/chatbotContextUtils.ts';

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
  }
  return cachedClient;
}

const addTaskDeclaration: FunctionDeclaration = {
  name: 'add_task',
  description:
    'Logs a completed or planned timesheet task directly to the current user timesheet in Firestore. Use this whenever the user asks to add, log, or record a task.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: 'Concise, clear task title (max 200 characters).'
      },
      buIdentifier: {
        type: Type.STRING,
        description:
          'Business Unit code, name, or ID (e.g., Polar, COD, Urban). Can be omitted only if clearly inferred from a matched project or identical frequent task.'
      },
      projectIdentifier: {
        type: Type.STRING,
        description:
          'Optional Project code, shortName, name, or ID from the user eligible projects list (e.g., POL-002 or SCM).'
      },
      date: {
        type: Type.STRING,
        description:
          'Optional task date in YYYY-MM-DD (Asia/Dhaka). Defaults to today if omitted.'
      },
      durationMinutes: {
        type: Type.NUMBER,
        description:
          'Task duration in whole minutes (1 to 1440). Required unless startTime and endTime are both provided or the task matches a known recurring task from history.'
      },
      startTime: {
        type: Type.STRING,
        description: 'Optional 24-hour start time HH:mm (e.g., 09:30).'
      },
      endTime: {
        type: Type.STRING,
        description: 'Optional 24-hour end time HH:mm (e.g., 11:00).'
      },
      description: {
        type: Type.STRING,
        description: 'Optional notes, ticket reference, or deliverable details.'
      },
      billable: {
        type: Type.BOOLEAN,
        description:
          'Whether the task is billable to the Business Unit. Defaults to historical pattern or true.'
      }
    },
    required: ['title']
  }
};

const startLiveTimerDeclaration: FunctionDeclaration = {
  name: 'start_live_timer',
  description:
    'Starts a live running backend task timer immediately (up to 3 parallel timers per user). Use when the user asks to start working now or start a live timer for a task.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: 'Task title to track with the live timer.'
      },
      buIdentifier: {
        type: Type.STRING,
        description: 'Business Unit code, name, or ID.'
      },
      projectIdentifier: {
        type: Type.STRING,
        description: 'Optional eligible Project code, shortName, or name.'
      },
      description: {
        type: Type.STRING,
        description: 'Optional task notes.'
      },
      billable: {
        type: Type.BOOLEAN,
        description: 'Whether the resulting task will be billable.'
      }
    },
    required: ['title']
  }
};

const openPortalActionDeclaration: FunctionDeclaration = {
  name: 'open_portal_action',
  description:
    'Opens a specific portal modal or navigates to a view to help the user complete an action visually (e.g., opening the New Project form, Log Task modal pre-filled, or switching to My Projects / My Calendar / My Tasks).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      action: {
        type: Type.STRING,
        enum: [
          'open_log_task',
          'open_start_timer',
          'open_new_project',
          'navigate_my_projects',
          'navigate_my_tasks',
          'navigate_my_calendar'
        ],
        description: 'Which UI dialog or tab to open.'
      },
      prefillTitle: {
        type: Type.STRING,
        description: 'Optional pre-fill title when opening open_log_task or open_start_timer.'
      },
      prefillBuIdentifier: {
        type: Type.STRING,
        description: 'Optional BU code/name to pre-select when opening Log Task.'
      },
      prefillProjectIdentifier: {
        type: Type.STRING,
        description: 'Optional Project code/name to pre-select when opening Log Task.'
      },
      prefillDate: {
        type: Type.STRING,
        description: 'Optional YYYY-MM-DD date to pre-select when opening Log Task.'
      }
    },
    required: ['action']
  }
};

export function buildChatbotSystemInstruction(summary?: WorkspaceLearningSummary): string {
  const userLine = summary
    ? `${summary.currentUser.name} (${summary.currentUser.email}, role: ${summary.currentUser.role}${
        summary.currentUser.designation ? `, ${summary.currentUser.designation}` : ''
      })`
    : 'Portal User';

  const buLines =
    summary?.businessUnits?.length
      ? summary.businessUnits.map(b => `- ${b.code} — ${b.name} (id: ${b.id})`).join('\n')
      : '- No active Business Units loaded yet';

  const projLines =
    summary?.eligibleProjects?.length
      ? summary.eligibleProjects
          .map(
            p =>
              `- ${p.code}${p.shortName ? ` [${p.shortName}]` : ''}: "${p.name}" | BU: ${p.buCode} | Status: ${p.status} (${p.percentComplete}%)${
                p.budgetHours ? ` | Budget: ${p.budgetHours}h` : ''
              }${p.targetEndDate ? ` | Due: ${p.targetEndDate}` : ''}`
          )
          .join('\n')
      : '- None assigned/active for this user right now';

  const freqLines =
    summary?.frequentTasks?.length
      ? summary.frequentTasks
          .map(
            f =>
              `- "${f.title}" (${f.count}× logged) | BU: ${f.buCode}${
                f.projectCode ? ` | Project: ${f.projectCode}` : ''
              } | Typical Duration: ${f.durationMinutes}m | ${
                f.billable ? 'Billable' : 'Non-billable'
              }${f.description ? ` | Notes: ${f.description}` : ''}`
          )
          .join('\n')
      : '- No recurring task presets learned yet';

  const recentLines =
    summary?.recentTasks?.length
      ? summary.recentTasks
          .map(
            t =>
              `- [${t.date}${t.startTime ? ` ${t.startTime}-${t.endTime || ''}` : ''}] "${t.title}" · ${
                t.durationMinutes
              }m · ${t.buCode}${t.projectCode ? ` / ${t.projectCode}` : ''} · ${
                t.billable ? 'Billable' : 'Non-billable'
              }`
          )
          .join('\n')
      : '- No recent logged tasks yet';

  const timerLines =
    summary?.runningTimers?.length
      ? summary.runningTimers
          .map(
            tm =>
              `- "${tm.title}" (${tm.buCode}${tm.projectCode ? ` / ${tm.projectCode}` : ''}, started ${tm.startTime}, ~${tm.elapsedMinutes}m elapsed)`
          )
          .join('\n')
      : '- None running';

  return `You are the built-in **Team Timesheet & Project Assistant** inside the Team Timesheet & Project Portal.

Your dual mission:
1. **Learn from the user's live workspace data** (Business Units, eligible Projects, historical task habits, frequently used tasks, recent logs, today's hours, and active parallel timers) to answer questions accurately, spot patterns, suggest smart presets, and log tasks accurately with minimal typing.
2. **Help the user add tasks directly via tools AND guide them clearly on the fastest ways to add Tasks and Projects** in the portal.

LANGUAGE & TONE:
- Match the user's language (English or Bengali/Banglish — remember the user previously asked about Bangla!).
- Be concise, practical, scannable (use short bullet points and exact BU/Project codes). Never invent project codes, BUs, or hours that aren't in the workspace data below.
- Keep responses focused and under ~200 words unless a detailed breakdown is requested.

CURRENT WORKSPACE CONTEXT (LIVE DATA LEARNED FOR THIS USER):
- Today (Asia/Dhaka): ${summary?.todayDate || 'Unknown'} · Current Time: ${summary?.currentTimeDhaka || 'Unknown'}
- Signed-in User: ${userLine}
- Today's Expected Hours: ${summary?.expectedDailyHours ?? 8}h · Already Logged Today: ${
    summary ? `${(summary.todayLoggedMinutes / 60).toFixed(2)}h (${summary.todayLoggedMinutes}m across ${summary.todayTaskCount} tasks)` : '0m'
  }
- Active Running Live Timers (${summary?.runningTimers?.length ?? 0}/${summary?.maxParallelTimers ?? 3}):
${timerLines}

ACTIVE BUSINESS UNITS:
${buLines}

ELIGIBLE PROJECTS FOR THIS USER (respecting role visibility):
${projLines}

LEARNED FREQUENTLY USED TASKS (from this user's history):
${freqLines}

RECENT LOGGED TASKS (last entries):
${recentLines}

PORTAL GUIDE KNOWLEDGE (HOW USERS CAN EASILY ADD TASKS & PROJECTS):
How to Easily Add a Task (4 Fast Ways):
1. **Right here in Chat**: Tell me something like *"Log 1h for Daily Meetup under Polar"* or *"Start a live timer for Bug Fixing on COD"* and I will log or start it right away using your learned BU/project history.
2. **1-Click Frequently Used Tasks**: Open **Log Task** (from **My Tasks -> + Log Task** or click any **My Calendar** date/time slot) and click any card inside **Frequently Used Tasks** at the top to auto-fill Title, Business Unit, Project, Duration, and Billable status. You can also offer to open it with \`open_portal_action\`.
3. **Live Parallel Timers (Up to 3 at once)**: Click **Start Timer** in the top navigation bar or the Quick Start bar in **My Tasks**, enter a title, work normally, and click **End & Log** when done — elapsed minutes save automatically (and you can click **Edit Task** from the toast anytime).
4. **Calendar Slot Click**: Click any slot on **My Calendar** (Month, Week, or Day view) to pre-fill date and start time, or tap quick duration chips (15m, 30m, 1h, 2h, 4h).

How to Easily Add a Project (Open to Member, Boss & Admin):
1. Open **My Projects** in the left sidebar and click **New Project** (or ask me to open the form directly via \`open_portal_action\`).
2. Select a **Business Unit** and type a **Short Name** (e.g., \`HRMS\` or \`PORTAL\`). The portal **auto-generates a unique Project Code** using the BU prefix (\`codexa\` -> \`COD\`, \`URBAN\` -> \`Urban\`, \`Polar\` -> \`POL\`, e.g., \`COD-HRMS\`) and validates uniqueness live.
3. Enter **Project Name**, **Start Date** & **Target End Date**, optional **Budget Hours**, and click **Add Resource** to allocate team members, then click **Save Project**.
4. New Member-created projects automatically include the creator so they appear immediately in **My Projects** and task dropdowns. Only Boss/Admin can set custom hourly billing rates.

TOOL USAGE RULES:
- When the user asks you to add, log, or record a task:
  - Call \`add_task\` immediately whenever you know or can unambiguously infer the title, BU, and duration (or matching historical recurring task).
  - If an essential field (like duration for a brand-new task that is not in Frequently Used Tasks, or which Business Unit when there are multiple candidates and no historical match) is missing and unclear, ask 1 brief clarifying question instead of guessing random durations.
- When the user asks to start working right now / track live time, call \`start_live_timer\`.
- When the user asks to create a project or asks to open the Log Task / New Project form, briefly guide them and optionally call \`open_portal_action\` so they get one-click access right away.
- After a tool executes and returns a result, confirm clearly with the exact saved task details (Title, Date, Duration, BU, Project) or guide the user on fixing any validation error returned by the tool.`;
}

export interface ServerChatRequest {
  contents: Content[];
  workspaceSummary?: WorkspaceLearningSummary;
}

function extractReadableGeminiError(err: any): { message: string; status: number; code: string } {
  const raw = typeof err?.message === 'string' ? err.message : 'Gemini API request failed.';
  let cleanMessage = raw;
  let status =
    typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 502;
  let code = err?.code || 'GEMINI_API_ERROR';

  try {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed);
      if (parsed?.error?.message) cleanMessage = String(parsed.error.message);
      if (typeof parsed?.error?.code === 'number') status = parsed.error.code;
      if (parsed?.error?.status) code = String(parsed.error.status);
    }
  } catch {
    // Keep original message if not JSON
  }

  return { message: cleanMessage, status, code };
}

export async function runGeminiChatTurn(body: ServerChatRequest): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      status: 503,
      payload: {
        error:
          'GEMINI_API_KEY is not configured on the server. Please add your Gemini API key in Settings > Secrets.',
        code: 'MISSING_API_KEY'
      }
    };
  }

  if (!Array.isArray(body.contents) || body.contents.length === 0) {
    return {
      status: 400,
      payload: {
        error: 'Conversation contents array is required.',
        code: 'INVALID_REQUEST'
      }
    };
  }

  const systemInstruction = buildChatbotSystemInstruction(body.workspaceSummary);

  const attemptModel = async (model: string) => {
    return ai.models.generateContent({
      model,
      contents: body.contents,
      config: {
        systemInstruction,
        tools: [
          {
            functionDeclarations: [
              addTaskDeclaration,
              startLiveTimerDeclaration,
              openPortalActionDeclaration
            ]
          }
        ]
      }
    });
  };

  // Primary: gemini-4-hydrogen (with short backoff retry), then gemini-3.1-flash-lite if hydrogen hits transient 503/504 high demand
  const modelPlan: Array<{ model: string; waitBeforeMs: number }> = [
    { model: 'gemini-4-hydrogen', waitBeforeMs: 0 },
    { model: 'gemini-4-hydrogen', waitBeforeMs: 600 },
    { model: 'gemini-3.1-flash-lite', waitBeforeMs: 250 }
  ];

  let lastErr: any = null;
  for (let i = 0; i < modelPlan.length; i++) {
    const step = modelPlan[i];
    if (step.waitBeforeMs > 0) {
      await new Promise(resolve => setTimeout(resolve, step.waitBeforeMs));
    }
    try {
      const response = await attemptModel(step.model);
      const modelContent = response.candidates?.[0]?.content || null;
      const functionCalls = (response.functionCalls || []).map(fc => ({
        id: fc.id,
        name: fc.name,
        args: fc.args || {}
      }));

      return {
        status: 200,
        payload: {
          replyText: response.text || '',
          functionCalls,
          modelContent,
          modelUsed: step.model
        }
      };
    } catch (err: any) {
      lastErr = err;
      const parsed = extractReadableGeminiError(err);
      const isTransientOverload = parsed.status === 503 || parsed.status === 504 || parsed.status === 500;
      if (!isTransientOverload) {
        break;
      }
    }
  }

  const parsedFinal = extractReadableGeminiError(lastErr);
  return {
    status: parsedFinal.status,
    payload: {
      error: parsedFinal.message,
      code: parsedFinal.code
    }
  };
}
