import { UserModel } from '../models/User';

/**
 * Devuelve la cuenta dueña del estudio: la primera cuenta con rol `artist`
 * y, si no existe ninguna, la primera con rol `admin`.
 *
 * Sustituye a la antigua variable ARTIST_USER_ID: el rol guardado en MongoDB
 * ya identifica al artista, así que no hace falta copiar su _id al .env.
 * Orden: 'artist' > 'admin' alfabéticamente, por eso role: -1 pone al artista primero.
 */
export function findStudioArtist() {
  return UserModel.findOne({ role: { $in: ['artist', 'admin'] } }).sort({ role: -1, createdAt: 1, _id: 1 });
}
