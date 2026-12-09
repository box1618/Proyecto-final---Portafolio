import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import { getCloudinaryConfig } from '../conf/env';
import { UserModel } from '../models/User';
import { HttpError } from '../utils/httpError';
import { uploadProfileImage } from './profileAvatar.controller';
import { toPortfolioDto } from './user.controller';

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export const addPortfolioWork = async (req: Request, res: Response) => {
  const cloudinaryConfig = getCloudinaryConfig();
  const providedImageUrl = readText(req.body?.imageUrl);

  if (!req.file && !providedImageUrl) {
    return res.status(400).json({ error: 'Selecciona una imagen válida para la obra.' });
  }
  if (req.file && !cloudinaryConfig) {
    return res.status(503).json({
      error: 'La subida de obras requiere CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET.'
    });
  }

  const title = readText(req.body?.title);
  const category = readText(req.body?.category);
  const description = readText(req.body?.description);
  const year = readText(req.body?.year);
  const medium = readText(req.body?.medium);

  if (!title || title.length > 100) {
    return res.status(400).json({ error: 'El título de la obra debe tener entre 1 y 100 caracteres.' });
  }
  if (!category || category.length > 60) {
    return res.status(400).json({ error: 'La categoría debe tener entre 1 y 60 caracteres.' });
  }
  if (description.length > 500) {
    return res.status(400).json({ error: 'La descripción debe tener máximo 500 caracteres.' });
  }
  if (year.length > 20) {
    return res.status(400).json({ error: 'El año debe tener máximo 20 caracteres.' });
  }
  if (medium.length > 80) {
    return res.status(400).json({ error: 'La técnica debe tener máximo 80 caracteres.' });
  }
  if (providedImageUrl && providedImageUrl.length > 500) {
    return res.status(400).json({ error: 'La URL de la imagen es demasiado larga.' });
  }
  if (providedImageUrl && !(
    /^https?:\/\//i.test(providedImageUrl) && URL.canParse(providedImageUrl)
    || /^\/images\/(?:[\w.-]+\/)*[\w.-]+$/.test(providedImageUrl) && !/(?:^|\/)\.\.?(?:\/|$)/.test(providedImageUrl)
  )) {
    return res.status(400).json({ error: 'La URL de la imagen debe empezar por http(s):// o /images/.' });
  }

  let imageUrl = providedImageUrl;
  if (req.file && cloudinaryConfig) {
    cloudinary.config({
      cloud_name: cloudinaryConfig.cloudName,
      api_key: cloudinaryConfig.apiKey,
      api_secret: cloudinaryConfig.apiSecret
    });
    try {
      imageUrl = await uploadProfileImage(req.file.buffer, 'artfolio/portfolio', 'la obra');
    } catch {
      throw new HttpError(502, 'No se pudo subir la obra.');
    }
  }

  const work = { _id: new Types.ObjectId(), title, category, description, imageUrl, year, medium, createdAt: new Date() };
  const result = await UserModel.updateOne(
    { _id: res.locals.userId, role: { $in: ['artist', 'admin'] } },
    { $push: { portfolio: work } },
    { runValidators: true }
  );
  if (!result.matchedCount) return res.status(404).json({ error: 'No se encontró la cuenta.' });
  return res.status(201).json({ message: 'Obra agregada al portafolio.', work: toPortfolioDto(work) });
};

export const deletePortfolioWork = async (req: Request, res: Response) => {
  const workId = String(req.params.workId ?? '');
  if (!Types.ObjectId.isValid(workId)) {
    return res.status(404).json({ error: 'No se encontró la obra.' });
  }

  const result = await UserModel.updateOne(
    { _id: res.locals.userId, role: { $in: ['artist', 'admin'] } },
    { $pull: { portfolio: { _id: new Types.ObjectId(workId) } } }
  );
  if (!result.modifiedCount) {
    return res.status(404).json({ error: 'No se encontró la obra.' });
  }

  return res.status(200).json({ message: 'Obra eliminada del portafolio.', id: workId });
};
