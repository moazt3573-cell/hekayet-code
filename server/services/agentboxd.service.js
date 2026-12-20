import crypto from 'node:crypto';
import { verifyWebhook as sdkVerifyWebhook } from 'agentboxd';

export const DEFAULT_AGENTBOXD_BASE_URL = 'https://api.agentboxd.com';
export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
export const DEFAULT_WEBHOOK_TOLERANCE_SECONDS = 300;
export const MAX_RECIPIENTS_PER_SEND = 25;

/**
 * Structured error thrown by Agentboxd service methods.
 * Never includes secret keys, tokens, or raw webhook secrets.
 */
export class AgentboxdError extends Error {
  /**
   * @param {string} code
   * @param {number} status
   * @param {string} message
   * @param {{ upstreamStatus?: number; missing?: string[]; details?: string }} [extra]
   */
  constructor(code, status, message, extra = {}) {
    super(message);
    this.name = 'AgentboxdError';
    this.code = code;
    this.status = status;
    this.upstreamStatus = extra.upstreamStatus;
    this.missing = extra.missing;
    this.details = extra.details;
  }
}

/**
 * @param {string} rawUrl
 * @param {boolean} [allowInsecureTestUrl]
 * @returns {boolean}
 */
export function isAllowedAgentboxdBaseUrl(rawUrl, allowInsecureTestUrl = false) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.username || parsed.password) {
    return false;
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (allowInsecureTestUrl) {
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      Boolean(host)
    );
  }

  if (parsed.protocol !== 'https:') {
    return false;
  }

  // Block loopback, metadata, and private RFC1918/link-local hosts to prevent SSRF
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '169.254.169.254' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^fc/i.test(host) ||
    /^fd/i.test(host) ||
    /^fe80:/i.test(host)
  ) {
    return false;
  }

  return true;
}

/**
 * @param {string} text
 * @param {string} [secret]
 * @returns {string}
 */
export function redactAgentboxdSecret(text, secret) {
  let out = String(text ?? '');
  out = out.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]');
  out = out.replace(/mr_[A-Za-z0-9._-]+/g, '[REDACTED]');
  if (secret && secret.trim().length >= 4) {
    out = out.split(secret.trim()).join('[REDACTED]');
  }
  return out;
}

/**
 * @param {string} value
 * @returns {boolean}
 */
export function isValidEmailAddress(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  // Simple, ReDoS-safe email format check
  const parts = trimmed.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain || local.length > 64 || domain.length > 253) return false;
  if (/\s/.test(trimmed)) return false;
  if (!domain.includes('.') || domain.startsWith('.') || domain.endsWith('.')) return false;
  return true;
}

/**
 * @param {string | string[] | undefined} raw
 * @param {string} fieldName
 * @returns {string[]}
 */
export function normalizeEmailList(raw, fieldName) {
  if (raw === undefined || raw === null) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  const out = [];
  const seen = new Set();
  for (const item of items) {
    if (typeof item !== 'string') {
      throw new AgentboxdError(
        'VALIDATION_ERROR',
        400,
        `${fieldName} must contain valid email address strings.`,
      );
    }
    const email = item.trim();
    if (!email) continue;
    if (!isValidEmailAddress(email)) {
      throw new AgentboxdError(
        'VALIDATION_ERROR',
        400,
        `Invalid email address in ${fieldName}.`,
      );
    }
    const lower = email.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      out.push(email);
    }
  }
  if (out.length > MAX_RECIPIENTS_PER_SEND) {
    throw new AgentboxdError(
      'VALIDATION_ERROR',
      400,
      `${fieldName} exceeds maximum of ${MAX_RECIPIENTS_PER_SEND} recipients per request.`,
    );
  }
  return out;
}

/**
 * @param {string} id
 * @param {string} label
 * @returns {string}
 */
export function sanitizeResourceId(id, label = 'id') {
  if (typeof id !== 'string') {
    throw new AgentboxdError('VALIDATION_ERROR', 400, `Invalid ${label}.`);
  }
  const trimmed = id.trim();
  if (!trimmed || trimmed.length > 160 || !/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
    throw new AgentboxdError('VALIDATION_ERROR', 400, `Invalid ${label} format.`);
  }
  return trimmed;
}

/**
 * Determines whether an outbound message requires explicit human approval
 * before Agentboxd dispatches it.
 *
 * Sensitive categories: grades, account/security changes, official competition
 * notices, bulk emails, announcements, or any message with >1 total recipients.
 *
 * @param {{
 *   to?: string[];
 *   cc?: string[];
 *   bcc?: string[];
 *   subject?: string;
 *   text?: string;
 *   category?: string;
 *   labels?: string[];
 * }} payload
 * @returns {{ requiresApproval: boolean; reasons: string[] }}
 */
export function isSensitiveEmailPayload(payload) {
  const reasons = [];
  const totalRecipients =
    (Array.isArray(payload?.to) ? payload.to.length : 0) +
    (Array.isArray(payload?.cc) ? payload.cc.length : 0) +
    (Array.isArray(payload?.bcc) ? payload.bcc.length : 0);

  if (totalRecipients > 1) {
    reasons.push('multi_recipient');
  }

  const category = typeof payload?.category === 'string' ? payload.category.trim().toLowerCase() : '';
  if (
    category === 'competition' ||
    category === 'competition_official' ||
    category === 'announcement' ||
    category === 'bulk' ||
    category === 'grade' ||
    category === 'account' ||
    category === 'security' ||
    category === 'instructor_report'
  ) {
    reasons.push(`category:${category}`);
  }

  const labels = Array.isArray(payload?.labels)
    ? payload.labels.map((l) => String(l).toLowerCase())
    : [];
  if (
    labels.some((l) =>
      ['official', 'competition', 'announcement', 'bulk', 'grade', 'security', 'sensitive'].includes(l),
    )
  ) {
    reasons.push('sensitive_label');
  }

  const combinedText = `${payload?.subject ?? ''} ${payload?.text ?? ''}`.toLowerCase();
  const sensitiveKeywords = [
    'password',
    'credential',
    'official result',
    'disqualified',
    'final grade',
    'suspended',
    'account deleted',
    'كلمة المرور',
    'الدرجة النهائية',
    'استبعاد',
    'نتيجة رسمية',
  ];
  if (sensitiveKeywords.some((kw) => combinedText.includes(kw))) {
    reasons.push('sensitive_content');
  }

  return {
    requiresApproval: reasons.length > 0,
    reasons,
  };
}

/**
 * Verifies an Agentboxd webhook signature against raw request body bytes.
 *
 * Official Agentboxd (Mailroom) specification:
 * - Signature header: X-Mailroom-Signature (hex-encoded HMAC-SHA256)
 * - Timestamp header: X-Mailroom-Timestamp (Unix seconds)
 * - Signed payload: `${timestamp}.${rawBodyBytes}`
 * - Default replay tolerance: 300 seconds (5 minutes)
 *
 * @param {{
 *   signature?: string | null;
 *   timestamp?: string | null;
 *   rawBody?: Buffer | Uint8Array | string | null;
 *   secret?: string | null;
 *   nowSeconds?: number;
 *   toleranceSeconds?: number;
 * }} params
 * @returns {{ valid: boolean; reason?: string }}
 */
export function verifyWebhookSignature({
  signature,
  timestamp,
  rawBody,
  secret,
  nowSeconds,
  toleranceSeconds = DEFAULT_WEBHOOK_TOLERANCE_SECONDS,
}) {
  if (!secret || typeof secret !== 'string' || !secret.trim()) {
    return { valid: false, reason: 'missing_secret' };
  }
  if (!signature || typeof signature !== 'string' || !signature.trim()) {
    return { valid: false, reason: 'missing_signature' };
  }
  if (!timestamp || typeof timestamp !== 'string' || !/^\d{1,12}$/.test(timestamp.trim())) {
    return { valid: false, reason: 'invalid_timestamp' };
  }
  if (rawBody === undefined || rawBody === null) {
    return { valid: false, reason: 'missing_raw_body' };
  }

  const tsNum = Number(timestamp.trim());
  if (!Number.isFinite(tsNum)) {
    return { valid: false, reason: 'invalid_timestamp' };
  }
  const hasCustomNow = typeof nowSeconds === 'number' && Number.isFinite(nowSeconds);
  const effectiveNow = hasCustomNow ? nowSeconds : Math.floor(Date.now() / 1000);
  if (Math.abs(effectiveNow - tsNum) > toleranceSeconds) {
    return { valid: false, reason: 'timestamp_expired' };
  }

  const bodyBuffer = Buffer.isBuffer(rawBody)
    ? rawBody
    : rawBody instanceof Uint8Array
      ? Buffer.from(rawBody)
      : Buffer.from(String(rawBody), 'utf8');

  const trimmedSig = signature.trim();
  const normalizedHex = trimmedSig.replace(/^sha256=/i, '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalizedHex)) {
    return { valid: false, reason: 'malformed_signature' };
  }

  // Delegate cryptographic HMAC-SHA256 verification to the official agentboxd SDK.
  // When a deterministic `nowSeconds` is injected by tests, keep the SDK check
  // focused on the cryptographic match after verifying the custom window above.
  const sdkTolerance = hasCustomNow
    ? Math.max(toleranceSeconds, Math.abs(Math.floor(Date.now() / 1000) - tsNum) + 5)
    : toleranceSeconds;

  const matches = sdkVerifyWebhook(
    trimmedSig,
    timestamp.trim(),
    bodyBuffer,
    secret.trim(),
    { toleranceSeconds: sdkTolerance },
  );
  return matches ? { valid: true } : { valid: false, reason: 'signature_mismatch' };
}

/**
 * Returns true when an Agentboxd message object has withheld content
 * (pending screening or held in a workspace that screens agent mail).
 *
 * @param {unknown} message
 * @returns {boolean}
 */
export function isMessageWithheld(message) {
  if (!message || typeof message !== 'object') return false;
  const obj = /** @type {Record<string, unknown>} */ (message);
  if (obj.withheld && typeof obj.withheld === 'object') return true;
  if (obj.withheld === true) return true;
  if (typeof obj.withheld === 'string' && obj.withheld.trim().length > 0) return true;
  if (obj.data && typeof obj.data === 'object' && isMessageWithheld(obj.data)) return true;
  return false;
}

/**
 * Produces a secret-free structured audit event suitable for logs or Firestore.
 *
 * @param {{
 *   action: string;
 *   actorUid?: string | null;
 *   resourceId?: string | null;
 *   status: 'ok' | 'denied' | 'error' | 'approval_required';
 *   approvalRequired?: boolean;
 *   meta?: Record<string, string | number | boolean | null | undefined>;
 * }} entry
 */
export function sanitizeAuditEvent(entry) {
  const safeMeta = {};
  if (entry.meta && typeof entry.meta === 'object') {
    for (const [k, v] of Object.entries(entry.meta)) {
      if (
        /key|secret|token|authorization|password|cookie/i.test(k)
      ) {
        continue;
      }
      if (
        typeof v === 'string' ||
        typeof v === 'number' ||
        typeof v === 'boolean' ||
        v === null
      ) {
        safeMeta[k] = typeof v === 'string' ? redactAgentboxdSecret(v).slice(0, 240) : v;
      }
    }
  }
  return {
    service: 'agentboxd',
    action: String(entry.action || 'unknown').slice(0, 80),
    actorUid: entry.actorUid ? String(entry.actorUid).slice(0, 128) : null,
    resourceId: entry.resourceId ? String(entry.resourceId).slice(0, 160) : null,
    status: entry.status,
    approvalRequired: Boolean(entry.approvalRequired),
    meta: safeMeta,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Resolves Agentboxd configuration lazily from environment variables.
 * Never reads or returns secrets to callers outside server execution.
 *
 * @param {NodeJS.ProcessEnv} [env]
 */
export function resolveAgentboxdConfig(env = process.env) {
  const apiKey = typeof env.AGENTBOXD_API_KEY === 'string' ? env.AGENTBOXD_API_KEY.trim() : '';
  const rawBaseUrl =
    typeof env.AGENTBOXD_BASE_URL === 'string' && env.AGENTBOXD_BASE_URL.trim()
      ? env.AGENTBOXD_BASE_URL.trim()
      : DEFAULT_AGENTBOXD_BASE_URL;
  const webhookSecret =
    typeof env.AGENTBOXD_WEBHOOK_SECRET === 'string'
      ? env.AGENTBOXD_WEBHOOK_SECRET.trim()
      : '';
  const defaultInboxId =
    typeof env.AGENTBOXD_DEFAULT_INBOX_ID === 'string'
      ? env.AGENTBOXD_DEFAULT_INBOX_ID.trim()
      : '';

  return {
    apiKey,
    baseUrl: rawBaseUrl.replace(/\/+$/, ''),
    webhookSecret,
    defaultInboxId,
  };
}

/**
 * Factory for the Agentboxd API client wrapping verified official `/v1/*` endpoints.
 *
 * Verified endpoints:
 * - POST   /v1/inboxes
 * - GET    /v1/inboxes
 * - GET    /v1/inboxes/{id}
 * - PATCH  /v1/inboxes/{id}
 * - GET    /v1/inboxes/{id}/messages/wait?timeout=60
 * - POST   /v1/inboxes/{id}/messages/send
 * - POST   /v1/inboxes/{id}/messages/{messageId}/reply
 * - POST   /v1/inboxes/{id}/drafts
 * - GET    /v1/messages
 * - POST   /v1/webhooks
 * - GET    /v1/webhooks
 * - DELETE /v1/webhooks/{id}
 * - POST   /v1/stream/token
 *
 * @param {{
 *   configProvider?: () => ReturnType<typeof resolveAgentboxdConfig>;
 *   fetcher?: typeof fetch;
 *   timeoutMs?: number;
 *   allowInsecureTestUrl?: boolean;
 * }} [options]
 */
export function createAgentboxdService(options = {}) {
  const configProvider = options.configProvider ?? (() => resolveAgentboxdConfig());
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const allowInsecureTestUrl = Boolean(options.allowInsecureTestUrl);

  function getValidatedConfig() {
    const cfg = configProvider();
    const missing = [];
    if (!cfg.apiKey) missing.push('AGENTBOXD_API_KEY');
    if (missing.length > 0) {
      throw new AgentboxdError(
        'missing_env',
        503,
        `Agentboxd is not configured. Missing: ${missing.join(', ')}`,
        { missing },
      );
    }
    if (!isAllowedAgentboxdBaseUrl(cfg.baseUrl, allowInsecureTestUrl)) {
      throw new AgentboxdError(
        'invalid_base_url',
        500,
        'AGENTBOXD_BASE_URL must be a valid public HTTPS URL.',
      );
    }
    return cfg;
  }

  /**
   * @param {string} method
   * @param {string} path
   * @param {{
   *   body?: unknown;
   *   query?: Record<string, string | number | boolean | undefined | null>;
   *   idempotencyKey?: string;
   *   timeoutMs?: number;
   * }} [reqOpts]
   */
  async function request(method, path, reqOpts = {}) {
    const cfg = getValidatedConfig();
    const url = new URL(`${cfg.baseUrl}${path}`);

    if (reqOpts.query) {
      for (const [k, v] of Object.entries(reqOpts.query)) {
        if (v !== undefined && v !== null && String(v) !== '') {
          url.searchParams.set(k, String(v));
        }
      }
    }

    /** @type {Record<string, string>} */
    const headers = {
      Authorization: `Bearer ${cfg.apiKey}`,
      Accept: 'application/json',
    };

    let bodyString;
    if (reqOpts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      bodyString = JSON.stringify(reqOpts.body);
    }
    if (reqOpts.idempotencyKey && reqOpts.idempotencyKey.trim()) {
      headers['Idempotency-Key'] = reqOpts.idempotencyKey.trim().slice(0, 128);
    }

    const effectiveTimeout = reqOpts.timeoutMs ?? timeoutMs;

    let response;
    try {
      response = await fetcher(url.toString(), {
        method,
        headers,
        body: bodyString,
        signal: AbortSignal.timeout(effectiveTimeout),
      });
    } catch (err) {
      const isTimeout =
        err instanceof Error &&
        (err.name === 'TimeoutError' ||
          err.name === 'AbortError' ||
          err.message.toLowerCase().includes('timeout'));
      throw new AgentboxdError(
        isTimeout ? 'upstream_timeout' : 'upstream_unreachable',
        isTimeout ? 504 : 502,
        isTimeout
          ? 'Agentboxd API request timed out.'
          : 'Could not reach Agentboxd API.',
        { upstreamStatus: isTimeout ? 504 : 502 },
      );
    }

    if (response.status === 204) {
      return null;
    }

    const contentType = response.headers.get('content-type') || '';
    const parsed = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : await response.text().catch(() => '');

    if (!response.ok) {
      const safeDetail =
        typeof parsed === 'string'
          ? redactAgentboxdSecret(parsed, cfg.apiKey).slice(0, 200)
          : parsed && typeof parsed === 'object' && typeof parsed.error === 'string'
            ? redactAgentboxdSecret(parsed.error, cfg.apiKey).slice(0, 200)
            : parsed && typeof parsed === 'object' && typeof parsed.message === 'string'
              ? redactAgentboxdSecret(parsed.message, cfg.apiKey).slice(0, 200)
              : undefined;
      const mappedStatus =
        response.status === 401 || response.status === 403
          ? 502
          : response.status === 404
            ? 404
            : response.status === 429
              ? 429
              : response.status >= 400 && response.status < 500
                ? 400
                : 502;

      throw new AgentboxdError(
        'agentboxd_api_error',
        mappedStatus,
        `Agentboxd API returned status ${response.status}.`,
        {
          upstreamStatus: response.status,
          details: safeDetail,
        },
      );
    }

    return parsed;
  }

  return {
    getStatus() {
      const cfg = configProvider();
      return {
        configured: Boolean(cfg.apiKey),
        baseUrlValid: isAllowedAgentboxdBaseUrl(cfg.baseUrl, allowInsecureTestUrl),
        baseUrlHost: (() => {
          try {
            return new URL(cfg.baseUrl).hostname;
          } catch {
            return null;
          }
        })(),
        webhookSecretConfigured: Boolean(cfg.webhookSecret),
        defaultInboxConfigured: Boolean(cfg.defaultInboxId),
      };
    },

    getDefaultInboxId() {
      return configProvider().defaultInboxId || null;
    },

    getWebhookSecret() {
      return configProvider().webhookSecret || '';
    },

    // --- Inboxes ---
    async listInboxes() {
      return request('GET', '/v1/inboxes');
    },

    async createInbox(payload = {}) {
      if (!payload || typeof payload !== 'object') {
        throw new AgentboxdError('VALIDATION_ERROR', 400, 'Inbox payload must be an object.');
      }
      /** @type {Record<string, unknown>} */
      const body = {};
      if (typeof payload.client_id === 'string' && payload.client_id.trim()) {
        body.client_id = payload.client_id.trim().slice(0, 128);
      } else if (typeof payload.clientId === 'string' && payload.clientId.trim()) {
        body.client_id = payload.clientId.trim().slice(0, 128);
      }
      if (typeof payload.username === 'string' && payload.username.trim()) {
        body.username = payload.username.trim().slice(0, 64);
      }
      if (typeof payload.display_name === 'string' && payload.display_name.trim()) {
        body.display_name = payload.display_name.trim().slice(0, 120);
      } else if (typeof payload.displayName === 'string' && payload.displayName.trim()) {
        body.display_name = payload.displayName.trim().slice(0, 120);
      }
      if (typeof payload.domain === 'string' && payload.domain.trim()) {
        body.domain = payload.domain.trim().slice(0, 120);
      }
      if (payload.metadata && typeof payload.metadata === 'object' && !Array.isArray(payload.metadata)) {
        body.metadata = payload.metadata;
      }
      return request('POST', '/v1/inboxes', { body });
    },

    async getInbox(inboxId) {
      const id = sanitizeResourceId(inboxId, 'inboxId');
      return request('GET', `/v1/inboxes/${encodeURIComponent(id)}`);
    },

    async updateInbox(inboxId, patch = {}) {
      const id = sanitizeResourceId(inboxId, 'inboxId');
      if (!patch || typeof patch !== 'object') {
        throw new AgentboxdError('VALIDATION_ERROR', 400, 'Inbox update payload must be an object.');
      }
      /** @type {Record<string, unknown>} */
      const body = {};
      if (typeof patch.display_name === 'string') {
        body.display_name = patch.display_name.trim().slice(0, 120);
      } else if (typeof patch.displayName === 'string') {
        body.display_name = patch.displayName.trim().slice(0, 120);
      }
      if (patch.metadata && typeof patch.metadata === 'object' && !Array.isArray(patch.metadata)) {
        body.metadata = patch.metadata;
      }
      if (Object.keys(body).length === 0) {
        throw new AgentboxdError('VALIDATION_ERROR', 400, 'At least one updatable field is required.');
      }
      return request('PATCH', `/v1/inboxes/${encodeURIComponent(id)}`, { body });
    },

    // --- Messages & Drafts ---
    async listMessages(params = {}) {
      const query = {};
      if (typeof params.inbox_id === 'string' && params.inbox_id.trim()) {
        query.inbox_id = sanitizeResourceId(params.inbox_id, 'inbox_id');
      }
      if (typeof params.thread_id === 'string' && params.thread_id.trim()) {
        query.thread_id = sanitizeResourceId(params.thread_id, 'thread_id');
      }
      if (typeof params.direction === 'string' && ['inbound', 'outbound'].includes(params.direction)) {
        query.direction = params.direction;
      }
      if (typeof params.label === 'string' && params.label.trim()) {
        query.label = params.label.trim().slice(0, 64);
      }
      if (params.limit !== undefined) {
        const limitNum = Number(params.limit);
        if (Number.isFinite(limitNum) && limitNum > 0) {
          query.limit = Math.min(100, Math.floor(limitNum));
        }
      }
      if (typeof params.cursor === 'string' && params.cursor.trim()) {
        query.cursor = params.cursor.trim().slice(0, 256);
      }
      return request('GET', '/v1/messages', { query });
    },

    async getMessage(messageId) {
      const id = sanitizeResourceId(messageId, 'messageId');
      return request('GET', `/v1/messages/${encodeURIComponent(id)}`);
    },

    async waitForMessage(inboxId, timeoutSeconds = 30) {
      const id = sanitizeResourceId(inboxId, 'inboxId');
      const bounded = Math.min(60, Math.max(1, Math.floor(Number(timeoutSeconds) || 30)));
      return request('GET', `/v1/inboxes/${encodeURIComponent(id)}/messages/wait`, {
        query: { timeout: bounded },
        timeoutMs: (bounded + 5) * 1000,
      });
    },

    async sendMessage(inboxId, payload = {}, idempotencyKey) {
      const id = sanitizeResourceId(inboxId, 'inboxId');
      const to = normalizeEmailList(payload.to, 'to');
      if (to.length === 0) {
        throw new AgentboxdError('VALIDATION_ERROR', 400, 'At least one recipient email in "to" is required.');
      }
      const cc = normalizeEmailList(payload.cc, 'cc');
      const bcc = normalizeEmailList(payload.bcc, 'bcc');
      const subject = typeof payload.subject === 'string' ? payload.subject.trim().slice(0, 240) : '';
      const text = typeof payload.text === 'string' ? payload.text.slice(0, 50_000) : '';
      const html = typeof payload.html === 'string' ? payload.html.slice(0, 100_000) : '';

      if (!subject) {
        throw new AgentboxdError('VALIDATION_ERROR', 400, 'Email subject is required.');
      }
      if (!text.trim() && !html.trim()) {
        throw new AgentboxdError('VALIDATION_ERROR', 400, 'Email body ("text" or "html") is required.');
      }

      /** @type {Record<string, unknown>} */
      const body = { to, subject };
      if (cc.length > 0) body.cc = cc;
      if (bcc.length > 0) body.bcc = bcc;
      if (text.trim()) body.text = text;
      if (html.trim()) body.html = html;
      if (typeof payload.reply_to === 'string' && isValidEmailAddress(payload.reply_to)) {
        body.reply_to = payload.reply_to.trim();
      }
      if (Array.isArray(payload.labels)) {
        body.labels = payload.labels
          .slice(0, 10)
          .map((l) => String(l).trim().slice(0, 48))
          .filter(Boolean);
      }
      if (typeof payload.send_at === 'string' && payload.send_at.trim()) {
        body.send_at = payload.send_at.trim().slice(0, 64);
      }
      if (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
        body.data = payload.data;
      }
      if (typeof payload.type === 'string' && payload.type.trim()) {
        body.type = payload.type.trim().slice(0, 64);
      }

      return request('POST', `/v1/inboxes/${encodeURIComponent(id)}/messages/send`, {
        body,
        idempotencyKey: idempotencyKey || crypto.randomUUID(),
      });
    },

    async replyToMessage(inboxId, messageId, payload = {}, idempotencyKey) {
      const id = sanitizeResourceId(inboxId, 'inboxId');
      const msgId = sanitizeResourceId(messageId, 'messageId');
      const text = typeof payload.text === 'string' ? payload.text.slice(0, 50_000) : '';
      const html = typeof payload.html === 'string' ? payload.html.slice(0, 100_000) : '';

      if (!text.trim() && !html.trim()) {
        throw new AgentboxdError('VALIDATION_ERROR', 400, 'Reply body ("text" or "html") is required.');
      }

      /** @type {Record<string, unknown>} */
      const body = {};
      if (text.trim()) body.text = text;
      if (html.trim()) body.html = html;
      if (typeof payload.reply_all === 'boolean') body.reply_all = payload.reply_all;
      if (Array.isArray(payload.labels)) {
        body.labels = payload.labels
          .slice(0, 10)
          .map((l) => String(l).trim().slice(0, 48))
          .filter(Boolean);
      }

      return request(
        'POST',
        `/v1/inboxes/${encodeURIComponent(id)}/messages/${encodeURIComponent(msgId)}/reply`,
        {
          body,
          idempotencyKey: idempotencyKey || crypto.randomUUID(),
        },
      );
    },

    async createDraft(inboxId, payload = {}) {
      const id = sanitizeResourceId(inboxId, 'inboxId');
      const text = typeof payload.text === 'string' ? payload.text.slice(0, 50_000) : '';
      const html = typeof payload.html === 'string' ? payload.html.slice(0, 100_000) : '';
      if (!text.trim() && !html.trim()) {
        throw new AgentboxdError('VALIDATION_ERROR', 400, 'Draft body ("text" or "html") is required.');
      }

      /** @type {Record<string, unknown>} */
      const body = {};
      if (typeof payload.reply_to_message_id === 'string' && payload.reply_to_message_id.trim()) {
        body.reply_to_message_id = sanitizeResourceId(
          payload.reply_to_message_id,
          'reply_to_message_id',
        );
      }
      if (typeof payload.thread_id === 'string' && payload.thread_id.trim()) {
        body.thread_id = sanitizeResourceId(payload.thread_id, 'thread_id');
      }
      if (typeof payload.reply_all === 'boolean') body.reply_all = payload.reply_all;
      if (text.trim()) body.text = text;
      if (html.trim()) body.html = html;
      if (Array.isArray(payload.labels)) {
        body.labels = payload.labels
          .slice(0, 10)
          .map((l) => String(l).trim().slice(0, 48))
          .filter(Boolean);
      }

      return request('POST', `/v1/inboxes/${encodeURIComponent(id)}/drafts`, { body });
    },

    // --- Webhooks ---
    async listWebhooks() {
      return request('GET', '/v1/webhooks');
    },

    async createWebhook(payload = {}) {
      const rawUrl = typeof payload.url === 'string' ? payload.url.trim() : '';
      if (!rawUrl || !isAllowedAgentboxdBaseUrl(rawUrl, allowInsecureTestUrl)) {
        throw new AgentboxdError(
          'VALIDATION_ERROR',
          400,
          'Webhook URL must be a valid public HTTPS URL.',
        );
      }
      const events = Array.isArray(payload.events)
        ? payload.events
            .slice(0, 20)
            .map((e) => String(e).trim())
            .filter(Boolean)
        : undefined;

      /** @type {Record<string, unknown>} */
      const body = { url: rawUrl };
      if (events && events.length > 0) body.events = events;
      if (payload.payload === 'envelope' || payload.payload === 'full') {
        body.payload = payload.payload;
      } else if (payload.payload !== undefined) {
        throw new AgentboxdError(
          'VALIDATION_ERROR',
          400,
          'Webhook payload must be "envelope" or "full".',
        );
      }
      if (Array.isArray(payload.inbox_ids)) {
        body.inbox_ids = payload.inbox_ids
          .slice(0, 50)
          .map((id) => sanitizeResourceId(String(id), 'inbox_id'));
      } else if (payload.inbox_ids === null) {
        body.inbox_ids = null;
      } else if (typeof payload.inbox_id === 'string' && payload.inbox_id.trim()) {
        body.inbox_ids = [sanitizeResourceId(payload.inbox_id, 'inbox_id')];
      }
      if (typeof payload.secret === 'string' && payload.secret.trim()) {
        body.secret = payload.secret.trim();
      }
      if (payload.headers && typeof payload.headers === 'object' && !Array.isArray(payload.headers)) {
        body.headers = payload.headers;
      }

      return request('POST', '/v1/webhooks', { body });
    },

    async deleteWebhook(webhookId) {
      const id = sanitizeResourceId(webhookId, 'webhookId');
      return request('DELETE', `/v1/webhooks/${encodeURIComponent(id)}`);
    },

    // --- Real-time Stream Token ---
    async createStreamToken() {
      return request('POST', '/v1/stream/token');
    },
  };
}
