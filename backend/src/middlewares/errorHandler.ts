import type { ErrorRequestHandler, RequestHandler } from 'express';

export class ErrorHandler {
  // Rutas inexistentes: JSON en lugar de la página HTML de Express
  public static notFound: RequestHandler = (_req, res) => {
    res.status(404).json({ error: 'Recurso no encontrado.' });
  };

  // Manejador global: nunca envía stack traces ni rutas del servidor al cliente
  public static handle: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;

    if (err?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'El cuerpo de la solicitud no es un JSON válido.' });
      return;
    }
    if (err?.type === 'entity.too.large') {
      res.status(413).json({ error: 'La solicitud es demasiado grande.' });
      return;
    }
    if (status >= 500) {
      console.error('Error no controlado:', err);
      res.status(500).json({ error: 'Error interno del servidor.' });
      return;
    }
    res.status(status).json({ error: 'La solicitud no es válida.' });
  };
}
