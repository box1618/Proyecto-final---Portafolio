import type { Request, Response } from 'express';
import { ProfileUserDto } from '../dtos/users/ProfileUserDto';
import { UserModel } from '../models';

// Perfil de usuario. El registro y el login viven en AuthController.
export class UserController {
  public async getMyProfile(_req: Request, res: Response) {
    try {
      const user = await UserModel.findById(res.locals.userId);
      if (!user) return res.status(404).json({ error: 'No se encontró el perfil.' });
      return res.status(200).json({ user: ProfileUserDto.createPrivate(user) });
    } catch (error) {
      console.error('Error al obtener el perfil:', error);
      return res.status(500).json({ error: 'No se pudo obtener el perfil.' });
    }
  }

  public async getPublicProfile(req: Request, res: Response) {
    try {
      const user = await UserModel.findById(req.params.id);
      if (!user) return res.status(404).json({ error: 'No se encontró el perfil.' });
      return res.status(200).json({ user: ProfileUserDto.createPublic(user) });
    } catch (error) {
      if (error && typeof error === 'object' && 'name' in error && error.name === 'CastError') {
        return res.status(404).json({ error: 'No se encontró el perfil.' });
      }
      console.error('Error al obtener el perfil público:', error);
      return res.status(500).json({ error: 'No se pudo obtener el perfil.' });
    }
  }

  public async updateMyProfile(req: Request, res: Response) {
    const data = req.body as Record<string, unknown> | undefined;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({ error: 'Los datos del perfil no son válidos.' });
    }

    const name = typeof data.name === 'string' ? data.name.trim() : undefined;
    const handle = typeof data.handle === 'string' ? data.handle.trim().replace(/^@/, '') : undefined;
    const artistTitle = typeof data.artistTitle === 'string' ? data.artistTitle.trim() : undefined;
    const bio = typeof data.bio === 'string' ? data.bio.trim() : undefined;
    const responseTime = typeof data.responseTime === 'string' ? data.responseTime.trim() : undefined;

    if (name !== undefined && (!name || name.length > 50)) {
      return res.status(400).json({ error: 'El nombre debe tener entre 1 y 50 caracteres.' });
    }
    if (handle !== undefined && !/^[a-zA-Z0-9._-]{1,30}$/.test(handle)) {
      return res.status(400).json({ error: 'El usuario solo puede contener letras, números, puntos, guiones y guion bajo.' });
    }
    if (artistTitle !== undefined && artistTitle.length > 80) {
      return res.status(400).json({ error: 'El título debe tener máximo 80 caracteres.' });
    }
    if (bio !== undefined && bio.length > 300) {
      return res.status(400).json({ error: 'La biografía debe tener máximo 300 caracteres.' });
    }
    if (responseTime !== undefined && responseTime.length > 100) {
      return res.status(400).json({ error: 'El tiempo de respuesta debe tener máximo 100 caracteres.' });
    }

    try {
      const user = await UserModel.findById(res.locals.userId);
      if (!user) return res.status(404).json({ error: 'No se encontró el perfil.' });

      if (name !== undefined) user.name = name;
      if (handle !== undefined) user.handle = handle;
      if (artistTitle !== undefined) user.artistTitle = artistTitle;
      if (bio !== undefined) user.bio = bio;
      if (responseTime !== undefined) user.responseTime = responseTime;
      await user.save();

      return res.status(200).json({ message: 'Perfil actualizado.', user: ProfileUserDto.createPrivate(user) });
    } catch (error) {
      console.error('Error al actualizar el perfil:', error);
      return res.status(500).json({ error: 'No se pudo actualizar el perfil.' });
    }
  }
}
