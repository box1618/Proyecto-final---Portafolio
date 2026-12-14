import express from 'express';
import path from 'node:path';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import userRoutes from './routes/user.routes';
import commissionRoutes from './routes/commission.routes';
import serviceRoutes from './routes/service.routes';
import mediaRoutes from './routes/media.routes';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import {
  getAllowOrigin,
  getFrontendApiBaseUrl,
  getTrustedProxyHops,
  loadEnv,
  shouldServeFrontend
} from './conf/env';

loadEnv();

// Aplicación Express que agrupa middleware, API y, en producción, el frontend.
const app = express();
// Confía en los proxies indicados para leer bien la IP del cliente.
app.set('trust proxy', getTrustedProxyHops());

// En producción, un proxy del mismo origen hace innecesario CORS.
const allowOrigin = getAllowOrigin();
const corsOptions = allowOrigin
  ? { origin: allowOrigin.split(',').map((origin) => origin.trim()).filter(Boolean) }
  : process.env.NODE_ENV === 'production' ? { origin: false } : {};

// Decide si el frontend se publica desde este mismo proceso.
const servesFrontend = shouldServeFrontend();
// URL del API que recibirá el navegador; `/api` usa el mismo origen.
const frontendApiBaseUrl = servesFrontend ? getFrontendApiBaseUrl() : '/api';
// Orígenes externos permitidos para las peticiones del navegador.
const connectSources = ["'self'"];
if (frontendApiBaseUrl !== '/api') connectSources.push(new URL(frontendApiBaseUrl).origin);

// Cabeceras de seguridad y política de contenido compatible con las páginas.
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      // Iconos de Font Awesome y tipografías de Google Fonts.
      styleSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com', 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'data:', 'https://cdnjs.cloudflare.com', 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: connectSources,
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      // La plataforma ya sirve HTTPS; desactivarlo evita romper pruebas locales.
      upgradeInsecureRequests: null
    }
  }
}));
// Habilita CORS solo para los orígenes configurados.
app.use(cors(corsOptions));
// Acepta cuerpos JSON pequeños y rechaza los que exceden el límite.
app.use(express.json({ limit: '32kb' }));

// Comprueba que el proceso esté vivo sin consultar la base de datos.
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Comprueba que la API y MongoDB estén listos para recibir tráfico.
app.get('/api/ready', async (_req, res) => {
  try {
    if (!mongoose.connection.db || mongoose.connection.readyState !== 1) {
      return res.status(503).json({ status: 'unavailable' });
    }
    await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 2000 });
    return res.status(200).json({ status: 'ready' });
  } catch {
    return res.status(503).json({ status: 'unavailable' });
  }
});

// Rutas de cuentas, sesiones y perfiles.
app.use('/api/users', userRoutes);
// Rutas de solicitudes de comisión.
app.use('/api/commissions', commissionRoutes);
// Rutas del catálogo de servicios.
app.use('/api/services', serviceRoutes);
// Rutas de imágenes públicas y privadas.
app.use('/api/media', mediaRoutes);

// Publica el frontend y las imágenes desde este mismo proceso cuando está integrado.
if (servesFrontend) {
  // Rutas absolutas válidas tanto desde src/ con ts-node como desde dist/.
  const frontendDir = path.resolve(__dirname, '../../frontend');
  const imagesDir = path.resolve(__dirname, '../../images');

  // Genera la configuración del navegador con la URL real del API.
  app.get('/js/config.js', (_req, res) => {
    res.set('Cache-Control', 'no-store')
      .type('application/javascript')
      .send(`window.ARTFOLIO_CONFIG = ${JSON.stringify({ apiBaseUrl: frontendApiBaseUrl })};`);
  });

  // Publica las imágenes locales compartidas por el frontend y los datos de ejemplo.
  app.use('/images', express.static(imagesDir, { maxAge: '7d' }));

  // Solo se publican los recursos del navegador, no el servidor local ni las pruebas.
  app.get(['/', '/index.html'], (_req, res) => {
    res.set('Cache-Control', 'no-cache').sendFile(path.join(frontendDir, 'index.html'));
  });
  for (const dir of ['pages', 'css', 'js']) {
    app.use(`/${dir}`, express.static(path.join(frontendDir, dir)));
  }
}

// Responde 404 solo a las rutas del API; el frontend conserva su propio 404.
app.use('/api', notFoundHandler);
// Convierte los errores en respuestas JSON seguras.
app.use(errorHandler);

export default app;
