import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppFromClients } from '../../src/app';
import {
  FakeFirestoreState,
  FakePrismaState,
  createFakeFirestore,
  createFakePrismaClient,
} from '../helpers/fakes';

const USER_ALICE = '11111111-1111-4111-8111-111111111111';
const USER_BOB = '22222222-2222-4222-8222-222222222222';
const USER_CHARLIE = '33333333-3333-4333-8333-333333333333';
const MISSING_USER = '99999999-9999-4999-8999-999999999999';
const MISSING_CHAT = '88888888-8888-4888-8888-888888888888';

describe('Chat Backend API Integration', () => {
  let prismaState: FakePrismaState;
  let firestoreState: FakeFirestoreState;
  let app: ReturnType<typeof createAppFromClients>;

  beforeEach(() => {
    const fakePrisma = createFakePrismaClient();
    const fakeFirestore = createFakeFirestore();
    prismaState = fakePrisma.state;
    firestoreState = fakeFirestore.state;

    prismaState.seedUser(USER_ALICE, 'Alice', 'alice@example.com');
    prismaState.seedUser(USER_BOB, 'Bob', 'bob@example.com');
    prismaState.seedUser(USER_CHARLIE, 'Charlie', 'charlie@example.com');

    app = createAppFromClients(fakePrisma.prisma, fakeFirestore.firestore);
  });

  describe('POST /chat/create', () => {
    it('creates a new 1:1 chat and returns the same chat regardless of user ordering', async () => {
      const createRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.success).toBe(true);
      expect(createRes.body.data.chatId).toBeTypeOf('string');

      const chatId = createRes.body.data.chatId as string;

      const sameOrderRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });

      expect(sameOrderRes.status).toBe(200);
      expect(sameOrderRes.body.data.chatId).toBe(chatId);

      const reversedOrderRes = await request(app).post('/chat/create').send({
        userAId: USER_BOB.toUpperCase(),
        userBId: USER_ALICE,
      });

      expect(reversedOrderRes.status).toBe(200);
      expect(reversedOrderRes.body.data.chatId).toBe(chatId);
      expect(prismaState.chats.size).toBe(1);
      expect(prismaState.chatMembers.size).toBe(2);
    });

    it('prevents duplicate chats under concurrent creation requests', async () => {
      const [res1, res2] = await Promise.all([
        request(app).post('/chat/create').send({
          userAId: USER_ALICE,
          userBId: USER_BOB,
        }),
        request(app).post('/chat/create').send({
          userAId: USER_BOB,
          userBId: USER_ALICE,
        }),
      ]);

      expect([200, 201]).toContain(res1.status);
      expect([200, 201]).toContain(res2.status);
      expect(res1.body.data.chatId).toBe(res2.body.data.chatId);
      expect(prismaState.chats.size).toBe(1);
    });

    it('rejects self-chat, invalid UUIDs, and missing users', async () => {
      const selfRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_ALICE,
      });
      expect(selfRes.status).toBe(400);
      expect(selfRes.body.success).toBe(false);

      const badUuidRes = await request(app).post('/chat/create').send({
        userAId: 'not-a-uuid',
        userBId: USER_BOB,
      });
      expect(badUuidRes.status).toBe(400);

      const missingUserRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: MISSING_USER,
      });
      expect(missingUserRes.status).toBe(404);
      expect(missingUserRes.body.success).toBe(false);
    });
  });

  describe('POST /chat/:chatId/message/send', () => {
    it('stores and returns message with server timestamps for chat members', async () => {
      const chatRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const chatId = chatRes.body.data.chatId as string;

      const sendRes = await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({
          senderId: USER_ALICE,
          text: '  Hello Bob!  ',
        });

      expect(sendRes.status).toBe(201);
      expect(sendRes.body.success).toBe(true);
      expect(sendRes.body.data).toMatchObject({
        senderId: USER_ALICE,
        text: 'Hello Bob!',
        readBy: {},
      });
      expect(sendRes.body.data.id).toBeTypeOf('string');
      expect(Date.parse(sendRes.body.data.createdAt)).not.toBeNaN();
      expect(Date.parse(sendRes.body.data.updatedAt)).not.toBeNaN();
    });

    it('rejects empty messages, non-members, missing users, and missing chats', async () => {
      const chatRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const chatId = chatRes.body.data.chatId as string;

      const whitespaceRes = await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({
          senderId: USER_ALICE,
          text: '   \n\t  ',
        });
      expect(whitespaceRes.status).toBe(400);

      const nonMemberRes = await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({
          senderId: USER_CHARLIE,
          text: 'Intruder message',
        });
      expect(nonMemberRes.status).toBe(403);

      const missingUserRes = await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({
          senderId: MISSING_USER,
          text: 'Ghost message',
        });
      expect(missingUserRes.status).toBe(404);

      const missingChatRes = await request(app)
        .post(`/chat/${MISSING_CHAT}/message/send`)
        .send({
          senderId: USER_ALICE,
          text: 'Missing chat',
        });
      expect(missingChatRes.status).toBe(404);
    });
  });

  describe('GET /chat/:chatId/messages', () => {
    it('handles empty conversations and returns latest messages in chronological order', async () => {
      const chatRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const chatId = chatRes.body.data.chatId as string;

      const emptyRes = await request(app).get(`/chat/${chatId}/messages`);
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body.data).toEqual([]);

      await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: USER_ALICE, text: 'First' });
      await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: USER_BOB, text: 'Second' });
      await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: USER_ALICE, text: 'Third' });

      const allRes = await request(app).get(`/chat/${chatId}/messages?limit=50`);
      expect(allRes.status).toBe(200);
      expect(allRes.body.data.map((m: { text: string }) => m.text)).toEqual([
        'First',
        'Second',
        'Third',
      ]);

      const limitedRes = await request(app).get(
        `/chat/${chatId}/messages?limit=2&userId=${USER_BOB}`,
      );
      expect(limitedRes.status).toBe(200);
      expect(limitedRes.body.data.map((m: { text: string }) => m.text)).toEqual([
        'Second',
        'Third',
      ]);
    });

    it('rejects invalid limit, missing chat, and non-member access', async () => {
      const chatRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const chatId = chatRes.body.data.chatId as string;

      const tooHighRes = await request(app).get(
        `/chat/${chatId}/messages?limit=101`,
      );
      expect(tooHighRes.status).toBe(400);

      const zeroLimitRes = await request(app).get(
        `/chat/${chatId}/messages?limit=0`,
      );
      expect(zeroLimitRes.status).toBe(400);

      const nonMemberRes = await request(app).get(
        `/chat/${chatId}/messages?userId=${USER_CHARLIE}`,
      );
      expect(nonMemberRes.status).toBe(403);

      const nonMemberHeaderRes = await request(app)
        .get(`/chat/${chatId}/messages`)
        .set('x-user-id', USER_CHARLIE);
      expect(nonMemberHeaderRes.status).toBe(403);

      const badHeaderUuidRes = await request(app)
        .get(`/chat/${chatId}/messages`)
        .set('x-user-id', 'not-a-uuid');
      expect(badHeaderUuidRes.status).toBe(400);

      const missingChatRes = await request(app).get(
        `/chat/${MISSING_CHAT}/messages`,
      );
      expect(missingChatRes.status).toBe(404);
    });
  });

  describe('POST /chat/:chatId/message/:messageId/read', () => {
    it('marks message read idempotently without overwriting the first-read timestamp', async () => {
      const chatRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const chatId = chatRes.body.data.chatId as string;

      const msgRes = await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: USER_ALICE, text: 'Please read this' });
      const messageId = msgRes.body.data.id as string;

      const writesBeforeFirstRead = firestoreState.writeCount;
      const firstRead = await request(app)
        .post(`/chat/${chatId}/message/${messageId}/read`)
        .send({ userId: USER_BOB });

      expect(firstRead.status).toBe(200);
      expect(firstRead.body.data.userId).toBe(USER_BOB);
      expect(firstRead.body.data.readAt).toBeTypeOf('string');
      expect(firestoreState.writeCount).toBe(writesBeforeFirstRead + 1);

      const writesBeforeSecondRead = firestoreState.writeCount;
      const secondRead = await request(app)
        .post(`/chat/${chatId}/message/${messageId}/read`)
        .send({ userId: USER_BOB });

      expect(secondRead.status).toBe(200);
      expect(secondRead.body.data.readAt).toBe(firstRead.body.data.readAt);
      expect(firestoreState.writeCount).toBe(writesBeforeSecondRead);
    });

    it('rejects missing messages and non-members', async () => {
      const chatRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const chatId = chatRes.body.data.chatId as string;

      const msgRes = await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: USER_ALICE, text: 'Hello' });
      const messageId = msgRes.body.data.id as string;

      const missingMsgRes = await request(app)
        .post(`/chat/${chatId}/message/nonexistent_msg/read`)
        .send({ userId: USER_BOB });
      expect(missingMsgRes.status).toBe(404);

      const nonMemberRes = await request(app)
        .post(`/chat/${chatId}/message/${messageId}/read`)
        .send({ userId: USER_CHARLIE });
      expect(nonMemberRes.status).toBe(403);
    });
  });

  describe('POST /chat/:chatId/lastseen', () => {
    it('updates last seen forward and prevents moving backwards', async () => {
      const chatRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const chatId = chatRes.body.data.chatId as string;

      const msg1Res = await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: USER_ALICE, text: 'Message 1' });
      const msg2Res = await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: USER_ALICE, text: 'Message 2' });

      const msg1Id = msg1Res.body.data.id as string;
      const msg2Id = msg2Res.body.data.id as string;

      const firstLastSeen = await request(app)
        .post(`/chat/${chatId}/lastseen`)
        .send({ userId: USER_BOB, messageId: msg1Id });
      expect(firstLastSeen.status).toBe(200);
      expect(firstLastSeen.body.data.messageId).toBe(msg1Id);

      const advanceLastSeen = await request(app)
        .post(`/chat/${chatId}/lastseen`)
        .send({ userId: USER_BOB, messageId: msg2Id });
      expect(advanceLastSeen.status).toBe(200);
      expect(advanceLastSeen.body.data.messageId).toBe(msg2Id);

      const writesBeforeIdempotent = firestoreState.writeCount;
      const sameLastSeen = await request(app)
        .post(`/chat/${chatId}/lastseen`)
        .send({ userId: USER_BOB, messageId: msg2Id });
      expect(sameLastSeen.status).toBe(200);
      expect(sameLastSeen.body.data.lastSeenAt).toBe(
        advanceLastSeen.body.data.lastSeenAt,
      );
      expect(firestoreState.writeCount).toBe(writesBeforeIdempotent);

      const regressionRes = await request(app)
        .post(`/chat/${chatId}/lastseen`)
        .send({ userId: USER_BOB, messageId: msg1Id });
      expect(regressionRes.status).toBe(409);
      expect(regressionRes.body.success).toBe(false);

      const storedLastSeen = firestoreState
        .getCollectionMap(`chats/${chatId}/lastSeen`)
        .get(USER_BOB);
      expect(storedLastSeen?.messageId).toBe(msg2Id);
    });

    it('rejects messages belonging to a different chat and non-members', async () => {
      const chat1Res = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const chat2Res = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_CHARLIE,
      });

      const chat1Id = chat1Res.body.data.chatId as string;
      const chat2Id = chat2Res.body.data.chatId as string;

      const chat2Msg = await request(app)
        .post(`/chat/${chat2Id}/message/send`)
        .send({ senderId: USER_CHARLIE, text: 'In chat 2' });
      const chat2MsgId = chat2Msg.body.data.id as string;

      const crossChatRes = await request(app)
        .post(`/chat/${chat1Id}/lastseen`)
        .send({ userId: USER_BOB, messageId: chat2MsgId });
      expect(crossChatRes.status).toBe(404);

      const chat1Msg = await request(app)
        .post(`/chat/${chat1Id}/message/send`)
        .send({ senderId: USER_ALICE, text: 'In chat 1' });

      const nonMemberRes = await request(app)
        .post(`/chat/${chat1Id}/lastseen`)
        .send({ userId: USER_CHARLIE, messageId: chat1Msg.body.data.id });
      expect(nonMemberRes.status).toBe(403);
    });
  });

  describe('GET /user/:userId/chats', () => {
    it('returns an empty array when user has no chats and orders chats by updatedAt desc', async () => {
      const emptyRes = await request(app).get(`/user/${USER_ALICE}/chats`);
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body.data).toEqual([]);

      const chat1Res = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const chat2Res = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_CHARLIE,
      });

      const chat1Id = chat1Res.body.data.chatId as string;
      const chat2Id = chat2Res.body.data.chatId as string;

      // Wait 5ms and send a message in chat1 so chat1.updatedAt > chat2.updatedAt
      await new Promise((resolve) => setTimeout(resolve, 5));
      await request(app)
        .post(`/chat/${chat1Id}/message/send`)
        .send({ senderId: USER_ALICE, text: 'Bump chat 1' });

      const listRes = await request(app).get(`/user/${USER_ALICE}/chats`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data).toHaveLength(2);
      expect(listRes.body.data[0].chatId).toBe(chat1Id);
      expect(listRes.body.data[0].memberIds).toEqual([USER_ALICE, USER_BOB]);
      expect(listRes.body.data[1].chatId).toBe(chat2Id);
      expect(listRes.body.data[1].memberIds).toEqual([
        USER_ALICE,
        USER_CHARLIE,
      ]);
    });

    it('rejects missing users and invalid user UUIDs', async () => {
      const missingRes = await request(app).get(`/user/${MISSING_USER}/chats`);
      expect(missingRes.status).toBe(404);

      const invalidRes = await request(app).get('/user/invalid-uuid/chats');
      expect(invalidRes.status).toBe(400);
    });
  });

  describe('User management endpoints', () => {
    it('creates a user and rejects duplicate emails', async () => {
      const createRes = await request(app).post('/user/create').send({
        name: 'Dana',
        email: 'Dana@Example.com',
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.success).toBe(true);
      expect(createRes.body.data.name).toBe('Dana');
      expect(createRes.body.data.email).toBe('dana@example.com');
      expect(createRes.body.data.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      );

      const duplicateRes = await request(app).post('/user/create').send({
        name: 'Dana Clone',
        email: 'dana@example.com',
      });
      expect(duplicateRes.status).toBe(409);
    });
  });

  describe('Bonus: Group chat creation & member management', () => {
    it('enforces group admin permissions for adding/removing members and blocks modifying 1:1 chats', async () => {
      const groupRes = await request(app).post('/chat/group/create').send({
        name: 'Engineering Team',
        adminId: USER_ALICE,
        memberIds: [USER_ALICE, USER_BOB],
      });

      expect(groupRes.status).toBe(201);
      expect(groupRes.body.data.type).toBe('GROUP');
      expect(groupRes.body.data.name).toBe('Engineering Team');
      expect(groupRes.body.data.adminId).toBe(USER_ALICE);
      expect(groupRes.body.data.memberIds).toEqual([USER_ALICE, USER_BOB]);

      const groupChatId = groupRes.body.data.chatId as string;

      const nonAdminAddRes = await request(app)
        .post(`/chat/${groupChatId}/members`)
        .send({
          requesterId: USER_BOB,
          memberIds: [USER_CHARLIE],
        });
      expect(nonAdminAddRes.status).toBe(403);

      const addMemberRes = await request(app)
        .post(`/chat/${groupChatId}/members`)
        .send({
          requesterId: USER_ALICE,
          memberIds: [USER_CHARLIE],
        });
      expect(addMemberRes.status).toBe(200);
      expect(addMemberRes.body.data.memberIds).toEqual([
        USER_ALICE,
        USER_BOB,
        USER_CHARLIE,
      ]);

      const nonAdminRemoveRes = await request(app)
        .delete(`/chat/${groupChatId}/members/${USER_CHARLIE}`)
        .send({ requesterId: USER_BOB });
      expect(nonAdminRemoveRes.status).toBe(403);

      const removeOnlyAdminRes = await request(app)
        .delete(`/chat/${groupChatId}/members/${USER_ALICE}`)
        .send({ requesterId: USER_ALICE });
      expect(removeOnlyAdminRes.status).toBe(400);

      const removeMemberRes = await request(app)
        .delete(`/chat/${groupChatId}/members/${USER_CHARLIE}`)
        .send({ requesterId: USER_ALICE });
      expect(removeMemberRes.status).toBe(200);
      expect(removeMemberRes.body.data.memberIds).toEqual([
        USER_ALICE,
        USER_BOB,
      ]);

      const directRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const directChatId = directRes.body.data.chatId as string;

      const modifyDirectRes = await request(app)
        .post(`/chat/${directChatId}/members`)
        .send({
          requesterId: USER_ALICE,
          memberIds: [USER_CHARLIE],
        });
      expect(modifyDirectRes.status).toBe(400);
    });
  });

  describe('Bonus: Message edit & delete', () => {
    it('allows sender to edit and soft-delete a message, and rejects non-sender edits', async () => {
      const chatRes = await request(app).post('/chat/create').send({
        userAId: USER_ALICE,
        userBId: USER_BOB,
      });
      const chatId = chatRes.body.data.chatId as string;

      const sendRes = await request(app)
        .post(`/chat/${chatId}/message/send`)
        .send({ senderId: USER_ALICE, text: 'Initial text' });
      const messageId = sendRes.body.data.id as string;

      const forbiddenEdit = await request(app)
        .patch(`/chat/${chatId}/message/${messageId}`)
        .send({ userId: USER_BOB, text: 'Hacked text' });
      expect(forbiddenEdit.status).toBe(403);

      const editRes = await request(app)
        .patch(`/chat/${chatId}/message/${messageId}`)
        .send({ userId: USER_ALICE, text: 'Updated text' });
      expect(editRes.status).toBe(200);
      expect(editRes.body.data.text).toBe('Updated text');
      expect(editRes.body.data.editedAt).toBeTypeOf('string');

      const deleteRes = await request(app)
        .delete(`/chat/${chatId}/message/${messageId}`)
        .send({ userId: USER_ALICE });
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.data.deleted).toBe(true);

      const editAfterDelete = await request(app)
        .patch(`/chat/${chatId}/message/${messageId}`)
        .send({ userId: USER_ALICE, text: 'Too late' });
      expect(editAfterDelete.status).toBe(400);
    });
  });

  describe('Unknown routes and malformed JSON', () => {
    it('returns 404 for unknown routes, 400 for invalid JSON bodies, and includes x-request-id', async () => {
      const notFoundRes = await request(app).get('/unknown/endpoint');
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.headers['x-request-id']).toBeTypeOf('string');
      expect(notFoundRes.body).toEqual({
        success: false,
        message: 'Route not found',
        errors: [],
      });

      const badJsonRes = await request(app)
        .post('/chat/create')
        .set('Content-Type', 'application/json')
        .send('{ invalid json');
      expect(badJsonRes.status).toBe(400);
      expect(badJsonRes.body.success).toBe(false);
    });
  });
});
