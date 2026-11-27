import { Router } from 'express';
import { validateRequest } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { ChatController } from './chat.controller';
import {
  addGroupMembersBodySchema,
  chatIdParamSchema,
  chatMemberParamsSchema,
  createChatBodySchema,
  createGroupChatBodySchema,
  removeGroupMemberBodySchema,
} from './chat.validation';

export const createChatRouter = (chatController: ChatController): Router => {
  const router = Router();

  router.post(
    '/create',
    validateRequest({ body: createChatBodySchema }),
    asyncHandler(chatController.createChat),
  );

  router.post(
    '/group/create',
    validateRequest({ body: createGroupChatBodySchema }),
    asyncHandler(chatController.createGroupChat),
  );

  router.post(
    '/:chatId/members',
    validateRequest({
      params: chatIdParamSchema,
      body: addGroupMembersBodySchema,
    }),
    asyncHandler(chatController.addGroupMembers),
  );

  router.delete(
    '/:chatId/members/:userId',
    validateRequest({
      params: chatMemberParamsSchema,
      body: removeGroupMemberBodySchema,
    }),
    asyncHandler(chatController.removeGroupMember),
  );

  return router;
};
