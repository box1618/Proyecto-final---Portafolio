import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import userRoutes from './routes/user.routes';
import commissionRoutes from './routes/commission.routes';
import serviceRoutes from './routes/service.routes';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { getAllowOrigin, loadEnv } from './conf/env';

loadEnv();

const app = express();

// Si ALLOW_ORIGIN tiene valores, CORS queda restringido a esos orígenes.
const allowOrigin = getAllowOrigin();
const corsOptions = allowOrigin
  ? { origin: allowOrigin.split(',').map((origin) => origin.trim()).filter(Boolean) }
  : {};

app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api/users', userRoutes);
app.use('/api/commissions', commissionRoutes);
app.use('/api/services', serviceRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
