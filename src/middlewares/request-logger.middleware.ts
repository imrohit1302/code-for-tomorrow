import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { logger } from '../shared/logger/logger';

export const requestLoggerMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  const incomingId = req.header('x-request-id');
  const requestId =
    incomingId && incomingId.trim().length > 0 ? incomingId.trim() : randomUUID();

  res.setHeader('x-request-id', requestId);

  const requestPath = (req.originalUrl ?? req.path).split('?')[0] || req.path;
  const startNs = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs =
      Number(process.hrtime.bigint() - startNs) / 1_000_000;

    logger.debug(
      {
        requestId,
        method: req.method,
        path: requestPath,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      },
      'HTTP request completed',
    );
  });

  next();
};
