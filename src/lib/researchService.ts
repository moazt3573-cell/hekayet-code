import { auth } from './firebase';

export type SearchLang = 'ar' | 'en' | 'both';

export interface WebSearchResult {
  id: string;
  title: string;
  url: string;
  displayUrl: string;
  source: string;
  snippet: string;
  position: number;
  lang: SearchLang;
}

export interface YouTubeSearchResult {
  id: string;
  title: string;
  url: string;
  channelName: string;
  duration: string;
  views: string;
  publishedDate: string;
  thumbnailUrl: string | null;
  description: string;
  lang: SearchLang;
}

export interface SearchApiResponse<T> {
  available: boolean;
  engine: 'google' | 'youtube';
  query: string;
  lang: SearchLang;
  cached: boolean;
  results: T[];
}

export interface ResearchCitation {
  title: string;
  url: string;
  source: string;
  kind: 'web' | 'video';
}

export interface ResearchApiResponse {
  available: boolean;
  aiAvailable: boolean;
  aiError?: string;
  query: string;
  lang: SearchLang;
  cached: boolean;
  explanationAr: string;
  explanationEn: string;
  takeawaysAr: string[];
  takeawaysEn: string[];
  citations: ResearchCitation[];
  webResults: WebSearchResult[];
  videoResults: YouTubeSearchResult[];
  generatedAt: string;
}

export interface SirajFeedbackResponse {
  available: boolean;
  comingSoon: boolean;
  feedback?: string;
  message?: string;
  messageAr?: string;
  messageEn?: string;
}

export class ResearchClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfterSec?: number;
  readonly messageAr?: string;
  readonly messageEn?: string;

  constructor(
    message: string,
    code: string,
    status: number,
    retryAfterSec?: number,
    bilingual?: { ar?: string; en?: string },
  ) {
    super(message);
    this.name = 'ResearchClientError';
    this.code = code;
    this.status = status;
    this.retryAfterSec = retryAfterSec;
    this.messageAr = bilingual?.ar;
    this.messageEn = bilingual?.en;
  }
}

export function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
const clientCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = clientCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    clientCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T): void {
  if (clientCache.size >= 80) {
    const oldest = clientCache.keys().next().value;
    if (oldest !== undefined) clientCache.delete(oldest);
  }
  clientCache.set(key, { data, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS });
}

async function getVerifiedIdTokenOrThrow(): Promise<string> {
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new ResearchClientError(
      'Sign in required to use this feature.',
      'AUTH_REQUIRED',
      401,
      undefined,
      {
        ar: 'يرجى تسجيل الدخول أولاً لاستخدام هذه الميزة.',
        en: 'Please sign in first to use this feature.',
      },
    );
  }
  if (!currentUser.emailVerified) {
    throw new ResearchClientError(
      'Please verify your email address first.',
      'EMAIL_NOT_VERIFIED',
      403,
      undefined,
      {
        ar: 'يرجى تأكيد بريدك الإلكتروني أولاً لاستخدام هذه الميزة.',
        en: 'Please verify your email address first to use this feature.',
      },
    );
  }
  return currentUser.getIdToken();
}

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const sendWithToken = async (forceRefresh: boolean): Promise<Response> => {
    const idToken = forceRefresh && auth?.currentUser
      ? await auth.currentUser.getIdToken(true)
      : await getVerifiedIdTokenOrThrow();

    try {
      return await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(45_000),
      });
    } catch (err) {
      const isTimeout =
        err instanceof Error &&
        (err.name === 'TimeoutError' || err.name === 'AbortError');
      if (isTimeout) {
        throw new ResearchClientError(
          'Search request timed out. Please try again.',
          'UPSTREAM_TIMEOUT',
          504,
          undefined,
          {
            ar: 'استغرق البحث وقتاً أطول من المعتاد. يرجى المحاولة مرة أخرى.',
            en: 'Search request timed out. Please try again.',
          },
        );
      }
      throw err;
    }
  };

  let resp = await sendWithToken(false);
  if (resp.status === 401 && auth?.currentUser) {
    resp = await sendWithToken(true);
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await resp.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!resp.ok) {
    throw new ResearchClientError(
      typeof payload.error === 'string'
        ? payload.error
        : `Request failed with status ${resp.status}`,
      typeof payload.code === 'string' ? payload.code : 'REQUEST_FAILED',
      resp.status,
      typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
      {
        ar: typeof payload.errorAr === 'string' ? payload.errorAr : undefined,
        en: typeof payload.errorEn === 'string' ? payload.errorEn : undefined,
      },
    );
  }

  return payload as unknown as T;
}

export async function searchGoogleResources(
  query: string,
  lang: SearchLang,
  limit = 6,
): Promise<SearchApiResponse<WebSearchResult>> {
  const normalized = query.trim();
  const key = `google:${lang}:${limit}:${normalized.toLowerCase()}`;
  const hit = getCached<SearchApiResponse<WebSearchResult>>(key);
  if (hit) return { ...hit, cached: true };

  const data = await postJson<SearchApiResponse<WebSearchResult>>('/api/search/google', {
    query: normalized,
    lang,
    limit,
  });
  setCached(key, data);
  return data;
}

export async function searchYouTubeLessons(
  query: string,
  lang: SearchLang,
  limit = 6,
): Promise<SearchApiResponse<YouTubeSearchResult>> {
  const normalized = query.trim();
  const key = `youtube:${lang}:${limit}:${normalized.toLowerCase()}`;
  const hit = getCached<SearchApiResponse<YouTubeSearchResult>>(key);
  if (hit) return { ...hit, cached: true };

  const data = await postJson<SearchApiResponse<YouTubeSearchResult>>('/api/search/youtube', {
    query: normalized,
    lang,
    limit,
  });
  setCached(key, data);
  return data;
}

export async function runAiResearch(
  query: string,
  lang: SearchLang,
  includeVideos = true,
): Promise<ResearchApiResponse> {
  const normalized = query.trim();
  const key = `research:${lang}:${includeVideos ? 1 : 0}:${normalized.toLowerCase()}`;
  const hit = getCached<ResearchApiResponse>(key);
  if (hit) return { ...hit, cached: true };

  const data = await postJson<ResearchApiResponse>('/api/research', {
    query: normalized,
    lang,
    limit: 5,
    includeVideos,
  });
  if (data.aiAvailable) {
    setCached(key, data);
  }
  return data;
}

export async function requestSirajFeedback(input: {
  problemTitle: string;
  language: string;
  code: string;
}): Promise<SirajFeedbackResponse> {
  return postJson<SirajFeedbackResponse>('/api/feedback', {
    problemTitle: input.problemTitle,
    language: input.language,
    code: input.code,
  });
}
