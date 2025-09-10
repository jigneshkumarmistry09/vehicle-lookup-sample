import mysql from "mysql2/promise";

let pool = null;
let enabled = false;

export async function initCacheFromEnv(env = process.env) {
  const { MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE } = env;
  if (!MYSQL_HOST || !MYSQL_USER || !MYSQL_DATABASE) {
    enabled = false;
    return { enabled };
  }
  pool = await mysql.createPool({
    host: MYSQL_HOST,
    port: Number(MYSQL_PORT || 3306),
    user: MYSQL_USER,
    password: MYSQL_PASSWORD || "",
    database: MYSQL_DATABASE,
    connectionLimit: 5,
    namedPlaceholders: true
  });
  await ensureSchema();
  enabled = true;
  return { enabled };
}

async function ensureSchema() {
  const sql = `
    CREATE TABLE IF NOT EXISTS rdw_cache (
      cache_key VARCHAR(255) PRIMARY KEY,
      payload JSON NOT NULL,
      etag VARCHAR(128) NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `;
  await pool.query(sql);
}

export async function cacheGet(cache_key, ttlSeconds = 86400) {
  if (!enabled) return null;
  const [rows] = await pool.query(
    "SELECT payload, UNIX_TIMESTAMP(updated_at) AS ts FROM rdw_cache WHERE cache_key = ?",
    [cache_key]
  );
  if (!rows.length) return null;
  const row = rows[0];
  const now = Math.floor(Date.now() / 1000);
  if (now - row.ts > ttlSeconds) return null;
  return row.payload;
}

export async function cacheSet(cache_key, payload, etag = null) {
  if (!enabled) return;
  await pool.query(
    "REPLACE INTO rdw_cache (cache_key, payload, etag) VALUES (?, ?, ?)",
    [cache_key, JSON.stringify(payload), etag]
  );
}
