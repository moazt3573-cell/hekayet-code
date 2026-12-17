import express, { Request, Response, Router } from 'express';
import { ResearchService } from './researchService';
import {
  SerpApiService,
  SerpApiServiceError,
  SlidingWindowRateLimiter,
} from './serpApiService';

export interface SearchRouterOptions {
  serpApiService: SerpApiService;
  researchService: ResearchService;
  searchRateLimiter?: SlidingWindowRateLimiter;
  researchRateLimiter?: SlidingWindowRateLimiter;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'local';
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

export function createSearchRouter(options: SearchRouterOptions): Router {
  const router = express.Router();
  const searchLimiter =
    options.searchRateLimiter ?? new SlidingWindowRateLimiter(24, 60_000);
  const researchLimiter =
    options.researchRateLimiter ?? new SlidingWindowRateLimiter(10, 60_000);

  const handleGoogle = async (req: Request, res: Response) => {
    const rate = searchLimiter.consume(getClientIp(req));
    if (!rate.allowed) {
      sendErrorResponse(
        res,
        new SerpApiServiceError(
          'Too many search requests. Please wait a moment and try again.',
          'RATE_LIMIT',
          429,
          rate.retryAfterSec,
        ),
      );
      return;
    }

    try {
      const result = await options.serpApiService.searchGoogle(extractParams(req));
      res.json(result);
    } catch (err) {
      sendErrorResponse(res, err);
    }
  };

  const handleYouTube = async (req: Request, res: Response) => {
    const rate = searchLimiter.consume(getClientIp(req));
    if (!rate.allowed) {
      sendErrorResponse(
        res,
        new SerpApiServiceError(
          'Too many video search requests. Please wait a moment and try again.',
          'RATE_LIMIT',
          429,
          rate.retryAfterSec,
        ),
      );
      return;
    }

    try {
      const result = await options.serpApiService.searchYouTube(extractParams(req));
      res.json(result);
    } catch (err) {
      sendErrorResponse(res, err);
    }
  };

  router.get('/api/search/google', handleGoogle);
  router.post('/api/search/google', handleGoogle);
  router.get('/api/search/youtube', handleYouTube);
  router.post('/api/search/youtube', handleYouTube);

  router.post('/api/research', async (req: Request, res: Response) => {
    const rate = researchLimiter.consume(getClientIp(req));
    if (!rate.allowed) {
      sendErrorResponse(
        res,
        new SerpApiServiceError(
          'Too many AI research requests. Please wait a moment and try again.',
          'RATE_LIMIT',
          429,
          rate.retryAfterSec,
        ),
      );
      return;
    }

    try {
      const result = await options.researchService.researchTopic(extractParams(req));
      res.json(result);
    } catch (err) {
      sendErrorResponse(res, err);
    }
  });

  return router;
}
