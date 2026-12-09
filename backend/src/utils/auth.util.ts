import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../conf/env';

export function createAuthToken(userId: string, sessionVersion = 0): string {
  return jwt.sign({ sessionVersion }, getJwtSecret(), { subject: userId, expiresIn: '7d' });
}

export function verifyAuthSession(token: string): { userId: string; sessionVersion: number } | null {
  let secret: string;
  try {
    secret = getJwtSecret();
  } catch {
    // A missing or invalid secret must never validate a token.
    return null;
  }

  try {
    const payload = jwt.verify(token, secret);
    if (typeof payload === 'string' || !payload.sub) return null;
    const sessionVersion = payload.sessionVersion ?? 0;
    if (!Number.isSafeInteger(sessionVersion) || sessionVersion < 0) return null;
    return { userId: payload.sub, sessionVersion };
  } catch {
    return null;
  }
}

export function verifyAuthToken(token: string): string | null {
  return verifyAuthSession(token)?.userId ?? null;
}
