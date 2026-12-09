//controlador para manejar las solicitudes de comisión entre clientes y artistas
import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import { CommissionModel, type ICommission } from '../models/Commission';
import { ServiceListingModel } from '../models/ServiceListing';
import { UserModel } from '../models/User';
import { getCloudinaryConfig } from '../conf/env';
import { HttpError } from '../utils/httpError';
import { toCommissionDto } from '../utils/serializers';
import { findStudioArtist } from '../utils/studioArtist';
import { parseReferenceImages, withReferenceAccess } from '../utils/referenceImages';

export const createCommission = async (req: Request, res: Response) => {
  const body: unknown = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Los datos de la solicitud no son válidos.' });
  }

  const data = body as Record<string, unknown>;
  const description = typeof data.description === 'string' ? data.description.trim() : '';
  if (!description || description.length > 2000) {
    return res.status(400).json({
      error: 'La descripción es obligatoria y debe tener máximo 2000 caracteres.'
    });
  }

  const listingId = data.listingId;
  const packageId = data.packageId;
  if (typeof listingId !== 'string' || !Types.ObjectId.isValid(listingId) ||
      typeof packageId !== 'string' || !Types.ObjectId.isValid(packageId)) {
    return res.status(400).json({ error: 'Selecciona un servicio y paquete válidos.' });
  }

  const references = parseReferenceImages(data.referenceImages);
  if ('error' in references) {
    return res.status(400).json({ error: references.error });
  }

  const clientId = res.locals.userId;
  if (typeof clientId !== 'string' || !Types.ObjectId.isValid(clientId)) {
    return res.status(401).json({ error: 'La sesión no es válida; inicia sesión nuevamente.' });
  }

  const listing = await ServiceListingModel.findOne({ _id: listingId, active: true });
  if (!listing) {
    return res.status(404).json({ error: 'El servicio ya no está disponible.' });
  }

  const packageIndex = listing.packages.findIndex((item) => item.id === packageId);
  if (packageIndex < 0) {
    return res.status(400).json({ error: 'El paquete seleccionado ya no está disponible.' });
  }

  // la comisión va al dueño del servicio los servicios sin dueño son del artista principal
  const artist = listing.artistId
    ? await UserModel.findOne({ _id: listing.artistId, role: { $in: ['artist', 'admin'] } }).select('_id role')
    : await findStudioArtist();
  if (!artist) {
    return res.status(503).json({
      error: 'Todavía no existe una cuenta de artista o administrador que reciba la comisión.'
    });
  }

  const selectedPackage = listing.packages[packageIndex];
  const commission = await CommissionModel.create({
    clientId,
    artistId: artist._id,
    catalogListingId: listing.id,
    service: listing.slug,
    serviceName: listing.title,
    serviceDescription: listing.description,
    serviceRules: [...listing.rules],
    serviceImages: [...listing.images],
    packageName: selectedPackage.name,
    packageDescription: selectedPackage.description,
    packageIncluded: selectedPackage.included,
    packageDeliveryDays: selectedPackage.deliveryDays,
    packageTier: packageIndex,
    title: listing.title,
    description,
    referenceImages: references.value,
    budget: selectedPackage.price,
    status: 'pending'
  });

  return res.status(201).json({
    message: 'Solicitud de comisión enviada.',
    commission: {
      id: commission.id,
      title: commission.title,
      budget: commission.budget,
      status: commission.status,
      requestedAt: commission.requestedAt,
      referenceImageCount: references.value.length
    }
  });
};

export const getCommissions = async (_req: Request, res: Response) => {
  const userId = res.locals.userId as string;
  const role = res.locals.userRole as 'client' | 'artist' | 'admin';
  const filter = role === 'admin'
    ? {}
    : role === 'artist'
      ? { artistId: userId }
      : { clientId: userId };

  const commissions = await CommissionModel.find(filter)
    .sort({ requestedAt: -1 })
    .select('-__v')
    .lean();
  const result = commissions.map((commission) => withReferenceAccess(toCommissionDto(commission), role));
  if (role === 'client') {
    return res.status(200).json({ commissions: result });
  }

  const clientIds = [...new Set(commissions.map((commission) => String(commission.clientId)))];
  const clients = await UserModel.find({ _id: { $in: clientIds } })
    .select('_id name email')
    .lean();
  const clientsById = new Map(clients.map((client) => [
    String(client._id),
    { id: String(client._id), name: client.name, email: client.email }
  ]));

  return res.status(200).json({
    commissions: result.map((commission) => ({
      ...commission,
      client: clientsById.get(String(commission.clientId)) ?? null
    }))
  });
};

const commissionStatuses: ICommission['status'][] = [
  'pending',
  'accepted',
  'in_progress',
  'completed',
  'rejected'
];

export const updateCommissionStatus = async (req: Request, res: Response) => {
  const body: unknown = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Indica un estado válido para la solicitud.' });
  }

  const status = (body as Record<string, unknown>).status;
  if (typeof status !== 'string' || !commissionStatuses.includes(status as ICommission['status'])) {
    return res.status(400).json({ error: 'El estado solicitado no es válido.' });
  }
  const commissionId = req.params.id;
  if (typeof commissionId !== 'string' || !Types.ObjectId.isValid(commissionId)) {
    return res.status(400).json({ error: 'El identificador de comisión no es válido.' });
  }

  const role = res.locals.userRole as 'artist' | 'admin';
  const filter = role === 'admin'
    ? { _id: commissionId }
    : { _id: commissionId, artistId: res.locals.userId };
  const update = status === 'completed'
    ? { $set: { status, completedAt: new Date() } }
    : { $set: { status }, $unset: { completedAt: 1 } };

  const commission = await CommissionModel.findOneAndUpdate(filter, update, {
    returnDocument: 'after',
    runValidators: true
  }).select('-__v');

  if (!commission) {
    return res.status(404).json({ error: 'No se encontró una comisión asignada a esta cuenta.' });
  }

  return res.status(200).json({
    message: 'Estado de la comisión actualizado.',
    commission: withReferenceAccess(toCommissionDto(commission.toObject()), role)
  });
};

function uploadDeliveryImage(buffer: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'artfolio/deliveries', resource_type: 'image' },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        if (!result?.secure_url) {
          reject(new Error('Cloudinary no devolvió una URL segura para la entrega.'));
          return;
        }
        resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });
}

export const deliverCommission = async (req: Request, res: Response) => {
  const commissionId = req.params.id;
  if (typeof commissionId !== 'string' || !Types.ObjectId.isValid(commissionId)) {
    return res.status(400).json({ error: 'El identificador de comisión no es válido.' });
  }

  const cloudinaryConfig = getCloudinaryConfig();
  if (!cloudinaryConfig) {
    return res.status(503).json({
      error: 'El envío de obra requiere CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET.'
    });
  }

  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'Selecciona la imagen de la obra que quieres enviar.' });
  }

  const rawMessage = (req.body as Record<string, unknown> | undefined)?.message;
  const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
  if (message.length > 500) {
    return res.status(400).json({ error: 'El mensaje para el cliente debe tener máximo 500 caracteres.' });
  }

  const role = res.locals.userRole as 'artist' | 'admin';
  const filter = role === 'admin'
    ? { _id: commissionId }
    : { _id: commissionId, artistId: res.locals.userId };

  const commission = await CommissionModel.findOne(filter);
  if (!commission) {
    return res.status(404).json({ error: 'No se encontró una comisión asignada a esta cuenta.' });
  }
  if (commission.status === 'pending' || commission.status === 'rejected') {
    return res.status(400).json({
      error: 'Acepta la solicitud antes de enviar el trabajo al cliente.'
    });
  }

  cloudinary.config({
    cloud_name: cloudinaryConfig.cloudName,
    api_key: cloudinaryConfig.apiKey,
    api_secret: cloudinaryConfig.apiSecret
  });

  let imageUrl: string;
  try {
    imageUrl = await uploadDeliveryImage(file.buffer);
  } catch {
    throw new HttpError(502, 'No se pudo subir la obra a Cloudinary.');
  }

  commission.delivery = {
    imageUrl,
    message: message || undefined,
    deliveredAt: new Date()
  };
  await commission.save();

  return res.status(200).json({
    message: 'Trabajo enviado al cliente.',
    commission: toCommissionDto(commission.toObject())
  });
};
