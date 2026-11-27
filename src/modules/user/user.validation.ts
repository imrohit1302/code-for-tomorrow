import Joi from 'joi';
import { uuidSchema } from '../../shared/utils/validation';
import { CreateUserInput } from './user.types';

export interface UserIdParams {
  userId: string;
}

export const userIdParamSchema = Joi.object<UserIdParams>({
  userId: uuidSchema.required(),
}).required();

export const createUserBodySchema = Joi.object<CreateUserInput>({
  name: Joi.string()
    .trim()
    .min(1)
    .max(120)
    .required()
    .messages({
      'string.base': 'name must be a string',
      'string.empty': 'name is required',
      'string.min': 'name is required',
      'string.max': 'name cannot exceed 120 characters',
      'any.required': 'name is required',
    }),
  email: Joi.string()
    .trim()
    .lowercase()
    .email({ tlds: { allow: false } })
    .max(255)
    .required()
    .messages({
      'string.base': 'email must be a string',
      'string.empty': 'email is required',
      'string.email': 'email must be a valid email address',
      'string.max': 'email cannot exceed 255 characters',
      'any.required': 'email is required',
    }),
}).required();
