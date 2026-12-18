import type { GoogleGenAI } from '@google/genai';
import {
  resolveDefaultCacheTtlMs,
  sanitizeHttpUrl,
  SearchExecutionOptions,
  SearchLang,
  SerpApiService,
  SerpApiServiceError,
  TtlCache,
  validateSearchInput,
  WebSearchResult,
  YouTubeSearchResult,
} from './serpApiService.js';

export interface ResearchCitation {
  title: string;
  url: string;
  source: string;
  kind: 'web' | 'video';
}

export interface ResearchResponse {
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

export interface GeminiSynthesizerPayload {
  query: string;
  lang: SearchLang;
  webResults: WebSearchResult[];
  videoResults: YouTubeSearchResult[];
}

export interface GeminiSynthesisResult {
  explanationAr: string;
  explanationEn: string;
  takeawaysAr: string[];
  takeawaysEn: string[];
  citations: ResearchCitation[];
}

export type GeminiResearchSynthesizer = (
  payload: GeminiSynthesizerPayload,
) => Promise<GeminiSynthesisResult>;

export interface ResearchServiceOptions {
  serpApiService: SerpApiService;
  synthesizer?: GeminiResearchSynthesizer;
  geminiKeyProvider?: () => string | undefined;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
}

const DEFAULT_RESEARCH_CACHE_MAX = 120;

async function getGeminiClientFromKey(apiKey: string | undefined): Promise<GoogleGenAI | null> {
  const key = apiKey?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  try {
    const { GoogleGenAI: GenAIClient } = await import('@google/genai');
    return new GenAIClient({
      apiKey: key,
      httpOptions: {
        timeout: 14_000,
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  } catch (err) {
    console.error(
      '[research] Gemini client init failed:',
      err instanceof Error ? err.name : 'UnknownError',
    );
    return null;
  }
}

function buildFallbackCitations(
  webResults: WebSearchResult[],
  videoResults: YouTubeSearchResult[],
): ResearchCitation[] {
  const out: ResearchCitation[] = [];
  for (const w of webResults.slice(0, 4)) {
    out.push({ title: w.title, url: w.url, source: w.source, kind: 'web' });
  }
  for (const v of videoResults.slice(0, 2)) {
    out.push({ title: v.title, url: v.url, source: v.channelName, kind: 'video' });
  }
  return out;
}

function groundCitations(
  rawCitations: unknown,
  webResults: WebSearchResult[],
  videoResults: YouTubeSearchResult[],
): ResearchCitation[] {
  const allowedByUrl = new Map<string, ResearchCitation>();
  for (const w of webResults) {
    allowedByUrl.set(w.url, {
      title: w.title,
      url: w.url,
      source: w.source,
      kind: 'web',
    });
  }
  for (const v of videoResults) {
    allowedByUrl.set(v.url, {
      title: v.title,
      url: v.url,
      source: v.channelName,
      kind: 'video',
    });
  }

  const verified: ResearchCitation[] = [];
  const seen = new Set<string>();

  if (Array.isArray(rawCitations)) {
    for (const item of rawCitations) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const url = sanitizeHttpUrl(obj.url);
      if (!url) continue;
      const match = allowedByUrl.get(url);
      if (!match || seen.has(match.url)) continue;
      seen.add(match.url);
      verified.push(match);
    }
  }

  if (verified.length === 0) {
    return buildFallbackCitations(webResults, videoResults);
  }
  return verified.slice(0, 6);
}

export function createDefaultGeminiSynthesizer(
  geminiKeyProvider: () => string | undefined = () => process.env.GEMINI_API_KEY,
): GeminiResearchSynthesizer {
  return async ({ query, lang, webResults, videoResults }) => {
    const ai = await getGeminiClientFromKey(geminiKeyProvider());
    if (!ai) {
      throw new SerpApiServiceError(
        'Gemini AI is not configured on the server (missing GEMINI_API_KEY).',
        'NOT_CONFIGURED',
        503,
      );
    }

    const sourcesContext = [
      ...webResults.slice(0, 5).map(
        (r, idx) =>
          `[Web ${idx + 1}] Title: ${r.title}\nSource: ${r.source}\nURL: ${r.url}\nSnippet: ${r.snippet}`,
      ),
      ...videoResults.slice(0, 3).map(
        (v, idx) =>
          `[Video ${idx + 1}] Title: ${v.title}\nChannel: ${v.channelName}\nDuration: ${v.duration || 'N/A'}\nURL: ${v.url}\nDescription: ${v.description}`,
      ),
    ].join('\n\n');

    const systemInstruction = `You are Prof. Siraj (الأستاذ سراج), a senior computer science educator on Hekayet Code helping university and competitive programming students.
Synthesize the provided live search results into an accurate, beginner-friendly yet technically sound bilingual study brief.
Rules:
1. Ground your explanation strictly in the provided Web and Video search sources. Do NOT invent URLs, benchmarks, or unverified claims.
2. Only present facts supported by the provided sources or standard computer science definitions matching those sources; if the sources do not cover part of the question, explicitly say so instead of guessing.
3. Provide BOTH a clear Arabic explanation (explanationAr, friendly educational Arabic keeping programming keywords in English) AND a clear English explanation (explanationEn).
4. Provide 3 to 5 concise takeaways in Arabic (takeawaysAr) and 3 to 5 concise takeaways in English (takeawaysEn).
5. In citations, ONLY include URLs that appear verbatim in the provided sources list.
6. Keep code/complexity notation clean (e.g. O(N log N)).`;

    const promptInput = `Topic Query: ${query}
Preferred Search Language Mode: ${lang}

Live Search Sources:
${sourcesContext || '(No external sources returned)'}`;

    const schemaResponseFormat = {
      type: 'text' as const,
      mime_type: 'application/json' as const,
      schema: {
        type: 'object',
        properties: {
          explanationAr: {
            type: 'string',
            description: 'Clear educational explanation in Arabic with English technical terms.',
          },
          explanationEn: {
            type: 'string',
            description: 'Clear educational explanation in English.',
          },
          takeawaysAr: {
            type: 'array',
            items: { type: 'string' },
            description: '3 to 5 concise Arabic bullet takeaways.',
          },
          takeawaysEn: {
            type: 'array',
            items: { type: 'string' },
            description: '3 to 5 concise English bullet takeaways.',
          },
          citations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                url: { type: 'string' },
                source: { type: 'string' },
                kind: { type: 'string' },
              },
              required: ['title', 'url', 'source', 'kind'],
            },
            description: 'Cited source links chosen strictly from the provided sources.',
          },
        },
        required: [
          'explanationAr',
          'explanationEn',
          'takeawaysAr',
          'takeawaysEn',
          'citations',
        ],
      },
    };

    const callInteraction = (model: string, withThinking: boolean) =>
      ai.interactions.create({
        model,
        input: promptInput,
        system_instruction: systemInstruction,
        store: false,
        ...(withThinking ? { generation_config: { thinking_level: 'low' as const } } : {}),
        response_format: schemaResponseFormat,
      });

    let interaction;
    try {
      interaction = await callInteraction('gemini-3.5-flash-lite', false);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      const lowerMsg = msg.toLowerCase();
      const isTransient =
        lowerMsg.includes('429') ||
        lowerMsg.includes('503') ||
        lowerMsg.includes('too_many_requests') ||
        lowerMsg.includes('resource_exhausted') ||
        lowerMsg.includes('quota') ||
        lowerMsg.includes('rate limit') ||
        lowerMsg.includes('service_unavailable');

      if (!isTransient) {
        interaction = await callInteraction('gemini-4-hydrogen', true);
      } else {
        throw firstErr;
      }
    }

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('Empty AI research response');
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const toList = (val: unknown): string[] =>
      Array.isArray(val)
        ? val
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((x) => x.trim())
            .slice(0, 5)
        : [];

    return {
      explanationAr:
        typeof parsed.explanationAr === 'string' ? parsed.explanationAr.trim() : '',
      explanationEn:
        typeof parsed.explanationEn === 'string' ? parsed.explanationEn.trim() : '',
      takeawaysAr: toList(parsed.takeawaysAr),
      takeawaysEn: toList(parsed.takeawaysEn),
      citations: groundCitations(parsed.citations, webResults, videoResults),
    };
  };
}

export function createResearchService(options: ResearchServiceOptions) {
  const { serpApiService } = options;
  const synthesizer =
    options.synthesizer ??
    createDefaultGeminiSynthesizer(options.geminiKeyProvider);
  const cache = new TtlCache<ResearchResponse>(
    options.cacheTtlMs ?? resolveDefaultCacheTtlMs(),
    options.maxCacheEntries ?? DEFAULT_RESEARCH_CACHE_MAX,
  );

  async function researchTopic(
    input: {
      query?: unknown;
      lang?: unknown;
      limit?: unknown;
      includeVideos?: unknown;
    },
    execOptions: SearchExecutionOptions = {},
  ): Promise<ResearchResponse> {
    const { query, lang, limit } = validateSearchInput({
      query: input.query,
      lang: input.lang,
      limit: input.limit ?? 5,
    });
    const includeVideos = input.includeVideos !== false;
    const cacheKey = `research:${lang}:${limit}:${includeVideos ? 'v1' : 'v0'}:${query.toLowerCase()}`;

    const cachedHit = cache.get(cacheKey);
    if (cachedHit) {
      return { ...cachedHit, cached: true };
    }

    const hasArabic = /[\u0600-\u06FF]/.test(query);
    const youtubeQuery =
      lang === 'ar' || hasArabic
        ? query
        : /tutorial|programming|course/i.test(query)
        ? query
        : `${query} programming tutorial`;

    const [googleSettled, youtubeSettled] = await Promise.allSettled([
      serpApiService.searchGoogle({ query, lang, limit }, execOptions),
      includeVideos
        ? serpApiService.searchYouTube(
            {
              query: youtubeQuery,
              lang,
              limit: Math.min(4, limit),
            },
            execOptions,
          )
        : Promise.resolve(null),
    ]);

    if (googleSettled.status === 'rejected') {
      throw googleSettled.reason;
    }

    const webResults = googleSettled.value.results;
    const videoResults =
      youtubeSettled.status === 'fulfilled' && youtubeSettled.value
        ? youtubeSettled.value.results
        : [];

    const fallbackCitations = buildFallbackCitations(webResults, videoResults);

    try {
      const AI_SYNTHESIS_TIMEOUT_MS = 15_000;
      let timerId: ReturnType<typeof setTimeout> | undefined;
      const synthesis = await Promise.race([
        synthesizer({
          query,
          lang,
          webResults,
          videoResults,
        }),
        new Promise<never>((_resolve, reject) => {
          timerId = setTimeout(
            () => reject(new Error('AI synthesis timed out')),
            AI_SYNTHESIS_TIMEOUT_MS,
          );
        }),
      ]).finally(() => {
        if (timerId !== undefined) clearTimeout(timerId);
      });

      const grounded = groundCitations(synthesis.citations, webResults, videoResults);

      const response: ResearchResponse = {
        available: true,
        aiAvailable: true,
        query,
        lang,
        cached: false,
        explanationAr: synthesis.explanationAr,
        explanationEn: synthesis.explanationEn,
        takeawaysAr: synthesis.takeawaysAr,
        takeawaysEn: synthesis.takeawaysEn,
        citations: grounded.length > 0 ? grounded : fallbackCitations,
        webResults,
        videoResults,
        generatedAt: new Date().toISOString(),
      };

      cache.set(cacheKey, response);
      return response;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const lowerMsg = msg.toLowerCase();
      const isQuota =
        lowerMsg.includes('resource_exhausted') ||
        lowerMsg.includes('429') ||
        lowerMsg.includes('too_many_requests') ||
        lowerMsg.includes('quota');
      const isMissingKey =
        err instanceof SerpApiServiceError && err.code === 'NOT_CONFIGURED';

      return {
        available: true,
        aiAvailable: false,
        aiError: isMissingKey
          ? 'GEMINI_API_KEY is not configured on the server; showing verified search sources.'
          : isQuota
          ? 'AI synthesis rate limit reached temporarily; showing verified search sources.'
          : 'AI synthesis is temporarily unavailable; showing verified search sources.',
        query,
        lang,
        cached: false,
        explanationAr: '',
        explanationEn: '',
        takeawaysAr: [],
        takeawaysEn: [],
        citations: fallbackCitations,
        webResults,
        videoResults,
        generatedAt: new Date().toISOString(),
      };
    }
  }

  return {
    researchTopic,
    clearCache: () => cache.clear(),
  };
}

export type ResearchService = ReturnType<typeof createResearchService>;
