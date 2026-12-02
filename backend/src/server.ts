import app from './app';
import { connectDB } from './conf/dbConnection';
import { loadEnv, validateEnv } from './conf/env';

async function startServer(): Promise<void> {
  loadEnv();
  const { port } = validateEnv();

  await connectDB();
  app.listen(port, () => {
    console.log(`Servidor corriendo en el puerto ${port}`);
  });
}

void startServer().catch((error: unknown) => {
  console.error('No se pudo iniciar el servidor:', error);
  process.exitCode = 1;
});
