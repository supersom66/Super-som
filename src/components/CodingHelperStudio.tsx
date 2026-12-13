import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FilePlus2,
  FolderArchive,
  GraduationCap,
  Loader2,
  Lock,
  MessageSquare,
  Play,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { auth } from '../firebase';
import { MarkdownContent } from './MarkdownContent';
import { createProjectZipBlob } from '../lib/zipBuilder';
import {
  FREE_DAILY_CODE_LIMIT,
  type CodeTaskMode,
  type GeneratedCodeFile,
  type PlanTier,
} from '../types/chat';

interface CodingHelperStudioProps {
  languagePreference: string;
  plan: PlanTier;
  dailyCodeCount: number;
  initialTask?: CodeTaskMode;
  onConsumeCodeQuota: () => void;
  onOpenSubscription: (reason?: string) => void;
  onSendCodeToChat: (promptText: string) => void;
}

interface CodingSessionResult {
  id: string;
  task: CodeTaskMode;
  title: string;
  summary: string;
  explanation: string;
  runCommand: string;
  highlights: string[];
  files: GeneratedCodeFile[];
  programmingLanguage: string;
}

const TASK_TABS: Array<{
  id: CodeTaskMode;
  label: string;
  cta: string;
  description: string;
  icon: typeof Code2;
}> = [
  {
    id: 'make',
    label: 'Make Code',
    cta: 'Make Code',
    description: 'Generate clean, runnable functions, scripts, components, or APIs.',
    icon: Sparkles,
  },
  {
    id: 'fix',
    label: 'Fix Code',
    cta: 'Fix Code',
    description: 'Paste buggy code or errors to diagnose root causes and get fixed files.',
    icon: Wrench,
  },
  {
    id: 'teach',
    label: 'Teach Coding',
    cta: 'Teach Me',
    description: 'Learn any concept step-by-step with worked examples and exercises.',
    icon: GraduationCap,
  },
  {
    id: 'files',
    label: 'Make Files',
    cta: 'Make Files',
    description: 'Scaffold complete multi-file projects ready to inspect and download as ZIP.',
    icon: FolderArchive,
  },
];

const PROGRAMMING_LANGUAGES = [
  'Auto',
  'TypeScript / React',
  'Python',
  'JavaScript / Node.js',
  'HTML / CSS / JS',
  'SQL',
  'Java',
  'C++',
  'Go',
  'Rust',
  'PHP',
];

const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

const SAMPLE_PROMPTS: Record<
  CodeTaskMode,
  Array<{ label: string; prompt: string; code?: string; errorLog?: string; lang?: string }>
> = {
  make: [
    {
      label: 'REST API rate limiter',
      prompt: 'Write a sliding-window API rate limiter middleware in TypeScript with clean unit tests.',
      lang: 'TypeScript / React',
    },
    {
      label: 'CSV data analyzer',
      prompt: 'Build a Python script that reads a sales CSV file, cleans missing values, and outputs monthly totals.',
      lang: 'Python',
    },
    {
      label: 'Interactive stopwatch UI',
      prompt: 'Create a responsive dark-mode stopwatch and lap timer web app in HTML, CSS, and JavaScript.',
      lang: 'HTML / CSS / JS',
    },
  ],
  fix: [
    {
      label: 'Fix async React fetch bug',
      prompt: 'Fix race conditions, missing cleanup, and error handling in this React hook.',
      lang: 'TypeScript / React',
      code: `import { useEffect, useState } from 'react';

export function useUserProfile(userId: string) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    fetch('/api/users/' + userId)
      .then((res) => res.json())
      .then((data) => setUser(data));
  }, []);

  return user;
}`,
      errorLog: 'Stale user shown when userId changes, and crash on non-200 response.',
    },
    {
      label: 'Fix Python recursion / mutable default',
      prompt: 'Fix the shared list bug and infinite loop risk in this Python function.',
      lang: 'Python',
      code: `def add_task(task, items=[]):
    items.append(task)
    return items

def countdown(n):
    if n == 0:
        return
    print(n)
    countdown(n - 1)`,
      errorLog: 'Tasks leak across calls and negative n causes RecursionError.',
    },
  ],
  teach: [
    {
      label: 'Async / Await & Promises',
      prompt: 'Teach me how JavaScript Promises, async/await, and the event loop work with real examples and a mini challenge.',
      lang: 'JavaScript / Node.js',
    },
    {
      label: 'Python Dictionaries & Comprehensions',
      prompt: 'Teach me Python dictionaries, sets, and list comprehensions from scratch with practical exercises.',
      lang: 'Python',
    },
    {
      label: 'SQL Joins & Group By',
      prompt: 'Explain INNER JOIN, LEFT JOIN, and GROUP BY visually using a store orders example.',
      lang: 'SQL',
    },
  ],
  files: [
    {
      label: 'Portfolio website bundle',
      prompt: 'Generate a complete multi-file dark portfolio landing page (index.html, styles.css, app.js, README.md) with smooth project filters.',
      lang: 'HTML / CSS / JS',
    },
    {
      label: 'Express + TypeScript starter API',
      prompt: 'Create a clean Express + TypeScript REST API project with package.json, tsconfig.json, src/server.ts, src/routes/tasks.ts, and README.md.',
      lang: 'JavaScript / Node.js',
    },
    {
      label: 'Python CLI Todo Manager',
      prompt: 'Scaffold a multi-file Python CLI todo app with main.py, storage.py, test_todo.py, requirements.txt, and README.md.',
      lang: 'Python',
    },
  ],
};

function buildLiveHtmlPreview(files: GeneratedCodeFile[]): string | null {
  const htmlFile = files.find((f) => f.path.toLowerCase().endsWith('.html'));
  if (!htmlFile) return null;

  let html = htmlFile.content;
  const cssBundle = files
    .filter((f) => f.path.toLowerCase().endsWith('.css'))
    .map((f) => f.content)
    .join('\n');
  const jsBundle = files
    .filter(
      (f) =>
        f.path.toLowerCase().endsWith('.js') &&
        !f.path.toLowerCase().includes('config') &&
        !f.path.toLowerCase().includes('server')
    )
    .map((f) => f.content)
    .join('\n');

  if (cssBundle) {
    const styleTag = `<style>\n${cssBundle}\n</style>`;
    html = html.includes('</head>')
      ? html.replace('</head>', `${styleTag}\n</head>`)
      : `${styleTag}\n${html}`;
  }
  if (jsBundle) {
    const scriptTag = `<script>\n${jsBundle}\n</script>`;
    html = html.includes('</body>')
      ? html.replace('</body>', `${scriptTag}\n</body>`)
      : `${html}\n${scriptTag}`;
  }
  return html;
}

export function CodingHelperStudio({
  languagePreference,
  plan,
  dailyCodeCount,
  initialTask,
  onConsumeCodeQuota,
  onOpenSubscription,
  onSendCodeToChat,
}: CodingHelperStudioProps) {
  const [task, setTask] = useState<CodeTaskMode>(initialTask ?? 'make');
  const [programmingLanguage, setProgrammingLanguage] = useState('Auto');
  const [skillLevel, setSkillLevel] = useState('Intermediate');
  const [prompt, setPrompt] = useState('');
  const [sourceCode, setSourceCode] = useState('');
  const [errorLog, setErrorLog] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<CodingSessionResult[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showLivePreview, setShowLivePreview] = useState(false);

  const [isAddingFile, setIsAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');

  const uploadInputRef = useRef<HTMLInputElement>(null);

  const remainingCodeRuns = Math.max(0, FREE_DAILY_CODE_LIMIT - dailyCodeCount);
  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;

  const activeFiles = activeSession?.files ?? [];
  const activeFile = activeFiles[selectedFileIndex] ?? activeFiles[0] ?? null;

  const totalLines = useMemo(
    () =>
      activeFiles.reduce(
        (sum, f) => sum + (f.content ? f.content.split('\n').length : 0),
        0
      ),
    [activeFiles]
  );

  const livePreviewDoc = useMemo(
    () => (activeSession ? buildLiveHtmlPreview(activeSession.files) : null),
    [activeSession]
  );

  const currentTabMeta =
    TASK_TABS.find((t) => t.id === task) ?? TASK_TABS[0];

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleUploadCodeFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setSourceCode(text.slice(0, 18000));
      if (!prompt.trim()) {
        setPrompt(`Review and fix issues in ${file.name}`);
      }
    } catch {
      setError('Could not read the selected file.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    if (task === 'files' && plan !== 'pro') {
      onOpenSubscription(
        'Multi-file project scaffolding (Make Files) and ZIP exports are part of Super SOM Pro. Upgrade for unlimited Coding Helper runs.'
      );
      return;
    }

    if (plan === 'free' && dailyCodeCount >= FREE_DAILY_CODE_LIMIT) {
      onOpenSubscription(
        `You've used all ${FREE_DAILY_CODE_LIMIT} free Coding Helper runs for today. Upgrade to Super SOM Pro for unlimited coding help and multi-file projects.`
      );
      return;
    }

    if (!prompt.trim() && !sourceCode.trim()) {
      setError('Please enter a prompt or paste code so Super SOM can help.');
      return;
    }

    setError(null);
    setIsLoading(true);
    setShowLivePreview(false);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch('/api/code/assist', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          task,
          prompt: prompt.trim(),
          code: sourceCode.trim(),
          errorLog: errorLog.trim(),
          programmingLanguage,
          skillLevel,
          languagePreference,
        }),
      });

      const data = (await res.json()) as {
        task?: CodeTaskMode;
        title?: string;
        summary?: string;
        explanation?: string;
        runCommand?: string;
        highlights?: string[];
        files?: GeneratedCodeFile[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || 'Could not process coding request.');
      }

      const nextResult: CodingSessionResult = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        task: data.task ?? task,
        title: data.title || 'Super SOM Code Output',
        summary: data.summary || '',
        explanation: data.explanation || '',
        runCommand: data.runCommand || '',
        highlights: Array.isArray(data.highlights) ? data.highlights : [],
        files: Array.isArray(data.files) ? data.files : [],
        programmingLanguage,
      };

      if (plan === 'free') {
        onConsumeCodeQuota();
      }

      setSessions((prev) => [nextResult, ...prev.slice(0, 5)]);
      setActiveSessionId(nextResult.id);
      setSelectedFileIndex(0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to complete coding request right now.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpdateFileContent = (nextContent: string) => {
    if (!activeSession || !activeFile) return;
    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== activeSession.id) return session;
        return {
          ...session,
          files: session.files.map((file, idx) =>
            idx === selectedFileIndex ? { ...file, content: nextContent } : file
          ),
        };
      })
    );
  };

  const handleCreateCustomFile = () => {
    const clean = newFileName.trim().replace(/^\/+/, '');
    if (!clean || !activeSession) return;
    const ext = clean.split('.').pop()?.toLowerCase() || 'txt';
    const langMap: Record<string, string> = {
      ts: 'typescript',
      tsx: 'typescript',
      js: 'javascript',
      jsx: 'javascript',
      py: 'python',
      html: 'html',
      css: 'css',
      json: 'json',
      md: 'markdown',
      sql: 'sql',
    };
    const nextFile: GeneratedCodeFile = {
      path: clean,
      language: langMap[ext] || ext,
      purpose: 'Custom file added in studio',
      content: '',
    };

    const nextIdx = activeSession.files.length;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id ? { ...s, files: [...s.files, nextFile] } : s
      )
    );
    setSelectedFileIndex(nextIdx);
    setNewFileName('');
    setIsAddingFile(false);
  };

  const handleDeleteFile = (idxToDelete: number) => {
    if (!activeSession || activeSession.files.length <= 1) return;
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== activeSession.id) return s;
        return {
          ...s,
          files: s.files.filter((_, idx) => idx !== idxToDelete),
        };
      })
    );
    setSelectedFileIndex((curr) => (curr >= idxToDelete ? Math.max(0, curr - 1) : curr));
  };

  const handleDownloadSingleFile = (file: GeneratedCodeFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.path.split('/').pop() || 'code.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadZip = () => {
    if (plan !== 'pro') {
      onOpenSubscription(
        'Upgrade to Super SOM Pro to download complete multi-file projects as .zip archives and run unlimited Coding Helper sessions.'
      );
      return;
    }
    if (!activeSession || activeSession.files.length === 0) return;
    const blob = createProjectZipBlob(
      activeSession.files.map((f) => ({ path: f.path, content: f.content }))
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug =
      activeSession.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'supersom-project';
    a.download = `${slug}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  const handleDiscussInChat = () => {
    if (!activeSession) return;
    const snippet = activeFile
      ? `\n\nActive file (${activeFile.path}):\n\`\`\`${activeFile.language}\n${activeFile.content.slice(0, 3500)}\n\`\`\``
      : '';
    onSendCodeToChat(
      `Let's continue working on "${activeSession.title}" (${activeSession.summary}). Suggest improvements, edge cases, or next features.${snippet}`
    );
  };

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-blue-300">
              <Code2 className="h-4 w-4" />
              <span>Super SOM Developer Studio</span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              {plan === 'pro' ? (
                <span className="text-violet-200">Pro Unlimited</span>
              ) : (
                <>
                  <span className="text-slate-300">
                    <span className="font-mono tabular-nums text-indigo-200">
                      {remainingCodeRuns}/{FREE_DAILY_CODE_LIMIT}
                    </span>{' '}
                    free runs left today
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenSubscription(
                        'Upgrade to Super SOM Pro for unlimited Coding Helper runs, multi-file project scaffolding, and ZIP downloads.'
                      )
                    }
                    className="font-semibold text-violet-300 underline decoration-violet-400/50 underline-offset-2 hover:text-white"
                  >
                    Go Unlimited
                  </button>
                </>
              )}
            </div>
            <h1 className="mt-1 font-display text-2xl font-semibold text-white sm:text-3xl">
              Coding Helper
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              {currentTabMeta.description}
            </p>
          </div>

          <div
            className="flex flex-wrap items-center gap-1 rounded-2xl border border-indigo-400/20 bg-[#0A0F28] p-1"
            role="tablist"
            aria-label="Coding Helper mode"
          >
            {TASK_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = task === tab.id;
              const isProLocked = tab.id === 'files' && plan !== 'pro';
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    if (isProLocked) {
                      onOpenSubscription(
                        'Multi-file project scaffolding (Make Files) and ZIP downloads are unlocked with Super SOM Pro.'
                      );
                      return;
                    }
                    setTask(tab.id);
                    setError(null);
                  }}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-indigo-500/15 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {isProLocked && (
                    <Lock className="h-3 w-3 shrink-0 text-slate-400" aria-label="Pro feature" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-5 sm:p-6"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="coding-language"
                className="mb-1.5 block text-xs font-medium text-slate-400"
              >
                Programming language or stack
              </label>
              <select
                id="coding-language"
                value={programmingLanguage}
                onChange={(e) => setProgrammingLanguage(e.target.value)}
                className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-sm text-slate-100 focus:border-indigo-400/55 focus:outline-none"
              >
                {PROGRAMMING_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            {task === 'teach' ? (
              <div>
                <label
                  htmlFor="coding-level"
                  className="mb-1.5 block text-xs font-medium text-slate-400"
                >
                  Learning level
                </label>
                <select
                  id="coding-level"
                  value={skillLevel}
                  onChange={(e) => setSkillLevel(e.target.value)}
                  className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-sm text-slate-100 focus:border-indigo-400/55 focus:outline-none"
                >
                  {SKILL_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-end">
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept=".txt,.js,.jsx,.ts,.tsx,.py,.html,.css,.json,.sql,.go,.rs,.java,.cpp,.c,.php,.md"
                  onChange={handleUploadCodeFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-indigo-400/45 hover:text-white whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
                  <span>Load code file from computer</span>
                </button>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="coding-prompt"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              {task === 'make'
                ? 'What do you want to build?'
                : task === 'fix'
                  ? 'What should this code do / what is broken?'
                  : task === 'teach'
                    ? 'What topic or concept do you want to learn?'
                    : 'Describe the project files & folder structure to generate'}
            </label>
            <textarea
              id="coding-prompt"
              rows={task === 'fix' ? 2 : 3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                task === 'make'
                  ? 'e.g. Build a clean TypeScript utility to validate and format international phone numbers...'
                  : task === 'fix'
                    ? 'e.g. Find why this loop skips elements and fix the TypeError on undefined...'
                    : task === 'teach'
                      ? 'e.g. Teach me recursion and memoization from scratch with simple examples...'
                      : 'e.g. Create a multi-file responsive weather dashboard with HTML, CSS, JS, and README.md...'
              }
              className="fita-scroll w-full resize-none rounded-2xl border border-indigo-400/20 bg-[#070B1E] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400/55 focus:outline-none"
            />
          </div>

          {(task === 'fix' || sourceCode.length > 0 || task === 'teach') && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="coding-source"
                  className="text-xs font-medium text-slate-300"
                >
                  {task === 'fix'
                    ? 'Code to debug & fix'
                    : 'Optional code snippet to explain or build upon'}
                </label>
                {sourceCode && (
                  <button
                    type="button"
                    onClick={() => setSourceCode('')}
                    className="text-xs text-slate-400 hover:text-slate-200"
                  >
                    Clear code
                  </button>
                )}
              </div>
              <textarea
                id="coding-source"
                rows={task === 'fix' ? 7 : 4}
                value={sourceCode}
                onChange={(e) => setSourceCode(e.target.value)}
                spellCheck={false}
                placeholder="Paste source code here..."
                className="fita-scroll w-full resize-y rounded-2xl border border-indigo-400/20 bg-[#060918] px-4 py-3 font-mono text-[13px] leading-relaxed text-indigo-100 placeholder:text-slate-500 focus:border-indigo-400/55 focus:outline-none"
              />
            </div>
          )}

          {task === 'fix' && (
            <div>
              <label
                htmlFor="coding-error"
                className="mb-1.5 block text-xs font-medium text-slate-400"
              >
                Error message or stack trace (optional)
              </label>
              <input
                id="coding-error"
                type="text"
                value={errorLog}
                onChange={(e) => setErrorLog(e.target.value)}
                placeholder="e.g. TypeError: Cannot read properties of undefined (reading 'map')"
                className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3.5 font-mono text-xs text-rose-200 placeholder:text-slate-500 focus:border-indigo-400/55 focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {SAMPLE_PROMPTS[task].map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setPrompt(sample.prompt);
                  if (sample.lang) setProgrammingLanguage(sample.lang);
                  if (sample.code !== undefined) setSourceCode(sample.code);
                  if (sample.errorLog !== undefined) setErrorLog(sample.errorLog);
                }}
                className="rounded-xl border border-indigo-400/15 bg-[#080C22] px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-indigo-400/40 hover:text-white whitespace-nowrap"
              >
                {sample.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            {plan === 'free' && remainingCodeRuns === 0 ? (
              <span className="text-xs text-amber-200">
                Daily free limit reached
              </span>
            ) : (
              <span />
            )}

            <button
              type="submit"
              disabled={isLoading || (!prompt.trim() && !sourceCode.trim())}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 text-sm font-semibold text-white shadow-md shadow-indigo-950/60 transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : plan === 'free' && remainingCodeRuns === 0 ? (
                <>
                  <Lock className="h-4 w-4" />
                  <span>Unlock Unlimited Coding</span>
                </>
              ) : (
                <>
                  <currentTabMeta.icon className="h-4 w-4" />
                  <span>{currentTabMeta.cta}</span>
                </>
              )}
            </button>
          </div>
        </form>

        {activeSession && (
          <div className="space-y-5 rounded-3xl border border-indigo-400/25 bg-[#0D132E]/90 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">
                  {activeSession.title}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{activeSession.programmingLanguage}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {activeFiles.length} {activeFiles.length === 1 ? 'file' : 'files'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{totalLines} lines</span>
                </div>
                {activeSession.summary && (
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    {activeSession.summary}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {livePreviewDoc && (
                  <button
                    type="button"
                    onClick={() => setShowLivePreview((v) => !v)}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      showLivePreview
                        ? 'border-violet-400/50 bg-violet-500/25 text-white'
                        : 'border-indigo-400/25 bg-[#080C22] text-slate-100 hover:border-indigo-400/50'
                    }`}
                  >
                    {showLivePreview ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5 text-sky-300" />
                    )}
                    <span>{showLivePreview ? 'Hide preview' : 'Live preview'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDiscussInChat}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-indigo-400/25 bg-[#080C22] px-3.5 text-xs font-medium text-slate-100 transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/20 whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Ask Super SOM in chat</span>
                </button>

                {activeFiles.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadZip}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/20 px-3.5 text-xs font-semibold text-indigo-100 transition-colors hover:bg-indigo-500/30 whitespace-nowrap shrink-0"
                  >
                    {plan !== 'pro' ? (
                      <Lock className="h-3.5 w-3.5 text-slate-300" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>Download All (.zip)</span>
                  </button>
                )}
              </div>
            </div>

            {activeSession.runCommand && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-400/15 bg-[#060918] px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Terminal className="h-4 w-4 shrink-0 text-indigo-300" />
                  <code className="truncate font-mono text-xs text-slate-200">
                    {activeSession.runCommand}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('runCmd', activeSession.runCommand)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-300 hover:bg-indigo-500/20 hover:text-white whitespace-nowrap"
                >
                  {copiedKey === 'runCmd' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-indigo-300" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {showLivePreview && livePreviewDoc && (
              <div className="overflow-hidden rounded-2xl border border-indigo-400/25 bg-white">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100 px-3.5 py-2 text-xs text-slate-700">
                  <span className="font-medium">Sandboxed Web Preview</span>
                  <button
                    type="button"
                    onClick={() => setShowLivePreview(false)}
                    className="font-medium text-slate-600 hover:text-slate-900"
                  >
                    Close
                  </button>
                </div>
                <iframe
                  title="Super SOM Live Code Preview"
                  sandbox="allow-scripts"
                  srcDoc={livePreviewDoc}
                  className="h-[380px] w-full bg-white"
                />
              </div>
            )}

            {activeFiles.length > 0 && activeFile && (
              <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-indigo-400/20 bg-[#060918] lg:grid-cols-[240px_1fr]">
                <div className="border-b border-indigo-400/15 bg-[#090E25] p-3 lg:border-r lg:border-b-0">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-slate-300">
                      Project Files
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsAddingFile((v) => !v)}
                      title="Add new file"
                      className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-indigo-300 hover:bg-indigo-500/15 hover:text-white"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      <span>New</span>
                    </button>
                  </div>

                  {isAddingFile && (
                    <div className="mb-2.5 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newFileName}
                        onChange={(e) => setNewFileName(e.target.value)}
                        placeholder="src/utils.ts"
                        className="h-8 min-w-0 flex-1 rounded-lg border border-indigo-400/30 bg-[#060918] px-2 font-mono text-xs text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleCreateCustomFile}
                        className="h-8 rounded-lg bg-indigo-600 px-2.5 text-xs font-medium text-white"
                      >
                        Add
                      </button>
                    </div>
                  )}

                  <div className="space-y-1">
                    {activeFiles.map((file, idx) => {
                      const selected = idx === selectedFileIndex;
                      const lineCount = file.content
                        ? file.content.split('\n').length
                        : 0;
                      return (
                        <div
                          key={`${file.path}-${idx}`}
                          className={`group flex items-center gap-1 rounded-xl transition-colors ${
                            selected
                              ? 'bg-indigo-500/25 text-white'
                              : 'text-slate-300 hover:bg-indigo-500/10 hover:text-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedFileIndex(idx)}
                            className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2.5 py-2 text-left text-xs"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                              <span className="truncate font-mono">{file.path}</span>
                            </span>
                            <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                              {lineCount}L
                            </span>
                          </button>
                          {activeFiles.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteFile(idx)}
                              aria-label={`Remove ${file.path}`}
                              className="mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 opacity-0 transition-opacity hover:text-rose-300 group-hover:opacity-100"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex min-w-0 flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-400/15 bg-[#0A0F28] px-4 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs font-semibold text-indigo-100">
                        {activeFile.path}
                      </div>
                      {activeFile.purpose && (
                        <div className="truncate text-[11px] text-slate-400">
                          {activeFile.purpose}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(`file-${selectedFileIndex}`, activeFile.content)
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-400/20 px-2.5 text-xs font-medium text-slate-200 hover:bg-indigo-500/20 hover:text-white whitespace-nowrap"
                      >
                        {copiedKey === `file-${selectedFileIndex}` ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-indigo-300" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy file</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadSingleFile(activeFile)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-400/20 px-2.5 text-xs font-medium text-slate-200 hover:bg-indigo-500/20 hover:text-white whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Save file</span>
                      </button>
                    </div>
                  </div>

                  <textarea
                    value={activeFile.content}
                    onChange={(e) => handleUpdateFileContent(e.target.value)}
                    spellCheck={false}
                    aria-label={`Edit ${activeFile.path}`}
                    className="fita-scroll min-h-[340px] w-full flex-1 resize-y bg-[#060918] p-4 font-mono text-[13px] leading-relaxed text-slate-100 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {activeSession.highlights.length > 0 && (
              <div className="space-y-2 border-t border-indigo-400/15 pt-4">
                <h3 className="text-xs font-semibold text-indigo-200">
                  {activeSession.task === 'fix'
                    ? 'Root Causes & Fixes'
                    : activeSession.task === 'teach'
                      ? 'Key Learning Steps'
                      : 'Architecture Highlights'}
                </h3>
                <ol className="space-y-1.5 text-sm text-slate-300">
                  {activeSession.highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-0.5 font-mono text-xs tabular-nums text-indigo-300">
                        0{idx + 1}.
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {activeSession.explanation && (
              <div className="border-t border-indigo-400/15 pt-4">
                <MarkdownContent content={activeSession.explanation} />
              </div>
            )}

            {sessions.length > 1 && (
              <div className="border-t border-indigo-400/15 pt-4">
                <div className="mb-2 text-xs font-medium text-slate-400">
                  Recent coding sessions
                </div>
                <div className="flex flex-wrap gap-2">
                  {sessions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setActiveSessionId(s.id);
                        setSelectedFileIndex(0);
                        setShowLivePreview(false);
                      }}
                      className={`h-8 rounded-xl border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                        s.id === activeSession.id
                          ? 'border-violet-400/50 bg-indigo-500/25 text-white'
                          : 'border-indigo-400/15 bg-[#080C22] text-slate-300 hover:text-white'
                      }`}
                    >
                      {s.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
