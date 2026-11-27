import { Request, Response } from 'express';
import {
  getValidatedBody,
  getValidatedParams,
} from '../../middlewares/validate.middleware';
import { sendSuccess } from '../../shared/utils/response';
import { UserService } from './user.service';
import { CreateUserInput } from './user.types';
import { UserIdParams } from './user.validation';

export class UserController {
  constructor(private readonly userService: UserService) {}

  createUser = async (_req: Request, res: Response): Promise<void> => {
    const body = getValidatedBody<CreateUserInput>(res);
    const user = await this.userService.createUser(body);

    sendSuccess(res, 201, 'User created successfully', user);
  };

  listUserChats = async (_req: Request, res: Response): Promise<void> => {
    const { userId } = getValidatedParams<UserIdParams>(res);
    const chats = await this.userService.listUserChats(userId);

    sendSuccess(res, 200, 'User chats retrieved successfully', chats);
  };
}
