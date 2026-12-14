import { connectDB } from '../conf/dbConnection';
import { loadEnv } from '../conf/env';
import { UserModel } from '../models/User';

loadEnv();

//obras de dominio público (The Met Open Access), enmarcadas en la galería
const initialWorks = [
  {
    title: 'La gran ola de Kanagawa',
    category: 'Paisaje · Ukiyo-e',
    description: 'Estudio de la ola como masa viva: espuma, ritmo y la montaña inmóvil al fondo.',
    imageUrl: '/images/portfolio/ola-kanagawa.jpg',
    year: '1831',
    medium: 'Grabado en madera · Katsushika Hokusai'
  },
  {
    title: 'La muerte de Sócrates',
    category: 'Historia · Neoclasicismo',
    description: 'Composición teatral de gesto y luz para explorar el último instante antes de la calma.',
    imageUrl: '/images/portfolio/socrates.jpg',
    year: '1787',
    medium: 'Óleo sobre lienzo · Jacques-Louis David'
  },
  {
    title: 'Los segadores',
    category: 'Escena costumbrista · Renacimiento',
    description: 'La vida del campo como escenario coral: calor, trabajo y profundidad atmosférica.',
    imageUrl: '/images/portfolio/segadores.jpg',
    year: '1565',
    medium: 'Óleo sobre tabla · Pieter Bruegel el Viejo'
  },
  {
    title: 'La berceuse',
    category: 'Retrato · Postimpresionismo',
    description: 'Retrato íntimo construido con color puro, contornos firmes y una calma casi musical.',
    imageUrl: '/images/portfolio/berceuse.jpg',
    year: '1889',
    medium: 'Óleo sobre lienzo · Vincent van Gogh'
  }
];

//esta funcion carga obras de ejemplo en el portafolio de un artista
async function seedPortfolio(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Indica la cuenta que recibirá las muestras: npm run seed:portfolio -- correo@ejemplo.com');
  await connectDB();

  const artist = await UserModel.findOne({ email, role: { $in: ['artist', 'admin'] } });
  if (!artist) {
    throw new Error('No se encontró una cuenta de artista o administrador con ese correo.');
  }

  let insertedCount = 0;
  for (const work of initialWorks) {
    const result = await UserModel.updateOne(
      { _id: artist.id, 'portfolio.imageUrl': { $ne: work.imageUrl } },
      { $push: { portfolio: work } },
      { runValidators: true }
    );
    insertedCount += result.modifiedCount;
  }
  console.log(`Obras de muestra agregadas a ${artist.name}: ${insertedCount}.`);
}

void seedPortfolio()
  .catch((error: unknown) => {
    console.error('No se pudo inicializar el portafolio:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    const mongoose = await import('mongoose');
    await mongoose.disconnect();
  });
