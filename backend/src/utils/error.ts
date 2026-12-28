import { HTTP_STATUS_CODES } from '@/constants/httpStatusCodes.js';

export default class BaseError extends Error {
  public readonly isOperational: boolean;
  public override readonly name: string;
  public readonly status: string;
  public readonly httpCode: number;

  constructor(name: string, message: string, statusCode: number, isOperational: boolean) {
    super(message);
    this.name = name;
    this.httpCode = statusCode;
    this.status = statusCode >= 400 && statusCode < 500 ? 'error' : 'fail';
    this.isOperational = isOperational;

    Error.captureStackTrace(this);
  }
}

export class APIError extends BaseError {
  constructor(
    name = 'Bad Request',
    description: string,
    httpCode = HTTP_STATUS_CODES.BAD_REQUEST,
    isOperational = true,
  ) {
    super(name, description, httpCode, isOperational);
  }
}

export class NotFoundError extends BaseError {
  constructor(description = 'Not Found. Please check and try again.') {
    super('Not Found', description, HTTP_STATUS_CODES.NOT_FOUND, true);
  }
}

export class BadRequestError extends BaseError {
  constructor(description = 'Malformed or illegal. Some params or args are missing.') {
    super('Bad Request', description, HTTP_STATUS_CODES.BAD_REQUEST, true);
  }
}

export class UnauthorizedError extends BaseError {
  constructor(description = 'Not authorized to access. Login again.') {
    super('Unauthorized', description, HTTP_STATUS_CODES.UNAUTHORIZED, true);
  }
}

export class ForbiddenError extends BaseError {
  constructor(
    description = "You are forbidden and don't have permission from accessing this request.",
  ) {
    super('Forbidden', description, HTTP_STATUS_CODES.FORBIDDEN, true);
  }
}
