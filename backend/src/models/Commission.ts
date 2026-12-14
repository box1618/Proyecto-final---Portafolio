import { Schema, model, Types, type Document } from 'mongoose';

/** Entrega final de una comisión: imagen, mensaje y fecha. */
export interface ICommissionDelivery {
  // URL pública de la obra entregada.
  imageUrl?: string;
  // Identificador del archivo privado cuando se usa Cloudinary.
  privateAsset?: string;
  // Mensaje que el artista acompaña con la entrega.
  message?: string;
  // Momento en el que se registró la entrega.
  deliveredAt: Date;
}

/** Documento de una solicitud de comisión entre un cliente y un artista. */
export interface ICommission extends Document {
  // Usuario que solicita la comisión.
  clientId: Types.ObjectId;
  // Artista que recibe la solicitud.
  artistId: Types.ObjectId;
  // Servicio del catálogo del que salió la solicitud.
  catalogListingId?: Types.ObjectId;
  // Identificador corto del tipo de servicio.
  service: string;
  // Nombre del servicio al momento de solicitar.
  serviceName?: string;
  // Descripción congelada del servicio para conservar el historial.
  serviceDescription?: string;
  // Reglas del servicio aceptadas por el cliente.
  serviceRules?: string[];
  // Imágenes del servicio al momento de solicitar.
  serviceImages?: string[];
  // Imágenes de referencia que adjunta el cliente (máximo 10).
  referenceImages: string[];
  // Nombre del paquete elegido.
  packageName?: string;
  // Descripción del paquete elegido.
  packageDescription?: string;
  // Alcance incluido en el paquete elegido.
  packageIncluded?: string;
  // Plazo de entrega prometido en el paquete.
  packageDeliveryDays?: number;
  // Nivel del paquete para ordenar las variantes.
  packageTier: number;
  // Título de la solicitud.
  title: string;
  // Idea o brief escrito por el cliente.
  description: string;
  // Precio acordado tomado del paquete, nunca del navegador.
  budget: number;
  // Estado actual dentro del flujo de la comisión.
  status: 'pending' | 'accepted' | 'in_progress' | 'delivered' | 'completed' | 'rejected';
  // Fecha en la que se creó la solicitud.
  requestedAt: Date;
  // Fecha en la que la comisión quedó completada.
  completedAt?: Date;
  // Entrega final, disponible solo cuando el artista la registra.
  delivery?: ICommissionDelivery;
}

// Subesquema de la entrega final; no genera un id propio.
const commissionDeliverySchema = new Schema<ICommissionDelivery>({
  imageUrl: { type: String, trim: true },
  privateAsset: { type: String, trim: true },
  message: { type: String, trim: true, maxlength: 500 },
  deliveredAt: { type: Date, default: Date.now }
}, { _id: false });

// Esquema principal de la comisión con validaciones de longitud y estado.
const commissionSchema = new Schema<ICommission>({
  clientId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  artistId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  catalogListingId: { type: Schema.Types.ObjectId, ref: 'ServiceListing' },
  service: { type: String, required: true, trim: true, maxlength: 60 },
  serviceName: { type: String, trim: true, maxlength: 120 },
  serviceDescription: { type: String, trim: true, maxlength: 2000 },
  serviceRules: { type: [String], default: [] },
  serviceImages: { type: [String], default: [] },
  referenceImages: {
    type: [{ type: String, trim: true, maxlength: 500 }],
    default: [],
    validate: {
      validator: (images: string[]) => images.length <= 10,
      message: 'Una solicitud puede tener máximo 10 imágenes de referencia.'
    }
  },
  packageName: { type: String, trim: true, maxlength: 50 },
  packageDescription: { type: String, trim: true, maxlength: 500 },
  packageIncluded: { type: String, trim: true, maxlength: 500 },
  packageDeliveryDays: { type: Number, min: 1, max: 365 },
  packageTier: { type: Number, min: 0, max: 4, required: true },
  title: { type: String, required: true },
  description: { type: String, required: true },
  budget: { type: Number, required: true, min: 0 },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'in_progress', 'delivered', 'completed', 'rejected'],
    default: 'pending'
  },
  requestedAt: { type: Date, default: Date.now },
  completedAt: { type: Date },
  delivery: { type: commissionDeliverySchema, default: undefined }
});

// Modelo de Mongoose que representa la colección de comisiones.
export const CommissionModel = model<ICommission>('Commission', commissionSchema);
