import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import Joi from 'joi';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env';
import { errorMiddleware } from '../../src/middlewares/error.middleware';
import { uuidSchema } from '../../src/shared/utils/validation';

const createMockResponse = () => {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
    getHeader: vi.fn().mockReturnValue('req-123'),
  };
  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
};

const mockReq = {
  method: 'POST',
  path: '/chat/create',
} as Request;

describe('errorMiddleware & env configuration', () => {
  it('maps Prisma errors without leaking internal database details', () => {
    const res = createMockResponse();
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      'postgres://secret:password@host/db constraint detail',
      {
        code: 'P2002',
        clientVersion: '6.19.3',
      },
    );

    errorMiddleware(prismaError, mockReq, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Resource conflict: duplicate record',
      errors: [],
    });
  });

  it('maps Firestore errors and unexpected errors safely', () => {
    const firestoreRes = createMockResponse();
    errorMiddleware(
      { code: 'permission-denied', message: 'secret project path' },
      mockReq,
      firestoreRes,
      vi.fn(),
    );

    expect(firestoreRes.status).toHaveBeenCalledWith(500);
    expect(firestoreRes.json).toHaveBeenCalledWith({
      success: false,
      message: 'Firestore service permission or configuration error',
      errors: [],
    });

    const unknownRes = createMockResponse();
    errorMiddleware(
      new Error('Unexpected private key exposure'),
      mockReq,
      unknownRes,
      vi.fn(),
    );

    expect(unknownRes.status).toHaveBeenCalledWith(500);
    expect(unknownRes.json).toHaveBeenCalledWith({
      success: false,
      message: 'Internal server error',
      errors: [],
    });
  });

  it('formats Joi validation errors consistently', () => {
    const res = createMockResponse();
    const schema = Joi.object({ userAId: uuidSchema.required() });
    const { error } = schema.validate({ userAId: 'bad' }, { abortEarly: false });

    expect(error).toBeDefined();
    if (error) {
      errorMiddleware(error, mockReq, res, vi.fn());
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: 'Validation failed',
        errors: [
          {
            field: 'userAId',
            message: 'userAId must be a valid UUID',
          },
        ],
      });
    }
  });

  it('validates environment variables with Joi and unescapes private key newlines', () => {
    const parsed = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      FIREBASE_PROJECT_ID: 'demo-proj',
      FIREBASE_CLIENT_EMAIL: 'svc@demo-proj.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: 'line1\\nline2',
    });

    expect(parsed.PORT).toBe(8080);
    expect(parsed.FIREBASE_PRIVATE_KEY).toBe('line1\nline2');

    expect(() =>
      parseEnv({
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        FIREBASE_PROJECT_ID: 'only-project-id',
      }),
    ).toThrow(/Invalid environment configuration/);
  });
});
