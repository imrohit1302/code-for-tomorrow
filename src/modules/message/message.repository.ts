import {
  CollectionReference,
  DocumentData,
  DocumentReference,
  FieldValue,
  Firestore,
  Timestamp,
  Transaction,
} from 'firebase-admin/firestore';
import { AppError } from '../../shared/errors/AppError';
import {
  DeleteMessageResult,
  LastSeenResponse,
  MarkMessageReadResult,
  MessageResponse,
} from './message.types';

interface RawMessageDoc {
  id: string;
  senderId: string;
  text: string;
  createdAt: unknown;
  updatedAt: unknown;
  editedAt?: unknown;
  deletedAt?: unknown;
  readBy?: Record<string, unknown>;
}

interface RawLastSeenDoc {
  userId: string;
  messageId: string;
  lastSeenAt: unknown;
}

interface TimestampLike {
  toDate(): Date;
  seconds?: number;
  nanoseconds?: number;
}

const isTimestampLike = (value: unknown): value is TimestampLike => {
  return (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  );
};

const toIsoString = (value: unknown): string => {
  if (value instanceof Timestamp || isTimestampLike(value)) {
    return value.toDate().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date(0).toISOString();
};

const toComparableNanoseconds = (value: unknown): bigint => {
  if (
    typeof value === 'object' &&
    value !== null &&
    'seconds' in value &&
    'nanoseconds' in value
  ) {
    const { seconds, nanoseconds } = value as {
      seconds: unknown;
      nanoseconds: unknown;
    };
    if (typeof seconds === 'number' && typeof nanoseconds === 'number') {
      return (
        BigInt(Math.trunc(seconds)) * 1_000_000_000n +
        BigInt(Math.trunc(nanoseconds))
      );
    }
  }

  if (value instanceof Timestamp || isTimestampLike(value)) {
    return BigInt(value.toDate().getTime()) * 1_000_000n;
  }

  if (value instanceof Date) {
    return BigInt(value.getTime()) * 1_000_000n;
  }

  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) {
      return BigInt(parsed) * 1_000_000n;
    }
  }

  return 0n;
};

const mapMessageDocument = (
  fallbackId: string,
  raw: RawMessageDoc,
): MessageResponse => {
  const readBy: Record<string, string> = {};
  if (raw.readBy && typeof raw.readBy === 'object') {
    for (const [readerId, readTimestamp] of Object.entries(raw.readBy)) {
      if (readTimestamp !== undefined && readTimestamp !== null) {
        readBy[readerId] = toIsoString(readTimestamp);
      }
    }
  }

  return {
    id: raw.id || fallbackId,
    senderId: raw.senderId,
    text: raw.text,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
    ...(raw.editedAt !== undefined && raw.editedAt !== null
      ? { editedAt: toIsoString(raw.editedAt) }
      : {}),
    ...(raw.deletedAt !== undefined && raw.deletedAt !== null
      ? { deletedAt: toIsoString(raw.deletedAt) }
      : {}),
    readBy,
  };
};

export class MessageRepository {
  constructor(private readonly firestore: Firestore) {}

  private messagesCollection(chatId: string): CollectionReference<DocumentData> {
    return this.firestore.collection('chats').doc(chatId).collection('messages');
  }

  private lastSeenCollection(chatId: string): CollectionReference<DocumentData> {
    return this.firestore.collection('chats').doc(chatId).collection('lastSeen');
  }

  private async resolveLastSeenTransition(
    tx: Transaction,
    messagesCol: CollectionReference<DocumentData>,
    lastSeenRef: DocumentReference<DocumentData>,
    userId: string,
    targetMessageId: string,
    targetCreatedAt: unknown,
  ): Promise<LastSeenResponse | null> {
    const lastSeenSnap = await tx.get(lastSeenRef);
    if (!lastSeenSnap.exists) {
      return null;
    }

    const current = lastSeenSnap.data() as RawLastSeenDoc | undefined;
    if (!current?.messageId) {
      return null;
    }

    if (current.messageId === targetMessageId) {
      return {
        userId,
        messageId: targetMessageId,
        lastSeenAt: toIsoString(current.lastSeenAt),
      };
    }

    const currentMessageSnap = await tx.get(messagesCol.doc(current.messageId));
    if (!currentMessageSnap.exists) {
      return null;
    }

    const currentMessageData = currentMessageSnap.data() as
      | RawMessageDoc
      | undefined;

    if (
      toComparableNanoseconds(targetCreatedAt) <
      toComparableNanoseconds(currentMessageData?.createdAt)
    ) {
      throw AppError.conflict('Cannot move last-seen position backwards');
    }

    return null;
  }

  async createMessage(
    chatId: string,
    senderId: string,
    text: string,
  ): Promise<MessageResponse> {
    const messageRef = this.messagesCollection(chatId).doc();

    await messageRef.set({
      id: messageRef.id,
      senderId,
      text,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      readBy: {},
    });

    const snapshot = await messageRef.get();
    const data = snapshot.data() as RawMessageDoc | undefined;

    if (!snapshot.exists || !data) {
      throw AppError.internal('Failed to retrieve created message');
    }

    return mapMessageDocument(messageRef.id, data);
  }

  async getMessages(chatId: string, limit: number): Promise<MessageResponse[]> {
    const snapshot = await this.messagesCollection(chatId)
      .orderBy('createdAt', 'desc')
      .limit(limit)
      .get();

    if (snapshot.empty) {
      return [];
    }

    const entries = snapshot.docs.map((doc) => {
      const data = doc.data() as RawMessageDoc;
      return {
        message: mapMessageDocument(doc.id, data),
        createdAtNs: toComparableNanoseconds(data.createdAt),
      };
    });

    entries.reverse();
    entries.sort((a, b) => {
      if (a.createdAtNs < b.createdAtNs) return -1;
      if (a.createdAtNs > b.createdAtNs) return 1;
      return a.message.id.localeCompare(b.message.id);
    });

    return entries.map((entry) => entry.message);
  }

  async markMessageRead(
    chatId: string,
    messageId: string,
    userId: string,
  ): Promise<MarkMessageReadResult> {
    const messageRef = this.messagesCollection(chatId).doc(messageId);

    const txResult = await this.firestore.runTransaction(async (tx) => {
      const snapshot = await tx.get(messageRef);
      if (!snapshot.exists) {
        throw AppError.notFound('Message not found');
      }

      const data = snapshot.data() as RawMessageDoc | undefined;
      const existingReadAt = data?.readBy?.[userId];

      if (existingReadAt !== undefined && existingReadAt !== null) {
        return {
          updated: false as const,
          readAt: toIsoString(existingReadAt),
        };
      }

      tx.update(messageRef, {
        [`readBy.${userId}`]: FieldValue.serverTimestamp(),
      });

      return { updated: true as const };
    });

    if (!txResult.updated) {
      return {
        chatId,
        messageId,
        userId,
        readAt: txResult.readAt,
      };
    }

    const updatedSnapshot = await messageRef.get();
    const updatedData = updatedSnapshot.data() as RawMessageDoc | undefined;
    const readTimestamp = updatedData?.readBy?.[userId];

    return {
      chatId,
      messageId,
      userId,
      readAt: toIsoString(readTimestamp),
    };
  }

  async updateLastSeen(
    chatId: string,
    userId: string,
    messageId: string,
  ): Promise<LastSeenResponse> {
    const messagesCol = this.messagesCollection(chatId);
    const targetMessageRef = messagesCol.doc(messageId);
    const lastSeenRef = this.lastSeenCollection(chatId).doc(userId);

    const existingIdempotent = await this.firestore.runTransaction(async (tx) => {
      const targetMessageSnap = await tx.get(targetMessageRef);
      if (!targetMessageSnap.exists) {
        throw AppError.notFound('Message not found in this chat');
      }

      const targetMessageData = targetMessageSnap.data() as
        | RawMessageDoc
        | undefined;

      const idempotentResponse = await this.resolveLastSeenTransition(
        tx,
        messagesCol,
        lastSeenRef,
        userId,
        messageId,
        targetMessageData?.createdAt,
      );

      if (idempotentResponse) {
        return idempotentResponse;
      }

      tx.set(lastSeenRef, {
        userId,
        messageId,
        lastSeenAt: FieldValue.serverTimestamp(),
      });

      return null;
    });

    if (existingIdempotent) {
      return existingIdempotent;
    }

    const updatedSnapshot = await lastSeenRef.get();
    const updatedData = updatedSnapshot.data() as RawLastSeenDoc | undefined;

    return {
      userId,
      messageId,
      lastSeenAt: toIsoString(updatedData?.lastSeenAt),
    };
  }

  async editMessage(
    chatId: string,
    messageId: string,
    userId: string,
    text: string,
  ): Promise<MessageResponse> {
    const messageRef = this.messagesCollection(chatId).doc(messageId);

    await this.firestore.runTransaction(async (tx) => {
      const snapshot = await tx.get(messageRef);
      if (!snapshot.exists) {
        throw AppError.notFound('Message not found');
      }

      const data = snapshot.data() as RawMessageDoc | undefined;
      if (!data) {
        throw AppError.notFound('Message not found');
      }

      if (data.senderId !== userId) {
        throw AppError.forbidden('Only the sender can edit this message');
      }

      if (data.deletedAt !== undefined && data.deletedAt !== null) {
        throw AppError.badRequest('Cannot edit a deleted message');
      }

      tx.update(messageRef, {
        text,
        updatedAt: FieldValue.serverTimestamp(),
        editedAt: FieldValue.serverTimestamp(),
      });
    });

    const updatedSnapshot = await messageRef.get();
    const updatedData = updatedSnapshot.data() as RawMessageDoc | undefined;
    if (!updatedSnapshot.exists || !updatedData) {
      throw AppError.internal('Failed to retrieve updated message');
    }

    return mapMessageDocument(messageRef.id, updatedData);
  }

  async deleteMessage(
    chatId: string,
    messageId: string,
    userId: string,
  ): Promise<DeleteMessageResult> {
    const messageRef = this.messagesCollection(chatId).doc(messageId);

    const txResult = await this.firestore.runTransaction(async (tx) => {
      const snapshot = await tx.get(messageRef);
      if (!snapshot.exists) {
        throw AppError.notFound('Message not found');
      }

      const data = snapshot.data() as RawMessageDoc | undefined;
      if (!data) {
        throw AppError.notFound('Message not found');
      }

      if (data.senderId !== userId) {
        throw AppError.forbidden('Only the sender can delete this message');
      }

      if (data.deletedAt !== undefined && data.deletedAt !== null) {
        return {
          updated: false as const,
          deletedAt: toIsoString(data.deletedAt),
        };
      }

      tx.update(messageRef, {
        text: '',
        deletedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      return { updated: true as const };
    });

    if (!txResult.updated) {
      return {
        chatId,
        messageId,
        deleted: true,
        deletedAt: txResult.deletedAt,
      };
    }

    const updatedSnapshot = await messageRef.get();
    const updatedData = updatedSnapshot.data() as RawMessageDoc | undefined;

    return {
      chatId,
      messageId,
      deleted: true,
      deletedAt: toIsoString(updatedData?.deletedAt),
    };
  }
}
