import { musicControllers } from '@/controllers/index.js';
import { singleAudioUpload } from '@/middlewares/multer.js';
import { Router } from 'express';

const router = Router();

export const musicRouter = () => {
  router.get('/health', musicControllers.musicHealth);
  router.post('/', singleAudioUpload, musicControllers.uploadAudio);
  return router;
};
