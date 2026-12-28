import { Router } from 'express';
import { authRouter } from './authRouter.js';
import { musicRouter } from './musicRouter.js';

export const MainRouter = Router();

MainRouter.get('/', (_req, res) => {
  return res.handleRequest({ message: 'Welcome to Bill Share API' });
});

// Auth router

MainRouter.use('/auth', authRouter());
MainRouter.use('/musics', musicRouter());
