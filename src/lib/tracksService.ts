import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { getCourseTrackById, getCourseTracks } from './curriculumLoader';
import { CourseTrack, TrackWeek } from '../types/curriculum';
import { TeacherTrackDoc } from '../types/academic';
import { LanguageId } from '../types/user';

export function computeWeekUnlocked(
  weekNum: number,
  releaseMode: 'all_at_once' | 'weekly',
  startDateIso?: string,
  manualUnlocked?: number[],
): boolean {
  if (releaseMode === 'all_at_once') return true;
  if (manualUnlocked && manualUnlocked.includes(weekNum)) return true;
  if (!startDateIso) return weekNum <= 1;

  const startMs = new Date(startDateIso).getTime();
  if (Number.isNaN(startMs)) return weekNum <= 1;
  const elapsedWeeks = Math.floor((Date.now() - startMs) / (7 * 24 * 60 * 60 * 1000)) + 1;
  return weekNum <= Math.max(1, elapsedWeeks);
}

export function getCurrentSemesterWeek(startDateIso?: string, totalWeeks = 14): number {
  if (!startDateIso) return 1;
  const startMs = new Date(startDateIso).getTime();
  if (Number.isNaN(startMs)) return 1;
  const wk = Math.floor((Date.now() - startMs) / (7 * 24 * 60 * 60 * 1000)) + 1;
  return Math.max(1, Math.min(totalWeeks, wk));
}

export async function fetchTrackByIdOrTemplate(trackId?: string): Promise<{
  title: string;
  titleEn?: string;
  courseName: string;
  language: LanguageId;
  releaseMode: 'all_at_once' | 'weekly';
  startDate?: string;
  unlockedWeeks?: number[];
  weeks: TrackWeek[];
  isCustom: boolean;
  customDoc?: TeacherTrackDoc;
} | null> {
  if (!trackId) return null;
  const builtIn = getCourseTrackById(trackId);
  if (builtIn) {
    return {
      title: builtIn.title,
      titleEn: builtIn.titleEn,
      courseName: builtIn.courseName,
      language: builtIn.language,
      releaseMode: 'all_at_once',
      weeks: builtIn.weeks,
      isCustom: false,
    };
  }
  try {
    const snap = await getDoc(doc(db, 'teacherTracks', trackId));
    if (!snap.exists()) return null;
    const custom = snap.data() as TeacherTrackDoc;
    return {
      title: custom.title,
      courseName: custom.courseName,
      language: custom.language,
      releaseMode: custom.releaseMode,
      startDate: custom.startDate,
      unlockedWeeks: custom.unlockedWeeks,
      weeks: custom.weeks,
      isCustom: true,
      customDoc: custom,
    };
  } catch {
    return null;
  }
}

export async function fetchTeacherOwnedTracks(ownerId: string): Promise<TeacherTrackDoc[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'teacherTracks'), where('ownerId', '==', ownerId), limit(30)),
    );
    return snap.docs.map((d) => d.data() as TeacherTrackDoc);
  } catch {
    return [];
  }
}

export async function duplicateTemplateToTeacherTrack(
  template: CourseTrack,
  ownerId: string,
  customTitle?: string,
): Promise<TeacherTrackDoc> {
  if (!auth.currentUser?.emailVerified) {
    throw new Error('Verified account required');
  }
  const id = `trk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const startDate = new Date().toISOString().slice(0, 10);

  const trackDoc: TeacherTrackDoc = {
    id,
    ownerId,
    baseTrackId: template.id,
    title: (customTitle || template.title).slice(0, 180),
    courseName: template.courseName.slice(0, 180),
    language: template.language,
    description: template.description.slice(0, 1000),
    releaseMode: 'all_at_once',
    startDate,
    unlockedWeeks: [1, 2, 3, 4],
    weeks: template.weeks,
    finalExam: template.finalExam,
  };

  await setDoc(doc(db, 'teacherTracks', id), {
    ...trackDoc,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return trackDoc;
}

export async function saveTeacherTrack(track: TeacherTrackDoc): Promise<void> {
  await setDoc(
    doc(db, 'teacherTracks', track.id),
    {
      ...track,
      title: track.title.slice(0, 180),
      courseName: track.courseName.slice(0, 180),
      description: (track.description || '').slice(0, 1000),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export function getAllTrackTemplates(): CourseTrack[] {
  return getCourseTracks();
}
