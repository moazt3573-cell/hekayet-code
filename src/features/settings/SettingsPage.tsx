import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Accessibility,
  Clock,
  Globe,
  GraduationCap,
  LogOut,
  Moon,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sun,
  Type,
  Users,
  Volume2,
  Wifi,
  Zap,
} from 'lucide-react';
import { ACCENT_PRESETS, AccentPresetId } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import { AutoPlaySpeed } from '../../types/user';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { PWAInstallButton } from '../../components/common/PWAInstallButton';
import { Logo } from '../../components/brand/Logo';

export function SettingsPage() {
  const { user, progress, settings, updateSettings, saveProgress, logout, resetProgress, isAdmin, isTeacherOrAdmin } = useApp();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetDoneMsg, setResetDoneMsg] = useState('');
  const isEn = settings.locale === 'en';

  const handleConfirmReset = async () => {
    setResetBusy(true);
    try {
      await resetProgress();
      setConfirmOpen(false);
      setResetDoneMsg(
        isEn
          ? 'Your progress has been reset cleanly. You can start fresh from Lesson 1.1!'
          : 'تمت إعادة ضبط تقدمك بنجاح. يمكنك البدء من الدرس الأول الآن!',
      );
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-black text-[var(--hc-text)]">
          {isEn ? 'Settings' : 'الإعدادات'}
        </h1>
        <p className="text-sm text-[var(--hc-muted)] mt-1">
          {isEn
            ? 'Customize your learning experience, theme, language, and privacy preferences.'
            : 'خصّص تجربة التعلم والمظهر واللغة والخصوصية بما يناسبك — اختياراتك بتتحفظ تلقائياً.'}
        </p>
      </div>

      {resetDoneMsg && (
        <div
          role="status"
          className="rounded-xl p-4 bg-emerald-500/12 border border-emerald-500/30 text-sm font-semibold text-emerald-700 dark:text-emerald-400"
        >
          {resetDoneMsg}
        </div>
      )}

      {/* Language Toggle */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-cyan)] flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
              {isEn ? 'Interface Language' : 'لغة الواجهة'}
            </h2>
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn
                ? 'Switch between Arabic (RTL) and English (LTR). Code editor always stays LTR.'
                : 'التبديل بين العربية (RTL) والإنجليزية (LTR). محرر الكود يظل LTR دائماً.'}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-[var(--hc-surface-2)] p-1 text-xs font-bold shrink-0">
          <button
            type="button"
            onClick={() => updateSettings({ locale: 'ar' })}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              settings.locale === 'ar'
                ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                : 'text-[var(--hc-muted)]'
            }`}
          >
            العربية
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ locale: 'en' })}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              settings.locale === 'en'
                ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                : 'text-[var(--hc-muted)]'
            }`}
          >
            English
          </button>
        </div>
      </section>

      {/* Theme */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-cyan)] flex items-center justify-center shrink-0">
            {settings.theme === 'dark' ? (
              <Moon className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Sun className="w-5 h-5" aria-hidden="true" />
            )}
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
              {isEn ? 'Appearance Theme' : 'مظهر التطبيق'}
            </h2>
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn
                ? 'Dark mode is gentle on the eyes while coding; Light mode is also available.'
                : 'الوضع الداكن مريح للعين أثناء كتابة الكود، والوضع الفاتح متاح أيضاً.'}
            </p>
          </div>
        </div>

        <div
          className="inline-flex rounded-xl bg-[var(--hc-surface-2)] p-1 text-xs font-bold shrink-0"
          role="group"
          aria-label={isEn ? 'Theme' : 'المظهر'}
        >
          <button
            type="button"
            onClick={() => updateSettings({ theme: 'dark' })}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              settings.theme === 'dark'
                ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                : 'text-[var(--hc-muted)]'
            }`}
          >
            {isEn ? 'Dark' : 'داكن'}
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ theme: 'light' })}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              settings.theme === 'light'
                ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                : 'text-[var(--hc-muted)]'
            }`}
          >
            {isEn ? 'Light' : 'فاتح'}
          </button>
        </div>
      </section>

      {/* Accent Preset Picker (4 presets) */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3.5">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-violet)] flex items-center justify-center shrink-0">
            <Palette className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
              {isEn ? 'Accent Color Preset' : 'ألوان التمييز'}
            </h2>
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn ? 'Pick from 4 curated developer themes.' : 'اختر من 4 مجموعات لونية مريحة ومميزة.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {(Object.keys(ACCENT_PRESETS) as AccentPresetId[]).map((presetId) => {
            const p = ACCENT_PRESETS[presetId];
            const active = settings.accent === presetId;
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => updateSettings({ accent: presetId })}
                className={`p-3 rounded-xl border text-start transition-all flex items-center gap-2.5 ${
                  active
                    ? 'border-[var(--hc-cyan)] bg-cyan-500/10'
                    : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/50'
                }`}
              >
                <span
                  className="w-5 h-5 rounded-full shrink-0"
                  style={{ background: `linear-gradient(135deg, ${p.primary}, ${p.secondary})` }}
                />
                <span className="text-xs font-bold text-[var(--hc-text)] truncate">
                  {isEn ? p.nameEn : p.nameAr}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Daily Goal */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--hc-surface-2)] text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
              {isEn ? 'Daily Learning Goal' : 'الهدف اليومي للتعلم'}
            </h2>
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn ? 'Target minutes per day.' : 'عدد الدقائق المستهدفة يومياً.'}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-[var(--hc-surface-2)] p-1 text-xs font-mono font-bold shrink-0">
          {([10, 20, 40] as const).map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => updateSettings({ dailyGoal: mins })}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                settings.dailyGoal === mins
                  ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                  : 'text-[var(--hc-muted)]'
              }`}
            >
              {mins}m
            </button>
          ))}
        </div>
      </section>

      {/* Auto-play speed */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--hc-surface-2)] text-violet-700 dark:text-violet-400 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
              {isEn ? 'Default Auto-Play Speed' : 'السرعة الافتراضية للتشغيل التلقائي'}
            </h2>
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn
                ? 'Controls dialogue pacing for Siraj & Koko messages.'
                : 'تحدد سرعة ظهور رسائل الأستاذ سراج وكوكو عند تفعيل التشغيل التلقائي.'}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-[var(--hc-surface-2)] p-1 text-xs font-mono font-bold shrink-0">
          {([1, 1.5, 2] as AutoPlaySpeed[]).map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => updateSettings({ autoPlaySpeed: spd })}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                settings.autoPlaySpeed === spd
                  ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                  : 'text-[var(--hc-muted)]'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>
      </section>

      {/* Reduce Motion */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--hc-surface-2)] text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Accessibility className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
              {isEn ? 'Reduce Motion' : 'تقليل الحركة (Reduce Motion)'}
            </h2>
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn
                ? 'Minimize transitions and animations.'
                : 'إيقاف الحركات والانزلاقات الزائدة لتركيز وراحة أكبر.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={settings.reduceMotion}
          aria-label={isEn ? 'Reduce Motion' : 'تقليل الحركة'}
          onClick={() => updateSettings({ reduceMotion: !settings.reduceMotion })}
          className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
            settings.reduceMotion ? 'bg-[var(--hc-cyan)]' : 'bg-[var(--hc-surface-2)]'
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
              settings.reduceMotion
                ? isEn
                  ? 'translate-x-5'
                  : '-translate-x-5'
                : 'translate-x-0'
            }`}
          />
        </button>
      </section>

      {/* Sound Effects */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--hc-surface-2)] text-cyan-700 dark:text-cyan-400 flex items-center justify-center shrink-0">
            <Volume2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
              {isEn ? 'Sound Effects' : 'المؤثرات الصوتية'}
            </h2>
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn
                ? 'Subtle feedback tones when tests pass or fail (off by default).'
                : 'أصوات خفيفة عند نجاح أو فشل الاختبارات (متوقفة افتراضياً).'}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={settings.sound}
          aria-label={isEn ? 'Sound Effects' : 'المؤثرات الصوتية'}
          onClick={() => updateSettings({ sound: !settings.sound })}
          className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
            settings.sound ? 'bg-[var(--hc-cyan)]' : 'bg-[var(--hc-surface-2)]'
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
              settings.sound
                ? isEn
                  ? 'translate-x-5'
                  : '-translate-x-5'
                : 'translate-x-0'
            }`}
          />
        </button>
      </section>

      {/* Editor Font Size & Ligatures */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-cyan)] flex items-center justify-center shrink-0">
              <Type className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
                {isEn ? 'Code Editor Typography' : 'خط وحجم محرر الكود'}
              </h2>
              <p className="text-xs text-[var(--hc-muted)]">
                {isEn ? 'Adjust JetBrains Mono size and ligatures.' : 'تحكم في حجم خط JetBrains Mono ودمج الرموز.'}
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-[var(--hc-surface-2)] p-1 text-xs font-mono font-bold shrink-0">
            {([13, 14, 16] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => updateSettings({ editorFontSize: sz })}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  settings.editorFontSize === sz
                    ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                    : 'text-[var(--hc-muted)]'
                }`}
              >
                {sz}px
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[var(--hc-border)]">
          <span className="text-xs font-semibold text-[var(--hc-muted)]">
            {isEn ? 'Enable programming font ligatures (=>, !==)' : 'تفعيل دمج الرموز البرمجية (Ligatures)'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.editorLigatures}
            aria-label={isEn ? 'Font ligatures' : 'دمج الرموز البرمجية'}
            onClick={() => updateSettings({ editorLigatures: !settings.editorLigatures })}
            className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              settings.editorLigatures ? 'bg-[var(--hc-cyan)]' : 'bg-[var(--hc-surface-2)]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                settings.editorLigatures
                  ? isEn
                    ? 'translate-x-5'
                    : '-translate-x-5'
                  : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[var(--hc-border)]">
          <span className="text-xs font-semibold text-[var(--hc-muted)]">
            {isEn ? 'Soft line wrapping in code editor' : 'التفاف الأسطر التلقائي داخل محرر الكود'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.editorSoftWrap}
            aria-label={isEn ? 'Editor soft wrap' : 'التفاف الأسطر'}
            onClick={() => updateSettings({ editorSoftWrap: !settings.editorSoftWrap })}
            className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              settings.editorSoftWrap ? 'bg-[var(--hc-cyan)]' : 'bg-[var(--hc-surface-2)]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                settings.editorSoftWrap
                  ? isEn
                    ? 'translate-x-5'
                    : '-translate-x-5'
                  : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[var(--hc-border)]">
          <span className="text-xs font-semibold text-[var(--hc-muted)]">
            {isEn ? 'Install Hekayet Code as an offline app' : 'تثبيت حكاية كود كتطبيق على جهازك'}
          </span>
          <PWAInstallButton />
        </div>
      </section>

      {/* Low-Data Mode */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--hc-surface-2)] text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Wifi className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
              {isEn ? 'Low-Data Mode' : 'وضع توفير البيانات (Low-Data)'}
            </h2>
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn
                ? 'Defers downloading Python (~11 MB) and SQLite (~1.6 MB) runtimes until you confirm, and disables heavy animations.'
                : 'يؤجّل تحميل محرك بايثون (~11 MB) وSQLite (~1.6 MB) حتى موافقتك ويقلل الحركات الثقيلة.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={settings.lowDataMode}
          aria-label={isEn ? 'Low-Data Mode' : 'وضع توفير البيانات'}
          onClick={() => updateSettings({ lowDataMode: !settings.lowDataMode })}
          className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
            settings.lowDataMode ? 'bg-[var(--hc-cyan)]' : 'bg-[var(--hc-surface-2)]'
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
              settings.lowDataMode
                ? isEn
                  ? 'translate-x-5'
                  : '-translate-x-5'
                : 'translate-x-0'
            }`}
          />
        </button>
      </section>

      {/* University & Privacy Links */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
        <h2 className="text-sm font-bold text-[var(--hc-text)]">
          {isEn ? 'University Sections, Privacy & Roles' : 'الشعب الجامعية والخصوصية والأدوار'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-bold">
          <Link
            to="/join"
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[var(--hc-surface-2)] hover:text-[var(--hc-cyan)]"
          >
            <Users className="w-4 h-4 text-[var(--hc-cyan)]" />
            <span>{isEn ? 'Join a University Class' : 'انضم لفصل دراسي'}</span>
          </Link>
          <Link
            to={isTeacherOrAdmin ? '/teach' : '/teacher-apply'}
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[var(--hc-surface-2)] hover:text-[var(--hc-violet)]"
          >
            <GraduationCap className="w-4 h-4 text-[var(--hc-violet)]" />
            <span>
              {isTeacherOrAdmin
                ? isEn
                  ? 'Open Instructor Dashboard'
                  : 'فتح لوحة الدكاترة'
                : isEn
                ? 'I am an Instructor / TA'
                : 'أنا دكتور / معيد'}
            </span>
          </Link>
          <Link
            to="/privacy"
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[var(--hc-surface-2)] hover:text-emerald-500"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>{isEn ? 'Privacy Policy & Delete Account' : 'سياسة الخصوصية وحذف الحساب'}</span>
          </Link>
          {isAdmin && (
            <Link
              to="/admin"
              className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isEn ? 'Admin Moderation Panel' : 'لوحة إدارة الطلبات (Admin)'}</span>
            </Link>
          )}
        </div>
      </section>

      {/* Privacy & Leaderboard opt-in */}
      {user && progress && (
        <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-cyan)] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
                {isEn
                  ? 'Show my name & university on leaderboard'
                  : 'إظهار اسمي وجامعتي في لوحة الصدارة'}
              </h2>
              <p className="text-xs text-[var(--hc-muted)]">
                {isEn
                  ? 'Your email and student code always remain strictly private.'
                  : 'بريدك الإلكتروني وكود الطالب خاصان تماماً ولا يظهران أبداً لأي شخص.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={progress.showOnLeaderboard}
            aria-label={isEn ? 'Show on leaderboard' : 'إظهار اسمي في لوحة الصدارة'}
            onClick={() =>
              saveProgress(
                (prev) => ({ ...prev, showOnLeaderboard: !prev.showOnLeaderboard }),
                true,
              )
            }
            className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              progress.showOnLeaderboard ? 'bg-[var(--hc-cyan)]' : 'bg-[var(--hc-surface-2)]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                progress.showOnLeaderboard
                  ? isEn
                    ? 'translate-x-5'
                    : '-translate-x-5'
                  : 'translate-x-0'
              }`}
            />
          </button>
        </section>
      )}

      {/* Brand Variants Showcase */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
        <h2 className="text-sm font-bold text-[var(--hc-text)]">
          {isEn ? 'Brand Identity' : 'الهوية البصرية لحكاية كود'}
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-6 pt-2">
          <Logo variant="full" size={40} locale={settings.locale} />
          <Logo variant="icon" size={40} locale={settings.locale} />
          <Logo variant="mono" size={40} locale={settings.locale} className="text-[var(--hc-text)]" />
        </div>
      </section>

      {/* Account & Danger Zone */}
      {user && (
        <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-rose-500/25 space-y-4">
          <h2 className="text-sm font-bold text-rose-700 dark:text-rose-400">
            {isEn ? 'Account & Progress' : 'إدارة الحساب والتقدم'}
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-400 hover:bg-rose-500/25 text-xs font-bold transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? 'Reset All Progress' : 'إعادة ضبط التقدم بالكامل'}</span>
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-text)] hover:text-rose-600 dark:hover:text-rose-400 text-xs font-bold transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{isEn ? 'Sign Out' : 'تسجيل الخروج'}</span>
            </button>
          </div>
        </section>
      )}

      <ConfirmModal
        open={confirmOpen}
        title={isEn ? 'Reset all progress?' : 'إعادة ضبط التقدم بالكامل؟'}
        description={
          isEn
            ? 'All XP, completed lessons, badges, and test scores will be reset. This cannot be undone.'
            : 'سيتم تصفير نقاط XP والدروس المكتملة والشارات ونتائج الاختبارات والبدء من الدرس 1.1. لا يمكن التراجع عن هذه الخطوة.'
        }
        confirmLabel={isEn ? 'Yes, reset' : 'نعم، أعد الضبط'}
        busy={resetBusy}
        onConfirm={() => void handleConfirmReset()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
