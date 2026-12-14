import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../utils/httpError';

//esta funcion responde 404 cuando la ruta no existe
export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Recurso no encontrado.' });
};

//esta funcion atrapa todos los errores y responde con el codigo correcto sin mostrar detalles internos
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (res.headersSent) return;

  if (error instanceof HttpError) {
    if (error.status >= 500) {
      console.error('Error controlado:', error);
    }
    res.status(error.status).json({ error: error.message });
    return;
  }

  if (isBadJson(error)) {
    res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido.' });
    return;
  }

  if (isPayloadTooLarge(error)) {
    res.status(413).json({ error: 'La solicitud es demasiado grande.' });
    return;
  }

  console.error('Error no controlado:', error);
  res.status(500).json({ error: 'Error interno del servidor.' });
};

//esta funcion revisa si el error fue por un json mal escrito
function isBadJson(error: unknown): boolean {
  return error instanceof SyntaxError &&
    'status' in error &&
    (error as { status?: unknown }).status === 400;
}

//esta funcion revisa si el error fue porque el cuerpo de la peticion es muy grande
function isPayloadTooLarge(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'type' in error &&
    (error as { type?: unknown }).type === 'entity.too.large'
  );
}
