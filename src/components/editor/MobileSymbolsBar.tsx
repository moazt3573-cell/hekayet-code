import { useEffect, useState } from 'react';
import { EditorView } from '@codemirror/view';
import { indentLess, indentMore, redo, undo } from '@codemirror/commands';
import { CornerDownRight, IndentDecrease, IndentIncrease, Redo2, Undo2 } from 'lucide-react';
import { EditorMode } from '../../types/curriculum';
import { LanguageId } from '../../types/user';

interface MobileSymbolsBarProps {
  getEditorView: () => EditorView | null;
  language: LanguageId;
  editorMode?: EditorMode;
  visible?: boolean;
}

function getSymbolsForLanguage(lang: LanguageId, mode?: EditorMode): string[] {
  if (lang === 'htmlcss' || mode === 'html' || mode === 'css') {
    return ['<', '>', '/', '=', '"', "'", '{', '}', ':', ';', '#', '.', '-', '(', ')'];
  }
  if (lang === 'sql' || mode === 'sql') {
    return ['*', '=', ',', ';', '(', ')', "'", '<', '>', '%', '_', '.', '+'];
  }
  if (lang === 'javascript' || lang === 'cpp' || lang === 'java' || lang === 'csharp') {
    return ['{', '}', '(', ')', '[', ']', ';', '=', '=>', '"', "'", ':', '.', '+', '-', '*', '/', '<', '>'];
  }
  // Python default
  return [':', '#', '_', '(', ')', '[', ']', '{', '}', '"', "'", '=', '+', '-', '*', '/', '\\', '<', '>', ',', '.'];
}

export function MobileSymbolsBar({
  getEditorView,
  language,
  editorMode,
  visible = true,
}: MobileSymbolsBarProps) {
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateOffset = () => {
      const diff = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKeyboardOffset(diff > 80 ? diff : 0);
    };
    updateOffset();
    vv.addEventListener('resize', updateOffset);
    vv.addEventListener('scroll', updateOffset);
    return () => {
      vv.removeEventListener('resize', updateOffset);
      vv.removeEventListener('scroll', updateOffset);
    };
  }, []);

  if (!visible) return null;

  const symbols = getSymbolsForLanguage(language, editorMode);

  const insertToken = (token: string) => {
    const view = getEditorView();
    if (!view) return;
    const { from, to } = view.state.selection.main;
    view.dispatch({
      changes: { from, to, insert: token },
      selection: { anchor: from + token.length },
    });
    view.focus();
  };

  const runCmd = (fn: (view: EditorView) => boolean) => {
    const view = getEditorView();
    if (!view) return;
    fn(view);
    view.focus();
  };

  return (
    <div
      dir="ltr"
      style={
        keyboardOffset > 0
          ? { position: 'fixed', left: 0, right: 0, bottom: `${keyboardOffset}px`, zIndex: 55 }
          : undefined
      }
      className="lg:hidden flex items-center gap-1.5 px-2.5 py-2 bg-[var(--hc-surface-2)] border-t border-[var(--hc-border)] overflow-x-auto select-none shadow-lg"
      role="toolbar"
      aria-label="Mobile coding symbols toolbar"
    >
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          insertToken('    ');
        }}
        title="Tab (4 spaces)"
        className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-mono font-bold text-[var(--hc-cyan)] inline-flex items-center justify-center gap-1 shrink-0 active:scale-95"
      >
        <CornerDownRight className="w-3.5 h-3.5" />
        <span>Tab</span>
      </button>

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          runCmd(indentMore);
        }}
        title="Indent"
        aria-label="Indent"
        className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[var(--hc-text)] inline-flex items-center justify-center shrink-0 active:scale-95"
      >
        <IndentIncrease className="w-4 h-4" />
      </button>

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          runCmd(indentLess);
        }}
        title="Outdent"
        aria-label="Outdent"
        className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[var(--hc-text)] inline-flex items-center justify-center shrink-0 active:scale-95"
      >
        <IndentDecrease className="w-4 h-4" />
      </button>

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          runCmd(undo);
        }}
        title="Undo"
        aria-label="Undo"
        className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[var(--hc-muted)] inline-flex items-center justify-center shrink-0 active:scale-95"
      >
        <Undo2 className="w-4 h-4" />
      </button>

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          runCmd(redo);
        }}
        title="Redo"
        aria-label="Redo"
        className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[var(--hc-muted)] inline-flex items-center justify-center shrink-0 active:scale-95"
      >
        <Redo2 className="w-4 h-4" />
      </button>

      <div className="w-px h-6 bg-[var(--hc-border)] mx-0.5 shrink-0" />

      {symbols.map((sym) => (
        <button
          key={sym}
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            insertToken(sym);
          }}
          className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] font-mono text-sm font-bold text-[var(--hc-text)] hover:border-[var(--hc-cyan)] inline-flex items-center justify-center shrink-0 active:scale-95"
        >
          {sym}
        </button>
      ))}
    </div>
  );
}
