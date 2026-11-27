import { PrismaClient } from '@prisma/client';
import express, { Express } from 'express';
import { Firestore } from 'firebase-admin/firestore';
import helmet from 'helmet';
import { errorMiddleware } from './middlewares/error.middleware';
import { notFoundMiddleware } from './middlewares/not-found.middleware';
import { requestLoggerMiddleware } from './middlewares/request-logger.middleware';
import { ChatController } from './modules/chat/chat.controller';
import { ChatRepository } from './modules/chat/chat.repository';
import { ChatService } from './modules/chat/chat.service';
import { MessageController } from './modules/message/message.controller';
import { MessageRepository } from './modules/message/message.repository';
import { MessageService } from './modules/message/message.service';
import { UserController } from './modules/user/user.controller';
import { UserRepository } from './modules/user/user.repository';
import { UserService } from './modules/user/user.service';
import { RouteControllers, createApiRouter } from './routes/index';

export type AppControllers = RouteControllers;

export const createApp = (controllers: AppControllers): Express => {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '64kb' }));
  app.use(requestLoggerMiddleware);

  app.use(createApiRouter(controllers));

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
};

export const createAppFromClients = (
  prisma: PrismaClient,
  firestore: Firestore,
): Express => {
  const userRepository = new UserRepository(prisma);
  const chatRepository = new ChatRepository(prisma);
  const messageRepository = new MessageRepository(firestore);

  const chatService = new ChatService(chatRepository, userRepository);
  const userService = new UserService(userRepository, chatRepository);
  const messageService = new MessageService(messageRepository, chatService);

  return createApp({
    chatController: new ChatController(chatService),
    messageController: new MessageController(messageService),
    userController: new UserController(userService),
  });
};
