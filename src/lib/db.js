import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

const dir = path.join(process.cwd(), "data");
fs.mkdirSync(dir, { recursive: true });

const g = globalThis;
export const db = g.__storyshortsDb ?? new Database(path.join(dir, "storyshorts.db"));
g.__storyshortsDb = db;

db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'queued',
    progress INTEGER NOT NULL DEFAULT 0,
    message TEXT DEFAULT '',
    error TEXT,
    topic TEXT,
    mode TEXT,
    language TEXT,
    voice TEXT,
    storyboard_json TEXT,
    video_path TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS ideas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS youtube_tokens (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    channel_title TEXT,
    access_token TEXT,
    refresh_token TEXT,
    expiry_date INTEGER,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

// Safely add YouTube tracking columns to existing jobs table
try { db.exec(`ALTER TABLE jobs ADD COLUMN youtube_video_id TEXT`); } catch {}
try { db.exec(`ALTER TABLE jobs ADD COLUMN youtube_status TEXT`); } catch {}
try { db.exec(`ALTER TABLE jobs ADD COLUMN publish_at TEXT`); } catch {}

export function createJob(job) {
  db.prepare(
    `INSERT INTO jobs (id, status, message, topic, mode, language, voice, storyboard_json)
     VALUES (@id, 'queued', 'Queued…', @topic, @mode, @language, @voice, @storyboard_json)`
  ).run(job);
}

export function getJob(id) {
  return db.prepare("SELECT * FROM jobs WHERE id = ?").get(id);
}

export function updateJob(id, fields) {
  const keys = Object.keys(fields);
  const sql = `UPDATE jobs SET ${keys.map((k) => `${k} = @${k}`).join(", ")} WHERE id = @id`;
  db.prepare(sql).run({ ...fields, id });
}

export function saveIdea(text) {
  db.prepare("INSERT INTO ideas (text) VALUES (?)").run(text);
}

export function recentIdeas(limit = 12) {
  return db
    .prepare("SELECT text FROM ideas ORDER BY id DESC LIMIT ?")
    .all(limit)
    .map((r) => r.text);
}

export function saveYouTubeTokens({ channel_title, access_token, refresh_token, expiry_date }) {
  const existing = getYouTubeTokens();
  db.prepare(`
    INSERT INTO youtube_tokens (id, channel_title, access_token, refresh_token, expiry_date, updated_at)
    VALUES (1, @channel_title, @access_token, @refresh_token, @expiry_date, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET
      channel_title = COALESCE(@channel_title, youtube_tokens.channel_title),
      access_token = @access_token,
      refresh_token = COALESCE(@refresh_token, youtube_tokens.refresh_token),
      expiry_date = @expiry_date,
      updated_at = CURRENT_TIMESTAMP
  `).run({
    channel_title: channel_title ?? existing?.channel_title ?? "Connected Channel",
    access_token,
    refresh_token: refresh_token ?? existing?.refresh_token ?? null,
    expiry_date: expiry_date ?? null,
  });
}

export function getYouTubeTokens() {
  return db.prepare("SELECT * FROM youtube_tokens WHERE id = 1").get();
}

export function clearYouTubeTokens() {
  db.prepare("DELETE FROM youtube_tokens WHERE id = 1").run();
}
