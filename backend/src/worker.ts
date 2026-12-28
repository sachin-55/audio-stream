import { bgRenditionWorker } from '@/workers/bgRendition.worker.js';
import { renditionWorker } from '@/workers/rendition.worker.js';
import { initMusicFolders } from './scripts/initFolder.js';
import { redisClient } from './database/redis.js';

const startWorker = async () => {
  try {
    // 1. Ensure upload/temp/processed folders exist before jobs start
    await initMusicFolders();

    console.log('🎵 Background Rendition Worker is running and listening for jobs...');
  } catch (err) {
    console.error('Failed to start worker:', err);
    process.exit(1);
  }
};

// 2. Graceful Shutdown: Wait for active FFmpeg jobs to finish before exiting
const shutdown = async (signal: string) => {
  console.log(`\nReceived ${signal}. Closing worker gracefully...`);
  try {
    // Waits for currently running jobs to finish, stops picking up new ones
    await bgRenditionWorker.close();
    await renditionWorker.close();
    await redisClient.quit();
    console.log('Worker shut down cleanly.');
    process.exit(0);
  } catch (err) {
    console.error('Error during worker shutdown:', err);
    process.exit(1);
  }
};

process.on('SIGINT', () => shutdown('SIGINT')); // Ctrl+C in terminal
process.on('SIGTERM', () => shutdown('SIGTERM')); // Docker / PM2 / cloud stop signal

startWorker();
