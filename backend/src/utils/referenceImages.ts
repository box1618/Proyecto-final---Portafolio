import { createHmac, timingSafeEqual } from 'node:crypto';
import { getJwtSecret } from '../conf/env';
import { canResolvePrivateImage, privateImageUrl } from './privateCommissionMedia';

export const MAX_REFERENCE_IMAGES = 10;
export const REFERENCE_IMAGE_FOLDER = 'artfolio/references';

/** Estados en los que el artista ya aceptó la comisión y puede descargar las referencias. */
const UNLOCKED_STATUSES = ['accepted', 'in_progress', 'delivered', 'completed'];

function referenceSignature(asset: string) {
  return createHmac('sha256', getJwtSecret()).update(`commission-reference:${asset}`).digest();
}

export function referenceReceipt(asset: string): string {
  return `${asset}:${referenceSignature(asset).toString('hex')}`;
}

/**
 * Una referencia nueva debe ser un identificador privado emitido para el cliente.
 */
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

/**
 * El cliente siempre ve sus referencias. El artista (o admin) solo recibe las
 * URLs cuando la comisión ya fue aceptada; antes solo ve cuántas hay.
 */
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
