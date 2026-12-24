import { Router } from 'express';
import { authRouter } from './authRouter.js';

export const MainRouter = Router();

MainRouter.get('/', (_req, res) => {
  res.handleRequest({ message: 'Welcome to Bill Share API' });
});

// Auth router
MainRouter.use('/auth', authRouter());

// MainRouter.all('/{*splat}', (req, res) => {
//   res.status(404).json({
//     status: 404,
//     msg: `Path /${req.params.splat?.join('/') ?? ''}${Object.keys(req.query).length > 0 ? '?' : ''}${Object.entries(
//       req.query,
//     )
//       .map(([key, value]) => `${key}=${value}`)
//       .join('&')} not found`,
//   });
// });
