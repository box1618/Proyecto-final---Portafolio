// Conexión a MongoDB con Mongoose, encapsulada en una clase (equivalente a SequelizeConnection del profesor)
import mongoose from 'mongoose';

export class MongoConnection {
  public async connect(uri = process.env.MONGO_URI): Promise<void> {
    if (!uri) {
      throw new Error('La variable de entorno MONGO_URI no está definida');
    }
    const conn = await mongoose.connect(uri);
    console.log(`MongoDB conectado: ${conn.connection.host}`);
  }

  public async disconnect(): Promise<void> {
    await mongoose.disconnect();
  }
}

const mongoConnection = new MongoConnection();

export default mongoConnection;
