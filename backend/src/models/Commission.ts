import { Schema, model, Types, type Document } from 'mongoose';

export interface ICommissionDelivery {
  imageUrl?: string;
  privateAsset?: string;
  message?: string;
  deliveredAt: Date;
}

export interface ICommission extends Document {
  clientId: Types.ObjectId;
  artistId: Types.ObjectId;
  catalogListingId?: Types.ObjectId;
  service: string;
  serviceName?: string;
  serviceDescription?: string;
  serviceRules?: string[];
  serviceImages?: string[];
  /** Imágenes de referencia que adjunta el cliente (máx. 10). */
  referenceImages: string[];
  packageName?: string;
  packageDescription?: string;
  packageIncluded?: string;
  packageDeliveryDays?: number;
  packageTier: number;
  title: string;
  description: string;
  budget: number;
  status: 'pending' | 'accepted' | 'in_progress' | 'delivered' | 'completed' | 'rejected';
  requestedAt: Date;
  completedAt?: Date;
  delivery?: ICommissionDelivery;
}

const commissionDeliverySchema = new Schema<ICommissionDelivery>({
  imageUrl: { type: String, trim: true },
  privateAsset: { type: String, trim: true },
  message: { type: String, trim: true, maxlength: 500 },
  deliveredAt: { type: Date, default: Date.now }
}, { _id: false });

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

export const CommissionModel = model<ICommission>('Commission', commissionSchema);
