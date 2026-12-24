import pino from 'pino';
import { envConfig } from './config/env.config.js';

export const logger = pino({
  level: envConfig.LOG_LEVEL,

  ...(envConfig.NODE_ENV === 'development' && {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
      },
    },
  }),
});
