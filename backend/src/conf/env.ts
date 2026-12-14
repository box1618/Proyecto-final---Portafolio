import dotenv from 'dotenv';
import path from 'node:path';

let envLoaded = false;

//esta funcion carga las variables del archivo .env una sola vez
//la ruta funciona igual con ts-node (src) que con el codigo compilado (dist)
export function loadEnv(): void {
  if (envLoaded) return;
  envLoaded = true;
  dotenv.config({ path: path.resolve(__dirname, '../../src/.env') });
}

//esta funcion lee una variable de entorno obligatoria y truena si no existe
function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`La variable de entorno ${name} no está definida.`);
  return value;
}

//esta funcion regresa el puerto del servidor y revisa que sea valido (1 a 65535)
export function getPort(): number {
  const port = Number(process.env.PORT?.trim() || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT debe ser un número entre 1 y 65535.');
  }
  return port;
}

//esta funcion regresa la direccion de conexion a mongodb
export function getMongoUri(): string {
  return required('MONGO_URI');
}

//esta funcion regresa la clave secreta del jwt y exige que tenga minimo 32 caracteres
export function getJwtSecret(): string {
  const secret = required('JWT_SECRET');
  if (secret.length < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres.');
  }
  return secret;
}

//esta funcion regresa las paginas permitidas por cors separadas por coma (vacio = cualquiera en desarrollo)
export function getAllowOrigin(): string | undefined {
  return process.env.ALLOW_ORIGIN?.trim() || undefined;
}

//esta funcion regresa cuantos proxies de confianza hay delante del servidor
export function getTrustedProxyHops(): number {
  const configured = process.env.TRUST_PROXY_HOPS?.trim();
  if (!configured) return 0;
  const hops = Number(configured);
  if (!/^\d+$/.test(configured) || !Number.isSafeInteger(hops)) {
    throw new Error('TRUST_PROXY_HOPS debe ser un número entero no negativo.');
  }
  return hops;
}

//esta funcion regresa el costo de bcrypt, solo acepta de 10 a 15 y si no usa 10
export function getBcryptSaltRounds(): number {
  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS || 10);
  return Number.isInteger(rounds) && rounds >= 10 && rounds <= 15 ? rounds : 10;
}

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

//esta funcion junta las credenciales de cloudinary o regresa null si falta alguna
export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

//esta funcion dice donde se guardan las imagenes: mongo (por defecto) o cloudinary
export function getMediaStorage(): 'mongo' | 'cloudinary' {
  const provider = process.env.MEDIA_STORAGE?.trim() || 'mongo';
  if (provider !== 'mongo' && provider !== 'cloudinary') {
    throw new Error('MEDIA_STORAGE debe ser mongo o cloudinary.');
  }
  return provider;
}

//esta funcion arma la configuracion del correo para recuperar contraseña y regresa null si esta incompleta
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

//esta funcion revisa al arrancar que esten todas las variables necesarias para fallar desde el inicio
export function validateEnv(): { port: number } {
  const port = getPort();
  getMongoUri();
  getJwtSecret();
  if (getMediaStorage() === 'cloudinary' && !getCloudinaryConfig()) {
    throw new Error('MEDIA_STORAGE=cloudinary requiere configurar las credenciales de Cloudinary.');
  }
  return { port };
}
