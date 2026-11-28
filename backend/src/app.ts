// Punto de entrada: carga variables de entorno, conecta MongoDB y arranca el Server
import dotenv from 'dotenv';
import path from 'node:path';
import mongoConnection from './conf/mongo.connection';
import { AppRoutes } from './routes';
import { Server } from './server';

dotenv.config({ path: path.resolve(__dirname, '../src/.env') });

const port = Number(process.env.PORT || 3000);
const origin = process.env.ALLOW_ORIGIN;

async function main(): Promise<void> {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT debe ser un número entre 1 y 65535');
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres');
  }

  await mongoConnection.connect();
  const server = new Server({ port, routes: AppRoutes.router, origin });
  server.start();
}

main().catch((error: unknown) => {
  console.error('No se pudo iniciar el servidor:', error);
  process.exit(1);
});
