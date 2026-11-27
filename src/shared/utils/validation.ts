import Joi from 'joi';
import { ErrorDetail } from '../errors/AppError';

const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export const uuidSchema = Joi.string()
  .trim()
  .pattern(UUID_PATTERN)
  .lowercase()
  .messages({
    'string.base': '{{#label}} must be a string',
    'string.empty': '{{#label}} is required',
    'string.pattern.base': '{{#label}} must be a valid UUID',
    'any.required': '{{#label}} is required',
  });

export const formatJoiErrors = (error: Joi.ValidationError): ErrorDetail[] => {
  return error.details.map((detail) => {
    const field = detail.path.length > 0 ? detail.path.join('.') : undefined;
    const message = detail.message.replaceAll('"', '');
    return field ? { field, message } : { message };
  });
};
