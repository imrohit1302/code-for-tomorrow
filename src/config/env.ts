import dotenv from 'dotenv';
import Joi from 'joi';
import { formatJoiErrors } from '../shared/utils/validation';

dotenv.config({ quiet: true });

export type NodeEnv = 'development' | 'test' | 'production';
export type LogLevel =
  | 'fatal'
  | 'error'
  | 'warn'
  | 'info'
  | 'debug'
  | 'trace'
  | 'silent';

export interface EnvConfig {
  NODE_ENV: NodeEnv;
  PORT: number;
  LOG_LEVEL?: LogLevel;
  DATABASE_URL: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  FIREBASE_SERVICE_ACCOUNT_PATH?: string;
  GOOGLE_APPLICATION_CREDENTIALS?: string;
  FIRESTORE_EMULATOR_HOST?: string;
}

const envSchema = Joi.object<EnvConfig>({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().integer().min(1).max(65535).empty('').default(3000),
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .empty('')
    .optional(),
  DATABASE_URL: Joi.string().trim().min(1).required().messages({
    'string.empty': 'DATABASE_URL is required',
    'any.required': 'DATABASE_URL is required',
  }),
  FIREBASE_PROJECT_ID: Joi.string().trim().min(1).empty('').optional(),
  FIREBASE_CLIENT_EMAIL: Joi.string().trim().email().empty('').optional(),
  FIREBASE_PRIVATE_KEY: Joi.string().min(1).empty('').optional(),
  FIREBASE_SERVICE_ACCOUNT_PATH: Joi.string().trim().min(1).empty('').optional(),
  GOOGLE_APPLICATION_CREDENTIALS: Joi.string().trim().min(1).empty('').optional(),
  FIRESTORE_EMULATOR_HOST: Joi.string().trim().min(1).empty('').optional(),
})
  .unknown(true)
  .custom((value: EnvConfig, helpers) => {
    const hasEnvCredentials = Boolean(
      value.FIREBASE_PROJECT_ID &&
        value.FIREBASE_CLIENT_EMAIL &&
        value.FIREBASE_PRIVATE_KEY,
    );
    const hasPartialEnvCredentials = Boolean(
      (value.FIREBASE_PROJECT_ID ||
        value.FIREBASE_CLIENT_EMAIL ||
        value.FIREBASE_PRIVATE_KEY) &&
        !hasEnvCredentials,
    );

    if (hasPartialEnvCredentials) {
      return helpers.message({
        custom:
          'FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY must all be provided together',
      });
    }

    const hasAnyFirebaseConfig = Boolean(
      hasEnvCredentials ||
        value.FIREBASE_SERVICE_ACCOUNT_PATH ||
        value.GOOGLE_APPLICATION_CREDENTIALS ||
        value.FIRESTORE_EMULATOR_HOST,
    );

    if (!hasAnyFirebaseConfig) {
      return helpers.message({
        custom:
          'Firebase configuration is missing. Provide FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY, FIREBASE_SERVICE_ACCOUNT_PATH, GOOGLE_APPLICATION_CREDENTIALS, or FIRESTORE_EMULATOR_HOST.',
      });
    }

    return value;
  });

let cachedEnv: EnvConfig | null = null;

export const parseEnv = (rawEnv: NodeJS.ProcessEnv = process.env): EnvConfig => {
  const { error, value } = envSchema.validate(rawEnv, {
    abortEarly: false,
    convert: true,
  });

  if (error) {
    const formatted = formatJoiErrors(error)
      .map((item) => item.message)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  return {
    NODE_ENV: value.NODE_ENV,
    PORT: value.PORT,
    LOG_LEVEL: value.LOG_LEVEL,
    DATABASE_URL: value.DATABASE_URL,
    FIREBASE_PROJECT_ID: value.FIREBASE_PROJECT_ID,
    FIREBASE_CLIENT_EMAIL: value.FIREBASE_CLIENT_EMAIL,
    FIREBASE_PRIVATE_KEY: value.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    FIREBASE_SERVICE_ACCOUNT_PATH: value.FIREBASE_SERVICE_ACCOUNT_PATH,
    GOOGLE_APPLICATION_CREDENTIALS: value.GOOGLE_APPLICATION_CREDENTIALS,
    FIRESTORE_EMULATOR_HOST: value.FIRESTORE_EMULATOR_HOST,
  };
};

export const getEnv = (): EnvConfig => {
  if (!cachedEnv) {
    cachedEnv = parseEnv();
  }
  return cachedEnv;
};

export const resetEnvCache = (): void => {
  cachedEnv = null;
};
