import { Response } from 'express';
import { ErrorDetail } from '../errors/AppError';

export interface SuccessResponse<T> {
  success: true;
  message: string;
  data: T;
}

export interface ErrorResponse {
  success: false;
  message: string;
  errors: ErrorDetail[];
}

export const sendSuccess = <T>(
  res: Response,
  statusCode: number,
  message: string,
  data: T,
): void => {
  const payload: SuccessResponse<T> = {
    success: true,
    message,
    data,
  };
  res.status(statusCode).json(payload);
};

export const sendError = (
  res: Response,
  statusCode: number,
  message: string,
  errors: ErrorDetail[] = [],
): void => {
  const payload: ErrorResponse = {
    success: false,
    message,
    errors,
  };
  res.status(statusCode).json(payload);
};
