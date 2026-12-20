import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Mail, RefreshCw, Send, Sparkles, XCircle } from 'lucide-react';
import {
  fetchAgentboxdStatus,
  generateSupportDraft,
  listAgentboxdDrafts,
  listAgentboxdInboxes,
  recordAgentboxdAuditLog,
  saveAgentboxdDraft,
  sendAgentboxdEmail,
  updateAgentboxdDraftStatus,
  type AgentboxdDraftDoc,
  type AgentboxdInboxSummary,
  type AgentboxdStatusResponse,
} from '../../lib/agentboxdService';

interface AgentboxdPanelProps {
  adminUid: string;
  isEn: boolean;
}

export function AgentboxdPanel({ adminUid, isEn }: AgentboxdPanelProps) {
  const [status, setStatus] = useState<AgentboxdStatusResponse | null>(null);
  const [inboxes, setInboxes] = useState<AgentboxdInboxSummary[]>([]);
  const [drafts, setDrafts] = useState<AgentboxdDraftDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [studentMessage, setStudentMessage] = useState('');
  const [selectedInboxId, setSelectedInboxId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const s = await fetchAgentboxdStatus();
      setStatus(s);
      if (s.configured) {
        try {
          const inboxRows = await listAgentboxdInboxes();
          setInboxes(inboxRows);
          if (!selectedInboxId && inboxRows[0]?.id) {
            setSelectedInboxId(inboxRows[0].id);
          }
        } catch {
          setInboxes([]);
        }
      }
      const savedDrafts = await listAgentboxdDrafts(15);
      setDrafts(savedDrafts);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load Agentboxd status.');
    } finally {
      setLoading(false);
    }
  }, [selectedInboxId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleGenerateSupportDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentMessage.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const generated = await generateSupportDraft({
        subject: subject.trim() || (isEn ? 'Student Support' : 'دعم الطلاب'),
        studentMessage: studentMessage.trim(),
        locale: isEn ? 'en' : 'ar',
      });
      const recipients = recipient.trim() ? [recipient.trim()] : [];
      const saved = await saveAgentboxdDraft({
        authorUid: adminUid,
        recipientEmails: recipients,
        subject: generated.subject,
        bodyText: generated.draftText,
        category: generated.category,
        requiresApproval: generated.requiresApproval,
        inboxId: selectedInboxId || undefined,
      });
      await recordAgentboxdAuditLog({
        actorUid: adminUid,
        action: 'support.draft_saved',
        status: 'ok',
        approvalRequired: generated.requiresApproval,
        resourceId: saved.id,
      });
      setDrafts((prev) => [saved, ...prev]);
      setStudentMessage('');
      setFeedback(
        isEn
          ? 'Support draft generated and saved for review.'
          : 'تم توليد مسودة الدعم وحفظها للمراجعة.',
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to generate draft.');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveAndSend = async (draft: AgentboxdDraftDoc, sendNow: boolean) => {
    setBusy(true);
    setFeedback(null);
    try {
      const reason = isEn ? 'Approved in Admin Panel' : 'تمت الموافقة من لوحة الإدارة';
      await updateAgentboxdDraftStatus({
        draftId: draft.id,
        approvalStatus: 'approved',
        reviewerUid: adminUid,
        approvalReason: reason,
      });
      if (sendNow && selectedInboxId && draft.recipientEmails.length > 0) {
        await sendAgentboxdEmail({
          inboxId: draft.inboxId || selectedInboxId,
          to: draft.recipientEmails,
          subject: draft.subject,
          text: draft.bodyText,
          category: draft.category,
          humanApproved: true,
          approvalReason: reason,
        });
        await updateAgentboxdDraftStatus({
          draftId: draft.id,
          approvalStatus: 'sent',
          reviewerUid: adminUid,
        });
      }
      await recordAgentboxdAuditLog({
        actorUid: adminUid,
        action: sendNow ? 'draft.approved_and_sent' : 'draft.approved',
        status: 'ok',
        approvalRequired: draft.requiresApproval,
        resourceId: draft.id,
      });
      await loadData();
      setFeedback(
        sendNow
          ? isEn
            ? 'Draft approved and sent via Agentboxd.'
            : 'تم اعتماد المسودة وإرسالها عبر Agentboxd.'
          : isEn
            ? 'Draft approved.'
            : 'تم اعتماد المسودة.',
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (draft: AgentboxdDraftDoc) => {
    setBusy(true);
    setFeedback(null);
    try {
      await updateAgentboxdDraftStatus({
        draftId: draft.id,
        approvalStatus: 'rejected',
        reviewerUid: adminUid,
        approvalReason: isEn ? 'Rejected by admin' : 'مرفوضة من الإدارة',
      });
      await recordAgentboxdAuditLog({
        actorUid: adminUid,
        action: 'draft.rejected',
        status: 'ok',
        approvalRequired: draft.requiresApproval,
        resourceId: draft.id,
      });
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Reject failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
            <Mail className="w-4 h-4 text-[var(--hc-cyan)]" />
            <span>
              {isEn ? 'Agentboxd AI Email Queue' : 'بريد الوكلاء الذكي (Agentboxd)'}
            </span>
          </h2>
          <p className="text-xs text-[var(--hc-muted)] mt-0.5">
            {isEn
              ? 'Generate support drafts with Gemini and approve sensitive messages before sending.'
              : 'إنشاء مسودات دعم الطلاب عبر Gemini ومراجعتها قبل الإرسال الرسمي.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] min-h-[38px]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isEn ? 'Refresh' : 'تحديث'}</span>
        </button>
      </div>

      {status && !status.configured && (
        <div className="rounded-xl p-3.5 bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200">
          {isEn
            ? 'AGENTBOXD_API_KEY is not configured on the server yet. Draft generation works with GEMINI_API_KEY, and live sending activates once credentials are added.'
            : 'مفتاح AGENTBOXD_API_KEY غير مضبوط على الخادم بعد. يمكنك تجهيز المسودات بمجرد ضبط GEMINI_API_KEY، وسيعمل الإرسال الفعلي بعد إضافة بيانات Agentboxd.'}
        </div>
      )}

      {inboxes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[var(--hc-muted)]">
            {isEn ? 'Active Inbox:' : 'صندوق البريد:'}
          </span>
          <select
            value={selectedInboxId}
            onChange={(e) => setSelectedInboxId(e.target.value)}
            aria-label="Agentboxd inbox"
            className="px-3 py-1.5 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)] font-mono text-xs text-[var(--hc-text)]"
          >
            {inboxes.map((ib, idx) => {
              const id = ib.id || `inbox-${idx}`;
              const label = ib.email || ib.address || ib.display_name || id;
              return (
                <option key={id} value={id}>
                  {label}
                </option>
              );
            })}
          </select>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl px-3.5 py-2.5 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-semibold text-[var(--hc-text)]">
          {feedback}
        </div>
      )}

      <form onSubmit={(e) => void handleGenerateSupportDraft(e)} className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="email"
            dir="ltr"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder={isEn ? 'Student email (optional)' : 'بريد الطالب (اختياري)'}
            className="px-3.5 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)] min-h-[40px]"
          />
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={isEn ? 'Email subject' : 'عنوان الرسالة'}
            className="px-3.5 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)] min-h-[40px]"
          />
        </div>
        <textarea
          rows={3}
          value={studentMessage}
          onChange={(e) => setStudentMessage(e.target.value)}
          placeholder={
            isEn
              ? 'Paste incoming student question to draft a reply...'
              : 'الصق رسالة الطالب هنا لتوليد مسودة رد ذكية...'
          }
          className="w-full px-3.5 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
        />
        <button
          type="submit"
          disabled={busy || !studentMessage.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg text-xs font-extrabold disabled:opacity-50 min-h-[40px]"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isEn ? 'Generate Support Draft' : 'توليد مسودة رد'}</span>
        </button>
      </form>

      {drafts.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-[var(--hc-border)]">
          {drafts.map((draft) => (
            <div
              key={draft.id}
              className="rounded-xl p-3.5 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-xs text-[var(--hc-text)]">{draft.subject}</div>
                <span className="text-[11px] font-bold uppercase text-[var(--hc-cyan)]">
                  {draft.category} · {draft.approvalStatus}
                </span>
              </div>
              <p className="text-xs text-[var(--hc-muted)] whitespace-pre-wrap line-clamp-4">
                {draft.bodyText}
              </p>
              {draft.approvalStatus === 'draft' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApproveAndSend(draft, false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Approve' : 'موافقة'}</span>
                  </button>
                  {status?.configured && selectedInboxId && draft.recipientEmails.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleApproveAndSend(draft, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--hc-cyan)]/15 border border-[var(--hc-cyan)]/35 text-[var(--hc-cyan)] text-xs font-bold"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Approve & Send' : 'اعتماد وإرسال'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReject(draft)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Reject' : 'رفض'}</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
