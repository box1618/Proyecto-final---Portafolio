//archivo de configuración de la conexión a la base de datos, establece la conexión con MongoDB usando Mongoose
import mongoose from 'mongoose';
import { getMongoUri } from './env';

//esta funcion se conecta a la base de datos de mongodb con la uri del .env
export const connectDB = async () => {
  const conn = await mongoose.connect(getMongoUri());
  console.log(`MongoDB conectado: ${conn.connection.host}`);
};
