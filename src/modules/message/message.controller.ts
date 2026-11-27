import { Request, Response } from 'express';
import {
  getValidatedBody,
  getValidatedHeaders,
  getValidatedParams,
  getValidatedQuery,
} from '../../middlewares/validate.middleware';
import { sendSuccess } from '../../shared/utils/response';
import { MessageService } from './message.service';
import {
  ChatIdParams,
  DeleteMessageBody,
  EditMessageBody,
  GetMessagesHeaders,
  GetMessagesQuery,
  MarkMessageReadBody,
  MessageIdParams,
  SendMessageBody,
  UpdateLastSeenBody,
} from './message.validation';

export class MessageController {
  constructor(private readonly messageService: MessageService) {}

  sendMessage = async (_req: Request, res: Response): Promise<void> => {
    const { chatId } = getValidatedParams<ChatIdParams>(res);
    const { senderId, text } = getValidatedBody<SendMessageBody>(res);

    const message = await this.messageService.sendMessage({
      chatId,
      senderId,
      text,
    });

    sendSuccess(res, 201, 'Message sent successfully', message);
  };

  getMessages = async (_req: Request, res: Response): Promise<void> => {
    const { chatId } = getValidatedParams<ChatIdParams>(res);
    const { limit, userId } = getValidatedQuery<GetMessagesQuery>(res);
    const headers = getValidatedHeaders<GetMessagesHeaders>(res);

    const messages = await this.messageService.getMessages({
      chatId,
      limit,
      userId: userId ?? headers['x-user-id'],
    });

    sendSuccess(res, 200, 'Messages retrieved successfully', messages);
  };

  markMessageRead = async (_req: Request, res: Response): Promise<void> => {
    const { chatId, messageId } = getValidatedParams<MessageIdParams>(res);
    const { userId } = getValidatedBody<MarkMessageReadBody>(res);

    const result = await this.messageService.markMessageRead({
      chatId,
      messageId,
      userId,
    });

    sendSuccess(res, 200, 'Message marked as read', result);
  };

  updateLastSeen = async (_req: Request, res: Response): Promise<void> => {
    const { chatId } = getValidatedParams<ChatIdParams>(res);
    const { userId, messageId } = getValidatedBody<UpdateLastSeenBody>(res);

    const result = await this.messageService.updateLastSeen({
      chatId,
      userId,
      messageId,
    });

    sendSuccess(res, 200, 'Last seen updated successfully', result);
  };

  editMessage = async (_req: Request, res: Response): Promise<void> => {
    const { chatId, messageId } = getValidatedParams<MessageIdParams>(res);
    const { userId, text } = getValidatedBody<EditMessageBody>(res);

    const updated = await this.messageService.editMessage({
      chatId,
      messageId,
      userId,
      text,
    });

    sendSuccess(res, 200, 'Message updated successfully', updated);
  };

  deleteMessage = async (_req: Request, res: Response): Promise<void> => {
    const { chatId, messageId } = getValidatedParams<MessageIdParams>(res);
    const { userId } = getValidatedBody<DeleteMessageBody>(res);

    const result = await this.messageService.deleteMessage({
      chatId,
      messageId,
      userId,
    });

    sendSuccess(res, 200, 'Message deleted successfully', result);
  };
}
