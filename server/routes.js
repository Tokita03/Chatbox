const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { requireAuth, signToken } = require('./auth');
const db = require('./db');

const h = fn => (req, res) => fn(req, res).catch(e => {
  if (e.code === '23505') return res.status(409).json({ error: 'Déjà existant.' });
  console.error(e); res.status(500).json({ error: 'Erreur serveur.' });
});
function session(res, { id, username, avatar, status }) {
  const token = signToken(id);
  res.cookie('token', token, { httpOnly: true, maxAge: 7 * 86400 * 1000, sameSite: 'lax' });
  res.json({ token, user: { id, username, avatar, status } });
}

router.post('/register', h(async (req, res) => {
  const { username, password } = req.body;
  if (!/^[\p{L}\p{N}_. -]{3,24}$/u.test(username || ''))
    return res.status(400).json({ error: 'Nom : 3 à 24 lettres, chiffres, espaces, _ . -' });
  if (!password || password.length < 6) return res.status(400).json({ error: 'Mot de passe : 6 caractères min.' });
  session(res, await db.createUser(username, await bcrypt.hash(password, 10), username[0].toUpperCase()));
}));
router.post('/login', h(async (req, res) => {
  const user = await db.getUserByUsername(req.body.username || '');
  if (!user || !await bcrypt.compare(req.body.password || '', user.password))
    return res.status(401).json({ error: 'Identifiants incorrects.' });
  session(res, user);
}));
router.post('/logout', (req, res) => { res.clearCookie('token'); res.json({ ok: true }); });
router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));
router.get('/users/search', requireAuth, h(async (req, res) => {
  const q = String(req.query.q || '').trim();
  res.json({ users: q.length < 2 ? [] : await db.searchUsers(q, req.user.id) });
}));
router.get('/friends', requireAuth, h(async (req, res) => res.json(await db.getRelations(req.user.id))));
router.post('/friends/request/:id', requireAuth, h(async (req, res) => {
  await db.addFriend(req.user.id, req.params.id); res.json({ ok: true });
}));
router.post('/friends/accept/:id', requireAuth, h(async (req, res) => {
  const rows = await db.acceptFriend(req.params.id, req.user.id);
  rows.length ? res.json({ ok: true }) : res.status(404).json({ error: 'Demande introuvable.' });
}));
router.post('/friends/decline/:id', requireAuth, h(async (req, res) => {
  await db.removeFriend(req.user.id, req.params.id); res.json({ ok: true });
}));
router.get('/messages/:id', requireAuth, h(async (req, res) =>
  res.json({ messages: await db.getMessages(req.user.id, req.params.id) })));
module.exports = router;
