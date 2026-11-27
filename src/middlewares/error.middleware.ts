import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import Joi from 'joi';
import { AppError, ErrorDetail } from '../shared/errors/AppError';
import { logger } from '../shared/logger/logger';
import { sendError } from '../shared/utils/response';
import { formatJoiErrors } from '../shared/utils/validation';

interface MappedError {
  statusCode: number;
  message: string;
  errors: ErrorDetail[];
}

interface FirestoreLikeError {
  code: string | number;
  message?: string;
}

const isFirestoreError = (err: unknown): err is FirestoreLikeError => {
  if (typeof err !== 'object' || err === null || !('code' in err)) {
    return false;
  }
  const code = (err as { code: unknown }).code;
  return typeof code === 'string' || typeof code === 'number';
};

const mapPrismaError = (
  err: Prisma.PrismaClientKnownRequestError,
): MappedError => {
  switch (err.code) {
    case 'P2002':
      return {
        statusCode: 409,
        message: 'Resource conflict: duplicate record',
        errors: [],
      };
    case 'P2025':
      return {
        statusCode: 404,
        message: 'Requested record was not found',
        errors: [],
      };
    case 'P2003':
      return {
        statusCode: 400,
        message: 'Referenced resource does not exist',
        errors: [],
      };
    case 'P2023':
      return {
        statusCode: 400,
        message: 'Invalid identifier format',
        errors: [],
      };
    default:
      return {
        statusCode: 500,
        message: 'Database operation failed',
        errors: [],
      };
  }
};

const mapFirestoreError = (err: FirestoreLikeError): MappedError | null => {
  const normalizedCode = String(err.code).toLowerCase();

  switch (normalizedCode) {
    case '5':
    case 'not-found':
      return {
        statusCode: 404,
        message: 'Requested document was not found',
        errors: [],
      };
    case '3':
    case 'invalid-argument':
      return {
        statusCode: 400,
        message: 'Invalid request data',
        errors: [],
      };
    case '7':
    case 'permission-denied':
      return {
        statusCode: 500,
        message: 'Firestore service permission or configuration error',
        errors: [],
      };
    case '6':
    case 'already-exists':
      return {
        statusCode: 409,
        message: 'Resource already exists',
        errors: [],
      };
    case '9':
    case '10':
    case 'failed-precondition':
    case 'aborted':
      return {
        statusCode: 409,
        message: 'Operation conflict, please retry',
        errors: [],
      };
    case '4':
    case '14':
    case '16':
    case 'deadline-exceeded':
    case 'unavailable':
    case 'unauthenticated':
      return {
        statusCode: 500,
        message: 'Firestore service error',
        errors: [],
      };
    default:
      return null;
  }
};

const resolveError = (err: unknown): MappedError => {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      message: err.message,
      errors: err.errors,
    };
  }

  if (Joi.isError(err)) {
    return {
      statusCode: 400,
      message: 'Validation failed',
      errors: formatJoiErrors(err),
    };
  }

  if (err instanceof SyntaxError && 'body' in err) {
    return {
      statusCode: 400,
      message: 'Invalid JSON payload',
      errors: [],
    };
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return mapPrismaError(err);
  }

  if (
    err instanceof Prisma.PrismaClientValidationError ||
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientRustPanicError
  ) {
    return {
      statusCode: 500,
      message: 'Database service error',
      errors: [],
    };
  }

  if (isFirestoreError(err)) {
    const mapped = mapFirestoreError(err);
    if (mapped) {
      return mapped;
    }
  }

  return {
    statusCode: 500,
    message: 'Internal server error',
    errors: [],
  };
};

export const errorMiddleware = (
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const mapped = resolveError(err);

  const requestPath = (req.originalUrl ?? req.path).split('?')[0] || req.path;

  const errorMeta = {
    requestId: res.getHeader('x-request-id'),
    method: req.method,
    path: requestPath,
    statusCode: mapped.statusCode,
    errorName: err instanceof Error ? err.name : 'UnknownError',
    errorCode: isFirestoreError(err) ? err.code : undefined,
    detail:
      mapped.statusCode >= 500 && err instanceof Error
        ? err.message
        : undefined,
  };

  if (mapped.statusCode >= 500) {
    logger.error(errorMeta, mapped.message);
  } else {
    logger.warn(errorMeta, mapped.message);
  }

  sendError(res, mapped.statusCode, mapped.message, mapped.errors);
};
