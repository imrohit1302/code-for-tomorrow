import { PrismaClient } from '@prisma/client';
import { ChatAccessResult, ChatDetail, ChatWithMembers } from './chat.types';

export class ChatRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByPairKey(pairKey: string): Promise<{ id: string } | null> {
    return this.prisma.chat.findUnique({
      where: { pairKey },
      select: { id: true },
    });
  }

  async existsById(chatId: string): Promise<boolean> {
    const chat = await this.prisma.chat.findUnique({
      where: { id: chatId },
      select: { id: true },
    });
    return chat !== null;
  }

  async findChatAccess(chatId: string, userId: string): Promise<ChatAccessResult> {
    const chat = await this.prisma.chat.findUnique({
      where: { id: chatId },
      select: {
        id: true,
        members: {
          where: { userId },
          select: { id: true },
          take: 1,
        },
      },
    });

    if (!chat) {
      return { chatExists: false, isMember: false };
    }

    return {
      chatExists: true,
      isMember: chat.members.length > 0,
    };
  }

  async findDetailById(chatId: string): Promise<ChatDetail | null> {
    const chat = await this.prisma.chat.findUnique({
      where: { id: chatId },
      select: {
        id: true,
        type: true,
        name: true,
        members: {
          orderBy: { createdAt: 'asc' },
          select: { userId: true, role: true },
        },
      },
    });

    if (!chat) {
      return null;
    }

    return {
      id: chat.id,
      type: chat.type,
      name: chat.name,
      members: chat.members.map((member) => ({
        userId: member.userId,
        role: member.role,
      })),
    };
  }

  async createDirectChat(
    pairKey: string,
    memberIds: readonly [string, string],
  ): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const chat = await tx.chat.create({
        data: {
          type: 'DIRECT',
          pairKey,
        },
        select: { id: true },
      });

      await tx.chatMember.createMany({
        data: [
          { chatId: chat.id, userId: memberIds[0] },
          { chatId: chat.id, userId: memberIds[1] },
        ],
      });

      return chat;
    });
  }

  async createGroupChat(
    name: string,
    adminId: string,
    memberIds: readonly string[],
  ): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const chat = await tx.chat.create({
        data: {
          type: 'GROUP',
          name,
          pairKey: null,
        },
        select: { id: true },
      });

      await tx.chatMember.createMany({
        data: memberIds.map((userId) => ({
          chatId: chat.id,
          userId,
          role: userId === adminId ? 'ADMIN' : 'MEMBER',
        })),
      });

      return chat;
    });
  }

  async addGroupMembers(
    chatId: string,
    memberIds: readonly string[],
  ): Promise<string[]> {
    return this.prisma.$transaction(async (tx) => {
      if (memberIds.length > 0) {
        await tx.chatMember.createMany({
          data: memberIds.map((userId) => ({
            chatId,
            userId,
          })),
          skipDuplicates: true,
        });

        await tx.chat.update({
          where: { id: chatId },
          data: { updatedAt: new Date() },
        });
      }

      const members = await tx.chatMember.findMany({
        where: { chatId },
        orderBy: { createdAt: 'asc' },
        select: { userId: true },
      });

      return members.map((member) => member.userId);
    });
  }

  async removeGroupMember(chatId: string, userId: string): Promise<string[]> {
    return this.prisma.$transaction(async (tx) => {
      await tx.chatMember.delete({
        where: {
          chatId_userId: { chatId, userId },
        },
      });

      await tx.chat.update({
        where: { id: chatId },
        data: { updatedAt: new Date() },
      });

      const members = await tx.chatMember.findMany({
        where: { chatId },
        orderBy: { createdAt: 'asc' },
        select: { userId: true },
      });

      return members.map((member) => member.userId);
    });
  }

  async findChatsByUserId(userId: string): Promise<ChatWithMembers[]> {
    const chats = await this.prisma.chat.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      orderBy: {
        updatedAt: 'desc',
      },
      select: {
        id: true,
        type: true,
        name: true,
        createdAt: true,
        updatedAt: true,
        members: {
          orderBy: { createdAt: 'asc' },
          select: {
            userId: true,
          },
        },
      },
    });

    return chats.map((chat) => ({
      id: chat.id,
      type: chat.type,
      name: chat.name,
      createdAt: chat.createdAt,
      updatedAt: chat.updatedAt,
      memberIds: chat.members.map((member) => member.userId),
    }));
  }

  async touchUpdatedAt(chatId: string): Promise<void> {
    await this.prisma.chat.update({
      where: { id: chatId },
      data: { updatedAt: new Date() },
    });
  }
}
