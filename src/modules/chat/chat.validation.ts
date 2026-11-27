import Joi from 'joi';
import { uuidSchema } from '../../shared/utils/validation';
import { CreateChatInput, CreateGroupChatInput } from './chat.types';

export const MAX_GROUP_NAME_LENGTH = 120;
export const MIN_GROUP_MEMBERS = 2;
export const MAX_GROUP_MEMBERS = 100;

export interface ChatIdParams {
  chatId: string;
}

export interface ChatMemberParams {
  chatId: string;
  userId: string;
}

export interface AddGroupMembersBody {
  requesterId: string;
  memberIds: string[];
}

export interface RemoveGroupMemberBody {
  requesterId: string;
}

export const chatIdParamSchema = Joi.object<ChatIdParams>({
  chatId: uuidSchema.required(),
}).required();

export const chatMemberParamsSchema = Joi.object<ChatMemberParams>({
  chatId: uuidSchema.required(),
  userId: uuidSchema.required(),
}).required();

export const createChatBodySchema = Joi.object<CreateChatInput>({
  userAId: uuidSchema.required(),
  userBId: uuidSchema.required(),
}).required();

export const createGroupChatBodySchema = Joi.object<CreateGroupChatInput>({
  name: Joi.string()
    .trim()
    .min(1)
    .max(MAX_GROUP_NAME_LENGTH)
    .required()
    .messages({
      'string.base': 'name must be a string',
      'string.empty': 'Group name is required',
      'string.min': 'Group name is required',
      'string.max': `Group name cannot exceed ${MAX_GROUP_NAME_LENGTH} characters`,
      'any.required': 'Group name is required',
    }),
  adminId: uuidSchema.optional(),
  memberIds: Joi.array()
    .items(uuidSchema.required())
    .min(MIN_GROUP_MEMBERS)
    .max(MAX_GROUP_MEMBERS)
    .required()
    .messages({
      'array.base': 'memberIds must be an array of UUIDs',
      'array.min': `Group chat requires at least ${MIN_GROUP_MEMBERS} members`,
      'array.max': `Group chat cannot exceed ${MAX_GROUP_MEMBERS} members`,
      'any.required': 'memberIds is required',
    }),
}).required();

export const addGroupMembersBodySchema = Joi.object<AddGroupMembersBody>({
  requesterId: uuidSchema.required(),
  memberIds: Joi.array()
    .items(uuidSchema.required())
    .min(1)
    .max(MAX_GROUP_MEMBERS)
    .required()
    .messages({
      'array.base': 'memberIds must be an array of UUIDs',
      'array.min': 'At least one memberId is required',
      'array.max': `Cannot add more than ${MAX_GROUP_MEMBERS} members at once`,
      'any.required': 'memberIds is required',
    }),
}).required();

export const removeGroupMemberBodySchema = Joi.object<RemoveGroupMemberBody>({
  requesterId: uuidSchema.required(),
}).required();
