import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../conf/env';

export function createAuthToken(userId: string): string {
  return jwt.sign({}, getJwtSecret(), { subject: userId, expiresIn: '7d' });
}

export function verifyAuthToken(token: string): string | null {
  let secret: string;
  try {
    secret = getJwtSecret();
  } catch {
    // A missing or invalid secret must never validate a token.
    return null;
  }

  try {
    const payload = jwt.verify(token, secret);
    return typeof payload === 'string' ? null : payload.sub || null;
  } catch {
    return null;
  }
}
