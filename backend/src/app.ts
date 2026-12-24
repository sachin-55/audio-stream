import { centralErrorHandler, initMiddlewares } from '@/middlewares/index.js';
import { notFoundHandler } from '@/middlewares/errors.middleware.js';
import express from 'express';
import { MainRouter } from './routes/index.js';

const app = express();

initMiddlewares(app);

// HTTP REST routes
app.use('/api/v1', MainRouter);

export const registerErrorHandlers = () => {
  app.use(notFoundHandler);
  app.use(centralErrorHandler);
};

export default app;
