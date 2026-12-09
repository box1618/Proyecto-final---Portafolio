import type { Types } from 'mongoose';

type MongoId = Types.ObjectId | string;

interface ServicePackageSource {
  _id?: MongoId;
  id?: string;
  name: string;
  description: string;
  price: number;
  deliveryDays: number;
  included: string;
}

interface ServiceListingSource {
  _id: MongoId;
  artistId?: MongoId | null;
  slug: string;
  category: string;
  title: string;
  description: string;
  rules: string[];
  images: string[];
  packages: ServicePackageSource[];
  active: boolean;
  displayOrder: number;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Converts a service listing document into the public API shape.
 * The database exposes `_id`; the API exposes `id` at every level so the
 * frontend never needs to know how MongoDB stores identifiers.
 */
export function toServiceDto(service: ServiceListingSource) {
  return {
    id: String(service._id),
    artistId: service.artistId ? String(service.artistId) : null,
    slug: service.slug,
    category: service.category,
    title: service.title,
    description: service.description,
    rules: service.rules,
    images: service.images,
    packages: service.packages.map((packageData) => ({
      id: String(packageData._id ?? packageData.id),
      name: packageData.name,
      description: packageData.description,
      price: packageData.price,
      deliveryDays: packageData.deliveryDays,
      included: packageData.included
    })),
    active: service.active,
    displayOrder: service.displayOrder,
    createdAt: service.createdAt,
    updatedAt: service.updatedAt
  };
}

/**
 * Converts any MongoDB document into the public API shape by renaming `_id`
 * to `id` and dropping Mongoose's internal `__v` version field.
 */
export function toCommissionDto<T extends { _id: MongoId }>(commission: T) {
  const { _id, __v, ...rest } = commission as T & { __v?: unknown };
  return { id: String(_id), ...rest };
}
