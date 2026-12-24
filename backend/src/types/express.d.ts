namespace Express {
  interface Response {
    handleRequest: <T extends Record<string, unknown>>(data: ApiResponse<T>) => Response;
  }
  interface Request {
    userId?: number;
  }
}
