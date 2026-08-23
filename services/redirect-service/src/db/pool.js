import pg from 'pg';

const { Pool } = pg;

/**
 * Creates and returns a PostgreSQL connection pool for the redirect service.
 * @returns {pg.Pool}
 */
export function createPool() {
  const poolConfig = process.env.DATABASE_URL
    ? { 
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
      }
    : {
        host: process.env.POSTGRES_HOST,
        port: Number(process.env.POSTGRES_PORT) || 5432,
        user: process.env.POSTGRES_USER,
        password: process.env.POSTGRES_PASSWORD,
        database: process.env.POSTGRES_DB,
      };

  return new Pool({
    ...poolConfig,
    max: 30, // Higher pool for read-heavy redirect traffic
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 3000,
  });
}
