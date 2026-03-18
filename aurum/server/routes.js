// server/routes.js — toutes les routes REST
const express = require('express');
const bcrypt  = require('bcryptjs');
const { v4: uuid } = require('uuid');
const router  = express.Router();

const { requireAuth, signToken } = require('./auth');
const {
  getUserByUsername, createUser, searchUsers,
  sendFriendRequest, acceptFriend, declineFriend,
  getFriends, getFriendship, getPendingRequests,
  getOrCreateConv, getConvByUsers, getMessages, insertMessage, getLastMessage,
} = require('./db');

// ─────────────────────────────────────────────
// AUTH
// ─────────────────────────────────────────────

// POST /api/register
router.post('/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: 'Nom d\'utilisateur et mot de passe requis.' });
  if (username.length < 3 || username.length > 24)
    return res.status(400).json({ error: 'Le nom doit comporter 3 à 24 caractères.' });
  if (password.length < 6)
    return res.status(400).json({ error: 'Mot de passe trop court (6 caractères min).' });

  const existing = getUserByUsername.get(username);
  if (existing) return res.status(409).json({ error: 'Ce nom est déjà pris.' });

  const hash   = await bcrypt.hash(password, 10);
  const avatar = username[0].toUpperCase();
  const id     = uuid();
  createUser.run(id, username, hash, avatar);

  const token = signToken(id);
  res.cookie('token', token, { httpOnly: true, maxAge: 7 * 86400 * 1000, sameSite: 'lax' });
  res.json({ token, user: { id, username, avatar, status: 'online' } });
});

// POST /api/login
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const user = getUserByUsername.get(username);
  if (!user) return res.status(401).json({ error: 'Identifiants incorrects.' });

  const ok = await bcrypt.compare(password, user.password);
  if (!ok) return res.status(401).json({ error: 'Identifiants incorrects.' });

  const token = signToken(user.id);
  res.cookie('token', token, { httpOnly: true, maxAge: 7 * 86400 * 1000, sameSite: 'lax' });
  res.json({ token, user: { id: user.id, username: user.username, avatar: user.avatar, status: user.status } });
});

// POST /api/logout
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

// GET /api/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// ─────────────────────────────────────────────
// UTILISATEURS
// ─────────────────────────────────────────────

// GET /api/users/search?q=...
router.get('/users/search', requireAuth, (req, res) => {
  const q = (req.query.q || '').trim();
  if (q.length < 2) return res.json({ users: [] });
  const results = searchUsers.all(`%${q}%`, req.user.id);
  res.json({ users: results });
});

// ─────────────────────────────────────────────
// AMIS
// ─────────────────────────────────────────────

// GET /api/friends — liste amis + demandes en attente
router.get('/friends', requireAuth, (req, res) => {
  const id = req.user.id;
  const friends  = getFriends.all(id, id, id);
  const pending  = getPendingRequests.all(id);
  res.json({ friends, pending });
});

// POST /api/friends/request/:userId
router.post('/friends/request/:userId', requireAuth, (req, res) => {
  const me     = req.user.id;
  const target = req.params.userId;
  if (me === target) return res.status(400).json({ error: 'Impossible de s\'ajouter soi-même.' });

  const existing = getFriendship.get(me, target, target, me);
  if (existing) return res.status(409).json({ error: 'Relation déjà existante.' });

  sendFriendRequest.run(uuid(), me, target);
  res.json({ ok: true });
});

// POST /api/friends/accept/:senderId
router.post('/friends/accept/:senderId', requireAuth, (req, res) => {
  const changes = acceptFriend.run(req.params.senderId, req.user.id);
  if (changes.changes === 0) return res.status(404).json({ error: 'Demande introuvable.' });
  res.json({ ok: true });
});

// POST /api/friends/decline/:senderId
router.post('/friends/decline/:senderId', requireAuth, (req, res) => {
  declineFriend.run(req.params.senderId, req.user.id);
  res.json({ ok: true });
});

// ─────────────────────────────────────────────
// MESSAGES
// ─────────────────────────────────────────────

// GET /api/messages/:userId — historique avec un contact
router.get('/messages/:userId', requireAuth, (req, res) => {
  const me    = req.user.id;
  const other = req.params.userId;

  // Créer la conversation si elle n'existe pas
  const convId = uuid();
  getOrCreateConv.run(convId, me, other, me, other);
  const conv = getConvByUsers.get(me, other, me, other);

  const messages = getMessages.all(conv.id);
  res.json({ messages, convId: conv.id });
});

// POST /api/messages/:userId — envoyer un message (fallback HTTP si WS indisponible)
router.post('/messages/:userId', requireAuth, (req, res) => {
  const me      = req.user.id;
  const other   = req.params.userId;
  const content = (req.body.content || '').trim();
  if (!content) return res.status(400).json({ error: 'Message vide.' });

  const convId = uuid();
  getOrCreateConv.run(convId, me, other, me, other);
  const conv = getConvByUsers.get(me, other, me, other);

  const msgId = uuid();
  insertMessage.run(msgId, conv.id, me, content);

  res.json({
    id: msgId,
    conversation_id: conv.id,
    sender_id: me,
    content,
    created_at: Math.floor(Date.now() / 1000),
    sender_name: req.user.username,
    sender_avatar: req.user.avatar,
  });
});

module.exports = router;
