import type { Request, Response } from 'express';
import { UserModel } from '../models/User';
import { HttpError } from '../utils/httpError';
import { uploadPublicImage } from '../utils/publicMedia';

//esta funcion sube una imagen de perfil (foto o banner) y guarda su direccion en el usuario
async function updateProfileImage(
  req: Request,
  res: Response,
  field: 'avatarUrl' | 'bannerUrl',
  folder: string,
  label: string
) {
  if (!req.file) {
    return res.status(400).json({ error: `Selecciona una imagen válida para ${label}.` });
  }

  try {
    const imageUrl = await uploadPublicImage(req.file.buffer, folder);
    const user = await UserModel.findByIdAndUpdate(
      res.locals.userId,
      { $set: { [field]: imageUrl } },
      { returnDocument: 'after', runValidators: true }
    ).select('_id avatarUrl bannerUrl');
    if (!user) return res.status(404).json({ error: 'No se encontró la cuenta.' });
    const savedImageUrl = field === 'avatarUrl' ? user.avatarUrl : user.bannerUrl;
    return res.status(200).json({ message: `Se actualizó ${label}.`, [field]: savedImageUrl });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, `No se pudo subir o guardar ${label}.`);
  }
}

//esta funcion actualiza la foto de perfil del usuario
export const updateMyAvatar = (req: Request, res: Response) =>
  updateProfileImage(req, res, 'avatarUrl', 'artfolio/avatars', 'la foto de perfil');

//esta funcion actualiza el banner del perfil del artista
export const updateMyBanner = (req: Request, res: Response) =>
  updateProfileImage(req, res, 'bannerUrl', 'artfolio/banners', 'el banner');
