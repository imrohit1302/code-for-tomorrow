import { ChatKind } from '../chat/chat.types';

export interface UserSummary {
  id: string;
}

export interface CreateUserInput {
  name: string;
  email: string;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserChatItem {
  chatId: string;
  type: ChatKind;
  name: string | null;
  memberIds: string[];
  createdAt: string;
  updatedAt: string;
}
