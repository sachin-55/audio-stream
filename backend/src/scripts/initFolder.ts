import fs from 'node:fs/promises';
import path from 'node:path';
import { envConfig } from '@/config/env.config.js';

export const initMusicFolders = async () => {
  const { ROOTS, UPLOADS_KEY, PROCESSED_KEY, TEMP_KEY } = envConfig;

  if (!ROOTS || !UPLOADS_KEY || !PROCESSED_KEY || !TEMP_KEY) {
    throw new Error('Missing required folder path environment variables');
  }

  const paths = {
    uploaded: path.resolve(ROOTS, UPLOADS_KEY),
    processed: path.resolve(ROOTS, PROCESSED_KEY),
    temp: path.resolve(ROOTS, TEMP_KEY),
  };

  // Create all directories concurrently without blocking the event loop
  await Promise.all(Object.values(paths).map((dirPath) => fs.mkdir(dirPath, { recursive: true })))
    .then(() => {
      console.log('All directories created successfully');
    })
    .catch((e) => {
      console.log('Failed to create directories. Please check the environment variables.', e);
      throw e;
    });

  return paths;
};
