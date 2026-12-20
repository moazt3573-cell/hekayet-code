import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import {
  extractBearerToken,
  verifyFirebaseIdToken,
  type AuthenticatedRequest,
  type FirebaseTokenVerifier,
} from './firebaseAuth.js';
import { SlidingWindowRateLimiter } from './serpApiService.js';
import {
  AgentboxdError,
  createAgentboxdService,
  isMessageWithheld,
  isSensitiveEmailPayload,
  normalizeEmailList,
  redactAgentboxdSecret,
  sanitizeAuditEvent,
  sanitizeResourceId,
  verifyWebhookSignature,
} from './services/agentboxd.service.js';

export type AgentboxdRequest = AuthenticatedRequest & {
  rawBody?: Buffer;
};

export type AgentboxdServiceInstance = ReturnType<typeof createAgentboxdService>;

export type GeminiDraftSynthesizer = (params: {
  systemInstruction: string;
  prompt: string;
}) => Promise<string>;

export interface AgentboxdRouterOptions {
  service?: AgentboxdServiceInstance;
  tokenVerifier?: FirebaseTokenVerifier;
  allowedEmailsProvider?: () => string[];
  readRateLimiter?: SlidingWindowRateLimiter;
  writeRateLimiter?: SlidingWindowRateLimiter;
  webhookRateLimiter?: SlidingWindowRateLimiter;
  geminiSynthesizer?: GeminiDraftSynthesizer;
  n8nWebhookUrlProvider?: () => string | undefined;
  n8nSecretProvider?: () => string | undefined;
  fetcher?: typeof fetch;
  auditLogger?: (event: ReturnType<typeof sanitizeAuditEvent>) => void;
}

const DEFAULT_ADMIN_EMAILS = ['moazt3573@gmail.com'];
const MAX_DELIVERY_CACHE_SIZE = 1000;
const DELIVERY_TTL_MS = 60 * 60 * 1000; // 1 hour

function parseAllowedEmails(env: NodeJS.ProcessEnv = process.env): string[] {
  const configured = (env.AGENTBOXD_ALLOWED_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_ADMIN_EMAILS, ...configured]));
}

async function defaultGeminiSynthesizer({
  systemInstruction,
  prompt,
}: {
  systemInstruction: string;
  prompt: string;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AgentboxdError(
      'missing_env',
      503,
      'Gemini AI is not configured. Set GEMINI_API_KEY on the server.',
      { missing: ['GEMINI_API_KEY'] },
    );
  }

  const { GoogleGenAI } = await import('@google/genai');
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction: systemInstruction,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new AgentboxdError('ai_empty_response', 502, 'Gemini did not return draft text.');
  }
  return text.slice(0, 8000);
}

function defaultAuditLogger(event: ReturnType<typeof sanitizeAuditEvent>): void {
  const line = JSON.stringify(event);
  if (event.status === 'error' || event.status === 'denied') {
    console.warn('[agentboxd:audit]', line);
  } else {
    console.info('[agentboxd:audit]', line);
  }
}

function getHeaderValue(req: Request, name: string): string | null {
  const val = req.headers[name.toLowerCase()];
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim();
  return null;
}

function getRawBodyBuffer(req: AgentboxdRequest): Buffer | null {
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body, 'utf8');
  return null;
}

function sendRouteError(res: Response, err: unknown): void {
  if (err instanceof AgentboxdError) {
    const body: Record<string, unknown> = {
      ok: false,
      error: err.code,
      message: redactAgentboxdSecret(err.message),
    };
    if (err.missing && err.missing.length > 0) body.missing = err.missing;
    if (err.upstreamStatus) body.status = err.upstreamStatus;
    if (err.details) body.details = redactAgentboxdSecret(err.details);
    res.status(err.status).json(body);
    return;
  }

  console.error(
    '[api/agentboxd] unhandled error:',
    err instanceof Error ? err.name : 'UnknownError',
  );
  res.status(500).json({
    ok: false,
    error: 'agentboxd_internal_error',
    message: 'An unexpected server error occurred while handling the Agentboxd request.',
  });
}

function resolveInboxId(
  paramOrBodyId: unknown,
  service: AgentboxdServiceInstance,
): string {
  const candidate =
    typeof paramOrBodyId === 'string' && paramOrBodyId.trim()
      ? paramOrBodyId.trim()
      : service.getDefaultInboxId() || '';
  if (!candidate) {
    throw new AgentboxdError(
      'VALIDATION_ERROR',
      400,
      'An inbox ID is required (pass inboxId or configure AGENTBOXD_DEFAULT_INBOX_ID).',
    );
  }
  return sanitizeResourceId(candidate, 'inboxId');
}

function isAllowedN8nUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function createAgentboxdRouter(options: AgentboxdRouterOptions = {}): Router {
  const router = express.Router();
  const service = options.service ?? createAgentboxdService();
  const verify = options.tokenVerifier ?? verifyFirebaseIdToken;
  const allowedEmailsProvider = options.allowedEmailsProvider ?? (() => parseAllowedEmails());
  const readRateLimiter = options.readRateLimiter ?? new SlidingWindowRateLimiter(30, 60_000);
  const writeRateLimiter = options.writeRateLimiter ?? new SlidingWindowRateLimiter(10, 60_000);
  const webhookRateLimiter = options.webhookRateLimiter ?? new SlidingWindowRateLimiter(60, 60_000);
  const synthesizeDraft = options.geminiSynthesizer ?? defaultGeminiSynthesizer;
  const n8nWebhookUrlProvider =
    options.n8nWebhookUrlProvider ?? (() => process.env.N8N_WEBHOOK_URL);
  const n8nSecretProvider = options.n8nSecretProvider ?? (() => process.env.N8N_SECRET);
  const fetcher = options.fetcher ?? fetch;
  const logAudit = options.auditLogger ?? defaultAuditLogger;

  // In-memory webhook delivery & message-ID deduplication (bounded FIFO with TTL)
  const seenDeliveries = new Map<string, number>();
  const processedMessageIds = new Map<string, number>();
  const MESSAGE_LIFECYCLE_EVENTS = new Set([
    'message.received',
    'message.enriched',
    'message.released',
  ]);
  const PROCESSED_MESSAGE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
  const MAX_PROCESSED_MESSAGES = 5000;

  function pruneAndCheckCache(
    cache: Map<string, number>,
    key: string,
    ttlMs: number,
    maxSize: number,
    record: boolean,
    now = Date.now(),
  ): boolean {
    for (const [id, ts] of cache.entries()) {
      if (now - ts > ttlMs) {
        cache.delete(id);
      }
    }
    if (cache.has(key)) {
      return true;
    }
    if (record) {
      if (cache.size >= maxSize) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
      cache.set(key, now);
    }
    return false;
  }

  function recordAndCheckDuplicateDelivery(deliveryId: string, now = Date.now()): boolean {
    return pruneAndCheckCache(
      seenDeliveries,
      deliveryId,
      DELIVERY_TTL_MS,
      MAX_DELIVERY_CACHE_SIZE,
      true,
      now,
    );
  }

  function isMessageAlreadyHandled(messageId: string, now = Date.now()): boolean {
    return pruneAndCheckCache(
      processedMessageIds,
      messageId,
      PROCESSED_MESSAGE_TTL_MS,
      MAX_PROCESSED_MESSAGES,
      false,
      now,
    );
  }

  function markMessageHandled(messageId: string, now = Date.now()): void {
    pruneAndCheckCache(
      processedMessageIds,
      messageId,
      PROCESSED_MESSAGE_TTL_MS,
      MAX_PROCESSED_MESSAGES,
      true,
      now,
    );
  }

  function applyRateLimit(
    limiter: SlidingWindowRateLimiter,
    key: string,
    res: Response,
  ): boolean {
    const rate = limiter.consume(key);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        ok: false,
        error: 'rate_limit_exceeded',
        message: `Too many requests. Please wait ${rate.retryAfterSec}s and try again.`,
        retryAfterSec: rate.retryAfterSec,
      });
      return false;
    }
    return true;
  }

  async function requireAuthorizedAgentUser(
    req: AgentboxdRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const token = extractBearerToken(req);
    if (!token) {
      logAudit(
        sanitizeAuditEvent({
          action: `${req.method} ${req.path}`,
          status: 'denied',
          meta: { reason: 'missing_token' },
        }),
      );
      res.status(401).json({
        ok: false,
        error: 'auth_failed',
        message: 'Sign in with an authorized admin or instructor account to use Agentboxd.',
      });
      return;
    }

    try {
      const decoded = await verify(token);
      if (!decoded || typeof decoded.uid !== 'string' || !decoded.uid) {
        res.status(401).json({ ok: false, error: 'auth_failed', message: 'Invalid session token.' });
        return;
      }
      if (!decoded.email_verified) {
        res.status(403).json({
          ok: false,
          error: 'email_not_verified',
          message: 'Please verify your email address before accessing Agentboxd.',
        });
        return;
      }

      const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
      const allowedEmails = allowedEmailsProvider().map((e) => e.trim().toLowerCase());
      if (!email || !allowedEmails.includes(email)) {
        logAudit(
          sanitizeAuditEvent({
            action: `${req.method} ${req.path}`,
            actorUid: decoded.uid,
            status: 'denied',
            meta: { reason: 'not_allowlisted' },
          }),
        );
        res.status(403).json({
          ok: false,
          error: 'forbidden',
          message: 'Your account is not authorized to access Agentboxd infrastructure.',
        });
        return;
      }

      req.authUser = {
        uid: decoded.uid,
        email,
        emailVerified: true,
      };
      next();
    } catch {
      logAudit(
        sanitizeAuditEvent({
          action: `${req.method} ${req.path}`,
          status: 'denied',
          meta: { reason: 'token_verification_failed' },
        }),
      );
      res.status(401).json({
        ok: false,
        error: 'auth_failed',
        message: 'Your session expired or is invalid. Please sign in again.',
      });
    }
  }

  function enforceApprovalGate(
    req: AgentboxdRequest,
    res: Response,
    payload: {
      to?: string[];
      cc?: string[];
      bcc?: string[];
      subject?: string;
      text?: string;
      category?: string;
      labels?: string[];
    },
    action: string,
    resourceId: string,
  ): boolean {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const sensitivity = isSensitiveEmailPayload(payload);
    if (!sensitivity.requiresApproval) {
      return true;
    }

    const humanApproved = body.humanApproved === true;
    const approvalReason =
      typeof body.approvalReason === 'string' ? body.approvalReason.trim() : '';

    if (!humanApproved || approvalReason.length < 4) {
      logAudit(
        sanitizeAuditEvent({
          action,
          actorUid: req.authUser?.uid,
          resourceId,
          status: 'approval_required',
          approvalRequired: true,
          meta: { reasons: sensitivity.reasons.join(',') },
        }),
      );
      res.status(403).json({
        ok: false,
        error: 'approval_required',
        code: 'APPROVAL_REQUIRED',
        requiresApproval: true,
        reasons: sensitivity.reasons,
        message:
          'Human approval is required before sending sensitive, official, or multi-recipient emails. Set humanApproved: true with a brief approvalReason.',
      });
      return false;
    }

    return true;
  }

  // --- Public Webhook Endpoint (strictly HMAC-verified against raw body bytes) ---
  router.post('/api/agentboxd/webhook', async (req: AgentboxdRequest, res: Response) => {
    try {
      const clientKey = req.ip || 'webhook';
      if (!applyRateLimit(webhookRateLimiter, `wh:${clientKey}`, res)) {
        return;
      }

      const webhookSecret = service.getWebhookSecret();
      if (!webhookSecret) {
        logAudit(
          sanitizeAuditEvent({
            action: 'webhook.receive',
            status: 'error',
            meta: { reason: 'missing_webhook_secret' },
          }),
        );
        res.status(503).json({
          ok: false,
          error: 'missing_env',
          missing: ['AGENTBOXD_WEBHOOK_SECRET'],
        });
        return;
      }

      const signature = getHeaderValue(req, 'x-mailroom-signature');
      const timestamp = getHeaderValue(req, 'x-mailroom-timestamp');
      const deliveryId = getHeaderValue(req, 'x-mailroom-delivery');
      const rawBody = getRawBodyBuffer(req);

      const verification = verifyWebhookSignature({
        signature,
        timestamp,
        rawBody,
        secret: webhookSecret,
      });

      if (!verification.valid) {
        logAudit(
          sanitizeAuditEvent({
            action: 'webhook.verify_failed',
            resourceId: deliveryId,
            status: 'denied',
            meta: { reason: verification.reason || 'invalid_signature' },
          }),
        );
        res.status(401).json({
          ok: false,
          error: 'invalid_webhook_signature',
          reason: verification.reason || 'signature_mismatch',
        });
        return;
      }

      if (deliveryId && recordAndCheckDuplicateDelivery(deliveryId)) {
        res.status(200).json({ ok: true, duplicate: true, forwarded: false });
        return;
      }

      let eventPayload: Record<string, unknown> = {};
      if (rawBody && rawBody.length > 0) {
        try {
          const parsed = JSON.parse(rawBody.toString('utf8')) as unknown;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            eventPayload = parsed as Record<string, unknown>;
          }
        } catch {
          res.status(400).json({ ok: false, error: 'invalid_json' });
          return;
        }
      }

      const eventType =
        typeof eventPayload.type === 'string'
          ? eventPayload.type.slice(0, 80)
          : typeof eventPayload.event === 'string'
            ? eventPayload.event.slice(0, 80)
            : 'unknown';

      const eventData =
        eventPayload.data && typeof eventPayload.data === 'object'
          ? (eventPayload.data as Record<string, unknown>)
          : eventPayload;

      const inboxId =
        typeof eventData.inbox_id === 'string' ? eventData.inbox_id.slice(0, 128) : null;
      const messageId =
        typeof eventData.message_id === 'string'
          ? eventData.message_id.slice(0, 128)
          : typeof eventData.id === 'string'
            ? eventData.id.slice(0, 128)
            : null;
      const threadId =
        typeof eventData.thread_id === 'string' ? eventData.thread_id.slice(0, 128) : null;

      // Envelope webhook flow for message.received / message.enriched / message.released:
      // 1. Handle each message ID once.
      // 2. Fetch the message via GET /v1/messages/:id (no bodies arrive in envelope webhooks).
      // 3. Skip if the message comes back with `withheld` (do NOT mark handled so a later event brings it).
      let fetchedMessage: Record<string, unknown> | null = null;
      if (MESSAGE_LIFECYCLE_EVENTS.has(eventType) && messageId) {
        if (isMessageAlreadyHandled(messageId)) {
          logAudit(
            sanitizeAuditEvent({
              action: 'webhook.duplicate_message',
              resourceId: messageId,
              status: 'ok',
              meta: { eventType, deliveryId },
            }),
          );
          res.status(200).json({
            ok: true,
            duplicate: true,
            messageAlreadyHandled: true,
            eventType,
            messageId,
            forwarded: false,
          });
          return;
        }

        const retrieved = (await service.getMessage(messageId)) as unknown;
        if (isMessageWithheld(retrieved)) {
          logAudit(
            sanitizeAuditEvent({
              action: 'webhook.message_withheld',
              resourceId: messageId,
              status: 'ok',
              meta: { eventType, inboxId, deliveryId },
            }),
          );
          res.status(200).json({
            ok: true,
            skipped: true,
            reason: 'withheld',
            eventType,
            messageId,
            forwarded: false,
          });
          return;
        }

        if (retrieved && typeof retrieved === 'object' && !Array.isArray(retrieved)) {
          fetchedMessage = retrieved as Record<string, unknown>;
        }
        markMessageHandled(messageId);
      }

      // Forward normalized, non-secret event envelope to n8n when configured
      let forwarded = false;
      const n8nUrl = n8nWebhookUrlProvider()?.trim() ?? '';
      const n8nSecret = n8nSecretProvider()?.trim() ?? '';
      if (
        n8nUrl &&
        n8nSecret &&
        n8nUrl !== 'YOUR_N8N_WEBHOOK_URL' &&
        n8nSecret !== 'YOUR_N8N_SECRET' &&
        isAllowedN8nUrl(n8nUrl)
      ) {
        try {
          const n8nResp = await fetcher(n8nUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-N8N-Secret': n8nSecret,
              'X-Agentboxd-Event': eventType,
            },
            body: JSON.stringify({
              source: 'agentboxd',
              eventType,
              deliveryId: deliveryId || null,
              inboxId,
              messageId,
              threadId,
              messageFetched: Boolean(fetchedMessage),
              receivedAt: new Date().toISOString(),
            }),
            signal: AbortSignal.timeout(5_000),
          });
          forwarded = n8nResp.ok;
          if (!n8nResp.ok) {
            console.warn('[api/agentboxd/webhook] n8n forward status:', n8nResp.status);
          }
        } catch (err) {
          console.warn(
            '[api/agentboxd/webhook] n8n forward failed:',
            err instanceof Error ? err.name : 'UnknownError',
          );
        }
      }

      logAudit(
        sanitizeAuditEvent({
          action: 'webhook.received',
          resourceId: messageId || deliveryId,
          status: 'ok',
          meta: {
            eventType,
            inboxId,
            threadId,
            messageFetched: Boolean(fetchedMessage),
            forwarded,
          },
        }),
      );

      res.status(200).json({
        ok: true,
        eventType,
        deliveryId: deliveryId || null,
        messageId,
        messageFetched: Boolean(fetchedMessage),
        forwarded,
      });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // --- Authenticated Admin / Instructor / Agent Endpoints ---
  router.get('/api/agentboxd/status', requireAuthorizedAgentUser, (req: AgentboxdRequest, res: Response) => {
    try {
      const uid = req.authUser?.uid || 'anon';
      if (!applyRateLimit(readRateLimiter, `r:${uid}`, res)) return;
      res.json({
        ok: true,
        status: service.getStatus(),
      });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Inboxes
  router.get('/api/agentboxd/inboxes', requireAuthorizedAgentUser, async (req: AgentboxdRequest, res: Response) => {
    try {
      const uid = req.authUser?.uid || 'anon';
      if (!applyRateLimit(readRateLimiter, `r:${uid}`, res)) return;
      const data = await service.listInboxes();
      res.json({ ok: true, data });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  router.post('/api/agentboxd/inboxes', requireAuthorizedAgentUser, async (req: AgentboxdRequest, res: Response) => {
    try {
      const uid = req.authUser?.uid || 'anon';
      if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;
      const data = await service.createInbox(req.body);
      logAudit(
        sanitizeAuditEvent({
          action: 'inbox.create',
          actorUid: uid,
          status: 'ok',
        }),
      );
      res.status(201).json({ ok: true, data });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  router.get('/api/agentboxd/inboxes/:id', requireAuthorizedAgentUser, async (req: AgentboxdRequest, res: Response) => {
    try {
      const uid = req.authUser?.uid || 'anon';
      if (!applyRateLimit(readRateLimiter, `r:${uid}`, res)) return;
      const data = await service.getInbox(req.params.id);
      res.json({ ok: true, data });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  router.patch('/api/agentboxd/inboxes/:id', requireAuthorizedAgentUser, async (req: AgentboxdRequest, res: Response) => {
    try {
      const uid = req.authUser?.uid || 'anon';
      if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;
      const data = await service.updateInbox(req.params.id, req.body);
      logAudit(
        sanitizeAuditEvent({
          action: 'inbox.update',
          actorUid: uid,
          resourceId: req.params.id,
          status: 'ok',
        }),
      );
      res.json({ ok: true, data });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Messages
  router.get('/api/agentboxd/messages', requireAuthorizedAgentUser, async (req: AgentboxdRequest, res: Response) => {
    try {
      const uid = req.authUser?.uid || 'anon';
      if (!applyRateLimit(readRateLimiter, `r:${uid}`, res)) return;
      const data = await service.listMessages({
        inbox_id: typeof req.query.inbox_id === 'string' ? req.query.inbox_id : undefined,
        thread_id: typeof req.query.thread_id === 'string' ? req.query.thread_id : undefined,
        direction: typeof req.query.direction === 'string' ? req.query.direction : undefined,
        label: typeof req.query.label === 'string' ? req.query.label : undefined,
        limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined,
        cursor: typeof req.query.cursor === 'string' ? req.query.cursor : undefined,
      });
      res.json({ ok: true, data });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  router.get(
    '/api/agentboxd/messages/:id',
    requireAuthorizedAgentUser,
    async (req: AgentboxdRequest, res: Response) => {
      try {
        const uid = req.authUser?.uid || 'anon';
        if (!applyRateLimit(readRateLimiter, `r:${uid}`, res)) return;
        const data = await service.getMessage(req.params.id);
        res.json({ ok: true, withheld: isMessageWithheld(data), data });
      } catch (err) {
        sendRouteError(res, err);
      }
    },
  );

  router.get(
    '/api/agentboxd/inboxes/:id/messages/wait',
    requireAuthorizedAgentUser,
    async (req: AgentboxdRequest, res: Response) => {
      try {
        const uid = req.authUser?.uid || 'anon';
        if (!applyRateLimit(readRateLimiter, `r:${uid}`, res)) return;
        const timeout = typeof req.query.timeout === 'string' ? Number(req.query.timeout) : 20;
        const data = await service.waitForMessage(req.params.id, Math.min(25, Math.max(1, timeout)));
        res.json({ ok: true, data });
      } catch (err) {
        sendRouteError(res, err);
      }
    },
  );

  // Send (with mandatory human approval gate for sensitive/bulk messages)
  router.post(
    '/api/agentboxd/inboxes/:id/send',
    requireAuthorizedAgentUser,
    async (req: AgentboxdRequest, res: Response) => {
      try {
        const uid = req.authUser?.uid || 'anon';
        if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;

        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
          string,
          unknown
        >;
        const inboxId = sanitizeResourceId(req.params.id, 'inboxId');
        const to = normalizeEmailList(body.to as string | string[] | undefined, 'to');
        const cc = normalizeEmailList(body.cc as string | string[] | undefined, 'cc');
        const bcc = normalizeEmailList(body.bcc as string | string[] | undefined, 'bcc');

        const gateOk = enforceApprovalGate(
          req,
          res,
          {
            to,
            cc,
            bcc,
            subject: typeof body.subject === 'string' ? body.subject : '',
            text: typeof body.text === 'string' ? body.text : '',
            category: typeof body.category === 'string' ? body.category : '',
            labels: Array.isArray(body.labels) ? body.labels.map(String) : [],
          },
          'message.send',
          inboxId,
        );
        if (!gateOk) return;

        const idempotencyKey = getHeaderValue(req, 'idempotency-key') || undefined;
        const data = await service.sendMessage(inboxId, body, idempotencyKey);
        const sensitivity = isSensitiveEmailPayload({
          to,
          cc,
          bcc,
          subject: typeof body.subject === 'string' ? body.subject : '',
          text: typeof body.text === 'string' ? body.text : '',
          category: typeof body.category === 'string' ? body.category : '',
          labels: Array.isArray(body.labels) ? body.labels.map(String) : [],
        });

        logAudit(
          sanitizeAuditEvent({
            action: 'message.send',
            actorUid: uid,
            resourceId: inboxId,
            status: 'ok',
            approvalRequired: sensitivity.requiresApproval,
            meta: {
              recipientCount: to.length + cc.length + bcc.length,
              category: typeof body.category === 'string' ? body.category : 'general',
              humanApproved: body.humanApproved === true,
            },
          }),
        );

        res.json({ ok: true, data });
      } catch (err) {
        sendRouteError(res, err);
      }
    },
  );

  // Reply (with mandatory human approval gate for sensitive messages)
  router.post(
    '/api/agentboxd/inboxes/:id/messages/:messageId/reply',
    requireAuthorizedAgentUser,
    async (req: AgentboxdRequest, res: Response) => {
      try {
        const uid = req.authUser?.uid || 'anon';
        if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;

        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
          string,
          unknown
        >;
        const inboxId = sanitizeResourceId(req.params.id, 'inboxId');
        const messageId = sanitizeResourceId(req.params.messageId, 'messageId');

        const gateOk = enforceApprovalGate(
          req,
          res,
          {
            to: body.reply_all === true ? ['a@b.c', 'd@e.f'] : ['a@b.c'],
            text: typeof body.text === 'string' ? body.text : '',
            category: typeof body.category === 'string' ? body.category : '',
            labels: Array.isArray(body.labels) ? body.labels.map(String) : [],
          },
          'message.reply',
          messageId,
        );
        if (!gateOk) return;

        const idempotencyKey = getHeaderValue(req, 'idempotency-key') || undefined;
        const data = await service.replyToMessage(inboxId, messageId, body, idempotencyKey);

        logAudit(
          sanitizeAuditEvent({
            action: 'message.reply',
            actorUid: uid,
            resourceId: messageId,
            status: 'ok',
            meta: {
              inboxId,
              replyAll: body.reply_all === true,
              humanApproved: body.humanApproved === true,
            },
          }),
        );

        res.json({ ok: true, data });
      } catch (err) {
        sendRouteError(res, err);
      }
    },
  );

  // Drafts
  router.post(
    '/api/agentboxd/inboxes/:id/drafts',
    requireAuthorizedAgentUser,
    async (req: AgentboxdRequest, res: Response) => {
      try {
        const uid = req.authUser?.uid || 'anon';
        if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;
        const inboxId = sanitizeResourceId(req.params.id, 'inboxId');
        const data = await service.createDraft(inboxId, req.body);
        logAudit(
          sanitizeAuditEvent({
            action: 'draft.create',
            actorUid: uid,
            resourceId: inboxId,
            status: 'ok',
          }),
        );
        res.status(201).json({ ok: true, data });
      } catch (err) {
        sendRouteError(res, err);
      }
    },
  );

  // Webhooks management
  router.get('/api/agentboxd/webhooks', requireAuthorizedAgentUser, async (req: AgentboxdRequest, res: Response) => {
    try {
      const uid = req.authUser?.uid || 'anon';
      if (!applyRateLimit(readRateLimiter, `r:${uid}`, res)) return;
      const data = await service.listWebhooks();
      res.json({ ok: true, data });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  router.post('/api/agentboxd/webhooks', requireAuthorizedAgentUser, async (req: AgentboxdRequest, res: Response) => {
    try {
      const uid = req.authUser?.uid || 'anon';
      if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;
      const data = await service.createWebhook(req.body);
      logAudit(
        sanitizeAuditEvent({
          action: 'webhook.create',
          actorUid: uid,
          status: 'ok',
        }),
      );
      res.status(201).json({ ok: true, data });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  router.delete(
    '/api/agentboxd/webhooks/:id',
    requireAuthorizedAgentUser,
    async (req: AgentboxdRequest, res: Response) => {
      try {
        const uid = req.authUser?.uid || 'anon';
        if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;
        const data = await service.deleteWebhook(req.params.id);
        logAudit(
          sanitizeAuditEvent({
            action: 'webhook.delete',
            actorUid: uid,
            resourceId: req.params.id,
            status: 'ok',
          }),
        );
        res.json({ ok: true, data });
      } catch (err) {
        sendRouteError(res, err);
      }
    },
  );

  // Stream token
  router.post(
    '/api/agentboxd/stream/token',
    requireAuthorizedAgentUser,
    async (req: AgentboxdRequest, res: Response) => {
      try {
        const uid = req.authUser?.uid || 'anon';
        if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;
        const data = await service.createStreamToken();
        res.json({ ok: true, data });
      } catch (err) {
        sendRouteError(res, err);
      }
    },
  );

  // --- Use Case A: AI Student Support Agent Draft ---
  router.post(
    '/api/agentboxd/support/draft',
    requireAuthorizedAgentUser,
    async (req: AgentboxdRequest, res: Response) => {
      try {
        const uid = req.authUser?.uid || 'anon';
        if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;

        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
          string,
          unknown
        >;
        const studentMessage =
          typeof body.studentMessage === 'string' ? body.studentMessage.trim().slice(0, 4000) : '';
        if (!studentMessage) {
          throw new AgentboxdError(
            'VALIDATION_ERROR',
            400,
            'studentMessage is required to generate a support reply draft.',
          );
        }

        const subject =
          typeof body.subject === 'string' && body.subject.trim()
            ? body.subject.trim().slice(0, 200)
            : 'Hekayat Code Support';
        const locale = body.locale === 'en' ? 'en' : 'ar';

        const systemInstruction =
          locale === 'en'
            ? 'You are the Hekayat Code Student Support Assistant for an ICPC/ECPC competitive programming learning platform. Write a warm, concise, accurate email reply draft. Never promise account modifications, grades, or official contest decisions without human review.'
            : 'أنت مساعد دعم الطلاب في منصة «حكاية كود» لتعلم البرمجة التنافسية (ICPC/ECPC). اكتب مسودة رد بريد إلكتروني مهذبة وواضحة ومختصرة بالعربية مع إبقاء المصطلحات التقنية بالإنجليزية. لا تعد بتعديل درجات أو قرارات رسمية أو حسابات دون مراجعة بشرية.';

        const prompt = `Email subject: ${subject}\n\nStudent message:\n${studentMessage}\n\nWrite ONLY the reply email body (ready for human review before sending).`;
        const draftText = await synthesizeDraft({ systemInstruction, prompt });

        const sensitivity = isSensitiveEmailPayload({
          subject,
          text: draftText,
          category: 'support',
        });

        let savedDraft: unknown = null;
        if (body.saveDraft === true) {
          const inboxId = resolveInboxId(body.inboxId, service);
          savedDraft = await service.createDraft(inboxId, {
            text: draftText,
            reply_to_message_id:
              typeof body.replyToMessageId === 'string' ? body.replyToMessageId : undefined,
            thread_id: typeof body.threadId === 'string' ? body.threadId : undefined,
            labels: ['support', 'ai-draft'],
          });
        }

        logAudit(
          sanitizeAuditEvent({
            action: 'support.draft',
            actorUid: uid,
            status: 'ok',
            approvalRequired: sensitivity.requiresApproval,
            meta: { savedToAgentboxd: Boolean(savedDraft), locale },
          }),
        );

        res.json({
          ok: true,
          category: 'support',
          subject: subject.startsWith('Re:') ? subject : `Re: ${subject}`,
          draftText,
          requiresApproval: sensitivity.requiresApproval,
          reasons: sensitivity.reasons,
          savedDraft,
        });
      } catch (err) {
        sendRouteError(res, err);
      }
    },
  );

  // --- Use Case B: Competition Notification Organizer (always human-approval gated) ---
  router.post(
    '/api/agentboxd/competition/notify',
    requireAuthorizedAgentUser,
    async (req: AgentboxdRequest, res: Response) => {
      try {
        const uid = req.authUser?.uid || 'anon';
        if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;

        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
          string,
          unknown
        >;
        const title = typeof body.title === 'string' ? body.title.trim().slice(0, 180) : '';
        const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 3000) : '';
        const eventDate =
          typeof body.eventDate === 'string' ? body.eventDate.trim().slice(0, 80) : '';
        const recipients = normalizeEmailList(
          body.recipients as string | string[] | undefined,
          'recipients',
        );
        const locale = body.locale === 'en' ? 'en' : 'ar';

        if (!title || !summary) {
          throw new AgentboxdError(
            'VALIDATION_ERROR',
            400,
            'Competition notification title and summary are required.',
          );
        }

        let draftText: string;
        try {
          const systemInstruction =
            locale === 'en'
              ? 'You organize clear, exciting, professional competitive programming competition email announcements for ICPC/ECPC students on Hekayat Code. Keep dates and rules accurate.'
              : 'أنت تنظم إعلانات البريد الإلكتروني لمسابقات البرمجة التنافسية (ICPC/ECPC) في منصة «حكاية كود». اكتب رسالة واضحة ومنظمة ومشجعة مع إبقاء المصطلحات التقنية والمواعيد دقيقة.';
          const prompt = `Competition Title: ${title}\nEvent Date: ${eventDate || 'TBD'}\nSummary & Details:\n${summary}\n\nWrite ONLY the email body ready for human approval before broadcast.`;
          draftText = await synthesizeDraft({ systemInstruction, prompt });
        } catch {
          draftText =
            locale === 'en'
              ? `Hello Competitors,\n\n${title}${eventDate ? `\nDate: ${eventDate}` : ''}\n\n${summary}\n\nBest of luck,\nHekayat Code Team`
              : `مرحباً أبطال حكاية كود،\n\n${title}${eventDate ? `\nالموعد: ${eventDate}` : ''}\n\n${summary}\n\nبالتوفيق للجميع،\nفريق حكاية كود`;
        }

        let savedDraft: unknown = null;
        if (body.saveDraft === true) {
          const inboxId = resolveInboxId(body.inboxId, service);
          savedDraft = await service.createDraft(inboxId, {
            text: draftText,
            labels: ['competition', 'official', 'awaiting-approval'],
          });
        }

        logAudit(
          sanitizeAuditEvent({
            action: 'competition.notify_draft',
            actorUid: uid,
            status: 'ok',
            approvalRequired: true,
            meta: { recipientCount: recipients.length, savedToAgentboxd: Boolean(savedDraft) },
          }),
        );

        res.json({
          ok: true,
          category: 'competition',
          subject: `[Hekayat Code] ${title}`,
          recipients,
          draftText,
          requiresApproval: true,
          reasons: ['category:competition', ...(recipients.length > 1 ? ['multi_recipient'] : [])],
          savedDraft,
        });
      } catch (err) {
        sendRouteError(res, err);
      }
    },
  );

  // --- Use Case C: AI Instructor Progress Report Draft ---
  router.post(
    '/api/agentboxd/instructor/report-draft',
    requireAuthorizedAgentUser,
    async (req: AgentboxdRequest, res: Response) => {
      try {
        const uid = req.authUser?.uid || 'anon';
        if (!applyRateLimit(writeRateLimiter, `w:${uid}`, res)) return;

        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
          string,
          unknown
        >;
        const studentName =
          typeof body.studentName === 'string' ? body.studentName.trim().slice(0, 120) : '';
        if (!studentName) {
          throw new AgentboxdError(
            'VALIDATION_ERROR',
            400,
            'studentName is required to prepare a progress report draft.',
          );
        }

        const solvedCount = Number.isFinite(Number(body.solvedCount))
          ? Math.max(0, Math.floor(Number(body.solvedCount)))
          : 0;
        const streak = Number.isFinite(Number(body.streak))
          ? Math.max(0, Math.floor(Number(body.streak)))
          : 0;
        const weakTopics = Array.isArray(body.weakTopics)
          ? body.weakTopics
              .slice(0, 8)
              .map((t) => String(t).trim().slice(0, 60))
              .filter(Boolean)
          : [];
        const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : '';
        const locale = body.locale === 'en' ? 'en' : 'ar';

        const systemInstruction =
          locale === 'en'
            ? 'You are an AI Instructor Assistant at Hekayat Code. Draft an encouraging, concrete progress report email for an instructor to review before sending to a student.'
            : 'أنت مساعد المحاضرين في منصة «حكاية كود». اكتب مسودة بريد إلكتروني مشجعة ومحددة لتقرير تقدم طالب ليراجعها المحاضر قبل الإرسال.';

        const prompt = `Student: ${studentName}\nProblems Solved: ${solvedCount}\nCurrent Streak: ${streak} days\nTopics to Practice: ${weakTopics.join(', ') || 'None specified'}\nInstructor Notes: ${notes || 'None'}\n\nWrite ONLY the email body ready for instructor review.`;
        const draftText = await synthesizeDraft({ systemInstruction, prompt });

        let savedDraft: unknown = null;
        if (body.saveDraft === true) {
          const inboxId = resolveInboxId(body.inboxId, service);
          savedDraft = await service.createDraft(inboxId, {
            text: draftText,
            labels: ['instructor_report', 'ai-draft'],
          });
        }

        logAudit(
          sanitizeAuditEvent({
            action: 'instructor.report_draft',
            actorUid: uid,
            status: 'ok',
            approvalRequired: true,
            meta: { solvedCount, streak, savedToAgentboxd: Boolean(savedDraft) },
          }),
        );

        res.json({
          ok: true,
          category: 'instructor_report',
          subject:
            locale === 'en'
              ? `Your Hekayat Code Progress Report — ${studentName}`
              : `تقرير تقدمك في منصة حكاية كود — ${studentName}`,
          draftText,
          requiresApproval: true,
          reasons: ['category:instructor_report'],
          savedDraft,
        });
      } catch (err) {
        sendRouteError(res, err);
      }
    },
  );

  return router;
}
