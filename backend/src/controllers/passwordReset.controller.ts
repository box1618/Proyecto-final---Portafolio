import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { getBcryptSaltRounds, getPasswordResetConfig } from '../conf/env';
import { UserModel } from '../models/User';
import { isValidEmail, isValidNewPassword, PASSWORD_REQUIREMENTS } from '../utils/authValidation';
import { sendPasswordResetMail } from '../utils/passwordResetMail';

const resetLifetime = 30 * 60 * 1000;
//esta funcion saca el hash sha256 del token para no guardarlo en texto plano
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

//esta funcion genera el enlace para recuperar la contraseña y lo manda por correo
export const requestPasswordReset = async (req: Request, res: Response) => {
  const config = getPasswordResetConfig();
  if (!config) return res.status(503).json({ error: 'La recuperación por correo no está configurada.' });
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(email)) return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });

  const token = randomBytes(32).toString('hex');
  const resetHash = hashToken(token);
  const user = await UserModel.findOneAndUpdate(
    { email },
    { $set: { passwordResetHash: resetHash, passwordResetExpiresAt: new Date(Date.now() + resetLifetime) } }
  ).select('_id +passwordResetHash +passwordResetExpiresAt');

  res.status(202).json({ message: 'Si existe una cuenta con ese correo, recibirá un enlace de recuperación.' });
  if (!user) return;

  const link = new URL('pages/reset-password.html', config.frontendUrl);
  link.hash = new URLSearchParams({ token }).toString();
  try {
    await sendPasswordResetMail(config, email, link);
  } catch {
    //si el reenvío falla, el usuario aún puede usar un enlace anterior vigente
    const previous = user.passwordResetHash && user.passwordResetExpiresAt && user.passwordResetExpiresAt > new Date()
      ? { $set: { passwordResetHash: user.passwordResetHash, passwordResetExpiresAt: user.passwordResetExpiresAt } }
      : { $unset: { passwordResetHash: 1, passwordResetExpiresAt: 1 } };
    await UserModel.updateOne({ _id: user._id, passwordResetHash: resetHash }, previous).catch(() => {
      console.error('No se pudo restaurar el estado de recuperación.');
    });
    console.error(`No se pudo enviar un correo de recuperación por ${config.provider}.`);
  }
};

//esta funcion cambia la contraseña con el enlace del correo y cierra las sesiones viejas
export const resetPassword = async (req: Request, res: Response) => {
  const { token, password } = req.body ?? {};
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    return res.status(400).json({ error: 'El enlace de recuperación no es válido o ya expiró.' });
  }
  if (typeof password !== 'string' || !isValidNewPassword(password)) {
    return res.status(400).json({ error: PASSWORD_REQUIREMENTS });
  }

  const passwordResetHash = hashToken(token);
  const account = await UserModel.exists({ passwordResetHash, passwordResetExpiresAt: { $gt: new Date() } });
  if (!account) return res.status(400).json({ error: 'El enlace de recuperación no es válido o ya expiró.' });

  const passwordHash = await bcrypt.hash(password, getBcryptSaltRounds());
  const updated = await UserModel.updateOne(
    { _id: account._id, passwordResetHash, passwordResetExpiresAt: { $gt: new Date() } },
    {
      $set: { passwordHash },
      $inc: { sessionVersion: 1 },
      $unset: { passwordResetHash: 1, passwordResetExpiresAt: 1 }
    }
  );
  if (!updated.modifiedCount) {
    return res.status(400).json({ error: 'El enlace de recuperación no es válido o ya expiró.' });
  }
  return res.status(200).json({ message: 'Contraseña actualizada. Inicia sesión con tu nueva contraseña.' });
};
