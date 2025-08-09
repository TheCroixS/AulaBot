import Database from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { join } from 'path';

// Ensure data folder
const dataDir = new URL('../data', import.meta.url).pathname;
mkdirSync(dataDir, { recursive: true });
const dbPath = join(dataDir, 'db.sqlite');

const db = new Database(dbPath);

db.exec(`
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  link TEXT,
  title TEXT,
  summary TEXT,
  source TEXT,
  date TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
`);

/**
 * Comprueba si un id ya se ha visto.
 * @param {string} id
 * @returns {boolean}
 */
export function seen(id) {
  const row = db.prepare('SELECT id FROM items WHERE id = ?').get(id);
  return !!row;
}

/**
 * Marca un item como visto en la base de datos.
 * @param {string} id
 * @param {Object} item
 */
export function mark(id, item) {
  const stmt = db.prepare('INSERT OR IGNORE INTO items (id, link, title, summary, source, date) VALUES (?, ?, ?, ?, ?, ?)');
  stmt.run(id, item.link || '', item.title || '', item.summary || '', item.source || '', item.date || '');
}