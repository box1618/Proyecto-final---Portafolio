import mongoose from 'mongoose';
import { connectDB } from '../conf/dbConnection';
import { loadEnv } from '../conf/env';
import { UserModel } from '../models/User';
import { ServiceListingModel } from '../models/ServiceListing';

//esta funcion le asigna a un artista los servicios viejos que no tienen dueño (con --apply)
async function assignLegacyServices() {
  loadEnv();
  const [email, mode] = process.argv.slice(2);
  if (!email || (mode && mode !== '--apply')) {
    throw new Error('Uso: npm run migrate:service-owners -- correo@ejemplo.com [--apply]');
  }
  await connectDB();
  const artist = await UserModel.findOne({
    email: email.trim().toLowerCase(),
    role: { $in: ['artist', 'admin'] }
  }).select('_id');
  if (!artist) throw new Error('No se encontró una cuenta de artista o administrador con ese correo.');

  const unassigned = { artistId: null };
  if (!mode) {
    console.log(`Servicios sin dueño que se asignarían a ${email}: ${await ServiceListingModel.countDocuments(unassigned)}.`);
    return;
  }
  const result = await ServiceListingModel.updateMany(unassigned, { $set: { artistId: artist._id } });
  console.log(`Servicios asignados a ${email}: ${result.modifiedCount}.`);
}

void assignLegacyServices()
  .catch((error: unknown) => {
    console.error('No se pudieron asignar los servicios:', error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
