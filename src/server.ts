import { Server } from 'node:http';
import { createAppFromClients } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { getEnv } from './config/env';
import { initializeFirebase } from './config/firebase';
import { logger } from './shared/logger/logger';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const sanitizeMessage = (msg: string): string => {
  return msg.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[REDACTED_URL]');
};

const startServer = async (): Promise<void> => {
  const env = getEnv();
  const prisma = await connectDatabase();
  const firestore = initializeFirebase();

  const app = createAppFromClients(prisma, firestore);

  const server: Server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, 'Server started successfully');
  });

  let isShuttingDown = false;

  const shutdown = async (signal: string): Promise<void> => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;

    logger.info({ signal }, 'Shutting down server gracefully');

    const forceExitTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExitTimer.unref();

    server.close(async (closeErr) => {
      clearTimeout(forceExitTimer);

      if (closeErr) {
        logger.error({ errorName: closeErr.name }, 'Error closing HTTP server');
      }

      try {
        await disconnectDatabase();
        process.exit(closeErr ? 1 : 0);
      } catch (dbErr) {
        logger.error(
          { errorName: dbErr instanceof Error ? dbErr.name : 'UnknownError' },
          'Error disconnecting PostgreSQL during shutdown',
        );
        process.exit(1);
      }
    });
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  process.on('unhandledRejection', (reason) => {
    logger.error(
      { errorName: reason instanceof Error ? reason.name : 'UnhandledRejection' },
      'Unhandled promise rejection detected',
    );
    void shutdown('unhandledRejection');
  });

  process.on('uncaughtException', (err) => {
    logger.error({ errorName: err.name }, 'Uncaught exception detected');
    void shutdown('uncaughtException');
  });
};

startServer().catch(async (err: unknown) => {
  logger.error(
    {
      errorName: err instanceof Error ? err.name : 'StartupError',
      detail: err instanceof Error ? sanitizeMessage(err.message) : 'Failed to start server',
    },
    'Failed to start server',
  );
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
