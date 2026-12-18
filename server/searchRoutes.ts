import express, { Request, Response, Router } from 'express';
import {
  createFirebaseAuthMiddleware,
  type AuthenticatedRequest,
  type FirebaseTokenVerifier,
} from './firebaseAuth.js';
import { ResearchService } from './researchService.js';
import {
  DailySearchQuotaTracker,
  SerpApiService,
  SerpApiServiceError,
  SlidingWindowRateLimiter,
} from './serpApiService.js';

export interface SearchRouterOptions {
  serpApiService: SerpApiService;
  researchService: ResearchService;
  searchRateLimiter?: SlidingWindowRateLimiter;
  researchRateLimiter?: SlidingWindowRateLimiter;
  dailyQuotaTracker?: DailySearchQuotaTracker;
  tokenVerifier?: FirebaseTokenVerifier;
}

function sendErrorResponse(res: Response, err: unknown): void {
  if (err instanceof SerpApiServiceError) {
    if (err.retryAfterSec) {
      res.setHeader('Retry-After', String(err.retryAfterSec));
    }
    res.status(err.status).json({
      available: false,
      code: err.code,
      error: err.message,
      errorAr: err.messageAr,
      errorEn: err.messageEn,
      retryAfterSec: err.retryAfterSec,
    });
    return;
  }

  res.status(502).json({
    available: false,
    code: 'UPSTREAM_ERROR',
    error: 'Unexpected search service failure.',
  });
}

function extractParams(req: Request): {
  query?: unknown;
  lang?: unknown;
  limit?: unknown;
  includeVideos?: unknown;
} {
  if (req.method === 'GET') {
    return {
      query: req.query.q ?? req.query.query,
      lang: req.query.lang,
      limit: req.query.limit,
    };
  }
  const body = (req.body || {}) as Record<string, unknown>;
  return {
    query: body.query ?? body.q,
    lang: body.lang,
    limit: body.limit,
    includeVideos: body.includeVideos,
  };
}

function buildDailyQuotaError(
  reason: 'DAILY_USER_LIMIT' | 'DAILY_GLOBAL_LIMIT',
  userCap: number,
  retryAfterSec: number,
): SerpApiServiceError {
  if (reason === 'DAILY_USER_LIMIT') {
    return new SerpApiServiceError(
      `Daily search limit reached (${userCap} searches/day per user). Try again tomorrow.`,
      'DAILY_USER_LIMIT',
      429,
      retryAfterSec,
      {
        ar: `وصلت إلى الحد اليومي للبحث (${userCap} عمليات بحث يومياً لكل طالب). يمكنك تجربة مواضيع أخرى غداً.`,
        en: `You reached the daily search limit (${userCap} searches per user/day). Please try again tomorrow.`,
      },
    );
  }
  return new SerpApiServiceError(
    'Platform daily search quota reached for today. Cached topics remain available, or try again tomorrow.',
    'DAILY_GLOBAL_LIMIT',
    429,
    retryAfterSec,
    {
      ar: 'تم الوصول للحد اليومي للبحث على المنصة اليوم. الموضوعات المحفوظة لا تزال متاحة، أو حاول غداً.',
      en: 'Daily search quota for the platform is reached today. Cached topics still work, or try again tomorrow.',
    },
  );
}

export function createSearchRouter(options: SearchRouterOptions): Router {
  const router = express.Router();
  const authMiddleware = createFirebaseAuthMiddleware({
    verifier: options.tokenVerifier,
    requireEmailVerified: true,
  });
  const searchLimiter =
    options.searchRateLimiter ?? new SlidingWindowRateLimiter(12, 60_000);
  const researchLimiter =
    options.researchRateLimiter ?? new SlidingWindowRateLimiter(6, 60_000);
  const dailyQuota = options.dailyQuotaTracker ?? new DailySearchQuotaTracker();

  const beforeUpstreamCallForUser = (uid: string) => {
    const quota = dailyQuota.consume(uid);
    if (!quota.allowed && quota.reason) {
      throw buildDailyQuotaError(quota.reason, quota.userCap, quota.retryAfterSec);
    }
  };

  const handleGoogle = async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid;
    if (!uid) {
      res.status(401).json({
        available: false,
        code: 'AUTH_REQUIRED',
        error: 'Sign in required.',
      });
      return;
    }

    const rate = searchLimiter.consume(uid);
    if (!rate.allowed) {
      sendErrorResponse(
        res,
        new SerpApiServiceError(
          'Too many search requests. Please wait a moment and try again.',
          'RATE_LIMIT',
          429,
          rate.retryAfterSec,
          {
            ar: `طلبت عمليات بحث كثيرة سريعاً. انتظر ${rate.retryAfterSec} ثانية وحاول مجدداً.`,
            en: `Too many search requests. Please wait ${rate.retryAfterSec}s and try again.`,
          },
        ),
      );
      return;
    }

    try {
      const result = await options.serpApiService.searchGoogle(extractParams(req), {
        beforeUpstreamCall: () => beforeUpstreamCallForUser(uid),
      });
      res.json(result);
    } catch (err) {
      sendErrorResponse(res, err);
    }
  };

  const handleYouTube = async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid;
    if (!uid) {
      res.status(401).json({
        available: false,
        code: 'AUTH_REQUIRED',
        error: 'Sign in required.',
      });
      return;
    }

    const rate = searchLimiter.consume(uid);
    if (!rate.allowed) {
      sendErrorResponse(
        res,
        new SerpApiServiceError(
          'Too many video search requests. Please wait a moment and try again.',
          'RATE_LIMIT',
          429,
          rate.retryAfterSec,
          {
            ar: `طلبت عمليات بحث كثيرة سريعاً. انتظر ${rate.retryAfterSec} ثانية وحاول مجدداً.`,
            en: `Too many video search requests. Please wait ${rate.retryAfterSec}s and try again.`,
          },
        ),
      );
      return;
    }

    try {
      const result = await options.serpApiService.searchYouTube(extractParams(req), {
        beforeUpstreamCall: () => beforeUpstreamCallForUser(uid),
      });
      res.json(result);
    } catch (err) {
      sendErrorResponse(res, err);
    }
  };

  router.get('/api/search/google', authMiddleware, handleGoogle);
  router.post('/api/search/google', authMiddleware, handleGoogle);
  router.get('/api/search/youtube', authMiddleware, handleYouTube);
  router.post('/api/search/youtube', authMiddleware, handleYouTube);

  router.post(
    '/api/research',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({
          available: false,
          code: 'AUTH_REQUIRED',
          error: 'Sign in required.',
        });
        return;
      }

      const rate = researchLimiter.consume(uid);
      if (!rate.allowed) {
        sendErrorResponse(
          res,
          new SerpApiServiceError(
            'Too many AI research requests. Please wait a moment and try again.',
            'RATE_LIMIT',
            429,
            rate.retryAfterSec,
            {
              ar: `طلبت أبحاثاً ذكية كثيرة سريعاً. انتظر ${rate.retryAfterSec} ثانية وحاول مجدداً.`,
              en: `Too many AI research requests. Please wait ${rate.retryAfterSec}s and try again.`,
            },
          ),
        );
        return;
      }

      try {
        const result = await options.researchService.researchTopic(extractParams(req), {
          beforeUpstreamCall: () => beforeUpstreamCallForUser(uid),
        });
        res.json(result);
      } catch (err) {
        sendErrorResponse(res, err);
      }
    },
  );

  return router;
}
