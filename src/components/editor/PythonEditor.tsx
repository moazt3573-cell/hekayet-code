import { useEffect, useRef, useState } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLineGutter, highlightActiveLine } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { indentOnInput, bracketMatching, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import { oneDark } from '@codemirror/theme-one-dark';
import { Play, RotateCcw, ChevronDown, ChevronUp, Terminal, Send, Loader2, AlertTriangle } from 'lucide-react';
import { PyodideLoadStatus, PythonRunResult } from '../../lib/pyodideRunner';

interface PythonEditorProps {
  code: string;
  onChange: (nextCode: string) => void;
  onRun: () => void;
  onReset: () => void;
  isDark: boolean;
  isRunning: boolean;
  pyodideStatus: PyodideLoadStatus;
  runResult: PythonRunResult | null;
  pendingPrompt: string | null;
  onSubmitPromptInput: (value: string) => void;
  runLabel?: string;
  minHeight?: string;
  readOnly?: boolean;
}

const lightThemeExtension = EditorView.theme(
  {
    '&': {
      backgroundColor: '#F8FAFF',
      color: '#0F172A',
      fontSize: '14px',
      fontFamily: "'JetBrains Mono', monospace",
    },
    '.cm-content': {
      caretColor: '#0891B2',
      padding: '12px 0',
    },
    '.cm-gutters': {
      backgroundColor: '#EFF3FC',
      color: '#64748B',
      borderRight: '1px solid rgba(15, 23, 42, 0.08)',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(8, 145, 178, 0.06)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(8, 145, 178, 0.12)',
    },
  },
  { dark: false },
);

const darkCustomExtension = EditorView.theme(
  {
    '&': {
      backgroundColor: '#090E1D',
      fontSize: '14px',
      fontFamily: "'JetBrains Mono', monospace",
    },
    '.cm-content': {
      padding: '12px 0',
    },
    '.cm-gutters': {
      backgroundColor: '#0D1429',
      borderRight: '1px solid rgba(232, 236, 255, 0.08)',
    },
  },
  { dark: true },
);

export function PythonEditor({
  code,
  onChange,
  onRun,
  onReset,
  isDark,
  isRunning,
  pyodideStatus,
  runResult,
  pendingPrompt,
  onSubmitPromptInput,
  runLabel,
  minHeight = '190px',
  readOnly = false,
}: PythonEditorProps) {
  const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
  const effectiveRunLabel = runLabel ?? (isEn ? 'Run & Test' : 'شغّل واختبر');
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompartment = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [showTraceback, setShowTraceback] = useState(false);
  const [promptInputValue, setPromptInputValue] = useState('');

  useEffect(() => {
    if (!hostRef.current) return;

    const state = EditorState.create({
      doc: code,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        indentOnInput(),
        bracketMatching(),
        python(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        EditorView.lineWrapping,
        EditorState.tabSize.of(4),
        EditorState.readOnly.of(readOnly),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        themeCompartment.current.of(isDark ? [oneDark, darkCustomExtension] : [lightThemeExtension]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  // Sync external code changes (e.g. reset or switching challenges)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== code) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: code },
      });
    }
  }, [code]);

  // Sync theme dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.current.reconfigure(
        isDark ? [oneDark, darkCustomExtension] : [lightThemeExtension],
      ),
    });
  }, [isDark]);

  // Collapse traceback on new run result
  useEffect(() => {
    setShowTraceback(false);
  }, [runResult]);

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = promptInputValue;
    setPromptInputValue('');
    onSubmitPromptInput(val);
  };

  return (
    <div className="flex flex-col rounded-2xl overflow-hidden border border-[var(--hc-border)] bg-[var(--hc-surface)] shadow-lg">
      {/* Editor Toolbar */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[var(--hc-border)] bg-[var(--hc-surface-2)]/70">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--hc-muted)]">
          <span dir="ltr" className="font-mono font-semibold text-[var(--hc-text)]">
            main.py
          </span>
          <span aria-hidden="true">·</span>
          <span>Python 3</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onReset}
            disabled={isRunning}
            aria-label={isEn ? 'Reset code' : 'إعادة الكود الأصلي'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface)] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isEn ? 'Reset' : 'إعادة'}</span>
          </button>

          <button
            type="button"
            onClick={onRun}
            disabled={isRunning}
            aria-label={effectiveRunLabel}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs font-bold hc-gradient-bg hover:brightness-110 active:scale-[0.98] transition-all shadow-sm disabled:opacity-60 whitespace-nowrap"
          >
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            )}
            <span>{isRunning ? (isEn ? 'Running...' : 'جاري التشغيل...') : effectiveRunLabel}</span>
          </button>
        </div>
      </div>

      {/* Pyodide lazy-load friendly progress banner */}
      {pyodideStatus.loading && (
        <div className="px-4 py-2.5 bg-cyan-500/10 border-b border-cyan-500/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[var(--hc-text)]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--hc-cyan)] shrink-0" aria-hidden="true" />
            <span>
              {isEn ? `Loading Python runtime (${pyodideStatus.percent}%)...` : pyodideStatus.stage}
            </span>
          </div>
          <div className="w-24 h-1.5 rounded-full bg-slate-700/30 overflow-hidden shrink-0">
            <div
              className="h-full hc-gradient-bg transition-all duration-300"
              style={{ width: `${pyodideStatus.percent}%` }}
            />
          </div>
        </div>
      )}

      {/* CodeMirror 6 Mount (Always LTR) */}
      <div
        dir="ltr"
        ref={hostRef}
        className="w-full text-left overflow-auto"
        style={{ minHeight, maxHeight: '340px' }}
        aria-label={isEn ? 'Python code editor' : 'محرر كود بايثون'}
      />

      {/* Output Console */}
      <div className="border-t border-[var(--hc-border)] bg-[var(--hc-bg)]/85">
        <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--hc-border)]/70">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--hc-muted)]">
            <Terminal className="w-3.5 h-3.5 text-[var(--hc-cyan)]" aria-hidden="true" />
            <span>{isEn ? 'Output Console' : 'شاشة المخرجات (Console)'}</span>
          </div>
          {runResult?.timedOut && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? '5s timeout' : 'مهلة 5 ثوانٍ'}</span>
            </span>
          )}
        </div>

        <div className="p-3.5 space-y-3 max-h-56 overflow-y-auto">
          {!runResult && pendingPrompt === null && (
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn
                ? `Click "${effectiveRunLabel}" to run your code and see the output here.`
                : `اضغط «${effectiveRunLabel}» لتشغيل الكود ورؤية النتيجة هنا.`}
            </p>
          )}

          {runResult?.stdout && (
            <pre
              dir="ltr"
              className="font-mono text-xs sm:text-sm leading-relaxed text-[var(--hc-text)] whitespace-pre-wrap break-words text-left"
            >
              {runResult.stdout}
            </pre>
          )}

          {runResult && runResult.ok && !runResult.stdout && pendingPrompt === null && (
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn
                ? 'Executed successfully with no printed output.'
                : 'تم التنفيذ بنجاح بدون مخرجات مطبوعة.'}
            </p>
          )}

          {/* Inline interactive input() prompt */}
          {pendingPrompt !== null && (
            <form onSubmit={handlePromptSubmit} dir="ltr" className="flex items-center gap-2 pt-1">
              <span className="font-mono text-xs text-[var(--hc-cyan)] shrink-0">
                {pendingPrompt || 'input>'}
              </span>
              <input
                type="text"
                autoFocus
                value={promptInputValue}
                onChange={(e) => setPromptInputValue(e.target.value)}
                placeholder={isEn ? 'Type input and press Enter...' : 'اكتب الإدخال واضغط Enter...'}
                aria-label={isEn ? 'Interactive program input' : 'إدخال تفاعلي للبرنامج'}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-cyan)]/50 font-mono text-xs text-[var(--hc-text)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label={isEn ? 'Send input' : 'إرسال الإدخال'}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg hc-gradient-bg text-xs font-bold hover:brightness-110 whitespace-nowrap"
              >
                <Send className="w-3 h-3" aria-hidden="true" />
                <span>{isEn ? 'Send' : 'إدخال'}</span>
              </button>
            </form>
          )}

          {/* Friendly Error + Expandable Original Traceback */}
          {runResult?.friendlyError && (
            <div className="rounded-xl p-3 bg-rose-500/10 border border-rose-500/25 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-rose-700 dark:text-rose-400">
                    {isEn && runResult.friendlyError.titleEn
                      ? runResult.friendlyError.titleEn
                      : runResult.friendlyError.titleAr}
                  </p>
                  <p className="text-xs text-[var(--hc-text)] mt-1 leading-relaxed">
                    {isEn && runResult.friendlyError.explanationEn
                      ? runResult.friendlyError.explanationEn
                      : runResult.friendlyError.explanationAr}
                  </p>
                </div>
              </div>

              {runResult.friendlyError.rawTraceback && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowTraceback((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--hc-muted)] hover:text-[var(--hc-text)] transition-colors"
                  >
                    {showTraceback ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isEn ? 'Hide raw traceback' : 'إخفاء التقرير الإنجليزي الأصلي'}</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isEn ? 'Show raw traceback' : 'عرض التقرير الإنجليزي الأصلي (Traceback)'}</span>
                      </>
                    )}
                  </button>
                  {showTraceback && (
                    <pre
                      dir="ltr"
                      className="mt-2 p-2.5 rounded-lg bg-slate-950 font-mono text-[11px] text-rose-300 overflow-x-auto text-left whitespace-pre-wrap"
                    >
                      {runResult.friendlyError.rawTraceback}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
