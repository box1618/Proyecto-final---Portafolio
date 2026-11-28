import express, { type Express, type Router } from 'express';
import type { Server as HttpServer } from 'node:http';
import cors from 'cors';
import helmet from 'helmet';
import { ErrorHandler } from './middlewares/errorHandler';

type ServerOptions = {
  port: number;
  routes: Router;
  origin?: string | undefined;
};

export class Server {
  private readonly port: number;
  private readonly server: Express;

  constructor(options: ServerOptions) {
    this.port = options.port;
    this.server = express();

    // middleware
    this.server.use(helmet());
    // Sin ALLOW_ORIGIN se permite cualquier origen (desarrollo); en producción debe configurarse
    this.server.use(cors(options.origin ? { origin: options.origin.split(',').map(o => o.trim()) } : {}));
    this.server.use(express.json({ limit: '10kb' }));

    this.server.get('/api/health', (_req, res) => {
      res.status(200).json({ status: 'ok' });
    });
    this.server.use('/api', options.routes);

    this.server.use(ErrorHandler.notFound);
    this.server.use(ErrorHandler.handle);
  }

  // La app de Express sin escuchar en un puerto; la usan las pruebas
  public get app(): Express {
    return this.server;
  }

  public start(): HttpServer {
    return this.server.listen(this.port, () => {
      console.log(`Servidor corriendo en el puerto ${this.port}`);
    });
  }
}
