import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ACCENT_PRESETS, AccentPresetId } from '../config/brand';
import { LocaleDict } from '../i18n/ar';
import { getDict } from '../i18n';
import {
  FIRESTORE_UPGRADE_URL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isPermissionError,
  isQuotaExceededError,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  buildPublicProfile,
  createInitialLanguageProgress,
  createInitialProfile,
  getDefaultSettings,
  getLanguageProgress,
  getTodayIsoDate,
  getTotalXp,
  getYesterdayIsoDate,
  normalizeOrMigrateUserDoc,
  sanitizeUserProgressForSave,
} from '../lib/progressUtils';
import {
  LanguageId,
  LanguageProgress,
  UserProgressDoc,
  UserSettings,
} from '../types/user';
import { StudentNudgeDoc, UserRole } from '../types/academic';

const BOOTSTRAP_ADMIN_EMAIL = 'moazt3573@gmail.com';

const THEME_STORAGE_KEY = 'hekayet_code_theme';
const SETTINGS_STORAGE_KEY = 'hekayet_code_settings';
const PROFILE_CACHE_PREFIX = 'hekayet_code_profile_v2_';

function loadLocalSettings(): UserSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserSettings>;
      const accentValid = parsed.accent && parsed.accent in ACCENT_PRESETS;
      return {
        theme: parsed.theme === 'light' || savedTheme === 'light' ? 'light' : 'dark',
        accent: accentValid ? (parsed.accent as AccentPresetId) : defaults.accent,
        sound: Boolean(parsed.sound),
        autoPlaySpeed:
          parsed.autoPlaySpeed === 1.5 || parsed.autoPlaySpeed === 2 ? parsed.autoPlaySpeed : 1,
        locale: parsed.locale === 'en' ? 'en' : 'ar',
        dailyGoal:
          parsed.dailyGoal === 10 || parsed.dailyGoal === 40 ? parsed.dailyGoal : 20,
        reduceMotion: Boolean(parsed.reduceMotion),
        editorFontSize:
          parsed.editorFontSize === 13 || parsed.editorFontSize === 16
            ? parsed.editorFontSize
            : 14,
        editorLigatures: Boolean(parsed.editorLigatures),
        editorSoftWrap:
          typeof parsed.editorSoftWrap === 'boolean' ? parsed.editorSoftWrap : true,
        lowDataMode: Boolean(parsed.lowDataMode),
      };
    }
    return {
      ...defaults,
      theme: savedTheme === 'light' ? 'light' : 'dark',
    };
  } catch {
    return defaults;
  }
}

function loadCachedProfile(uid: string): UserProgressDoc | null {
  try {
    const raw = localStorage.getItem(`${PROFILE_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as UserProgressDoc;
  } catch {
    return null;
  }
}

function saveCachedProfile(uid: string, data: UserProgressDoc): void {
  try {
    localStorage.setItem(`${PROFILE_CACHE_PREFIX}${uid}`, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

function serializeComparableProgress(docToSave: UserProgressDoc): string {
  return JSON.stringify({
    displayName: docToSave.displayName,
    photoURL: docToSave.photoURL,
    avatarChoice: docToSave.avatarChoice,
    university: docToSave.university,
    universityName: docToSave.universityName,
    faculty: docToSave.faculty,
    year: docToSave.year,
    studentCode: docToSave.studentCode,
    showOnLeaderboard: docToSave.showOnLeaderboard,
    onboardingCompleted: docToSave.onboardingCompleted,
    activeLanguage: docToSave.activeLanguage,
    selectedLanguages: docToSave.selectedLanguages,
    streak: docToSave.streak,
    lastActiveDate: docToSave.lastActiveDate,
    todayMinutes: docToSave.todayMinutes,
    activityLog: docToSave.activityLog,
    xpHistory: docToSave.xpHistory,
    badges: docToSave.badges,
    notifications: docToSave.notifications,
    settings: docToSave.settings,
    languages: docToSave.languages,
  });
}

function mapFirebaseAuthError(err: unknown, locale: 'ar' | 'en'): string {
  const code = (err as { code?: string })?.code || '';
  const isEn = locale === 'en';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return isEn
        ? 'Sign-in window was closed before completing.'
        : 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
    case 'auth/popup-blocked':
      return isEn
        ? 'Browser blocked the Google sign-in popup. Please allow popups and try again.'
        : 'المتصفح منع النافذة المنبثقة. اسمح بالنوافذ المنبثقة وحاول مجدداً.';
    case 'auth/operation-not-allowed':
      return isEn
        ? 'Email/Password sign-in is not enabled yet in Firebase Authentication console.'
        : 'تسجيل الدخول بالبريد الإلكتروني غير مفعّل حالياً في إعدادات Firebase Auth (يمكنك استخدام Google).';
    case 'auth/email-already-in-use':
      return isEn
        ? 'An account with this email already exists.'
        : 'هذا البريد الإلكتروني مسجل بالفعل — جرّب تسجيل الدخول.';
    case 'auth/invalid-email':
      return isEn ? 'Please enter a valid email address.' : 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/weak-password':
      return isEn
        ? 'Password should be at least 6 characters.'
        : 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return isEn
        ? 'Incorrect email or password.'
        : 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    case 'auth/too-many-requests':
      return isEn
        ? 'Too many attempts. Please wait a moment and try again.'
        : 'محاولات كثيرة متتالية. انتظر قليلاً ثم حاول مجدداً.';
    case 'auth/unauthorized-domain':
      return isEn
        ? 'Google sign-in popup is not authorized for this preview domain yet. Please use Email & Password sign-in below.'
        : 'دخول Google غير مفعّل لهذا النطاق حالياً — يمكنك تسجيل الدخول بالبريد وكلمة المرور بالأسفل.';
    case 'auth/network-request-failed':
      return isEn
        ? 'Network error while reaching Firebase Auth. Check your connection and try again.'
        : 'تعذر الاتصال بخدمة الدخول. تحقق من الإنترنت وحاول مجدداً.';
    default:
      return isEn ? 'Authentication failed. Please try again.' : 'تعذر إتمام تسجيل الدخول. حاول مرة أخرى.';
  }
}

type SyncMsgKey =
  | 'quotaStartup'
  | 'offlineStartup'
  | 'quotaLoad'
  | 'permLoad'
  | 'offlineLoad'
  | 'cloudLoadFallback'
  | 'quotaSave'
  | 'permSave'
  | 'offlineSave'
  | 'cloudSaveFallback'
  | 'quotaReset'
  | 'permReset'
  | 'cloudResetFallback';

function getSyncMsg(locale: 'ar' | 'en', key: SyncMsgKey): string {
  const isEn = locale === 'en';
  switch (key) {
    case 'quotaStartup':
    case 'quotaLoad':
      return isEn
        ? 'Daily free database read quota has been reached (resets at midnight Pacific). Your progress is saved locally.'
        : 'تم استهلاك الحصة اليومية المجانية لقاعدة البيانات (تتجدد منتصف الليل بتوقيت المحيط الهادئ). نتابع الحفظ محلياً الآن.';
    case 'offlineStartup':
      return isEn
        ? 'Database connection is currently unavailable. Please check your internet connection.'
        : 'يبدو أن الاتصال بقاعدة البيانات غير متاح حالياً. تأكد من اتصالك بالإنترنت.';
    case 'permLoad':
      return isEn
        ? 'Unable to read cloud progress due to database permissions.'
        : 'تعذر الوصول لبيانات التقدم بسبب صلاحيات قاعدة البيانات.';
    case 'offlineLoad':
      return isEn
        ? 'You are currently offline; your progress is being saved locally.'
        : 'أنت تعمل الآن بدون إنترنت؛ يتم حفظ تقدمك محلياً.';
    case 'cloudLoadFallback':
      return isEn
        ? 'Could not load cloud progress — using your local cache instead.'
        : 'تعذر تحميل بيانات التقدم من السحابة — يتم استخدام النسخة المحلية.';
    case 'quotaSave':
      return isEn
        ? 'Daily free database quota is full. Your progress remains safely saved locally.'
        : 'تم استهلاك الحصة اليومية المجانية لقاعدة البيانات (تتجدد منتصف الليل بتوقيت المحيط الهادئ). تقدمك محفوظ محلياً.';
    case 'permSave':
      return isEn
        ? 'Permission error while saving progress.'
        : 'حدث خطأ في صلاحيات حفظ التقدم.';
    case 'offlineSave':
      return isEn
        ? 'No internet connection right now. Progress was saved locally.'
        : 'لا يوجد اتصال بالإنترنت حالياً. تم حفظ التقدم محلياً.';
    case 'cloudSaveFallback':
      return isEn
        ? 'Could not sync progress to the cloud right now.'
        : 'تعذر مزامنة التقدم مع السحابة حالياً.';
    case 'quotaReset':
      return isEn
        ? 'Progress was reset locally, but the daily cloud database quota is currently full.'
        : 'تم تصفير التقدم محلياً، لكن حصة قاعدة البيانات اليومية ممتلئة حالياً.';
    case 'permReset':
      return isEn
        ? 'Could not reset progress due to database permissions.'
        : 'تعذر إعادة ضبط التقدم بسبب صلاحيات قاعدة البيانات.';
    case 'cloudResetFallback':
      return isEn
        ? 'Progress was reset locally; cloud sync is temporarily unavailable.'
        : 'تم تصفير التقدم محلياً، تعذر التحديث على السحابة حالياً.';
  }
}

interface AppContextValue {
  user: User | null;
  isEmailVerified: boolean;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  progress: UserProgressDoc | null;
  progressLoading: boolean;
  syncError: string | null;
  quotaExceeded: boolean;
  quotaUpgradeUrl: string;
  isOffline: boolean;
  settings: UserSettings;
  dict: LocaleDict;
  activeLanguage: LanguageId;
  activeLangProgress: LanguageProgress;
  totalXp: number;
  userRole: UserRole;
  isTeacherOrAdmin: boolean;
  isAdmin: boolean;
  nudges: StudentNudgeDoc[];
  refreshRole: () => Promise<void>;
  markNudgeRead: (nudgeId: string) => Promise<void>;
  setActiveLanguage: (langId: LanguageId) => void;
  signInWithGoogle: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshVerificationStatus: () => Promise<boolean>;
  logout: () => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => void;
  toggleTheme: () => void;
  toggleLocale: () => void;
  saveProgress: (updater: (prev: UserProgressDoc) => UserProgressDoc, immediate?: boolean) => void;
  awardBadge: (badgeId: string) => void;
  recordActivityStreak: () => void;
  resetProgress: () => Promise<void>;
  deleteAccountAndData: () => Promise<{ ok: boolean; error?: string }>;
  dismissSyncError: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [progress, setProgress] = useState<UserProgressDoc | null>(null);
  const [progressLoading, setProgressLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [settings, setSettings] = useState<UserSettings>(() => loadLocalSettings());
  const [guestLanguage, setGuestLanguage] = useState<LanguageId>('python');
  const [userRole, setUserRole] = useState<UserRole>('student');
  const [nudges, setNudges] = useState<StudentNudgeDoc[]>([]);

  const progressRef = useRef<UserProgressDoc | null>(null);
  progressRef.current = progress;
  const localeRef = useRef<'ar' | 'en'>(settings.locale);
  localeRef.current = settings.locale;

  const lastSyncedHashRef = useRef<string>('');
  const lastPublicHashRef = useRef<string>('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingWriteRef = useRef<UserProgressDoc | null>(null);

  const isEmailVerified = Boolean(user?.emailVerified);
  const dict = useMemo(() => getDict(settings.locale), [settings.locale]);

  useEffect(() => {
    const onOpenAuth = () => setAuthModalOpen(true);
    window.addEventListener('hc:open-auth', onOpenAuth);
    return () => window.removeEventListener('hc:open-auth', onOpenAuth);
  }, []);

  // Apply theme, accent palette CSS vars, locale dir/lang, and reduceMotion to <html>
  useEffect(() => {
    const root = document.documentElement;
    const isDark = settings.theme === 'dark';
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const preset = ACCENT_PRESETS[settings.accent] ?? ACCENT_PRESETS['cyan-violet'];
    root.style.setProperty('--hc-cyan', isDark ? preset.primary : preset.lightPrimary);
    root.style.setProperty('--hc-violet', isDark ? preset.secondary : preset.lightSecondary);
    root.style.setProperty('--hc-magenta', preset.tertiary);

    root.dir = settings.locale === 'en' ? 'ltr' : 'rtl';
    root.lang = settings.locale === 'en' ? 'en' : 'ar';

    if (settings.reduceMotion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }

    try {
      localStorage.setItem(THEME_STORAGE_KEY, settings.theme);
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  // Network listeners + startup Firestore check
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    testFirestoreConnection().then((res) => {
      if (res.quotaExceeded) {
        setQuotaExceeded(true);
        setSyncError(getSyncMsg(localeRef.current, 'quotaStartup'));
      } else if (!res.online) {
        setIsOffline(true);
        setSyncError(getSyncMsg(localeRef.current, 'offlineStartup'));
      }
    });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProgress(null);
        setProgressLoading(false);
        setUserRole('student');
        setNudges([]);
        lastSyncedHashRef.current = '';
        lastPublicHashRef.current = '';
      }
    });
    return unsub;
  }, []);

  const refreshRole = useCallback(async () => {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) {
      setUserRole('student');
      return;
    }
    if ((current.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
      setUserRole('admin');
      return;
    }
    try {
      const adminSnap = await getDoc(doc(db, 'admins', current.uid));
      if (adminSnap.exists()) {
        setUserRole('admin');
        return;
      }
      const roleSnap = await getDoc(doc(db, 'roles', current.uid));
      if (roleSnap.exists()) {
        const r = roleSnap.data()?.role;
        if (r === 'admin' || r === 'teacher' || r === 'student') {
          setUserRole(r);
          return;
        }
      }
      setUserRole('student');
    } catch {
      setUserRole('student');
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;
    void refreshRole();

    let cancelled = false;
    const loadNudges = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'nudges'), where('studentUid', '==', user.uid), limit(25)),
        );
        if (cancelled) return;
        const rows = snap.docs
          .map((d) => d.data() as StudentNudgeDoc)
          .sort((a, b) => (b.id > a.id ? 1 : -1));
        setNudges(rows);
      } catch {
        // Ignore offline/quota nudge fetch issues cleanly
      }
    };
    void loadNudges();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, refreshRole]);

  const markNudgeRead = useCallback(async (nudgeId: string) => {
    setNudges((prev) => prev.map((n) => (n.id === nudgeId ? { ...n, read: true } : n)));
    try {
      await updateDoc(doc(db, 'nudges', nudgeId), { read: true });
    } catch {
      // ignore offline
    }
  }, []);

  const syncPublicProfile = useCallback(async (docData: UserProgressDoc) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.emailVerified) return;

    const pub = buildPublicProfile(docData);
    const pubHash = JSON.stringify(pub);
    if (pubHash === lastPublicHashRef.current) return;

    const pubRef = doc(db, 'publicProfiles', currentUser.uid);
    try {
      await setDoc(
        pubRef,
        {
          ...pub,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      lastPublicHashRef.current = pubHash;
    } catch {
      // Do not crash app on secondary leaderboard projection write failure (quota/offline)
    }
  }, []);

  // Single-read Firestore user profile loader + automatic legacy migration (gated on emailVerified!)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      if (user && !user.emailVerified) {
        setProgress(null);
        setProgressLoading(false);
      }
      return;
    }

    let cancelled = false;
    setProgressLoading(true);
    setSyncError(null);

    const cached = loadCachedProfile(user.uid);
    if (cached) {
      setProgress(cached);
    }

    const userDocRef = doc(db, 'users', user.uid);
    const docPath = `users/${user.uid}`;

    const loadProfileOnce = async () => {
      try {
        const snap = await getDoc(userDocRef);
        if (cancelled) return;

        if (snap.exists()) {
          const rawData = snap.data() as Record<string, unknown>;
          const { doc: normalized, wasLegacy } = normalizeOrMigrateUserDoc(
            rawData,
            user,
            settings,
          );

          if (wasLegacy) {
            const sanitized = sanitizeUserProgressForSave(normalized, user);
            await setDoc(userDocRef, {
              ...sanitized,
              createdAt: rawData.createdAt || serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          if (cancelled) return;
          setProgress(normalized);
          saveCachedProfile(user.uid, normalized);
          lastSyncedHashRef.current = serializeComparableProgress(normalized);
          setQuotaExceeded(false);

          if (normalized.settings) {
            setSettings((prev) => ({
              ...prev,
              ...normalized.settings,
            }));
          }
          void syncPublicProfile(normalized);
        } else {
          const initial = createInitialProfile(user, settings);
          const sanitized = sanitizeUserProgressForSave(initial, user);
          await setDoc(userDocRef, {
            ...sanitized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (cancelled) return;
          setProgress(initial);
          saveCachedProfile(user.uid, initial);
          lastSyncedHashRef.current = serializeComparableProgress(initial);
          setQuotaExceeded(false);
          void syncPublicProfile(initial);
        }
      } catch (err) {
        if (cancelled) return;
        const fallback = cached ?? createInitialProfile(user, settings);
        setProgress(fallback);
        saveCachedProfile(user.uid, fallback);

        if (isQuotaExceededError(err)) {
          setQuotaExceeded(true);
          setSyncError(getSyncMsg(localeRef.current, 'quotaLoad'));
        } else if (isPermissionError(err)) {
          setSyncError(getSyncMsg(localeRef.current, 'permLoad'));
          handleFirestoreError(err, OperationType.GET, docPath);
        } else {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('offline')) {
            setIsOffline(true);
            setSyncError(getSyncMsg(localeRef.current, 'offlineLoad'));
          } else {
            setSyncError(getSyncMsg(localeRef.current, 'cloudLoadFallback'));
          }
        }
      } finally {
        if (!cancelled) {
          setProgressLoading(false);
        }
      }
    };

    void loadProfileOnce();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, user?.emailVerified]);

  const flushWriteToFirestore = useCallback(
    async (docToSave: UserProgressDoc) => {
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.emailVerified) return;

      const hash = serializeComparableProgress(docToSave);
      if (hash === lastSyncedHashRef.current) {
        pendingWriteRef.current = null;
        return;
      }

      const userDocRef = doc(db, 'users', currentUser.uid);
      const docPath = `users/${currentUser.uid}`;
      const sanitized = sanitizeUserProgressForSave(docToSave, currentUser);

      try {
        await updateDoc(userDocRef, {
          ...sanitized,
          updatedAt: serverTimestamp(),
        });
        lastSyncedHashRef.current = hash;
        pendingWriteRef.current = null;
        setQuotaExceeded(false);
        setSyncError(null);
        void syncPublicProfile(docToSave);
      } catch (error) {
        pendingWriteRef.current = null;
        if (isQuotaExceededError(error)) {
          setQuotaExceeded(true);
          setSyncError(getSyncMsg(localeRef.current, 'quotaSave'));
        } else if (isPermissionError(error)) {
          setSyncError(getSyncMsg(localeRef.current, 'permSave'));
          handleFirestoreError(error, OperationType.UPDATE, docPath);
        } else {
          const msg = error instanceof Error ? error.message : String(error);
          if (msg.includes('offline')) {
            setIsOffline(true);
            setSyncError(getSyncMsg(localeRef.current, 'offlineSave'));
          } else {
            setSyncError(getSyncMsg(localeRef.current, 'cloudSaveFallback'));
          }
        }
      }
    },
    [syncPublicProfile],
  );

  const saveProgress = useCallback(
    (updater: (prev: UserProgressDoc) => UserProgressDoc, immediate = false) => {
      const prev = progressRef.current;
      if (!prev) return;
      const next = updater(prev);
      const guarded: UserProgressDoc = {
        ...next,
        streak: Math.max(prev.streak, next.streak),
      };

      if (serializeComparableProgress(guarded) === serializeComparableProgress(prev)) {
        return;
      }

      setProgress(guarded);
      if (auth.currentUser) {
        saveCachedProfile(auth.currentUser.uid, guarded);
      }
      pendingWriteRef.current = guarded;

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      if (immediate) {
        void flushWriteToFirestore(guarded);
      } else {
        debounceTimerRef.current = setTimeout(() => {
          if (pendingWriteRef.current) {
            void flushWriteToFirestore(pendingWriteRef.current);
          }
        }, 2200);
      }
    },
    [flushWriteToFirestore],
  );

  const awardBadge = useCallback(
    (badgeId: string) => {
      saveProgress((prev) => {
        if (prev.badges.includes(badgeId)) return prev;
        return {
          ...prev,
          badges: [...prev.badges, badgeId],
        };
      }, true);
    },
    [saveProgress],
  );

  const recordActivityStreak = useCallback(() => {
    const today = getTodayIsoDate();
    const yesterday = getYesterdayIsoDate();
    saveProgress((prev) => {
      if (prev.lastActiveDate === today && prev.streak >= 1) {
        return prev;
      }
      let nextStreak = prev.streak;
      if (prev.streak === 0) {
        nextStreak = 1;
      } else if (prev.lastActiveDate === yesterday) {
        nextStreak = prev.streak + 1;
      } else if (prev.lastActiveDate !== today) {
        nextStreak = Math.max(prev.streak, 1);
      }
      const nextBadges = [...prev.badges];
      if (nextStreak >= 3 && !nextBadges.includes('streak_3')) {
        nextBadges.push('streak_3');
      }
      if (nextStreak >= 7 && !nextBadges.includes('streak_7')) {
        nextBadges.push('streak_7');
      }
      if (nextStreak >= 30 && !nextBadges.includes('streak_30')) {
        nextBadges.push('streak_30');
      }

      return {
        ...prev,
        streak: nextStreak,
        lastActiveDate: today,
        badges: nextBadges,
      };
    });
  }, [saveProgress]);

  const updateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      setSettings((prev) => {
        const merged: UserSettings = { ...prev, ...patch };
        if (progressRef.current && auth.currentUser && auth.currentUser.emailVerified) {
          saveProgress((p) => ({ ...p, settings: merged }), false);
        }
        return merged;
      });
    },
    [saveProgress],
  );

  const toggleTheme = useCallback(() => {
    updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  }, [settings.theme, updateSettings]);

  const toggleLocale = useCallback(() => {
    updateSettings({ locale: settings.locale === 'ar' ? 'en' : 'ar' });
  }, [settings.locale, updateSettings]);

  const activeLanguage: LanguageId = progress?.activeLanguage || guestLanguage;
  const activeLangProgress = useMemo(
    () => getLanguageProgress(progress, activeLanguage),
    [progress, activeLanguage],
  );
  const totalXp = useMemo(() => getTotalXp(progress), [progress]);

  const setActiveLanguage = useCallback(
    (langId: LanguageId) => {
      setGuestLanguage(langId);
      if (progressRef.current && auth.currentUser) {
        saveProgress((prev) => {
          const nextSelected = prev.selectedLanguages.includes(langId)
            ? prev.selectedLanguages
            : [...prev.selectedLanguages, langId];
          return {
            ...prev,
            activeLanguage: langId,
            selectedLanguages: nextSelected,
            languages: {
              ...prev.languages,
              [langId]: prev.languages[langId] ?? createInitialLanguageProgress(langId),
            },
          };
        }, true);
      }
    },
    [saveProgress],
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err, settings.locale));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [settings.locale]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        setAuthModalOpen(false);
        return true;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err, settings.locale));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [settings.locale],
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 120) });
        }
        await sendEmailVerification(cred.user);
        setAuthModalOpen(false);
        return true;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err, settings.locale));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [settings.locale],
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        await sendPasswordResetEmail(auth, email.trim());
        return true;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err, settings.locale));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [settings.locale],
  );

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err, settings.locale));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [settings.locale]);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthBusy(true);
    try {
      await reload(auth.currentUser);
      const refreshed = auth.currentUser;
      setUser(refreshed);
      return Boolean(refreshed?.emailVerified);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (pendingWriteRef.current) {
      await flushWriteToFirestore(pendingWriteRef.current);
    }
    await signOut(auth);
  }, [flushWriteToFirestore]);

  const resetProgress = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingWriteRef.current = null;

    const fresh = createInitialProfile(currentUser, settings);
    fresh.onboardingCompleted = true;
    setProgress(fresh);
    saveCachedProfile(currentUser.uid, fresh);

    const userDocRef = doc(db, 'users', currentUser.uid);
    const pubDocRef = doc(db, 'publicProfiles', currentUser.uid);
    const docPath = `users/${currentUser.uid}`;
    try {
      await deleteDoc(userDocRef);
      const sanitized = sanitizeUserProgressForSave(fresh, currentUser);
      await setDoc(userDocRef, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await deleteDoc(pubDocRef).catch(() => undefined);
      await setDoc(pubDocRef, {
        ...buildPublicProfile(fresh),
        updatedAt: serverTimestamp(),
      });
      lastSyncedHashRef.current = serializeComparableProgress(fresh);
      setQuotaExceeded(false);
      setSyncError(null);
    } catch (error) {
      if (isQuotaExceededError(error)) {
        setQuotaExceeded(true);
        setSyncError(getSyncMsg(settings.locale, 'quotaReset'));
      } else if (isPermissionError(error)) {
        setSyncError(getSyncMsg(settings.locale, 'permReset'));
        handleFirestoreError(error, OperationType.DELETE, docPath);
      } else {
        setSyncError(getSyncMsg(settings.locale, 'cloudResetFallback'));
      }
    }
  }, [settings]);

  const deleteAccountAndData = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      return {
        ok: false,
        error: settings.locale === 'en' ? 'No signed-in account.' : 'لا يوجد حساب مسجل حالياً.',
      };
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingWriteRef.current = null;

    const uid = currentUser.uid;
    try {
      // 1. Delete mistakes subcollection
      const mistakesSnap = await getDocs(
        query(collection(db, 'users', uid, 'mistakes'), limit(500)),
      );
      if (!mistakesSnap.empty) {
        const batch = writeBatch(db);
        mistakesSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }

      // 2. Delete class memberships
      const membersSnap = await getDocs(
        query(collectionGroup(db, 'members'), where('uid', '==', uid), limit(100)),
      ).catch(() => null);
      if (membersSnap && !membersSnap.empty) {
        const batch = writeBatch(db);
        membersSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }

      // 3. Delete submissions & nudges & teacherRequests
      const subsSnap = await getDocs(
        query(collection(db, 'submissions'), where('studentUid', '==', uid), limit(200)),
      ).catch(() => null);
      if (subsSnap && !subsSnap.empty) {
        const batch = writeBatch(db);
        subsSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }

      const nudgesSnap = await getDocs(
        query(collection(db, 'nudges'), where('studentUid', '==', uid), limit(100)),
      ).catch(() => null);
      if (nudgesSnap && !nudgesSnap.empty) {
        const batch = writeBatch(db);
        nudgesSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }

      await deleteDoc(doc(db, 'teacherRequests', uid)).catch(() => undefined);
      await deleteDoc(doc(db, 'publicProfiles', uid)).catch(() => undefined);
      await deleteDoc(doc(db, 'users', uid));

      try {
        localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${uid}`);
        localStorage.removeItem(`hekayet_code_mistakes_${uid}`);
      } catch {
        // ignore storage cleanup errors
      }

      try {
        await deleteUser(currentUser);
      } catch {
        // If Firebase requires recent login for auth deletion, user data is deleted; sign out cleanly
        await signOut(auth);
      }
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : settings.locale === 'en'
            ? 'Failed to delete account data.'
            : 'تعذر حذف بيانات الحساب بالكامل.',
      };
    }
  }, [settings.locale]);

  const dismissSyncError = useCallback(() => setSyncError(null), []);

  const isAdmin = userRole === 'admin';
  const isTeacherOrAdmin = userRole === 'teacher' || userRole === 'admin';

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      isEmailVerified,
      authReady,
      authBusy,
      authError,
      clearAuthError,
      authModalOpen,
      setAuthModalOpen,
      progress,
      progressLoading,
      syncError,
      quotaExceeded,
      quotaUpgradeUrl: FIRESTORE_UPGRADE_URL,
      isOffline,
      settings,
      dict,
      activeLanguage,
      activeLangProgress,
      totalXp,
      userRole,
      isTeacherOrAdmin,
      isAdmin,
      nudges,
      refreshRole,
      markNudgeRead,
      setActiveLanguage,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshVerificationStatus,
      logout,
      updateSettings,
      toggleTheme,
      toggleLocale,
      saveProgress,
      awardBadge,
      recordActivityStreak,
      resetProgress,
      deleteAccountAndData,
      dismissSyncError,
    }),
    [
      user,
      isEmailVerified,
      authReady,
      authBusy,
      authError,
      clearAuthError,
      authModalOpen,
      progress,
      progressLoading,
      syncError,
      quotaExceeded,
      isOffline,
      settings,
      dict,
      activeLanguage,
      activeLangProgress,
      totalXp,
      userRole,
      isTeacherOrAdmin,
      isAdmin,
      nudges,
      refreshRole,
      markNudgeRead,
      setActiveLanguage,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshVerificationStatus,
      logout,
      updateSettings,
      toggleTheme,
      toggleLocale,
      saveProgress,
      awardBadge,
      recordActivityStreak,
      resetProgress,
      deleteAccountAndData,
      dismissSyncError,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
