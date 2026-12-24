import http from 'node:http';
import app, { registerErrorHandlers } from './app.js';
import { envConfig } from './config/index.js';
import { connectDB, pool } from './database/index.js';
import { initMusicFolders } from './scripts/index.js';
import { initRedis } from './database/redis.js';

const PORT = envConfig.PORT || 4000;

await connectDB();
await initRedis();
await initMusicFolders();

const httpServer = http.createServer(app);

// Register 404 and central error handler after both HTTP routes and /graphql
registerErrorHandlers();

await new Promise<void>((resolve) => {
  httpServer.listen(PORT, resolve);
});

console.log(
  `HTTP server running on http://localhost:${PORT} on ${envConfig.NODE_ENV} environment for ${process.env.npm_package_name}.`,
);

const shutdown = async (error: unknown) => {
  console.error('Fatal error:', error);

  httpServer.close(async () => {
    console.log('HTTP server closed');
    await pool.end();
    console.log('Database pool closed');
    process.exit(1);
  });

  // Don't wait forever for connections to close.
  setTimeout(() => {
    console.error('Forced shutdown');
    process.exit(1);
  }, 10_000).unref();
};

process.on('uncaughtException', shutdown);

process.on('unhandledRejection', (reason) => {
  shutdown(reason);
});
