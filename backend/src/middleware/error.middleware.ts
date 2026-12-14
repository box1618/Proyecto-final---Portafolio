import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../utils/httpError';

// Responde 404 cuando la ruta solicitada no existe.
export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Recurso no encontrado.' });
};

// Captura todos los errores y responde con el código adecuado sin exponer detalles internos.
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  // Evita escribir una segunda respuesta si la ruta ya respondió.
  if (res.headersSent) return;

  // Los errores controlados ya traen un código y un mensaje seguros.
  if (error instanceof HttpError) {
    if (error.status >= 500) {
      console.error('Error controlado:', error);
    }
    res.status(error.status).json({ error: error.message });
    return;
  }

  // Un JSON mal formado se responde como error del cliente.
  if (isBadJson(error)) {
    res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido.' });
    return;
  }

  // Un cuerpo demasiado grande no debe llegar al controlador.
  if (isPayloadTooLarge(error)) {
    res.status(413).json({ error: 'La solicitud es demasiado grande.' });
    return;
  }

  // Registra el detalle solo en el servidor.
  console.error('Error no controlado:', error);
  res.status(500).json({ error: 'Error interno del servidor.' });
};

// Comprueba si el error se debe a un JSON mal formado.
function isBadJson(error: unknown): boolean {
  return error instanceof SyntaxError &&
    'status' in error &&
    (error as { status?: unknown }).status === 400;
}

// Comprueba si el error se debe a un cuerpo de petición demasiado grande.
function isPayloadTooLarge(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'type' in error &&
    (error as { type?: unknown }).type === 'entity.too.large'
  );
}
