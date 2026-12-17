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

export class ResearchClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfterSec?: number;

  constructor(message: string, code: string, status: number, retryAfterSec?: number) {
    super(message);
    this.name = 'ResearchClientError';
    this.code = code;
    this.status = status;
    this.retryAfterSec = retryAfterSec;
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

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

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
