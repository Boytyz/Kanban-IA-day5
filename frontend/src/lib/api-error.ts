/**
 * A request the server refused. `message` is fit to show to the user.
 *
 * Kept apart from api.ts so that tests can mock every call in api.ts and still
 * throw real errors.
 */
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
