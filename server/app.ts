import express, { type Express, type Request, type Response } from 'express';
import type { GoogleGenAI } from '@google/genai';
import { SERVER_ICPC_HIDDEN_TESTS } from './icpcHiddenTests.js';
import { createSerpApiService, type SerpApiService } from './serpApiService.js';
import { createResearchService, type ResearchService } from './researchService.js';
import { createSearchRouter, type SearchRouterOptions } from './searchRoutes.js';
import { createFeedbackRouter, type FeedbackServiceOptions } from './feedbackService.js';
import {
  createAgentboxdRouter,
  type AgentboxdRequest,
  type AgentboxdRouterOptions,
} from './agentboxdRoutes.js';
import type { FirebaseTokenVerifier } from './firebaseAuth.js';

interface AskSirajBody {
  question?: string;
  lessonTitle?: string;
  concepts?: string[];
  language?: string;
  code?: string;
  locale?: 'ar' | 'en';
}

interface RemoteTestCase {
  input?: string;
  stdin?: string;
  expectedOutput?: string;
  expectedStdout?: string;
  expectedContains?: string;
}

interface RemoteRunBody {
  language?: 'cpp' | 'java' | 'csharp';
  code?: string;
  stdin?: string;
  tests?: RemoteTestCase[];
}

export interface CreateApiAppOptions {
  serpApiService?: SerpApiService;
  researchService?: ResearchService;
  searchOptions?: Partial<SearchRouterOptions>;
  feedbackOptions?: FeedbackServiceOptions;
  agentboxdOptions?: AgentboxdRouterOptions;
  tokenVerifier?: FirebaseTokenVerifier;
}

async function getGeminiClient(): Promise<GoogleGenAI | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  try {
    const { GoogleGenAI: GenAIClient } = await import('@google/genai');
    return new GenAIClient({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  } catch (err) {
    console.error(
      '[gemini] client init failed:',
      err instanceof Error ? err.name : 'UnknownError',
    );
    return null;
  }
}

async function runJudge0Submission(
  baseUrl: string,
  apiKey: string | undefined,
  languageId: number,
  sourceCode: string,
  stdin: string,
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['X-Auth-Token'] = apiKey;
    headers['X-RapidAPI-Key'] = apiKey;
  }

  const resp = await fetch(`${baseUrl}/submissions?base64_encoded=false&wait=true`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      language_id: languageId,
      source_code: sourceCode,
      stdin,
    }),
  });

  if (!resp.ok) {
    throw new Error(`Judge0 upstream returned ${resp.status}`);
  }

  return (await resp.json()) as {
    stdout?: string | null;
    stderr?: string | null;
    compile_output?: string | null;
    message?: string | null;
    status?: { id?: number; description?: string };
  };
}

export function createApiApp(options: CreateApiAppOptions = {}): Express {
  const app = express();
  app.use((req, _res, next) => {
    if (req.body !== undefined && !('_body' in req)) {
      if (typeof req.body === 'string') {
        (req as AgentboxdRequest).rawBody = Buffer.from(req.body, 'utf8');
        const trimmed = req.body.trim();
        if (trimmed) {
          try {
            req.body = JSON.parse(trimmed);
          } catch {
            // keep raw body
          }
        } else {
          req.body = {};
        }
      } else if (Buffer.isBuffer(req.body)) {
        (req as AgentboxdRequest).rawBody = Buffer.from(req.body);
        const trimmed = req.body.toString('utf8').trim();
        if (trimmed) {
          try {
            req.body = JSON.parse(trimmed);
          } catch {
            // keep buffer body
          }
        } else {
          req.body = {};
        }
      }
      (req as Request & { _body?: boolean })._body = true;
    }
    next();
  });
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        if (buf && buf.length > 0) {
          (req as AgentboxdRequest).rawBody = Buffer.from(buf);
        }
      },
    }),
  );

  const serpApiService = options.serpApiService ?? createSerpApiService();
  const researchService =
    options.researchService ?? createResearchService({ serpApiService });

  app.use(
    createSearchRouter({
      serpApiService,
      researchService,
      tokenVerifier: options.tokenVerifier,
      ...options.searchOptions,
    }),
  );

  app.use(
    createFeedbackRouter({
      tokenVerifier: options.tokenVerifier,
      ...options.feedbackOptions,
    }),
  );

  app.use(
    createAgentboxdRouter({
      tokenVerifier: options.tokenVerifier,
      ...options.agentboxdOptions,
    }),
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const serpapiKey = process.env.SERPAPI_KEY?.trim();
    const n8nUrl = process.env.N8N_WEBHOOK_URL?.trim();
    const n8nSecret = process.env.N8N_SECRET?.trim();
    const agentboxdKey = process.env.AGENTBOXD_API_KEY?.trim();
    const fbProject =
      process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
      process.env.FIREBASE_PROJECT_ID?.trim() ||
      process.env.GOOGLE_CLOUD_PROJECT?.trim();

    res.json({
      ok: true,
      services: {
        gemini: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
        serpapi: Boolean(serpapiKey),
        n8nFeedback: Boolean(
          n8nUrl &&
            n8nSecret &&
            n8nUrl !== 'YOUR_N8N_WEBHOOK_URL' &&
            n8nSecret !== 'YOUR_N8N_SECRET',
        ),
        firebaseProject: Boolean(fbProject && fbProject !== 'remixed-project-id'),
        agentboxd: Boolean(agentboxdKey),
      },
    });
  });

  // Contextual Ask Siraj Tutor (strictly scoped to current lesson & code)
  app.post('/api/ask-siraj', async (req: Request, res: Response) => {
    const body = (req.body || {}) as AskSirajBody;
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    const locale = body.locale === 'en' ? 'en' : 'ar';

    if (!question) {
      res.status(400).json({
        error: locale === 'en' ? 'Question is required.' : 'يرجى كتابة سؤالك أولاً.',
      });
      return;
    }

    const ai = await getGeminiClient();
    if (!ai) {
      res.status(200).json({
        available: false,
        reply:
          locale === 'en'
            ? 'Ask Siraj AI tutor requires GEMINI_API_KEY in server environment secrets.'
            : 'ميزة «اسأل الأستاذ سراج» غير مفعّلة بعد — يلزم ضبط GEMINI_API_KEY في إعدادات الخادم.',
      });
      return;
    }

    const lessonTitle = String(body.lessonTitle || 'Coding Lesson').slice(0, 160);
    const language = String(body.language || 'python').slice(0, 32);
    const concepts = Array.isArray(body.concepts)
      ? body.concepts.slice(0, 12).map(String).join(', ')
      : '';
    const studentCode = typeof body.code === 'string' ? body.code.slice(0, 4000) : '';

    const systemInstruction =
      locale === 'en'
        ? `You are "Prof. Siraj" (الأستاذ سراج), a warm, witty senior software engineer mentoring a university student in Hekayet Code.
Rules:
1. Stay STRICTLY on the active lesson topic ("${lessonTitle}", language: ${language}, concepts: ${concepts || 'fundamentals'}) and the student's current code snippet.
2. If the student asks an off-topic question unrelated to this lesson or coding, politely decline and guide them back to the lesson.
3. Give clear, concise guidance (3-6 sentences max) and prefer teaching with a small hint before spoiling full solutions.
4. Keep technical keywords in English.`
        : `أنت «الأستاذ سراج» — مبرمج خبير وصبور ودمه خفيف في منصة «حكاية كود» لطلاب الجامعات التكنولوجية.
القواعد الصارمة:
1. التزم تماماً بموضوع الدرس الحالي فقط ("${lessonTitle}"، اللغة: ${language}، المفاهيم: ${concepts || 'أساسيات البرمجة'}) وبكود الطالب المرفق.
2. إذا سأل الطالب عن موضوع خارج الدرس أو خارج البرمجة، اعتذر بلطف وأعده لسؤال يخص الدرس الحالي.
3. تكلم بالعامية المصرية المهذبة والخفيفة مع إبقاء المصطلحات البرمجية بالإنجليزية.
4. اجعل ردك مختصراً ومفيداً (3 إلى 6 جمل) وركّز على الفهم والتلميح قبل إعطاء الحل الكامل.`;

    const promptText = `Lesson: ${lessonTitle}
Language: ${language}
Concepts: ${concepts || 'N/A'}

Student's current code:
\`\`\`${language}
${studentCode || '(empty)'}
\`\`\`

Student question:
${question.slice(0, 600)}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: {
          systemInstruction,
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({
          error:
            locale === 'en'
              ? 'Prof. Siraj did not return a reply. Please try again.'
              : 'لم يصل رد من الأستاذ سراج. حاول مرة أخرى.',
        });
        return;
      }

      res.json({ available: true, reply });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isQuota = msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429');
      res.status(isQuota ? 429 : 502).json({
        error: isQuota
          ? locale === 'en'
            ? 'AI rate limit reached temporarily. Please wait a moment.'
            : 'تم الوصول للحد المؤقت للطلبات. انتظر قليلاً وحاول مجدداً.'
          : locale === 'en'
            ? 'Could not reach Ask Siraj AI service right now.'
            : 'تعذر الاتصال بخدمة الأستاذ سراج الذكية حالياً.',
      });
    }
  });

  // Optional Remote Execution Proxy (Judge0) for C++ and Java
  app.post('/api/remote-run', async (req: Request, res: Response) => {
    const body = (req.body || {}) as RemoteRunBody;
    const judgeUrl = process.env.JUDGE0_API_URL?.trim().replace(/\/$/, '');
    const judgeKey = process.env.JUDGE0_API_KEY?.trim();

    if (!judgeUrl) {
      res.status(200).json({
        available: false,
        comingSoon: true,
        message: 'التنفيذ لـ C++ و Java و C# هيتفعل قريباً في الخطة المدفوعة',
      });
      return;
    }

    const code = typeof body.code === 'string' ? body.code : '';
    const langId =
      body.language === 'java' ? 62 : body.language === 'csharp' ? 51 : 54;
    const tests = Array.isArray(body.tests) ? body.tests : [];

    try {
      if (tests.length === 0) {
        const result = await runJudge0Submission(
          judgeUrl,
          judgeKey,
          langId,
          code,
          typeof body.stdin === 'string' ? body.stdin : '',
        );
        const stderr = (result.compile_output || result.stderr || result.message || '').trim();
        const ok = (result.status?.id ?? 0) === 3 && !stderr;
        res.json({
          available: true,
          ok,
          passed: ok,
          stdout: (result.stdout || '').trimEnd(),
          stderr,
        });
        return;
      }

      let lastStdout = '';
      let lastStderr = '';
      for (const t of tests) {
        const stdin = t.stdin ?? t.input ?? '';
        const result = await runJudge0Submission(judgeUrl, judgeKey, langId, code, stdin);
        const stdout = (result.stdout || '').replace(/\r\n/g, '\n').trim();
        const stderr = (result.compile_output || result.stderr || result.message || '').trim();
        lastStdout = stdout;
        lastStderr = stderr;

        if (stderr || (result.status?.id ?? 0) !== 3) {
          res.json({ available: true, ok: false, passed: false, stdout, stderr });
          return;
        }
        const expectedOut = t.expectedOutput ?? t.expectedStdout;
        if (expectedOut !== undefined) {
          const exp = expectedOut.replace(/\r\n/g, '\n').trim();
          if (stdout !== exp) {
            res.json({ available: true, ok: true, passed: false, stdout, stderr: '' });
            return;
          }
        }
        if (t.expectedContains && !stdout.includes(t.expectedContains)) {
          res.json({ available: true, ok: true, passed: false, stdout, stderr: '' });
          return;
        }
      }

      res.json({
        available: true,
        ok: true,
        passed: true,
        stdout: lastStdout,
        stderr: lastStderr,
      });
    } catch {
      res.status(502).json({
        available: false,
        comingSoon: true,
        message: 'تعذر الاتصال بخادم Judge0 للتشغيل السحابي حالياً.',
      });
    }
  });

  // ICPC Academy Remote Judge Status & Server-Only Hidden Test Evaluator
  app.get('/api/icpc/judge-status', (_req: Request, res: Response) => {
    const configured = Boolean(process.env.JUDGE0_API_URL?.trim());
    res.json({
      available: configured,
      comingSoon: !configured,
      languages: {
        cpp: configured,
        java: configured,
        pythonSampleLocal: true,
        pythonServerJudge: configured,
      },
    });
  });

  app.post('/api/icpc/judge', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      problemId?: string;
      language?: 'cpp' | 'java' | 'python';
      code?: string;
      samples?: Array<{ stdin?: string; expectedStdout?: string }>;
      locale?: 'ar' | 'en';
    };
    const locale = body.locale === 'en' ? 'en' : 'ar';
    const problemId = typeof body.problemId === 'string' ? body.problemId.trim() : '';
    const language = body.language === 'java' || body.language === 'python' ? body.language : 'cpp';
    const code = typeof body.code === 'string' ? body.code : '';

    if (!problemId || !code.trim()) {
      res.status(400).json({
        available: false,
        verdict: 'CE',
        message:
          locale === 'en'
            ? 'Problem ID and non-empty source code are required.'
            : 'يرجى تحديد المسألة وكتابة الكود أولاً.',
      });
      return;
    }

    const judgeUrl = process.env.JUDGE0_API_URL?.trim().replace(/\/$/, '');
    const judgeKey = process.env.JUDGE0_API_KEY?.trim();

    if (!judgeUrl) {
      res.status(200).json({
        available: false,
        comingSoon: true,
        message:
          locale === 'en'
            ? 'Server-side official judging for C++/Java and timed contests is coming soon (Judge0 unconfigured).'
            : 'التحكيم السحابي لـ C++ و Java والمسابقات الرسمية سيتوفر قريباً (خادم Judge0 غير مربوط بعد).',
      });
      return;
    }

    const hidden = SERVER_ICPC_HIDDEN_TESTS[problemId] || [];
    const clientSamples = Array.isArray(body.samples)
      ? body.samples
          .slice(0, 6)
          .map((s) => ({
            stdin: String(s.stdin ?? ''),
            expectedStdout: String(s.expectedStdout ?? ''),
          }))
      : [];
    const allCases = [...clientSamples, ...hidden];
    if (allCases.length === 0) {
      res.status(404).json({
        available: true,
        verdict: 'RE',
        message:
          locale === 'en'
            ? 'No test suite registered for this problem.'
            : 'لا توجد حالات اختبار مسجلة لهذه المسألة.',
      });
      return;
    }

    const langId = language === 'java' ? 62 : language === 'python' ? 71 : 54;
    let passedCount = 0;

    try {
      for (let i = 0; i < allCases.length; i++) {
        const tc = allCases[i];
        const result = await runJudge0Submission(judgeUrl, judgeKey, langId, code, tc.stdin);
        const statusId = result.status?.id ?? 0;

        if (statusId === 6 || (result.compile_output && result.compile_output.trim().length > 0)) {
          res.json({
            available: true,
            verdict: 'CE',
            passedTests: passedCount,
            totalTests: allCases.length,
            detail: (result.compile_output || 'Compilation Error').slice(0, 1200),
          });
          return;
        }
        if (statusId === 5) {
          res.json({
            available: true,
            verdict: 'TLE',
            passedTests: passedCount,
            totalTests: allCases.length,
            detail:
              locale === 'en'
                ? `Time Limit Exceeded on test #${i + 1}`
                : `تجاوز الحد الزمني (TLE) في الاختبار #${i + 1}`,
          });
          return;
        }
        if (statusId !== 3) {
          res.json({
            available: true,
            verdict: 'RE',
            passedTests: passedCount,
            totalTests: allCases.length,
            detail: (
              result.stderr ||
              result.status?.description ||
              `Runtime Error on test #${i + 1}`
            ).slice(0, 800),
          });
          return;
        }

        const actual = (result.stdout || '').replace(/\r\n/g, '\n').trim();
        const expected = tc.expectedStdout.replace(/\r\n/g, '\n').trim();
        if (actual !== expected) {
          res.json({
            available: true,
            verdict: 'WA',
            passedTests: passedCount,
            totalTests: allCases.length,
            detail:
              locale === 'en'
                ? `Wrong Answer on test #${i + 1}`
                : `إجابة خاطئة (WA) في الاختبار #${i + 1}`,
          });
          return;
        }
        passedCount += 1;
      }

      res.json({
        available: true,
        verdict: 'AC',
        passedTests: passedCount,
        totalTests: allCases.length,
        detail:
          locale === 'en'
            ? `Accepted! Passed all ${allCases.length} tests.`
            : `مقبول (AC)! اجتاز جميع الاختبارات (${allCases.length}/${allCases.length}).`,
      });
    } catch {
      res.status(502).json({
        available: false,
        comingSoon: true,
        message:
          locale === 'en'
            ? 'Remote Judge0 endpoint unreachable right now — coming soon.'
            : 'تعذر الوصول إلى خادم Judge0 حالياً — قريباً.',
      });
    }
  });

  return app;
}
