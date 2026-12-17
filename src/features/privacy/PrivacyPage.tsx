import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, EyeOff, Lock, ShieldCheck, Trash2, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function PrivacyPage() {
  const { user, settings, deleteAccountAndData, setAuthModalOpen } = useApp();
  const isEn = settings.locale === 'en';
  const navigate = useNavigate();

  const [stepOneConfirmed, setStepOneConfirmed] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const expectedPhrase = isEn ? 'DELETE MY ACCOUNT' : 'حذف حسابي';

  const handleDelete = async () => {
    if (confirmPhrase.trim() !== expectedPhrase) {
      setErrorMsg(
        isEn
          ? `Please type "${expectedPhrase}" exactly to confirm.`
          : `من فضلك اكتب "${expectedPhrase}" بالضبط للتأكيد.`,
      );
      return;
    }
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteAccountAndData();
      navigate('/');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Could not delete account right now. Please sign in again recently and retry.'
          : 'تعذر حذف الحساب حالياً. قد يتطلب Firebase إعادة تسجيل الدخول مؤخراً ثم المحاولة.',
      );
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--hc-cyan)]">
          <ShieldCheck className="w-4 h-4" />
          <span>{isEn ? 'Privacy & Data Rights' : 'الخصوصية وحقوق بياناتك'}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
          {isEn ? 'Transparent Privacy at Hekayet Code' : 'سياسة الخصوصية الواضحة في حكاية كود'}
        </h1>
        <p className="text-sm text-[var(--hc-muted)]">
          {isEn
            ? 'Plain-language summary of what stays private, what is shared with your consent, and how to delete everything.'
            : 'شرح بسيط ومباشر لما يظل خاصاً بك، وما تشاركه بموافقتك فقط، وكيف تحذف بياناتك بالكامل في أي وقت.'}
        </p>
      </div>

      {/* What is private */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
        <h2 className="text-base font-black text-[var(--hc-text)] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[var(--hc-cyan)]" />
          <span>{isEn ? 'Strictly Private Data' : 'بيانات خاصة لا يراها أحد غيرك'}</span>
        </h2>
        <ul className="space-y-2 text-xs sm:text-sm text-[var(--hc-muted)] list-disc list-inside leading-relaxed">
          <li>
            {isEn
              ? 'Your email address and personal settings are never published.'
              : 'بريدك الإلكتروني وإعداداتك الشخصية لا تظهر أبداً لأي مستخدم آخر.'}
          </li>
          <li>
            {isEn
              ? 'Your optional University Student Code is stored privately on your profile (validated by format only, not verified against an official university registry).'
              : 'كود الطالب الجامعي الاختياري محفوظ في ملفك الخاص فقط (ويتم التحقق من صيغته فقط ولا يتم مطابقته مع قوائم رسمية).'}
          </li>
          <li>
            {isEn
              ? 'Your Mistake Notebook entries (code snippets and full error tracebacks) stay strictly private to your account.'
              : 'تفاصيل دفتر أخطائك (مقاطع الكود وتقارير الأخطاء) تبقى خاصة بحسابك فقط.'}
          </li>
        </ul>
      </section>

      {/* Leaderboard & Classes */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
        <h2 className="text-base font-black text-[var(--hc-text)] flex items-center gap-2">
          <Users className="w-4 h-4 text-[var(--hc-violet)]" />
          <span>{isEn ? 'Opt-In Sharing & University Sections' : 'المشاركة بموافقتك والشعب الجامعية'}</span>
        </h2>
        <ul className="space-y-2 text-xs sm:text-sm text-[var(--hc-muted)] list-disc list-inside leading-relaxed">
          <li>
            {isEn
              ? 'Leaderboard visibility is opt-in: your display name, XP, and university appear only when you enable the toggle in Settings or Onboarding.'
              : 'لوحة الصدارة اختيارية: لا يظهر اسمك أو جامعتك أو نقاطك إلا إذا فعّلت خيار الظهور من الإعدادات.'}
          </li>
          <li>
            {isEn
              ? 'University Classes require explicit consent before joining. When enrolled, the class instructor sees your progress, assignment submissions, and an anonymized count summary of top error types. You can leave any class at any time to revoke instructor access immediately.'
              : 'الانضمام لأي شعبة جامعية يتطلب موافقتك الصريحة. بعد الانضمام يرى دكتور المادة تقدمك وتسليماتك وملخصاً رقمياً لأنواع الأخطاء المتكررة، ويمكنك مغادرة الشعبة في أي لحظة لإيقاف وصول الدكتور فوراً.'}
          </li>
          <li>
            {isEn
              ? 'Exam Mode tab-switch counts are a light organizational deterrent only and are never treated as definitive proof of misconduct.'
              : 'عداد تبديل التبويبات في وضع الاختبار هو مؤشر تنظيمي بسيط فقط ولا يُعد دليلاً قاطعاً بمفرده.'}
          </li>
        </ul>
      </section>

      {/* AI & Local Execution */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-2">
        <h2 className="text-base font-black text-[var(--hc-text)] flex items-center gap-2">
          <EyeOff className="w-4 h-4 text-emerald-500" />
          <span>{isEn ? 'In-Browser Code Execution & Ask Siraj' : 'تشغيل الكود محلياً وميزة اسأل سراج'}</span>
        </h2>
        <p className="text-xs sm:text-sm text-[var(--hc-muted)] leading-relaxed">
          {isEn
            ? 'Python, JavaScript, HTML/CSS, and SQLite run locally inside your browser sandbox. Only when you explicitly click "Ask Siraj" is your question and current code snippet sent to the server AI tutor.'
            : 'أكواد Python وJavaScript وHTML/CSS وSQLite تعمل محلياً داخل متصفحك. فقط عندما تضغط بنفسك على «اسأل سراج» يتم إرسال سؤالك ومقطع الكود للرد عليه.'}
        </p>
      </section>

      {/* Delete Account & All Data */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-rose-500/35 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-black text-rose-600 dark:text-rose-400">
              {isEn ? 'Delete My Account & All Data' : 'حذف حسابي وجميع بياناتي نهائياً'}
            </h2>
            <p className="text-xs text-[var(--hc-muted)] mt-1">
              {isEn
                ? 'Permanently removes your profile, leaderboard entry, Mistake Notebook, class enrollments, assignment submissions, local caches, and authentication account.'
                : 'يحذف بشكل نهائي ملفك الشخصي، ملف الصدارة، دفتر أخطائك، عضويتك في الشعب، تسليمات الواجبات، البيانات المحلية، وحساب الدخول نفسه.'}
            </p>
          </div>
        </div>

        {!user ? (
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-cyan)]"
          >
            {isEn ? 'Sign in to manage account deletion' : 'سجّل الدخول أولاً لإدارة حذف الحساب'}
          </button>
        ) : !stepOneConfirmed ? (
          <button
            type="button"
            onClick={() => setStepOneConfirmed(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25 text-xs font-extrabold"
          >
            <Trash2 className="w-4 h-4" />
            <span>{isEn ? 'Start Account Deletion' : 'بدء إجراءات حذف الحساب نهائياً'}</span>
          </button>
        ) : (
          <div className="rounded-xl p-4 bg-rose-500/10 border border-rose-500/30 space-y-3">
            <p className="text-xs font-bold text-[var(--hc-text)]">
              {isEn
                ? `Type "${expectedPhrase}" below to permanently delete everything:`
                : `اكتب "${expectedPhrase}" بالأسفل للتأكيد النهائي:`}
            </p>
            <input
              type="text"
              value={confirmPhrase}
              onChange={(e) => setConfirmPhrase(e.target.value)}
              placeholder={expectedPhrase}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface)] border border-rose-500/40 text-xs font-bold text-[var(--hc-text)]"
            />
            {errorMsg && <p className="text-xs font-bold text-rose-500">{errorMsg}</p>}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting
                  ? isEn
                    ? 'Deleting...'
                    : 'جاري الحذف النهائي...'
                  : isEn
                  ? 'Confirm Permanent Delete'
                  : 'تأكيد الحذف النهائي'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStepOneConfirmed(false);
                  setConfirmPhrase('');
                  setErrorMsg(null);
                }}
                className="px-4 py-2 rounded-xl bg-[var(--hc-surface)] text-xs font-bold text-[var(--hc-text)]"
              >
                {isEn ? 'Cancel' : 'إلغاء'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
