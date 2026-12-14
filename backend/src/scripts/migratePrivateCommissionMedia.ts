import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import { connectDB } from '../conf/dbConnection';
import { getCloudinaryConfig, loadEnv } from '../conf/env';
import { CommissionModel } from '../models/Commission';
import { configureCommissionMedia } from '../utils/privateCommissionMedia';

//esta funcion revisa si una url es una imagen publica de cloudinary y calcula a donde moverla
function publicImage(url: string, cloud: string, folder: 'references' | 'deliveries') {
  const prefix = `https://res.cloudinary.com/${cloud}/image/upload/`;
  if (!url.startsWith(prefix)) return null;
  const path = url.slice(prefix.length).replace(/^v\d+\//, '');
  const separator = path.lastIndexOf('.');
  const publicId = path.slice(0, separator);
  const format = path.slice(separator + 1);
  if (!publicId.startsWith(`artfolio/${folder}/`) ||
      !/^[\w/-]+$/.test(publicId) || !/^[a-z0-9]+$/i.test(format)) return null;
  const suffix = createHash('sha256').update(publicId).digest('hex');
  return { publicId, format, destination: `artfolio/${folder}/legacy/${suffix}` };
}

//esta funcion mueve una imagen de cloudinary para que sea privada (authenticated)
async function makePrivate(asset: NonNullable<ReturnType<typeof publicImage>>) {
  let result: { public_id: string; type: string; format: string };
  try {
    result = await cloudinary.uploader.rename(asset.publicId, asset.destination, {
      type: 'upload',
      to_type: 'authenticated',
      resource_type: 'image',
      overwrite: false,
      invalidate: true
    });
  } catch {
    //si se interrumpió después de renombrar, reanuda desde el destino
    result = await cloudinary.api.resource(asset.destination, { type: 'authenticated', resource_type: 'image' });
  }
  if (result.public_id !== asset.destination || result.type !== 'authenticated' || !result.format) {
    throw new Error('Cloudinary no confirmó un destino privado.');
  }
  return `${result.public_id}.${result.format}`;
}

//esta funcion revisa las comisiones viejas y vuelve privadas sus referencias y entregas (con --apply)
async function migrate() {
  loadEnv();
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== '--apply')) {
    throw new Error('Uso: npm run migrate:commission-media -- [--apply]');
  }
  const apply = args[0] === '--apply';
  const cloud = getCloudinaryConfig()?.cloudName;
  if (!cloud) throw new Error('Configura la cuenta de Cloudinary antes de inventariar las imágenes.');
  if (apply) configureCommissionMedia();
  await connectDB();

  let assets = 0;
  let unrecognized = 0;
  for await (const item of CommissionModel.find({
    $or: [{ referenceImages: /^https?:\/\// }, { 'delivery.imageUrl': /^https?:\/\// }]
  }).cursor()) {
    for (const [index, url] of (item.referenceImages ?? []).entries()) {
      if (!/^https?:\/\//.test(url)) continue;
      const asset = publicImage(url, cloud, 'references');
      if (!asset) {
        unrecognized += 1;
        continue;
      }
      assets += 1;
      if (apply) {
        const field = `referenceImages.${index}`;
        await CommissionModel.updateOne({ _id: item.id, [field]: url }, { $set: { [field]: await makePrivate(asset) } });
      }
    }
    if (!item.delivery?.imageUrl) continue;
    const asset = publicImage(item.delivery.imageUrl, cloud, 'deliveries');
    if (!asset) {
      unrecognized += 1;
      continue;
    }
    assets += 1;
    if (apply) {
      await CommissionModel.updateOne({ _id: item.id, 'delivery.imageUrl': item.delivery.imageUrl }, {
        $set: { 'delivery.privateAsset': await makePrivate(asset) },
        $unset: { 'delivery.imageUrl': 1 }
      });
    }
  }
  console.log(`${apply ? 'Convertidos' : 'Detectados'}: ${assets}. Enlaces no reconocidos para revisar manualmente: ${unrecognized}.`);
  if (unrecognized) process.exitCode = 1;
}

void migrate()
  .catch((error: unknown) => {
    //las respuestas del proveedor no deben imprimir URLs o credenciales
    console.error(error instanceof Error ? error.message : 'No se pudo migrar una imagen privada.');
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
