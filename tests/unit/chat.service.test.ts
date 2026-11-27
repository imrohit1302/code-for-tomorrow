import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { ChatRepository } from '../../src/modules/chat/chat.repository';
import { ChatService } from '../../src/modules/chat/chat.service';
import { UserRepository } from '../../src/modules/user/user.repository';
import { AppError } from '../../src/shared/errors/AppError';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const CHAT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('ChatService Unit Tests', () => {
  it('recovers cleanly when concurrent creation hits a P2002 unique constraint violation', async () => {
    const userRepo = {
      findByIds: vi.fn().mockResolvedValue([{ id: USER_A }, { id: USER_B }]),
      findById: vi.fn(),
    } as unknown as UserRepository;

    const chatRepo = {
      findByPairKey: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: CHAT_ID }),
      createDirectChat: vi.fn().mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '6.19.3',
        }),
      ),
    } as unknown as ChatRepository;

    const service = new ChatService(chatRepo, userRepo);
    const result = await service.createOrGetChat({
      userAId: USER_B,
      userBId: USER_A,
    });

    expect(result).toEqual({ chatId: CHAT_ID, created: false });
    expect(chatRepo.findByPairKey).toHaveBeenCalledTimes(2);
    expect(chatRepo.findByPairKey).toHaveBeenCalledWith(`${USER_A}:${USER_B}`);
  });

  it('throws 403 when user exists but is not a member of the chat', async () => {
    const userRepo = {
      findById: vi.fn().mockResolvedValue({ id: USER_B }),
    } as unknown as UserRepository;

    const chatRepo = {
      findChatAccess: vi
        .fn()
        .mockResolvedValue({ chatExists: true, isMember: false }),
    } as unknown as ChatRepository;

    const service = new ChatService(chatRepo, userRepo);

    await expect(service.verifyChatAccess(CHAT_ID, USER_B)).rejects.toMatchObject(
      {
        statusCode: 403,
        message: 'User is not a member of this chat',
      },
    );
  });

  it('throws 404 when verifying access for an unknown user', async () => {
    const userRepo = {
      findById: vi.fn().mockResolvedValue(null),
    } as unknown as UserRepository;

    const chatRepo = {
      findChatAccess: vi
        .fn()
        .mockResolvedValue({ chatExists: true, isMember: false }),
    } as unknown as ChatRepository;

    const service = new ChatService(chatRepo, userRepo);

    await expect(service.verifyChatAccess(CHAT_ID, USER_B)).rejects.toBeInstanceOf(
      AppError,
    );
    await expect(service.verifyChatAccess(CHAT_ID, USER_B)).rejects.toMatchObject(
      {
        statusCode: 404,
        message: 'User not found',
      },
    );
  });
});
