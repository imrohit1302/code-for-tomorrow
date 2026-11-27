export interface ErrorDetail {
  field?: string;
  message: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errors: ErrorDetail[];
  public readonly isOperational: boolean;

  constructor(
    statusCode: number,
    message: string,
    errors: ErrorDetail[] = [],
    isOperational = true,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  static badRequest(message: string, errors: ErrorDetail[] = []): AppError {
    return new AppError(400, message, errors);
  }

  static unauthorized(message = 'Authentication required'): AppError {
    return new AppError(401, message);
  }

  static forbidden(message = 'Insufficient permissions'): AppError {
    return new AppError(403, message);
  }

  static notFound(
    message = 'Resource not found',
    errors: ErrorDetail[] = [],
  ): AppError {
    return new AppError(404, message, errors);
  }

  static conflict(message = 'Resource conflict'): AppError {
    return new AppError(409, message);
  }

  static internal(message = 'Internal server error'): AppError {
    return new AppError(500, message, [], false);
  }
}
