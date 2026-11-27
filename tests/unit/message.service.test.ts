import { Timestamp } from 'firebase-admin/firestore';
import { describe, expect, it, vi } from 'vitest';
import { ChatService } from '../../src/modules/chat/chat.service';
import { MessageRepository } from '../../src/modules/message/message.repository';
import { MessageService } from '../../src/modules/message/message.service';
import { createFakeFirestore } from '../helpers/fakes';

const CHAT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_A = '11111111-1111-4111-8111-111111111111';

describe('MessageService & MessageRepository Unit Tests', () => {
  it('still returns created message if touchChatActivity fails after Firestore persistence', async () => {
    const persistedMessage = {
      id: 'msg_001',
      senderId: USER_A,
      text: 'Hello!',
      createdAt: '2026-01-01T12:00:00.000Z',
      updatedAt: '2026-01-01T12:00:00.000Z',
      readBy: {},
    };

    const messageRepo = {
      createMessage: vi.fn().mockResolvedValue(persistedMessage),
    } as unknown as MessageRepository;

    const chatService = {
      verifyChatAccess: vi.fn().mockResolvedValue(undefined),
      touchChatActivity: vi
        .fn()
        .mockRejectedValue(new Error('Transient Postgres hiccup')),
    } as unknown as ChatService;

    const service = new MessageService(messageRepo, chatService);
    const result = await service.sendMessage({
      chatId: CHAT_ID,
      senderId: USER_A,
      text: 'Hello!',
    });

    expect(result).toEqual(persistedMessage);
    expect(chatService.verifyChatAccess).toHaveBeenCalledWith(CHAT_ID, USER_A);
    expect(chatService.touchChatActivity).toHaveBeenCalledWith(CHAT_ID);
  });

  it('orders sub-millisecond Firestore timestamps accurately and prevents nanosecond regression', async () => {
    const { firestore, state } = createFakeFirestore();
    const repo = new MessageRepository(firestore);

    const messagesCol = state.getCollectionMap(`chats/${CHAT_ID}/messages`);
    messagesCol.set('msg_b', {
      id: 'msg_b',
      senderId: USER_A,
      text: 'Later nanosecond',
      createdAt: new Timestamp(1767268800, 500_000),
      updatedAt: new Timestamp(1767268800, 500_000),
      readBy: {},
    });
    messagesCol.set('msg_a', {
      id: 'msg_a',
      senderId: USER_A,
      text: 'Earlier nanosecond',
      createdAt: new Timestamp(1767268800, 100_000),
      updatedAt: new Timestamp(1767268800, 100_000),
      readBy: {},
    });

    const ordered = await repo.getMessages(CHAT_ID, 50);
    expect(ordered.map((m) => m.id)).toEqual(['msg_a', 'msg_b']);

    await repo.updateLastSeen(CHAT_ID, USER_A, 'msg_b');
    await expect(
      repo.updateLastSeen(CHAT_ID, USER_A, 'msg_a'),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: 'Cannot move last-seen position backwards',
    });
  });
});
