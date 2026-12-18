import express, { type Response, type Router } from 'express';
import {
  extractBearerToken,
  verifyFirebaseIdToken,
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
  readonly missing?: string[];
  readonly upstreamStatus?: number;

  constructor(
    code: string,
    status: number,
    messageEn: string,
    messageAr: string,
    retryAfterSec?: number,
    extra?: { missing?: string[]; upstreamStatus?: number },
  ) {
    super(messageEn);
    this.name = 'FeedbackServiceError';
    this.code = code;
    this.status = status;
    this.messageEn = messageEn;
    this.messageAr = messageAr;
    this.retryAfterSec = retryAfterSec;
    this.missing = extra?.missing;
    this.upstreamStatus = extra?.upstreamStatus;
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

    const missing: string[] = [];
    if (!webhookUrl || webhookUrl === 'YOUR_N8N_WEBHOOK_URL') {
      missing.push('N8N_WEBHOOK_URL');
    }
    if (!secret || secret === 'YOUR_N8N_SECRET') {
      missing.push('N8N_SECRET');
    }
    if (missing.length > 0) {
      throw new FeedbackServiceError(
        'missing_env',
        500,
        `Missing required environment variables: ${missing.join(', ')}`,
        'متغيرات البيئة المطلوبة غير مضبوطة.',
        undefined,
        { missing },
      );
    }

    if (!isAllowedWebhookUrl(webhookUrl)) {
      throw new FeedbackServiceError(
        'n8n_failed',
        502,
        'Invalid N8N_WEBHOOK_URL format.',
        'صيغة رابط n8n غير صالحة.',
        undefined,
        { upstreamStatus: 500 },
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
      const upstreamStatus = isTimeout ? 504 : 502;
      throw new FeedbackServiceError(
        'n8n_failed',
        upstreamStatus,
        isTimeout
          ? 'Prof. Siraj took too long to respond (20s timeout). Please try again.'
          : 'Could not reach AI feedback service right now.',
        isTimeout
          ? 'استغرق الأستاذ سراج وقتاً أطول من 20 ثانية للرد. حاول مرة أخرى.'
          : 'تعذر الاتصال بخدمة التغذية الراجعة حالياً.',
        undefined,
        { upstreamStatus },
      );
    }

    if (!resp.ok) {
      throw new FeedbackServiceError(
        'n8n_failed',
        502,
        `AI feedback webhook responded with status ${resp.status}.`,
        'تعذر الحصول على مراجعة الكود حالياً. حاول مرة أخرى.',
        undefined,
        { upstreamStatus: resp.status },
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
        'n8n_failed',
        502,
        'Prof. Siraj did not return feedback text. Please try again.',
        'لم يصل نص المراجعة من الأستاذ سراج. حاول مرة أخرى.',
        undefined,
        { upstreamStatus: 502 },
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
  const verify = options.tokenVerifier ?? verifyFirebaseIdToken;
  // Phase 4 requirement: rate limit 5 requests per user per minute
  const rateLimiter = options.rateLimiter ?? new SlidingWindowRateLimiter(5, 60_000);

  router.post(
    '/api/feedback',
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const token = extractBearerToken(req);
        if (!token) {
          const payload = { error: 'auth_failed' as const };
          console.error('[api/feedback]', payload);
          res.status(401).json(payload);
          return;
        }

        let uid = '';
        let email: string | null = null;
        let emailVerified = false;
        try {
          const decoded = await verify(token);
          if (!decoded || typeof decoded.uid !== 'string' || !decoded.uid || !decoded.email_verified) {
            const payload = { error: 'auth_failed' as const };
            console.error('[api/feedback]', payload);
            res.status(401).json(payload);
            return;
          }
          uid = decoded.uid;
          email = typeof decoded.email === 'string' ? decoded.email : null;
          emailVerified = Boolean(decoded.email_verified);
        } catch {
          const payload = { error: 'auth_failed' as const };
          console.error('[api/feedback]', payload);
          res.status(401).json(payload);
          return;
        }

        req.authUser = { uid, email, emailVerified };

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

        const result = await service.requestFeedback(req.body);
        res.json(result);
      } catch (err) {
        if (err instanceof FeedbackServiceError) {
          if (err.code === 'missing_env') {
            const payload = {
              error: 'missing_env' as const,
              missing: err.missing ?? [],
            };
            console.error('[api/feedback]', payload);
            res.status(500).json(payload);
            return;
          }
          if (err.code === 'n8n_failed') {
            const payload = {
              error: 'n8n_failed' as const,
              status: err.upstreamStatus ?? 502,
            };
            console.error('[api/feedback]', payload);
            res.status(err.status).json(payload);
            return;
          }
          if (err.retryAfterSec) {
            res.setHeader('Retry-After', String(err.retryAfterSec));
          }
          console.error('[api/feedback]', { error: err.code, status: err.status });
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

        const payload = { error: 'n8n_failed' as const, status: 500 };
        console.error('[api/feedback]', payload);
        res.status(500).json(payload);
      }
    },
  );

  return router;
}
