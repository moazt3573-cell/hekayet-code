import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from './app.js';

const apiApp = createApiApp();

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

export default function handler(req: IncomingMessage, res: ServerResponse) {
  req.url = normalizeVercelRequestUrl(req.url);
  apiApp(req, res);
}
