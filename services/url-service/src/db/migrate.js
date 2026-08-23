import pg from 'pg';

const { Pool } = pg;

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

/** @type {pg.Pool} */
export const pool = new Pool({
  ...poolConfig,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

/**
 * Runs all database migrations on startup.
 * Idempotent — safe to run multiple times.
 */
export async function runMigrations() {
  const client = await pool.connect();
  try {
    console.log('[url-service] Running migrations…');

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id          SERIAL PRIMARY KEY,
        email       VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at  TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS api_keys (
        id         SERIAL PRIMARY KEY,
        user_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
        key_value  VARCHAR(255) UNIQUE NOT NULL,
        key_label  VARCHAR(100) DEFAULT 'Default',
        is_active  BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS links (
        id              SERIAL PRIMARY KEY,
        user_id         INTEGER REFERENCES users(id) ON DELETE CASCADE,
        original_url    TEXT NOT NULL,
        short_code      VARCHAR(20) UNIQUE NOT NULL,
        custom_alias    VARCHAR(50) UNIQUE,
        campaign_source VARCHAR(100),
        campaign_medium VARCHAR(100),
        campaign_name   VARCHAR(100),
        expires_at      TIMESTAMPTZ,
        click_count     INTEGER DEFAULT 0,
        is_active       BOOLEAN DEFAULT TRUE,
        created_at      TIMESTAMPTZ DEFAULT NOW(),
        updated_at      TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_links_short_code ON links(short_code);
      CREATE INDEX IF NOT EXISTS idx_links_custom_alias ON links(custom_alias);
      CREATE INDEX IF NOT EXISTS idx_links_user_id ON links(user_id);
      CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON api_keys(user_id);
    `);

    // Trigger to update updated_at automatically
    await client.query(`
      CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
      $$ LANGUAGE plpgsql;
    `);

    await client.query(`
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_trigger WHERE tgname = 'links_updated_at'
        ) THEN
          CREATE TRIGGER links_updated_at
          BEFORE UPDATE ON links
          FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
        END IF;
      END $$;
    `);

    console.log('[url-service] Migrations complete.');
  } finally {
    client.release();
  }
}
