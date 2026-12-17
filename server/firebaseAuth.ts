import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';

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

function resolveFirebaseProjectId(): string | undefined {
  const envId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    process.env.GOOGLE_CLOUD_PROJECT?.trim();
  if (envId) return envId;

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        projectId?: string;
      };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        return parsed.projectId.trim();
      }
    }
  } catch {
    // Ignore optional config file parse errors
  }
  return undefined;
}

function ensureFirebaseAdminApp() {
  if (getApps().length > 0) {
    return getApp();
  }
  const projectId = resolveFirebaseProjectId();
  return projectId ? initializeApp({ projectId }) : initializeApp();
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
    } catch {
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
