import { logger } from '../../shared/logger/logger';
import { ChatService } from '../chat/chat.service';
import { MessageRepository } from './message.repository';
import {
  DeleteMessageInput,
  DeleteMessageResult,
  EditMessageInput,
  GetMessagesInput,
  LastSeenResponse,
  MarkMessageReadInput,
  MarkMessageReadResult,
  MessageResponse,
  SendMessageInput,
  UpdateLastSeenInput,
} from './message.types';

export class MessageService {
  constructor(
    private readonly messageRepository: MessageRepository,
    private readonly chatService: ChatService,
  ) {}

  async sendMessage(input: SendMessageInput): Promise<MessageResponse> {
    await this.chatService.verifyChatAccess(input.chatId, input.senderId);

    const message = await this.messageRepository.createMessage(
      input.chatId,
      input.senderId,
      input.text,
    );

    try {
      await this.chatService.touchChatActivity(input.chatId);
    } catch {
      logger.warn(
        { chatId: input.chatId },
        'Message persisted but failed to update chat activity timestamp',
      );
    }

    logger.info(
      { chatId: input.chatId, messageId: message.id, senderId: input.senderId },
      'Message sent successfully',
    );

    return message;
  }

  async getMessages(input: GetMessagesInput): Promise<MessageResponse[]> {
    await this.chatService.verifyChatAccess(input.chatId, input.userId);

    const messages = await this.messageRepository.getMessages(
      input.chatId,
      input.limit,
    );

    logger.debug(
      { chatId: input.chatId, limit: input.limit, count: messages.length },
      'Messages retrieved',
    );

    return messages;
  }

  async markMessageRead(
    input: MarkMessageReadInput,
  ): Promise<MarkMessageReadResult> {
    await this.chatService.verifyChatAccess(input.chatId, input.userId);

    const result = await this.messageRepository.markMessageRead(
      input.chatId,
      input.messageId,
      input.userId,
    );

    logger.debug(
      { chatId: input.chatId, messageId: input.messageId, userId: input.userId },
      'Message read status updated',
    );

    return result;
  }

  async updateLastSeen(input: UpdateLastSeenInput): Promise<LastSeenResponse> {
    await this.chatService.verifyChatAccess(input.chatId, input.userId);

    const result = await this.messageRepository.updateLastSeen(
      input.chatId,
      input.userId,
      input.messageId,
    );

    logger.debug(
      { chatId: input.chatId, userId: input.userId, messageId: input.messageId },
      'Last seen updated',
    );

    return result;
  }

  async editMessage(input: EditMessageInput): Promise<MessageResponse> {
    await this.chatService.verifyChatAccess(input.chatId, input.userId);

    const updated = await this.messageRepository.editMessage(
      input.chatId,
      input.messageId,
      input.userId,
      input.text,
    );

    try {
      await this.chatService.touchChatActivity(input.chatId);
    } catch {
      logger.warn(
        { chatId: input.chatId },
        'Message edited but failed to update chat activity timestamp',
      );
    }

    logger.info(
      { chatId: input.chatId, messageId: input.messageId, userId: input.userId },
      'Message edited successfully',
    );

    return updated;
  }

  async deleteMessage(
    input: DeleteMessageInput,
  ): Promise<DeleteMessageResult> {
    await this.chatService.verifyChatAccess(input.chatId, input.userId);

    const result = await this.messageRepository.deleteMessage(
      input.chatId,
      input.messageId,
      input.userId,
    );

    try {
      await this.chatService.touchChatActivity(input.chatId);
    } catch {
      logger.warn(
        { chatId: input.chatId },
        'Message deleted but failed to update chat activity timestamp',
      );
    }

    logger.info(
      { chatId: input.chatId, messageId: input.messageId, userId: input.userId },
      'Message deleted successfully',
    );

    return result;
  }
}
