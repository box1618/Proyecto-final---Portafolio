import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { getBcryptSaltRounds, getPasswordResetConfig } from '../conf/env';
import { UserModel } from '../models/User';
import { isValidEmail, isValidNewPassword, PASSWORD_REQUIREMENTS } from '../utils/authValidation';

const resetLifetime = 30 * 60 * 1000;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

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
  ).select('_id');

  res.status(202).json({ message: 'Si existe una cuenta con ese correo, recibirá un enlace de recuperación.' });
  if (user) {
    const link = new URL('pages/reset-password.html', config.frontendUrl);
    link.hash = new URLSearchParams({ token }).toString();
    try {
      const delivery = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: config.from,
          to: [email],
          subject: 'Restablece tu contraseña de Artfolio',
          text: `Abre este enlace para restablecer tu contraseña de Artfolio. Vence en 30 minutos y solo se puede usar una vez.\n\n${link.href}\n\nSi no solicitaste el cambio, ignora este correo.`
        }),
        signal: AbortSignal.timeout(5000)
      });
      if (!delivery.ok) throw new Error(`HTTP ${delivery.status}`);
    } catch {
      await UserModel.updateOne({ _id: user._id, passwordResetHash: resetHash }, {
        $unset: { passwordResetHash: 1, passwordResetExpiresAt: 1 }
      }).catch(() => {
        console.error('No se pudo invalidar el enlace de recuperación no enviado.');
      });
      console.error('No se pudo enviar un correo de recuperación.');
    }
  }

};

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
