import { Schema, model, Types, type Document } from 'mongoose';

export interface IPortfolioWork {
  _id?: Types.ObjectId;
  title: string;
  category: string;
  description?: string;
  imageUrl: string;
  year?: string;
  medium?: string;
  createdAt: Date;
}

export interface IUser extends Document {
  name: string;
  email: string;
  role: 'client' | 'artist' | 'admin';
  passwordHash: string;
  sessionVersion: number;
  passwordResetHash?: string;
  passwordResetExpiresAt?: Date;
  birthDate?: Date;
  handle?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  artistTitle?: string;
  bio?: string;
  responseTime?: string;
  portfolio?: IPortfolioWork[];
  createdAt: Date;
}

const portfolioWorkSchema = new Schema<IPortfolioWork>({
  title: { type: String, required: true, trim: true, maxlength: 100 },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, trim: true, maxlength: 500 },
  imageUrl: { type: String, required: true, trim: true, maxlength: 500 },
  year: { type: String, trim: true, maxlength: 20 },
  medium: { type: String, trim: true, maxlength: 80 },
  createdAt: { type: Date, default: Date.now }
});

const userSchema = new Schema<IUser>({
  name: { type: String, required: true, trim: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  role: { type: String, enum: ['client', 'artist', 'admin'], default: 'client' },
  // select: false evita que el hash se lea por accidente; el login lo pide explícitamente.
  passwordHash: { type: String, required: true, select: false },
  sessionVersion: { type: Number, default: 0, select: false },
  passwordResetHash: { type: String, select: false, index: { sparse: true } },
  passwordResetExpiresAt: { type: Date, select: false },
  birthDate: { type: Date },
  handle: { type: String, trim: true, maxlength: 30 },
  avatarUrl: { type: String, trim: true, maxlength: 500 },
  bannerUrl: { type: String, trim: true, maxlength: 500 },
  artistTitle: { type: String, trim: true, maxlength: 80 },
  bio: { type: String, trim: true, maxlength: 300 },
  responseTime: { type: String, trim: true, maxlength: 100 },
  portfolio: { type: [portfolioWorkSchema], default: [] },
  createdAt: { type: Date, default: Date.now }
});

export const UserModel = model<IUser>('User', userSchema);
