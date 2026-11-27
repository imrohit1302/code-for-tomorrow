import { Router } from 'express';
import { ChatController } from '../modules/chat/chat.controller';
import { createChatRouter } from '../modules/chat/chat.routes';
import { MessageController } from '../modules/message/message.controller';
import { createMessageRouter } from '../modules/message/message.routes';
import { UserController } from '../modules/user/user.controller';
import { createUserRouter } from '../modules/user/user.routes';

export interface RouteControllers {
  chatController: ChatController;
  messageController: MessageController;
  userController: UserController;
}

export const createApiRouter = (controllers: RouteControllers): Router => {
  const router = Router();

  const chatDomainRouter = Router();
  chatDomainRouter.use(createChatRouter(controllers.chatController));
  chatDomainRouter.use(createMessageRouter(controllers.messageController));

  router.use('/chat', chatDomainRouter);
  router.use('/user', createUserRouter(controllers.userController));

  return router;
};
