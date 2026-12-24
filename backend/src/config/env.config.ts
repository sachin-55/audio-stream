import { z } from 'zod';
import 'dotenv/config';
import type { SignOptions } from 'jsonwebtoken';

type ExpiresIn = Exclude<SignOptions['expiresIn'], undefined>;

const envSchema = z.object({
  PORT: z.coerce.number().int().positive(),
  NODE_ENV: z.enum(['development', 'production', 'test']),
  DATABASE_URL: z.string(),
  JWT_SECRET: z.string(),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+(ms|s|m|h|d|w|y)?$/, 'Invalid duration format (e.g., 3600, 15m, 7d)')
    .transform((val): ExpiresIn => {
      // If it's purely digits (e.g., "3600"), return it as a number (seconds)
      if (/^\d+$/.test(val)) {
        return Number(val);
      }
      // Otherwise, return it as a duration string (e.g., "7d")
      return val as ExpiresIn;
    }),

  WHITE_LISTED_ORIGINS: z.string().transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  ),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  UPLOADS_KEY: z.string(),
  PROCESSED_KEY: z.string(),
  TEMP_KEY: z.string(),
  ROOTS: z.string(),
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_USER: z.string().optional(),
  REDIS_PASSWORD: z
    .string()
    .optional()
    .refine((val) => !val || val.length >= 8, {
      message: 'Redis password must be at least 8 characters long',
    }),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error('❌ Invalid environment variables');

  console.error(result.error.flatten().fieldErrors);

  process.exit(1);
}

export const envConfig = result.data;
