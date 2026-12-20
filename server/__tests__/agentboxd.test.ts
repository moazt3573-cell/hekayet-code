import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createApiApp } from '../app.js';
import { SlidingWindowRateLimiter } from '../serpApiService.js';
import {
  AgentboxdError,
  createAgentboxdService,
  isAllowedAgentboxdBaseUrl,
  isMessageWithheld,
  isSensitiveEmailPayload,
  redactAgentboxdSecret,
  verifyWebhookSignature,
} from '../services/agentboxd.service.js';

interface RecordedRequest {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}

function startMockServer(
  handler: (req: RecordedRequest, res: http.ServerResponse) => void,
): Promise<{
  baseUrl: string;
  requests: RecordedRequest[];
  close: () => Promise<void>;
}> {
  const requests: RecordedRequest[] = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      const rec: RecordedRequest = {
        method: req.method || 'GET',
        url: req.url || '/',
        headers: req.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      };
      requests.push(rec);
      handler(rec, res);
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        requests,
        close: () =>
          new Promise((done, reject) => server.close((err) => (err ? reject(err) : done()))),
      });
    });
  });
}

function signMailroomBody(secret: string, timestamp: string, rawBody: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(Buffer.from(`${timestamp}.${rawBody}`, 'utf8'))
    .digest('hex');
}

function fakeDecodedToken(overrides: Partial<DecodedIdToken> = {}): DecodedIdToken {
  return {
    uid: 'admin-uid-1',
    email: 'moazt3573@gmail.com',
    email_verified: true,
    aud: 'test-project',
    auth_time: 0,
    exp: 9999999999,
    iat: 0,
    iss: 'https://securetoken.google.com/test-project',
    sub: 'admin-uid-1',
    firebase: { identities: {}, sign_in_provider: 'google.com' },
    ...overrides,
  } as DecodedIdToken;
}

test('SSRF URL validation blocks non-HTTPS and private/metadata hosts', () => {
  assert.equal(isAllowedAgentboxdBaseUrl('https://api.agentboxd.com'), true);
  assert.equal(isAllowedAgentboxdBaseUrl('http://api.agentboxd.com'), false);
  assert.equal(isAllowedAgentboxdBaseUrl('https://localhost:3000'), false);
  assert.equal(isAllowedAgentboxdBaseUrl('https://127.0.0.1/v1'), false);
  assert.equal(isAllowedAgentboxdBaseUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isAllowedAgentboxdBaseUrl('https://10.0.0.5'), false);
  assert.equal(isAllowedAgentboxdBaseUrl('https://192.168.1.10'), false);
  assert.equal(isAllowedAgentboxdBaseUrl('https://user:pass@api.agentboxd.com'), false);
  assert.equal(isAllowedAgentboxdBaseUrl('http://127.0.0.1:4000', true), true);
});

test('verifyWebhookSignature validates raw bytes and enforces 300s timestamp tolerance', () => {
  const secret = 'whsec_test_secret_12345';
  const nowSec = 1_700_000_000;
  const ts = String(nowSec - 30);
  const rawBody = JSON.stringify({ type: 'message.received', data: { id: 'msg_1' } });
  const validSig = signMailroomBody(secret, ts, rawBody);

  assert.deepEqual(
    verifyWebhookSignature({
      signature: validSig,
      timestamp: ts,
      rawBody: Buffer.from(rawBody, 'utf8'),
      secret,
      nowSeconds: nowSec,
    }),
    { valid: true },
  );

  // Tampered whitespace changes raw bytes -> mismatch
  const tamperedBody = `${rawBody} `;
  assert.equal(
    verifyWebhookSignature({
      signature: validSig,
      timestamp: ts,
      rawBody: Buffer.from(tamperedBody, 'utf8'),
      secret,
      nowSeconds: nowSec,
    }).valid,
    false,
  );

  // Expired timestamp (>300s) -> rejected
  const oldTs = String(nowSec - 301);
  assert.deepEqual(
    verifyWebhookSignature({
      signature: signMailroomBody(secret, oldTs, rawBody),
      timestamp: oldTs,
      rawBody,
      secret,
      nowSeconds: nowSec,
    }),
    { valid: false, reason: 'timestamp_expired' },
  );

  // Missing secret / missing signature
  assert.equal(
    verifyWebhookSignature({ signature: '', timestamp: ts, rawBody, secret, nowSeconds: nowSec }).valid,
    false,
  );
  assert.equal(
    verifyWebhookSignature({ signature: validSig, timestamp: ts, rawBody, secret: '', nowSeconds: nowSec }).valid,
    false,
  );
});

test('isSensitiveEmailPayload gates bulk, competition, instructor_report, and sensitive keywords', () => {
  assert.equal(
    isSensitiveEmailPayload({
      to: ['student@example.edu'],
      subject: 'Question about BFS',
      text: 'Here is a hint about queues.',
      category: 'support',
    }).requiresApproval,
    false,
  );

  const multi = isSensitiveEmailPayload({
    to: ['a@example.edu', 'b@example.edu'],
    subject: 'Reminder',
    text: 'Practice session tomorrow.',
  });
  assert.equal(multi.requiresApproval, true);
  assert.ok(multi.reasons.includes('multi_recipient'));

  const comp = isSensitiveEmailPayload({
    to: ['student@example.edu'],
    subject: 'ECPC Registration',
    text: 'Details inside.',
    category: 'competition',
  });
  assert.equal(comp.requiresApproval, true);
  assert.ok(comp.reasons.includes('category:competition'));

  const kw = isSensitiveEmailPayload({
    to: ['student@example.edu'],
    subject: 'Your final grade',
    text: 'Updated.',
  });
  assert.equal(kw.requiresApproval, true);
  assert.ok(kw.reasons.includes('sensitive_content'));
});

test('agentboxd.service.js calls verified official /v1/* endpoints with Bearer auth and Idempotency-Key', async () => {
  const mock = await startMockServer((req, res) => {
    res.writeHead(req.method === 'DELETE' ? 204 : 200, { 'Content-Type': 'application/json' });
    if (req.method === 'DELETE') {
      res.end();
      return;
    }
    res.end(JSON.stringify({ ok: true, method: req.method, path: req.url }));
  });

  try {
    const apiKey = 'mr_live_secret_token_xyz';
    const service = createAgentboxdService({
      allowInsecureTestUrl: true,
      configProvider: () => ({
        apiKey,
        baseUrl: mock.baseUrl,
        webhookSecret: 'whsec_abc',
        defaultInboxId: 'inb_123',
      }),
    });

    await service.listInboxes();
    await service.createInbox({ clientId: 'hekayat-support', displayName: 'Support' });
    await service.getInbox('inb_123');
    await service.updateInbox('inb_123', { displayName: 'Support Updated' });
    await service.listMessages({ inbox_id: 'inb_123', thread_id: 'thr_1', limit: 25 });
    await service.getMessage('msg_1');
    await service.waitForMessage('inb_123', 10);
    await service.sendMessage(
      'inb_123',
      { to: ['student@example.edu'], subject: 'Hi', text: 'Welcome!' },
      'idem-send-1',
    );
    await service.replyToMessage('inb_123', 'msg_1', { text: 'Thanks!' }, 'idem-reply-1');
    await service.createDraft('inb_123', { reply_to_message_id: 'msg_1', text: 'Draft text' });
    await service.listWebhooks();
    await service.createWebhook({
      url: `${mock.baseUrl}/hook`,
      events: ['message.received', 'message.enriched', 'message.released'],
      payload: 'envelope',
    });
    await service.deleteWebhook('wh_1');
    await service.createStreamToken();

    assert.equal(mock.requests.length, 14);
    for (const r of mock.requests) {
      assert.equal(r.headers.authorization, `Bearer ${apiKey}`);
    }

    assert.equal(mock.requests[0].method, 'GET');
    assert.equal(mock.requests[0].url, '/v1/inboxes');
    assert.equal(mock.requests[1].method, 'POST');
    assert.equal(mock.requests[1].url, '/v1/inboxes');
    assert.equal(mock.requests[2].url, '/v1/inboxes/inb_123');
    assert.equal(mock.requests[3].method, 'PATCH');
    assert.equal(mock.requests[4].url, '/v1/messages?inbox_id=inb_123&thread_id=thr_1&limit=25');
    assert.equal(mock.requests[5].method, 'GET');
    assert.equal(mock.requests[5].url, '/v1/messages/msg_1');
    assert.equal(mock.requests[6].url, '/v1/inboxes/inb_123/messages/wait?timeout=10');
    assert.equal(mock.requests[7].url, '/v1/inboxes/inb_123/messages/send');
    assert.equal(mock.requests[7].headers['idempotency-key'], 'idem-send-1');
    assert.equal(mock.requests[8].url, '/v1/inboxes/inb_123/messages/msg_1/reply');
    assert.equal(mock.requests[8].headers['idempotency-key'], 'idem-reply-1');
    assert.equal(mock.requests[9].url, '/v1/inboxes/inb_123/drafts');
    assert.equal(mock.requests[10].url, '/v1/webhooks');
    assert.equal(mock.requests[11].method, 'POST');
    const createWhBody = JSON.parse(mock.requests[11].body) as {
      payload?: string;
      events?: string[];
    };
    assert.equal(createWhBody.payload, 'envelope');
    assert.deepEqual(createWhBody.events, [
      'message.received',
      'message.enriched',
      'message.released',
    ]);
    assert.equal(mock.requests[12].method, 'DELETE');
    assert.equal(mock.requests[12].url, '/v1/webhooks/wh_1');
    assert.equal(mock.requests[13].method, 'POST');
    assert.equal(mock.requests[13].url, '/v1/stream/token');

    // isMessageWithheld check
    assert.equal(
      isMessageWithheld({ id: 'm1', withheld: { state: 'pending', reason: 'unscreened', attachments: 0 } }),
      true,
    );
    assert.equal(isMessageWithheld({ id: 'm2', text: 'Safe body' }), false);

    // Secret redaction check
    const redacted = redactAgentboxdSecret(`Failed with Bearer ${apiKey}`, apiKey);
    assert.equal(redacted.includes(apiKey), false);
    assert.ok(redacted.includes('[REDACTED]'));
  } finally {
    await mock.close();
  }
});

test('Express /api/agentboxd/* enforces auth, allowlist, human approval gate, webhook HMAC + dedup + n8n forward, and rate limits', async () => {
  let messageIsWithheld = true;
  const upstreamMock = await startMockServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.method === 'GET' && req.url === '/v1/messages/msg_in_7') {
      if (messageIsWithheld) {
        res.end(
          JSON.stringify({
            id: 'msg_in_7',
            inbox_id: 'inb_default',
            thread_id: 'thr_7',
            withheld: { state: 'pending', reason: 'unscreened', attachments: 0 },
          }),
        );
      } else {
        res.end(
          JSON.stringify({
            id: 'msg_in_7',
            inbox_id: 'inb_default',
            thread_id: 'thr_7',
            subject: 'Question',
            text: 'Safe screened body',
          }),
        );
      }
      return;
    }
    res.end(JSON.stringify({ id: 'msg_sent_1', path: req.url }));
  });

  const n8nMock = await startMockServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ received: true }));
  });

  const webhookSecret = 'whsec_integration_test_999';
  const apiKey = 'mr_test_key_never_leak_999';
  const auditEvents: Array<Record<string, unknown>> = [];

  const service = createAgentboxdService({
    allowInsecureTestUrl: true,
    configProvider: () => ({
      apiKey,
      baseUrl: upstreamMock.baseUrl,
      webhookSecret,
      defaultInboxId: 'inb_default',
    }),
  });

  const app = createApiApp({
    tokenVerifier: async (token) => {
      if (token === 'admin-token') return fakeDecodedToken();
      if (token === 'student-token') {
        return fakeDecodedToken({ uid: 'student-uid', email: 'student@example.edu' });
      }
      throw new Error('invalid token');
    },
    agentboxdOptions: {
      service,
      n8nWebhookUrlProvider: () => `${n8nMock.baseUrl}/webhook/agentboxd`,
      n8nSecretProvider: () => 'n8n-secret-test',
      writeRateLimiter: new SlidingWindowRateLimiter(5, 60_000),
      geminiSynthesizer: async ({ prompt }) =>
        `Draft reply prepared based on: ${prompt.slice(0, 60)}`,
      auditLogger: (event) => auditEvents.push(event),
    },
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const apiBase = `http://127.0.0.1:${port}`;

  try {
    // 1. /api/health reports pure env-based agentboxd boolean
    const healthResp = await fetch(`${apiBase}/api/health`);
    assert.equal(healthResp.status, 200);
    const healthJson = (await healthResp.json()) as {
      ok: boolean;
      services: { agentboxd: boolean };
    };
    assert.equal(healthJson.ok, true);
    assert.equal(typeof healthJson.services.agentboxd, 'boolean');

    // 2. Missing token -> 401
    const unauthResp = await fetch(`${apiBase}/api/agentboxd/status`);
    assert.equal(unauthResp.status, 401);

    // 3. Non-allowlisted student email -> 403
    const forbiddenResp = await fetch(`${apiBase}/api/agentboxd/status`, {
      headers: { Authorization: 'Bearer student-token' },
    });
    assert.equal(forbiddenResp.status, 403);

    // 4. Authorized admin status -> 200 and never leaks apiKey or webhookSecret
    const statusResp = await fetch(`${apiBase}/api/agentboxd/status`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    assert.equal(statusResp.status, 200);
    const statusText = await statusResp.text();
    assert.equal(statusText.includes(apiKey), false);
    assert.equal(statusText.includes(webhookSecret), false);

    // 5. Sensitive multi-recipient send WITHOUT human approval -> 403 APPROVAL_REQUIRED
    const blockedSend = await fetch(`${apiBase}/api/agentboxd/inboxes/inb_default/send`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: ['s1@example.edu', 's2@example.edu'],
        subject: 'ECPC Contest Notice',
        text: 'Starts at 5 PM.',
        category: 'competition',
      }),
    });
    assert.equal(blockedSend.status, 403);
    const blockedJson = (await blockedSend.json()) as { code: string };
    assert.equal(blockedJson.code, 'APPROVAL_REQUIRED');
    assert.equal(upstreamMock.requests.length, 0);

    // 6. Same send WITH humanApproved + approvalReason -> 200
    const approvedSend = await fetch(`${apiBase}/api/agentboxd/inboxes/inb_default/send`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: ['s1@example.edu', 's2@example.edu'],
        subject: 'ECPC Contest Notice',
        text: 'Starts at 5 PM.',
        category: 'competition',
        humanApproved: true,
        approvalReason: 'Reviewed by lead coach',
      }),
    });
    assert.equal(approvedSend.status, 200);
    assert.equal(upstreamMock.requests.length, 1);

    // 7. Use Case A: Support draft
    const supportResp = await fetch(`${apiBase}/api/agentboxd/support/draft`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        subject: 'BFS Queue Help',
        studentMessage: 'Why do we mark nodes visited when pushing?',
        locale: 'en',
      }),
    });
    assert.equal(supportResp.status, 200);
    const supportJson = (await supportResp.json()) as { draftText: string; subject: string };
    assert.equal(supportJson.subject, 'Re: BFS Queue Help');
    assert.ok(supportJson.draftText.includes('Draft reply prepared'));

    // 8. Use Case B: Competition notify forces human approval
    const compResp = await fetch(`${apiBase}/api/agentboxd/competition/notify`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Weekly Round #12',
        summary: '3 Graph problems + editorial.',
        recipients: ['a@example.edu'],
        locale: 'en',
      }),
    });
    assert.equal(compResp.status, 200);
    const compJson = (await compResp.json()) as { requiresApproval: boolean };
    assert.equal(compJson.requiresApproval, true);

    // 9. Use Case C: Instructor progress report draft forces human approval
    const reportResp = await fetch(`${apiBase}/api/agentboxd/instructor/report-draft`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        studentName: 'Omar',
        solvedCount: 42,
        streak: 7,
        weakTopics: ['DP'],
        locale: 'en',
      }),
    });
    assert.equal(reportResp.status, 200);
    const reportJson = (await reportResp.json()) as { requiresApproval: boolean };
    assert.equal(reportJson.requiresApproval, true);

    // 10. Rate limit triggers 429 on 6th write call in same minute (we made 5 writes above)
    const rateLimitedResp = await fetch(`${apiBase}/api/agentboxd/support/draft`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer admin-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ studentMessage: 'Another question' }),
    });
    assert.equal(rateLimitedResp.status, 429);

    // 11. Webhook rejects bad signature -> 401
    const rawReceived = JSON.stringify({
      type: 'message.received',
      data: { message_id: 'msg_in_7', inbox_id: 'inb_default', thread_id: 'thr_7' },
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const badWh = await fetch(`${apiBase}/api/agentboxd/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Mailroom-Signature': '0'.repeat(64),
        'X-Mailroom-Timestamp': ts,
        'X-Mailroom-Delivery': 'deliv_0',
      },
      body: rawReceived,
    });
    assert.equal(badWh.status, 401);

    // 12. message.received when GET /v1/messages/msg_in_7 comes back withheld -> skipped, NOT forwarded, NOT marked handled
    const withheldWh = await fetch(`${apiBase}/api/agentboxd/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Mailroom-Signature': signMailroomBody(webhookSecret, ts, rawReceived),
        'X-Mailroom-Timestamp': ts,
        'X-Mailroom-Delivery': 'deliv_1',
      },
      body: rawReceived,
    });
    assert.equal(withheldWh.status, 200);
    const withheldJson = (await withheldWh.json()) as {
      ok: boolean;
      skipped: boolean;
      reason: string;
      forwarded: boolean;
    };
    assert.equal(withheldJson.ok, true);
    assert.equal(withheldJson.skipped, true);
    assert.equal(withheldJson.reason, 'withheld');
    assert.equal(withheldJson.forwarded, false);
    assert.equal(n8nMock.requests.length, 0);

    // 13. Duplicate X-Mailroom-Delivery is deduplicated immediately
    const dupDelivWh = await fetch(`${apiBase}/api/agentboxd/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Mailroom-Signature': signMailroomBody(webhookSecret, ts, rawReceived),
        'X-Mailroom-Timestamp': ts,
        'X-Mailroom-Delivery': 'deliv_1',
      },
      body: rawReceived,
    });
    assert.equal(dupDelivWh.status, 200);
    const dupDelivJson = (await dupDelivWh.json()) as { duplicate: boolean; forwarded: boolean };
    assert.equal(dupDelivJson.duplicate, true);
    assert.equal(dupDelivJson.forwarded, false);

    // 14. message.enriched arrives once screening finishes -> fetches message, processes, forwards to n8n ONCE
    messageIsWithheld = false;
    const rawEnriched = JSON.stringify({
      type: 'message.enriched',
      data: { message_id: 'msg_in_7', inbox_id: 'inb_default', thread_id: 'thr_7' },
    });
    const enrichedWh = await fetch(`${apiBase}/api/agentboxd/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Mailroom-Signature': signMailroomBody(webhookSecret, ts, rawEnriched),
        'X-Mailroom-Timestamp': ts,
        'X-Mailroom-Delivery': 'deliv_2',
      },
      body: rawEnriched,
    });
    assert.equal(enrichedWh.status, 200);
    const enrichedJson = (await enrichedWh.json()) as {
      ok: boolean;
      messageFetched: boolean;
      forwarded: boolean;
    };
    assert.equal(enrichedJson.ok, true);
    assert.equal(enrichedJson.messageFetched, true);
    assert.equal(enrichedJson.forwarded, true);
    assert.equal(n8nMock.requests.length, 1);
    assert.equal(n8nMock.requests[0].headers['x-n8n-secret'], 'n8n-secret-test');

    // 15. Subsequent message.released for SAME message_id (with NEW delivery id) -> handled once, skipped
    const rawReleased = JSON.stringify({
      type: 'message.released',
      data: { message_id: 'msg_in_7', inbox_id: 'inb_default', thread_id: 'thr_7' },
    });
    const releasedWh = await fetch(`${apiBase}/api/agentboxd/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Mailroom-Signature': signMailroomBody(webhookSecret, ts, rawReleased),
        'X-Mailroom-Timestamp': ts,
        'X-Mailroom-Delivery': 'deliv_3',
      },
      body: rawReleased,
    });
    assert.equal(releasedWh.status, 200);
    const releasedJson = (await releasedWh.json()) as {
      duplicate: boolean;
      messageAlreadyHandled: boolean;
      forwarded: boolean;
    };
    assert.equal(releasedJson.duplicate, true);
    assert.equal(releasedJson.messageAlreadyHandled, true);
    assert.equal(releasedJson.forwarded, false);
    assert.equal(n8nMock.requests.length, 1);

    // 16. Authenticated GET /api/agentboxd/messages/:id works for authorized admin
    const getMsgResp = await fetch(`${apiBase}/api/agentboxd/messages/msg_in_7`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    assert.equal(getMsgResp.status, 200);
    const getMsgJson = (await getMsgResp.json()) as { ok: boolean; withheld: boolean };
    assert.equal(getMsgJson.ok, true);
    assert.equal(getMsgJson.withheld, false);

    // Audit log check: never contains secrets
    const serializedAudit = JSON.stringify(auditEvents);
    assert.equal(serializedAudit.includes(apiKey), false);
    assert.equal(serializedAudit.includes(webhookSecret), false);
    assert.ok(auditEvents.length >= 4);

    // Ensure missing key raises structured AgentboxdError without leaking secrets
    const unconfigured = createAgentboxdService({
      configProvider: () => ({
        apiKey: '',
        baseUrl: 'https://api.agentboxd.com',
        webhookSecret: '',
        defaultInboxId: '',
      }),
    });
    await assert.rejects(
      () => unconfigured.listInboxes(),
      (err: unknown) => err instanceof AgentboxdError && err.code === 'missing_env',
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await upstreamMock.close();
    await n8nMock.close();
  }
});
