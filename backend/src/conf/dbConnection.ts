// Configuración de la conexión a MongoDB mediante Mongoose.
import mongoose from 'mongoose';
import { getMongoUri } from './env';

// Conecta con MongoDB usando la URI definida en las variables de entorno.
export const connectDB = async () => {
  // Abre la conexión y conserva el host para el mensaje de arranque.
  const conn = await mongoose.connect(getMongoUri());
  console.log(`MongoDB conectado: ${conn.connection.host}`);
};
