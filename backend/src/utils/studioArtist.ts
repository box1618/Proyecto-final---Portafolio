import { UserModel } from '../models/User';

// Busca al artista principal: la cuenta de artista o administrador más antigua.
// Antes se configuraba su id en ARTIST_USER_ID, pero el rol almacenado en MongoDB lo hace innecesario.
export function findStudioArtist() {
  return UserModel.findOne({ role: { $in: ['artist', 'admin'] } }).sort({ createdAt: 1, _id: 1 });
}
