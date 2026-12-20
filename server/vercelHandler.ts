import express, { type Express, type Request, type Response } from 'express';

let cachedApiApp: Express | null = null;

export function normalizeVercelRequestUrl(rawUrl: string | undefined): string {
  const input = typeof rawUrl === 'string' && rawUrl.trim() ? rawUrl.trim() : '/api';

  try {
    const parsed = new URL(input, 'http://localhost');
    const vercelPath = parsed.searchParams.get('__vercel_path');

    if (vercelPath !== null) {
      parsed.searchParams.delete('__vercel_path');
      parsed.searchParams.delete('route');
      const cleaned = vercelPath
        .trim()
        .replace(/^\/+/, '')
        .replace(/^api(?:\/+|$)/, '');
      const targetPath = cleaned ? `/api/${cleaned}` : '/api';
      const qs = parsed.searchParams.toString();
      return qs ? `${targetPath}?${qs}` : targetPath;
    }

    if (parsed.pathname === '/api/handler' || parsed.pathname === '/api/index') {
      return `/api${parsed.search}`;
    }

    if (!parsed.pathname.startsWith('/api')) {
      const normalized = parsed.pathname.startsWith('/')
        ? `/api${parsed.pathname}`
        : `/api/${parsed.pathname}`;
      return `${normalized}${parsed.search}`;
    }

    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return input.startsWith('/api') ? input : `/api${input.startsWith('/') ? '' : '/'}${input}`;
  }
}

async function getApiApp(): Promise<Express> {
  if (cachedApiApp) return cachedApiApp;
  const { createApiApp } = await import('./app.js');
  cachedApiApp = createApiApp();
  return cachedApiApp;
}

const vercelApp = express();

vercelApp.use((req: Request, _res: Response, next) => {
  req.url = normalizeVercelRequestUrl(req.url);
  next();
});

vercelApp.get('/api/health', (_req: Request, res: Response) => {
  try {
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
  } catch (err) {
    console.error(
      '[api/health] unexpected error:',
      err instanceof Error ? err.name : 'UnknownError',
    );
    res.status(500).json({ ok: false, error: 'health_check_failed' });
  }
});

vercelApp.use(async (req: Request, res: Response, next) => {
  try {
    const app = await getApiApp();
    app(req, res, next);
  } catch (err) {
    console.error(
      '[api] initialization failed:',
      err instanceof Error ? `${err.name}: ${err.message}` : 'UnknownError',
    );
    if (!res.headersSent) {
      res.status(500).json({
        ok: false,
        error: 'api_init_failed',
      });
    }
  }
});

export default vercelApp;
