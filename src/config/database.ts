import { PrismaClient } from '@prisma/client';
import { logger } from '../shared/logger/logger';
import { getEnv } from './env';

let prismaClient: PrismaClient | null = null;

export const getPrismaClient = (): PrismaClient => {
  if (!prismaClient) {
    const env = getEnv();

    const client = new PrismaClient({
      datasources: {
        db: {
          url: env.DATABASE_URL,
        },
      },
      log: [
        { emit: 'event', level: 'warn' },
        { emit: 'event', level: 'error' },
      ],
    });

    client.$on('warn', (event) => {
      logger.warn({ target: event.target }, event.message);
    });

    client.$on('error', (event) => {
      logger.error({ target: event.target }, 'PostgreSQL client error');
    });

    prismaClient = client;
  }

  return prismaClient;
};

export const connectDatabase = async (): Promise<PrismaClient> => {
  const client = getPrismaClient();
  await client.$connect();
  await client.$queryRaw`SELECT 1`;
  logger.info('PostgreSQL connected');
  return client;
};

export const disconnectDatabase = async (): Promise<void> => {
  if (!prismaClient) {
    return;
  }
  await prismaClient.$disconnect();
  prismaClient = null;
  logger.info('PostgreSQL disconnected');
};
