import { Router } from 'express';
import { validateRequest } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { UserController } from './user.controller';
import { createUserBodySchema, userIdParamSchema } from './user.validation';

export const createUserRouter = (userController: UserController): Router => {
  const router = Router();

  router.post(
    '/create',
    validateRequest({ body: createUserBodySchema }),
    asyncHandler(userController.createUser),
  );

  router.get(
    '/:userId/chats',
    validateRequest({ params: userIdParamSchema }),
    asyncHandler(userController.listUserChats),
  );

  return router;
};

