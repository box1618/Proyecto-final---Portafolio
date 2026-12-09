import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { getCloudinaryConfig } from '../conf/env';
import { HttpError } from './httpError';

type Collection = 'references' | 'deliveries';

export function configureCommissionMedia() {
  const config = getCloudinaryConfig();
  if (!config) throw new HttpError(503, 'Las imágenes de comisiones requieren configurar Cloudinary.');
  cloudinary.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret
  });
  return config;
}

export function uploadPrivateImage(buffer: Buffer, collection: Collection, owner: string): Promise<string> {
  configureCommissionMedia();
  const publicId = `artfolio/${collection}/${owner}/${randomUUID()}`;
  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: 'image',
        type: 'authenticated',
        overwrite: false,
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif']
      },
      (error, result) => {
        if (error || !result?.format || result.type !== 'authenticated' || result.public_id !== publicId) {
          reject(error || new Error('Cloudinary no confirmó la imagen autenticada.'));
          return;
        }
        resolve(`${publicId}.${result.format}`);
      }
    ).end(buffer);
  });
}

function splitAsset(asset: string) {
  const separator = asset.lastIndexOf('.');
  return { publicId: asset.slice(0, separator), format: asset.slice(separator + 1) };
}

export function privateImageUrl(asset: string, attachment = false): string {
  configureCommissionMedia();
  const { publicId, format } = splitAsset(asset);
  return cloudinary.utils.private_download_url(publicId, format, {
    type: 'authenticated',
    expires_at: Math.floor(Date.now() / 1000) + 15 * 60,
    attachment
  });
}

export async function discardPrivateImage(asset: string): Promise<void> {
  try {
    const { publicId } = splitAsset(asset);
    await cloudinary.uploader.destroy(publicId, { type: 'authenticated', resource_type: 'image', invalidate: true });
  } catch {
    console.error('No se pudo limpiar una imagen privada de Cloudinary.');
  }
}
