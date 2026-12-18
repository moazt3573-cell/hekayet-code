import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __authModuleDir = path.dirname(fileURLToPath(import.meta.url));

export interface VerifiedAuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

export interface AuthenticatedRequest extends Request {
  authUser?: VerifiedAuthUser;
}

export type FirebaseTokenVerifier = (idToken: string) => Promise<DecodedIdToken>;

export interface FirebaseAuthMiddlewareOptions {
  verifier?: FirebaseTokenVerifier;
  requireEmailVerified?: boolean;
}

const ADMIN_APP_NAME = 'hekayet-id-token-verifier';

function normalizeProjectId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'remixed-project-id') return undefined;
  return trimmed;
}

function readProjectIdFromConfigFile(configPath: string): string | undefined {
  try {
    if (!fs.existsSync(configPath)) return undefined;
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      projectId?: string;
    };
    return normalizeProjectId(parsed.projectId);
  } catch {
    return undefined;
  }
}

export function resolveFirebaseProjectId(
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  // Match src/lib/firebase.ts precedence so ID tokens minted by the browser
  // are verified against the exact same Firebase Auth project.
  const viteProjectId = normalizeProjectId(env.VITE_FIREBASE_PROJECT_ID);
  if (viteProjectId) return viteProjectId;

  const cwdProjectId = readProjectIdFromConfigFile(
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  );
  if (cwdProjectId) return cwdProjectId;

  const moduleRelativeProjectId = readProjectIdFromConfigFile(
    path.resolve(__authModuleDir, '../firebase-applet-config.json'),
  );
  if (moduleRelativeProjectId) return moduleRelativeProjectId;

  return (
    normalizeProjectId(env.FIREBASE_PROJECT_ID) ||
    normalizeProjectId(env.GOOGLE_CLOUD_PROJECT)
  );
}

function ensureFirebaseAdminApp() {
  const existing = getApps().find((app) => app.name === ADMIN_APP_NAME);
  if (existing) {
    return existing;
  }
  const projectId = resolveFirebaseProjectId();
  return projectId
    ? initializeApp({ projectId }, ADMIN_APP_NAME)
    : initializeApp(undefined, ADMIN_APP_NAME);
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const app = ensureFirebaseAdminApp();
  return getAuth(app).verifyIdToken(idToken);
}

export function extractBearerToken(req: Request): string | null {
  const raw = req.headers.authorization;
  if (typeof raw !== 'string') return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function createFirebaseAuthMiddleware(
  options: FirebaseAuthMiddlewareOptions = {},
) {
  const verify = options.verifier ?? verifyFirebaseIdToken;
  const requireEmailVerified = options.requireEmailVerified ?? true;

  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        available: false,
        code: 'AUTH_REQUIRED',
        error: 'Sign in required. Please sign in to use this feature.',
        errorAr: 'يرجى تسجيل الدخول لاستخدام هذه الميزة.',
        errorEn: 'Sign in required. Please sign in to use this feature.',
      });
      return;
    }

    try {
      const decoded = await verify(token);
      if (!decoded || typeof decoded.uid !== 'string' || !decoded.uid) {
        res.status(401).json({
          available: false,
          code: 'AUTH_REQUIRED',
          error: 'Invalid sign-in session. Please sign in again.',
          errorAr: 'جلسة الدخول غير صالحة. يرجى تسجيل الدخول مرة أخرى.',
          errorEn: 'Invalid sign-in session. Please sign in again.',
        });
        return;
      }

      const emailVerified = Boolean(decoded.email_verified);
      if (requireEmailVerified && !emailVerified) {
        res.status(403).json({
          available: false,
          code: 'EMAIL_NOT_VERIFIED',
          error: 'Please verify your email address before using this feature.',
          errorAr: 'يرجى تأكيد بريدك الإلكتروني أولاً لاستخدام هذه الميزة.',
          errorEn: 'Please verify your email address before using this feature.',
        });
        return;
      }

      req.authUser = {
        uid: decoded.uid,
        email: typeof decoded.email === 'string' ? decoded.email : null,
        emailVerified,
      };
      next();
    } catch (err) {
      const errCode = (err as { code?: string })?.code;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn('[auth] verifyIdToken failed:', errCode || 'unknown', errMsg);
      res.status(401).json({
        available: false,
        code: 'AUTH_REQUIRED',
        error: 'Your session expired or is invalid. Please sign in again.',
        errorAr: 'انتهت جلسة الدخول أو غير صالحة. يرجى تسجيل الدخول مجدداً.',
        errorEn: 'Your session expired or is invalid. Please sign in again.',
      });
    }
  };
}
