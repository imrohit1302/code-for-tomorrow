import { Request, Response } from 'express';
import {
  getValidatedBody,
  getValidatedParams,
} from '../../middlewares/validate.middleware';
import { sendSuccess } from '../../shared/utils/response';
import { ChatService } from './chat.service';
import { CreateChatInput, CreateGroupChatInput } from './chat.types';
import {
  AddGroupMembersBody,
  ChatIdParams,
  ChatMemberParams,
  RemoveGroupMemberBody,
} from './chat.validation';

export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  createChat = async (_req: Request, res: Response): Promise<void> => {
    const body = getValidatedBody<CreateChatInput>(res);
    const result = await this.chatService.createOrGetChat(body);

    const statusCode = result.created ? 201 : 200;
    const message = result.created
      ? 'Chat created successfully'
      : 'Chat retrieved successfully';

    sendSuccess(res, statusCode, message, { chatId: result.chatId });
  };

  createGroupChat = async (_req: Request, res: Response): Promise<void> => {
    const body = getValidatedBody<CreateGroupChatInput>(res);
    const result = await this.chatService.createGroupChat(body);

    sendSuccess(res, 201, 'Group chat created successfully', result);
  };

  addGroupMembers = async (_req: Request, res: Response): Promise<void> => {
    const { chatId } = getValidatedParams<ChatIdParams>(res);
    const body = getValidatedBody<AddGroupMembersBody>(res);

    const result = await this.chatService.addGroupMembers({
      chatId,
      requesterId: body.requesterId,
      memberIds: body.memberIds,
    });

    sendSuccess(res, 200, 'Group members updated successfully', result);
  };

  removeGroupMember = async (_req: Request, res: Response): Promise<void> => {
    const { chatId, userId } = getValidatedParams<ChatMemberParams>(res);
    const { requesterId } = getValidatedBody<RemoveGroupMemberBody>(res);

    const result = await this.chatService.removeGroupMember({
      chatId,
      requesterId,
      targetUserId: userId,
    });

    sendSuccess(res, 200, 'Group member removed successfully', result);
  };
}
