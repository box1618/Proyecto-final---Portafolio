import dotenv from 'dotenv';
import path from 'node:path';

let envLoaded = false;

/**
 * Loads backend/src/.env once. The path resolves correctly both when running
 * with ts-node (backend/src/conf) and from the compiled output (backend/dist/conf).
 */
export function loadEnv(): void {
  if (envLoaded) return;
  envLoaded = true;
  dotenv.config({ path: path.resolve(__dirname, '../../src/.env') });
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`La variable de entorno ${name} no está definida.`);
  return value;
}

export function getPort(): number {
  const port = Number(process.env.PORT?.trim() || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT debe ser un número entre 1 y 65535.');
  }
  return port;
}

export function getMongoUri(): string {
  return required('MONGO_URI');
}

export function getJwtSecret(): string {
  const secret = required('JWT_SECRET');
  if (secret.length < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres.');
  }
  return secret;
}

export function getArtistUserId(): string | undefined {
  return process.env.ARTIST_USER_ID?.trim() || undefined;
}

/** Orígenes permitidos por CORS, separados por coma. Vacío = cualquier origen (desarrollo). */
export function getAllowOrigin(): string | undefined {
  return process.env.ALLOW_ORIGIN?.trim() || undefined;
}

export function getBcryptSaltRounds(): number {
  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS || 10);
  return Number.isInteger(rounds) && rounds >= 10 && rounds <= 15 ? rounds : 10;
}

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

/** Fails fast at startup when a required value is missing or invalid. */
export function validateEnv(): { port: number } {
  const port = getPort();
  getMongoUri();
  getJwtSecret();
  return { port };
}
