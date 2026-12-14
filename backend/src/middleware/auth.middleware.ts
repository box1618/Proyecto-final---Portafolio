import type { RequestHandler } from 'express';
import { UserModel } from '../models/User';
import { Types } from 'mongoose';
import { verifyAuthSession } from '../utils/auth.util';

// Valida el token y guarda el id y el rol del usuario para el resto de la ruta.
export const requireAuth: RequestHandler = async (req, res, next) => {
  // Extrae el token Bearer de la cabecera Authorization.
  const authorization = req.get('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const session = token ? verifyAuthSession(token) : null;

  if (!session || !Types.ObjectId.isValid(session.userId)) {
    res.status(401).json({ error: 'Debes iniciar sesión para realizar esta acción.' });
    return;
  }

  // Comprueba que la cuenta siga existiendo y que la sesión no haya sido revocada.
  const user = await UserModel.findById(session.userId).select('_id role +sessionVersion');
  if (!user || (user.sessionVersion ?? 0) !== session.sessionVersion) {
    res.status(401).json({ error: 'La sesión ya no es válida. Inicia sesión nuevamente.' });
    return;
  }

  // Comparte la identidad validada con el resto de la ruta.
  res.locals.userId = user.id;
  // Comparte el rol validado con el resto de la ruta.
  res.locals.userRole = user.role;
  next();
};

// Permite el acceso sin sesión, pero valida el token si viene incluido.
export const optionalAuth: RequestHandler = (req, res, next) => {
  res.vary('Authorization').set('Cache-Control', 'private, no-store');
  if (req.get('authorization') === undefined) return next();
  return requireAuth(req, res, next);
};

// Restringe el acceso a los roles indicados y responde 403 al resto.
export function requireRole(...roles: Array<'client' | 'artist' | 'admin'>): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(res.locals.userRole)) {
      res.status(403).json({ error: 'No tienes permiso para realizar esta acción.' });
      return;
    }
    next();
  };
}
