import { musicControllers } from '@/controllers/index.js';
import { singleAudioUpload } from '@/middlewares/multer.js';
import { Router } from 'express';

const router = Router();

export const musicRouter = () => {
  router.get('/health', musicControllers.musicHealth);
  router.get('/', musicControllers.getAllMusics);
  router.post('/', singleAudioUpload, musicControllers.uploadAudio);
  router.get('/:audioId/play', musicControllers.playAudio);
  router.get('/:audioId/hls/master', musicControllers.getMasterPlaylist);
  router.get('/:audioId/hls/:quality/playlist', musicControllers.getRenditionPlaylist);
  router.get('/:audioId/hls/:quality/:fileName', musicControllers.streamAudioSegment);
  return router;
};
