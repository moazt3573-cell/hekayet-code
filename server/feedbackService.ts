import express, { type Response, type Router } from 'express';
import {
  createFirebaseAuthMiddleware,
  type AuthenticatedRequest,
  type FirebaseTokenVerifier,
} from './firebaseAuth.js';
import { SlidingWindowRateLimiter } from './serpApiService.js';

export interface FeedbackRequestPayload {
  problemTitle: string;
  language: string;
  code: string;
}

export interface FeedbackResponse {
  available: boolean;
  comingSoon: boolean;
  feedback?: string;
  message?: string;
  messageAr?: string;
  messageEn?: string;
}

export interface FeedbackServiceOptions {
  webhookUrlProvider?: () => string | undefined;
  secretProvider?: () => string | undefined;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  rateLimiter?: SlidingWindowRateLimiter;
  tokenVerifier?: FirebaseTokenVerifier;
}

const DEFAULT_FEEDBACK_TIMEOUT_MS = 20_000;
const MAX_TITLE_LEN = 200;
const MAX_LANG_LEN = 32;
const MAX_CODE_LEN = 25_000;

export class FeedbackServiceError extends Error {
  readonly code: string;
  readonly status: number;
  readonly messageAr: string;
  readonly messageEn: string;
  readonly retryAfterSec?: number;

  constructor(
    code: string,
    status: number,
    messageEn: string,
    messageAr: string,
    retryAfterSec?: number,
  ) {
    super(messageEn);
    this.name = 'FeedbackServiceError';
    this.code = code;
    this.status = status;
    this.messageEn = messageEn;
    this.messageAr = messageAr;
    this.retryAfterSec = retryAfterSec;
  }
}

export function validateFeedbackPayload(raw: unknown): FeedbackRequestPayload {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawTitle = typeof body.problemTitle === 'string' ? body.problemTitle.trim() : '';
  const rawLang = typeof body.language === 'string' ? body.language.trim() : '';
  const rawCode = typeof body.code === 'string' ? body.code : '';

  if (!rawCode.trim()) {
    throw new FeedbackServiceError(
      'VALIDATION_ERROR',
      400,
      'Please write some code before asking Prof. Siraj for feedback.',
      'يرجى كتابة بعض الكود أولاً قبل طلب رأي الأستاذ سراج.',
    );
  }
  if (rawCode.length > MAX_CODE_LEN) {
    throw new FeedbackServiceError(
      'VALIDATION_ERROR',
      400,
      'Code snippet is too long for feedback (max 25,000 characters).',
      'الكود أطول من الحد المسموح للمراجعة (25,000 حرف كحد أقصى).',
    );
  }

  return {
    problemTitle: (rawTitle || 'Coding Challenge').slice(0, MAX_TITLE_LEN),
    language: (rawLang || 'python').slice(0, MAX_LANG_LEN),
    code: rawCode,
  };
}

function isAllowedWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractFeedbackText(parsed: unknown): string {
  if (typeof parsed === 'string') {
    return parsed.trim();
  }
  if (Array.isArray(parsed) && parsed.length > 0) {
    return extractFeedbackText(parsed[0]);
  }
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    for (const key of ['feedback', 'advice', 'reply', 'message', 'output', 'text', 'content']) {
      if (typeof obj[key] === 'string' && obj[key].trim()) {
        return obj[key].trim();
      }
    }
    if (obj.data && typeof obj.data === 'object') {
      const nested = extractFeedbackText(obj.data);
      if (nested) return nested;
    }
  }
  return '';
}

export function createFeedbackService(options: FeedbackServiceOptions = {}) {
  const webhookUrlProvider =
    options.webhookUrlProvider ?? (() => process.env.N8N_WEBHOOK_URL);
  const secretProvider = options.secretProvider ?? (() => process.env.N8N_SECRET);
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_FEEDBACK_TIMEOUT_MS;

  async function requestFeedback(rawBody: unknown): Promise<FeedbackResponse> {
    const payload = validateFeedbackPayload(rawBody);

    const webhookUrl = webhookUrlProvider()?.trim() ?? '';
    const secret = secretProvider()?.trim() ?? '';

    if (
      !webhookUrl ||
      !secret ||
      webhookUrl === 'YOUR_N8N_WEBHOOK_URL' ||
      secret === 'YOUR_N8N_SECRET'
    ) {
      return {
        available: false,
        comingSoon: true,
        message: 'قريباً — خدمة المراجعة الذكية غير مفعّلة حالياً.',
        messageAr: 'قريباً — التغذية الراجعة الذكية من الأستاذ سراج قيد التفعيل.',
        messageEn: 'Coming soon — Prof. Siraj AI code feedback will be enabled shortly.',
      };
    }

    if (!isAllowedWebhookUrl(webhookUrl)) {
      throw new FeedbackServiceError(
        'CONFIG_ERROR',
        503,
        'AI feedback service is not properly configured right now.',
        'خدمة المراجعة الذكية غير مضبوطة بشكل صحيح حالياً.',
      );
    }

    let resp: globalThis.Response;
    try {
      resp = await fetcher(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-N8N-Secret': secret,
        },
        body: JSON.stringify({
          problemTitle: payload.problemTitle,
          language: payload.language,
          code: payload.code,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const isTimeout =
        err instanceof Error &&
        (err.name === 'TimeoutError' ||
          err.name === 'AbortError' ||
          err.message.toLowerCase().includes('timeout') ||
          err.message.toLowerCase().includes('abort'));
      if (isTimeout) {
        throw new FeedbackServiceError(
          'UPSTREAM_TIMEOUT',
          504,
          'Prof. Siraj took too long to respond (20s timeout). Please try again.',
          'استغرق الأستاذ سراج وقتاً أطول من 20 ثانية للرد. حاول مرة أخرى.',
        );
      }
      throw new FeedbackServiceError(
        'UPSTREAM_ERROR',
        502,
        'Could not reach AI feedback service right now.',
        'تعذر الاتصال بخدمة التغذية الراجعة حالياً.',
      );
    }

    if (!resp.ok) {
      throw new FeedbackServiceError(
        'UPSTREAM_ERROR',
        resp.status === 429 ? 429 : 502,
        resp.status === 429
          ? 'AI feedback service is busy right now. Please try again shortly.'
          : 'AI feedback service could not review your code right now.',
        resp.status === 429
          ? 'خدمة المراجعة الذكية مشغولة حالياً. حاول بعد لحظات.'
          : 'تعذر الحصول على مراجعة الكود حالياً. حاول مرة أخرى.',
      );
    }

    const contentType = resp.headers.get('content-type') || '';
    let feedbackText = '';
    if (contentType.includes('application/json')) {
      const jsonBody = (await resp.json().catch(() => null)) as unknown;
      feedbackText = extractFeedbackText(jsonBody);
    } else {
      const rawText = await resp.text().catch(() => '');
      try {
        feedbackText = extractFeedbackText(JSON.parse(rawText));
      } catch {
        feedbackText = rawText.trim();
      }
    }

    if (!feedbackText) {
      throw new FeedbackServiceError(
        'UPSTREAM_ERROR',
        502,
        'Prof. Siraj did not return feedback text. Please try again.',
        'لم يصل نص المراجعة من الأستاذ سراج. حاول مرة أخرى.',
      );
    }

    return {
      available: true,
      comingSoon: false,
      feedback: feedbackText.slice(0, 4000),
    };
  }

  return { requestFeedback };
}

export function createFeedbackRouter(options: FeedbackServiceOptions = {}): Router {
  const router = express.Router();
  const service = createFeedbackService(options);
  const authMiddleware = createFirebaseAuthMiddleware({
    verifier: options.tokenVerifier,
    requireEmailVerified: true,
  });
  // Phase 4 requirement: rate limit 5 requests per user per minute
  const rateLimiter = options.rateLimiter ?? new SlidingWindowRateLimiter(5, 60_000);

  router.post(
    '/api/feedback',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({
          available: false,
          code: 'AUTH_REQUIRED',
          error: 'Sign in required.',
          errorAr: 'يرجى تسجيل الدخول.',
          errorEn: 'Sign in required.',
        });
        return;
      }

      const rate = rateLimiter.consume(uid);
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSec));
        res.status(429).json({
          available: false,
          code: 'RATE_LIMIT',
          error: `Too many feedback requests. Please wait ${rate.retryAfterSec}s.`,
          errorAr: `طلبت مراجعات كثيرة في وقت قصير. انتظر ${rate.retryAfterSec} ثانية ثم حاول مجدداً.`,
          errorEn: `You reached the 5/min feedback limit. Please wait ${rate.retryAfterSec}s and try again.`,
          retryAfterSec: rate.retryAfterSec,
        });
        return;
      }

      try {
        const result = await service.requestFeedback(req.body);
        res.json(result);
      } catch (err) {
        if (err instanceof FeedbackServiceError) {
          if (err.retryAfterSec) {
            res.setHeader('Retry-After', String(err.retryAfterSec));
          }
          res.status(err.status).json({
            available: false,
            code: err.code,
            error: err.messageEn,
            errorAr: err.messageAr,
            errorEn: err.messageEn,
            retryAfterSec: err.retryAfterSec,
          });
          return;
        }
        res.status(502).json({
          available: false,
          code: 'UPSTREAM_ERROR',
          error: 'Could not reach AI feedback service right now.',
          errorAr: 'تعذر الاتصال بخدمة التغذية الراجعة حالياً.',
          errorEn: 'Could not reach AI feedback service right now.',
        });
      }
    },
  );

  return router;
}
