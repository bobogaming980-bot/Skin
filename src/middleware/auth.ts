import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const DEFAULT_OWNER_EMAIL = 'bobogaming980@gmail.com';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getConfiguredOwnerEmails(): string[] {
  const raw = (process.env['OWNER_EMAIL'] || '').trim();
  if (raw) {
    const validEmails = raw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => EMAIL_PATTERN.test(item));
    if (validEmails.length > 0) {
      return validEmails;
    }
  }
  return [DEFAULT_OWNER_EMAIL];
}

export function isOwnerEmail(email: string | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return getConfiguredOwnerEmails().includes(normalized);
}

function isLikelyJwt(token: string): boolean {
  const parts = token.split('.');
  return parts.length === 3 && parts.every((part) => part.length > 0);
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || !isLikelyJwt(token)) {
    next();
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
  } catch {
    // Ignore expired or invalid optional token and continue as guest
  }
  next();
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب Google أولاً.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || !isLikelyJwt(token)) {
    res.status(401).json({
      error: 'انتهت جلسة الدخول السابقة. يرجى تحديث الصفحة وتسجيل الدخول بحساب Google.',
    });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch {
    res.status(401).json({
      error: 'انتهت جلسة الدخول أو الرمز غير صالح. يرجى إعادة تسجيل الدخول بحساب Google.',
    });
  }
}

export async function requireOwner(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAuth(req, res, () => {
    if (!isOwnerEmail(req.user?.email)) {
      res.status(403).json({
        error: 'رفع الفيديوهات وإدارة المحتوى متاح لمالك المنصة فقط.',
      });
      return;
    }
    next();
  });
}
