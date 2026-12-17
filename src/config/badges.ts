import { BadgeDefinition, UserProgressDoc } from '../types/user';
import { getRankForXp } from './brand';

export const BADGES: BadgeDefinition[] = [
  {
    id: 'first_run',
    titleAr: 'أول تشغيل',
    titleEn: 'First Run',
    descriptionAr: 'شغّلت أول كود بنجاح في المحرر.',
    descriptionEn: 'Executed your first program in the browser.',
    icon: 'Terminal',
    accent: 'cyan',
  },
  {
    id: 'first_fix',
    titleAr: 'صائد الأخطاء',
    titleEn: 'Bug Hunter',
    descriptionAr: 'اجتزت أول تحدي برمجي بدون استسلام.',
    descriptionEn: 'Solved your first coding challenge.',
    icon: 'Wrench',
    accent: 'violet',
  },
  {
    id: 'no_hints_lesson',
    titleAr: 'عقل صافي',
    titleEn: 'Clear Mind',
    descriptionAr: 'أنهيت درساً كاملاً بتحدياته بدون استخدام أي تلميح.',
    descriptionEn: 'Completed an entire lesson without revealing hints.',
    icon: 'Sparkles',
    accent: 'magenta',
  },
  {
    id: 'streak_3',
    titleAr: 'شعلة ٣ أيام',
    titleEn: '3-Day Spark',
    descriptionAr: 'واصلت التعلم لمدة ٣ أيام متتالية.',
    descriptionEn: 'Maintained a 3-day learning streak.',
    icon: 'Flame',
    accent: 'warning',
  },
  {
    id: 'streak_7',
    titleAr: 'التزام أسبوعي',
    titleEn: '7-Day Streak',
    descriptionAr: '٧ أيام متتالية من البرمجة المستمرة.',
    descriptionEn: 'Coded 7 days in a row.',
    icon: 'Flame',
    accent: 'warning',
  },
  {
    id: 'streak_30',
    titleAr: 'نار الشهر الكامل',
    titleEn: '30-Day Legend',
    descriptionAr: '٣٠ يوماً متواصلاً من التعلم بدون انقطاع.',
    descriptionEn: '30 consecutive days of practice.',
    icon: 'Flame',
    accent: 'magenta',
  },
  {
    id: 'level_1',
    titleAr: 'أول خطوة (بايثون)',
    titleEn: 'First Step (Python)',
    descriptionAr: 'اجتزت اختبار المستوى الأول في بايثون.',
    descriptionEn: 'Passed Python Level 1 assessment.',
    icon: 'Award',
    accent: 'success',
  },
  {
    id: 'level_2',
    titleAr: 'سيد الصناديق',
    titleEn: 'Variable Master',
    descriptionAr: 'اجتزت اختبار المستوى الثاني في بايثون.',
    descriptionEn: 'Passed Python Level 2 assessment.',
    icon: 'Box',
    accent: 'cyan',
  },
  {
    id: 'level_3',
    titleAr: 'صانع القرارات',
    titleEn: 'Decision Maker',
    descriptionAr: 'اجتزت اختبار المستوى الثالث في بايثون.',
    descriptionEn: 'Passed Python Level 3 assessment.',
    icon: 'GitBranch',
    accent: 'violet',
  },
  {
    id: 'level_4',
    titleAr: 'ماستر التكرار',
    titleEn: 'Loop Master',
    descriptionAr: 'اجتزت اختبار المستوى الرابع.',
    descriptionEn: 'Passed Level 4 assessment.',
    icon: 'Repeat',
    accent: 'cyan',
  },
  {
    id: 'level_5',
    titleAr: 'ساحر النصوص',
    titleEn: 'String Wizard',
    descriptionAr: 'اجتزت اختبار المستوى الخامس.',
    descriptionEn: 'Passed Level 5 assessment.',
    icon: 'Type',
    accent: 'magenta',
  },
  {
    id: 'level_6',
    titleAr: 'مهندس القوائم',
    titleEn: 'List Engineer',
    descriptionAr: 'اجتزت اختبار المستوى السادس.',
    descriptionEn: 'Passed Level 6 assessment.',
    icon: 'List',
    accent: 'success',
  },
  {
    id: 'level_7',
    titleAr: 'حكيم البيانات',
    titleEn: 'Data Sage',
    descriptionAr: 'اجتزت اختبار المستوى السابع.',
    descriptionEn: 'Passed Level 7 assessment.',
    icon: 'Database',
    accent: 'cyan',
  },
  {
    id: 'level_8',
    titleAr: 'معماري الدوال',
    titleEn: 'Function Architect',
    descriptionAr: 'اجتزت اختبار المستوى الثامن.',
    descriptionEn: 'Passed Level 8 assessment.',
    icon: 'Cpu',
    accent: 'violet',
  },
  {
    id: 'level_9',
    titleAr: 'حارس الملفات',
    titleEn: 'File Guardian',
    descriptionAr: 'اجتزت اختبار المستوى التاسع.',
    descriptionEn: 'Passed Level 9 assessment.',
    icon: 'FileCode',
    accent: 'warning',
  },
  {
    id: 'level_10',
    titleAr: 'مصمم الكائنات',
    titleEn: 'OOP Designer',
    descriptionAr: 'اجتزت اختبار المستوى العاشر.',
    descriptionEn: 'Passed Level 10 assessment.',
    icon: 'Layers',
    accent: 'magenta',
  },
  {
    id: 'level_11',
    titleAr: 'محترف البرمجة',
    titleEn: 'Pro Coder',
    descriptionAr: 'اجتزت اختبار المستوى الحادي عشر.',
    descriptionEn: 'Passed Level 11 assessment.',
    icon: 'Zap',
    accent: 'cyan',
  },
  {
    id: 'graduate',
    titleAr: 'خريج حكاية كود',
    titleEn: 'Hekayet Graduate',
    descriptionAr: 'أتممت مشاريع التخرج والامتحان النهائي بنجاح!',
    descriptionEn: 'Completed graduation projects and final assessment.',
    icon: 'GraduationCap',
    accent: 'success',
  },
  // Multi-language level badges
  {
    id: 'js_level_1',
    titleAr: 'بداية الويب التفاعلي',
    titleEn: 'JS Starter',
    descriptionAr: 'اجتزت المستوى الأول في JavaScript.',
    descriptionEn: 'Completed JavaScript Level 1.',
    icon: 'Code2',
    accent: 'warning',
  },
  {
    id: 'js_level_2',
    titleAr: 'مهندس الدوال (JS)',
    titleEn: 'JS Logic Builder',
    descriptionAr: 'اجتزت المستوى الثاني في JavaScript.',
    descriptionEn: 'Completed JavaScript Level 2.',
    icon: 'Braces',
    accent: 'warning',
  },
  {
    id: 'hc_level_1',
    titleAr: 'معماري الواجهات',
    titleEn: 'DOM Crafter',
    descriptionAr: 'اجتزت المستوى الأول في HTML & CSS.',
    descriptionEn: 'Completed HTML & CSS Level 1.',
    icon: 'Layout',
    accent: 'magenta',
  },
  {
    id: 'hc_level_2',
    titleAr: 'فنان التصميم المرن',
    titleEn: 'Flexbox & Grid Pro',
    descriptionAr: 'اجتزت المستوى الثاني في HTML & CSS.',
    descriptionEn: 'Completed HTML & CSS Level 2.',
    icon: 'Palette',
    accent: 'magenta',
  },
  {
    id: 'sql_level_1',
    titleAr: 'مستكشف الجداول',
    titleEn: 'SQL Query Finder',
    descriptionAr: 'اجتزت المستوى الأول في SQL.',
    descriptionEn: 'Completed SQL Level 1.',
    icon: 'Table',
    accent: 'cyan',
  },
  {
    id: 'sql_level_2',
    titleAr: 'خبير الربط والتحليل',
    titleEn: 'Relational Analyst',
    descriptionAr: 'اجتزت المستوى الثاني في SQL.',
    descriptionEn: 'Completed SQL Level 2.',
    icon: 'Database',
    accent: 'success',
  },
  // Polyglot badges
  {
    id: 'polyglot_2',
    titleAr: 'ثنائي اللغات',
    titleEn: 'Bilingual Coder',
    descriptionAr: 'حققت نقاط XP في مسارين برمجيين مختلفين.',
    descriptionEn: 'Earned XP in at least 2 programming tracks.',
    icon: 'Compass',
    accent: 'cyan',
  },
  {
    id: 'polyglot_4',
    titleAr: 'متعدد اللغات',
    titleEn: 'Polyglot Engineer',
    descriptionAr: 'حققت نقاط XP في 4 مسارات برمجية مختلفة.',
    descriptionEn: 'Earned XP in 4 different programming tracks.',
    icon: 'Globe',
    accent: 'violet',
  },
  // Arena badges
  {
    id: 'arena_first_solve',
    titleAr: 'بطل الساحة المبتدئ',
    titleEn: 'Arena Rookie',
    descriptionAr: 'أنهيت أول تذكرة برمجية في ساحة التحدي.',
    descriptionEn: 'Solved your first Problem-Solving Arena ticket.',
    icon: 'Swords',
    accent: 'cyan',
  },
  {
    id: 'arena_5_solved',
    titleAr: 'مقاتل الشيفرة',
    titleEn: 'Code Gladiator',
    descriptionAr: 'حللت 5 تحديات في ساحة التحدي.',
    descriptionEn: 'Solved 5 Arena tickets.',
    icon: 'Shield',
    accent: 'violet',
  },
  {
    id: 'arena_15_solved',
    titleAr: 'أسطورة الإنتاج',
    titleEn: 'Incident Commander',
    descriptionAr: 'حللت 15 تحدياً هندسياً في ساحة التحدي.',
    descriptionEn: 'Solved 15 Arena tickets.',
    icon: 'Trophy',
    accent: 'warning',
  },
  {
    id: 'arena_25_solved',
    titleAr: 'قائد الفريق التقني',
    titleEn: 'Staff Engineer',
    descriptionAr: 'حللت 25 تحدياً هندسياً في ساحة التحدي.',
    descriptionEn: 'Solved 25 Arena tickets.',
    icon: 'Crown',
    accent: 'magenta',
  },
  {
    id: 'daily_challenger',
    titleAr: 'صاحب التحدي اليومي',
    titleEn: 'Daily Challenger',
    descriptionAr: 'أنجزت تحدي اليوم وحصلت على مكافأة +100 XP.',
    descriptionEn: 'Completed a Daily Challenge ticket.',
    icon: 'CalendarCheck',
    accent: 'warning',
  },
  // Placement, XP & Rank milestones
  {
    id: 'placement_taker',
    titleAr: 'بوصلة المسار',
    titleEn: 'Pathfinder',
    descriptionAr: 'أنهيت اختبار تحديد المستوى التكيفي بنجاح.',
    descriptionEn: 'Completed an adaptive placement test.',
    icon: 'Target',
    accent: 'cyan',
  },
  {
    id: 'xp_500',
    titleAr: 'نادي الـ 500 XP',
    titleEn: '500 XP Club',
    descriptionAr: 'جمعت 500 نقطة خبرة عبر مساراتك.',
    descriptionEn: 'Accumulated 500 total XP across tracks.',
    icon: 'TrendingUp',
    accent: 'success',
  },
  {
    id: 'xp_1500',
    titleAr: 'نادي الـ 1500 XP',
    titleEn: '1,500 XP Builder',
    descriptionAr: 'جمعت 1500 نقطة خبرة عبر مساراتك.',
    descriptionEn: 'Accumulated 1,500 total XP across tracks.',
    icon: 'Rocket',
    accent: 'violet',
  },
  {
    id: 'xp_5000',
    titleAr: 'نادي الـ 5000 XP',
    titleEn: '5,000 XP Master',
    descriptionAr: 'جمعت 5000 نقطة خبرة عبر مساراتك.',
    descriptionEn: 'Accumulated 5,000 total XP across tracks.',
    icon: 'Star',
    accent: 'magenta',
  },
  {
    id: 'explorer_rank',
    titleAr: 'رتبة مستكشف',
    titleEn: 'Explorer Rank',
    descriptionAr: 'وصلت إلى رتبة مستكشف (250+ XP).',
    descriptionEn: 'Reached Explorer rank tier.',
    icon: 'Compass',
    accent: 'cyan',
  },
  {
    id: 'architect_rank',
    titleAr: 'رتبة معماري أنظمة',
    titleEn: 'Architect Rank',
    descriptionAr: 'وصلت إلى رتبة معماري أنظمة (5500+ XP).',
    descriptionEn: 'Reached Architect rank tier.',
    icon: 'Award',
    accent: 'magenta',
  },
  {
    id: 'mistakes_mastered',
    titleAr: 'متعلّم من أخطائه',
    titleEn: 'Mistake Master',
    descriptionAr: 'راجعت وأصلحت 5 أخطاء برمجية في دفتر أخطائك.',
    descriptionEn: 'Reviewed and mastered 5 coding mistakes in your notebook.',
    icon: 'CheckCircle2',
    accent: 'success',
  },
  {
    id: 'icpc_solver',
    titleAr: 'منافس برمجي',
    titleEn: 'Contest Solver',
    descriptionAr: 'حققت حكم AC في مسألة خوارزمية بالمسابقات التدريبية.',
    descriptionEn: 'Earned an AC verdict in an algorithmic training contest.',
    icon: 'Trophy',
    accent: 'cyan',
  },
  {
    id: 'icpc_first_ac',
    titleAr: 'أول قبول تنافسي',
    titleEn: 'First Academy AC',
    descriptionAr: 'حققت أول حكم Accepted (AC) في بنك مسائل أكاديمية ICPC.',
    descriptionEn: 'Earned your first Accepted (AC) verdict in ICPC Academy.',
    icon: 'CheckCircle2',
    accent: 'success',
  },
  {
    id: 'icpc_streak_30',
    titleAr: 'انضباط ٣٠ يوم خوارزمي',
    titleEn: '30-Day Training Streak',
    descriptionAr: 'واصلت التدريب التنافسي 30 يوماً متواصلة في الأكاديمية.',
    descriptionEn: 'Trained competitively for 30 consecutive days.',
    icon: 'Flame',
    accent: 'warning',
  },
  {
    id: 'icpc_100_solved',
    titleAr: 'نادي المئة خوارزمية',
    titleEn: 'Century Problem Solver',
    descriptionAr: 'أنهيت حل 100 مسألة تدريبية أو مسابقة في الأكاديمية.',
    descriptionEn: 'Solved 100 problems across ICPC Academy training & mocks.',
    icon: 'Award',
    accent: 'violet',
  },
  {
    id: 'icpc_first_try_streak',
    titleAr: 'قناص من أول محاولة',
    titleEn: 'First-Try Sniper',
    descriptionAr: 'حللت 5 مسائل متتالية بقبول AC من المحاولة الأولى بدون WA.',
    descriptionEn: 'Solved 5 problems in a row on the first attempt with zero penalty.',
    icon: 'Target',
    accent: 'cyan',
  },
  {
    id: 'icpc_first_balloon',
    titleAr: 'صاحب أول بالون',
    titleEn: 'First Balloon Claimer',
    descriptionAr: 'كنت أول فريق أو متسابق يحقق AC لمسألة في مسابقة تجريبية.',
    descriptionEn: 'Claimed the First-to-Solve balloon on a contest problem.',
    icon: 'Sparkles',
    accent: 'magenta',
  },
  {
    id: 'icpc_5h_finisher',
    titleAr: 'صمود الـ 5 ساعات',
    titleEn: '5-Hour Endurance Finisher',
    descriptionAr: 'أكملت محاكاة مسابقة كاملة لمدة 5 ساعات حتى النهاية.',
    descriptionEn: 'Completed a full 5-hour endurance mock simulation.',
    icon: 'Shield',
    accent: 'warning',
  },
];

export function getBadgeById(id: string): BadgeDefinition | undefined {
  return BADGES.find((b) => b.id === id);
}

/**
 * Evaluates milestone badges purely from the current user progress snapshot.
 * Returns a deduplicated list combining existing badges with newly earned ones.
 */
export function evaluateMilestoneBadges(doc: UserProgressDoc): string[] {
  const badges = new Set(doc.badges || []);
  const langs = doc.languages || {};

  const totalXp = Object.values(langs).reduce((sum, lp) => sum + (lp?.xp || 0), 0);
  const activeTracksWithXp = Object.values(langs).filter((lp) => (lp?.xp || 0) > 0).length;
  const totalArenaSolved = Object.values(langs).reduce(
    (sum, lp) => sum + (lp?.solvedArenaIds?.length || 0),
    0,
  );

  if (totalXp >= 250) badges.add('explorer_rank');
  if (totalXp >= 500) badges.add('xp_500');
  if (totalXp >= 1500) badges.add('xp_1500');
  if (totalXp >= 5000) badges.add('xp_5000');
  if (getRankForXp(totalXp).minXp >= 5500) badges.add('architect_rank');

  if (activeTracksWithXp >= 2) badges.add('polyglot_2');
  if (activeTracksWithXp >= 4) badges.add('polyglot_4');

  if (totalArenaSolved >= 1) badges.add('arena_first_solve');
  if (totalArenaSolved >= 5) badges.add('arena_5_solved');
  if (totalArenaSolved >= 15) badges.add('arena_15_solved');
  if (totalArenaSolved >= 25) badges.add('arena_25_solved');

  if ((doc.streak || 0) >= 3) badges.add('streak_3');
  if ((doc.streak || 0) >= 7) badges.add('streak_7');
  if ((doc.streak || 0) >= 30) badges.add('streak_30');

  if ((langs.javascript?.levelScores?.['1'] ?? 0) >= 70) badges.add('js_level_1');
  if ((langs.javascript?.levelScores?.['2'] ?? 0) >= 70) badges.add('js_level_2');
  if ((langs.htmlcss?.levelScores?.['1'] ?? 0) >= 70) badges.add('hc_level_1');
  if ((langs.htmlcss?.levelScores?.['2'] ?? 0) >= 70) badges.add('hc_level_2');
  if ((langs.sql?.levelScores?.['1'] ?? 0) >= 70) badges.add('sql_level_1');
  if ((langs.sql?.levelScores?.['2'] ?? 0) >= 70) badges.add('sql_level_2');

  return Array.from(badges);
}
