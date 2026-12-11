import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';

const dataDir = import.meta.dir + '/data';
mkdirSync(dataDir, { recursive: true });

export const db = new Database(dataDir + '/app.db', { create: true });
db.exec('PRAGMA journal_mode = WAL;');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    pass_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS stores (
    user_id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);

const userByEmail = db.query('SELECT * FROM users WHERE email = ?1');
const userById = db.query('SELECT * FROM users WHERE id = ?1');
const insertUser = db.query(
  'INSERT INTO users (id, email, name, pass_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5)'
);
const insertSession = db.query(
  'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)'
);
const sessionRow = db.query('SELECT * FROM sessions WHERE token = ?1');
const dropSession = db.query('DELETE FROM sessions WHERE token = ?1');
const dropExpired = db.query('DELETE FROM sessions WHERE expires_at < ?1');
const storeRow = db.query('SELECT * FROM stores WHERE user_id = ?1');
const upsertStore = db.query(
  `INSERT INTO stores (user_id, data, updated_at) VALUES (?1, ?2, ?3)
   ON CONFLICT(user_id) DO UPDATE SET data = ?2, updated_at = ?3`
);

export function createUser(email, name, passHash) {
  const id = crypto.randomUUID();
  insertUser.run(id, email, name, passHash, Date.now());
  return userById.get(id);
}

export function findUserByEmail(email) {
  return userByEmail.get(email) || null;
}

export function createSession(userId) {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const now = Date.now();
  insertSession.run(token, userId, now, now + 30 * 86400000);
  dropExpired.run(now);
  return token;
}

export function userForSession(token) {
  if (!token) return null;
  const row = sessionRow.get(token);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    dropSession.run(token);
    return null;
  }
  return userById.get(row.user_id) || null;
}

export function endSession(token) {
  if (token) dropSession.run(token);
}

export function getStore(userId) {
  const row = storeRow.get(userId);
  if (!row) return { data: null, updatedAt: 0 };
  let data = null;
  try {
    data = JSON.parse(row.data);
  } catch (e) {
    data = null;
  }
  return { data, updatedAt: row.updated_at };
}

export function saveStore(userId, data) {
  const now = Date.now();
  upsertStore.run(userId, JSON.stringify(data), now);
  return now;
}
