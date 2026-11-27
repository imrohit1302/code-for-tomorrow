import pino, { Logger } from 'pino';

const nodeEnv = process.env.NODE_ENV ?? 'development';

const defaultLevel =
  nodeEnv === 'test' ? 'silent' : nodeEnv === 'production' ? 'info' : 'debug';

const level =
  nodeEnv === 'test'
    ? process.env.TEST_LOG_LEVEL || 'silent'
    : process.env.LOG_LEVEL || defaultLevel;

const createLogger = (): Logger => {
  const baseOptions: pino.LoggerOptions = {
    level,
    redact: {
      paths: [
        'password',
        'privateKey',
        'private_key',
        'token',
        'authorization',
        'text',
        '*.password',
        '*.privateKey',
        '*.private_key',
        '*.token',
        '*.authorization',
        '*.text',
        'req.headers.authorization',
      ],
      censor: '[REDACTED]',
    },
  };

  if (nodeEnv === 'development') {
    return pino({
      ...baseOptions,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:yyyy-mm-dd HH:MM:ss',
          ignore: 'pid,hostname',
        },
      },
    });
  }

  return pino(baseOptions);
};

export const logger = createLogger();
