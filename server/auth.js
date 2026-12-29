// server/auth.js — middleware JWT
const jwt = require('jsonwebtoken');
const { getUserById } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('JWT_SECRET manquant (.env)');
const JWT_EXPIRES = '7d';

function signToken(userId) {
  return jwt.sign({ id: userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

// Middleware Express — vérifie le cookie ou le header Authorization
async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.token || req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'Non authentifié' });

    const payload = verifyToken(token);
    const user = await getUserById(payload.id);
    if (!user) return res.status(401).json({ error: 'Utilisateur introuvable' });

    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Token invalide ou expiré' });
  }
}

// Middleware Socket.IO — vérifie le token passé dans auth
async function socketAuth(socket, next) {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Non authentifié'));

    const payload = verifyToken(token);
    const user = await getUserById(payload.id);
    if (!user) return next(new Error('Utilisateur introuvable'));

    socket.user = user;
    next();
  } catch {
    next(new Error('Token invalide'));
  }
}

module.exports = { signToken, verifyToken, requireAuth, socketAuth, JWT_SECRET };
