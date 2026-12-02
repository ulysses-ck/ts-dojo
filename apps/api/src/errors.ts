/** Errors that the HTTP layer knows how to serialize. */
export class ApiError extends Error {
  readonly status: number
  readonly details?: string[]

  constructor(status: number, message: string, details?: string[]) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

export function badRequest(message: string, details?: string[]): ApiError {
  return new ApiError(400, message, details)
}

export function notFound(message: string): ApiError {
  return new ApiError(404, message)
}

export function conflict(message: string): ApiError {
  return new ApiError(409, message)
}

export function forbidden(message: string): ApiError {
  return new ApiError(403, message)
}

export function badGateway(message: string): ApiError {
  return new ApiError(502, message)
}
