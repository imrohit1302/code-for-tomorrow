import Joi from 'joi';
import { uuidSchema } from '../../shared/utils/validation';

export const DEFAULT_MESSAGES_LIMIT = 50;
export const MAX_MESSAGES_LIMIT = 100;
export const MAX_MESSAGE_LENGTH = 4000;

export interface ChatIdParams {
  chatId: string;
}

export interface MessageIdParams {
  chatId: string;
  messageId: string;
}

export interface SendMessageBody {
  senderId: string;
  text: string;
}

export interface GetMessagesQuery {
  limit: number;
  userId?: string;
}

export interface GetMessagesHeaders {
  'x-user-id'?: string;
}

export interface MarkMessageReadBody {
  userId: string;
}

export interface UpdateLastSeenBody {
  userId: string;
  messageId: string;
}

export interface EditMessageBody {
  userId: string;
  text: string;
}

export interface DeleteMessageBody {
  userId: string;
}

const messageIdSchema = Joi.string()
  .trim()
  .min(1)
  .max(128)
  .pattern(/^[A-Za-z0-9._-]+$/)
  .invalid('.', '..')
  .messages({
    'string.base': 'messageId must be a string',
    'string.empty': 'messageId is required',
    'string.min': 'messageId is required',
    'string.max': 'messageId cannot exceed 128 characters',
    'string.pattern.base': 'Invalid messageId format',
    'any.invalid': 'Invalid messageId format',
    'any.required': 'messageId is required',
  });

export const chatIdParamSchema = Joi.object<ChatIdParams>({
  chatId: uuidSchema.required(),
}).required();

export const messageIdParamSchema = Joi.object<MessageIdParams>({
  chatId: uuidSchema.required(),
  messageId: messageIdSchema.required(),
}).required();

export const sendMessageBodySchema = Joi.object<SendMessageBody>({
  senderId: uuidSchema.required(),
  text: Joi.string()
    .trim()
    .min(1)
    .max(MAX_MESSAGE_LENGTH)
    .required()
    .messages({
      'string.base': 'text must be a string',
      'string.empty': 'Message text cannot be empty',
      'string.min': 'Message text cannot be empty',
      'string.max': `Message text cannot exceed ${MAX_MESSAGE_LENGTH} characters`,
      'any.required': 'Message text is required',
    }),
}).required();

export const getMessagesQuerySchema = Joi.object<GetMessagesQuery>({
  limit: Joi.number()
    .integer()
    .min(1)
    .max(MAX_MESSAGES_LIMIT)
    .empty('')
    .default(DEFAULT_MESSAGES_LIMIT)
    .messages({
      'number.base': 'limit must be an integer',
      'number.integer': 'limit must be an integer',
      'number.min': 'limit must be at least 1',
      'number.max': `limit cannot exceed ${MAX_MESSAGES_LIMIT}`,
    }),
  userId: uuidSchema.optional(),
});

export const getMessagesHeadersSchema = Joi.object<GetMessagesHeaders>({
  'x-user-id': uuidSchema.optional(),
}).unknown(true);

export const markMessageReadBodySchema = Joi.object<MarkMessageReadBody>({
  userId: uuidSchema.required(),
}).required();

export const updateLastSeenBodySchema = Joi.object<UpdateLastSeenBody>({
  userId: uuidSchema.required(),
  messageId: messageIdSchema.required(),
}).required();

export const editMessageBodySchema = Joi.object<EditMessageBody>({
  userId: uuidSchema.required(),
  text: Joi.string()
    .trim()
    .min(1)
    .max(MAX_MESSAGE_LENGTH)
    .required()
    .messages({
      'string.base': 'text must be a string',
      'string.empty': 'Message text cannot be empty',
      'string.min': 'Message text cannot be empty',
      'string.max': `Message text cannot exceed ${MAX_MESSAGE_LENGTH} characters`,
      'any.required': 'Message text is required',
    }),
}).required();

export const deleteMessageBodySchema = Joi.object<DeleteMessageBody>({
  userId: uuidSchema.required(),
}).required();
