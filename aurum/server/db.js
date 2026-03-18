// server/db.js — initialisation SQLite
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '../aurum.db'));

// Optimisations SQLite
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ── TABLES ──
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id          TEXT PRIMARY KEY,
    username    TEXT UNIQUE NOT NULL,
    password    TEXT NOT NULL,
    avatar      TEXT NOT NULL DEFAULT 'A',
    status      TEXT NOT NULL DEFAULT 'online',
    created_at  INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS friendships (
    id          TEXT PRIMARY KEY,
    sender_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status      TEXT NOT NULL DEFAULT 'pending',  -- pending | accepted | blocked
    created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
    UNIQUE(sender_id, receiver_id)
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id          TEXT PRIMARY KEY,
    user_a      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_b      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
    UNIQUE(user_a, user_b)
  );

  CREATE TABLE IF NOT EXISTS messages (
    id              TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content         TEXT NOT NULL,
    created_at      INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_friendships_users ON friendships(sender_id, receiver_id);
`);

// ── REQUÊTES PRÉPARÉES ──

// Utilisateurs
const getUserById       = db.prepare('SELECT id, username, avatar, status FROM users WHERE id = ?');
const getUserByUsername = db.prepare('SELECT * FROM users WHERE username = ?');
const createUser        = db.prepare('INSERT INTO users (id, username, password, avatar) VALUES (?, ?, ?, ?)');
const updateStatus      = db.prepare('UPDATE users SET status = ? WHERE id = ?');
const searchUsers       = db.prepare(`
  SELECT id, username, avatar, status FROM users
  WHERE username LIKE ? AND id != ?
  LIMIT 10
`);

// Amis
const sendFriendRequest = db.prepare(`
  INSERT OR IGNORE INTO friendships (id, sender_id, receiver_id) VALUES (?, ?, ?)
`);
const acceptFriend = db.prepare(`
  UPDATE friendships SET status = 'accepted' WHERE sender_id = ? AND receiver_id = ? AND status = 'pending'
`);
const declineFriend = db.prepare(`
  DELETE FROM friendships WHERE sender_id = ? AND receiver_id = ?
`);
const getFriends = db.prepare(`
  SELECT u.id, u.username, u.avatar, u.status,
         f.status as friendship_status, f.sender_id
  FROM friendships f
  JOIN users u ON (
    CASE WHEN f.sender_id = ? THEN f.receiver_id ELSE f.sender_id END = u.id
  )
  WHERE (f.sender_id = ? OR f.receiver_id = ?)
    AND f.status != 'blocked'
`);
const getFriendship = db.prepare(`
  SELECT * FROM friendships
  WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
`);
const getPendingRequests = db.prepare(`
  SELECT f.id, f.sender_id, f.created_at, u.username, u.avatar
  FROM friendships f
  JOIN users u ON u.id = f.sender_id
  WHERE f.receiver_id = ? AND f.status = 'pending'
`);

// Conversations & messages
const getOrCreateConv = db.prepare(`
  INSERT OR IGNORE INTO conversations (id, user_a, user_b)
  VALUES (?, MIN(?, ?), MAX(?, ?))
`);
const getConvByUsers = db.prepare(`
  SELECT id FROM conversations WHERE user_a = MIN(?, ?) AND user_b = MAX(?, ?)
`);
const getMessages = db.prepare(`
  SELECT m.id, m.sender_id, m.content, m.created_at,
         u.username as sender_name, u.avatar as sender_avatar
  FROM messages m
  JOIN users u ON u.id = m.sender_id
  WHERE m.conversation_id = ?
  ORDER BY m.created_at ASC
  LIMIT 100
`);
const insertMessage = db.prepare(`
  INSERT INTO messages (id, conversation_id, sender_id, content) VALUES (?, ?, ?, ?)
`);
const getLastMessage = db.prepare(`
  SELECT content, created_at FROM messages
  WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1
`);

module.exports = {
  db,
  getUserById, getUserByUsername, createUser, updateStatus, searchUsers,
  sendFriendRequest, acceptFriend, declineFriend,
  getFriends, getFriendship, getPendingRequests,
  getOrCreateConv, getConvByUsers, getMessages, insertMessage, getLastMessage,
};
