/**
 * Error with an HTTP status and a message that is safe to send to the client.
 * Anything that is not an HttpError is treated as an unexpected 500.
 */
export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}
