import app from './app';
import { connectDB } from './conf/dbConnection';
import { loadEnv, validateEnv } from './conf/env';

// Carga el entorno, valida la configuración, conecta con MongoDB e inicia el servidor.
async function startServer(): Promise<void> {
  // Carga las variables de entorno antes de validar la configuración.
  loadEnv();
  // Falla al arrancar si falta alguna variable obligatoria.
  const { port } = validateEnv();

  // Establece la conexión con MongoDB antes de aceptar tráfico.
  await connectDB();
  // Inicia el servidor HTTP en el puerto configurado.
  app.listen(port, () => {
    console.log(`Servidor corriendo en el puerto ${port}`);
  });
}

// Si el arranque falla, registra el error y termina con código distinto de cero.
void startServer().catch((error: unknown) => {
  console.error('No se pudo iniciar el servidor:', error);
  process.exitCode = 1;
});
