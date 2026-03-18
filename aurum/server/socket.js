// server/socket.js — temps réel avec Socket.IO
const { v4: uuid } = require('uuid');
const { socketAuth } = require('./auth');
const {
  getOrCreateConv, getConvByUsers, insertMessage, updateStatus,
} = require('./db');

// Map userId -> Set<socketId> (un utilisateur peut avoir plusieurs onglets)
const onlineUsers = new Map();

function registerSocket(io) {
  io.use(socketAuth);

  io.on('connection', (socket) => {
    const user = socket.user;
    console.log(`[WS] Connecté : ${user.username} (${socket.id})`);

    // Enregistre dans la map
    if (!onlineUsers.has(user.id)) onlineUsers.set(user.id, new Set());
    onlineUsers.get(user.id).add(socket.id);

    // Rejoint une room personnelle (pour recevoir des événements ciblés)
    socket.join(`user:${user.id}`);

    // Met le statut online
    updateStatus.run('online', user.id);
    io.emit('user:status', { userId: user.id, status: 'online' });

    // ── ENVOYER UN MESSAGE ──
    socket.on('message:send', async ({ toUserId, content }) => {
      content = (content || '').trim();
      if (!content || !toUserId) return;

      // Conversation (crée si besoin)
      const convId = uuid();
      getOrCreateConv.run(convId, user.id, toUserId, user.id, toUserId);
      const conv = getConvByUsers.get(user.id, toUserId, user.id, toUserId);

      // Persiste le message
      const msgId = uuid();
      const now   = Math.floor(Date.now() / 1000);
      insertMessage.run(msgId, conv.id, user.id, content);

      const msg = {
        id: msgId,
        conversation_id: conv.id,
        sender_id: user.id,
        sender_name: user.username,
        sender_avatar: user.avatar,
        content,
        created_at: now,
      };

      // Envoie à l'expéditeur (tous ses onglets)
      io.to(`user:${user.id}`).emit('message:new', msg);

      // Envoie au destinataire s'il est connecté
      io.to(`user:${toUserId}`).emit('message:new', msg);
    });

    // ── INDICATEUR DE FRAPPE ──
    socket.on('typing:start', ({ toUserId }) => {
      io.to(`user:${toUserId}`).emit('typing:start', {
        fromUserId: user.id,
        fromName: user.username,
      });
    });

    socket.on('typing:stop', ({ toUserId }) => {
      io.to(`user:${toUserId}`).emit('typing:stop', { fromUserId: user.id });
    });

    // ── DEMANDE D'AMI (notif temps réel) ──
    socket.on('friend:request', ({ toUserId }) => {
      io.to(`user:${toUserId}`).emit('friend:request', {
        fromId: user.id,
        fromName: user.username,
        fromAvatar: user.avatar,
      });
    });

    socket.on('friend:accepted', ({ toUserId }) => {
      io.to(`user:${toUserId}`).emit('friend:accepted', {
        fromId: user.id,
        fromName: user.username,
        fromAvatar: user.avatar,
      });
    });

    // ── DÉCONNEXION ──
    socket.on('disconnect', () => {
      const sockets = onlineUsers.get(user.id);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(user.id);
          updateStatus.run('offline', user.id);
          io.emit('user:status', { userId: user.id, status: 'offline' });
          console.log(`[WS] Déconnecté : ${user.username}`);
        }
      }
    });
  });
}

module.exports = { registerSocket, onlineUsers };
