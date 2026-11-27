import { NextFunction, Request, RequestHandler, Response } from 'express';
import Joi from 'joi';
import { AppError, ErrorDetail } from '../shared/errors/AppError';
import { formatJoiErrors } from '../shared/utils/validation';

export interface RequestValidationSchemas {
  params?: Joi.ObjectSchema;
  query?: Joi.ObjectSchema;
  body?: Joi.ObjectSchema;
  headers?: Joi.ObjectSchema;
}

interface ValidatedStore {
  params?: unknown;
  query?: unknown;
  body?: unknown;
  headers?: unknown;
}

const VALIDATED_KEY = 'validated';

const JOI_OPTIONS: Joi.ValidationOptions = {
  abortEarly: false,
  convert: true,
  stripUnknown: true,
};

const getValidatedStore = (res: Response): ValidatedStore => {
  const existing = res.locals[VALIDATED_KEY] as ValidatedStore | undefined;
  if (existing) {
    return existing;
  }
  const created: ValidatedStore = {};
  res.locals[VALIDATED_KEY] = created;
  return created;
};

export const validateRequest = (
  schemas: RequestValidationSchemas,
): RequestHandler => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const errors: ErrorDetail[] = [];
    const store = getValidatedStore(res);

    if (schemas.params) {
      const result = schemas.params.validate(req.params ?? {}, JOI_OPTIONS);
      if (result.error) {
        errors.push(...formatJoiErrors(result.error));
      } else {
        store.params = result.value;
      }
    }

    if (schemas.query) {
      const result = schemas.query.validate(req.query ?? {}, JOI_OPTIONS);
      if (result.error) {
        errors.push(...formatJoiErrors(result.error));
      } else {
        store.query = result.value;
      }
    }

    if (schemas.headers) {
      const result = schemas.headers.validate(req.headers ?? {}, {
        ...JOI_OPTIONS,
        stripUnknown: false,
      });
      if (result.error) {
        errors.push(...formatJoiErrors(result.error));
      } else {
        store.headers = result.value;
      }
    }

    if (schemas.body) {
      const result = schemas.body.validate(req.body ?? {}, JOI_OPTIONS);
      if (result.error) {
        errors.push(...formatJoiErrors(result.error));
      } else {
        store.body = result.value;
        req.body = result.value;
      }
    }

    if (errors.length > 0) {
      next(AppError.badRequest('Validation failed', errors));
      return;
    }

    next();
  };
};

const readValidatedSegment = <T>(
  res: Response,
  segment: keyof ValidatedStore,
): T => {
  const value = getValidatedStore(res)[segment];
  if (value === undefined) {
    throw AppError.internal(`Request ${segment} was not validated`);
  }
  return value as T;
};

export const getValidatedParams = <T>(res: Response): T => {
  return readValidatedSegment<T>(res, 'params');
};

export const getValidatedQuery = <T>(res: Response): T => {
  return readValidatedSegment<T>(res, 'query');
};

export const getValidatedBody = <T>(res: Response): T => {
  return readValidatedSegment<T>(res, 'body');
};

export const getValidatedHeaders = <T>(res: Response): T => {
  return readValidatedSegment<T>(res, 'headers');
};
