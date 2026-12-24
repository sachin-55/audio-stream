import type { NextFunction, Request, RequestHandler, Response } from 'express';

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasPrevPage: boolean;
  hasNextPage: boolean;
  prevPage: number | null;
  nextPage: number | null;
};

export type ApiResponse<T = unknown> = {
  statusCode?: number;
  message?: string;
  data?: T;
  pagination?: Pagination;
};

export const sendResponse = <T>(res: Response, payload: ApiResponse<T>) => {
  const { statusCode = 200, message, data, pagination } = payload;

  return res.status(statusCode).json({
    success: true,
    ...(message !== undefined && { message }),
    ...(data !== undefined && { data }),
    ...(pagination !== undefined && { pagination }),
  });
};

export const asyncHandler =
  (fn: RequestHandler): RequestHandler =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
