import type { RequestHandler } from 'express';
import multer from 'multer';

// Tamaño máximo permitido para cada imagen (5 MB).
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// Recibe varias imágenes en el campo "images" (5 MB cada una) y responde 400 si alguna no es válida.
export function imageArrayUpload(maxFiles: number): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMAGE_BYTES, files: maxFiles, fields: 0, parts: maxFiles + 1 },
    fileFilter: (_req, file, callback) => {
      if (!file.mimetype.startsWith('image/')) {
        callback(new Error('Solo se permiten archivos de imagen.'));
        return;
      }
      callback(null, true);
    }
  }).array('images', maxFiles);

  return (req, res, next) => {
    upload(req, res, (error: unknown) => {
      if (!error) {
        next();
        return;
      }
      let message = error instanceof Error ? error.message : 'No se pudo procesar la imagen.';
      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') message = 'Cada imagen debe pesar 5 MB o menos.';
        if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
          message = `Puedes subir máximo ${maxFiles} imágenes.`;
        }
      }
      res.status(400).json({ error: message });
    });
  };
}
