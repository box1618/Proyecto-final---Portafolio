import { Schema, model } from 'mongoose';

// Cada imagen ocupa su propio documento. El máximo de 5 MB queda por debajo del límite BSON de 16 MB.
const mediaImageSchema = new Schema({
  _id: { type: String, required: true },
  data: { type: Buffer, required: true },
  format: { type: String, required: true, enum: ['jpeg', 'png', 'webp', 'gif'] },
  visibility: { type: String, required: true, enum: ['public', 'private'] }
}, { timestamps: { createdAt: true, updatedAt: false } });

export const MediaImageModel = model('MediaImage', mediaImageSchema);
