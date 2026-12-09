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

/** Orígenes permitidos por CORS, separados por coma. Vacío = cualquier origen (desarrollo). */
export function getAllowOrigin(): string | undefined {
  return process.env.ALLOW_ORIGIN?.trim() || undefined;
}

export function getTrustedProxyHops(): number {
  const configured = process.env.TRUST_PROXY_HOPS?.trim();
  if (!configured) return 0;
  const hops = Number(configured);
  if (!/^\d+$/.test(configured) || !Number.isSafeInteger(hops)) {
    throw new Error('TRUST_PROXY_HOPS debe ser un número entero no negativo.');
  }
  return hops;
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

export function getMediaStorage(): 'mongo' | 'cloudinary' {
  const provider = process.env.MEDIA_STORAGE?.trim() || 'mongo';
  if (provider !== 'mongo' && provider !== 'cloudinary') {
    throw new Error('MEDIA_STORAGE debe ser mongo o cloudinary.');
  }
  return provider;
}

export function getPasswordResetConfig() {
  const from = process.env.PASSWORD_RESET_FROM?.trim();
  const publicUrl = process.env.PUBLIC_FRONTEND_URL?.trim();
  if (!from || !publicUrl || !URL.canParse(publicUrl)) return null;

  const frontendUrl = new URL(publicUrl);
  const localHttp = frontendUrl.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(frontendUrl.hostname) &&
    process.env.NODE_ENV !== 'production';
  if (frontendUrl.protocol !== 'https:' && !localHttp) return null;
  if (frontendUrl.username || frontendUrl.password || frontendUrl.search || frontendUrl.hash) return null;
  if (!frontendUrl.pathname.endsWith('/')) frontendUrl.pathname += '/';

  const smtpUrl = process.env.SMTP_URL?.trim();
  if (smtpUrl) {
    if (!URL.canParse(smtpUrl)) return null;
    const smtp = new URL(smtpUrl);
    if (!['smtp:', 'smtps:'].includes(smtp.protocol) || !smtp.hostname ||
        (smtp.pathname !== '' && smtp.pathname !== '/') || smtp.search || smtp.hash ||
        Boolean(smtp.username) !== Boolean(smtp.password)) return null;
    return { provider: 'smtp' as const, smtp, from, frontendUrl };
  }
  const apiKey = process.env.RESEND_API_KEY?.trim();
  return apiKey ? { provider: 'resend' as const, apiKey, from, frontendUrl } : null;
}

/** Fails fast at startup when a required value is missing or invalid. */
export function validateEnv(): { port: number } {
  const port = getPort();
  getMongoUri();
  getJwtSecret();
  if (getMediaStorage() === 'cloudinary' && !getCloudinaryConfig()) {
    throw new Error('MEDIA_STORAGE=cloudinary requiere configurar las credenciales de Cloudinary.');
  }
  return { port };
}
