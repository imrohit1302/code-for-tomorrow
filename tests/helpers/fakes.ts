import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { FieldValue, Firestore, Timestamp } from 'firebase-admin/firestore';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface StoredChat {
  id: string;
  type: 'DIRECT' | 'GROUP';
  name: string | null;
  pairKey: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface StoredChatMember {
  id: string;
  chatId: string;
  userId: string;
  role: 'ADMIN' | 'MEMBER';
  createdAt: Date;
}

export class FakePrismaState {
  public users = new Map<string, StoredUser>();
  public chats = new Map<string, StoredChat>();
  public chatMembers = new Map<string, StoredChatMember>();
  private clockMs = Date.parse('2026-01-01T10:00:00.000Z');

  nextDate(): Date {
    this.clockMs += 1000;
    return new Date(this.clockMs);
  }

  seedUser(id: string, name: string, email: string): StoredUser {
    const now = this.nextDate();
    const user: StoredUser = {
      id: id.toLowerCase(),
      name,
      email,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return user;
  }

  clone(): FakePrismaState {
    const copy = new FakePrismaState();
    copy.clockMs = this.clockMs;
    copy.users = new Map(this.users);
    copy.chats = new Map(this.chats);
    copy.chatMembers = new Map(this.chatMembers);
    return copy;
  }

  restore(snapshot: FakePrismaState): void {
    this.clockMs = snapshot.clockMs;
    this.users = snapshot.users;
    this.chats = snapshot.chats;
    this.chatMembers = snapshot.chatMembers;
  }
}

export const createFakePrismaClient = (
  state: FakePrismaState = new FakePrismaState(),
): { prisma: PrismaClient; state: FakePrismaState } => {
  const models = {
    user: {
      create: async (args: {
        data: { name: string; email: string };
      }): Promise<StoredUser> => {
        const duplicate = Array.from(state.users.values()).find(
          (user) => user.email === args.data.email,
        );
        if (duplicate) {
          throw new Prisma.PrismaClientKnownRequestError('Unique constraint', {
            code: 'P2002',
            clientVersion: '6.0.0',
          });
        }

        const now = state.nextDate();
        const created: StoredUser = {
          id: randomUUID(),
          name: args.data.name,
          email: args.data.email,
          createdAt: now,
          updatedAt: now,
        };
        state.users.set(created.id, created);
        return created;
      },
      findUnique: async (args: {
        where: { id: string };
        select?: { name?: boolean };
      }): Promise<StoredUser | { id: string } | null> => {
        const user = state.users.get(args.where.id);
        if (!user) {
          return null;
        }
        return args.select?.name ? user : { id: user.id };
      },
      findMany: async (args: {
        where?: { id?: { in: string[] } };
        take?: number;
        orderBy?: { createdAt?: 'asc' | 'desc' };
        select?: { name?: boolean };
      }): Promise<Array<StoredUser | { id: string }>> => {
        if (args.where?.id?.in) {
          return args.where.id.in
            .map((id) => state.users.get(id))
            .filter((user): user is StoredUser => Boolean(user))
            .map((user) => ({ id: user.id }));
        }

        const allUsers = Array.from(state.users.values()).sort((a, b) =>
          args.orderBy?.createdAt === 'desc'
            ? b.createdAt.getTime() - a.createdAt.getTime()
            : a.createdAt.getTime() - b.createdAt.getTime(),
        );
        const limited =
          typeof args.take === 'number' ? allUsers.slice(0, args.take) : allUsers;

        return args.select?.name
          ? limited
          : limited.map((user) => ({ id: user.id }));
      },
    },
    chat: {
      findUnique: async (args: {
        where: { id?: string; pairKey?: string };
        select?: {
          id?: boolean;
          type?: boolean;
          name?: boolean;
          members?: {
            where?: { userId?: string };
            orderBy?: { createdAt?: 'asc' | 'desc' };
            select?: { id?: boolean; userId?: boolean; role?: boolean };
          };
        };
      }): Promise<{
        id: string;
        type?: 'DIRECT' | 'GROUP';
        name?: string | null;
        members?: Array<{ id?: string; userId?: string; role?: 'ADMIN' | 'MEMBER' }>;
      } | null> => {
        let found: StoredChat | undefined;
        if (args.where.id) {
          found = state.chats.get(args.where.id);
        } else if (args.where.pairKey) {
          found = Array.from(state.chats.values()).find(
            (chat) => chat.pairKey === args.where.pairKey,
          );
        }

        if (!found) {
          return null;
        }

        const result: {
          id: string;
          type?: 'DIRECT' | 'GROUP';
          name?: string | null;
          members?: Array<{ id?: string; userId?: string; role?: 'ADMIN' | 'MEMBER' }>;
        } = { id: found.id };

        if (args.select?.type) {
          result.type = found.type;
        }
        if (args.select?.name) {
          result.name = found.name;
        }
        if (args.select?.members) {
          const targetUserId = args.select.members.where?.userId;
          result.members = Array.from(state.chatMembers.values())
            .filter(
              (member) =>
                member.chatId === found.id &&
                (targetUserId === undefined || member.userId === targetUserId),
            )
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
            .map((member) => ({
              id: member.id,
              userId: member.userId,
              role: member.role,
            }));
        }

        return result;
      },
      create: async (args: {
        data: {
          type?: 'DIRECT' | 'GROUP';
          name?: string | null;
          pairKey?: string | null;
        };
      }): Promise<{ id: string }> => {
        if (args.data.pairKey !== null && args.data.pairKey !== undefined) {
          const duplicate = Array.from(state.chats.values()).find(
            (chat) => chat.pairKey === args.data.pairKey,
          );
          if (duplicate) {
            throw new Prisma.PrismaClientKnownRequestError(
              'Unique constraint failed on the fields: (`pair_key`)',
              {
                code: 'P2002',
                clientVersion: '6.19.3',
                meta: { target: ['pair_key'] },
              },
            );
          }
        }

        const now = state.nextDate();
        const chat: StoredChat = {
          id: randomUUID(),
          type: args.data.type ?? 'DIRECT',
          name: args.data.name ?? null,
          pairKey: args.data.pairKey ?? null,
          createdAt: now,
          updatedAt: now,
        };
        state.chats.set(chat.id, chat);
        return { id: chat.id };
      },
      findMany: async (args: {
        where: { members: { some: { userId: string } } };
      }): Promise<
        Array<{
          id: string;
          type: 'DIRECT' | 'GROUP';
          name: string | null;
          createdAt: Date;
          updatedAt: Date;
          members: Array<{ userId: string }>;
        }>
      > => {
        const userId = args.where.members.some.userId;
        const memberChatIds = new Set(
          Array.from(state.chatMembers.values())
            .filter((member) => member.userId === userId)
            .map((member) => member.chatId),
        );

        return Array.from(state.chats.values())
          .filter((chat) => memberChatIds.has(chat.id))
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map((chat) => ({
            id: chat.id,
            type: chat.type,
            name: chat.name,
            createdAt: chat.createdAt,
            updatedAt: chat.updatedAt,
            members: Array.from(state.chatMembers.values())
              .filter((member) => member.chatId === chat.id)
              .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
              .map((member) => ({ userId: member.userId })),
          }));
      },
      update: async (args: {
        where: { id: string };
        data: { updatedAt: Date };
      }): Promise<StoredChat> => {
        const existing = state.chats.get(args.where.id);
        if (!existing) {
          throw new Prisma.PrismaClientKnownRequestError('Record not found', {
            code: 'P2025',
            clientVersion: '6.19.3',
          });
        }
        const updated: StoredChat = {
          ...existing,
          updatedAt: args.data.updatedAt,
        };
        state.chats.set(existing.id, updated);
        return updated;
      },
    },
    chatMember: {
      createMany: async (args: {
        data: Array<{ chatId: string; userId: string; role?: 'ADMIN' | 'MEMBER' }>;
        skipDuplicates?: boolean;
      }): Promise<{ count: number }> => {
        let inserted = 0;
        for (const item of args.data) {
          const exists = Array.from(state.chatMembers.values()).some(
            (member) =>
              member.chatId === item.chatId && member.userId === item.userId,
          );
          if (exists) {
            if (args.skipDuplicates) {
              continue;
            }
            throw new Prisma.PrismaClientKnownRequestError(
              'Unique constraint failed on (`chat_id`, `user_id`)',
              {
                code: 'P2002',
                clientVersion: '6.19.3',
                meta: { target: ['chat_id', 'user_id'] },
              },
            );
          }

          const record: StoredChatMember = {
            id: randomUUID(),
            chatId: item.chatId,
            userId: item.userId,
            role: item.role ?? 'MEMBER',
            createdAt: state.nextDate(),
          };
          state.chatMembers.set(record.id, record);
          inserted += 1;
        }
        return { count: inserted };
      },
      findMany: async (args: {
        where: { chatId: string };
      }): Promise<Array<{ userId: string }>> => {
        return Array.from(state.chatMembers.values())
          .filter((member) => member.chatId === args.where.chatId)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map((member) => ({ userId: member.userId }));
      },
      delete: async (args: {
        where: { chatId_userId: { chatId: string; userId: string } };
      }): Promise<StoredChatMember> => {
        const entry = Array.from(state.chatMembers.entries()).find(
          ([, member]) =>
            member.chatId === args.where.chatId_userId.chatId &&
            member.userId === args.where.chatId_userId.userId,
        );
        if (!entry) {
          throw new Prisma.PrismaClientKnownRequestError('Record not found', {
            code: 'P2025',
            clientVersion: '6.19.3',
          });
        }
        state.chatMembers.delete(entry[0]);
        return entry[1];
      },
    },
  };

  const prismaLike = {
    ...models,
    $transaction: async <T>(
      fn: (tx: typeof models) => Promise<T>,
    ): Promise<T> => {
      const snapshot = state.clone();
      try {
        return await fn(models);
      } catch (err) {
        state.restore(snapshot);
        throw err;
      }
    },
  };

  return {
    prisma: prismaLike as unknown as PrismaClient,
    state,
  };
};

type FirestoreDocData = Record<string, unknown>;

export class FakeFirestoreState {
  public collections = new Map<string, Map<string, FirestoreDocData>>();
  public writeCount = 0;
  private clockMs = Date.parse('2026-01-01T12:00:00.000Z');
  private seq = 0;

  nextDocId(): string {
    this.seq += 1;
    return `msg_${String(this.seq).padStart(4, '0')}`;
  }

  nextTimestamp(): Timestamp {
    this.clockMs += 100;
    return Timestamp.fromMillis(this.clockMs);
  }

  getCollectionMap(path: string): Map<string, FirestoreDocData> {
    let map = this.collections.get(path);
    if (!map) {
      map = new Map();
      this.collections.set(path, map);
    }
    return map;
  }

  resolveValue(value: unknown, serverTimestamp: Timestamp): unknown {
    if (value instanceof FieldValue) {
      return serverTimestamp;
    }
    if (Array.isArray(value)) {
      return value.map((item) => this.resolveValue(item, serverTimestamp));
    }
    if (value !== null && typeof value === 'object' && !(value instanceof Timestamp)) {
      const out: Record<string, unknown> = {};
      for (const [key, nested] of Object.entries(value)) {
        out[key] = this.resolveValue(nested, serverTimestamp);
      }
      return out;
    }
    return value;
  }

  applyDotUpdate(
    target: FirestoreDocData,
    updates: Record<string, unknown>,
    serverTimestamp: Timestamp,
  ): FirestoreDocData {
    const cloned = structuredCloneWithTimestamps(target);
    for (const [keyPath, rawValue] of Object.entries(updates)) {
      const resolved = this.resolveValue(rawValue, serverTimestamp);
      const parts = keyPath.split('.');
      let cursor: Record<string, unknown> = cloned;
      for (let i = 0; i < parts.length - 1; i += 1) {
        const segment = parts[i];
        if (!segment) continue;
        const existing = cursor[segment];
        if (typeof existing !== 'object' || existing === null) {
          cursor[segment] = {};
        }
        cursor = cursor[segment] as Record<string, unknown>;
      }
      const leaf = parts[parts.length - 1];
      if (leaf) {
        cursor[leaf] = resolved;
      }
    }
    return cloned;
  }
}

const structuredCloneWithTimestamps = (
  input: FirestoreDocData,
): FirestoreDocData => {
  const out: FirestoreDocData = {};
  for (const [key, value] of Object.entries(input)) {
    if (value instanceof Timestamp) {
      out[key] = new Timestamp(value.seconds, value.nanoseconds);
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = structuredCloneWithTimestamps(value as FirestoreDocData);
    } else if (Array.isArray(value)) {
      out[key] = [...value];
    } else {
      out[key] = value;
    }
  }
  return out;
};

interface FakeDocRef {
  id: string;
  path: string;
  collection: (sub: string) => FakeCollectionRef;
  set: (data: FirestoreDocData) => Promise<void>;
  update: (data: FirestoreDocData) => Promise<void>;
  get: () => Promise<{
    exists: boolean;
    id: string;
    data: () => FirestoreDocData | undefined;
  }>;
}

interface FakeCollectionRef {
  path: string;
  doc: (id?: string) => FakeDocRef;
  orderBy: (field: string, direction: 'asc' | 'desc') => FakeQuery;
}

interface FakeQuery {
  limit: (n: number) => FakeQuery;
  get: () => Promise<{
    empty: boolean;
    docs: Array<{
      id: string;
      exists: boolean;
      data: () => FirestoreDocData;
    }>;
  }>;
}

export const createFakeFirestore = (
  state: FakeFirestoreState = new FakeFirestoreState(),
): { firestore: Firestore; state: FakeFirestoreState } => {
  const makeDocRef = (collectionPath: string, docId: string): FakeDocRef => {
    const docPath = `${collectionPath}/${docId}`;
    return {
      id: docId,
      path: docPath,
      collection: (sub: string) => makeCollectionRef(`${docPath}/${sub}`),
      set: async (data: FirestoreDocData) => {
        state.writeCount += 1;
        const ts = state.nextTimestamp();
        const resolved = state.resolveValue(data, ts) as FirestoreDocData;
        state.getCollectionMap(collectionPath).set(docId, resolved);
      },
      update: async (updates: FirestoreDocData) => {
        state.writeCount += 1;
        const existing = state.getCollectionMap(collectionPath).get(docId);
        if (!existing) {
          throw { code: 'not-found', message: 'No document to update' };
        }
        const ts = state.nextTimestamp();
        const merged = state.applyDotUpdate(existing, updates, ts);
        state.getCollectionMap(collectionPath).set(docId, merged);
      },
      get: async () => {
        const stored = state.getCollectionMap(collectionPath).get(docId);
        return {
          exists: stored !== undefined,
          id: docId,
          data: () =>
            stored ? structuredCloneWithTimestamps(stored) : undefined,
        };
      },
    };
  };

  const makeQuery = (
    collectionPath: string,
    orderField?: string,
    orderDirection: 'asc' | 'desc' = 'asc',
    limitCount?: number,
  ): FakeQuery => ({
    limit: (n: number) =>
      makeQuery(collectionPath, orderField, orderDirection, n),
    get: async () => {
      const entries = Array.from(
        state.getCollectionMap(collectionPath).entries(),
      );

      if (orderField) {
        entries.sort(([, a], [, b]) => {
          const valA = a[orderField];
          const valB = b[orderField];
          const msA = valA instanceof Timestamp ? valA.toMillis() : 0;
          const msB = valB instanceof Timestamp ? valB.toMillis() : 0;
          return orderDirection === 'desc' ? msB - msA : msA - msB;
        });
      }

      const sliced =
        limitCount !== undefined ? entries.slice(0, limitCount) : entries;

      return {
        empty: sliced.length === 0,
        docs: sliced.map(([id, data]) => ({
          id,
          exists: true,
          data: () => structuredCloneWithTimestamps(data),
        })),
      };
    },
  });

  const makeCollectionRef = (collectionPath: string): FakeCollectionRef => ({
    path: collectionPath,
    doc: (id?: string) =>
      makeDocRef(collectionPath, id ?? state.nextDocId()),
    orderBy: (field: string, direction: 'asc' | 'desc' = 'asc') =>
      makeQuery(collectionPath, field, direction),
  });

  const firestoreLike = {
    collection: (name: string) => makeCollectionRef(name),
    runTransaction: async <T>(
      fn: (tx: {
        get: (ref: FakeDocRef) => ReturnType<FakeDocRef['get']>;
        set: (ref: FakeDocRef, data: FirestoreDocData) => void;
        update: (ref: FakeDocRef, updates: FirestoreDocData) => void;
      }) => Promise<T>,
    ): Promise<T> => {
      const pendingOps: Array<() => Promise<void>> = [];
      const tx = {
        get: (ref: FakeDocRef) => ref.get(),
        set: (ref: FakeDocRef, data: FirestoreDocData) => {
          pendingOps.push(() => ref.set(data));
        },
        update: (ref: FakeDocRef, updates: FirestoreDocData) => {
          pendingOps.push(() => ref.update(updates));
        },
      };

      const result = await fn(tx);
      for (const op of pendingOps) {
        await op();
      }
      return result;
    },
  };

  return {
    firestore: firestoreLike as unknown as Firestore,
    state,
  };
};
