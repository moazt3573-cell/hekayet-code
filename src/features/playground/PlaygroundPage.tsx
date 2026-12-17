import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  FolderOpen,
  Lock,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getLanguageMeta,
  isLanguageComingSoon,
  SIRAJ_LOCKED_EXECUTION_MSG,
} from '../../lib/curriculumLoader';
import { pyodideRunner, PyodideLoadStatus } from '../../lib/pyodideRunner';
import { getRunnerForLanguage, RunnerResult } from '../../lib/runners';
import {
  SavedSnippet,
  deleteSnippetItem,
  loadSavedSnippets,
  saveSnippetItem,
} from '../../lib/studyStorage';
import { CodeWorkspaceEditor } from '../../components/editor/CodeWorkspaceEditor';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';
import { LanguageId } from '../../types/user';

type PlaygroundLang = 'python' | 'javascript' | 'htmlcss' | 'sql' | 'cpp' | 'java' | 'csharp';

interface StarterTemplate {
  id: string;
  titleAr: string;
  titleEn: string;
  code: string;
}

const PLAYGROUND_LANGS: PlaygroundLang[] = [
  'python',
  'javascript',
  'htmlcss',
  'sql',
  'cpp',
  'java',
  'csharp',
];

const FILE_EXT: Record<PlaygroundLang, string> = {
  python: 'py',
  javascript: 'js',
  htmlcss: 'html',
  sql: 'sql',
  cpp: 'cpp',
  java: 'java',
  csharp: 'cs',
};

const TECH_UNI_SETUP_SQL = `
CREATE TABLE departments (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  building TEXT NOT NULL
);

CREATE TABLE students (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  dept_id INTEGER NOT NULL,
  year INTEGER NOT NULL,
  gpa REAL NOT NULL
);

CREATE TABLE grades (
  id INTEGER PRIMARY KEY,
  student_id INTEGER NOT NULL,
  course TEXT NOT NULL,
  score INTEGER NOT NULL
);

INSERT INTO departments (id, name, building) VALUES
  (1, 'Information Technology', 'Building A'),
  (2, 'Mechatronics', 'Building B'),
  (3, 'Cybersecurity', 'Building C');

INSERT INTO students (id, name, dept_id, year, gpa) VALUES
  (101, 'Omar Tarek', 1, 2, 3.65),
  (102, 'Salma Hassan', 1, 3, 3.88),
  (103, 'Youssef Adel', 2, 1, 3.12),
  (104, 'Nourhan Samir', 3, 2, 3.91),
  (105, 'Karim Nabil', 2, 4, 2.95);

INSERT INTO grades (id, student_id, course, score) VALUES
  (1, 101, 'Python 101', 94),
  (2, 101, 'Databases', 89),
  (3, 102, 'Algorithms', 96),
  (4, 103, 'Embedded C', 82),
  (5, 104, 'Network Security', 98),
  (6, 105, 'Robotics', 79);
`;

const TEMPLATES: Record<PlaygroundLang, StarterTemplate[]> = {
  python: [
    {
      id: 'py-gpa',
      titleAr: 'حاسبة المعدل التراكمي',
      titleEn: 'GPA Calculator',
      code: `# حاسبة سريعة لتقديرات المواد
grades = [92, 85, 78, 96, 88]
avg = sum(grades) / len(grades)

print(f"عدد المواد: {len(grades)}")
print(f"المتوسط: {avg:.2f}%")

if avg >= 85:
    print("التقدير: امتياز! 🌟")
elif avg >= 75:
    print("التقدير: جيد جداً")
else:
    print("استمر في التحسن!")`,
    },
    {
      id: 'py-input',
      titleAr: 'ترحيب تفاعلي بـ input()',
      titleEn: 'Interactive Greeting',
      code: `name = input("اسمك إيه؟ ")
track = input("بتتعلم أي مجال؟ ")
print(f"أهلاً يا {name}! رحلتك في {track} بدأت بقوة 🚀")`,
    },
    {
      id: 'py-dict',
      titleAr: 'إدارة مهام بـ Dictionary',
      titleEn: 'Task Tracker (Dict)',
      code: `tasks = [
    {"title": "مراجعة الحلقات", "done": True},
    {"title": "حل تحدي في الساحة", "done": False},
    {"title": "كتابة استعلام SQL", "done": True},
]

done_count = sum(1 for t in tasks if t["done"])
print(f"أنجزت {done_count} من أصل {len(tasks)} مهام")
for t in tasks:
    mark = "✓" if t["done"] else "○"
    print(f"{mark} {t['title']}")`,
    },
  ],
  javascript: [
    {
      id: 'js-array',
      titleAr: 'تحليل درجات الطلاب بـ map/filter',
      titleEn: 'Array Pipeline',
      code: `const students = [
  { name: 'Salma', score: 94 },
  { name: 'Omar', score: 78 },
  { name: 'Nourhan', score: 91 },
  { name: 'Karim', score: 66 },
];

const honors = students
  .filter((s) => s.score >= 85)
  .map((s) => \`\${s.name} (\${s.score}%)\`);

console.log('Honor Roll:', honors.join(', '));`,
    },
    {
      id: 'js-async',
      titleAr: 'ترتيب المهام حسب الأولوية',
      titleEn: 'Priority Sorter',
      code: `const tickets = [
  { id: 'T-102', priority: 2, title: 'Fix navbar wrap' },
  { id: 'T-101', priority: 1, title: 'Auth token expiry' },
  { id: 'T-103', priority: 3, title: 'Polish empty state' },
];

tickets.sort((a, b) => a.priority - b.priority);
for (const t of tickets) {
  console.log(\`[P\${t.priority}] \${t.id}: \${t.title}\`);
}`,
    },
  ],
  htmlcss: [
    {
      id: 'html-card',
      titleAr: 'بطاقة طالب جامعي عصرية',
      titleEn: 'Modern Student Card',
      code: `<style>
  .card {
    max-width: 340px;
    margin: 20px auto;
    padding: 20px;
    border-radius: 18px;
    background: linear-gradient(135deg, #0f172a, #1e293b);
    color: #f8fafc;
    border: 1px solid rgba(34, 211, 238, 0.35);
    box-shadow: 0 14px 30px rgba(15, 23, 42, 0.25);
  }
  .badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(34, 211, 238, 0.16);
    color: #22d3ee;
    font-size: 12px;
    font-weight: 700;
  }
  h2 { margin: 12px 0 6px; font-size: 20px; }
  p { margin: 0; color: #94a3b8; font-size: 14px; line-height: 1.6; }
</style>

<div class="card">
  <span class="badge">Tech University · Year 2</span>
  <h2>Hekayet Code Labs</h2>
  <p>Edit the HTML & CSS on the left to see instant updates right here.</p>
</div>`,
    },
    {
      id: 'html-grid',
      titleAr: 'شبكة CSS Grid سريعة',
      titleEn: 'Responsive CSS Grid',
      code: `<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
  }
  .tile {
    padding: 18px 12px;
    border-radius: 12px;
    text-align: center;
    font-weight: 700;
    color: #0f172a;
    background: #22d3ee;
  }
  .tile.alt { background: #a78bfa; color: #fff; }
</style>

<div class="grid">
  <div class="tile">Python</div>
  <div class="tile alt">JS</div>
  <div class="tile">SQL</div>
</div>`,
    },
  ],
  sql: [
    {
      id: 'sql-join',
      titleAr: 'ربط الطلاب بالأقسام (JOIN)',
      titleEn: 'Students & Departments JOIN',
      code: `-- قاعدة بيانات الجامعة التكنولوجية محملة تلقائياً
SELECT s.id, s.name, d.name AS department, s.year, s.gpa
FROM students s
JOIN departments d ON s.dept_id = d.id
ORDER BY s.gpa DESC;`,
    },
    {
      id: 'sql-agg',
      titleAr: 'متوسط المعدل لكل قسم (GROUP BY)',
      titleEn: 'Department GPA Summary',
      code: `SELECT d.name AS department,
       COUNT(s.id) AS total_students,
       ROUND(AVG(s.gpa), 2) AS avg_gpa
FROM departments d
LEFT JOIN students s ON s.dept_id = d.id
GROUP BY d.id, d.name
ORDER BY avg_gpa DESC;`,
    },
  ],
  cpp: [
    {
      id: 'cpp-hello',
      titleAr: 'قالب C++20 للمسابقات',
      titleEn: 'C++20 Fast I/O Starter',
      code: `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    cout << "Hello Hekayet Code!" << "\\n";
    return 0;
}`,
    },
  ],
  java: [
    {
      id: 'java-hello',
      titleAr: 'قالب Java 17 الرئيسي',
      titleEn: 'Java 17 Main Class',
      code: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello Hekayet Code!");
    }
}`,
    },
  ],
  csharp: [
    {
      id: 'cs-hello',
      titleAr: 'قالب C# (.NET) الأساسي',
      titleEn: 'C# Console Starter',
      code: `using System;

class Program {
    static void Main() {
        Console.WriteLine("Hello Hekayet Code!");
    }
}`,
    },
  ],
};

export function PlaygroundPage() {
  const { settings } = useApp();
  const isEn = settings.locale === 'en';
  const isDark = settings.theme === 'dark';

  const [selectedLang, setSelectedLang] = useState<PlaygroundLang>('python');
  const [codeByLang, setCodeByLang] = useState<Record<PlaygroundLang, string>>({
    python: TEMPLATES.python[0].code,
    javascript: TEMPLATES.javascript[0].code,
    htmlcss: TEMPLATES.htmlcss[0].code,
    sql: TEMPLATES.sql[0].code,
    cpp: TEMPLATES.cpp[0].code,
    java: TEMPLATES.java[0].code,
    csharp: TEMPLATES.csharp[0].code,
  });
  const [preloadUniDb, setPreloadUniDb] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunnerResult | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [collectedInputs, setCollectedInputs] = useState<string[]>([]);
  const [pyodideStatus, setPyodideStatus] = useState<PyodideLoadStatus>(pyodideRunner.getStatus());

  const [savedSnippets, setSavedSnippets] = useState<SavedSnippet[]>(() => loadSavedSnippets());
  const [snippetTitle, setSnippetTitle] = useState('');
  const [activeSnippetId, setActiveSnippetId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saveNotice, setSaveNotice] = useState(false);

  useEffect(() => {
    if (selectedLang !== 'python') return;
    const unsub = pyodideRunner.subscribe(setPyodideStatus);
    pyodideRunner.preload();
    return unsub;
  }, [selectedLang]);

  const currentCode = codeByLang[selectedLang];
  const langMeta = getLanguageMeta(selectedLang as LanguageId);
  const isSelectedLocked = isLanguageComingSoon(selectedLang);

  const updateCurrentCode = (next: string) => {
    setCodeByLang((prev) => ({ ...prev, [selectedLang]: next }));
  };

  const handleRun = useCallback(
    async (customStdin?: string[]) => {
      if (isRunning || isSelectedLocked) return;
      setIsRunning(true);
      setPendingPrompt(null);

      try {
        if (selectedLang === 'python') {
          const stdinLines = customStdin ?? [];
          if (!customStdin) setCollectedInputs([]);
          const res = await pyodideRunner.runCode(currentCode, {
            interactive: true,
            stdinLines,
          });
          setRunResult({
            passed: res.ok,
            ok: res.ok,
            stdout: res.stdout,
            stderr: res.stderr,
            friendlyError: res.friendlyError,
            timedOut: Boolean(res.timedOut),
            passedTests: res.ok ? 1 : 0,
            totalTests: 0,
            needsInputPrompt: res.needsInputPrompt,
          });
          if (res.needsInputPrompt !== undefined) {
            setPendingPrompt(res.needsInputPrompt);
          }
        } else {
          const runner = getRunnerForLanguage(selectedLang);
          const res = await runner.run(currentCode, [], undefined, 5000, {
            setupSql: selectedLang === 'sql' && preloadUniDb ? TECH_UNI_SETUP_SQL : undefined,
          });
          setRunResult(res);
        }
      } finally {
        setIsRunning(false);
      }
    },
    [currentCode, isRunning, isSelectedLocked, preloadUniDb, selectedLang],
  );

  const handleSubmitPromptInput = async (val: string) => {
    const nextInputs = [...collectedInputs, val];
    setCollectedInputs(nextInputs);
    await handleRun(nextInputs);
  };

  const handleReset = () => {
    const defaultTpl = TEMPLATES[selectedLang][0];
    updateCurrentCode(defaultTpl.code);
    setRunResult(null);
    setPendingPrompt(null);
    setCollectedInputs([]);
    setActiveSnippetId(null);
  };

  const handleSaveSnippet = (e: React.FormEvent) => {
    e.preventDefault();
    const title =
      snippetTitle.trim() ||
      `${isEn ? langMeta.nameEn : langMeta.nameAr} · ${new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
    const id = activeSnippetId || `snip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const next = saveSnippetItem({
      id,
      title,
      language: selectedLang,
      code: currentCode,
      updatedAt: new Date().toISOString(),
    });
    setSavedSnippets(next);
    setActiveSnippetId(id);
    setSnippetTitle('');
    setSaveNotice(true);
    setTimeout(() => setSaveNotice(false), 1800);
  };

  const handleLoadSnippet = (snip: SavedSnippet) => {
    const lang = PLAYGROUND_LANGS.includes(snip.language as PlaygroundLang)
      ? (snip.language as PlaygroundLang)
      : 'python';
    setSelectedLang(lang);
    setCodeByLang((prev) => ({ ...prev, [lang]: snip.code }));
    setActiveSnippetId(snip.id);
    setSnippetTitle(snip.title);
    setRunResult(null);
    setPendingPrompt(null);
  };

  const handleDeleteSnippet = (id: string) => {
    const next = deleteSnippetItem(id);
    setSavedSnippets(next);
    if (activeSnippetId === id) {
      setActiveSnippetId(null);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard denied
    }
  };

  const handleDownloadCode = () => {
    const blob = new Blob([currentCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hekayet_code_snippet.${FILE_EXT[selectedLang]}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleRun();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRun]);

  const templatesForLang = useMemo(() => TEMPLATES[selectedLang], [selectedLang]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="rounded-2xl p-6 hc-glass hc-gradient-border flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--hc-cyan)]">
            <Code2 className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Interactive Browser Sandbox' : 'معمل التجربة الحر داخل المتصفح'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
            {isEn ? 'Free Code Playground' : 'ملعب الكود الحر'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--hc-muted)] max-w-2xl">
            {isEn
              ? 'Write, run, and save snippets in Python, JavaScript, HTML/CSS, and SQLite right in your browser.'
              : 'جرّب أفكارك بحرية في بايثون وجافاسكريبت وHTML/CSS وSQL بدون قيود، واحفظ مقاطعك البرمجية على جهازك.'}
          </p>
        </div>

        {/* Language Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {PLAYGROUND_LANGS.map((lang) => {
            const meta = getLanguageMeta(lang);
            const active = selectedLang === lang;
            const locked = meta.status === 'coming_soon';
            return (
              <button
                key={lang}
                type="button"
                onClick={() => {
                  setSelectedLang(lang);
                  setRunResult(null);
                  setPendingPrompt(null);
                  setCollectedInputs([]);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[var(--hc-cyan)] bg-cyan-500/15 text-[var(--hc-text)]'
                    : 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                }`}
              >
                <span style={{ color: meta.color }}>
                  <LanguageIcon iconName={meta.icon} className="w-4 h-4" />
                </span>
                <span>{isEn ? meta.nameEn : meta.nameAr}</span>
                {locked && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                    <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                    {isEn ? 'Soon' : 'قريباً'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Editor & Actions */}
        <div className="lg:col-span-8 space-y-4">
          {/* Template + Action Bar */}
          <div className="rounded-2xl p-3.5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--hc-muted)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--hc-cyan)]" aria-hidden="true" />
                <span>{isEn ? 'Starters:' : 'قوالب جاهزة:'}</span>
              </span>
              {templatesForLang.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    updateCurrentCode(tpl.code);
                    setRunResult(null);
                    setPendingPrompt(null);
                    setActiveSnippetId(null);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-semibold text-[var(--hc-text)] hover:text-[var(--hc-cyan)] transition-colors"
                >
                  {isEn ? tpl.titleEn : tpl.titleAr}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)] transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? (isEn ? 'Copied' : 'تم النسخ') : isEn ? 'Copy' : 'نسخ'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isEn ? 'Download' : 'تحميل'}</span>
              </button>
            </div>
          </div>

          {selectedLang === 'sql' && (
            <div className="rounded-2xl px-4 py-3 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[var(--hc-text)]">
                <Database className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>
                  {isEn
                    ? 'Preload University Sample DB (tables: departments, students, grades)'
                    : 'تحميل قاعدة بيانات الجامعة التجريبية تلقائياً (الجداول: departments, students, grades)'}
                </span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={preloadUniDb}
                  onChange={(e) => setPreloadUniDb(e.target.checked)}
                  className="accent-cyan-500 w-4 h-4"
                />
                <span className="text-[var(--hc-cyan)]">
                  {preloadUniDb ? (isEn ? 'Enabled' : 'مفعّلة') : isEn ? 'Empty DB' : 'قاعدة فارغة'}
                </span>
              </label>
            </div>
          )}

          {isSelectedLocked && (
            <div className="rounded-2xl px-4 py-3 bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isEn ? SIRAJ_LOCKED_EXECUTION_MSG.en : SIRAJ_LOCKED_EXECUTION_MSG.ar}</span>
              </div>
              <NotifyTrackButton langId={selectedLang} size="sm" />
            </div>
          )}

          <CodeWorkspaceEditor
            language={selectedLang}
            code={currentCode}
            onChange={updateCurrentCode}
            onRun={() => void handleRun()}
            onReset={handleReset}
            isDark={isDark}
            locale={settings.locale}
            isRunning={isRunning}
            pyodideStatus={selectedLang === 'python' ? pyodideStatus : undefined}
            runResult={runResult}
            pendingPrompt={pendingPrompt}
            onSubmitPromptInput={handleSubmitPromptInput}
            runLabel={isEn ? 'Run Code' : 'تشغيل الكود'}
            minHeight="280px"
            fontSize={settings.editorFontSize}
            ligatures={settings.editorLigatures}
            problemTitle={`${selectedLang} Playground`}
          />
        </div>

        {/* Saved Snippets Sidebar */}
        <aside className="lg:col-span-4 rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[var(--hc-text)] flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[var(--hc-cyan)]" aria-hidden="true" />
              <span>{isEn ? 'Saved Snippets' : 'مقاطعي المحفوظة'}</span>
            </h2>
            {activeSnippetId && (
              <button
                type="button"
                onClick={() => {
                  setActiveSnippetId(null);
                  setSnippetTitle('');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--hc-cyan)] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'New' : 'جديد'}</span>
              </button>
            )}
          </div>

          <form onSubmit={handleSaveSnippet} className="space-y-2.5">
            <input
              type="text"
              value={snippetTitle}
              onChange={(e) => setSnippetTitle(e.target.value)}
              placeholder={isEn ? 'Snippet title (optional)...' : 'اسم المقطع البرمجي (اختياري)...'}
              className="w-full px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)] focus:outline-none focus:border-[var(--hc-cyan)]"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs hover:brightness-105"
            >
              {saveNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>
                {saveNotice
                  ? isEn
                    ? 'Saved!'
                    : 'تم الحفظ!'
                  : activeSnippetId
                  ? isEn
                    ? 'Update Snippet'
                    : 'تحديث المقطع'
                  : isEn
                  ? 'Save Locally'
                  : 'احفظ على جهازي'}
              </span>
            </button>
          </form>

          <div className="pt-2 border-t border-[var(--hc-border)] space-y-2 max-h-80 overflow-y-auto">
            {savedSnippets.length === 0 ? (
              <p className="text-xs text-[var(--hc-muted)] py-4 text-center">
                {isEn
                  ? 'No saved snippets yet. Write code and save it here anytime.'
                  : 'لا توجد مقاطع محفوظة بعد. اكتب أي كود واحفظه للرجوع إليه لاحقاً.'}
              </p>
            ) : (
              savedSnippets.map((snip) => {
                const meta = getLanguageMeta(snip.language);
                const isSelected = activeSnippetId === snip.id;
                return (
                  <div
                    key={snip.id}
                    className={`rounded-xl p-3 border transition-colors flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-[var(--hc-cyan)] bg-cyan-500/10'
                        : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/50 hover:border-[var(--hc-cyan)]/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSnippet(snip)}
                      className="min-w-0 flex-1 text-start space-y-0.5"
                    >
                      <p className="text-xs font-bold text-[var(--hc-text)] truncate">{snip.title}</p>
                      <p className="text-[11px] text-[var(--hc-muted)] flex items-center gap-1.5">
                        <span style={{ color: meta.color }}>
                          <LanguageIcon iconName={meta.icon} className="w-3 h-3" />
                        </span>
                        <span>{isEn ? meta.nameEn : meta.nameAr}</span>
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteSnippet(snip.id)}
                      aria-label={isEn ? 'Delete snippet' : 'حذف المقطع'}
                      className="p-1.5 rounded-lg text-[var(--hc-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
