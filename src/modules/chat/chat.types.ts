export type ChatKind = 'DIRECT' | 'GROUP';
export type ChatMemberRole = 'ADMIN' | 'MEMBER';

export interface CreateChatInput {
  userAId: string;
  userBId: string;
}

export interface CreateChatResult {
  chatId: string;
  created: boolean;
}

export interface CreateGroupChatInput {
  name: string;
  adminId?: string;
  memberIds: string[];
}

export interface CreateGroupChatResult {
  chatId: string;
  type: 'GROUP';
  name: string;
  adminId: string;
  memberIds: string[];
}

export interface AddGroupMembersInput {
  chatId: string;
  requesterId: string;
  memberIds: string[];
}

export interface GroupMembersResult {
  chatId: string;
  memberIds: string[];
}

export interface RemoveGroupMemberInput {
  chatId: string;
  requesterId: string;
  targetUserId: string;
}

export interface RemoveGroupMemberResult {
  chatId: string;
  removedUserId: string;
  memberIds: string[];
}

export interface ChatAccessResult {
  chatExists: boolean;
  isMember: boolean;
}

export interface ChatDetailMember {
  userId: string;
  role: ChatMemberRole;
}

export interface ChatDetail {
  id: string;
  type: ChatKind;
  name: string | null;
  members: ChatDetailMember[];
}

export interface ChatWithMembers {
  id: string;
  type: ChatKind;
  name: string | null;
  createdAt: Date;
  updatedAt: Date;
  memberIds: string[];
}
