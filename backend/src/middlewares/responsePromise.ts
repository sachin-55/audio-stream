import { sendResponse, type ApiResponse } from '@/utils/requestHandler.js';
import type { NextFunction, Request, Response } from 'express';

export const sendResponseMiddleware = (_req: Request, res: Response, next: NextFunction) => {
  res.handleRequest = (data: ApiResponse) => sendResponse(res, data);
  next();
};
