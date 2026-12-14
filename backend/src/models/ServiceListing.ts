import { Schema, model, type Document, type Types } from 'mongoose';

/** Variante de un servicio: nombre, precio, plazo y alcance. */
export interface IServicePackage {
  // Identificador estable del paquete dentro del servicio.
  id: string;
  // Nombre visible del paquete.
  name: string;
  // Descripción breve de la variante.
  description: string;
  // Precio del paquete en la moneda del sitio.
  price: number;
  // Días estimados de entrega.
  deliveryDays: number;
  // Resumen de lo que incluye el paquete.
  included: string;
}

/** Documento de un servicio publicado en el catálogo del artista. */
export interface IServiceListing extends Document {
  // Artista propietario; los servicios antiguos sin dueño quedan ocultos hasta asignarles uno.
  artistId?: Types.ObjectId;
  // Dirección amigable y única del servicio.
  slug: string;
  // Categoría usada por los filtros del catálogo.
  category: string;
  // Título visible del servicio.
  title: string;
  // Descripción completa que lee el cliente.
  description: string;
  // Condiciones y límites del servicio.
  rules: string[];
  // Imágenes de muestra del servicio.
  images: string[];
  // Paquetes que el cliente puede elegir.
  packages: IServicePackage[];
  // Indica si el servicio aparece en el catálogo público.
  active: boolean;
  // Orden manual dentro del perfil; los números menores van primero.
  displayOrder: number;
  // Fecha de creación del servicio.
  createdAt: Date;
  // Fecha de la última edición.
  updatedAt: Date;
}

// Subesquema de un paquete con límites de precio y plazo.
const servicePackageSchema = new Schema<IServicePackage>({
  name: { type: String, required: true, trim: true, maxlength: 50 },
  description: { type: String, required: true, trim: true, maxlength: 500 },
  price: { type: Number, required: true, min: 0.01, max: 1000000 },
  deliveryDays: { type: Number, required: true, min: 1, max: 365 },
  included: { type: String, required: true, trim: true, maxlength: 500 }
});

// Esquema principal del servicio con slug único y validaciones de colecciones.
const serviceListingSchema = new Schema<IServiceListing>({
  artistId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  slug: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    maxlength: 60,
    match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/
  },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  rules: {
    type: [{ type: String, trim: true, maxlength: 300 }],
    default: [],
    validate: {
      validator: (rules: string[]) => rules.length <= 20,
      message: 'Un servicio no puede tener más de 20 reglas.'
    }
  },
  images: {
    type: [{ type: String, trim: true }],
    default: [],
    validate: {
      validator: (images: string[]) => images.length <= 6,
      message: 'Un servicio no puede tener más de 6 imágenes.'
    }
  },
  packages: {
    type: [servicePackageSchema],
    required: true,
    validate: {
      validator: (packages: IServicePackage[]) => packages.length >= 1 && packages.length <= 5,
      message: 'Un servicio debe tener entre 1 y 5 paquetes.'
    }
  },
  active: { type: Boolean, default: true },
  displayOrder: { type: Number, default: 0, min: -1000, max: 10000 }
}, { timestamps: true });

// Índice que acelera el listado público ordenado por posición.
serviceListingSchema.index({ active: 1, displayOrder: 1 });

// Modelo de Mongoose que representa la colección de servicios.
export const ServiceListingModel = model<IServiceListing>('ServiceListing', serviceListingSchema);
