import { Schema, model, Types, type Document } from 'mongoose';

/** Obra individual del portafolio público de un artista. */
export interface IPortfolioWork {
  // Identificador de la obra dentro del portafolio.
  _id?: Types.ObjectId;
  // Título visible de la obra.
  title: string;
  // Categoría con la que se agrupa en la galería.
  category: string;
  // Descripción breve de la pieza (opcional).
  description?: string;
  // URL de la imagen que se muestra en el marco.
  imageUrl: string;
  // Año de creación que aparece en la placa.
  year?: string;
  // Técnica o autoría declarada por el artista.
  medium?: string;
  // Fecha en la que se agregó la obra.
  createdAt: Date;
}

/** Documento de usuario: cuenta, perfil y datos privados de sesión. */
export interface IUser extends Document {
  // Nombre visible de la persona o del estudio.
  name: string;
  // Correo único usado para iniciar sesión.
  email: string;
  // Rol que determina los permisos dentro del portal.
  role: 'client' | 'artist' | 'admin';
  // Hash de la contraseña; nunca se guarda en texto plano.
  passwordHash: string;
  // Versión de sesión que invalida los tokens anteriores.
  sessionVersion: number;
  // Hash del enlace temporal de recuperación.
  passwordResetHash?: string;
  // Fecha en la que vence el enlace de recuperación.
  passwordResetExpiresAt?: Date;
  // Fecha de nacimiento usada para validar la mayoría de edad.
  birthDate?: Date;
  // @usuario público del artista.
  handle?: string;
  // URL de la foto de perfil.
  avatarUrl?: string;
  // URL del banner del perfil del artista.
  bannerUrl?: string;
  // Título profesional mostrado en el perfil.
  artistTitle?: string;
  // Biografía breve del usuario.
  bio?: string;
  // Tiempo de respuesta que el artista promete a sus clientes.
  responseTime?: string;
  // Obras que forman el portafolio público.
  portfolio?: IPortfolioWork[];
  // Fecha de creación de la cuenta.
  createdAt: Date;
}

// Esquema de una obra del portafolio: textos acotados y fecha automática.
const portfolioWorkSchema = new Schema<IPortfolioWork>({
  title: { type: String, required: true, trim: true, maxlength: 100 },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, trim: true, maxlength: 500 },
  imageUrl: { type: String, required: true, trim: true, maxlength: 500 },
  year: { type: String, trim: true, maxlength: 20 },
  medium: { type: String, trim: true, maxlength: 80 },
  createdAt: { type: Date, default: Date.now }
});

// Esquema principal de usuario con índices únicos y campos privados.
const userSchema = new Schema<IUser>({
  name: { type: String, required: true, trim: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  role: { type: String, enum: ['client', 'artist', 'admin'], default: 'client' },
  // "select: false" evita leer el hash por accidente; el login lo solicita explícitamente.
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

// Modelo de Mongoose que representa la colección de usuarios.
export const UserModel = model<IUser>('User', userSchema);
