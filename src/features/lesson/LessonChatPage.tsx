import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Eye,
  FastForward,
  HelpCircle,
  Lightbulb,
  Maximize2,
  MessageSquareText,
  Minimize2,
  Pause,
  Play,
  SkipForward,
  Sparkles,
  StickyNote,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { playSound } from '../../lib/soundEffects';
import { AskSirajDrawer } from '../../components/lesson/AskSirajDrawer';
import { useApp } from '../../context/AppContext';
import {
  getCurriculum,
  getLanguageMeta,
  getLessonById,
  getLevelTest,
  getNextLessonId,
  getValidationErrors,
  isLanguageComingSoon,
  SIRAJ_LOCKED_EXECUTION_MSG,
} from '../../lib/curriculumLoader';
import { addXpToProfile, getLanguageProgress } from '../../lib/progressUtils';
import { pyodideRunner, PyodideLoadStatus } from '../../lib/pyodideRunner';
import { getRunnerForLanguage, RunnerResult } from '../../lib/runners';
import { AutoPlaySpeed, LanguageId } from '../../types/user';
import {
  CodeChallengeStep,
  LessonStep,
  McqStep,
  PredictOutputStep,
} from '../../types/curriculum';
import { MistakeEntry } from '../../types/academic';
import {
  ERROR_PATTERN_GUIDES,
  findMatchingMistakeForConcept,
  logMistake,
  markMistakeConceptFixed,
  normalizeErrorToTaxonomy,
} from '../../lib/mistakeEngine';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { CodeWorkspaceEditor } from '../../components/editor/CodeWorkspaceEditor';
import { AnimatedNumber } from '../../components/common/AnimatedNumber';
import { PWAInstallButton } from '../../components/common/PWAInstallButton';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';
import {
  loadLessonBookmarks,
  loadLessonNotes,
  saveLessonNote,
  toggleLessonBookmark,
} from '../../lib/studyStorage';
import {
  getGuestCompletedSteps,
  getGuestLastLesson,
  getGuestTotalXp,
  markGuestLessonCompleted,
  markGuestStepCompleted,
  saveGuestLessonPosition,
} from '../../lib/guestProgress';

const VALID_LANGS: LanguageId[] = [
  'python',
  'javascript',
  'htmlcss',
  'sql',
  'cpp',
  'java',
  'csharp',
];

interface DynamicChatReaction {
  id: string;
  who: 'teacher' | 'student';
  mood: 'happy' | 'confused' | 'shocked' | 'proud' | 'thinking' | 'celebrating';
  text: string;
  afterStepIndex: number;
}

export function LessonChatPage() {
  const { lang: langParam, lessonId = '1.1' } = useParams();
  const navigate = useNavigate();
  const {
    user,
    progress,
    progressLoading,
    activeLanguage,
    setActiveLanguage,
    totalXp,
    settings,
    updateSettings,
    saveProgress,
    awardBadge,
    recordActivityStreak,
    setAuthModalOpen,
  } = useApp();

  const langId: LanguageId =
    langParam && VALID_LANGS.includes(langParam as LanguageId)
      ? (langParam as LanguageId)
      : activeLanguage || 'python';

  useEffect(() => {
    if (langParam && VALID_LANGS.includes(langParam as LanguageId) && langParam !== activeLanguage) {
      setActiveLanguage(langParam as LanguageId);
    }
  }, [langParam, activeLanguage, setActiveLanguage]);

  const isEn = settings.locale === 'en';
  const BackArrow = isEn ? ArrowLeft : ArrowRight;
  const NextArrow = isEn ? ArrowRight : ArrowLeft;
  const langMeta = getLanguageMeta(langId);
  const isExecutionLocked = isLanguageComingSoon(langId);
  const langProgress = progress ? getLanguageProgress(progress, langId) : null;

  const validationErrors = getValidationErrors();
  const lesson = useMemo(() => getLessonById(lessonId, langId), [lessonId, langId]);
  const curriculum = useMemo(() => getCurriculum(langId), [langId]);
  const nextLessonId = useMemo(() => getNextLessonId(lessonId, langId), [lessonId, langId]);
  const hasLevelTest = useMemo(
    () => (lesson ? Boolean(getLevelTest(lesson.level, langId)) : false),
    [lesson, langId],
  );
  const isLastLessonInLevel = useMemo(() => {
    if (!lesson) return false;
    const lvl = curriculum.levels.find((l) => l.level === lesson.level);
    if (!lvl) return false;
    const last = lvl.lessons[lvl.lessons.length - 1];
    return last?.id === lesson.id;
  }, [curriculum, lesson]);

  // Preload Pyodide lazily when entering a Python lesson (respect Low-Data Mode)
  const [pyodideStatus, setPyodideStatus] = useState<PyodideLoadStatus>(pyodideRunner.getStatus());
  const [runtimeConfirmed, setRuntimeConfirmed] = useState(!settings.lowDataMode);
  useEffect(() => {
    setRuntimeConfirmed(!settings.lowDataMode);
  }, [settings.lowDataMode]);

  useEffect(() => {
    if (langId !== 'python') return;
    const unsub = pyodideRunner.subscribe(setPyodideStatus);
    if (!settings.lowDataMode || runtimeConfirmed) {
      pyodideRunner.preload();
    }
    return unsub;
  }, [langId, settings.lowDataMode, runtimeConfirmed]);

  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [speed, setSpeed] = useState<AutoPlaySpeed>(settings.autoPlaySpeed);
  const [lessonCompletedNow, setLessonCompletedNow] = useState(false);
  const [guestTotalXp, setGuestTotalXp] = useState<number>(() => getGuestTotalXp());

  const [completedStepIndices, setCompletedStepIndices] = useState<Set<number>>(new Set());
  const [mcqSelected, setMcqSelected] = useState<Record<number, number>>({});
  const [predictInputs, setPredictInputs] = useState<Record<number, string>>({});
  const [predictError, setPredictError] = useState<Record<number, string>>({});

  const [editorCode, setEditorCode] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [hintsRevealed, setHintsRevealed] = useState(0);
  const [usedSolution, setUsedSolution] = useState(false);
  const [totalHintsUsedInLesson, setTotalHintsUsedInLesson] = useState(0);
  const [totalSolutionsUsedInLesson, setTotalSolutionsUsedInLesson] = useState(0);
  const [isRunningCode, setIsRunningCode] = useState(false);
  const [runResult, setRunResult] = useState<RunnerResult | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [collectedInputs, setCollectedInputs] = useState<string[]>([]);
  const [mobileEditorOpen, setMobileEditorOpen] = useState(true);
  const [sheetSnap, setSheetSnap] = useState<'peek' | 'half' | 'full'>('half');
  const [reactions, setReactions] = useState<DynamicChatReaction[]>([]);
  const [matchedMistakes, setMatchedMistakes] = useState<Record<number, MistakeEntry | null>>({});
  const [askSirajOpen, setAskSirajOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSavedToast, setNoteSavedToast] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const restoredLessonKeyRef = useRef<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lessonVisitKey = `${langId}:${lessonId}`;

  useEffect(() => {
    const uid = user?.uid ?? null;
    const marks = loadLessonBookmarks(uid);
    setIsBookmarked(marks.includes(lessonVisitKey));
    const notes = loadLessonNotes(uid);
    setNoteDraft(notes[lessonVisitKey]?.note ?? '');
    setNoteSavedToast(false);
  }, [lessonVisitKey, user?.uid]);

  useEffect(() => {
    setSpeed(settings.autoPlaySpeed);
  }, [settings.autoPlaySpeed]);

  useEffect(() => {
    if (!lesson) return;
    if (user && (progressLoading || !progress)) return;

    let initialStep = 0;
    let savedGuestSteps: number[] = [];
    if (user && langProgress && langProgress.lastLessonId === lesson.id) {
      initialStep = Math.max(0, Math.min(lesson.steps.length - 1, langProgress.lastStepIndex || 0));
    } else if (!user) {
      const guestLast = getGuestLastLesson(langId);
      if (guestLast && guestLast.lessonId === lesson.id) {
        initialStep = Math.max(0, Math.min(lesson.steps.length - 1, guestLast.stepIndex || 0));
      }
      savedGuestSteps = getGuestCompletedSteps(langId, lesson.id);
      setGuestTotalXp(getGuestTotalXp());
    }

    if (restoredLessonKeyRef.current !== lessonVisitKey) {
      restoredLessonKeyRef.current = lessonVisitKey;
      setCurrentStepIdx(initialStep);
      const preCompleted = new Set<number>(savedGuestSteps);
      for (let i = 0; i < initialStep; i++) {
        preCompleted.add(i);
      }
      setCompletedStepIndices(preCompleted);
      setLessonCompletedNow(false);
      setMcqSelected({});
      setPredictInputs({});
      setPredictError({});
      setReactions([]);
      setTotalHintsUsedInLesson(0);
      setTotalSolutionsUsedInLesson(0);
      setAutoPlay(false);
      recordActivityStreak();
    }
  }, [lesson, lessonVisitKey, user, progress, progressLoading, langProgress, langId, recordActivityStreak]);

  useEffect(() => {
    if (!lesson) {
      setMatchedMistakes({});
      return;
    }
    const nextMap: Record<number, MistakeEntry | null> = {};
    lesson.steps.forEach((s, idx) => {
      if (s.type === 'koko_repeats_mistake') {
        nextMap[idx] = findMatchingMistakeForConcept(user?.uid ?? null, langId, s.concept);
      }
    });
    setMatchedMistakes(nextMap);
  }, [lesson, user?.uid, langId]);

  const resolveEffectiveStep = useCallback(
    (step: LessonStep | null, idx: number): LessonStep | null => {
      if (!step) return null;
      if (step.type === 'koko_repeats_mistake') {
        return matchedMistakes[idx] ? step : step.fallbackStep;
      }
      return step;
    },
    [matchedMistakes],
  );

  const activeStep: LessonStep | null = useMemo(() => {
    if (!lesson || currentStepIdx >= lesson.steps.length) return null;
    return resolveEffectiveStep(lesson.steps[currentStepIdx], currentStepIdx);
  }, [lesson, currentStepIdx, resolveEffectiveStep]);

  const activeCodeChallenge: CodeChallengeStep | null = useMemo(() => {
    if (activeStep && activeStep.type === 'code_challenge') return activeStep;
    return null;
  }, [activeStep]);

  useEffect(() => {
    if (activeCodeChallenge) {
      setEditorCode(activeCodeChallenge.starterCode);
      setAttempts(0);
      setHintsRevealed(0);
      setUsedSolution(false);
      setRunResult(null);
      setPendingPrompt(null);
      setCollectedInputs([]);
      setMobileEditorOpen(true);
    }
  }, [currentStepIdx, activeCodeChallenge]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: settings.reduceMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [currentStepIdx, isTyping, reactions.length, lessonCompletedNow, settings.reduceMotion]);

  useEffect(() => {
    if (!lesson) return;
    if (restoredLessonKeyRef.current !== lessonVisitKey) return;
    if (lessonCompletedNow) return;
    const boundedStep = Math.min(currentStepIdx, lesson.steps.length - 1);

    if (!user) {
      saveGuestLessonPosition(langId, lesson.id, boundedStep);
      return;
    }

    if (!progress || !langProgress || progressLoading) return;
    if (
      langProgress.lastLessonId !== lesson.id ||
      langProgress.lastStepIndex !== boundedStep
    ) {
      saveProgress((prev) => {
        const lp = getLanguageProgress(prev, langId);
        return {
          ...prev,
          activeLanguage: langId,
          languages: {
            ...prev.languages,
            [langId]: {
              ...lp,
              level: Math.max(lp.level, lesson.level),
              lastLessonId: lesson.id,
              lastStepIndex: boundedStep,
            },
          },
        };
      });
    }
  }, [
    currentStepIdx,
    lesson,
    lessonVisitKey,
    user,
    progress,
    langProgress,
    progressLoading,
    langId,
    lessonCompletedNow,
    saveProgress,
  ]);

  const finishLesson = useCallback(() => {
    if (!lesson || lessonCompletedNow) return;
    setLessonCompletedNow(true);
    setAutoPlay(false);

    if (!settings.reduceMotion) {
      confetti({
        particleCount: 70,
        spread: 65,
        origin: { y: 0.7 },
      });
    }

    if (user && progress) {
      const lp = getLanguageProgress(progress, langId);
      const alreadyDone = lp.completedLessons.includes(lesson.id);
      const isTestedOut = (lp.testedOutLevels || []).includes(lesson.level);
      const earnedNoHints = totalHintsUsedInLesson === 0 && totalSolutionsUsedInLesson === 0;
      const nextCompleted = alreadyDone
        ? lp.completedLessons
        : [...lp.completedLessons, lesson.id];

      const nextBadges = [...progress.badges];
      if (earnedNoHints && !nextBadges.includes('no_hints_lesson')) {
        nextBadges.push('no_hints_lesson');
      }

      const nextTargetLesson = nextLessonId || lesson.id;
      const xpGain = isTestedOut ? 0 : alreadyDone ? 10 : BRAND.xp.lessonComplete;

      saveProgress(
        (prev) => {
          const updated = addXpToProfile(prev, langId, xpGain, () => ({
            completedLessons: nextCompleted,
            lastLessonId: nextTargetLesson,
            lastStepIndex: 0,
          }));
          return {
            ...updated,
            badges: nextBadges,
          };
        },
        true,
      );
    } else if (!user) {
      markGuestLessonCompleted(langId, lesson.id, BRAND.xp.lessonComplete, nextLessonId);
      setGuestTotalXp(getGuestTotalXp());
    }
  }, [
    lesson,
    lessonCompletedNow,
    settings.reduceMotion,
    user,
    progress,
    langId,
    totalHintsUsedInLesson,
    totalSolutionsUsedInLesson,
    nextLessonId,
    saveProgress,
  ]);

  const advanceStep = useCallback(() => {
    if (!lesson || isTyping || lessonCompletedNow) return;

    if (
      activeStep &&
      activeStep.type !== 'msg' &&
      activeStep.type !== 'koko_repeats_mistake' &&
      !completedStepIndices.has(currentStepIdx)
    ) {
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }

    if (currentStepIdx + 1 >= lesson.steps.length) {
      finishLesson();
      return;
    }

    const nextStep = resolveEffectiveStep(lesson.steps[currentStepIdx + 1], currentStepIdx + 1);
    if (nextStep && (nextStep.type === 'msg' || nextStep.type === 'koko_repeats_mistake') && !settings.reduceMotion && !settings.lowDataMode) {
      setIsTyping(true);
      const delay = Math.round(420 / speed);
      setTimeout(() => {
        setIsTyping(false);
        setCurrentStepIdx((idx) => idx + 1);
      }, delay);
    } else {
      setCurrentStepIdx((idx) => idx + 1);
    }
  }, [
    lesson,
    isTyping,
    lessonCompletedNow,
    activeStep,
    currentStepIdx,
    completedStepIndices,
    finishLesson,
    resolveEffectiveStep,
    settings.reduceMotion,
    settings.lowDataMode,
    speed,
  ]);

  useEffect(() => {
    if (!autoPlay || !activeStep || activeStep.type !== 'msg' || isTyping || lessonCompletedNow) {
      return;
    }
    const timer = setTimeout(() => {
      advanceStep();
    }, Math.round(1800 / speed));
    return () => clearTimeout(timer);
  }, [autoPlay, activeStep, isTyping, lessonCompletedNow, speed, advanceStep]);

  const handleSkipDialogue = () => {
    if (!lesson || lessonCompletedNow) return;
    if (activeStep && activeStep.type !== 'msg' && !completedStepIndices.has(currentStepIdx)) {
      return;
    }
    setAutoPlay(false);
    setIsTyping(false);
    for (let i = currentStepIdx + 1; i < lesson.steps.length; i++) {
      if (lesson.steps[i].type !== 'msg') {
        setCurrentStepIdx(i);
        return;
      }
    }
    setCurrentStepIdx(lesson.steps.length - 1);
  };

  const addReaction = (
    who: 'teacher' | 'student',
    mood: DynamicChatReaction['mood'],
    text: string,
    stepIdx: number,
  ) => {
    setReactions((prev) => [
      ...prev,
      {
        id: `${stepIdx}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        who,
        mood,
        text,
        afterStepIndex: stepIdx,
      },
    ]);
  };

  const handleSelectMcq = (stepIdx: number, step: McqStep, optionIdx: number) => {
    if (completedStepIndices.has(stepIdx)) return;
    setMcqSelected((prev) => ({ ...prev, [stepIdx]: optionIdx }));
    if (optionIdx === step.correctIndex) {
      setCompletedStepIndices((prev) => new Set(prev).add(stepIdx));
      if (user) {
        saveProgress((prev) => addXpToProfile(prev, langId, 10));
      } else if (lesson) {
        markGuestStepCompleted(langId, lesson.id, stepIdx, 10);
        setGuestTotalXp(getGuestTotalXp());
      }
      void markMistakeConceptFixed(user?.uid ?? null, langId, lesson?.id || '');
    } else {
      void logMistake(user?.uid ?? null, {
        language: langId,
        sourceType: 'lesson',
        lessonId: lesson?.id,
        concepts: lesson?.concepts || [],
        errorType: 'MCQConceptGap',
        errorMessage: step.question,
        codeSnippet: step.options[optionIdx] || '',
      });
    }
  };

  const handleSubmitPredict = (stepIdx: number, step: PredictOutputStep) => {
    if (completedStepIndices.has(stepIdx)) return;
    const raw = (predictInputs[stepIdx] ?? '').replace(/\r\n/g, '\n').trim();
    const expected = step.expected.replace(/\r\n/g, '\n').trim();

    if (raw === expected) {
      setPredictError((prev) => ({ ...prev, [stepIdx]: '' }));
      setCompletedStepIndices((prev) => new Set(prev).add(stepIdx));
      if (user) {
        saveProgress((prev) => addXpToProfile(prev, langId, 10));
      } else if (lesson) {
        markGuestStepCompleted(langId, lesson.id, stepIdx, 10);
        setGuestTotalXp(getGuestTotalXp());
      }
      void markMistakeConceptFixed(user?.uid ?? null, langId, lesson?.id || '');
    } else {
      void logMistake(user?.uid ?? null, {
        language: langId,
        sourceType: 'lesson',
        lessonId: lesson?.id,
        concepts: lesson?.concepts || [],
        errorType: 'LogicError',
        errorMessage: `Predict mismatch (typed "${raw.slice(0, 60)}")`,
        codeSnippet: step.code,
      });
      setPredictError((prev) => ({
        ...prev,
        [stepIdx]: isEn
          ? 'Close! Watch spacing and line breaks (each printed line goes on its own line) and try again.'
          : 'قريب! ركز في المسافات والسطور الجديدة (كل سطر مخرجات في سطر لوحده) وجرب تاني.',
      }));
    }
  };

  // Interactive free run (Python stdin support)
  const handleInteractiveRun = async (customStdin?: string[]) => {
    if (isRunningCode) return;
    setIsRunningCode(true);
    setPendingPrompt(null);
    const stdinToUse = customStdin ?? [];
    if (!customStdin) setCollectedInputs([]);

    const res = await pyodideRunner.runCode(editorCode, {
      interactive: true,
      stdinLines: stdinToUse,
    });

    setRunResult({
      passed: res.ok,
      ok: res.ok,
      stdout: res.stdout,
      stderr: res.stderr,
      friendlyError: res.friendlyError,
      timedOut: Boolean(res.timedOut),
      passedTests: res.ok ? 1 : 0,
      totalTests: 0,
      needsInputPrompt: res.needsInputPrompt,
    });
    setIsRunningCode(false);

    if (res.needsInputPrompt !== undefined) {
      setPendingPrompt(res.needsInputPrompt);
    } else if (res.ok && user) {
      awardBadge('first_run');
    }
  };

  const handleSubmitPromptInput = async (val: string) => {
    const nextInputs = [...collectedInputs, val];
    setCollectedInputs(nextInputs);
    await handleInteractiveRun(nextInputs);
  };

  // Run and auto-grade code challenge across any language runner
  const handleRunAndGrade = useCallback(async () => {
    if (!activeCodeChallenge || isRunningCode || isExecutionLocked) return;
    setIsRunningCode(true);
    setPendingPrompt(null);

    const runner = getRunnerForLanguage(langId);
    const res = await runner.run(editorCode, activeCodeChallenge.tests, undefined, 5000, {
      setupSql: activeCodeChallenge.setupSql,
    });

    setRunResult(res);
    setIsRunningCode(false);

    if (user && !res.timedOut) {
      awardBadge('first_run');
    }

    if (res.passed) {
      playSound('success', settings.sound);
      void markMistakeConceptFixed(user?.uid ?? null, langId, lesson?.id || '');
      const alreadyDone = completedStepIndices.has(currentStepIdx);
      setCompletedStepIndices((prev) => new Set(prev).add(currentStepIdx));

      if (!alreadyDone) {
        let bonus = attempts === 0 ? BRAND.xp.challengeFirstTry : 10;
        bonus -= hintsRevealed * BRAND.xp.hintPenalty;
        if (usedSolution) bonus -= BRAND.xp.solutionPenalty;
        bonus = Math.max(5, bonus);

        if (user) {
          const isTestedOut = (langProgress?.testedOutLevels || []).includes(lesson?.level || 1);
          saveProgress((prev) => {
            const nextBadges = [...prev.badges];
            if (!nextBadges.includes('first_fix')) nextBadges.push('first_fix');
            if (!nextBadges.includes('first_run')) nextBadges.push('first_run');
            const updated = addXpToProfile(prev, langId, isTestedOut ? 0 : bonus);
            return {
              ...updated,
              badges: nextBadges,
            };
          });
        } else if (lesson) {
          markGuestStepCompleted(langId, lesson.id, currentStepIdx, bonus);
          setGuestTotalXp(getGuestTotalXp());
        }

        activeCodeChallenge.successMsgs.forEach((msg, i) => {
          const isTeacher = msg.startsWith('الأستاذ') || i % 2 === 1;
          addReaction(
            isTeacher ? 'teacher' : 'student',
            'celebrating',
            msg.replace(/^(كوكو:|الأستاذ سراج:)\s*/, ''),
            currentStepIdx,
          );
        });
      }
    } else {
      playSound('error', settings.sound);
      const normalizedErr = normalizeErrorToTaxonomy({
        language: langId,
        rawError: res.friendlyError?.rawTraceback || res.stderr,
        errorTypeHint: res.friendlyError?.titleAr,
        timedOut: Boolean(res.timedOut),
      });
      void logMistake(user?.uid ?? null, {
        language: langId,
        sourceType: 'lesson',
        lessonId: lesson?.id,
        concepts: lesson?.concepts || [],
        errorType: normalizedErr,
        errorMessage:
          res.friendlyError?.rawTraceback ||
          res.stderr ||
          res.friendlyError?.titleAr ||
          'Output mismatch',
        codeSnippet: editorCode,
      });
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      const failPool = activeCodeChallenge.failMsgs;
      const picked = failPool[(nextAttempts - 1) % failPool.length];
      const isTeacher = picked.startsWith('الأستاذ');
      addReaction(
        isTeacher ? 'teacher' : 'student',
        res.timedOut ? 'shocked' : 'confused',
        picked.replace(/^(كوكو:|الأستاذ سراج:)\s*/, ''),
        currentStepIdx,
      );
    }
  }, [
    activeCodeChallenge,
    attempts,
    awardBadge,
    completedStepIndices,
    currentStepIdx,
    editorCode,
    hintsRevealed,
    isRunningCode,
    langId,
    langProgress?.testedOutLevels,
    lesson?.concepts,
    lesson?.id,
    lesson?.level,
    saveProgress,
    settings.sound,
    usedSolution,
    user,
  ]);

  // Keyboard shortcuts: Ctrl/Cmd+Enter runs code; Space/Enter advances dialogue when not editing text
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && activeCodeChallenge) {
        e.preventDefault();
        void handleRunAndGrade();
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isEditing =
        tag === 'input' ||
        tag === 'textarea' ||
        Boolean(target?.closest('.cm-editor')) ||
        Boolean(target?.isContentEditable);
      if (isEditing) return;

      if (e.key === ' ' && activeStep?.type === 'msg' && !lessonCompletedNow) {
        e.preventDefault();
        advanceStep();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCodeChallenge, activeStep, advanceStep, handleRunAndGrade, lessonCompletedNow]);

  const handleRevealHint = () => {
    if (!activeCodeChallenge || hintsRevealed >= 3) return;
    if (hintsRevealed === 0) {
      void logMistake(user?.uid ?? null, {
        language: langId,
        sourceType: 'lesson',
        lessonId: lesson?.id,
        concepts: lesson?.concepts || [],
        errorType: 'HintNeeded',
        errorMessage: activeCodeChallenge.title || lesson?.title || 'Hint requested',
        codeSnippet: editorCode,
      });
    }
    setHintsRevealed((h) => h + 1);
    setTotalHintsUsedInLesson((t) => t + 1);
  };

  const handleShowSolution = () => {
    if (!activeCodeChallenge || attempts < 3) return;
    setUsedSolution(true);
    setTotalSolutionsUsedInLesson((t) => t + 1);
    setEditorCode(activeCodeChallenge.solutionCode);
  };

  if (validationErrors.length > 0) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <div className="rounded-2xl p-6 bg-rose-500/10 border border-rose-500/30 space-y-3">
          <h1 className="text-lg font-bold text-rose-700 dark:text-rose-400">
            {isEn ? 'Curriculum Validation Error' : 'خطأ في التحقق من ملفات المنهج'}
          </h1>
          {validationErrors.map((err, i) => (
            <pre
              key={i}
              dir="ltr"
              className="text-xs font-mono text-rose-800 dark:text-rose-200 whitespace-pre-wrap"
            >
              {err.message}
            </pre>
          ))}
        </div>
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-5">
        <CharacterAvatar who="student" mood="confused" size={72} className="mx-auto" />
        <h1 className="text-2xl font-extrabold text-[var(--hc-text)]">
          {isEn ? 'This lesson is coming soon or not found!' : 'الدرس ده لسه قريباً أو غير موجود!'}
        </h1>
        <p className="text-sm text-[var(--hc-muted)]">
          {isEn
            ? `Head back to the ${langMeta.nameEn} map to pick an available lesson and keep the story going.`
            : `ارجع لخريطة ${langMeta.nameAr} عشان تختار درس متاح وتكمل الحكاية.`}
        </p>
        <Link
          to={`/map/${langId}`}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-bold text-sm"
        >
          <BackArrow className="w-4 h-4" aria-hidden="true" />
          <span>{isEn ? 'Back to Learning Map' : 'العودة لخريطة التعلم'}</span>
        </Link>
      </div>
    );
  }

  const visibleSteps = lesson.steps.slice(0, currentStepIdx + 1);
  const progressPercent = lessonCompletedNow
    ? 100
    : Math.round(((currentStepIdx + 1) / lesson.steps.length) * 100);
  const isWaitingForChallenge =
    activeStep !== null &&
    activeStep.type !== 'msg' &&
    activeStep.type !== 'koko_repeats_mistake' &&
    !(isExecutionLocked && activeStep.type === 'code_challenge') &&
    !completedStepIndices.has(currentStepIdx);

  const showEditorPanel = activeCodeChallenge !== null;

  return (
    <div
      className={`${
        focusMode ? 'max-w-full px-3 sm:px-8 py-3' : 'max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6'
      } flex flex-col min-h-[calc(100vh-4.5rem)] transition-all`}
    >
      {/* Lesson Top Control Bar */}
      <div className="rounded-2xl p-3.5 sm:px-5 sm:py-3.5 hc-glass mb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to={`/map/${langId}`}
              aria-label={isEn ? 'Back to level map' : 'العودة لخريطة المستويات'}
              className="w-9 h-9 rounded-xl bg-[var(--hc-surface-2)] flex items-center justify-center text-[var(--hc-text)] hover:brightness-110 transition-all shrink-0"
            >
              <BackArrow className="w-4 h-4" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[var(--hc-muted)]">
                <span className="font-bold text-[var(--hc-cyan)]">
                  {isEn ? langMeta.nameEn : langMeta.nameAr}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  {isEn ? `Level ${lesson.level}` : `المستوى ${lesson.level}`}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  {isEn ? `Lesson ${lesson.id}` : `الدرس ${lesson.id}`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{isEn ? `${lesson.estMinutes} min` : `${lesson.estMinutes} دقائق`}</span>
              </div>
              <h1 className="text-sm sm:text-base font-extrabold text-[var(--hc-text)] truncate">
                {lesson.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {user ? (
              <div className="px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-cyan)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <AnimatedNumber value={totalXp} /> XP
              </div>
            ) : (
              <div className="px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-cyan)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <AnimatedNumber value={guestTotalXp} /> XP
                <span className="text-[10px] text-[var(--hc-muted)] font-semibold">
                  ({isEn ? 'Browser' : 'محلي'})
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const updated = toggleLessonBookmark(langId, lessonId, user?.uid ?? null);
                setIsBookmarked(updated.includes(lessonVisitKey));
              }}
              aria-pressed={isBookmarked}
              aria-label={isEn ? 'Bookmark lesson' : 'حفظ الدرس في المفضلة'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                isBookmarked
                  ? 'bg-cyan-500/20 text-[var(--hc-cyan)] border border-cyan-500/35'
                  : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden md:inline">
                {isEn ? (isBookmarked ? 'Saved' : 'Save') : isBookmarked ? 'محفوظ' : 'حفظ'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setNotesOpen(true)}
              aria-label={isEn ? 'Lesson notes' : 'ملاحظاتي على الدرس'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                noteDraft.trim()
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                  : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{isEn ? 'Notes' : 'ملاحظات'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAskSirajOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-violet-500/15 text-violet-700 dark:text-violet-300 hover:bg-violet-500/25 transition-colors whitespace-nowrap"
            >
              <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? 'Ask Siraj' : 'اسأل سراج'}</span>
            </button>

            <button
              type="button"
              onClick={() => setFocusMode((v) => !v)}
              aria-pressed={focusMode}
              aria-label={isEn ? 'Toggle focus mode' : 'وضع التركيز'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                focusMode
                  ? 'hc-gradient-bg font-bold'
                  : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
              }`}
            >
              {focusMode ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{isEn ? 'Focus' : 'تركيز'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              aria-pressed={autoPlay}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                autoPlay
                  ? 'hc-gradient-bg'
                  : 'bg-[var(--hc-surface-2)] text-[var(--hc-text)] hover:brightness-110'
              }`}
            >
              {autoPlay ? (
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isEn ? 'Auto-Play' : 'تشغيل تلقائي'}</span>
            </button>

            <div
              className="inline-flex items-center rounded-xl bg-[var(--hc-surface-2)] p-0.5 text-[11px] font-mono font-bold"
              role="group"
              aria-label={isEn ? 'Dialogue speed' : 'سرعة الحوار'}
            >
              {([1, 1.5, 2] as AutoPlaySpeed[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`px-2 py-1 rounded-lg transition-colors ${
                    speed === s
                      ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                      : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleSkipDialogue}
              disabled={isWaitingForChallenge || lessonCompletedNow}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? 'Skip Dialogue' : 'تخطي الحوار'}</span>
            </button>
          </div>
        </div>

        <div
          className="h-1.5 w-full rounded-full bg-[var(--hc-surface-2)] overflow-hidden"
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={isEn ? 'Lesson progress' : 'تقدم الدرس'}
        >
          <div
            className="h-full hc-gradient-bg transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {!user && (
        <div className="rounded-xl px-4 py-2.5 mb-4 bg-cyan-500/10 border border-cyan-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--hc-text)] font-medium">
            {isEn
              ? 'Guest Trial: Your progress stays in this browser only. Sign in anytime to unlock cloud sync, Arena XP, and certificates.'
              : 'وضع التجربة بدون تسجيل: تقدمك محفوظ في هذا المتصفح فقط. سجّل دخولك في أي وقت لحفظ تقدمك وفتح الساحة والشهادات.'}
          </span>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-3 py-1.5 rounded-lg hc-gradient-bg font-extrabold text-xs shrink-0"
          >
            {isEn ? 'Sign in' : 'تسجيل الدخول'}
          </button>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            showEditorPanel ? 'lg:col-span-6 pb-24 lg:pb-0' : 'lg:col-span-8 lg:col-start-3'
          } flex flex-col rounded-2xl border border-[var(--hc-border)] bg-[var(--hc-surface)]/75 overflow-hidden`}
        >
          <div
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchEnd={(e) => {
              const start = touchStartRef.current;
              touchStartRef.current = null;
              const t = e.changedTouches[0];
              if (!start || !t) return;
              const dx = t.clientX - start.x;
              const dy = Math.abs(t.clientY - start.y);
              if (Math.abs(dx) > 55 && dy < 45 && !isWaitingForChallenge && !lessonCompletedNow) {
                advanceStep();
              }
            }}
            onClick={() => {
              if (!isWaitingForChallenge && !lessonCompletedNow) {
                advanceStep();
              }
            }}
            className="p-4 sm:p-6 space-y-4 max-h-[65vh] overflow-y-auto cursor-pointer"
          >
            {visibleSteps.map((rawStep, idx) => {
              const step = resolveEffectiveStep(rawStep, idx) ?? rawStep;
              const matchedMistake =
                rawStep.type === 'koko_repeats_mistake' ? matchedMistakes[idx] : null;
              const stepReactions = reactions.filter((r) => r.afterStepIndex === idx);
              return (
                <div key={idx} className="space-y-3">
                  {step.type === 'koko_repeats_mistake' && matchedMistake && (
                    <div className="space-y-3">
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex items-start gap-3 flex-row-reverse"
                      >
                        <CharacterAvatar who="student" mood="confused" size={44} />
                        <div className="max-w-[84%] rounded-2xl p-4 text-sm leading-relaxed border bg-violet-500/12 border-violet-500/25 text-[var(--hc-text)]">
                          <p className="text-xs font-bold mb-1 text-[var(--hc-muted)]">
                            {isEn ? BRAND.characters.student.nameEn : BRAND.characters.student.name}
                          </p>
                          <p>
                            {isEn
                              ? `Wait Prof. Siraj! I tried this earlier and hit ${matchedMistake.errorType}:`
                              : `يا أستاذ سراج! أنا جربت الكود ده قبل كده وطلعلي ${matchedMistake.errorType}:`}
                          </p>
                          <pre
                            dir="ltr"
                            className="mt-2 p-2.5 rounded-xl bg-slate-950 text-rose-300 font-mono text-xs text-left overflow-x-auto"
                          >
                            {matchedMistake.codeSnippet}
                          </pre>
                        </div>
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex items-start gap-3"
                      >
                        <CharacterAvatar who="teacher" mood="proud" size={44} />
                        <div className="max-w-[84%] rounded-2xl p-4 text-sm leading-relaxed border bg-[var(--hc-surface-2)]/90 border-cyan-500/35 text-[var(--hc-text)]">
                          <p className="text-xs font-bold mb-1 text-[var(--hc-cyan)]">
                            {isEn ? BRAND.characters.teacher.nameEn : BRAND.characters.teacher.name}
                          </p>
                          <p className="font-bold text-amber-600 dark:text-amber-300 mb-1">
                            {isEn
                              ? 'This is the exact same mistake you hit earlier!'
                              : 'ده نفس الغلط اللي وقعت فيه قبل كده!'}
                          </p>
                          <p className="text-xs sm:text-sm">
                            {ERROR_PATTERN_GUIDES[matchedMistake.errorType]?.[
                              isEn ? 'fixPatternEn' : 'fixPatternAr'
                            ] ??
                              ERROR_PATTERN_GUIDES.LogicError[
                                isEn ? 'fixPatternEn' : 'fixPatternAr'
                              ]}
                          </p>
                        </div>
                      </motion.div>
                    </div>
                  )}

                  {step.type === 'msg' && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      className={`flex items-start gap-3 ${
                        step.who === 'teacher' ? '' : 'flex-row-reverse'
                      }`}
                    >
                      <CharacterAvatar who={step.who} mood={step.mood} size={44} />
                      <div
                        className={`max-w-[84%] rounded-2xl p-4 text-sm sm:text-[15px] leading-relaxed border ${
                          step.who === 'teacher'
                            ? 'bg-[var(--hc-surface-2)]/90 border-cyan-500/25 text-[var(--hc-text)]'
                            : 'bg-violet-500/12 border-violet-500/25 text-[var(--hc-text)]'
                        }`}
                      >
                        <p className="text-xs font-bold mb-1 text-[var(--hc-muted)]">
                          {step.who === 'teacher'
                            ? isEn
                              ? BRAND.characters.teacher.nameEn
                              : BRAND.characters.teacher.name
                            : isEn
                              ? BRAND.characters.student.nameEn
                              : BRAND.characters.student.name}
                        </p>
                        <p className="whitespace-pre-line">{step.text}</p>
                        {step.codeSnippet && (
                          <pre
                            dir="ltr"
                            className="mt-2.5 p-3 rounded-xl bg-slate-950 text-cyan-300 font-mono text-xs text-left overflow-x-auto"
                          >
                            {step.codeSnippet}
                          </pre>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {step.type === 'mcq' && (
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-2xl p-5 bg-[var(--hc-surface-2)]/70 border border-cyan-500/25 space-y-3.5 cursor-default"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-[var(--hc-cyan)]">
                        <HelpCircle className="w-4 h-4" aria-hidden="true" />
                        <span>{isEn ? 'Quick Quiz' : 'سؤال سريع'}</span>
                      </div>
                      <p className="text-sm sm:text-base font-bold text-[var(--hc-text)]">
                        {step.question}
                      </p>
                      <div className="space-y-2">
                        {step.options.map((opt, optIdx) => {
                          const chosen = mcqSelected[idx];
                          const isChosen = chosen === optIdx;
                          const isDone = completedStepIndices.has(idx);
                          const isCorrectOpt = optIdx === step.correctIndex;

                          let btnStyle =
                            'bg-[var(--hc-surface)] border-[var(--hc-border)] hover:border-cyan-400/50';
                          if (isChosen && isCorrectOpt) {
                            btnStyle =
                              'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-300';
                          } else if (isChosen && !isCorrectOpt) {
                            btnStyle =
                              'bg-rose-500/15 border-rose-500 text-rose-800 dark:text-rose-300';
                          } else if (isDone && isCorrectOpt) {
                            btnStyle = 'bg-emerald-500/15 border-emerald-500';
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={isDone}
                              onClick={() => handleSelectMcq(idx, step, optIdx)}
                              className={`w-full text-start px-4 py-3 rounded-xl border text-sm font-medium transition-all flex items-center justify-between gap-3 ${btnStyle}`}
                            >
                              <span>{opt}</span>
                              {isChosen && isCorrectOpt && (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              )}
                              {isChosen && !isCorrectOpt && (
                                <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {mcqSelected[idx] !== undefined &&
                        mcqSelected[idx] !== step.correctIndex &&
                        !completedStepIndices.has(idx) && (
                          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                            {isEn
                              ? 'Not quite — try another option!'
                              : 'مش الاختيار ده — جرب اختيار تاني يا بطل!'}
                          </p>
                        )}
                      {completedStepIndices.has(idx) && (
                        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed">
                          {step.explanation}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {step.type === 'predict_output' && (
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-2xl p-5 bg-[var(--hc-surface-2)]/70 border border-violet-500/30 space-y-3.5 cursor-default"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-violet-700 dark:text-violet-400">
                        <Terminal className="w-4 h-4" aria-hidden="true" />
                        <span>{isEn ? 'Predict Output' : 'توقّع المخرجات'}</span>
                      </div>
                      <p className="text-sm font-bold text-[var(--hc-text)]">
                        {isEn
                          ? 'Before running this snippet, what will appear in the output?'
                          : 'قبل ما نشغل الكود، تتوقع إيه اللي هيظهر على الشاشة؟'}
                      </p>
                      <pre
                        dir="ltr"
                        className="p-3.5 rounded-xl bg-slate-950 text-cyan-300 font-mono text-xs sm:text-sm text-left overflow-x-auto"
                      >
                        {step.code}
                      </pre>
                      <div className="space-y-2">
                        <textarea
                          dir="ltr"
                          rows={2}
                          disabled={completedStepIndices.has(idx)}
                          value={predictInputs[idx] ?? ''}
                          onChange={(e) =>
                            setPredictInputs((prev) => ({ ...prev, [idx]: e.target.value }))
                          }
                          placeholder={isEn ? 'Type expected output here...' : 'اكتب الناتج المتوقع هنا...'}
                          aria-label={isEn ? 'Expected output for the code' : 'الناتج المتوقع للكود'}
                          className="w-full rounded-xl p-3 bg-[var(--hc-surface)] border border-[var(--hc-border)] font-mono text-xs sm:text-sm text-left text-[var(--hc-text)] focus:outline-none focus:border-[var(--hc-cyan)]"
                        />
                        {!completedStepIndices.has(idx) && (
                          <button
                            type="button"
                            onClick={() => handleSubmitPredict(idx, step)}
                            className="px-4 py-2 rounded-xl hc-gradient-bg font-bold text-xs hover:brightness-110"
                          >
                            {isEn ? 'Check Prediction' : 'تحقق من توقعي'}
                          </button>
                        )}
                      </div>
                      {predictError[idx] && !completedStepIndices.has(idx) && (
                        <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                          {predictError[idx]}
                        </p>
                      )}
                      {completedStepIndices.has(idx) && (
                        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed">
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            {isEn ? 'Correct! ' : 'إجابة صحيحة! '}
                          </span>
                          {step.explanation}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {step.type === 'code_challenge' && (
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-2xl p-5 hc-gradient-border bg-[var(--hc-surface-2)]/70 space-y-3 cursor-default"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-[var(--hc-cyan)]">
                          <Code2 className="w-4 h-4" aria-hidden="true" />
                          <span>{step.title || (isEn ? 'Hands-on Coding Challenge' : 'تحدي برمجي عملي')}</span>
                        </div>
                        {completedStepIndices.has(idx) ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                            <span>{isEn ? 'Solved!' : 'تم الحل!'}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setMobileEditorOpen(true)}
                            className="lg:hidden text-xs font-bold text-[var(--hc-cyan)] underline"
                          >
                            {isEn ? 'Open Editor' : 'افتح المحرر'}
                          </button>
                        )}
                      </div>
                      <p className="text-sm sm:text-base font-semibold text-[var(--hc-text)] leading-relaxed">
                        {step.prompt}
                      </p>
                    </motion.div>
                  )}

                  {stepReactions.map((r) => (
                    <motion.div
                      key={r.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex items-start gap-3 ${
                        r.who === 'teacher' ? '' : 'flex-row-reverse'
                      }`}
                    >
                      <CharacterAvatar who={r.who} mood={r.mood} size={40} />
                      <div
                        className={`max-w-[84%] rounded-2xl p-3.5 text-sm leading-relaxed border ${
                          r.mood === 'celebrating'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-[var(--hc-text)]'
                            : 'bg-amber-500/10 border-amber-500/30 text-[var(--hc-text)]'
                        }`}
                      >
                        <p className="text-xs font-bold mb-1 text-[var(--hc-muted)]">
                          {r.who === 'teacher'
                            ? isEn
                              ? BRAND.characters.teacher.nameEn
                              : BRAND.characters.teacher.name
                            : isEn
                              ? BRAND.characters.student.nameEn
                              : BRAND.characters.student.name}
                        </p>
                        <p>{r.text}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              );
            })}

            {isTyping && (
              <div className="flex items-center gap-2.5 text-xs text-[var(--hc-muted)] py-1">
                <span className="inline-flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--hc-cyan)] animate-bounce" />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[var(--hc-violet)] animate-bounce"
                    style={{ animationDelay: '0.15s' }}
                  />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[var(--hc-magenta)] animate-bounce"
                    style={{ animationDelay: '0.3s' }}
                  />
                </span>
                <span>{isEn ? 'Typing...' : 'جاري الكتابة...'}</span>
              </div>
            )}

            {lessonCompletedNow && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={(e) => e.stopPropagation()}
                className="rounded-2xl p-6 bg-gradient-to-br from-emerald-500/15 via-cyan-500/10 to-violet-500/15 border border-emerald-500/35 space-y-4 text-center cursor-default"
              >
                <div className="flex justify-center gap-3">
                  <CharacterAvatar who="teacher" mood="celebrating" size={56} />
                  <CharacterAvatar who="student" mood="celebrating" size={56} />
                </div>
                <h2 className="text-xl font-black text-[var(--hc-text)]">
                  {isEn
                    ? `Awesome work! You completed Lesson ${lesson.id} 🎉`
                    : `عاش يا بطل! خلصت الدرس ${lesson.id} 🎉`}
                </h2>
                <p className="text-sm text-[var(--hc-muted)]">
                  {user
                    ? isEn
                      ? 'Your progress and XP have been saved to your account.'
                      : 'تم حفظ تقدمك وإضافة نقاط الخبرة إلى حسابك تلقائياً.'
                    : isEn
                      ? 'Sign in to save your XP and sync progress across devices.'
                      : 'سجّل دخولك عشان تحفظ نقاطك وتتقدم عبر الأجهزة.'}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  {!user && (
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[var(--hc-text)]"
                    >
                      {isEn ? 'Sign in to save progress' : 'سجّل لحفظ التقدم'}
                    </button>
                  )}

                  {isLastLessonInLevel && hasLevelTest ? (
                    <Link
                      to={`/test/${langId}/${lesson.level}`}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-extrabold text-white bg-gradient-to-l from-violet-600 to-fuchsia-600 hover:brightness-110"
                    >
                      <span>
                        {isEn
                          ? `Start Level ${lesson.level} Test`
                          : `ابدأ اختبار المستوى ${lesson.level}`}
                      </span>
                      <NextArrow className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  ) : nextLessonId ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/lesson/${langId}/${nextLessonId}`)}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-extrabold hc-gradient-bg hover:brightness-110"
                    >
                      <span>
                        {isEn
                          ? `Next Lesson (${nextLessonId})`
                          : `الدرس التالي (${nextLessonId})`}
                      </span>
                      <NextArrow className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : null}

                  {isExecutionLocked && <NotifyTrackButton langId={langId} size="md" />}

                  <Link
                    to={`/map/${langId}`}
                    className="px-4 py-2.5 rounded-xl text-sm font-bold bg-[var(--hc-surface-2)] text-[var(--hc-text)]"
                  >
                    {isEn ? 'Back to Learning Map' : 'العودة لخريطة التعلم'}
                  </Link>
                </div>

                <div className="pt-2 flex justify-center">
                  <PWAInstallButton />
                </div>
              </motion.div>
            )}

            <div ref={chatEndRef} />
          </div>

          {!lessonCompletedNow && (
            <div className="px-4 py-3 border-t border-[var(--hc-border)] bg-[var(--hc-surface-2)]/50 flex items-center justify-between gap-3">
              <p className="text-xs text-[var(--hc-muted)]">
                {isExecutionLocked && activeStep?.type === 'code_challenge'
                  ? isEn
                    ? SIRAJ_LOCKED_EXECUTION_MSG.en
                    : SIRAJ_LOCKED_EXECUTION_MSG.ar
                  : isWaitingForChallenge
                    ? isEn
                      ? 'Complete the current challenge to continue (Ctrl+Enter to run code)'
                      : 'أكمل التحدي الحالي للمتابعة (Ctrl+Enter لتشغيل الكود)'
                    : isEn
                      ? 'Click anywhere in the chat or press Next to continue'
                      : 'اضغط في أي مكان في المحادثة أو زر التالي للمتابعة'}
              </p>

              <button
                type="button"
                onClick={advanceStep}
                disabled={isWaitingForChallenge || isTyping}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs sm:text-sm font-extrabold hc-gradient-bg hover:brightness-110 disabled:opacity-40 transition-all shrink-0 whitespace-nowrap"
              >
                <span>
                  {currentStepIdx + 1 >= lesson.steps.length
                    ? isEn
                      ? 'Finish Lesson'
                      : 'إنهاء الدرس'
                    : isEn
                      ? 'Next'
                      : 'التالي'}
                </span>
                <SkipForward className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Code Editor Panel */}
        <AnimatePresence>
          {activeCodeChallenge && (
            <>
              {!mobileEditorOpen && (
                <div className="lg:hidden fixed inset-x-4 bottom-4 z-40">
                  <button
                    type="button"
                    onClick={() => setMobileEditorOpen(true)}
                    className="w-full flex items-center justify-between px-4 py-3 rounded-2xl hc-gradient-bg font-extrabold text-sm shadow-xl"
                  >
                    <span className="flex items-center gap-2">
                      <Code2 className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {isEn
                          ? `Open ${langMeta.nameEn} Editor`
                          : `افتح محرر ${langMeta.nameAr}`}
                      </span>
                    </span>
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              <motion.aside
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 24 }}
                transition={{ duration: 0.22 }}
                className={`${
                  mobileEditorOpen
                    ? `fixed inset-x-0 bottom-0 z-40 overflow-y-auto rounded-t-3xl p-4 bg-[var(--hc-surface)] border-t border-[var(--hc-border)] shadow-2xl lg:static lg:inset-auto lg:z-auto lg:max-h-none lg:overflow-visible lg:rounded-none lg:p-0 lg:bg-transparent lg:border-0 lg:shadow-none ${
                        sheetSnap === 'peek'
                          ? 'max-h-[34vh]'
                          : sheetSnap === 'full'
                          ? 'max-h-[92vh]'
                          : 'max-h-[64vh]'
                      }`
                    : 'hidden lg:block'
                } lg:col-span-6 space-y-3`}
                aria-label={
                  isEn
                    ? `${langMeta.nameEn} code editor workspace`
                    : `مساحة كتابة وتشغيل كود ${langMeta.nameAr}`
                }
              >
                <div className="lg:hidden space-y-2 pb-2 border-b border-[var(--hc-border)]">
                  <div className="w-10 h-1 rounded-full bg-[var(--hc-border)] mx-auto" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--hc-text)]">
                      {isEn
                        ? `Interactive ${langMeta.nameEn} Editor`
                        : `محرر ${langMeta.nameAr} التفاعلي`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(['peek', 'half', 'full'] as const).map((snap) => (
                        <button
                          key={snap}
                          type="button"
                          onClick={() => setSheetSnap(snap)}
                          className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            sheetSnap === snap
                              ? 'bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)]'
                              : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)]'
                          }`}
                        >
                          {snap === 'peek'
                            ? isEn
                              ? 'Peek'
                              : 'مصغر'
                            : snap === 'half'
                            ? isEn
                              ? 'Half'
                              : 'نصف'
                            : isEn
                            ? 'Full'
                            : 'كامل'}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setMobileEditorOpen(false)}
                        className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-[var(--hc-muted)] px-2.5 py-1 rounded-lg bg-[var(--hc-surface-2)]"
                      >
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                <CodeWorkspaceEditor
                  language={langId}
                  editorMode={langMeta.editorMode}
                  code={editorCode}
                  onChange={setEditorCode}
                  onRun={() => void handleRunAndGrade()}
                  onReset={() => {
                    setEditorCode(activeCodeChallenge.starterCode);
                    setRunResult(null);
                    setPendingPrompt(null);
                  }}
                  isDark={settings.theme === 'dark'}
                  locale={settings.locale}
                  isRunning={isRunningCode}
                  pyodideStatus={pyodideStatus}
                  runResult={runResult}
                  pendingPrompt={pendingPrompt}
                  onSubmitPromptInput={(val) => void handleSubmitPromptInput(val)}
                  runLabel={isEn ? 'Run & Test' : 'شغّل واختبر'}
                  fontSize={settings.editorFontSize}
                  ligatures={settings.editorLigatures}
                  softWrap={settings.editorSoftWrap}
                  onToggleSoftWrap={() =>
                    updateSettings({ editorSoftWrap: !settings.editorSoftWrap })
                  }
                  onFontSizeChange={(sz) => updateSettings({ editorFontSize: sz })}
                  lowDataMode={settings.lowDataMode}
                  runtimeConfirmed={runtimeConfirmed}
                  executionLocked={isExecutionLocked}
                  problemTitle={activeCodeChallenge.title || lesson.title}
                  onRequestSignIn={() => setAuthModalOpen(true)}
                  onConfirmRuntimeLoad={() => {
                    setRuntimeConfirmed(true);
                    if (langId === 'python') pyodideRunner.preload();
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  {isExecutionLocked && <NotifyTrackButton langId={langId} size="sm" />}
                  {langId === 'python' && (
                    <button
                      type="button"
                      onClick={() => void handleInteractiveRun()}
                      disabled={isRunningCode}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)] transition-colors"
                    >
                      <Terminal className="w-3.5 h-3.5 text-[var(--hc-cyan)]" aria-hidden="true" />
                      <span>
                        {isEn ? 'Interactive Run (supports input)' : 'تشغيل حر (يدعم input)'}
                      </span>
                    </button>
                  )}

                  {runResult && runResult.totalTests > 0 && (
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        runResult.passed
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {runResult.passed
                        ? isEn
                          ? `Passed all tests (${runResult.passedTests}/${runResult.totalTests})`
                          : `اجتاز جميع الاختبارات (${runResult.passedTests}/${runResult.totalTests})`
                        : isEn
                          ? `Passed tests: ${runResult.passedTests} of ${runResult.totalTests}`
                          : `الاختبارات الناجحة: ${runResult.passedTests} من ${runResult.totalTests}`}
                    </span>
                  )}
                </div>

                {runResult &&
                  !runResult.passed &&
                  !runResult.friendlyError &&
                  runResult.expectedStdout !== undefined && (
                    <div className="rounded-xl p-3.5 bg-amber-500/10 border border-amber-500/25 space-y-2 text-xs">
                      <p className="font-bold text-amber-700 dark:text-amber-400">
                        {isEn
                          ? 'Output did not match the expected test output:'
                          : 'المخرجات غير مطابقة تماماً للمطلوب في الاختبار:'}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" dir="ltr">
                        <div className="p-2.5 rounded-lg bg-slate-950 text-left">
                          <p className="text-[10px] text-slate-400 mb-1">
                            {isEn ? 'Expected:' : 'المتوقع (Expected):'}
                          </p>
                          <pre className="font-mono text-emerald-300 whitespace-pre-wrap">
                            {runResult.expectedStdout}
                          </pre>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-950 text-left">
                          <p className="text-[10px] text-slate-400 mb-1">
                            {isEn ? 'Actual:' : 'مخرجاتك (Actual):'}
                          </p>
                          <pre className="font-mono text-rose-300 whitespace-pre-wrap">
                            {runResult.stdout || (isEn ? '(empty)' : '(فارغ)')}
                          </pre>
                        </div>
                      </div>
                    </div>
                  )}

                {/* Progressive Hints & 3-attempt Solution */}
                <div className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleRevealHint}
                      disabled={hintsRevealed >= 3}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/25 disabled:opacity-50 transition-colors"
                    >
                      <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {hintsRevealed >= 3
                          ? isEn
                            ? 'All hints revealed (3/3)'
                            : 'تم عرض كل التلميحات (3/3)'
                          : isEn
                            ? `Hint (${hintsRevealed}/3) · -5 XP`
                            : `تلميح (${hintsRevealed}/3) · -5 XP`}
                      </span>
                    </button>

                    {attempts >= 3 && !completedStepIndices.has(currentStepIdx) && (
                      <button
                        type="button"
                        onClick={handleShowSolution}
                        disabled={usedSolution}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-violet-500/15 text-violet-700 dark:text-violet-300 hover:bg-violet-500/25 disabled:opacity-50 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {usedSolution
                            ? isEn
                              ? 'Solution revealed'
                              : 'تم عرض الحل'
                            : isEn
                              ? 'Show Solution (-15 XP)'
                              : 'عرض الحل (-15 XP)'}
                        </span>
                      </button>
                    )}
                  </div>

                  {hintsRevealed > 0 && (
                    <ul className="space-y-2 pt-1">
                      {activeCodeChallenge.hints.slice(0, hintsRevealed).map((hint, hIdx) => (
                        <li
                          key={hIdx}
                          className="text-xs sm:text-sm text-[var(--hc-text)] p-2.5 rounded-xl bg-[var(--hc-surface-2)]/70 leading-relaxed"
                        >
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            {isEn ? `Hint ${hIdx + 1}: ` : `تلميح ${hIdx + 1}: `}
                          </span>
                          {hint}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      </div>

      <AskSirajDrawer
        open={askSirajOpen}
        onClose={() => setAskSirajOpen(false)}
        lessonTitle={lesson.title}
        concepts={lesson.concepts}
        language={langId}
        code={editorCode}
        locale={settings.locale}
      />

      <AnimatePresence>
        {notesOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            onClick={() => setNotesOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-lg rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] shadow-2xl p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={isEn ? 'Personal Study Notes' : 'ملاحظاتي الدراسية'}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <StickyNote
                    className="w-4 h-4 text-amber-700 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm sm:text-base font-extrabold text-[var(--hc-text)]">
                    {isEn ? `Notes · ${lesson.title}` : `ملاحظات الدرس · ${lesson.title}`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setNotesOpen(false)}
                  aria-label={isEn ? 'Close' : 'إغلاق'}
                  className="text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {lesson.concepts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {lesson.concepts.map((c) => (
                    <span
                      key={c}
                      dir="ltr"
                      className="px-2.5 py-1 rounded-lg bg-[var(--hc-surface-2)] font-mono text-[11px] font-bold text-[var(--hc-cyan)]"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}

              <textarea
                rows={5}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder={
                  isEn
                    ? 'Write key formulas, syntax reminders, or questions to revisit...'
                    : 'اكتب ملخصك الشخصي أو القواعد المهمة التي تريد تذكرها من هذا الدرس...'
                }
                className="w-full rounded-xl p-3 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs sm:text-sm text-[var(--hc-text)] focus:outline-none focus:border-[var(--hc-cyan)]"
              />

              <div className="flex items-center justify-between gap-3">
                <Link
                  to="/review"
                  className="text-xs font-bold text-[var(--hc-cyan)] hover:underline"
                >
                  {isEn ? 'View all notes in Review →' : 'عرض كل الملاحظات في المراجعة ←'}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    saveLessonNote(langId, lessonId, lesson.title, noteDraft, user?.uid ?? null);
                    setNoteSavedToast(true);
                    setTimeout(() => setNoteSavedToast(false), 1600);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs hover:brightness-110"
                >
                  {noteSavedToast && <Check className="w-3.5 h-3.5" />}
                  <span>
                    {noteSavedToast
                      ? isEn
                        ? 'Saved!'
                        : 'تم الحفظ!'
                      : isEn
                        ? 'Save Note'
                        : 'حفظ الملاحظة'}
                  </span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
