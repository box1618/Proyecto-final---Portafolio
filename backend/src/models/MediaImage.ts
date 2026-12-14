import { Schema, model } from 'mongoose';

// Cada imagen ocupa su propio documento; el límite de 5 MB queda por debajo de los 16 MB de MongoDB.
const mediaImageSchema = new Schema({
  // Identificador opaco usado en las URL de medios.
  _id: { type: String, required: true },
  // Contenido binario de la imagen.
  data: { type: Buffer, required: true },
  // Formato real de la imagen, validado al subirla.
  format: { type: String, required: true, enum: ['jpeg', 'png', 'webp', 'gif'] },
  // Define si la imagen es pública o requiere enlace firmado.
  visibility: { type: String, required: true, enum: ['public', 'private'] }
}, { timestamps: { createdAt: true, updatedAt: false } });

// Modelo de Mongoose que representa la colección de imágenes.
export const MediaImageModel = model('MediaImage', mediaImageSchema);
