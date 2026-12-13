import type { Request, Response } from 'express';
import { HttpError } from '../utils/httpError';
import { discardPrivateImage, uploadPrivateImage } from '../utils/privateCommissionMedia';
import { referenceReceipt } from '../utils/referenceImages';
import { discardPublicImage, uploadPublicImage } from '../utils/publicMedia';

//esta funcion sube varias imagenes una por una y si alguna falla borra las que ya se subieron
function uploadImageBatch(
  store: (buffer: Buffer, owner: string) => Promise<string>,
  discard: (image: string) => Promise<void>,
  serialize: (image: string) => string
) {
  return async (req: Request, res: Response) => {
    const files = req.files;
    if (!Array.isArray(files) || !files.length) {
      return res.status(400).json({ error: 'Selecciona al menos una imagen.' });
    }

    const images: string[] = [];
    try {
      //procesar una imagen a la vez evita decodificar todo el lote en memoria
      for (const file of files) images.push(await store(file.buffer, res.locals.userId));
    } catch (error) {
      await Promise.all(images.map(discard));
      if (error instanceof HttpError) throw error;
      throw new HttpError(502, 'No se pudieron guardar las imágenes.');
    }
    return res.status(201).json({ images: images.map(serialize) });
  };
}

export const uploadServiceImages = uploadImageBatch(
  (buffer) => uploadPublicImage(buffer, 'artfolio/services'),
  discardPublicImage,
  (image) => image
);

export const uploadReferenceImages = uploadImageBatch(
  (buffer, clientId) => uploadPrivateImage(buffer, 'references', clientId),
  discardPrivateImage,
  referenceReceipt
);
