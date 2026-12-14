import { timingSafeEqual } from 'node:crypto';
import { Router, type Response } from 'express';
import { MediaImageModel } from '../models/MediaImage';
import { MEDIA_ID, privateMediaSignature } from '../utils/mongoMedia';

const router = Router();

//esta funcion busca la imagen en mongodb y la manda al navegador con su cache correspondiente
async function sendImage(res: Response, id: string, visibility: 'public' | 'private', download = false) {
  if (!MEDIA_ID.test(id)) return res.sendStatus(404);
  const media = await MediaImageModel.findOne({ _id: id, visibility }).select('format data');
  if (!media) return res.sendStatus(404);

  if (download) res.attachment(`artfolio.${media.format}`);
  return res
    .set('Cross-Origin-Resource-Policy', 'cross-origin')
    .set('Cache-Control', visibility === 'public' ? 'public, max-age=3600' : 'private, no-store')
    .type(`image/${media.format}`)
    .send(media.data);
}

router.get('/public/:id', (req, res) => sendImage(res, req.params.id, 'public'));
router.get('/private/:id', (req, res) => {
  const { id } = req.params;
  const { expires, download, signature } = req.query;
  if (!MEDIA_ID.test(id) || typeof expires !== 'string' || !/^\d{1,12}$/.test(expires) ||
      Number(expires) <= Math.floor(Date.now() / 1000) ||
      (download !== '0' && download !== '1') ||
      typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) ||
      !timingSafeEqual(Buffer.from(signature, 'hex'), privateMediaSignature(id, Number(expires), download === '1'))) {
    return res.set('Cache-Control', 'private, no-store').sendStatus(403);
  }
  return sendImage(res, id, 'private', download === '1');
});

export default router;
