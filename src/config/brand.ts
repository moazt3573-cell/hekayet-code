export type AccentPresetId = 'cyan-violet' | 'emerald-teal' | 'amber-rose' | 'indigo-sky';

export interface AccentPreset {
  id: AccentPresetId;
  nameAr: string;
  nameEn: string;
  primary: string;
  secondary: string;
  tertiary: string;
  lightPrimary: string;
  lightSecondary: string;
}

export const ACCENT_PRESETS: Record<AccentPresetId, AccentPreset> = {
  'cyan-violet': {
    id: 'cyan-violet',
    nameAr: 'سماوي بنفسجي',
    nameEn: 'Cyan Violet',
    primary: '#22D3EE',
    secondary: '#8B5CF6',
    tertiary: '#D946EF',
    lightPrimary: '#0891B2',
    lightSecondary: '#7C3AED',
  },
  'emerald-teal': {
    id: 'emerald-teal',
    nameAr: 'زمردي تقني',
    nameEn: 'Emerald Teal',
    primary: '#34D399',
    secondary: '#14B8A6',
    tertiary: '#22D3EE',
    lightPrimary: '#059669',
    lightSecondary: '#0D9488',
  },
  'amber-rose': {
    id: 'amber-rose',
    nameAr: 'ذهبي مرجاني',
    nameEn: 'Amber Rose',
    primary: '#FBBF24',
    secondary: '#F43F5E',
    tertiary: '#EC4899',
    lightPrimary: '#D97706',
    lightSecondary: '#E11D48',
  },
  'indigo-sky': {
    id: 'indigo-sky',
    nameAr: 'نيلي سماوي',
    nameEn: 'Indigo Sky',
    primary: '#38BDF8',
    secondary: '#6366F1',
    tertiary: '#A855F7',
    lightPrimary: '#0284C7',
    lightSecondary: '#4F46E5',
  },
};

export interface RankTier {
  id: string;
  titleEn: string;
  titleAr: string;
  minXp: number;
  color: string;
}

export const RANK_TIERS: RankTier[] = [
  { id: 'newbie', titleEn: 'Newbie', titleAr: 'مبتدئ', minXp: 0, color: '#94A3B8' },
  { id: 'explorer', titleEn: 'Explorer', titleAr: 'مستكشف', minXp: 250, color: '#22D3EE' },
  { id: 'debugger', titleEn: 'Debugger', titleAr: 'صائد أخطاء', minXp: 700, color: '#34D399' },
  { id: 'builder', titleEn: 'Builder', titleAr: 'بنّاء', minXp: 1500, color: '#8B5CF6' },
  { id: 'hacker', titleEn: 'Hacker', titleAr: 'محترف شيفرة', minXp: 3000, color: '#FBBF24' },
  { id: 'architect', titleEn: 'Architect', titleAr: 'معماري أنظمة', minXp: 5500, color: '#F43F5E' },
  { id: 'legend', titleEn: 'Legend', titleAr: 'أسطورة الكود', minXp: 9000, color: '#D946EF' },
];

export function getRankForXp(xp: number): RankTier {
  let current = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (xp >= tier.minXp) {
      current = tier;
    }
  }
  return current;
}

export const BRAND = {
  nameAr: 'حكاية كود',
  nameEn: 'Hekayet Code',
  taglineAr: 'اتعلم البرمجة بالحكاية',
  taglineEn: 'Learn Coding by Story',
  subtitleAr: 'من الصفر للاحتراف لطلاب الجامعات التكنولوجية — بالتجربة والحوار، مش بالمحاضرات.',
  subtitleEn: 'From zero to mastery for technological university students — through dialogue and hands-on coding.',
  characters: {
    teacher: {
      id: 'teacher' as const,
      name: 'الأستاذ سراج',
      nameEn: 'Prof. Siraj',
      role: 'مبرمج خبير ومعلم صبور',
      roleEn: 'Patient Senior Engineer Robot',
    },
    student: {
      id: 'student' as const,
      name: 'كوكو',
      nameEn: 'Koko',
      role: 'متعلم فضولي في أول الطريق',
      roleEn: 'Curious Beginner Robot',
    },
  },
  colors: {
    dark: {
      bg: '#0B1020',
      surface: '#121933',
      surface2: '#1A2347',
      text: '#E8ECFF',
      muted: '#94A3B8',
      border: 'rgba(232, 236, 255, 0.10)',
    },
    light: {
      bg: '#F4F6FD',
      surface: '#FFFFFF',
      surface2: '#E9EEF9',
      text: '#0F172A',
      muted: '#475569',
      border: 'rgba(15, 23, 42, 0.10)',
    },
    accents: {
      cyan: '#22D3EE',
      teal: '#0D9488',
      violet: '#8B5CF6',
      magenta: '#D946EF',
      success: '#34D399',
      warning: '#FBBF24',
      danger: '#FB7185',
    },
  },
  xp: {
    lessonComplete: 50,
    challengeFirstTry: 20,
    hintPenalty: 5,
    solutionPenalty: 15,
    levelTestPass: 200,
    levelTestPassPercent: 70,
    placement: 0,
    arena: {
      easy: 30,
      medium: 60,
      hard: 120,
      expert: 250,
      firstTryBonus: 15,
      speedBonus: 15,
      dailyChallengeBonus: 100,
    },
  },
} as const;
