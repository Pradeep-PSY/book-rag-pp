import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { Pool } from 'pg';
import dotenv from 'dotenv';
import { getDatabaseOptions } from '../db-config.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const pool = new Pool(getDatabaseOptions());

export async function runMigrations() {
  const migrationsDir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort();

  console.log('Running migrations...');

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    for (const file of files) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const applied = await client.query(
          'SELECT 1 FROM schema_migrations WHERE filename = $1',
          [file],
        );
        if (applied.rowCount > 0) {
          await client.query('COMMIT');
          continue;
        }

        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`✅ Executed ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`❌ Failed ${file}:`, err.message);
        throw err;
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }

  console.log('✅ All migrations completed.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runMigrations().catch(err => {
    console.error('❌ Migration failed:', err);
    process.exitCode = 1;
  });
}