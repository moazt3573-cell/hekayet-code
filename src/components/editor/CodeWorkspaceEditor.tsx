import { useCallback, useEffect, useRef, useState } from 'react';
import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import {
  bracketMatching,
  defaultHighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { sql } from '@codemirror/lang-sql';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  DownloadCloud,
  Eye,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Table2,
  Terminal,
  WrapText,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { requestSirajFeedback, ResearchClientError } from '../../lib/researchService';
import { isLanguageComingSoon, SIRAJ_LOCKED_EXECUTION_MSG } from '../../lib/curriculumLoader';
import { pyodideRunner, PyodideLoadStatus } from '../../lib/pyodideRunner';
import { RunnerResult } from '../../lib/runners/types';
import { EditorMode } from '../../types/curriculum';
import { LanguageId } from '../../types/user';
import { CharacterAvatar } from '../brand/CharacterAvatar';
import { MobileSymbolsBar } from './MobileSymbolsBar';

interface CodeWorkspaceEditorProps {
  language: LanguageId;
  editorMode?: EditorMode;
  code: string;
  onChange: (nextCode: string) => void;
  onRun: () => void;
  onReset: () => void;
  isDark: boolean;
  locale?: 'ar' | 'en';
  isRunning: boolean;
  pyodideStatus?: PyodideLoadStatus;
  runResult: RunnerResult | null;
  pendingPrompt?: string | null;
  onSubmitPromptInput?: (value: string) => void;
  runLabel?: string;
  minHeight?: string;
  readOnly?: boolean;
  fontSize?: 13 | 14 | 16;
  ligatures?: boolean;
  softWrap?: boolean;
  onToggleSoftWrap?: () => void;
  onFontSizeChange?: (size: 13 | 14 | 16) => void;
  disableCopyPaste?: boolean;
  lowDataMode?: boolean;
  runtimeConfirmed?: boolean;
  onConfirmRuntimeLoad?: () => void;
  showMobileSymbols?: boolean;
  executionLocked?: boolean;
  problemTitle?: string;
  onRetryPythonLoad?: () => void;
  onRequestSignIn?: () => void;
}

function getLangExtension(mode: EditorMode) {
  switch (mode) {
    case 'javascript':
      return javascript({ jsx: false });
    case 'html':
      return html();
    case 'css':
      return css();
    case 'sql':
      return sql();
    case 'cpp':
      return cpp();
    case 'java':
    case 'csharp':
      return java();
    case 'python':
    default:
      return python();
  }
}

function getFileLabel(langId: LanguageId, mode: EditorMode): { file: string; label: string } {
  if (langId === 'javascript' || mode === 'javascript') {
    return { file: 'app.js', label: 'JavaScript (ES2022)' };
  }
  if (langId === 'htmlcss' || mode === 'html' || mode === 'css') {
    return { file: 'index.html', label: 'HTML5 + CSS3' };
  }
  if (langId === 'sql' || mode === 'sql') {
    return { file: 'query.sql', label: 'SQLite WASM' };
  }
  if (langId === 'cpp' || mode === 'cpp') {
    return { file: 'main.cpp', label: 'C++20' };
  }
  if (langId === 'java' || mode === 'java') {
    return { file: 'Main.java', label: 'Java 17' };
  }
  if (langId === 'csharp' || mode === 'csharp') {
    return { file: 'Program.cs', label: 'C# (.NET)' };
  }
  return { file: 'main.py', label: 'Python 3' };
}

function buildThemeExtension(isDark: boolean, fontSize: number, ligatures: boolean) {
  const fontSettings = EditorView.theme(
    {
      '&': {
        backgroundColor: isDark ? '#090E1D' : '#F8FAFF',
        color: isDark ? '#E8ECFF' : '#0F172A',
        fontSize: `${fontSize}px`,
        fontFamily: "'JetBrains Mono', monospace",
        fontVariantLigatures: ligatures ? 'normal' : 'none',
      },
      '.cm-content': {
        caretColor: isDark ? '#22D3EE' : '#0891B2',
        padding: '12px 0',
      },
      '.cm-gutters': {
        backgroundColor: isDark ? '#0D1429' : '#EFF3FC',
        color: '#64748B',
        borderRight: isDark
          ? '1px solid rgba(232, 236, 255, 0.08)'
          : '1px solid rgba(15, 23, 42, 0.08)',
      },
      '.cm-activeLine': {
        backgroundColor: isDark ? 'rgba(34, 211, 238, 0.05)' : 'rgba(8, 145, 178, 0.06)',
      },
    },
    { dark: isDark },
  );

  return isDark ? [oneDark, fontSettings] : [fontSettings];
}

export function CodeWorkspaceEditor({
  language,
  editorMode,
  code,
  onChange,
  onRun,
  onReset,
  isDark,
  locale,
  isRunning,
  pyodideStatus,
  runResult,
  pendingPrompt = null,
  onSubmitPromptInput,
  runLabel,
  minHeight = '190px',
  readOnly = false,
  fontSize = 14,
  ligatures = false,
  softWrap = true,
  onToggleSoftWrap,
  onFontSizeChange,
  disableCopyPaste = false,
  lowDataMode = false,
  runtimeConfirmed = true,
  onConfirmRuntimeLoad,
  showMobileSymbols = true,
  executionLocked,
  problemTitle,
  onRetryPythonLoad,
  onRequestSignIn,
}: CodeWorkspaceEditorProps) {
  const activeLocale =
    locale ??
    (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'ar');
  const isEn = activeLocale === 'en';
  const isExecutionLocked = executionLocked ?? isLanguageComingSoon(language);
  const sirajLockedText = isEn ? SIRAJ_LOCKED_EXECUTION_MSG.en : SIRAJ_LOCKED_EXECUTION_MSG.ar;
  const effectiveRunLabel = runLabel ?? (isEn ? 'Run & Test' : 'شغّل واختبر');
  const resolvedMode: EditorMode =
    editorMode ||
    (language === 'htmlcss'
      ? 'html'
      : language === 'javascript'
      ? 'javascript'
      : language === 'sql'
      ? 'sql'
      : language === 'cpp'
      ? 'cpp'
      : language === 'java'
      ? 'java'
      : language === 'csharp'
      ? 'csharp'
      : 'python');

  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const getEditorView = useCallback(() => viewRef.current, []);
  const themeCompartment = useRef(new Compartment());
  const langCompartment = useRef(new Compartment());
  const wrapCompartment = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [showTraceback, setShowTraceback] = useState(false);
  const [promptInputValue, setPromptInputValue] = useState('');
  const [localWrap, setLocalWrap] = useState(softWrap);
  const [localFontSize, setLocalFontSize] = useState<13 | 14 | 16>(fontSize);
  const [localRuntimeConfirmed, setLocalRuntimeConfirmed] = useState(runtimeConfirmed);
  const [isEditorFocused, setIsEditorFocused] = useState(false);

  const [fbUser, setFbUser] = useState<User | null>(() => auth?.currentUser ?? null);
  const [fbLoading, setFbLoading] = useState(false);
  const [fbAdvice, setFbAdvice] = useState<string | null>(null);
  const [fbComingSoon, setFbComingSoon] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbNeedsAuth, setFbNeedsAuth] = useState<'signed_out' | 'unverified' | null>(null);

  useEffect(() => {
    if (!auth) return;
    try {
      return onAuthStateChanged(auth, (u) => {
        setFbUser(u);
        if (u && u.emailVerified) {
          setFbNeedsAuth(null);
        }
      });
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    setFbAdvice(null);
    setFbError(null);
    setFbComingSoon(false);
    setFbNeedsAuth(null);
  }, [language, problemTitle]);

  const triggerSignIn = useCallback(() => {
    if (onRequestSignIn) {
      onRequestSignIn();
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('hc:open-auth'));
    }
  }, [onRequestSignIn]);

  const handleRequestAiFeedback = useCallback(async () => {
    if (isExecutionLocked || fbLoading) return;
    setFbError(null);
    setFbAdvice(null);
    setFbComingSoon(false);
    setFbNeedsAuth(null);

    if (!fbUser) {
      setFbNeedsAuth('signed_out');
      return;
    }
    if (!fbUser.emailVerified) {
      setFbNeedsAuth('unverified');
      return;
    }
    if (!code.trim()) {
      setFbError(
        isEn
          ? 'Write some code first so Prof. Siraj can review it.'
          : 'اكتب بعض الكود أولاً لكي يراجعه الأستاذ سراج.',
      );
      return;
    }

    setFbLoading(true);
    try {
      const resp = await requestSirajFeedback({
        problemTitle: problemTitle?.trim() || file,
        language,
        code,
      });
      if (resp.comingSoon || !resp.available) {
        setFbComingSoon(true);
        setFbAdvice(
          isEn
            ? resp.messageEn || 'Coming soon — AI feedback from Prof. Siraj will be available shortly.'
            : resp.messageAr || 'قريباً — التغذية الراجعة الذكية من الأستاذ سراج قيد التفعيل.',
        );
      } else if (resp.feedback) {
        setFbAdvice(resp.feedback);
      }
    } catch (err) {
      if (err instanceof ResearchClientError) {
        if (err.code === 'AUTH_REQUIRED') {
          setFbNeedsAuth('signed_out');
        } else if (err.code === 'EMAIL_NOT_VERIFIED') {
          setFbNeedsAuth('unverified');
        } else {
          setFbError(
            isEn
              ? err.messageEn || err.message
              : err.messageAr || err.message,
          );
        }
      } else {
        setFbError(
          isEn
            ? 'Could not reach Prof. Siraj AI feedback right now.'
            : 'تعذر الوصول إلى مراجعة الأستاذ سراج الآن. حاول مجدداً.',
        );
      }
    } finally {
      setFbLoading(false);
    }
  }, [isExecutionLocked, fbLoading, fbUser, code, isEn, problemTitle, language]);

  const effectiveWrap = onToggleSoftWrap ? softWrap : localWrap;
  const effectiveFontSize = onFontSizeChange ? fontSize : localFontSize;
  const effectiveRuntimeConfirmed = onConfirmRuntimeLoad ? runtimeConfirmed : localRuntimeConfirmed;

  useEffect(() => {
    setLocalFontSize(fontSize);
  }, [fontSize]);

  useEffect(() => {
    setLocalWrap(softWrap);
  }, [softWrap]);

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
        closeBrackets(),
        langCompartment.current.of(getLangExtension(resolvedMode)),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        wrapCompartment.current.of(effectiveWrap ? EditorView.lineWrapping : []),
        EditorState.tabSize.of(resolvedMode === 'python' ? 4 : 2),
        EditorState.readOnly.of(readOnly),
        EditorView.contentAttributes.of({
          autocorrect: 'off',
          autocapitalize: 'off',
          spellcheck: 'false',
        }),
        EditorView.domEventHandlers({
          focus: () => {
            setIsEditorFocused(true);
            return false;
          },
          blur: () => {
            setIsEditorFocused(false);
            return false;
          },
          copy: (event) => {
            if (disableCopyPaste) {
              event.preventDefault();
              return true;
            }
            return false;
          },
          paste: (event) => {
            if (disableCopyPaste) {
              event.preventDefault();
              return true;
            }
            return false;
          },
          cut: (event) => {
            if (disableCopyPaste) {
              event.preventDefault();
              return true;
            }
            return false;
          },
        }),
        keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
        themeCompartment.current.of(buildThemeExtension(isDark, effectiveFontSize, ligatures)),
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
  }, [readOnly, disableCopyPaste]);

  // Sync external code changes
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

  // Sync theme / fontSize / ligatures dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.current.reconfigure(
        buildThemeExtension(isDark, effectiveFontSize, ligatures),
      ),
    });
  }, [isDark, effectiveFontSize, ligatures]);

  // Sync line wrapping dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: wrapCompartment.current.reconfigure(effectiveWrap ? EditorView.lineWrapping : []),
    });
  }, [effectiveWrap]);

  // Sync language extension dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartment.current.reconfigure(getLangExtension(resolvedMode)),
    });
  }, [resolvedMode]);

  useEffect(() => {
    setShowTraceback(false);
  }, [runResult]);

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitPromptInput) return;
    const val = promptInputValue;
    setPromptInputValue('');
    onSubmitPromptInput(val);
  };

  const { file, label } = getFileLabel(language, resolvedMode);
  const isHtmlPreview = language === 'htmlcss';

  const needsLowDataRuntimeConfirm =
    lowDataMode &&
    !effectiveRuntimeConfirmed &&
    ((language === 'python' && !pyodideStatus?.ready) || language === 'sql');

  const runtimeDownloadNote =
    language === 'python'
      ? isEn
        ? 'Low-Data Mode: Python WASM engine (~11 MB) is paused until you approve loading & caching it.'
        : 'وضع توفير البيانات: تحميل محرك Python (~11 MB) متوقف حتى توافق على تنزيله وتخزينه مؤقتاً.'
      : isEn
      ? 'Low-Data Mode: SQLite WASM engine (~1.6 MB) is paused until you approve loading & caching it.'
      : 'وضع توفير البيانات: تحميل محرك SQLite (~1.6 MB) متوقف حتى توافق على تنزيله وتخزينه مؤقتاً.';

  const cycleFontSize = (delta: -1 | 1) => {
    const sizes: Array<13 | 14 | 16> = [13, 14, 16];
    const idx = sizes.indexOf(effectiveFontSize);
    const next = sizes[Math.max(0, Math.min(sizes.length - 1, idx + delta))];
    if (onFontSizeChange) onFontSizeChange(next);
    else setLocalFontSize(next);
  };

  return (
    <div className="flex flex-col rounded-2xl overflow-hidden border border-[var(--hc-border)] bg-[var(--hc-surface)] shadow-lg">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-[var(--hc-border)] bg-[var(--hc-surface-2)]/70">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--hc-muted)]">
          <span dir="ltr" className="font-mono font-semibold text-[var(--hc-text)]">
            {file}
          </span>
          <span aria-hidden="true">·</span>
          <span className="hidden sm:inline">{label}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => cycleFontSize(-1)}
            disabled={effectiveFontSize === 13}
            aria-label={isEn ? 'Decrease font size' : 'تصغير الخط'}
            className="min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 px-2 py-1 rounded-lg text-[11px] font-mono font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface)] disabled:opacity-40"
          >
            A-
          </button>
          <button
            type="button"
            onClick={() => cycleFontSize(1)}
            disabled={effectiveFontSize === 16}
            aria-label={isEn ? 'Increase font size' : 'تكبير الخط'}
            className="min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 px-2 py-1 rounded-lg text-[11px] font-mono font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface)] disabled:opacity-40"
          >
            A+
          </button>
          <button
            type="button"
            onClick={() => {
              if (onToggleSoftWrap) onToggleSoftWrap();
              else setLocalWrap((v) => !v);
            }}
            aria-pressed={effectiveWrap}
            aria-label={isEn ? 'Toggle word wrap' : 'التفاف الأسطر'}
            title={isEn ? 'Word wrap' : 'التفاف الأسطر'}
            className={`min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-lg transition-colors ${
              effectiveWrap
                ? 'text-[var(--hc-cyan)] bg-cyan-500/12'
                : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onReset}
            disabled={isRunning}
            aria-label={isEn ? 'Reset code' : 'إعادة الكود الأصلي'}
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface)] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{isEn ? 'Reset' : 'إعادة'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (isExecutionLocked) return;
              if (needsLowDataRuntimeConfirm) {
                if (onConfirmRuntimeLoad) onConfirmRuntimeLoad();
                else setLocalRuntimeConfirmed(true);
              }
              onRun();
            }}
            disabled={isRunning || isExecutionLocked}
            title={isExecutionLocked ? sirajLockedText : undefined}
            aria-label={isExecutionLocked ? (isEn ? 'Coming Soon' : 'قريباً') : effectiveRunLabel}
            className="inline-flex items-center gap-2 min-h-[38px] sm:min-h-0 px-3.5 sm:px-4 py-1.5 rounded-xl text-xs font-bold hc-gradient-bg hover:brightness-110 active:scale-[0.98] transition-all shadow-sm disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            {isExecutionLocked ? (
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            ) : isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            )}
            <span>
              {isExecutionLocked
                ? isEn
                  ? 'Coming Soon'
                  : 'قريباً'
                : isRunning
                  ? isEn
                    ? 'Running...'
                    : 'جاري التشغيل...'
                  : effectiveRunLabel}
            </span>
          </button>
        </div>
      </div>

      {/* Friendly Siraj Banner for locked C++/Java/C# tracks */}
      {isExecutionLocked && (
        <div className="px-4 py-2.5 bg-amber-500/12 border-b border-amber-500/25 flex items-center gap-3">
          <CharacterAvatar who="teacher" mood="happy" size={32} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-amber-800 dark:text-amber-300 leading-relaxed">
              {sirajLockedText}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-[10px] font-extrabold text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0">
            <Lock className="w-3 h-3" aria-hidden="true" />
            {isEn ? 'Coming Soon' : 'قريباً'}
          </span>
        </div>
      )}

      {/* Low-Data runtime size warning */}
      {needsLowDataRuntimeConfirm && (
        <div className="px-4 py-2.5 bg-amber-500/12 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--hc-text)] font-medium">{runtimeDownloadNote}</span>
          <button
            type="button"
            onClick={() => {
              if (onConfirmRuntimeLoad) onConfirmRuntimeLoad();
              else setLocalRuntimeConfirmed(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold"
          >
            <DownloadCloud className="w-3.5 h-3.5" />
            <span>{isEn ? 'Load & Cache Runtime' : 'تحميل وتخزين المحرك'}</span>
          </button>
        </div>
      )}

      {/* Pyodide lazy-load banner & error retry (Python only) */}
      {language === 'python' && pyodideStatus?.loading && (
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

      {language === 'python' && !pyodideStatus?.loading && pyodideStatus?.error && (
        <div
          role="alert"
          className="px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/25 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 font-semibold min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="break-words">
              {isEn
                ? 'Python runtime could not finish loading. Check your connection and retry.'
                : pyodideStatus.error}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onRetryPythonLoad) onRetryPythonLoad();
              else pyodideRunner.retryLoad();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-800 dark:text-rose-200 text-xs font-extrabold transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isEn ? 'Retry' : 'إعادة المحاولة'}</span>
          </button>
        </div>
      )}

      {/* Editor + Live Preview Split (for HTML/CSS) */}
      <div className={isHtmlPreview ? 'grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[var(--hc-border)]' : ''}>
        <div
          dir="ltr"
          ref={hostRef}
          className="w-full text-left overflow-auto"
          style={{ minHeight, maxHeight: '340px' }}
          aria-label={`Code editor (${label})`}
        />

        {isHtmlPreview && (
          <div className="flex flex-col bg-white text-slate-900 min-h-[210px] max-h-[340px]">
            <div className="flex items-center justify-between px-3 py-1.5 bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-cyan-600" />
                <span>{isEn ? 'Live Preview' : 'المعاينة الحية (Live Preview)'}</span>
              </span>
              <span className="font-mono">sandbox</span>
            </div>
            <iframe
              title="HTML/CSS Live Preview"
              sandbox="allow-scripts"
              srcDoc={`<!doctype html><html><head><meta charset="utf-8" /><style>body{font-family:system-ui,sans-serif;padding:14px;margin:0;}</style></head><body>${code}</body></html>`}
              className="w-full flex-1 border-0 bg-white"
            />
          </div>
        )}
      </div>

      {/* Mobile Symbols Toolbar (sticky above on-screen keyboard on focus) */}
      {!readOnly && showMobileSymbols && (
        <MobileSymbolsBar
          getEditorView={getEditorView}
          language={language}
          editorMode={resolvedMode}
          visible={showMobileSymbols && (isEditorFocused || true)}
        />
      )}

      {/* Output Console / SQL Table */}
      <div className="border-t border-[var(--hc-border)] bg-[var(--hc-bg)]/85">
        <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--hc-border)]/70">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--hc-muted)]">
            {language === 'sql' ? (
              <Table2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Terminal className="w-3.5 h-3.5 text-[var(--hc-cyan)]" aria-hidden="true" />
            )}
            <span>
              {language === 'sql'
                ? isEn
                  ? 'SQL Query Result'
                  : 'نتيجة الاستعلام (SQL Result)'
                : isEn
                  ? 'Output Console'
                  : 'شاشة المخرجات (Console)'}
            </span>
          </div>
          {runResult?.timedOut && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? '5s timeout' : 'مهلة 5 ثوانٍ'}</span>
            </span>
          )}
        </div>

        <div className="p-3.5 space-y-3 max-h-60 overflow-y-auto">
          {!runResult && pendingPrompt === null && (
            <p className="text-xs text-[var(--hc-muted)]">
              {isExecutionLocked
                ? sirajLockedText
                : isEn
                  ? `Click "${effectiveRunLabel}" to run your code and view the output here.`
                  : `اضغط «${effectiveRunLabel}» لتشغيل الكود ورؤية النتيجة هنا.`}
            </p>
          )}

          {/* SQL Table Result */}
          {runResult?.sqlResult && runResult.sqlResult.columns.length > 0 && (
            <div dir="ltr" className="overflow-x-auto rounded-xl border border-[var(--hc-border)]">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead className="bg-[var(--hc-surface-2)] text-[var(--hc-cyan)]">
                  <tr>
                    {runResult.sqlResult.columns.map((col, idx) => (
                      <th key={idx} className="px-3 py-2 border-b border-[var(--hc-border)] font-bold">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {runResult.sqlResult.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="border-b border-[var(--hc-border)]/60 last:border-0">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-1.5 text-[var(--hc-text)]">
                          {cell === null ? <span className="text-[var(--hc-muted)] italic">NULL</span> : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Standard text stdout */}
          {runResult?.stdout && (!runResult.sqlResult || runResult.sqlResult.columns.length === 0) && (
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

          {/* Inline interactive stdin prompt */}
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

          {/* Error Display */}
          {runResult?.friendlyError && (
            <div className="rounded-xl p-3 bg-rose-500/10 border border-rose-500/25 space-y-2">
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
                        <span>{isEn ? 'Hide technical traceback' : 'إخفاء التقرير التقني'}</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isEn ? 'Show technical traceback' : 'عرض التفاصيل التقنية'}</span>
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

          {!runResult?.friendlyError && runResult?.stderr && (
            <div className="rounded-xl p-3 bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 font-medium">
              {runResult.stderr}
            </div>
          )}
        </div>
      </div>

      {/* Prof. Siraj AI Feedback Panel (advice only — never decides pass/fail) */}
      {!isExecutionLocked && !readOnly && (
        <div className="border-t border-[var(--hc-border)] bg-[var(--hc-surface-2)]/40 px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Sparkles className="w-3.5 h-3.5 text-violet-500 shrink-0" aria-hidden="true" />
              <span className="font-bold text-[var(--hc-text)]">
                {isEn ? 'Prof. Siraj AI Code Feedback' : 'تغذية راجعة ذكية من الأستاذ سراج'}
              </span>
              <span className="text-[11px] text-[var(--hc-muted)]">
                · {isEn ? 'Advice only' : 'نصيحة فقط'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleRequestAiFeedback()}
              disabled={fbLoading || !code.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-violet-500/15 text-violet-700 dark:text-violet-300 hover:bg-violet-500/25 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {fbLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {fbLoading
                  ? isEn
                    ? 'Reviewing...'
                    : 'سراج يراجع كودك...'
                  : fbComingSoon
                    ? isEn
                      ? 'Coming Soon'
                      : 'قريباً'
                    : isEn
                      ? 'Get AI Feedback'
                      : 'رأي سراج في الكود'}
              </span>
            </button>
          </div>

          {fbNeedsAuth && (
            <div className="rounded-xl p-3 bg-cyan-500/10 border border-cyan-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--hc-text)] font-semibold">
                {fbNeedsAuth === 'unverified'
                  ? isEn
                    ? 'Please verify your email address first to get AI feedback from Prof. Siraj.'
                    : 'يرجى تأكيد بريدك الإلكتروني أولاً للحصول على مراجعة الأستاذ سراج.'
                  : isEn
                    ? 'Sign in to get personalized AI feedback from Prof. Siraj on your code.'
                    : 'سجّل دخولك للحصول على رأي الأستاذ سراج الذكي في كودك.'}
              </span>
              {fbNeedsAuth === 'signed_out' && (
                <button
                  type="button"
                  onClick={triggerSignIn}
                  className="px-3 py-1.5 rounded-lg hc-gradient-bg font-extrabold text-xs shrink-0"
                >
                  {isEn ? 'Sign in' : 'تسجيل الدخول'}
                </button>
              )}
            </div>
          )}

          {fbError && (
            <div
              role="alert"
              className="rounded-xl p-3 bg-rose-500/10 border border-rose-500/25 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{fbError}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleRequestAiFeedback()}
                className="px-2.5 py-1 rounded-lg bg-rose-500/20 font-bold hover:bg-rose-500/30 shrink-0"
              >
                {isEn ? 'Retry' : 'حاول مجدداً'}
              </button>
            </div>
          )}

          {fbAdvice && (
            <div
              className={`rounded-xl p-3.5 border space-y-2 ${
                fbComingSoon
                  ? 'bg-amber-500/10 border-amber-500/25'
                  : 'bg-[var(--hc-surface)] border-violet-500/30'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <CharacterAvatar
                  who="teacher"
                  mood={fbComingSoon ? 'happy' : 'thinking'}
                  size={34}
                  className="shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[var(--hc-cyan)]">
                      {isEn ? 'Prof. Siraj' : 'الأستاذ سراج'}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        fbComingSoon
                          ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                          : 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                      }`}
                    >
                      {fbComingSoon
                        ? isEn
                          ? 'Coming Soon'
                          : 'قريباً'
                        : isEn
                          ? 'Advice only — does not affect grading'
                          : 'نصيحة إرشادية فقط — لا تغيّر نتيجة الاختبار'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-[var(--hc-text)] leading-relaxed whitespace-pre-line">
                    {fbAdvice}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
