import express, { type Express } from 'express';
import cors from 'cors';
import { corsOptions } from '@/config/index.js';
import helmet from 'helmet';
import crypto from 'node:crypto';
import morgan from 'morgan';
import { httpLogger } from './http-logger.js';
import cookieParser from 'cookie-parser';
import { sendResponseMiddleware } from './responsePromise.js';

export const initMiddlewares = (app: Express) => {
  app.use(httpLogger);
  app.use(cors(corsOptions));
  app.use(
    helmet({
      crossOriginEmbedderPolicy: process.env.NODE_ENV === 'production',
      contentSecurityPolicy: process.env.NODE_ENV === 'production',
    }),
  );
  if (process.env.NODE_ENV !== 'production') {
    app.use(morgan('dev'));
  }
  app.use(cookieParser());
  app.use(
    express.json({
      limit: '1mb',
    }),
  );

  app.use(
    express.urlencoded({
      extended: true,
      limit: '1mb',
    }),
  );

  app.use((req, res, next) => {
    const requestId = req.header('x-request-id') ?? crypto.randomUUID();
    res.setHeader('x-request-id', requestId);
    next();
  });

  app.use(sendResponseMiddleware);
};

export { centralErrorHandler } from './errors.middleware.js';
