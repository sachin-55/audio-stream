import { envConfig } from './index.js';

const isDev = envConfig.NODE_ENV !== 'production';

const allowedOrigins = envConfig.WHITE_LISTED_ORIGINS || [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

export const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    // Allow requests with no origin (mobile apps, curl, server-to-server, Postman)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin) || isDev) {
      return callback(null, true);
    }

    return callback(new Error(`Origin ${origin} not allowed by CORS`), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'X-Request-ID',
    'Accept',
    'Origin',
  ],
  exposedHeaders: ['Content-Range', 'X-Total-Count'],
  maxAge: 86400, // preflight cache 24h
};
