import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { ServiceListingModel } from '../models/ServiceListing';
import { toServiceDto } from '../utils/serializers';
import { validateServiceListingInput } from '../utils/serviceListingValidation';
import { UserModel } from '../models/User';

// Define qué servicios puede editar la cuenta: el administrador todos y el artista solo los suyos.
function manageableFilter(res: Response) {
  if (res.locals.userRole === 'admin') return {};
  return { artistId: res.locals.userId };
}

// Filtro de cuentas que pueden ser propietarias de un servicio.
const eligibleArtists = { role: { $in: ['artist', 'admin'] as const } };

// Lista los servicios activos del catálogo, con filtro opcional por artista.
export const listPublicServices = async (req: Request, res: Response) => {
  const artist = typeof req.query.artist === 'string' ? req.query.artist.trim() : undefined;
  if (artist !== undefined && !Types.ObjectId.isValid(artist)) {
    return res.status(400).json({ error: 'El artista indicado no es válido.' });
  }

  const viewerId = res.locals.userRole === 'artist' ? res.locals.userId as string : undefined;
  if (viewerId && artist && !new Types.ObjectId(artist).equals(viewerId)) {
    return res.status(200).json({ services: [] });
  }
  const owner = viewerId ?? artist;
  const artists = await UserModel.distinct('_id', {
    ...eligibleArtists,
    ...(owner ? { _id: owner } : {})
  });
  const services = await ServiceListingModel.find({ active: true, artistId: { $in: artists } })
    .sort({ displayOrder: 1, title: 1 })
    .select('-__v')
    .lean();
  return res.status(200).json({
    services: services.map(toServiceDto)
  });
};

// Busca un servicio por su slug para la página de detalle.
export const getPublicService = async (req: Request, res: Response) => {
  const slug = typeof req.params.slug === 'string' ? req.params.slug.trim().toLowerCase() : '';
  const ownServices = res.locals.userRole === 'artist' ? { artistId: res.locals.userId } : {};
  const service = await ServiceListingModel.findOne({ slug, active: true, ...ownServices }).select('-__v').lean();
  if (!service?.artistId || !await UserModel.exists({ _id: service.artistId, ...eligibleArtists })) {
    return res.status(404).json({ error: 'No se encontró el servicio solicitado.' });
  }
  return res.status(200).json({ service: toServiceDto(service) });
};

// Lista los servicios editables del artista, incluidos los inactivos.
export const listManageableServices = async (_req: Request, res: Response) => {
  const services = await ServiceListingModel.find(manageableFilter(res))
    .sort({ displayOrder: 1, title: 1 })
    .select('-__v')
    .lean();
  return res.status(200).json({ services: services.map(toServiceDto) });
};

// Crea un servicio nuevo a nombre del artista que lo publica.
export const createService = async (req: Request, res: Response) => {
  const validation = validateServiceListingInput(req.body, true);
  if ('error' in validation) return res.status(400).json({ error: validation.error });

  try {
    const service = await ServiceListingModel.create({ ...validation.value, artistId: res.locals.userId });
    return res.status(201).json({ message: 'Servicio creado.', service: toServiceDto(service.toObject()) });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({ error: 'Ya existe un servicio con ese identificador.' });
    }
    throw error;
  }
};

// Actualiza un servicio solo si pertenece al artista o si la cuenta es administradora.
export const updateService = async (req: Request, res: Response) => {
  const serviceId = req.params.id;
  if (typeof serviceId !== 'string' || !Types.ObjectId.isValid(serviceId)) {
    return res.status(400).json({ error: 'El identificador del servicio no es válido.' });
  }

  const validation = validateServiceListingInput(req.body, false);
  if ('error' in validation) return res.status(400).json({ error: validation.error });

  try {
    const filter = { _id: serviceId, ...manageableFilter(res) };
    const service = await ServiceListingModel.findOneAndUpdate(filter, validation.value, {
      returnDocument: 'after',
      runValidators: true
    }).select('-__v');
    if (!service) return res.status(404).json({ error: 'No se encontró el servicio.' });
    return res.status(200).json({ message: 'Servicio actualizado.', service: toServiceDto(service.toObject()) });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({ error: 'Ya existe un servicio con ese identificador.' });
    }
    throw error;
  }
};

// Comprueba si MongoDB detectó un valor duplicado (error 11000).
function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    error.code === 11000
  );
}
