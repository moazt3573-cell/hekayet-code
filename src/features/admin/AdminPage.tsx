import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Database,
  RefreshCw,
  Shield,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  listTeacherRequestsAdmin,
  reviewTeacherRequestAdmin,
  seedDemoClassAdmin,
  setManualUserRoleAdmin,
} from '../../lib/teacherService';
import { TeacherRequestDoc, UserRole } from '../../types/academic';
import { AgentboxdPanel } from './AgentboxdPanel';

export function AdminPage() {
  const { user, isAdmin, settings, refreshRole } = useApp();
  const isEn = settings.locale === 'en';

  const [requests, setRequests] = useState<TeacherRequestDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [manualUid, setManualUid] = useState('');
  const [manualRole, setManualRole] = useState<UserRole>('teacher');
  const [seeding, setSeeding] = useState(false);

  const loadRequests = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const rows = await listTeacherRequestsAdmin();
      setRequests(rows);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  if (!user || !isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Shield className="w-10 h-10 text-rose-500 mx-auto" />
        <h1 className="text-2xl font-black text-[var(--hc-text)]">
          {isEn ? 'Admin Access Required' : 'هذه الصفحة للمسؤولين (Admins) فقط'}
        </h1>
        <p className="text-sm text-[var(--hc-muted)]">
          {isEn
            ? 'Only authorized administrator accounts listed in /admins can review teacher requests.'
            : 'الوصول مقتصر على حسابات الإدارة المعتمدة في مجموعة admins.'}
        </p>
        <Link
          to="/dashboard"
          className="inline-flex px-5 py-2.5 rounded-xl hc-gradient-bg font-bold text-xs sm:text-sm"
        >
          {isEn ? 'Back to Dashboard' : 'العودة للوحة الرئيسية'}
        </Link>
      </div>
    );
  }

  const handleDecision = async (req: TeacherRequestDoc, decision: 'approved' | 'rejected') => {
    setBusyUid(req.uid);
    setStatusMsg(null);
    try {
      await reviewTeacherRequestAdmin({
        targetUid: req.uid,
        decision,
        reviewerUid: user.uid,
        reviewNote:
          decision === 'approved'
            ? isEn
              ? 'Approved by admin'
              : 'تمت الموافقة من الإدارة'
            : isEn
              ? 'Rejected by admin'
              : 'مرفوض من الإدارة',
      });
      await loadRequests();
      setStatusMsg(
        isEn
          ? `Updated ${req.fullName} to ${decision}.`
          : `تم تحديث طلب ${req.fullName} إلى ${decision === 'approved' ? 'مقبول' : 'مرفوض'}.`,
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error updating request');
    } finally {
      setBusyUid(null);
    }
  };

  const handleManualRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualUid.trim()) return;
    setBusyUid('__manual__');
    try {
      await setManualUserRoleAdmin(manualUid.trim(), manualRole, user.uid);
      if (manualUid.trim() === user.uid) await refreshRole();
      setStatusMsg(
        isEn
          ? `Role "${manualRole}" assigned to ${manualUid.trim()}.`
          : `تم تعيين صلاحية "${manualRole}" للمستخدم ${manualUid.trim()}.`,
      );
      setManualUid('');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to set role');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSeedDemo = async () => {
    if (seeding) return;
    setSeeding(true);
    setStatusMsg(null);
    try {
      const cls = await seedDemoClassAdmin(user.uid, user.displayName || 'Admin Instructor');
      setStatusMsg(
        isEn
          ? `Demo class "${cls.name}" (Code: ${cls.joinCode}) seeded cleanly!`
          : `تم إنشاء الفصل التجريبي "${cls.name}" بنجاح (كود الانضمام: ${cls.joinCode})!`,
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed seeding demo class');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="rounded-2xl p-6 hc-glass hc-gradient-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--hc-cyan)]">
            <Shield className="w-4 h-4" />
            <span>{isEn ? 'Platform Governance & RBAC' : 'إدارة الصلاحيات وطلبات التدريس'}</span>
          </div>
          <h1 className="text-2xl font-black text-[var(--hc-text)]">
            {isEn ? 'Admin Console' : 'لوحة الإدارة'}
          </h1>
          <p className="text-xs text-[var(--hc-muted)]">
            {isEn
              ? 'Note: Role enforcement uses Firestore /roles/{uid} writable only by admins. For Firebase Custom Auth Claims via Cloud Functions, Firebase Blaze plan is required.'
              : 'ملاحظة: الصلاحيات محمية عبر قواعد /roles/{uid} القابلة للكتابة من الإدارة فقط (استخدام Cloud Functions Custom Claims يتطلب ترقية Firebase لخطة Blaze).'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSeedDemo()}
          disabled={seeding}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs shrink-0 min-h-[44px] disabled:opacity-60"
        >
          <Database className="w-4 h-4" />
          <span>
            {seeding
              ? isEn
                ? 'Seeding...'
                : 'جاري الإنشاء...'
              : isEn
                ? 'Seed Demo Class (Admin)'
                : 'إنشاء فصل تجريبي (Admin)'}
          </span>
        </button>
      </section>

      {statusMsg && (
        <div className="rounded-xl p-3.5 bg-cyan-500/12 border border-cyan-500/30 text-xs font-bold text-[var(--hc-text)] flex items-center justify-between gap-3">
          <span>{statusMsg}</span>
          <Link to="/teach" className="text-[var(--hc-cyan)] underline shrink-0">
            {isEn ? 'Open Instructor Dashboard →' : 'لوحة الدكاترة ←'}
          </Link>
        </div>
      )}

      {/* Teacher Requests Queue */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-[var(--hc-text)] flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[var(--hc-cyan)]" />
            <span>
              {isEn ? 'Teacher Access Requests' : 'طلبات الدكاترة والمعيدين'} ({requests.length})
            </span>
          </h2>
          <button
            type="button"
            onClick={() => void loadRequests()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isEn ? 'Refresh' : 'تحديث'}</span>
          </button>
        </div>

        {loading ? (
          <div className="h-32 rounded-xl bg-[var(--hc-surface-2)] animate-pulse" />
        ) : requests.length === 0 ? (
          <p className="text-xs text-[var(--hc-muted)] py-6 text-center">
            {isEn ? 'No teacher requests submitted yet.' : 'لا توجد طلبات تدريس حالياً.'}
          </p>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => (
              <div
                key={req.uid}
                className="rounded-xl p-4 bg-[var(--hc-surface-2)]/60 border border-[var(--hc-border)] flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-[var(--hc-text)]">{req.fullName}</span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                        req.status === 'approved'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : req.status === 'rejected'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--hc-muted)]">
                    {req.university} · {req.faculty} ·{' '}
                    <span dir="ltr" className="font-mono">
                      {req.workEmail}
                    </span>
                  </p>
                  {req.note && <p className="text-xs text-[var(--hc-text)]">{req.note}</p>}
                  <p dir="ltr" className="text-[10px] font-mono text-[var(--hc-muted)]">
                    UID: {req.uid}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyUid === req.uid || req.status === 'approved'}
                    onClick={() => void handleDecision(req, 'approved')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold disabled:opacity-45 min-h-[40px]"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isEn ? 'Approve Teacher' : 'موافقة كدكتور/معيد'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyUid === req.uid || req.status === 'rejected'}
                    onClick={() => void handleDecision(req, 'rejected')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-extrabold disabled:opacity-45 min-h-[40px]"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>{isEn ? 'Reject' : 'رفض'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Direct Role Assignment */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
        <h2 className="text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--hc-cyan)]" />
          <span>{isEn ? 'Assign Role by User UID' : 'تعيين صلاحية يدوي عبر UID'}</span>
        </h2>
        <form onSubmit={(e) => void handleManualRole(e)} className="flex flex-wrap gap-3">
          <input
            type="text"
            dir="ltr"
            value={manualUid}
            onChange={(e) => setManualUid(e.target.value)}
            placeholder="Firebase User UID"
            className="flex-1 min-w-[220px] px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] font-mono text-xs text-[var(--hc-text)] text-left min-h-[44px]"
          />
          <select
            value={manualRole}
            onChange={(e) => setManualRole(e.target.value as UserRole)}
            aria-label="Role"
            className="px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] min-h-[44px]"
          >
            <option value="student">student</option>
            <option value="teacher">teacher</option>
            <option value="admin">admin</option>
          </select>
          <button
            type="submit"
            disabled={busyUid === '__manual__'}
            className="px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs min-h-[44px]"
          >
            {isEn ? 'Update Role' : 'حفظ الصلاحية'}
          </button>
        </form>
      </section>

      <AgentboxdPanel adminUid={user.uid} isEn={isEn} />
    </div>
  );
}
