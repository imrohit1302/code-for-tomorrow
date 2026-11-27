import { Prisma } from '@prisma/client';
import { AppError, ErrorDetail } from '../../shared/errors/AppError';
import { logger } from '../../shared/logger/logger';
import { UserRepository } from '../user/user.repository';
import { ChatRepository } from './chat.repository';
import {
  AddGroupMembersInput,
  CreateChatInput,
  CreateChatResult,
  CreateGroupChatInput,
  CreateGroupChatResult,
  GroupMembersResult,
  RemoveGroupMemberInput,
  RemoveGroupMemberResult,
} from './chat.types';

const buildOrderedPair = (
  userAId: string,
  userBId: string,
): readonly [string, string] => {
  return userAId < userBId ? [userAId, userBId] : [userBId, userAId];
};

const isUniqueConstraintError = (err: unknown): boolean => {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'
  );
};

export class ChatService {
  constructor(
    private readonly chatRepository: ChatRepository,
    private readonly userRepository: UserRepository,
  ) {}

  private async ensureUsersExist(userIds: readonly string[]): Promise<void> {
    const uniqueIds = Array.from(new Set(userIds));
    const existingUsers = await this.userRepository.findByIds(uniqueIds);
    const foundUserIds = new Set(existingUsers.map((user) => user.id));

    const missingErrors: ErrorDetail[] = uniqueIds
      .filter((id) => !foundUserIds.has(id))
      .map((id) => ({
        field: 'memberIds',
        message: `User ${id} not found`,
      }));

    if (missingErrors.length > 0) {
      throw AppError.notFound('One or more users were not found', missingErrors);
    }
  }

  async createOrGetChat(input: CreateChatInput): Promise<CreateChatResult> {
    const userAId = input.userAId.toLowerCase();
    const userBId = input.userBId.toLowerCase();

    if (userAId === userBId) {
      throw AppError.badRequest('Cannot create a chat with yourself', [
        { field: 'userBId', message: 'Must be different from userAId' },
      ]);
    }

    const existingUsers = await this.userRepository.findByIds([userAId, userBId]);
    const foundUserIds = new Set(existingUsers.map((user) => user.id));

    const missingErrors: ErrorDetail[] = [];
    if (!foundUserIds.has(userAId)) {
      missingErrors.push({ field: 'userAId', message: 'User not found' });
    }
    if (!foundUserIds.has(userBId)) {
      missingErrors.push({ field: 'userBId', message: 'User not found' });
    }

    if (missingErrors.length > 0) {
      throw AppError.notFound('One or more users were not found', missingErrors);
    }

    const orderedPair = buildOrderedPair(userAId, userBId);
    const pairKey = `${orderedPair[0]}:${orderedPair[1]}`;

    const existingChat = await this.chatRepository.findByPairKey(pairKey);
    if (existingChat) {
      logger.debug({ chatId: existingChat.id }, 'Returning existing 1:1 chat');
      return { chatId: existingChat.id, created: false };
    }

    try {
      const createdChat = await this.chatRepository.createDirectChat(
        pairKey,
        orderedPair,
      );
      logger.info({ chatId: createdChat.id }, 'Chat created successfully');
      return { chatId: createdChat.id, created: true };
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        const concurrentChat = await this.chatRepository.findByPairKey(pairKey);
        if (concurrentChat) {
          logger.info(
            { chatId: concurrentChat.id },
            'Resolved concurrent chat creation to existing chat',
          );
          return { chatId: concurrentChat.id, created: false };
        }
      }

      logger.error({ userAId, userBId }, 'Failed to create chat');
      throw err;
    }
  }

  async createGroupChat(
    input: CreateGroupChatInput,
  ): Promise<CreateGroupChatResult> {
    const normalizedAdminId = input.adminId?.toLowerCase();
    const uniqueMemberIds = Array.from(
      new Set([
        ...(normalizedAdminId ? [normalizedAdminId] : []),
        ...input.memberIds.map((id) => id.toLowerCase()),
      ]),
    );

    if (uniqueMemberIds.length < 2) {
      throw AppError.badRequest(
        'Group chat requires at least 2 distinct members',
        [{ field: 'memberIds', message: 'Provide at least 2 unique user IDs' }],
      );
    }

    const adminId = normalizedAdminId ?? uniqueMemberIds[0]!;
    await this.ensureUsersExist(uniqueMemberIds);

    const createdChat = await this.chatRepository.createGroupChat(
      input.name,
      adminId,
      uniqueMemberIds,
    );

    logger.info(
      { chatId: createdChat.id, adminId, memberCount: uniqueMemberIds.length },
      'Group chat created successfully',
    );

    return {
      chatId: createdChat.id,
      type: 'GROUP',
      name: input.name,
      adminId,
      memberIds: uniqueMemberIds,
    };
  }

  async addGroupMembers(
    input: AddGroupMembersInput,
  ): Promise<GroupMembersResult> {
    const chat = await this.chatRepository.findDetailById(input.chatId);
    if (!chat) {
      throw AppError.notFound('Chat not found');
    }

    if (chat.type !== 'GROUP') {
      throw AppError.badRequest('Cannot add members to a direct 1:1 chat');
    }

    const requester = chat.members.find(
      (member) => member.userId === input.requesterId,
    );
    if (!requester) {
      throw AppError.forbidden('Requester is not a member of this group chat');
    }

    if (requester.role !== 'ADMIN') {
      throw AppError.forbidden('Only group admins can add members');
    }

    const existingMemberIds = new Set(chat.members.map((m) => m.userId));
    const uniqueNewIds = Array.from(
      new Set(input.memberIds.map((id) => id.toLowerCase())),
    ).filter((id) => !existingMemberIds.has(id));

    await this.ensureUsersExist(uniqueNewIds);

    const updatedMembers = await this.chatRepository.addGroupMembers(
      input.chatId,
      uniqueNewIds,
    );

    logger.info(
      { chatId: input.chatId, addedCount: uniqueNewIds.length },
      'Group members updated',
    );

    return {
      chatId: input.chatId,
      memberIds: updatedMembers,
    };
  }

  async removeGroupMember(
    input: RemoveGroupMemberInput,
  ): Promise<RemoveGroupMemberResult> {
    const chat = await this.chatRepository.findDetailById(input.chatId);
    if (!chat) {
      throw AppError.notFound('Chat not found');
    }

    if (chat.type !== 'GROUP') {
      throw AppError.badRequest('Cannot remove members from a direct 1:1 chat');
    }

    const requester = chat.members.find(
      (member) => member.userId === input.requesterId,
    );
    if (!requester) {
      throw AppError.forbidden('Requester is not a member of this group chat');
    }

    if (requester.role !== 'ADMIN') {
      throw AppError.forbidden('Only group admins can remove members');
    }

    const targetMember = chat.members.find(
      (member) => member.userId === input.targetUserId,
    );
    if (!targetMember) {
      throw AppError.notFound('Target user is not a member of this group chat');
    }

    if (targetMember.role === 'ADMIN') {
      const adminCount = chat.members.filter((m) => m.role === 'ADMIN').length;
      if (adminCount <= 1) {
        throw AppError.badRequest('Cannot remove the only group admin');
      }
    }

    const remainingMembers = await this.chatRepository.removeGroupMember(
      input.chatId,
      input.targetUserId,
    );

    logger.info(
      { chatId: input.chatId, removedUserId: input.targetUserId },
      'Group member removed',
    );

    return {
      chatId: input.chatId,
      removedUserId: input.targetUserId,
      memberIds: remainingMembers,
    };
  }

  async verifyChatAccess(chatId: string, userId?: string): Promise<void> {
    if (!userId) {
      const chatExists = await this.chatRepository.existsById(chatId);
      if (!chatExists) {
        throw AppError.notFound('Chat not found');
      }
      return;
    }

    const access = await this.chatRepository.findChatAccess(chatId, userId);
    if (!access.chatExists) {
      throw AppError.notFound('Chat not found');
    }

    if (!access.isMember) {
      const user = await this.userRepository.findById(userId);
      if (!user) {
        throw AppError.notFound('User not found');
      }
      throw AppError.forbidden('User is not a member of this chat');
    }
  }

  async touchChatActivity(chatId: string): Promise<void> {
    await this.chatRepository.touchUpdatedAt(chatId);
  }
}
