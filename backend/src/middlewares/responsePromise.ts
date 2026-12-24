import { sendResponse, type ApiResponse } from '@/utils/requestHandler.js';
import type { NextFunction, Request, Response } from 'express';

export const sendResponseMiddleware = (_req: Request, res: Response, next: NextFunction) => {
  res.handleRequest = <T extends unknown>(data: ApiResponse<T>) => sendResponse(res, data);
  next();
};
