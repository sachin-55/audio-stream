import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { envConfig } from '@/config/index.js';

if (!envConfig.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is missing!');
}

export const pool = new pg.Pool({
  connectionString: envConfig.DATABASE_URL,
  max: 20, // Maximum number of concurrent connections to Postgres
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// 2. Export the globally configured Drizzle client instance
export const db = drizzle({
  client: pool,
  logger: true, // Highly recommended: Prints the generated raw SQL to terminal!
});

export const connectDB = async () => {
  const client = await pool.connect(); // Forces an immediate connection & auth check
  client.release(); // Returns the connection back to the pool
  console.log('PostgreSQL connected');
};
