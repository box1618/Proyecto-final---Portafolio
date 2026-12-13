import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { getCloudinaryConfig, getMediaStorage } from '../conf/env';
import { HttpError } from './httpError';
import { MediaImageModel } from '../models/MediaImage';
import { mongoPrivateUrl, saveMongoImage } from './mongoMedia';

type Collection = 'references' | 'deliveries';

//esta funcion configura cloudinary para las imagenes privadas de las comisiones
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

//esta funcion guarda una imagen privada (referencia o entrega) en mongodb o en cloudinary
export async function uploadPrivateImage(buffer: Buffer, collection: Collection, owner: string): Promise<string> {
  if (getMediaStorage() === 'mongo') {
    const { id, format } = await saveMongoImage(buffer, 'private');
    return `mongo/artfolio/${collection}/${owner}/${id}.${format}`;
  }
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

//esta funcion separa el identificador de la imagen y su formato
function splitAsset(asset: string) {
  const separator = asset.lastIndexOf('.');
  return { publicId: asset.slice(0, separator), format: asset.slice(separator + 1) };
}

//esta funcion arma el enlace temporal para ver o descargar una imagen privada
export function privateImageUrl(asset: string, attachment = false): string {
  if (asset.startsWith('mongo/')) return mongoPrivateUrl(mongoAssetId(asset), attachment);
  configureCommissionMedia();
  const { publicId, format } = splitAsset(asset);
  return cloudinary.utils.private_download_url(publicId, format, {
    type: 'authenticated',
    expires_at: Math.floor(Date.now() / 1000) + 15 * 60,
    attachment
  });
}

//esta funcion revisa si se puede generar el enlace de una imagen privada
export function canResolvePrivateImage(asset: string): boolean {
  return asset.startsWith('mongo/') || Boolean(getCloudinaryConfig());
}

//esta funcion saca el id de mongodb de una imagen privada
function mongoAssetId(asset: string): string {
  return splitAsset(asset).publicId.split('/').at(-1) ?? '';
}

//esta funcion borra una imagen privada que ya no se usa
export async function discardPrivateImage(asset: string): Promise<void> {
  try {
    if (asset.startsWith('mongo/')) {
      await MediaImageModel.deleteOne({ _id: mongoAssetId(asset), visibility: 'private' });
      return;
    }
    configureCommissionMedia();
    const { publicId } = splitAsset(asset);
    await cloudinary.uploader.destroy(publicId, { type: 'authenticated', resource_type: 'image', invalidate: true });
  } catch {
    console.error('No se pudo limpiar una imagen privada.');
  }
}
