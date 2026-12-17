import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { SplashScreen } from './components/common/SplashScreen';
import { TopNav } from './components/layout/TopNav';
import { StatusBanner } from './components/common/StatusBanner';
import { AuthModal } from './components/auth/AuthModal';
import { VerifyEmailGate } from './components/auth/VerifyEmailGate';
import { OnboardingWizard } from './components/onboarding/OnboardingWizard';
import { ProductTour } from './components/common/ProductTour';
import { LandingPage } from './features/landing/LandingPage';
import { TracksPage } from './features/tracks/TracksPage';
import { LevelMapPage } from './features/map/LevelMapPage';
import { LessonChatPage } from './features/lesson/LessonChatPage';
import { LevelTestPage } from './features/test/LevelTestPage';
import { PlacementTestPage } from './features/placement/PlacementTestPage';
import { ArenaPage } from './features/arena/ArenaPage';
import { ArenaTaskPage } from './features/arena/ArenaTaskPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { LeaderboardPage } from './features/leaderboard/LeaderboardPage';
import { ProfilePage } from './features/profile/ProfilePage';
import { PublicProfilePage } from './features/profile/PublicProfilePage';
import { SettingsPage } from './features/settings/SettingsPage';
import { PlaygroundPage } from './features/playground/PlaygroundPage';
import { ReviewPage } from './features/review/ReviewPage';
import { NotFoundPage } from './features/notfound/NotFoundPage';

const MistakeNotebookPage = lazy(() =>
  import('./features/mistakes/MistakeNotebookPage').then((m) => ({
    default: m.MistakeNotebookPage,
  })),
);
const MyCoursePage = lazy(() =>
  import('./features/tracks/MyCoursePage').then((m) => ({ default: m.MyCoursePage })),
);
const AssignmentsPage = lazy(() =>
  import('./features/teacher/AssignmentsPage').then((m) => ({ default: m.AssignmentsPage })),
);
const JoinClassPage = lazy(() =>
  import('./features/teacher/JoinClassPage').then((m) => ({ default: m.JoinClassPage })),
);
const TeacherApplyPage = lazy(() =>
  import('./features/teacher/TeacherApplyPage').then((m) => ({ default: m.TeacherApplyPage })),
);
const TeacherDashboardPage = lazy(() =>
  import('./features/teacher/TeacherDashboardPage').then((m) => ({
    default: m.TeacherDashboardPage,
  })),
);
const AdminPage = lazy(() =>
  import('./features/admin/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const PrivacyPage = lazy(() =>
  import('./features/privacy/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
);
const IcpcZonePage = lazy(() =>
  import('./features/icpc/IcpcZonePage').then((m) => ({ default: m.IcpcZonePage })),
);
const ResourcesPage = lazy(() =>
  import('./features/resources/ResourcesPage').then((m) => ({ default: m.ResourcesPage })),
);

function RouteSkeleton() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-12 space-y-4">
      <div className="h-8 w-56 rounded-xl bg-[var(--hc-surface)] animate-pulse" />
      <div className="h-44 rounded-2xl bg-[var(--hc-surface)] animate-pulse" />
    </div>
  );
}

function AppShell() {
  const { settings } = useApp();
  const location = useLocation();
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 1150);
    return () => clearTimeout(timer);
  }, []);

  return (
    <MotionConfig reducedMotion={settings.reduceMotion || settings.lowDataMode ? 'always' : 'user'}>
      <AnimatePresence>{showSplash && <SplashScreen key="splash" />}</AnimatePresence>
      <AuthModal />
      <VerifyEmailGate />
      <OnboardingWizard />
      <ProductTour />
      <div className="min-h-screen flex flex-col bg-[var(--hc-bg)] text-[var(--hc-text)]">
        <TopNav />
        <StatusBanner />
        <main className="flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="min-h-full"
            >
              <Suspense fallback={<RouteSkeleton />}>
                <Routes location={location}>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/tracks" element={<TracksPage />} />
                  <Route path="/my-course" element={<MyCoursePage />} />
                  <Route path="/map" element={<LevelMapPage />} />
                  <Route path="/map/:lang" element={<LevelMapPage />} />
                  <Route path="/lesson/:lessonId" element={<LessonChatPage />} />
                  <Route path="/lesson/:lang/:lessonId" element={<LessonChatPage />} />
                  <Route path="/test/:level" element={<LevelTestPage />} />
                  <Route path="/test/:lang/:level" element={<LevelTestPage />} />
                  <Route path="/placement/:lang" element={<PlacementTestPage />} />
                  <Route path="/arena" element={<ArenaPage />} />
                  <Route path="/arena/:lang/:taskId" element={<ArenaTaskPage />} />
                  <Route path="/playground" element={<PlaygroundPage />} />
                  <Route path="/review" element={<ReviewPage />} />
                  <Route path="/mistakes" element={<MistakeNotebookPage />} />
                  <Route path="/assignments" element={<AssignmentsPage />} />
                  <Route path="/join" element={<JoinClassPage />} />
                  <Route path="/join/:code" element={<JoinClassPage />} />
                  <Route path="/teacher-apply" element={<TeacherApplyPage />} />
                  <Route path="/teach" element={<TeacherDashboardPage />} />
                  <Route path="/admin" element={<AdminPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/icpc" element={<IcpcZonePage />} />
                  <Route path="/resources" element={<ResourcesPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/leaderboard" element={<LeaderboardPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/u/:uid" element={<PublicProfilePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
