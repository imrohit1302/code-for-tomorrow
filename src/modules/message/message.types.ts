export interface MessageResponse {
  id: string;
  senderId: string;
  text: string;
  createdAt: string;
  updatedAt: string;
  editedAt?: string | null;
  deletedAt?: string | null;
  readBy: Record<string, string>;
}

export interface EditMessageInput {
  chatId: string;
  messageId: string;
  userId: string;
  text: string;
}

export interface DeleteMessageInput {
  chatId: string;
  messageId: string;
  userId: string;
}

export interface DeleteMessageResult {
  chatId: string;
  messageId: string;
  deleted: boolean;
  deletedAt: string;
}

export interface SendMessageInput {
  chatId: string;
  senderId: string;
  text: string;
}

export interface GetMessagesInput {
  chatId: string;
  limit: number;
  userId?: string;
}

export interface MarkMessageReadInput {
  chatId: string;
  messageId: string;
  userId: string;
}

export interface MarkMessageReadResult {
  chatId: string;
  messageId: string;
  userId: string;
  readAt: string;
}

export interface UpdateLastSeenInput {
  chatId: string;
  userId: string;
  messageId: string;
}

export interface LastSeenResponse {
  userId: string;
  messageId: string;
  lastSeenAt: string;
}
