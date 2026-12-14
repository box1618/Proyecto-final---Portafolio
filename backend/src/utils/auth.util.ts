import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../conf/env';

// Crea el token JWT de la sesión con una vigencia de siete días.
export function createAuthToken(userId: string, sessionVersion = 0): string {
  return jwt.sign({ sessionVersion }, getJwtSecret(), { subject: userId, expiresIn: '7d' });
}

// Valida el token y devuelve el id del usuario y la versión de sesión, o null si no es válido.
export function verifyAuthSession(token: string): { userId: string; sessionVersion: number } | null {
  let secret: string;
  try {
    secret = getJwtSecret();
  } catch {
    // Si falta el secreto o no es válido, ningún token se acepta.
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

// Devuelve únicamente el id del usuario contenido en el token.
export function verifyAuthToken(token: string): string | null {
  return verifyAuthSession(token)?.userId ?? null;
}
