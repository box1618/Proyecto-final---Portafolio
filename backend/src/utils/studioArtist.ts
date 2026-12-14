import { UserModel } from '../models/User';

//esta funcion busca al artista principal: la cuenta artista o admin mas antigua
//antes se ponia su id a mano en ARTIST_USER_ID, pero era redundante porque el rol ya esta en mongodb
export function findStudioArtist() {
  return UserModel.findOne({ role: { $in: ['artist', 'admin'] } }).sort({ createdAt: 1, _id: 1 });
}
