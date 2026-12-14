import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import userRoutes from './routes/user.routes';
import commissionRoutes from './routes/commission.routes';
import serviceRoutes from './routes/service.routes';
import mediaRoutes from './routes/media.routes';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { getAllowOrigin, getTrustedProxyHops, loadEnv } from './conf/env';

loadEnv();

// Aplicación Express que agrupa middleware y rutas de la API.
const app = express();
// Confía en los proxies indicados para leer bien la IP del cliente.
app.set('trust proxy', getTrustedProxyHops());

// En producción, un proxy del mismo origen hace innecesario CORS.
const allowOrigin = getAllowOrigin();
const corsOptions = allowOrigin
  ? { origin: allowOrigin.split(',').map((origin) => origin.trim()).filter(Boolean) }
  : process.env.NODE_ENV === 'production' ? { origin: false } : {};

// Cabeceras de seguridad recomendadas para todas las respuestas.
app.use(helmet());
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

// Responde 404 a cualquier ruta no registrada.
app.use(notFoundHandler);
// Convierte los errores en respuestas JSON seguras.
app.use(errorHandler);

export default app;
