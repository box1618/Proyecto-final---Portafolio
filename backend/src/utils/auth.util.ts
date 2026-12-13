import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../conf/env';

//esta funcion crea el token jwt de la sesion, dura 7 dias
export function createAuthToken(userId: string, sessionVersion = 0): string {
  return jwt.sign({ sessionVersion }, getJwtSecret(), { subject: userId, expiresIn: '7d' });
}

//esta funcion revisa el token y regresa el id del usuario y su version de sesion, o null si no sirve
export function verifyAuthSession(token: string): { userId: string; sessionVersion: number } | null {
  let secret: string;
  try {
    secret = getJwtSecret();
  } catch {
    //si falta el secreto o no es valido nunca se acepta ningun token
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

//esta funcion regresa solo el id del usuario del token
export function verifyAuthToken(token: string): string | null {
  return verifyAuthSession(token)?.userId ?? null;
}
