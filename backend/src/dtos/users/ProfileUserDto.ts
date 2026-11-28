import type { HydratedDocument } from 'mongoose';
import type { IUser } from '../../models/User';

const DEFAULTS = {
  handle: 'artfoliostudio',
  artistTitle: 'Artista digital / concept artist',
  bio: 'Diseño mundos, personajes y escenas para historias que merecen ser recordadas.',
  responseTime: 'Respondo mensajes en 1-2 días hábiles'
};

export class ProfileUserDto {
  private constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly role: string,
    public readonly handle: string,
    public readonly artistTitle: string,
    public readonly bio: string,
    public readonly responseTime: string,
    public readonly email?: string
  ) {}

  // Perfil público: sin correo
  public static createPublic(user: HydratedDocument<IUser>): ProfileUserDto {
    return new ProfileUserDto(
      user.id,
      user.name,
      user.role,
      user.handle || DEFAULTS.handle,
      user.artistTitle || DEFAULTS.artistTitle,
      user.bio || DEFAULTS.bio,
      user.responseTime || DEFAULTS.responseTime
    );
  }

  // Perfil propio: incluye el correo
  public static createPrivate(user: HydratedDocument<IUser>): ProfileUserDto {
    const p = ProfileUserDto.createPublic(user);
    return new ProfileUserDto(p.id, p.name, p.role, p.handle, p.artistTitle, p.bio, p.responseTime, user.email);
  }
}
