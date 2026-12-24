import { pinoHttp } from 'pino-http';

import { logger } from '../logger.js';

export const httpLogger = pinoHttp({
  logger,
  // redact: {
  //   paths: ['req.headers.authorization', 'req.headers.cookie'],
  //   censor: '[REDACTED]',
  // },
});
