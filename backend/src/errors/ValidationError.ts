// Error lanzado por los DTOs cuando los datos de entrada no son válidos; los controladores lo traducen a HTTP 400
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}
