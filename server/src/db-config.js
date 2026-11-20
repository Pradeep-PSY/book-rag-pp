export function getDatabaseOptions() {
  const url = process.env.DATABASE_URL;
  const host = url ? new URL(url).hostname : '';
  const localDatabase = ['localhost', '127.0.0.1', '::1', 'postgres'].includes(host);
  const sslEnabled = process.env.DATABASE_SSL === 'true'
    || (process.env.NODE_ENV === 'production'
      && process.env.DATABASE_SSL !== 'false'
      && !localDatabase);

  return {
    connectionString: url,
    ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
  };
}
