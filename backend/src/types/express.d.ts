import type { ApiResponse } from '@/utils/requestHandler.js';
declare global {
  namespace Express {
    interface Response {
      handleRequest: <T extends unknown>(data: ApiResponse<T>) => Response;
    }
    interface Request {
      userId?: number;
    }
  }
}
