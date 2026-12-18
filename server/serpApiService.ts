import type { BaseResponse, EngineParameters } from 'serpapi';
import { searchPublicWeb, searchPublicYouTube } from './publicSearchFallback.js';

export type SearchLang = 'ar' | 'en' | 'both';
export type SearchEngineType = 'google' | 'youtube';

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

export interface SearchResponse<T> {
  available: boolean;
  engine: SearchEngineType;
  query: string;
  lang: SearchLang;
  cached: boolean;
  results: T[];
}

export type SerpApiErrorCode =
  | 'NOT_CONFIGURED'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMIT'
  | 'DAILY_USER_LIMIT'
  | 'DAILY_GLOBAL_LIMIT'
  | 'UPSTREAM_RATE_LIMIT'
  | 'UPSTREAM_AUTH_ERROR'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_ERROR';

export class SerpApiServiceError extends Error {
  readonly code: SerpApiErrorCode;
  readonly status: number;
  readonly retryAfterSec?: number;
  readonly messageAr?: string;
  readonly messageEn?: string;

  constructor(
    message: string,
    code: SerpApiErrorCode,
    status: number,
    retryAfterSec?: number,
    bilingual?: { ar?: string; en?: string },
  ) {
    super(message);
    this.name = 'SerpApiServiceError';
    this.code = code;
    this.status = status;
    this.retryAfterSec = retryAfterSec;
    this.messageAr = bilingual?.ar;
    this.messageEn = bilingual?.en;
  }
}

export type SerpApiFetcher = (
  engine: string,
  params: EngineParameters,
) => Promise<BaseResponse>;

export interface SearchInput {
  query?: unknown;
  lang?: unknown;
  limit?: unknown;
}

export interface ValidatedSearchParams {
  query: string;
  lang: SearchLang;
  limit: number;
}

export interface SerpApiServiceOptions {
  apiKeyProvider?: () => string | undefined;
  fetcher?: SerpApiFetcher;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
  timeoutMs?: number;
  allowPublicFallback?: boolean;
  publicWebFallback?: (
    query: string,
    lang: SearchLang,
    limit: number,
  ) => Promise<WebSearchResult[]>;
  publicYouTubeFallback?: (
    query: string,
    lang: SearchLang,
    limit: number,
  ) => Promise<YouTubeSearchResult[]>;
}

export interface SearchExecutionOptions {
  beforeUpstreamCall?: () => void;
}

export function resolveDefaultCacheTtlMs(): number {
  const hours = Number(process.env.SERPAPI_CACHE_TTL_HOURS ?? 24);
  const validHours = Number.isFinite(hours) && hours > 0 ? hours : 24;
  return Math.max(60_000, Math.round(validHours * 60 * 60 * 1000));
}

const DEFAULT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_CACHE_ENTRIES = 250;
const DEFAULT_TIMEOUT_MS = 25_000;
const MIN_QUERY_LEN = 2;
const MAX_QUERY_LEN = 160;
const MIN_LIMIT = 1;
const MAX_LIMIT = 10;
const DEFAULT_LIMIT = 6;

export function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function redactSecrets(text: string, secret?: string): string {
  let out = text.replace(/api_key=[^&\s]+/gi, 'api_key=[REDACTED]');
  if (secret && secret.trim().length >= 4) {
    out = out.split(secret.trim()).join('[REDACTED]');
  }
  return out;
}

export function validateSearchInput(input: SearchInput): ValidatedSearchParams {
  if (typeof input.query !== 'string') {
    throw new SerpApiServiceError(
      'Search query must be a string.',
      'VALIDATION_ERROR',
      400,
    );
  }

  const cleaned = input.query
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < MIN_QUERY_LEN) {
    throw new SerpApiServiceError(
      `Search query must be at least ${MIN_QUERY_LEN} characters.`,
      'VALIDATION_ERROR',
      400,
    );
  }

  if (cleaned.length > MAX_QUERY_LEN) {
    throw new SerpApiServiceError(
      `Search query must be at most ${MAX_QUERY_LEN} characters.`,
      'VALIDATION_ERROR',
      400,
    );
  }

  let lang: SearchLang = 'ar';
  if (input.lang !== undefined && input.lang !== null && input.lang !== '') {
    if (input.lang === 'ar' || input.lang === 'en' || input.lang === 'both') {
      lang = input.lang;
    } else {
      throw new SerpApiServiceError(
        'Invalid language parameter. Allowed values: ar, en, both.',
        'VALIDATION_ERROR',
        400,
      );
    }
  }

  let limit = DEFAULT_LIMIT;
  if (input.limit !== undefined && input.limit !== null && input.limit !== '') {
    const num = Number(input.limit);
    if (!Number.isFinite(num)) {
      throw new SerpApiServiceError(
        'Result limit must be a valid number.',
        'VALIDATION_ERROR',
        400,
      );
    }
    limit = Math.min(MAX_LIMIT, Math.max(MIN_LIMIT, Math.floor(num)));
  }

  return { query: cleaned, lang, limit };
}

export class TtlCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlMs = DEFAULT_CACHE_TTL_MS, maxEntries = DEFAULT_MAX_CACHE_ENTRIES) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  clear(): void {
    this.store.clear();
  }

  size(): number {
    return this.store.size;
  }
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests = 24, windowMs = 60_000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  consume(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const cutoff = now - this.windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(key, active);
      return { allowed: false, retryAfterSec };
    }

    active.push(now);
    this.buckets.set(key, active);
    return { allowed: true, retryAfterSec: 0 };
  }

  clear(): void {
    this.buckets.clear();
  }
}

export interface DailyQuotaCheckResult {
  allowed: boolean;
  reason?: 'DAILY_USER_LIMIT' | 'DAILY_GLOBAL_LIMIT';
  userUsed: number;
  userCap: number;
  globalUsed: number;
  globalCap: number;
  retryAfterSec: number;
}

export class DailySearchQuotaTracker {
  private dayKey = '';
  private globalCount = 0;
  private readonly perUser = new Map<string, number>();
  private readonly userCap: number;
  private readonly globalCap: number;

  constructor(userCap?: number, globalCap?: number) {
    const envUser = Number(process.env.SERPAPI_DAILY_USER_CAP ?? 10);
    const envGlobal = Number(process.env.SERPAPI_DAILY_GLOBAL_CAP ?? 30);
    this.userCap = Math.max(
      1,
      Math.floor(userCap ?? (Number.isFinite(envUser) && envUser > 0 ? envUser : 10)),
    );
    this.globalCap = Math.max(
      1,
      Math.floor(globalCap ?? (Number.isFinite(envGlobal) && envGlobal > 0 ? envGlobal : 30)),
    );
  }

  private rollDayIfNeeded(now: number): void {
    const currentDay = new Date(now).toISOString().slice(0, 10);
    if (currentDay !== this.dayKey) {
      this.dayKey = currentDay;
      this.globalCount = 0;
      this.perUser.clear();
    }
  }

  private secondsUntilUtcMidnight(now: number): number {
    const d = new Date(now);
    const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
    return Math.max(60, Math.ceil((nextMidnight - now) / 1000));
  }

  consume(uid: string, now = Date.now()): DailyQuotaCheckResult {
    this.rollDayIfNeeded(now);
    const usedByUser = this.perUser.get(uid) ?? 0;
    const retryAfterSec = this.secondsUntilUtcMidnight(now);

    if (usedByUser >= this.userCap) {
      return {
        allowed: false,
        reason: 'DAILY_USER_LIMIT',
        userUsed: usedByUser,
        userCap: this.userCap,
        globalUsed: this.globalCount,
        globalCap: this.globalCap,
        retryAfterSec,
      };
    }

    if (this.globalCount >= this.globalCap) {
      return {
        allowed: false,
        reason: 'DAILY_GLOBAL_LIMIT',
        userUsed: usedByUser,
        userCap: this.userCap,
        globalUsed: this.globalCount,
        globalCap: this.globalCap,
        retryAfterSec,
      };
    }

    const nextUser = usedByUser + 1;
    this.perUser.set(uid, nextUser);
    this.globalCount += 1;

    return {
      allowed: true,
      userUsed: nextUser,
      userCap: this.userCap,
      globalUsed: this.globalCount,
      globalCap: this.globalCap,
      retryAfterSec: 0,
    };
  }

  peek(uid: string, now = Date.now()): DailyQuotaCheckResult {
    this.rollDayIfNeeded(now);
    const usedByUser = this.perUser.get(uid) ?? 0;
    const retryAfterSec = this.secondsUntilUtcMidnight(now);
    if (usedByUser >= this.userCap) {
      return {
        allowed: false,
        reason: 'DAILY_USER_LIMIT',
        userUsed: usedByUser,
        userCap: this.userCap,
        globalUsed: this.globalCount,
        globalCap: this.globalCap,
        retryAfterSec,
      };
    }
    if (this.globalCount >= this.globalCap) {
      return {
        allowed: false,
        reason: 'DAILY_GLOBAL_LIMIT',
        userUsed: usedByUser,
        userCap: this.userCap,
        globalUsed: this.globalCount,
        globalCap: this.globalCap,
        retryAfterSec,
      };
    }
    return {
      allowed: true,
      userUsed: usedByUser,
      userCap: this.userCap,
      globalUsed: this.globalCount,
      globalCap: this.globalCap,
      retryAfterSec: 0,
    };
  }

  clear(): void {
    this.dayKey = '';
    this.globalCount = 0;
    this.perUser.clear();
  }
}

function getLocaleParams(lang: SearchLang): { hl: string; gl: string } {
  if (lang === 'ar') return { hl: 'ar', gl: 'eg' };
  if (lang === 'en') return { hl: 'en', gl: 'us' };
  return { hl: 'en', gl: 'eg' };
}

function extractDomain(urlStr: string, fallbackSource?: unknown): string {
  if (typeof fallbackSource === 'string' && fallbackSource.trim()) {
    return fallbackSource.trim();
  }
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '');
  } catch {
    return 'web';
  }
}

export function normalizeGoogleResults(
  raw: BaseResponse,
  lang: SearchLang,
  limit: number,
): WebSearchResult[] {
  const organic = Array.isArray((raw as Record<string, unknown>).organic_results)
    ? ((raw as Record<string, unknown>).organic_results as Array<Record<string, unknown>>)
    : [];

  const results: WebSearchResult[] = [];
  for (let i = 0; i < organic.length && results.length < limit; i++) {
    const item = organic[i];
    const url = sanitizeHttpUrl(item.link);
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!url || !title) continue;

    const displayed =
      typeof item.displayed_link === 'string' && item.displayed_link.trim()
        ? item.displayed_link.trim()
        : url;

    results.push({
      id: `g-${results.length + 1}-${Buffer.from(url).toString('base64url').slice(0, 10)}`,
      title,
      url,
      displayUrl: displayed,
      source: extractDomain(url, item.source),
      snippet: typeof item.snippet === 'string' ? item.snippet.trim() : '',
      position: typeof item.position === 'number' ? item.position : results.length + 1,
      lang,
    });
  }
  return results;
}

export function normalizeYouTubeResults(
  raw: BaseResponse,
  lang: SearchLang,
  limit: number,
): YouTubeSearchResult[] {
  const videos = Array.isArray((raw as Record<string, unknown>).video_results)
    ? ((raw as Record<string, unknown>).video_results as Array<Record<string, unknown>>)
    : [];

  const results: YouTubeSearchResult[] = [];
  for (let i = 0; i < videos.length && results.length < limit; i++) {
    const item = videos[i];
    const url = sanitizeHttpUrl(item.link);
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!url || !title) continue;

    const channelObj =
      item.channel && typeof item.channel === 'object'
        ? (item.channel as Record<string, unknown>)
        : null;
    const channelName =
      (channelObj && typeof channelObj.name === 'string' && channelObj.name.trim()) ||
      (typeof item.channel_name === 'string' && item.channel_name.trim()) ||
      'YouTube';

    let thumbnailUrl: string | null = null;
    if (typeof item.thumbnail === 'string') {
      thumbnailUrl = sanitizeHttpUrl(item.thumbnail);
    } else if (item.thumbnail && typeof item.thumbnail === 'object') {
      const thumbObj = item.thumbnail as Record<string, unknown>;
      thumbnailUrl = sanitizeHttpUrl(thumbObj.static ?? thumbObj.rich);
    }

    const viewsRaw = item.views;
    const views =
      typeof viewsRaw === 'number'
        ? viewsRaw.toLocaleString('en-US')
        : typeof viewsRaw === 'string'
        ? viewsRaw.trim()
        : '';

    results.push({
      id: `yt-${results.length + 1}-${Buffer.from(url).toString('base64url').slice(0, 10)}`,
      title,
      url,
      channelName,
      duration: typeof item.length === 'string' ? item.length.trim() : '',
      views,
      publishedDate:
        typeof item.published_date === 'string' ? item.published_date.trim() : '',
      thumbnailUrl,
      description:
        typeof item.description === 'string' ? item.description.trim() : '',
      lang,
    });
  }
  return results;
}

async function defaultSerpApiFetcher(
  engine: string,
  params: EngineParameters,
): Promise<BaseResponse> {
  const { getJson } = await import('serpapi');
  return getJson(engine, params);
}

export function createSerpApiService(options: SerpApiServiceOptions = {}) {
  const apiKeyProvider = options.apiKeyProvider ?? (() => process.env.SERPAPI_KEY);
  const fetcher = options.fetcher ?? defaultSerpApiFetcher;
  const allowPublicFallback =
    options.allowPublicFallback ?? (!options.apiKeyProvider && !options.fetcher);
  const runPublicWebFallback = options.publicWebFallback ?? searchPublicWeb;
  const runPublicYouTubeFallback = options.publicYouTubeFallback ?? searchPublicYouTube;
  const cache = new TtlCache<WebSearchResult[] | YouTubeSearchResult[]>(
    options.cacheTtlMs ?? resolveDefaultCacheTtlMs(),
    options.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES,
  );
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  function getApiKeyOrNull(): string | null {
    const key = apiKeyProvider()?.trim();
    if (!key || key === 'MY_SERPAPI_KEY') {
      return null;
    }
    return key;
  }

  function requireApiKey(): string {
    const key = getApiKeyOrNull();
    if (!key) {
      throw new SerpApiServiceError(
        'SerpApi is not configured on the server (missing SERPAPI_KEY).',
        'NOT_CONFIGURED',
        503,
      );
    }
    return key;
  }

  function mapUpstreamError(err: unknown, apiKey: string): SerpApiServiceError {
    if (err instanceof SerpApiServiceError) return err;
    const rawMsg = redactSecrets(
      err instanceof Error ? err.message : String(err),
      apiKey,
    );
    const lower = rawMsg.toLowerCase();

    if (lower.includes('429') || lower.includes('too many requests') || lower.includes('rate limit') || lower.includes('run out of searches')) {
      return new SerpApiServiceError(
        'Search quota or upstream rate limit exceeded. Please try again shortly.',
        'UPSTREAM_RATE_LIMIT',
        429,
        60,
      );
    }
    if (lower.includes('401') || lower.includes('403') || lower.includes('invalid api key')) {
      return new SerpApiServiceError(
        'Search service authentication failed on the server.',
        'UPSTREAM_AUTH_ERROR',
        502,
      );
    }
    if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('abort')) {
      return new SerpApiServiceError(
        'Search request timed out. Please try again.',
        'UPSTREAM_TIMEOUT',
        504,
      );
    }

    return new SerpApiServiceError(
      'Unable to complete search request right now.',
      'UPSTREAM_ERROR',
      502,
    );
  }

  async function executeWithTimeout(
    engine: string,
    params: EngineParameters,
    apiKey: string,
  ): Promise<BaseResponse> {
    const response = await fetcher(engine, {
      ...params,
      api_key: apiKey,
      timeout: timeoutMs,
    });

    if (response && typeof (response as Record<string, unknown>).error === 'string') {
      const upstreamErr = String((response as Record<string, unknown>).error);
      throw mapUpstreamError(new Error(upstreamErr), apiKey);
    }

    return response;
  }

  async function searchGoogle(
    input: SearchInput,
    execOptions: SearchExecutionOptions = {},
  ): Promise<SearchResponse<WebSearchResult>> {
    const { query, lang, limit } = validateSearchInput(input);
    const cacheKey = `google:${lang}:${limit}:${query.toLowerCase()}`;
    const hit = cache.get(cacheKey) as WebSearchResult[] | undefined;
    if (hit) {
      return {
        available: true,
        engine: 'google',
        query,
        lang,
        cached: true,
        results: hit,
      };
    }

    const apiKey = getApiKeyOrNull();
    if (!apiKey) {
      if (!allowPublicFallback) {
        requireApiKey();
      }
      execOptions.beforeUpstreamCall?.();
      const results = await runPublicWebFallback(query, lang, limit);
      if (results.length > 0) {
        cache.set(cacheKey, results);
      }
      return {
        available: true,
        engine: 'google',
        query,
        lang,
        cached: false,
        results,
      };
    }

    execOptions.beforeUpstreamCall?.();
    const { hl, gl } = getLocaleParams(lang);
    try {
      const raw = await executeWithTimeout(
        'google',
        {
          q: query,
          hl,
          gl,
          num: limit,
          safe: 'active',
        },
        apiKey,
      );
      const results = normalizeGoogleResults(raw, lang, limit);
      if (results.length === 0 && allowPublicFallback) {
        const fallbackResults = await runPublicWebFallback(query, lang, limit);
        if (fallbackResults.length > 0) {
          cache.set(cacheKey, fallbackResults);
          return {
            available: true,
            engine: 'google',
            query,
            lang,
            cached: false,
            results: fallbackResults,
          };
        }
      }
      cache.set(cacheKey, results);
      return {
        available: true,
        engine: 'google',
        query,
        lang,
        cached: false,
        results,
      };
    } catch (err) {
      const mapped = mapUpstreamError(err, apiKey);
      if (
        allowPublicFallback &&
        (mapped.code === 'UPSTREAM_RATE_LIMIT' ||
          mapped.code === 'UPSTREAM_AUTH_ERROR' ||
          mapped.code === 'UPSTREAM_TIMEOUT' ||
          mapped.code === 'UPSTREAM_ERROR')
      ) {
        const fallbackResults = await runPublicWebFallback(query, lang, limit);
        if (fallbackResults.length > 0) {
          cache.set(cacheKey, fallbackResults);
        }
        return {
          available: true,
          engine: 'google',
          query,
          lang,
          cached: false,
          results: fallbackResults,
        };
      }
      throw mapped;
    }
  }

  async function searchYouTube(
    input: SearchInput,
    execOptions: SearchExecutionOptions = {},
  ): Promise<SearchResponse<YouTubeSearchResult>> {
    const { query, lang, limit } = validateSearchInput(input);
    const cacheKey = `youtube:${lang}:${limit}:${query.toLowerCase()}`;
    const hit = cache.get(cacheKey) as YouTubeSearchResult[] | undefined;
    if (hit) {
      return {
        available: true,
        engine: 'youtube',
        query,
        lang,
        cached: true,
        results: hit,
      };
    }

    const apiKey = getApiKeyOrNull();
    if (!apiKey) {
      if (!allowPublicFallback) {
        requireApiKey();
      }
      execOptions.beforeUpstreamCall?.();
      const results = await runPublicYouTubeFallback(query, lang, limit);
      if (results.length > 0) {
        cache.set(cacheKey, results);
      }
      return {
        available: true,
        engine: 'youtube',
        query,
        lang,
        cached: false,
        results,
      };
    }

    execOptions.beforeUpstreamCall?.();
    const { hl, gl } = getLocaleParams(lang);
    try {
      const raw = await executeWithTimeout(
        'youtube',
        {
          search_query: query,
          hl,
          gl,
        },
        apiKey,
      );
      const results = normalizeYouTubeResults(raw, lang, limit);
      if (results.length === 0 && allowPublicFallback) {
        const fallbackResults = await runPublicYouTubeFallback(query, lang, limit);
        if (fallbackResults.length > 0) {
          cache.set(cacheKey, fallbackResults);
          return {
            available: true,
            engine: 'youtube',
            query,
            lang,
            cached: false,
            results: fallbackResults,
          };
        }
      }
      cache.set(cacheKey, results);
      return {
        available: true,
        engine: 'youtube',
        query,
        lang,
        cached: false,
        results,
      };
    } catch (err) {
      const mapped = mapUpstreamError(err, apiKey);
      if (
        allowPublicFallback &&
        (mapped.code === 'UPSTREAM_RATE_LIMIT' ||
          mapped.code === 'UPSTREAM_AUTH_ERROR' ||
          mapped.code === 'UPSTREAM_TIMEOUT' ||
          mapped.code === 'UPSTREAM_ERROR')
      ) {
        const fallbackResults = await runPublicYouTubeFallback(query, lang, limit);
        if (fallbackResults.length > 0) {
          cache.set(cacheKey, fallbackResults);
        }
        return {
          available: true,
          engine: 'youtube',
          query,
          lang,
          cached: false,
          results: fallbackResults,
        };
      }
      throw mapped;
    }
  }

  return {
    searchGoogle,
    searchYouTube,
    clearCache: () => cache.clear(),
    cacheSize: () => cache.size(),
  };
}

export type SerpApiService = ReturnType<typeof createSerpApiService>;
