import { Schema, model } from 'mongoose';

//cada imagen ocupa su propio documento, el maximo de 5 MB queda por debajo del limite de 16 MB de mongodb
const mediaImageSchema = new Schema({
  _id: { type: String, required: true },
  data: { type: Buffer, required: true },
  format: { type: String, required: true, enum: ['jpeg', 'png', 'webp', 'gif'] },
  visibility: { type: String, required: true, enum: ['public', 'private'] }
}, { timestamps: { createdAt: true, updatedAt: false } });

export const MediaImageModel = model('MediaImage', mediaImageSchema);
