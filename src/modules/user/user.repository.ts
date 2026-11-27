import { PrismaClient } from '@prisma/client';
import { CreateUserInput, UserSummary } from './user.types';

export interface UserEntity {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

const userDetailSelect = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateUserInput): Promise<UserEntity> {
    return this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
      },
      select: userDetailSelect,
    });
  }

  async findById(userId: string): Promise<UserSummary | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
  }

  async findByIds(userIds: string[]): Promise<UserSummary[]> {
    if (userIds.length === 0) {
      return [];
    }

    return this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true },
    });
  }
}
