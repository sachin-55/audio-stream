import { HTTP_STATUS_CODES } from '@/constants/httpStatusCodes.js';
import { APIError } from '@/utils/error.js';
import { type ErrorRequestHandler, type RequestHandler } from 'express';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(HTTP_STATUS_CODES.NOT_FOUND).json({
    status: HTTP_STATUS_CODES.NOT_FOUND,
    msg: `Path ${req.originalUrl} not found`,
  });
};

export const centralErrorHandler: ErrorRequestHandler = async (error, _req, res, _next) => {
  const NODE_ENV = process.env.NODE_ENV;
  const statusCode =
    typeof error?.httpCode === 'number'
      ? error.httpCode
      : typeof error?.statusCode === 'number'
        ? error.statusCode
        : HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR;

  // Determine if the error is "trusted" (programmer error)

  let prodError = {
    ...error,
    name: error.name,
    message: error.message,
    status: error.status,
  };

  // Handle development (show full error)
  if (NODE_ENV === 'development') {
    return res.status(statusCode).json({
      status: error.status,
      message: error.message,
      name: error.name,
      err: error,
      stack: error.stack,
    });
  }

  // Handle production (sanitized errors)
  prodError.statusCode = statusCode;

  if (error.name === 'JsonWebTokenError') {
    prodError = new APIError(
      'JWT Token Error',
      'Your token is invalid! Please log in again!!',
      HTTP_STATUS_CODES.UNAUTHORIZED,
    );
  }

  if (error.name === 'TokenExpiredError') {
    prodError = new APIError(
      'JWT Token Expired',
      'Your token has expired! Please log in again!!',
      HTTP_STATUS_CODES.UNAUTHORIZED,
    );
  }

  return res.status(prodError.statusCode).json({
    status: prodError?.status,
    statusCode: prodError?.statusCode,
    name: prodError?.name || 'Internal Server Error',
    message: prodError?.message || 'Something went wrong.',
  });
};
