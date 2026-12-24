import { redisClient } from '@/database/redis.js';

export const defaultWorkerConfig = {
  connection: redisClient,
  concurrency: 2, // Limit simultaneous FFmpeg processes so CPU doesn't spike to 100%
};
