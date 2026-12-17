import { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  FileCode2,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { DEFAULT_TRD_SNIPPETS } from '../../data/icpc/templates';
import { loadTrdDoc, saveTrdDoc } from '../../lib/icpcService';
import { IcpcLang, IcpcTrdSnippet } from '../../types/icpcAcademy';

interface IcpcTrdBuilderViewProps {
  userUid?: string;
  isEn: boolean;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadPrintableTrdHtml(teamTitle: string, snippets: IcpcTrdSnippet[]) {
  const sections = snippets
    .map(
      (s, i) => `
      <section class="snippet">
        <div class="head">
          <strong>${i + 1}. ${escapeHtml(s.title)}</strong>
          <span>${escapeHtml(s.category)} · ${escapeHtml(s.language.toUpperCase())} · ${escapeHtml(s.complexity)}</span>
        </div>
        ${s.notes ? `<p class="notes">${escapeHtml(s.notes)}</p>` : ''}
        <pre>${escapeHtml(s.code)}</pre>
      </section>`,
    )
    .join('\n');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(teamTitle)} — TRD</title>
  <style>
    @page { size: A4; margin: 12mm; }
    body { font-family: system-ui, -apple-system, sans-serif; font-size: 9pt; color: #111827; margin: 0; }
    header { border-bottom: 2px solid #0891b2; padding-bottom: 6px; margin-bottom: 10px; display: flex; justify-content: space-between; }
    .grid { column-count: 2; column-gap: 14px; }
    .snippet { break-inside: avoid; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; margin-bottom: 8px; }
    .head { display: flex; justify-content: space-between; font-size: 8.5pt; margin-bottom: 3px; gap: 6px; }
    .notes { margin: 0 0 4px; color: #475569; font-size: 8pt; }
    pre { margin: 0; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 7.5pt; line-height: 1.3; white-space: pre-wrap; background: #f8fafc; padding: 5px; border-radius: 4px; }
  </style>
</head>
<body>
  <header>
    <div><strong>${escapeHtml(teamTitle)}</strong> — Team Reference Document</div>
    <div>Hekayet Code ICPC Academy</div>
  </header>
  <div class="grid">${sections}</div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'icpc-team-reference-trd.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function IcpcTrdBuilderView({ userUid, isEn }: IcpcTrdBuilderViewProps) {
  const [teamTitle, setTeamTitle] = useState('Hekayet Code Team Reference');
  const [snippets, setSnippets] = useState<IcpcTrdSnippet[]>(DEFAULT_TRD_SNIPPETS);
  const [savedNotice, setSavedNotice] = useState(false);

  // Add snippet draft
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState('Algorithms');
  const [draftLang, setDraftLang] = useState<IcpcLang>('cpp');
  const [draftComplexity, setDraftComplexity] = useState('O(N log N)');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftCode, setDraftCode] = useState('');

  useEffect(() => {
    void loadTrdDoc(userUid).then((doc) => {
      setTeamTitle(doc.teamTitle);
      setSnippets(doc.snippets);
    });
  }, [userUid]);

  const handleSave = async () => {
    await saveTrdDoc(userUid, teamTitle, snippets);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleAddSnippet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftCode.trim()) return;
    const item: IcpcTrdSnippet = {
      id: `trd_${Date.now().toString(36)}`,
      category: draftCategory.trim() || 'General',
      title: draftTitle.trim(),
      language: draftLang,
      complexity: draftComplexity.trim() || 'O(1)',
      notes: draftNotes.trim(),
      code: draftCode,
    };
    const next = [...snippets, item];
    setSnippets(next);
    setDraftTitle('');
    setDraftNotes('');
    setDraftCode('');
    await saveTrdDoc(userUid, teamTitle, next);
  };

  const handleRemove = async (id: string) => {
    const next = snippets.filter((s) => s.id !== id);
    setSnippets(next);
    await saveTrdDoc(userUid, teamTitle, next);
  };

  const handleResetDefaults = async () => {
    setSnippets(DEFAULT_TRD_SNIPPETS);
    await saveTrdDoc(userUid, teamTitle, DEFAULT_TRD_SNIPPETS);
  };

  return (
    <div className="space-y-5">
      {/* Official ICPC Printed TRD Rules Disclaimer */}
      <div className="rounded-2xl p-4 bg-amber-500/10 border border-amber-500/35 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs">
          <h2 className="text-sm font-black text-[var(--hc-text)]">
            {isEn ? 'Team Reference Document (TRD) Rules & Builder' : 'باني ملف المرجع المطبوع للفريق (TRD)'}
          </h2>
          <p className="font-bold text-amber-700 dark:text-amber-300">
            {isEn
              ? 'Official ICPC Contest Rule: Teams may bring up to 3 identical printed copies of a Team Reference Document (max 25 single-sided pages, A4/Letter, font ≥ 8pt, bound/stapled, no electronic devices or USB drives allowed inside).'
              : 'قاعدة المسابقات الرسمية (ICPC / ECPC): يُسمح لكل فريق بإحضار حتى 3 نسخ ورقية مطبوعة متطابقة (بحد أقصى 25 صفحة وجه واحد A4، خط مقروء >= 8pt ومجلدة/مدبسة)، ويُمنع تماماً إدخال أي وسائط إلكترونية.'}
          </p>
        </div>
      </div>

      {/* Header Controls */}
      <div className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex-1 min-w-[220px]">
          <label className="text-[11px] font-bold text-[var(--hc-muted)] block mb-1">
            {isEn ? 'Document / Team Header Title' : 'اسم الفريق على الغلاف'}
          </label>
          <input
            type="text"
            value={teamTitle}
            onChange={(e) => setTeamTitle(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-extrabold text-[var(--hc-text)] hover:border-[var(--hc-cyan)]"
          >
            {savedNotice ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Save className="w-4 h-4 text-[var(--hc-cyan)]" />}
            <span>{savedNotice ? (isEn ? 'Saved ✓' : 'تم الحفظ ✓') : isEn ? 'Save Library' : 'حفظ المكتبة'}</span>
          </button>

          <button
            type="button"
            onClick={() => downloadPrintableTrdHtml(teamTitle, snippets)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--hc-cyan)] text-xs font-extrabold text-[var(--hc-cyan)]"
          >
            <Download className="w-4 h-4" />
            <span>{isEn ? 'Export Printable HTML' : 'تصدير HTML للطباعة'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
          >
            <Printer className="w-4 h-4" />
            <span>{isEn ? 'Print / Save PDF' : 'طباعة / حفظ PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleResetDefaults()}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] text-[11px] font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isEn ? 'Reset Defaults' : 'استعادة الافتراضي'}</span>
          </button>
        </div>
      </div>

      {/* Add Custom Snippet Form */}
      <form
        onSubmit={handleAddSnippet}
        className="rounded-2xl p-4 sm:p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3 print:hidden"
      >
        <h3 className="text-xs sm:text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
          <Plus className="w-4 h-4 text-[var(--hc-cyan)]" />
          <span>{isEn ? 'Add Custom Template / Snippet' : 'إضافة قالب خوارزمي جديد لملف الـ TRD'}</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            type="text"
            required
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder={isEn ? 'Algorithm title (e.g. Segment Tree)' : 'اسم القالب (مثلاً: Segment Tree)'}
            className="sm:col-span-2 px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
          />
          <input
            type="text"
            value={draftCategory}
            onChange={(e) => setDraftCategory(e.target.value)}
            placeholder={isEn ? 'Category' : 'التصنيف'}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
          />
          <div className="flex gap-1.5">
            <select
              value={draftLang}
              onChange={(e) => setDraftLang(e.target.value as IcpcLang)}
              className="px-2.5 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-mono"
            >
              <option value="cpp">C++</option>
              <option value="java">Java</option>
              <option value="python">Python</option>
            </select>
            <input
              type="text"
              value={draftComplexity}
              onChange={(e) => setDraftComplexity(e.target.value)}
              placeholder="O(N log N)"
              className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-mono"
            />
          </div>
        </div>

        <input
          type="text"
          value={draftNotes}
          onChange={(e) => setDraftNotes(e.target.value)}
          placeholder={isEn ? 'Short reminder notes (indexing, overflow traps...)' : 'ملاحظات قصيرة (مثل 1-indexed أو انتبه للـ Overflow)...'}
          className="w-full px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
        />

        <textarea
          dir="ltr"
          rows={5}
          required
          value={draftCode}
          onChange={(e) => setDraftCode(e.target.value)}
          placeholder="// Paste tested clean snippet code here..."
          className="w-full p-3 rounded-xl bg-slate-950 text-cyan-200 border border-[var(--hc-border)] font-mono text-xs text-left"
        />

        <button type="submit" className="px-5 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs">
          {isEn ? 'Add Snippet to TRD' : 'إضافة للمرجع'}
        </button>
      </form>

      {/* Printable Preview Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--hc-cyan)]" />
            <span>
              {teamTitle} ({snippets.length} {isEn ? 'snippets' : 'قالب'})
            </span>
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 print:grid-cols-2">
          {snippets.map((snp, idx) => (
            <div
              key={snp.id}
              className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-2 break-inside-avoid"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--hc-cyan)]">
                    <span>#{idx + 1}</span>
                    <span>·</span>
                    <span>{snp.category}</span>
                    <span>·</span>
                    <span className="uppercase">{snp.language}</span>
                    <span>·</span>
                    <span>{snp.complexity}</span>
                  </div>
                  <h4 className="text-xs sm:text-sm font-black text-[var(--hc-text)] mt-0.5 flex items-center gap-1.5">
                    <FileCode2 className="w-3.5 h-3.5 text-[var(--hc-cyan)] shrink-0" />
                    <span>{snp.title}</span>
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemove(snp.id)}
                  className="p-1.5 rounded-lg text-[var(--hc-muted)] hover:text-rose-500 print:hidden"
                  aria-label="Remove snippet"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              {snp.notes && <p className="text-[11px] text-[var(--hc-muted)]">{snp.notes}</p>}
              <pre
                dir="ltr"
                className="p-3 rounded-xl bg-slate-950 text-cyan-200 font-mono text-[11px] overflow-x-auto text-left leading-snug"
              >
                {snp.code}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
