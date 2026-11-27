import { Prisma } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError';
import { logger } from '../../shared/logger/logger';
import { ChatRepository } from '../chat/chat.repository';
import { UserEntity, UserRepository } from './user.repository';
import { CreateUserInput, UserChatItem, UserRecord } from './user.types';

const toUserRecord = (user: UserEntity): UserRecord => ({
  id: user.id,
  name: user.name,
  email: user.email,
  createdAt: user.createdAt.toISOString(),
  updatedAt: user.updatedAt.toISOString(),
});

export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly chatRepository: ChatRepository,
  ) {}

  async createUser(input: CreateUserInput): Promise<UserRecord> {
    try {
      const created = await this.userRepository.create(input);
      logger.info({ userId: created.id }, 'User created');
      return toUserRecord(created);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw AppError.conflict('User with this email already exists');
      }
      throw error;
    }
  }

  async listUserChats(userId: string): Promise<UserChatItem[]> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw AppError.notFound('User not found');
    }

    const chats = await this.chatRepository.findChatsByUserId(userId);
    logger.debug({ userId, chatCount: chats.length }, 'User chats retrieved');

    return chats.map((chat) => ({
      chatId: chat.id,
      type: chat.type,
      name: chat.name,
      memberIds: chat.memberIds,
      createdAt: chat.createdAt.toISOString(),
      updatedAt: chat.updatedAt.toISOString(),
    }));
  }
}
