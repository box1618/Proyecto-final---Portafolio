//controlador para manejar las solicitudes de comisión entre clientes y artistas
import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { CommissionModel, type ICommission } from '../models/Commission';
import { ServiceListingModel } from '../models/ServiceListing';
import { UserModel } from '../models/User';
import { HttpError } from '../utils/httpError';
import { toCommissionDto } from '../utils/serializers';
import { parseReferenceImages, withReferenceAccess } from '../utils/referenceImages';
import { canResolvePrivateImage, discardPrivateImage, privateImageUrl, uploadPrivateImage } from '../utils/privateCommissionMedia';

const transitions: Record<ICommission['status'], ICommission['status'][]> = {
  pending: ['accepted', 'rejected'],
  accepted: ['in_progress'],
  in_progress: [],
  delivered: ['completed'],
  completed: [],
  rejected: []
};

//esta funcion regresa el estado real de la comision, si ya tiene obra entregada cuenta como entregada
function effectiveStatus(commission: Pick<ICommission, 'status' | 'delivery'>): ICommission['status'] {
  //entregas guardadas antes del estado explícito conservan su historial sin migración
  if (['accepted', 'in_progress'].includes(commission.status) &&
      (commission.delivery?.privateAsset || commission.delivery?.imageUrl)) return 'delivered';
  return commission.status;
}

//esta funcion arma lo que se responde de una comision segun el rol (referencias, estados posibles y entrega)
function commissionResponse<T extends Pick<ICommission, '_id' | 'status' | 'delivery' | 'referenceImages'>>(commission: T, role: string) {
  const { delivery, ...dto } = toCommissionDto(commission);
  const status = effectiveStatus(commission);
  const imageUrl = delivery?.privateAsset
    ? (canResolvePrivateImage(delivery.privateAsset) ? privateImageUrl(delivery.privateAsset) : undefined)
    : delivery?.imageUrl;
  return {
    ...withReferenceAccess({ ...dto, status }, role),
    ...(role !== 'client' ? { availableStatuses: transitions[status] } : {}),
    ...(imageUrl ? { delivery: { imageUrl, deliveredAt: delivery?.deliveredAt, message: delivery?.message } } : {})
  };
}

//esta funcion crea la solicitud de comision del cliente con el precio guardado en la base de datos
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

  const clientId = res.locals.userId;
  if (typeof clientId !== 'string' || !Types.ObjectId.isValid(clientId)) {
    return res.status(401).json({ error: 'La sesión no es válida; inicia sesión nuevamente.' });
  }
  const references = parseReferenceImages(data.referenceImages, clientId);
  if ('error' in references) {
    return res.status(400).json({ error: references.error });
  }

  const listing = await ServiceListingModel.findOne({ _id: listingId, active: true });
  if (!listing) {
    return res.status(404).json({ error: 'El servicio ya no está disponible.' });
  }

  const packageIndex = listing.packages.findIndex((item) => item.id === packageId);
  if (packageIndex < 0) {
    return res.status(400).json({ error: 'El paquete seleccionado ya no está disponible.' });
  }

  const artist = listing.artistId
    ? await UserModel.findOne({ _id: listing.artistId, role: { $in: ['artist', 'admin'] } }).select('_id role name')
    : null;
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
      referenceImageCount: references.value.length,
      //datos para el ticket de la solicitud; el precio sale del paquete guardado, no del navegador
      serviceName: commission.serviceName,
      packageName: commission.packageName,
      packageDescription: commission.packageDescription,
      packageDeliveryDays: commission.packageDeliveryDays,
      artist: { id: String(artist._id), name: artist.name }
    }
  });
};

//esta funcion lista las comisiones: el cliente ve las suyas, el artista las que recibe y el admin todas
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
  res.set('Cache-Control', 'private, no-store');
  const result = commissions.map((commission) => commissionResponse(commission, role));
  if (role === 'client') {
    //el cliente ve el nombre del artista (para su ticket); nunca su correo
    const artistIds = [...new Set(commissions.map((commission) => String(commission.artistId)))];
    const artists = await UserModel.find({ _id: { $in: artistIds } }).select('_id name').lean();
    const artistsById = new Map(artists.map((artist) => [String(artist._id), { id: String(artist._id), name: artist.name }]));
    return res.status(200).json({
      commissions: result.map((commission) => ({
        ...commission,
        artist: artistsById.get(String(commission.artistId)) ?? null
      }))
    });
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

//esta funcion cambia el estado de una comision solo si la transicion esta permitida
export const updateCommissionStatus = async (req: Request, res: Response) => {
  const body: unknown = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Indica un estado válido para la solicitud.' });
  }

  const status = (body as Record<string, unknown>).status;
  if (typeof status !== 'string' || !Object.hasOwn(transitions, status)) {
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
  const current = await CommissionModel.findOne(filter);
  if (!current) return res.status(404).json({ error: 'No se encontró una comisión asignada a esta cuenta.' });
  const previousStatus = effectiveStatus(current);
  if (status === previousStatus) {
    return res.set('Cache-Control', 'private, no-store').status(200).json({
      message: 'La comisión ya tiene ese estado.',
      commission: commissionResponse(current.toObject(), role)
    });
  }
  if (!transitions[previousStatus].includes(status as ICommission['status'])) {
    const message = status === 'completed' && ['accepted', 'in_progress'].includes(previousStatus)
      ? 'Primero debes entregar la obra al cliente.'
      : 'No puedes cambiar la comisión a ese estado.';
    return res.status(409).json({ error: message });
  }

  const update = status === 'completed'
    ? { $set: { status, completedAt: new Date() } }
    : { $set: { status }, $unset: { completedAt: 1 } };

  const commission = await CommissionModel.findOneAndUpdate({ ...filter, status: current.status }, update, {
    returnDocument: 'after',
    runValidators: true
  }).select('-__v');

  if (!commission) {
    return res.status(409).json({ error: 'El estado cambió. Recarga la comisión y vuelve a intentarlo.' });
  }

  return res.set('Cache-Control', 'private, no-store').status(200).json({
    message: 'Estado de la comisión actualizado.',
    commission: commissionResponse(commission.toObject(), role)
  });
};

//esta funcion guarda la imagen de la obra terminada que el artista le entrega al cliente
export const deliverCommission = async (req: Request, res: Response) => {
  const commissionId = req.params.id;
  if (typeof commissionId !== 'string' || !Types.ObjectId.isValid(commissionId)) {
    return res.status(400).json({ error: 'El identificador de comisión no es válido.' });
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
  if (!['accepted', 'in_progress', 'delivered'].includes(commission.status)) {
    return res.status(409).json({
      error: 'Primero acepta la solicitud. Una comisión cerrada no admite cambios en la entrega.'
    });
  }

  let privateAsset: string;
  try {
    privateAsset = await uploadPrivateImage(file.buffer, 'deliveries', commissionId);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, 'No se pudo guardar la obra.');
  }

  const delivery = {
    privateAsset,
    message: message || undefined,
    deliveredAt: new Date()
  };
  const updated = await CommissionModel.findOneAndUpdate(
    { ...filter, status: commission.status, 'delivery.deliveredAt': commission.delivery?.deliveredAt ?? null },
    { $set: { delivery, status: 'delivered' } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!updated) {
    await discardPrivateImage(privateAsset);
    return res.status(409).json({ error: 'La comisión cambió durante la subida. Recarga y vuelve a intentarlo.' });
  }
  if (commission.delivery?.privateAsset) await discardPrivateImage(commission.delivery.privateAsset);

  return res.set('Cache-Control', 'private, no-store').status(200).json({
    message: 'Obra entregada al cliente.',
    commission: commissionResponse(updated.toObject(), role)
  });
};
