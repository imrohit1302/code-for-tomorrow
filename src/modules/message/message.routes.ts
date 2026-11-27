import { Router } from 'express';
import { validateRequest } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { MessageController } from './message.controller';
import {
  chatIdParamSchema,
  deleteMessageBodySchema,
  editMessageBodySchema,
  getMessagesHeadersSchema,
  getMessagesQuerySchema,
  markMessageReadBodySchema,
  messageIdParamSchema,
  sendMessageBodySchema,
  updateLastSeenBodySchema,
} from './message.validation';

export const createMessageRouter = (
  messageController: MessageController,
): Router => {
  const router = Router();

  router.post(
    '/:chatId/message/send',
    validateRequest({
      params: chatIdParamSchema,
      body: sendMessageBodySchema,
    }),
    asyncHandler(messageController.sendMessage),
  );

  router.get(
    '/:chatId/messages',
    validateRequest({
      params: chatIdParamSchema,
      query: getMessagesQuerySchema,
      headers: getMessagesHeadersSchema,
    }),
    asyncHandler(messageController.getMessages),
  );

  router.post(
    '/:chatId/message/:messageId/read',
    validateRequest({
      params: messageIdParamSchema,
      body: markMessageReadBodySchema,
    }),
    asyncHandler(messageController.markMessageRead),
  );

  router.post(
    '/:chatId/lastseen',
    validateRequest({
      params: chatIdParamSchema,
      body: updateLastSeenBodySchema,
    }),
    asyncHandler(messageController.updateLastSeen),
  );

  router.patch(
    '/:chatId/message/:messageId',
    validateRequest({
      params: messageIdParamSchema,
      body: editMessageBodySchema,
    }),
    asyncHandler(messageController.editMessage),
  );

  router.delete(
    '/:chatId/message/:messageId',
    validateRequest({
      params: messageIdParamSchema,
      body: deleteMessageBodySchema,
    }),
    asyncHandler(messageController.deleteMessage),
  );

  return router;
};
