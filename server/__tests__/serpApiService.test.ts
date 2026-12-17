import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import {
  createSerpApiService,
  SerpApiServiceError,
  SlidingWindowRateLimiter,
  validateSearchInput,
} from '../serpApiService';
import { createResearchService } from '../researchService';
import { createSearchRouter } from '../searchRoutes';

test('validateSearchInput normalizes valid queries and rejects invalid inputs', () => {
  const valid = validateSearchInput({
    query: '   binary   search   c++  ',
    lang: 'en',
    limit: 25,
  });
  assert.equal(valid.query, 'binary search c++');
  assert.equal(valid.lang, 'en');
  assert.equal(valid.limit, 10);

  assert.throws(
    () => validateSearchInput({ query: 'a' }),
    (err: unknown) => err instanceof SerpApiServiceError && err.code === 'VALIDATION_ERROR',
  );
  assert.throws(
    () => validateSearchInput({ query: 'x'.repeat(161) }),
    (err: unknown) => err instanceof SerpApiServiceError && err.code === 'VALIDATION_ERROR',
  );
  assert.throws(
    () => validateSearchInput({ query: 'python', lang: 'fr' }),
    (err: unknown) => err instanceof SerpApiServiceError && err.code === 'VALIDATION_ERROR',
  );
});

test('Google Search normalizes results, sanitizes unsafe URLs, and caches responses', async () => {
  let callCount = 0;
  const service = createSerpApiService({
    apiKeyProvider: () => 'test_serpapi_secret_abc',
    fetcher: async (engine, params) => {
      callCount += 1;
      assert.equal(engine, 'google');
      assert.equal(params.hl, 'ar');
      assert.equal(params.gl, 'eg');
      assert.equal(params.q, 'بايثون القواميس');
      return {
        search_metadata: { id: 'search_1', status: 'Success' },
        organic_results: [
          {
            position: 1,
            title: 'Python Dictionaries Guide',
            link: 'https://docs.python.org/3/tutorial/datastructures.html',
            displayed_link: 'docs.python.org › tutorial',
            source: 'Python Docs',
            snippet: 'Learn how dictionaries store key-value pairs in Python.',
          },
          {
            position: 2,
            title: 'Unsafe Script Link',
            link: 'javascript:alert(1)',
            snippet: 'Should be filtered out.',
          },
        ],
      };
    },
  });

  const first = await service.searchGoogle({ query: 'بايثون القواميس', lang: 'ar', limit: 5 });
  assert.equal(first.available, true);
  assert.equal(first.engine, 'google');
  assert.equal(first.cached, false);
  assert.equal(first.results.length, 1);
  assert.equal(first.results[0].source, 'Python Docs');
  assert.equal(first.results[0].url, 'https://docs.python.org/3/tutorial/datastructures.html');

  const second = await service.searchGoogle({ query: 'بايثون القواميس', lang: 'ar', limit: 5 });
  assert.equal(second.cached, true);
  assert.equal(callCount, 1);
});

test('YouTube Search normalizes video metadata and caches results', async () => {
  let callCount = 0;
  const service = createSerpApiService({
    apiKeyProvider: () => 'test_serpapi_secret_abc',
    fetcher: async (engine, params) => {
      callCount += 1;
      assert.equal(engine, 'youtube');
      assert.equal(params.search_query, 'dynamic programming');
      return {
        search_metadata: { id: 'yt_1', status: 'Success' },
        video_results: [
          {
            title: 'Dynamic Programming for Competitive Programming',
            link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            channel: { name: 'Code Coach' },
            length: '18:42',
            views: 42000,
            published_date: '2 months ago',
            thumbnail: { static: 'https://i.ytimg.com/vi/abc/hqdefault.jpg' },
            description: 'Step-by-step DP states and transitions.',
          },
          {
            title: 'Invalid link item',
            link: 'ftp://example.com/video',
          },
        ],
      };
    },
  });

  const first = await service.searchYouTube({ query: 'dynamic programming', lang: 'en', limit: 4 });
  assert.equal(first.engine, 'youtube');
  assert.equal(first.cached, false);
  assert.equal(first.results.length, 1);
  assert.equal(first.results[0].channelName, 'Code Coach');
  assert.equal(first.results[0].duration, '18:42');
  assert.equal(first.results[0].views, '42,000');
  assert.equal(first.results[0].thumbnailUrl, 'https://i.ytimg.com/vi/abc/hqdefault.jpg');

  const second = await service.searchYouTube({ query: 'dynamic programming', lang: 'en', limit: 4 });
  assert.equal(second.cached, true);
  assert.equal(callCount, 1);
});

test('SerpApi handles missing key, upstream rate limits, timeouts, and never leaks API key', async () => {
  const unconfigured = createSerpApiService({
    apiKeyProvider: () => '',
  });
  await assert.rejects(
    () => unconfigured.searchGoogle({ query: 'binary search', lang: 'en' }),
    (err: unknown) =>
      err instanceof SerpApiServiceError &&
      err.code === 'NOT_CONFIGURED' &&
      err.status === 503,
  );

  const secret = 'SERP_SECRET_SHOULD_NEVER_APPEAR_999';
  const authFail = createSerpApiService({
    apiKeyProvider: () => secret,
    fetcher: async () => {
      throw new Error(`401 Invalid API key: ${secret} api_key=${secret}`);
    },
  });
  await assert.rejects(
    () => authFail.searchGoogle({ query: 'graphs', lang: 'en' }),
    (err: unknown) =>
      err instanceof SerpApiServiceError &&
      err.code === 'UPSTREAM_AUTH_ERROR' &&
      !err.message.includes(secret),
  );

  const quotaFail = createSerpApiService({
    apiKeyProvider: () => secret,
    fetcher: async () => ({
      search_metadata: { id: 'err_429', status: 'Error' },
      error: '429 Too Many Requests: Your account has run out of searches.',
    }),
  });
  await assert.rejects(
    () => quotaFail.searchYouTube({ query: 'segment tree', lang: 'en' }),
    (err: unknown) =>
      err instanceof SerpApiServiceError &&
      err.code === 'UPSTREAM_RATE_LIMIT' &&
      err.status === 429,
  );

  const timeoutFail = createSerpApiService({
    apiKeyProvider: () => secret,
    fetcher: async () => {
      throw new Error('Request timed out after 12000ms');
    },
  });
  await assert.rejects(
    () => timeoutFail.searchGoogle({ query: 'recursion', lang: 'en' }),
    (err: unknown) =>
      err instanceof SerpApiServiceError &&
      err.code === 'UPSTREAM_TIMEOUT' &&
      err.status === 504,
  );
});

test('Express search & AI research routes enforce validation, rate limits, grounded citations, and AI fallback', async () => {
  const secret = 'SERP_SECRET_HTTP_TEST_777';
  const serpApiService = createSerpApiService({
    apiKeyProvider: () => secret,
    fetcher: async (engine) => {
      if (engine === 'google') {
        return {
          search_metadata: { id: 'http_g', status: 'Success' },
          organic_results: [
            {
              position: 1,
              title: 'Binary Search Guide',
              link: 'https://cp-algorithms.com/num_methods/binary_search.html',
              displayed_link: 'cp-algorithms.com',
              source: 'CP-Algorithms',
              snippet: 'Binary search finds a target in sorted arrays in O(log N).',
            },
          ],
        };
      }
      return {
        search_metadata: { id: 'http_y', status: 'Success' },
        video_results: [
          {
            title: 'Binary Search Visualized',
            link: 'https://www.youtube.com/watch?v=12345',
            channel: { name: 'Algo Mentor' },
            length: '12:10',
            views: '15K views',
            published_date: '1 year ago',
          },
        ],
      };
    },
  });

  let shouldFailAi = false;
  const researchService = createResearchService({
    serpApiService,
    synthesizer: async () => {
      if (shouldFailAi) {
        throw new Error('RESOURCE_EXHAUSTED 429');
      }
      return {
        explanationAr: 'البحث الثنائي يبحث في مصفوفة مرتبة بزمن O(log N).',
        explanationEn: 'Binary search locates elements in a sorted array in O(log N) time.',
        takeawaysAr: ['يتطلب بيانات مرتبة'],
        takeawaysEn: ['Requires sorted input'],
        citations: [
          {
            title: 'Binary Search Guide',
            url: 'https://cp-algorithms.com/num_methods/binary_search.html',
            source: 'CP-Algorithms',
            kind: 'web',
          },
          {
            title: 'Hallucinated URL should be dropped',
            url: 'https://not-returned-by-serpapi.example.com/fake',
            source: 'Fake',
            kind: 'web',
          },
        ],
      };
    },
  });

  const app = express();
  app.use(express.json());
  app.use(
    createSearchRouter({
      serpApiService,
      researchService,
      searchRateLimiter: new SlidingWindowRateLimiter(2, 60_000),
      researchRateLimiter: new SlidingWindowRateLimiter(5, 60_000),
      tokenVerifier: async (token) => {
        if (token === 'valid_user_token') {
          return { uid: 'uid_student_1', email: 'student@uni.edu', email_verified: true } as never;
        }
        throw new Error('Invalid token');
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
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer valid_user_token',
    };

    // 0. Unauthenticated request rejected with 401
    const unauthRes = await fetch(`${base}/api/search/google?q=binary+search`);
    assert.equal(unauthRes.status, 401);

    // 1. Validation error (query too short)
    const badRes = await fetch(`${base}/api/search/google?q=a`, {
      headers: { Authorization: 'Bearer valid_user_token' },
    });
    assert.equal(badRes.status, 400);
    const badJson = (await badRes.json()) as { code?: string };
    assert.equal(badJson.code, 'VALIDATION_ERROR');

    // 2. Valid Google Search
    const gRes = await fetch(`${base}/api/search/google`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ query: 'binary search', lang: 'en', limit: 3 }),
    });
    assert.equal(gRes.status, 200);
    const gJson = (await gRes.json()) as { results: Array<{ url: string }> };
    assert.equal(gJson.results.length, 1);

    // 3. Rate limit triggered on 3rd search call (max 2)
    const limitedRes = await fetch(`${base}/api/search/youtube?q=graphs`, {
      headers: { Authorization: 'Bearer valid_user_token' },
    });
    assert.equal(limitedRes.status, 429);
    assert.ok(limitedRes.headers.get('retry-after'));

    // 4. AI Research synthesis grounds citations strictly to SerpApi results
    const aiRes = await fetch(`${base}/api/research`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ query: 'binary search', lang: 'both' }),
    });
    assert.equal(aiRes.status, 200);
    const aiJson = (await aiRes.json()) as {
      aiAvailable: boolean;
      explanationAr: string;
      explanationEn: string;
      citations: Array<{ url: string }>;
    };
    assert.equal(aiJson.aiAvailable, true);
    assert.ok(aiJson.explanationAr.length > 0);
    assert.ok(aiJson.explanationEn.length > 0);
    assert.equal(aiJson.citations.length, 1);
    assert.equal(
      aiJson.citations[0].url,
      'https://cp-algorithms.com/num_methods/binary_search.html',
    );

    // 5. AI failure falls back cleanly with SerpApi sources intact
    shouldFailAi = true;
    const fallbackRes = await fetch(`${base}/api/research`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ query: 'binary search time complexity', lang: 'en' }),
    });
    assert.equal(fallbackRes.status, 200);
    const fallbackJson = (await fallbackRes.json()) as {
      aiAvailable: boolean;
      webResults: unknown[];
      videoResults: unknown[];
    };
    assert.equal(fallbackJson.aiAvailable, false);
    assert.equal(fallbackJson.webResults.length, 1);
    assert.equal(fallbackJson.videoResults.length, 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
