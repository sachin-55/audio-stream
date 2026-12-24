import { defineConfig } from 'drizzle-kit';
import { envConfig } from './src/config';

export default defineConfig({
  out: './src/database/migrations', // Where raw .sql files will be saved
  schema: './src/modelSchema/index.ts', // Path to your schema definitions
  dialect: 'postgresql',
  dbCredentials: {
    url: envConfig?.DATABASE_URL!,
  },
});
