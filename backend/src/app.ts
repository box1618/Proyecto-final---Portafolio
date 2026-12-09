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

const app = express();
app.set('trust proxy', getTrustedProxyHops());

// En producción, el proxy del mismo origen no necesita CORS.
const allowOrigin = getAllowOrigin();
const corsOptions = allowOrigin
  ? { origin: allowOrigin.split(',').map((origin) => origin.trim()).filter(Boolean) }
  : process.env.NODE_ENV === 'production' ? { origin: false } : {};

app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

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

app.use('/api/users', userRoutes);
app.use('/api/commissions', commissionRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/media', mediaRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
