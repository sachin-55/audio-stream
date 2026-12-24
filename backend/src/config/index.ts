export { envConfig } from './env.config.js';
export { corsOptions } from './cors.config.js';

export const getPlatform = () => {
  const platform = process.platform;

  if (platform === 'linux') {
    console.log('Running on Linux');
    return 'linux';
  } else if (platform === 'win32') {
    console.log('Running on Windows');
    return 'windows';
  } else if (platform === 'darwin') {
    console.log('Running on macOS');
    return 'macos';
  } else {
    console.log(`Other OS: ${platform}`);
    return platform;
  }
};
