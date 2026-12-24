import { redisClient } from '@/database/redis.js';

export const defaultWorkerConfig = {
  connection: redisClient,
  concurrency: 2, // Limit simultaneous FFmpeg processes so CPU doesn't spike to 100%
};

export const defaultQueueConfig = {
  connection: redisClient,
  defaultJobOptions: {
    attempts: 3, // Retry failed FFmpeg jobs up to 3 times
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true, // Keep Redis memory clean
    removeOnFail: 100, // Keep last 100 failed jobs for debugging
  },
};
