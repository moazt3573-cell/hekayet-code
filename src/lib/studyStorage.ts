import { LanguageId } from '../types/user';

export interface SavedSnippet {
  id: string;
  title: string;
  language: LanguageId;
  code: string;
  updatedAt: string;
}

export interface LessonNote {
  key: string; // `${langId}:${lessonId}`
  langId: LanguageId;
  lessonId: string;
  lessonTitle: string;
  note: string;
  updatedAt: string;
}

export type FlashcardStatus = 'new' | 'review' | 'mastered';

const SNIPPETS_KEY = 'hekayet_code_playground_snippets_v1';
const BOOKMARKS_PREFIX = 'hekayet_code_bookmarks_v1_';
const NOTES_PREFIX = 'hekayet_code_notes_v1_';
const FLASHCARDS_PREFIX = 'hekayet_code_flashcards_v1_';

function scopeKey(prefix: string, uid?: string | null): string {
  return `${prefix}${uid || 'guest'}`;
}

export function loadSavedSnippets(): SavedSnippet[] {
  try {
    const raw = localStorage.getItem(SNIPPETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSnippet[]) : [];
  } catch {
    return [];
  }
}

export function saveSnippetItem(snippet: SavedSnippet): SavedSnippet[] {
  const existing = loadSavedSnippets();
  const filtered = existing.filter((s) => s.id !== snippet.id);
  const next = [snippet, ...filtered].slice(0, 30);
  try {
    localStorage.setItem(SNIPPETS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return next;
}

export function deleteSnippetItem(id: string): SavedSnippet[] {
  const next = loadSavedSnippets().filter((s) => s.id !== id);
  try {
    localStorage.setItem(SNIPPETS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadLessonBookmarks(uid?: string | null): string[] {
  try {
    const raw = localStorage.getItem(scopeKey(BOOKMARKS_PREFIX, uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function toggleLessonBookmark(
  langId: LanguageId,
  lessonId: string,
  uid?: string | null,
): string[] {
  const key = `${langId}:${lessonId}`;
  const current = loadLessonBookmarks(uid);
  const exists = current.includes(key);
  const next = exists ? current.filter((k) => k !== key) : [key, ...current];
  try {
    localStorage.setItem(scopeKey(BOOKMARKS_PREFIX, uid), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadLessonNotes(uid?: string | null): Record<string, LessonNote> {
  try {
    const raw = localStorage.getItem(scopeKey(NOTES_PREFIX, uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, LessonNote>) : {};
  } catch {
    return {};
  }
}

export function saveLessonNote(
  langId: LanguageId,
  lessonId: string,
  lessonTitle: string,
  note: string,
  uid?: string | null,
): Record<string, LessonNote> {
  const key = `${langId}:${lessonId}`;
  const current = loadLessonNotes(uid);
  const trimmed = note.trim();
  const next = { ...current };
  if (!trimmed) {
    delete next[key];
  } else {
    next[key] = {
      key,
      langId,
      lessonId,
      lessonTitle,
      note: trimmed.slice(0, 2000),
      updatedAt: new Date().toISOString(),
    };
  }
  try {
    localStorage.setItem(scopeKey(NOTES_PREFIX, uid), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadFlashcardProgress(uid?: string | null): Record<string, FlashcardStatus> {
  try {
    const raw = localStorage.getItem(scopeKey(FLASHCARDS_PREFIX, uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, FlashcardStatus>)
      : {};
  } catch {
    return {};
  }
}

export function setFlashcardStatus(
  cardId: string,
  status: FlashcardStatus,
  uid?: string | null,
): Record<string, FlashcardStatus> {
  const next = { ...loadFlashcardProgress(uid), [cardId]: status };
  try {
    localStorage.setItem(scopeKey(FLASHCARDS_PREFIX, uid), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
