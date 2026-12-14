import { createHmac, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { MediaImageModel } from '../models/MediaImage';
import { getJwtSecret } from '../conf/env';
import { HttpError } from './httpError';
import { MAX_IMAGE_BYTES } from './imageUpload';

// Límite de píxeles para evitar imágenes desmesuradas.
const MAX_IMAGE_PIXELS = 20_000_000;
// Formatos de imagen que se aceptan y vuelven a codificar.
const FORMATS = ['jpeg', 'png', 'webp', 'gif'] as const;
// Formato válido del identificador de una imagen guardada en MongoDB.
export const MEDIA_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// Valida la imagen con Sharp, elimina sus metadatos y la guarda en MongoDB.
export async function saveMongoImage(buffer: Buffer, visibility: 'public' | 'private') {
  let image: { data: Buffer; info: sharp.OutputInfo };
  try {
    const decoded = sharp(buffer, { animated: true, limitInputPixels: MAX_IMAGE_PIXELS, failOn: 'error' });
    const { format, width, pageHeight, height, pages = 1 } = await decoded.metadata();
    if (!FORMATS.some((supported) => format === supported) || !width || !height ||
        width * (pageHeight ?? height) * pages > MAX_IMAGE_PIXELS) {
      throw new Error('Formato o dimensiones no compatibles.');
    }
    // Volver a codificar verifica el contenido y descarta metadatos como la ubicación.
    if (pages === 1) decoded.autoOrient();
    image = await decoded.toBuffer({ resolveWithObject: true });
  } catch {
    throw new HttpError(400, 'Selecciona una imagen JPG, PNG, WebP o GIF válida, de hasta 20 megapíxeles.');
  }
  if (image.data.length > MAX_IMAGE_BYTES) {
    throw new HttpError(400, 'La imagen procesada pesa más de 5 MB. Redúcela y vuelve a intentarlo.');
  }
  const id = randomUUID();
  const format = FORMATS.find((supported) => image.info.format === supported);
  if (!format) throw new HttpError(400, 'La imagen no se pudo convertir a un formato compatible.');
  await MediaImageModel.create({ _id: id, data: image.data, format, visibility });
  return { id, format };
}

// Firma con HMAC el enlace de una imagen privada para que no pueda falsificarse.
export function privateMediaSignature(id: string, expires: number, download: boolean) {
  return createHmac('sha256', getJwtSecret())
    .update(`private-media:${id}:${expires}:${Number(download)}`)
    .digest();
}

// Genera el enlace firmado de una imagen privada con una vigencia de 15 minutos.
export function mongoPrivateUrl(id: string, download: boolean): string {
  const expires = Math.floor(Date.now() / 1000) + 15 * 60;
  const signature = privateMediaSignature(id, expires, download).toString('hex');
  return `/api/media/private/${id}?expires=${expires}&download=${Number(download)}&signature=${signature}`;
}
