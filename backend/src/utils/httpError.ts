// Error con un código HTTP y un mensaje apto para enviar al cliente.
// Cualquier error que no sea HttpError se trata como un 500 inesperado.
export class HttpError extends Error {
  // Crea un error con código HTTP y un mensaje que puede mostrarse al usuario.
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}
