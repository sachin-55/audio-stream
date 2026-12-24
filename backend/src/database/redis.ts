import { envConfig } from '@/config/env.config.js';
import { Redis } from 'ioredis';

export const redisClient = new Redis({
  host: envConfig.REDIS_HOST || 'localhost',
  port: Number(envConfig.REDIS_PORT) || 6379,
  ...(envConfig.REDIS_USER && { username: envConfig.REDIS_USER }),
  ...(envConfig.REDIS_PASSWORD && { password: envConfig.REDIS_PASSWORD }),
  maxRetriesPerRequest: null,
});

redisClient.on('error', (err) => {
  console.error('Redis Client Error:', err);
});

export const initRedis = async () => {
  await redisClient.ping();
  console.log('Redis connected successfully');
};
