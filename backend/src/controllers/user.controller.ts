import type { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import type { HydratedDocument } from 'mongoose';
import { getBcryptSaltRounds } from '../conf/env';
import { UserModel, type IPortfolioWork, type IUser } from '../models/User';
import { createAuthToken } from '../utils/auth.util';
import { isValidEmail, isValidNewPassword, parseAdultBirthDate, PASSWORD_REQUIREMENTS } from '../utils/authValidation';
import { findStudioArtist } from '../utils/studioArtist';

//esta funcion regresa solo los datos basicos del usuario que se pueden enviar al navegador
const publicUser = (user: { id: string; name: string; email: string; role: string }) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role
});

//esta funcion convierte una obra del portafolio al formato de la api (con id en vez de _id)
export function toPortfolioDto(work: IPortfolioWork) {
  return {
    id: String(work._id),
    title: work.title,
    category: work.category,
    description: work.description,
    imageUrl: work.imageUrl,
    year: work.year,
    medium: work.medium,
    createdAt: work.createdAt
  };
}

type PortfolioDto = ReturnType<typeof toPortfolioDto>;

//esta funcion arma el perfil completo, a los artistas les agrega banner, titulo y portafolio
const profileUser = (user: HydratedDocument<IUser>): {
  id: string;
  name: string;
  email: string;
  role: IUser['role'];
  handle?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  artistTitle?: string;
  bio?: string;
  responseTime?: string;
  portfolio?: PortfolioDto[];
} => {
  const profile = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    handle: user.handle,
    avatarUrl: user.avatarUrl,
    bio: user.bio
  };
  if (user.role === 'client') return profile;

  return {
    ...profile,
    bannerUrl: user.bannerUrl,
    artistTitle: user.artistTitle || 'Artista',
    responseTime: user.responseTime,
    portfolio: (user.portfolio ?? []).map(toPortfolioDto)
  };
};

//esta funcion quita el correo y los datos privados antes de mostrar un perfil a otros
function publicProfile(profile: ReturnType<typeof profileUser>, includePortfolio = true) {
  return {
    id: profile.id,
    name: profile.name,
    role: profile.role,
    ...(profile.role === 'client'
      ? {}
      : {
          handle: profile.handle,
          avatarUrl: profile.avatarUrl,
          bannerUrl: profile.bannerUrl,
          artistTitle: profile.artistTitle,
          bio: profile.bio,
          responseTime: profile.responseTime,
          ...(includePortfolio ? { portfolio: profile.portfolio ?? [] } : {})
        })
  };
}

//esta funcion regresa el perfil de la cuenta que inicio sesion
export const getMyProfile = async (_req: Request, res: Response) => {
  const user = await UserModel.findById(res.locals.userId);
  if (!user) return res.status(404).json({ error: 'No se encontró el perfil.' });
  return res.status(200).json({ user: profileUser(user) });
};

//esta funcion regresa el perfil del artista principal (la cuenta artista o admin mas antigua)
export const getStudioArtistProfile = async (_req: Request, res: Response) => {
  const user = res.locals.userRole === 'artist'
    ? await UserModel.findById(res.locals.userId)
    : await findStudioArtist();
  if (!user) {
    return res.status(503).json({ error: 'Todavía no existe una cuenta de artista o administrador.' });
  }
  return res.status(200).json({ user: publicProfile(profileUser(user)) });
};

//esta funcion lista a los artistas (y admins) para la pagina de inicio, sin su portafolio
export const listArtists = async (_req: Request, res: Response) => {
  const ownProfile = res.locals.userRole === 'artist' ? { _id: res.locals.userId } : {};
  const users = await UserModel.find({ role: { $in: ['artist', 'admin'] }, ...ownProfile })
    .select('-portfolio').sort({ role: -1, createdAt: 1, _id: 1 });
  return res.status(200).json({ artists: users.map((user) => publicProfile(profileUser(user), false)) });
};

//esta funcion regresa el perfil publico de cualquier usuario por su id
export const getPublicProfile = async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(req.params.id);
    if (!user || (res.locals.userRole === 'artist' && user.id !== res.locals.userId)) {
      return res.status(404).json({ error: 'No se encontró el perfil.' });
    }
    const profile = profileUser(user);
    return res.status(200).json({
      user: publicProfile(profile)
    });
  } catch (error) {
    if (isCastError(error)) {
      return res.status(404).json({ error: 'No se encontró el perfil.' });
    }
    throw error;
  }
};

//esta funcion valida y guarda los cambios del perfil propio
export const updateMyProfile = async (req: Request, res: Response) => {
  const data = req.body as Record<string, unknown> | undefined;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return res.status(400).json({ error: 'Los datos del perfil no son válidos.' });
  }

  const name = typeof data.name === 'string' ? data.name.trim() : undefined;
  const handle = typeof data.handle === 'string' ? data.handle.trim().replace(/^@/, '') : undefined;
  const artistTitle = typeof data.artistTitle === 'string' ? data.artistTitle.trim() : undefined;
  const bio = typeof data.bio === 'string' ? data.bio.trim() : undefined;
  const responseTime = typeof data.responseTime === 'string' ? data.responseTime.trim() : undefined;
  const role = res.locals.userRole as IUser['role'];

  if (role === 'client' && (artistTitle !== undefined || responseTime !== undefined)) {
    return res.status(403).json({ error: 'Los campos profesionales solo están disponibles para artistas.' });
  }

  if (name !== undefined && (!name || name.length > 50)) {
    return res.status(400).json({ error: 'El nombre debe tener entre 1 y 50 caracteres.' });
  }
  if (handle !== undefined && (!/^[a-zA-Z0-9._-]{1,30}$/.test(handle))) {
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

  const user = await UserModel.findById(res.locals.userId);
  if (!user) return res.status(404).json({ error: 'No se encontró el perfil.' });

  if (name !== undefined) user.name = name;
  if (handle !== undefined) user.handle = handle;
  if (artistTitle !== undefined) user.artistTitle = artistTitle;
  if (bio !== undefined) user.bio = bio;
  if (responseTime !== undefined) user.responseTime = responseTime;
  await user.save();

  return res.status(200).json({ message: 'Perfil actualizado.', user: profileUser(user) });
};

//esta funcion registra una cuenta de cliente o artista (nunca admin) y regresa un token para entrar
export const registerUser = async (req: Request, res: Response) => {
  const body: unknown = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Los datos de registro no son válidos.' });
  }

  const data = body as Record<string, unknown>;
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const password = typeof data.password === 'string' ? data.password : '';
  const repeatPassword = typeof data.repeatPassword === 'string' ? data.repeatPassword : '';
  const birthDate = parseAdultBirthDate(data.birthDate);
  //tipo de cuenta elegido en el registro, nunca se acepta 'admin' ni el campo 'role'
  const accountType = data.accountType === undefined ? 'client' : data.accountType;

  if (!name || name.length > 50) {
    return res.status(400).json({ error: 'El nombre es obligatorio y debe tener máximo 50 caracteres.' });
  }
  if (accountType !== 'client' && accountType !== 'artist') {
    return res.status(400).json({ error: 'Elige si quieres una cuenta de cliente o de artista.' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
  }
  if (!isValidNewPassword(password)) {
    return res.status(400).json({ error: PASSWORD_REQUIREMENTS });
  }
  if (password !== repeatPassword) {
    return res.status(400).json({ error: 'Las contraseñas no coinciden.' });
  }
  if (!birthDate) {
    return res.status(400).json({ error: 'Debes indicar una fecha válida y ser mayor de 18 años.' });
  }

  try {
    const existingUser = await UserModel.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ error: 'El correo electrónico ya está registrado.' });
    }

    const passwordHash = await bcrypt.hash(password, getBcryptSaltRounds());
    const user = await UserModel.create({
      name,
      email,
      passwordHash,
      birthDate,
      role: accountType,
      //el nombre de usuario sirve de @handle inicial para el perfil público del artista
      ...(accountType === 'artist' ? { handle: toHandle(name) } : {})
    });

    return res.status(201).json({
      message: 'Usuario registrado exitosamente.',
      user: publicUser(user),
      token: createAuthToken(user.id)
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({ error: 'El correo electrónico ya está registrado.' });
    }
    throw error;
  }
};

//esta funcion revisa el correo y la contraseña y regresa el token de sesion
export const loginUser = async (req: Request, res: Response) => {
  const body: unknown = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Los datos de inicio de sesión no son válidos.' });
  }

  const data = body as Record<string, unknown>;
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const password = typeof data.password === 'string' ? data.password : '';
  if (!isValidEmail(email) || !password || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ error: 'Ingresa un correo y contraseña válidos.' });
  }

  const user = await UserModel.findOne({ email }).select('+passwordHash +sessionVersion');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
  }

  return res.status(200).json({
    message: 'Inicio de sesión exitoso.',
    user: publicUser(user),
    token: createAuthToken(user.id, user.sessionVersion)
  });
};

//esta funcion convierte el nombre en un @usuario valido (letras, numeros, punto, guion y guion bajo)
function toHandle(name: string): string | undefined {
  const handle = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^@/, '')
    .replace(/\s+/g, '.')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 30)
    .toLowerCase();
  return handle || undefined;
}

//esta funcion revisa si mongodb marco un correo repetido (error 11000)
function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    error.code === 11000
  );
}

//esta funcion revisa si el id que llego no tiene formato valido de mongodb
function isCastError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'name' in error && error.name === 'CastError');
}
