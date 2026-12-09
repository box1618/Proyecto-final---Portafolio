import { UserModel } from '../models/User';

/**
 * Devuelve la cuenta dueña del estudio: la cuenta `artist` o `admin` más antigua.
 *
 * Sustituye a la antigua variable ARTIST_USER_ID: el rol guardado en MongoDB
 * ya identifica al artista, así que no hace falta copiar su _id al .env.
 * Se ordena por antigüedad (y no por rol) para que un artista que se registra
 * después no se convierta en el artista principal ni se quede con los
 * servicios antiguos sin dueño.
 */
export function findStudioArtist() {
  return UserModel.findOne({ role: { $in: ['artist', 'admin'] } }).sort({ createdAt: 1, _id: 1 });
}
