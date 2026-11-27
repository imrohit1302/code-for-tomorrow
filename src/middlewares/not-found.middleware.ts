import { Request, Response } from 'express';
import { sendError } from '../shared/utils/response';

export const notFoundMiddleware = (_req: Request, res: Response): void => {
  sendError(res, 404, 'Route not found');
};
