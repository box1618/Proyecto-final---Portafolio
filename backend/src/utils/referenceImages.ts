import { createHmac, timingSafeEqual } from 'node:crypto';
import { getJwtSecret } from '../conf/env';
import { canResolvePrivateImage, privateImageUrl } from './privateCommissionMedia';

// Límite de imágenes de referencia por solicitud.
export const MAX_REFERENCE_IMAGES = 10;
// Carpeta de Cloudinary donde se guardan las referencias.
export const REFERENCE_IMAGE_FOLDER = 'artfolio/references';

// Estados en los que el artista ya aceptó la comisión y puede descargar las referencias.
const UNLOCKED_STATUSES = ['accepted', 'in_progress', 'delivered', 'completed'];

// Firma con HMAC una imagen de referencia.
function referenceSignature(asset: string) {
  return createHmac('sha256', getJwtSecret()).update(`commission-reference:${asset}`).digest();
}

// Genera el recibo firmado que recibe el cliente al subir una referencia.
export function referenceReceipt(asset: string): string {
  return `${asset}:${referenceSignature(asset).toString('hex')}`;
}

// Valida los recibos de referencia: máximo 10, firmados y pertenecientes al mismo cliente.
export function parseReferenceImages(value: unknown, clientId: string): { value: string[] } | { error: string } {
  if (value === undefined || value === null) return { value: [] };
  if (!Array.isArray(value)) return { error: 'Las imágenes de referencia no son válidas.' };
  if (value.length > MAX_REFERENCE_IMAGES) {
    return { error: `Puedes adjuntar máximo ${MAX_REFERENCE_IMAGES} imágenes de referencia.` };
  }
  if (value.length === 0) return { value: [] };

  const prefix = `${REFERENCE_IMAGE_FOLDER}/${clientId}/`;
  const assets = new Set<string>();
  for (const receipt of value) {
    const error = 'Las imágenes de referencia no son válidas.';
    if (typeof receipt !== 'string' || receipt.length > 250) return { error };
    const [asset, signature, extra] = receipt.split(':');
    const ownedAsset = asset.replace(/^mongo\//, '');
    if (extra !== undefined || !ownedAsset.startsWith(prefix) ||
        !/^[a-f0-9-]{36}\.(?:jpe?g|png|webp|gif)$/i.test(ownedAsset.slice(prefix.length)) ||
        !signature || !/^[a-f0-9]{64}$/.test(signature) ||
        !timingSafeEqual(Buffer.from(signature, 'hex'), referenceSignature(asset))) {
      return { error };
    }
    assets.add(asset);
  }
  return { value: [...assets] };
}

// Decide si se muestran las referencias: el cliente siempre las ve
// y el artista solo cuando aceptó la comisión; antes únicamente ve cuántas son.
export function withReferenceAccess<T extends { status: string; referenceImages?: string[] }>(
  commission: T,
  role: string
) {
  const images = commission.referenceImages ?? [];
  const unlocked = role === 'client' || UNLOCKED_STATUSES.includes(commission.status);
  const visible = unlocked ? images.filter((asset) => asset.startsWith('https://') || canResolvePrivateImage(asset)) : [];
  return {
    ...commission,
    referenceImages: visible.map((asset) => asset.startsWith('https://') ? asset : privateImageUrl(asset)),
    ...(visible.some((asset) => !asset.startsWith('https://')) ? {
      referenceDownloads: visible.map((asset) => asset.startsWith('https://')
        ? asset.replace('/image/upload/', '/image/upload/fl_attachment/')
        : privateImageUrl(asset, true))
    } : {}),
    referenceImageCount: images.length,
    referencesLocked: !unlocked
  };
}
