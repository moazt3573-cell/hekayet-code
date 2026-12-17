import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, GraduationCap, Send, ShieldCheck, XCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EGYPTIAN_TECH_UNIVERSITIES } from '../../config/universities';
import { getMyTeacherRequest, submitTeacherRequest } from '../../lib/teacherService';
import { TeacherRequestDoc } from '../../types/academic';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';

export function TeacherApplyPage() {
  const { user, userRole, progress, settings, setAuthModalOpen } = useApp();
  const isEn = settings.locale === 'en';

  const [existing, setExisting] = useState<TeacherRequestDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [fullName, setFullName] = useState(progress?.displayName || user?.displayName || '');
  const [university, setUniversity] = useState(
    progress?.universityName || EGYPTIAN_TECH_UNIVERSITIES[0]?.nameAr || '',
  );
  const [faculty, setFaculty] = useState(progress?.faculty || '');
  const [workEmail, setWorkEmail] = useState(user?.email || '');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (progress?.displayName && !fullName) setFullName(progress.displayName);
    if (user?.email && !workEmail) setWorkEmail(user.email);
  }, [progress?.displayName, user?.email, fullName, workEmail]);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    getMyTeacherRequest(user.uid)
      .then(setExisting)
      .finally(() => setLoading(false));
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      setAuthModalOpen(true);
      return;
    }
    if (!fullName.trim() || !university.trim() || !faculty.trim() || !workEmail.trim()) {
      setErrorMsg(isEn ? 'Please fill in all required fields.' : 'يرجى استكمال كافة الحقول المطلوبة.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const saved = await submitTeacherRequest({
        uid: user.uid,
        fullName,
        university,
        faculty,
        workEmail,
        note,
      });
      setExisting(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error submitting request');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14 text-center space-y-4">
        <CharacterAvatar who="teacher" mood="happy" size={72} className="mx-auto" />
        <h1 className="text-2xl font-black text-[var(--hc-text)]">
          {isEn ? 'Instructor & TA Access' : 'بوابة الدكاترة والمعيدين'}
        </h1>
        <p className="text-sm text-[var(--hc-muted)]">
          {isEn
            ? 'Please sign in with a verified email first to submit your instructor verification request.'
            : 'سجّل دخولك أولاً ببريد إلكتروني مفعّل لتقديم طلب تفعيل حساب دكتور أو معيد.'}
        </p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-6 py-3 rounded-xl hc-gradient-bg font-extrabold text-sm"
        >
          {isEn ? 'Sign In' : 'تسجيل الدخول'}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <section className="rounded-2xl p-6 hc-glass hc-gradient-border flex items-center gap-4">
        <CharacterAvatar who="teacher" mood="proud" size={56} />
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--hc-cyan)]">
            <GraduationCap className="w-4 h-4" />
            <span>{isEn ? 'University Faculty Onboarding' : 'طلب صلاحية دكتور / معيد'}</span>
          </div>
          <h1 className="text-2xl font-black text-[var(--hc-text)]">
            {isEn ? 'I am a Professor / Teaching Assistant' : 'أنا دكتور / معيد'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--hc-muted)]">
            {isEn
              ? 'Instructors can create classes, invite students via QR code, build assignments, run Exam Mode, and inspect anonymized/consented analytics.'
              : 'صلاحية التدريس تتيح لك إنشاء الفصول ودعوة الطلاب بالكود والـ QR وبناء الواجبات والامتحانات ومتابعة التقدم بموافقة الطلاب.'}
          </p>
        </div>
      </section>

      {userRole === 'teacher' || userRole === 'admin' ? (
        <div className="rounded-2xl p-6 bg-emerald-500/12 border border-emerald-500/35 space-y-3">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-extrabold">
            <ShieldCheck className="w-5 h-5" />
            <span>
              {isEn
                ? `Instructor access is already active (${userRole})!`
                : `حسابك مفعّل بصلاحية التدريس (${userRole})!`}
            </span>
          </div>
          <Link
            to="/teach"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs sm:text-sm"
          >
            {isEn ? 'Open Instructor Dashboard' : 'افتح لوحة الدكاترة والمعيدين'}
          </Link>
        </div>
      ) : loading ? (
        <div className="h-44 rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] animate-pulse" />
      ) : existing ? (
        <div className="rounded-2xl p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
          <div className="flex items-center gap-2.5">
            {existing.status === 'pending' && (
              <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            )}
            {existing.status === 'approved' && (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            )}
            {existing.status === 'rejected' && (
              <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            )}
            <h2 className="text-lg font-black text-[var(--hc-text)]">
              {existing.status === 'pending'
                ? isEn
                  ? 'Request Pending Admin Review'
                  : 'طلبك قيد المراجعة من الإدارة'
                : existing.status === 'approved'
                  ? isEn
                    ? 'Request Approved — Refresh Page'
                    : 'تمت الموافقة على طلبك — أعد تحميل الصفحة'
                  : isEn
                    ? 'Request Not Approved'
                    : 'لم تتم الموافقة على الطلب'}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[var(--hc-surface-2)]/60 p-4 rounded-xl">
            <p>
              <span className="text-[var(--hc-muted)]">{isEn ? 'Name: ' : 'الاسم: '}</span>
              <strong className="text-[var(--hc-text)]">{existing.fullName}</strong>
            </p>
            <p>
              <span className="text-[var(--hc-muted)]">{isEn ? 'University: ' : 'الجامعة: '}</span>
              <strong className="text-[var(--hc-text)]">{existing.university}</strong>
            </p>
            <p>
              <span className="text-[var(--hc-muted)]">{isEn ? 'Faculty: ' : 'الكلية/القسم: '}</span>
              <strong className="text-[var(--hc-text)]">{existing.faculty}</strong>
            </p>
            <p>
              <span className="text-[var(--hc-muted)]">{isEn ? 'Work Email: ' : 'البريد الوظيفي: '}</span>
              <strong dir="ltr" className="text-[var(--hc-text)] font-mono">
                {existing.workEmail}
              </strong>
            </p>
          </div>

          {existing.reviewNote && (
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn ? 'Reviewer note: ' : 'ملاحظة المراجع: '}
              {existing.reviewNote}
            </p>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-2xl p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--hc-text)]">
                {isEn ? 'Full Name & Title' : 'الاسم الكامل واللقب العلمي'} *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={isEn ? 'Dr. / Eng. ...' : 'د. / م. ...'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)] min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--hc-text)]">
                {isEn ? 'University' : 'الجامعة / المعهد التكنولوجي'} *
              </label>
              <input
                list="egypt-tech-unis"
                required
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)] min-h-[44px]"
              />
              <datalist id="egypt-tech-unis">
                {EGYPTIAN_TECH_UNIVERSITIES.map((u) => (
                  <option key={u.id} value={isEn ? u.nameEn : u.nameAr} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--hc-text)]">
                {isEn ? 'Faculty / Department' : 'الكلية / القسم'} *
              </label>
              <input
                type="text"
                required
                value={faculty}
                onChange={(e) => setFaculty(e.target.value)}
                placeholder={isEn ? 'Information Technology' : 'تكنولوجيا المعلومات / علوم الحاسب'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)] min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--hc-text)]">
                {isEn ? 'Official Work Email' : 'البريد الجامعي / الوظيفي'} *
              </label>
              <input
                type="email"
                dir="ltr"
                required
                value={workEmail}
                onChange={(e) => setWorkEmail(e.target.value)}
                placeholder="name@university.edu.eg"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)] text-left min-h-[44px]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--hc-text)]">
              {isEn ? 'Short Note (Courses taught, etc.)' : 'نبذة قصيرة (المقررات التي تدرّسها)'}
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isEn
                  ? 'E.g., Teaching CS101 Python lab for 2nd year IT students.'
                  : 'مثال: معيد مادة أساسيات البرمجة (بايثون) للفرقة الأولى...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)]"
            />
          </div>

          {errorMsg && (
            <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <p className="text-[11px] text-[var(--hc-muted)]">
              {isEn
                ? 'Roles are strictly admin-approved; users cannot self-assign instructor privileges.'
                : 'لا يمكن تعيين صلاحية التدريس تلقائياً — تتم المراجعة يدوياً من المسؤول لحماية بيانات الطلاب.'}
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs sm:text-sm min-h-[44px] disabled:opacity-60 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? (isEn ? 'Submitting...' : 'جاري الإرسال...') : isEn ? 'Submit Request' : 'إرسال الطلب'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
