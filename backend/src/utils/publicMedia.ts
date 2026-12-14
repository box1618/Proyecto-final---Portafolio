import { v2 as cloudinary } from 'cloudinary';
import { getCloudinaryConfig, getMediaStorage } from '../conf/env';
import { HttpError } from './httpError';
import { MediaImageModel } from '../models/MediaImage';
import { MEDIA_ID, saveMongoImage } from './mongoMedia';

//esta funcion guarda una imagen publica (perfil, servicio o portafolio) en mongodb o en cloudinary
export async function uploadPublicImage(buffer: Buffer, folder: string): Promise<string> {
  if (getMediaStorage() === 'mongo') {
    const asset = await saveMongoImage(buffer, 'public');
    return `/api/media/public/${asset.id}`;
  }

  const config = getCloudinaryConfig();
  if (!config) throw new HttpError(503, 'Configura Cloudinary o usa el almacenamiento de MongoDB.');
  cloudinary.config({ cloud_name: config.cloudName, api_key: config.apiKey, api_secret: config.apiSecret });
  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image', allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'] },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(error || new Error('Cloudinary no devolvió una URL segura.'));
          return;
        }
        resolve(result.secure_url);
      }
    ).end(buffer);
  });
}

//esta funcion borra una imagen publica guardada en mongodb
export async function discardPublicImage(url: string): Promise<void> {
  const prefix = '/api/media/public/';
  if (!url.startsWith(prefix) || !MEDIA_ID.test(url.slice(prefix.length))) return;
  try {
    await MediaImageModel.deleteOne({ _id: url.slice(prefix.length), visibility: 'public' });
  } catch {
    console.error('No se pudo limpiar una imagen pública.');
  }
}
