import { getCloudinaryConfig } from '../conf/env';

export const MAX_REFERENCE_IMAGES = 10;
export const REFERENCE_IMAGE_FOLDER = 'artfolio/references';

/** Estados en los que el artista ya aceptó la comisión y puede descargar las referencias. */
const UNLOCKED_STATUSES = ['accepted', 'in_progress', 'completed'];

/**
 * Valida las URLs de referencia que envía el cliente al crear la comisión.
 * Solo se aceptan imágenes subidas antes a la carpeta de referencias de
 * nuestra cuenta de Cloudinary (POST /api/commissions/references).
 */
export function parseReferenceImages(value: unknown): { value: string[] } | { error: string } {
  if (value === undefined || value === null) return { value: [] };
  if (!Array.isArray(value)) return { error: 'Las imágenes de referencia no son válidas.' };
  if (value.length > MAX_REFERENCE_IMAGES) {
    return { error: `Puedes adjuntar máximo ${MAX_REFERENCE_IMAGES} imágenes de referencia.` };
  }
  if (value.length === 0) return { value: [] };

  const cloudName = getCloudinaryConfig()?.cloudName;
  const prefix = cloudName ? `https://res.cloudinary.com/${cloudName}/image/upload/` : null;
  const valid = value.every((url) =>
    typeof url === 'string' &&
    url.length <= 500 &&
    prefix !== null &&
    url.startsWith(prefix) &&
    url.includes(`/${REFERENCE_IMAGE_FOLDER}/`)
  );
  if (!valid) return { error: 'Las imágenes de referencia no son válidas.' };
  return { value: [...new Set(value as string[])] };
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
  return {
    ...commission,
    referenceImages: unlocked ? images : [],
    referenceImageCount: images.length,
    referencesLocked: !unlocked
  };
}
