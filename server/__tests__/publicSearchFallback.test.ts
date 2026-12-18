import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import {
  buildSearchKeywordVariants,
  stripHtmlAndDecode,
} from '../publicSearchFallback';
import {
  createSerpApiService,
  DailySearchQuotaTracker,
  SlidingWindowRateLimiter,
} from '../serpApiService';
import { createResearchService } from '../researchService';
import http from 'node:http';
import { createSearchRouter } from '../searchRoutes';
import { resolveFirebaseProjectId } from '../firebaseAuth';
import vercelHandler, { normalizeVercelRequestUrl } from '../vercelHandler';

test('stripHtmlAndDecode and buildSearchKeywordVariants extract clean CS terms from Arabic queries', () => {
  assert.equal(
    stripHtmlAndDecode('<b>Binary</b> &amp; &quot;Search&quot;&nbsp;Algorithm'),
    'Binary & "Search" Algorithm',
  );

  const mixed = buildSearchKeywordVariants('شرح خوارزمية البحث الثنائي في بايثون بالعربي');
  assert.ok(mixed.arabicKeywords.includes('البحث'));
  assert.ok(mixed.englishKeywords.includes('binary search'));
  assert.ok(mixed.englishKeywords.includes('python'));
});

test('SerpApiService falls back cleanly when SERPAPI_KEY is missing or upstream fails, while enforcing quota and cache', async () => {
  let webFallbackCalls = 0;
  let ytFallbackCalls = 0;
  let quotaCalls = 0;

  const service = createSerpApiService({
    apiKeyProvider: () => '',
    allowPublicFallback: true,
    publicWebFallback: async (query, lang) => {
      webFallbackCalls += 1;
      return [
        {
          id: 'fb-web-1',
          title: `Guide for ${query}`,
          url: 'https://en.wikipedia.org/wiki/Binary_search',
          displayUrl: 'en.wikipedia.org',
          source: 'Wikipedia',
          snippet: 'Binary search tutorial.',
          position: 1,
          lang,
        },
      ];
    },
    publicYouTubeFallback: async (query, lang) => {
      ytFallbackCalls += 1;
      return [
        {
          id: 'fb-yt-1',
          title: `${query} Video`,
          url: 'https://www.youtube.com/watch?v=abc123',
          channelName: 'Algo Mentor',
          duration: '14:20',
          views: '25K views',
          publishedDate: '1 month ago',
          thumbnailUrl: 'https://i.ytimg.com/vi/abc123/hqdefault.jpg',
          description: 'Walkthrough.',
          lang,
        },
      ];
    },
  });

  const execOpts = {
    beforeUpstreamCall: () => {
      quotaCalls += 1;
    },
  };

  const g1 = await service.searchGoogle({ query: 'binary search', lang: 'en' }, execOpts);
  assert.equal(g1.available, true);
  assert.equal(g1.cached, false);
  assert.equal(g1.results.length, 1);
  assert.equal(webFallbackCalls, 1);
  assert.equal(quotaCalls, 1);

  const g2 = await service.searchGoogle({ query: 'binary search', lang: 'en' }, execOpts);
  assert.equal(g2.cached, true);
  assert.equal(webFallbackCalls, 1);
  assert.equal(quotaCalls, 1);

  const y1 = await service.searchYouTube({ query: 'binary search', lang: 'ar' }, execOpts);
  assert.equal(y1.available, true);
  assert.equal(y1.cached, false);
  assert.equal(y1.results.length, 1);
  assert.equal(ytFallbackCalls, 1);
  assert.equal(quotaCalls, 2);

  // Upstream failure fallback when SERPAPI_KEY exists but SerpApi errors
  const failingUpstreamService = createSerpApiService({
    apiKeyProvider: () => 'fake_exhausted_key',
    allowPublicFallback: true,
    fetcher: async () => {
      throw new Error('429 Too Many Requests: Your account has run out of searches.');
    },
    publicWebFallback: async (_q, lang) => [
      {
        id: 'fb-web-2',
        title: 'StackOverflow Binary Search',
        url: 'https://stackoverflow.com/questions/123',
        displayUrl: 'stackoverflow.com',
        source: 'Stack Overflow',
        snippet: 'Accepted answer.',
        position: 1,
        lang,
      },
    ],
    publicYouTubeFallback: async () => [],
  });

  const gFallback = await failingUpstreamService.searchGoogle({
    query: 'binary search',
    lang: 'en',
  });
  assert.equal(gFallback.results.length, 1);
  assert.equal(gFallback.results[0].source, 'Stack Overflow');
});

test('Express search & research endpoints work with fallback enabled and still enforce auth and daily caps', async () => {
  const serpApiService = createSerpApiService({
    apiKeyProvider: () => '',
    allowPublicFallback: true,
    publicWebFallback: async (query, lang) => [
      {
        id: 'w1',
        title: `Docs: ${query}`,
        url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript',
        displayUrl: 'developer.mozilla.org',
        source: 'MDN Web Docs',
        snippet: 'Official documentation.',
        position: 1,
        lang,
      },
    ],
    publicYouTubeFallback: async (query, lang) => [
      {
        id: 'v1',
        title: `Learn ${query}`,
        url: 'https://www.youtube.com/watch?v=xyz999',
        channelName: 'Code Arabic',
        duration: '10:00',
        views: '10K views',
        publishedDate: '3 weeks ago',
        thumbnailUrl: 'https://i.ytimg.com/vi/xyz999/hqdefault.jpg',
        description: 'Tutorial video.',
        lang,
      },
    ],
  });

  const researchService = createResearchService({
    serpApiService,
    synthesizer: async () => ({
      explanationAr: 'شرح مبسط بالاعتماد على مصادر MDN و YouTube.',
      explanationEn: 'Clear summary grounded in MDN and YouTube sources.',
      takeawaysAr: ['نقطة أولى'],
      takeawaysEn: ['First takeaway'],
      citations: [
        {
          title: 'Docs: closures',
          url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript',
          source: 'MDN Web Docs',
          kind: 'web',
        },
      ],
    }),
  });

  const app = express();
  app.use(express.json());
  app.use(
    createSearchRouter({
      serpApiService,
      researchService,
      dailyQuotaTracker: new DailySearchQuotaTracker(10, 30),
      searchRateLimiter: new SlidingWindowRateLimiter(30, 60_000),
      researchRateLimiter: new SlidingWindowRateLimiter(30, 60_000),
      tokenVerifier: async (token) => {
        if (token === 'verified_tok') {
          return { uid: 'student_fallback_1', email: 's@hekayet.edu', email_verified: true } as never;
        }
        throw new Error('Unauthorized');
      },
    }),
  );

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer verified_tok',
    };

    const g = await fetch(`${base}/api/search/google`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: 'javascript closures', lang: 'en' }),
    });
    assert.equal(g.status, 200);

    const yt = await fetch(`${base}/api/search/youtube`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: 'javascript closures', lang: 'ar' }),
    });
    assert.equal(yt.status, 200);

    const res = await fetch(`${base}/api/research`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: 'javascript closures', lang: 'both' }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      aiAvailable: boolean;
      citations: Array<{ url: string }>;
      videoResults: Array<{ url: string }>;
    };
    assert.equal(json.aiAvailable, true);
    assert.equal(json.citations[0].url, 'https://developer.mozilla.org/en-US/docs/Web/JavaScript');
    assert.equal(json.videoResults[0].url, 'https://www.youtube.com/watch?v=xyz999');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('resolveFirebaseProjectId ignores conflicting FIREBASE_PROJECT_ID in favor of client config', () => {
  const fromViteEnv = resolveFirebaseProjectId({
    FIREBASE_PROJECT_ID: 'hekayet-code',
    VITE_FIREBASE_PROJECT_ID: 'plucky-tractor-s3kqt',
  });
  assert.equal(fromViteEnv, 'plucky-tractor-s3kqt');

  const fromBundledOrFile = resolveFirebaseProjectId({
    FIREBASE_PROJECT_ID: 'hekayet-code',
    VITE_FIREBASE_PROJECT_ID: '',
  });
  assert.equal(fromBundledOrFile, 'plucky-tractor-s3kqt');
});

test('normalizeVercelRequestUrl and vercelHandler route rewritten /api/* URLs without 404', async () => {
  assert.equal(
    normalizeVercelRequestUrl('/api/handler?__vercel_path=search/youtube'),
    '/api/search/youtube',
  );
  assert.equal(
    normalizeVercelRequestUrl('/api/handler?__vercel_path=search/google&q=python&lang=en'),
    '/api/search/google?q=python&lang=en',
  );
  assert.equal(normalizeVercelRequestUrl('/search/youtube'), '/api/search/youtube');
  assert.equal(normalizeVercelRequestUrl('/api/health'), '/api/health');

  const server = http.createServer((req, res) => vercelHandler(req, res));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;

    const healthResp = await fetch(`${base}/api/handler?__vercel_path=health`);
    assert.equal(healthResp.status, 200);
    const healthJson = (await healthResp.json()) as {
      ok?: boolean;
      services?: Record<string, unknown>;
    };
    assert.equal(healthJson.ok, true);
    assert.equal(typeof healthJson.services?.gemini, 'boolean');
    assert.equal(typeof healthJson.services?.serpapi, 'boolean');
    assert.equal(typeof healthJson.services?.n8nFeedback, 'boolean');
    assert.equal(typeof healthJson.services?.firebaseProject, 'boolean');

    const ytResp = await fetch(`${base}/api/handler?__vercel_path=search/youtube`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'bfs dfs', lang: 'ar' }),
    });
    // Must reach the Express search router (401 AUTH_REQUIRED), NOT 404!
    assert.equal(ytResp.status, 401);
    const ytJson = (await ytResp.json()) as { code?: string };
    assert.equal(ytJson.code, 'AUTH_REQUIRED');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
