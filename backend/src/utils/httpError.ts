//error con un codigo http y un mensaje que si se le puede mandar al cliente
//cualquier error que no sea HttpError se trata como un 500 inesperado
export class HttpError extends Error {
  //esta funcion crea un error con codigo http y un mensaje que si se le puede mostrar al usuario
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}
