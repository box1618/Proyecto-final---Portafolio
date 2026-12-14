import type { RequestHandler } from 'express';
import { UserModel } from '../models/User';
import { Types } from 'mongoose';
import { verifyAuthSession } from '../utils/auth.util';

//esta funcion revisa que el token sea valido y guarda el id y el rol del usuario para la ruta
export const requireAuth: RequestHandler = async (req, res, next) => {
  const authorization = req.get('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const session = token ? verifyAuthSession(token) : null;

  if (!session || !Types.ObjectId.isValid(session.userId)) {
    res.status(401).json({ error: 'Debes iniciar sesión para realizar esta acción.' });
    return;
  }

  const user = await UserModel.findById(session.userId).select('_id role +sessionVersion');
  if (!user || (user.sessionVersion ?? 0) !== session.sessionVersion) {
    res.status(401).json({ error: 'La sesión ya no es válida. Inicia sesión nuevamente.' });
    return;
  }

  res.locals.userId = user.id;
  res.locals.userRole = user.role;
  next();
};

//esta funcion deja pasar sin sesion, pero si llega un token lo revisa igual que requireAuth
export const optionalAuth: RequestHandler = (req, res, next) => {
  res.vary('Authorization').set('Cache-Control', 'private, no-store');
  if (req.get('authorization') === undefined) return next();
  return requireAuth(req, res, next);
};

//esta funcion solo deja pasar a los roles indicados, a los demas les responde 403
export function requireRole(...roles: Array<'client' | 'artist' | 'admin'>): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(res.locals.userRole)) {
      res.status(403).json({ error: 'No tienes permiso para realizar esta acción.' });
      return;
    }
    next();
  };
}
