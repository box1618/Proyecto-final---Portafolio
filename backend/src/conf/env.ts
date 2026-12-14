import dotenv from 'dotenv';
import path from 'node:path';

// Evita cargar y validar el archivo .env más de una vez.
let envLoaded = false;

// Carga el archivo .env una sola vez por proceso.
// La ruta funciona tanto con ts-node (src) como con el código compilado (dist).
export function loadEnv(): void {
  if (envLoaded) return;
  envLoaded = true;
  // En producción la configuración llega del proveedor, no de un archivo local.
  if (process.env.NODE_ENV === 'production') return;
  dotenv.config({ path: path.resolve(__dirname, '../../src/.env') });
}

// Lee una variable de entorno obligatoria y falla de inmediato si no existe.
function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`La variable de entorno ${name} no está definida.`);
  return value;
}

// Devuelve el puerto del servidor y comprueba que esté entre 1 y 65535.
export function getPort(): number {
  const port = Number(process.env.PORT?.trim() || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT debe ser un número entre 1 y 65535.');
  }
  return port;
}

// Devuelve la URI de conexión a MongoDB.
export function getMongoUri(): string {
  return required('MONGO_URI');
}

// Devuelve el secreto JWT y exige al menos 32 caracteres.
export function getJwtSecret(): string {
  const secret = required('JWT_SECRET');
  if (secret.length < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres.');
  }
  return secret;
}

// Devuelve los orígenes permitidos por CORS, separados por comas; vacío equivale a cualquiera en desarrollo.
export function getAllowOrigin(): string | undefined {
  return process.env.ALLOW_ORIGIN?.trim() || undefined;
}

// Devuelve el número de proxies de confianza delante del servidor.
export function getTrustedProxyHops(): number {
  const configured = process.env.TRUST_PROXY_HOPS?.trim();
  if (!configured) return 0;
  const hops = Number(configured);
  if (!/^\d+$/.test(configured) || !Number.isSafeInteger(hops)) {
    throw new Error('TRUST_PROXY_HOPS debe ser un número entero no negativo.');
  }
  return hops;
}

// Indica si este proceso debe publicar también el frontend estático.
// En producción se activa por defecto; SERVE_FRONTEND permite forzarlo o desactivarlo.
export function shouldServeFrontend(): boolean {
  const flag = process.env.SERVE_FRONTEND?.trim().toLowerCase();
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  if (flag) throw new Error('SERVE_FRONTEND debe ser true o false.');
  return process.env.NODE_ENV === 'production';
}

// Devuelve la URL que el navegador usa para llamar al API.
// `/api` funciona con el frontend y el API servidos desde el mismo origen.
export function getFrontendApiBaseUrl(): string {
  const configured = process.env.FRONTEND_API_BASE_URL?.trim();
  if (!configured) return '/api';
  if (configured === '/api') return configured;
  if (!URL.canParse(configured)) {
    throw new Error('FRONTEND_API_BASE_URL debe ser /api o una URL HTTP(S) válida.');
  }
  const api = new URL(configured);
  if (!['http:', 'https:'].includes(api.protocol)) {
    throw new Error('FRONTEND_API_BASE_URL debe usar HTTP o HTTPS.');
  }
  if (api.username || api.password || api.search || api.hash) {
    throw new Error('FRONTEND_API_BASE_URL no puede incluir credenciales, query ni fragmento.');
  }
  if (process.env.NODE_ENV === 'production' && api.protocol !== 'https:') {
    throw new Error('FRONTEND_API_BASE_URL debe usar HTTPS en producción.');
  }
  return configured;
}

// Devuelve el coste de bcrypt; solo acepta valores entre 10 y 15 y usa 10 por defecto.
export function getBcryptSaltRounds(): number {
  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS || 10);
  return Number.isInteger(rounds) && rounds >= 10 && rounds <= 15 ? rounds : 10;
}

/** Credenciales necesarias para subir imágenes a Cloudinary. */
export interface CloudinaryConfig {
  // Nombre de la cuenta de Cloudinary.
  cloudName: string;
  // Clave pública de la API de Cloudinary.
  apiKey: string;
  // Secreto de la API; nunca debe llegar al navegador.
  apiSecret: string;
}

// Reúne las credenciales de Cloudinary o devuelve null si falta alguna.
export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

// Indica dónde se guardan las imágenes: MongoDB (por defecto) o Cloudinary.
export function getMediaStorage(): 'mongo' | 'cloudinary' {
  const provider = process.env.MEDIA_STORAGE?.trim() || 'mongo';
  if (provider !== 'mongo' && provider !== 'cloudinary') {
    throw new Error('MEDIA_STORAGE debe ser mongo o cloudinary.');
  }
  return provider;
}

// Prepara la configuración del correo de recuperación y devuelve null si está incompleta.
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
    // Configuración completa por SMTP.
    return { provider: 'smtp' as const, smtp, from, frontendUrl };
  }
  const apiKey = process.env.RESEND_API_KEY?.trim();
  // Alternativa por Resend cuando no hay SMTP.
  return apiKey ? { provider: 'resend' as const, apiKey, from, frontendUrl } : null;
}

// Valida al arrancar que estén todas las variables necesarias para fallar cuanto antes.
export function validateEnv(): { port: number } {
  const port = getPort();
  getMongoUri();
  getJwtSecret();
  if (getMediaStorage() === 'cloudinary' && !getCloudinaryConfig()) {
    throw new Error('MEDIA_STORAGE=cloudinary requiere configurar las credenciales de Cloudinary.');
  }
  return { port };
}
