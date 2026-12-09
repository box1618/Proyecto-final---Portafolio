import type { Request, Response } from 'express';
import { v2 as cloudinary } from 'cloudinary';
import { getCloudinaryConfig } from '../conf/env';
import { HttpError } from '../utils/httpError';
import { discardPrivateImage, uploadPrivateImage } from '../utils/privateCommissionMedia';
import { referenceReceipt } from '../utils/referenceImages';

function uploadImage(buffer: Buffer, folder: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image' },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        if (!result?.secure_url) {
          reject(new Error('Cloudinary no devolvió una URL segura para la imagen.'));
          return;
        }
        resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });
}

/** Crea un controlador que sube las imágenes recibidas (campo `images`) a una carpeta de Cloudinary. */
function uploadImagesTo(folder: string) {
  return async (req: Request, res: Response) => {
    const cloudinaryConfig = getCloudinaryConfig();
    if (!cloudinaryConfig) {
      return res.status(503).json({
        error: 'La subida de imágenes requiere CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET.'
      });
    }

    cloudinary.config({
      cloud_name: cloudinaryConfig.cloudName,
      api_key: cloudinaryConfig.apiKey,
      api_secret: cloudinaryConfig.apiSecret
    });

    const files = req.files;
    if (!Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ error: 'Selecciona al menos una imagen.' });
    }

    try {
      const images = await Promise.all(files.map((file) => uploadImage(file.buffer, folder)));
      return res.status(201).json({ images });
    } catch {
      throw new HttpError(502, 'No se pudieron subir las imágenes a Cloudinary.');
    }
  };
}

export const uploadServiceImages = uploadImagesTo('artfolio/services');

/** Imágenes de referencia que el cliente adjunta a su solicitud. */
export const uploadReferenceImages = async (req: Request, res: Response) => {
  if (!getCloudinaryConfig()) {
    return res.status(503).json({ error: 'Las imágenes de referencia requieren configurar Cloudinary.' });
  }
  const files = req.files;
  if (!Array.isArray(files) || !files.length) {
    return res.status(400).json({ error: 'Selecciona al menos una imagen.' });
  }

  const results = await Promise.allSettled(
    files.map((file) => uploadPrivateImage(file.buffer, 'references', res.locals.userId))
  );
  const images = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
  if (images.length !== files.length) {
    await Promise.all(images.map(discardPrivateImage));
    throw new HttpError(502, 'No se pudieron subir las imágenes de referencia.');
  }
  return res.status(201).json({ images: images.map(referenceReceipt) });
};
