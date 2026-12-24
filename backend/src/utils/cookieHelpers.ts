import type { Response } from 'express';
import { envConfig } from '@/config/env.config.js';

const isProd = envConfig.NODE_ENV === 'production';

export const setAuthCookie = (res: Response, token: string) => {
  res.cookie('accessToken', token, {
    httpOnly: true, // Prevents XSS JavaScript access
    secure: isProd, // HTTPS only in production
    sameSite: isProd ? 'none' : 'lax', // 'none' if frontend & backend are on different domains in prod
    maxAge: 7 * 24 * 60 * 60 * 1000, // Match your JWT expiration (e.g., 7 days in ms)
    path: '/',
  });
};

export const clearAuthCookie = (res: Response) => {
  res.clearCookie('accessToken', {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  });
};
