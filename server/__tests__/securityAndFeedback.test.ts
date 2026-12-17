import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import {
  createSerpApiService,
  DailySearchQuotaTracker,
  resolveDefaultCacheTtlMs,
  SlidingWindowRateLimiter,
} from '../serpApiService';
import { createResearchService } from '../researchService';
import { createSearchRouter } from '../searchRoutes';
import { createFeedbackRouter } from '../feedbackService';
import type { FirebaseTokenVerifier } from '../firebaseAuth';

const mockVerifier: FirebaseTokenVerifier = async (token) => {
  if (token === 'token_u1') {
    return { uid: 'user_1', email: 'u1@example.edu', email_verified: true } as never;
  }
  if (token === 'token_u2') {
    return { uid: 'user_2', email: 'u2@example.edu', email_verified: true } as never;
  }
  if (token === 'token_unverified') {
    return { uid: 'user_3', email: 'u3@example.edu', email_verified: false } as never;
  }
  throw new Error('Bad token');
};

test('resolveDefaultCacheTtlMs defaults to 24 hours', () => {
  const prev = process.env.SERPAPI_CACHE_TTL_HOURS;
  delete process.env.SERPAPI_CACHE_TTL_HOURS;
  assert.equal(resolveDefaultCacheTtlMs(), 24 * 60 * 60 * 1000);
  if (prev !== undefined) process.env.SERPAPI_CACHE_TTL_HOURS = prev;
});

test('Search routes enforce verified Firebase ID token, ignore spoofed X-Forwarded-For, and enforce per-user & global daily quotas without counting cache hits', async () => {
  let upstreamCalls = 0;
  const serpApiService = createSerpApiService({
    apiKeyProvider: () => 'fake_serp_key_123',
    fetcher: async (_engine, params) => {
      upstreamCalls += 1;
      return {
        search_metadata: { id: `call_${upstreamCalls}`, status: 'Success' },
        organic_results: [
          {
            position: 1,
            title: `Result for ${String(params.q)}`,
            link: 'https://docs.python.org/3/',
            snippet: 'Python docs',
          },
        ],
      };
    },
  });
  const researchService = createResearchService({ serpApiService });
  const quotaTracker = new DailySearchQuotaTracker(2, 3); // 2/user/day, 3/global/day

  const app = express();
  app.use(express.json());
  app.use(
    createSearchRouter({
      serpApiService,
      researchService,
      dailyQuotaTracker: quotaTracker,
      searchRateLimiter: new SlidingWindowRateLimiter(100, 60_000),
      tokenVerifier: mockVerifier,
    }),
  );

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;

    // Unverified email gets 403
    const unverifiedRes = await fetch(`${base}/api/search/google?q=python`, {
      headers: { Authorization: 'Bearer token_unverified' },
    });
    assert.equal(unverifiedRes.status, 403);

    // User 1 makes 1st uncached search (with spoofed X-Forwarded-For) -> 200
    const r1 = await fetch(`${base}/api/search/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_u1',
        'X-Forwarded-For': '10.0.0.1',
      },
      body: JSON.stringify({ query: 'python lists', lang: 'en' }),
    });
    assert.equal(r1.status, 200);
    assert.equal(upstreamCalls, 1);

    // User 1 repeats same search -> served from 24h cache, does NOT consume quota or hit SerpApi
    const r1Cached = await fetch(`${base}/api/search/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_u1',
        'X-Forwarded-For': '10.0.0.99',
      },
      body: JSON.stringify({ query: 'python lists', lang: 'en' }),
    });
    assert.equal(r1Cached.status, 200);
    const r1CachedJson = (await r1Cached.json()) as { cached: boolean };
    assert.equal(r1CachedJson.cached, true);
    assert.equal(upstreamCalls, 1);

    // User 1 makes 2nd uncached search -> 200 (hits user cap of 2)
    const r2 = await fetch(`${base}/api/search/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_u1',
        'X-Forwarded-For': '203.0.113.55',
      },
      body: JSON.stringify({ query: 'python tuples', lang: 'en' }),
    });
    assert.equal(r2.status, 200);
    assert.equal(upstreamCalls, 2);

    // User 1 tries 3rd uncached search even with different X-Forwarded-For -> 429 DAILY_USER_LIMIT
    const r3 = await fetch(`${base}/api/search/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_u1',
        'X-Forwarded-For': '198.51.100.77',
      },
      body: JSON.stringify({ query: 'python sets', lang: 'en' }),
    });
    assert.equal(r3.status, 429);
    const r3Json = (await r3.json()) as { code: string; errorAr: string; errorEn: string };
    assert.equal(r3Json.code, 'DAILY_USER_LIMIT');
    assert.ok(r3Json.errorAr.length > 0 && r3Json.errorEn.length > 0);

    // User 2 makes 3rd global uncached search -> 200 (hits global cap of 3)
    const u2r1 = await fetch(`${base}/api/search/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_u2',
      },
      body: JSON.stringify({ query: 'python dicts', lang: 'en' }),
    });
    assert.equal(u2r1.status, 200);
    assert.equal(upstreamCalls, 3);

    // User 2 tries 4th global uncached search -> 429 DAILY_GLOBAL_LIMIT
    const u2r2 = await fetch(`${base}/api/search/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_u2',
      },
      body: JSON.stringify({ query: 'python loops', lang: 'en' }),
    });
    assert.equal(u2r2.status, 429);
    const u2r2Json = (await u2r2.json()) as { code: string };
    assert.equal(u2r2Json.code, 'DAILY_GLOBAL_LIMIT');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('POST /api/feedback returns comingSoon when unconfigured, enforces auth + 5/min/uid limit, forwards X-N8N-Secret, and never leaks secret', async () => {
  const n8nSecret = 'super_secret_n8n_token_xyz';
  let webhookConfigured = false;
  let capturedSecretHeader: string | null = null;
  let capturedBody: Record<string, unknown> | null = null;

  const app = express();
  app.use(express.json());
  app.use(
    createFeedbackRouter({
      tokenVerifier: mockVerifier,
      webhookUrlProvider: () => (webhookConfigured ? 'https://n8n.example.com/webhook/siraj' : ''),
      secretProvider: () => (webhookConfigured ? n8nSecret : ''),
      rateLimiter: new SlidingWindowRateLimiter(5, 60_000),
      fetcher: async (_url, init) => {
        const hdrs = (init?.headers ?? {}) as Record<string, string>;
        capturedSecretHeader = hdrs['X-N8N-Secret'] ?? null;
        capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            feedback: 'حاول استخدام حلقة for بدلاً من تكرار print ثلاث مرات.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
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

    // Unauthenticated -> 401
    const unauth = await fetch(`${base}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemTitle: 'Hello', language: 'python', code: 'print(1)' }),
    });
    assert.equal(unauth.status, 401);

    // Unconfigured N8N env vars -> comingSoon: true
    const comingSoonRes = await fetch(`${base}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_u1',
      },
      body: JSON.stringify({ problemTitle: 'Hello', language: 'python', code: 'print(1)' }),
    });
    assert.equal(comingSoonRes.status, 200);
    const comingSoonJson = (await comingSoonRes.json()) as {
      available: boolean;
      comingSoon: boolean;
    };
    assert.equal(comingSoonJson.available, false);
    assert.equal(comingSoonJson.comingSoon, true);

    // Configured -> forwards secret header & returns advice only
    webhookConfigured = true;
    const okRes = await fetch(`${base}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_u1',
      },
      body: JSON.stringify({
        problemTitle: 'Loop Sum',
        language: 'python',
        code: 'print(1+2)',
      }),
    });
    assert.equal(okRes.status, 200);
    const okText = await okRes.text();
    assert.ok(!okText.includes(n8nSecret));
    const okJson = JSON.parse(okText) as { available: boolean; comingSoon: boolean; feedback: string };
    assert.equal(okJson.available, true);
    assert.equal(okJson.comingSoon, false);
    assert.ok(okJson.feedback.includes('for'));
    assert.equal(capturedSecretHeader, n8nSecret);
    assert.deepEqual(capturedBody, {
      problemTitle: 'Loop Sum',
      language: 'python',
      code: 'print(1+2)',
    });

    // Hit 5/min/uid limit (2 calls already made by token_u1 -> 3 more succeed, 6th returns 429)
    for (let i = 0; i < 3; i++) {
      const r = await fetch(`${base}/api/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token_u1',
        },
        body: JSON.stringify({ problemTitle: 'Loop', language: 'python', code: 'print(1)' }),
      });
      assert.equal(r.status, 200);
    }

    const rateLimited = await fetch(`${base}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token_u1',
      },
      body: JSON.stringify({ problemTitle: 'Loop', language: 'python', code: 'print(1)' }),
    });
    assert.equal(rateLimited.status, 429);
    assert.ok(rateLimited.headers.get('retry-after'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
