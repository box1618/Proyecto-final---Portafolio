import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { ServiceListingModel } from '../models/ServiceListing';
import { toServiceDto } from '../utils/serializers';
import { validateServiceListingInput } from '../utils/serviceListingValidation';
import { findStudioArtist } from '../utils/studioArtist';

/**
 * Filtro de servicios de un artista. Los servicios creados antes de que cada
 * servicio tuviera dueño (sin artistId) pertenecen al artista principal.
 */
function ownedBy(artistId: string, isStudioArtist: boolean) {
  return isStudioArtist
    ? { $or: [{ artistId }, { artistId: null }] }
    : { artistId };
}

async function studioArtistId(): Promise<string | null> {
  const studio = await findStudioArtist();
  return studio ? String(studio.id) : null;
}

/** Filtro de lo que puede editar la cuenta actual: el admin todo, el artista lo suyo. */
async function manageableFilter(res: Response) {
  if (res.locals.userRole === 'admin') return {};
  const userId = String(res.locals.userId);
  return ownedBy(userId, (await studioArtistId()) === userId);
}

export const listPublicServices = async (req: Request, res: Response) => {
  const artist = typeof req.query.artist === 'string' ? req.query.artist.trim() : undefined;
  if (artist !== undefined && !Types.ObjectId.isValid(artist)) {
    return res.status(400).json({ error: 'El artista indicado no es válido.' });
  }

  const studioId = await studioArtistId();
  const filter = artist ? { active: true, ...ownedBy(artist, artist === studioId) } : { active: true };
  const services = await ServiceListingModel.find(filter)
    .sort({ displayOrder: 1, title: 1 })
    .select('-__v')
    .lean();
  return res.status(200).json({
    services: services.map((service) => {
      const dto = toServiceDto(service);
      return { ...dto, artistId: dto.artistId ?? studioId };
    })
  });
};

export const getPublicService = async (req: Request, res: Response) => {
  const slug = typeof req.params.slug === 'string' ? req.params.slug.trim().toLowerCase() : '';
  const service = await ServiceListingModel.findOne({ slug, active: true }).select('-__v').lean();
  if (!service) return res.status(404).json({ error: 'No se encontró el servicio solicitado.' });
  return res.status(200).json({ service: toServiceDto(service) });
};

export const listManageableServices = async (_req: Request, res: Response) => {
  const services = await ServiceListingModel.find(await manageableFilter(res))
    .sort({ displayOrder: 1, title: 1 })
    .select('-__v')
    .lean();
  return res.status(200).json({ services: services.map(toServiceDto) });
};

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

export const updateService = async (req: Request, res: Response) => {
  const serviceId = req.params.id;
  if (typeof serviceId !== 'string' || !Types.ObjectId.isValid(serviceId)) {
    return res.status(400).json({ error: 'El identificador del servicio no es válido.' });
  }

  const validation = validateServiceListingInput(req.body, false);
  if ('error' in validation) return res.status(400).json({ error: validation.error });

  try {
    const filter = { _id: serviceId, ...(await manageableFilter(res)) };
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

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    error.code === 11000
  );
}
