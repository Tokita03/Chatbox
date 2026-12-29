// server/socket.js — temps réel avec Socket.IO
const { socketAuth } = require('./auth');
const db = require('./db');
const safe = fn => data => fn(data || {}).catch(e => console.error(e));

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
    db.setStatus(user.id, 'online').catch(console.error);
    io.emit('user:status', { userId: user.id, status: 'online' });

    socket.on('message:send', safe(async ({ toUserId, content }) => {
      content = String(content || '').trim();
      if (!content || !await db.areFriends(user.id, toUserId)) return;
      const msg = await db.addMessage(user.id, toUserId, content);
      io.to(`user:${user.id}`).to(`user:${toUserId}`).emit('message:new', msg);
    }));
    socket.on('message:delete', safe(async ({ id }) => {
      const m = await db.deleteMessage(id, user.id);
      if (m) io.to(`user:${user.id}`).to(`user:${m.receiver_id}`).emit('message:deleted', { id });
    }));
    socket.on('friend:remove', safe(async ({ userId }) => {
      await db.removeFriend(user.id, userId);
      io.to(`user:${user.id}`).to(`user:${userId}`).emit('friend:removed', { ids: [user.id, userId] });
    }));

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
          db.setStatus(user.id, 'offline').catch(console.error);
          io.emit('user:status', { userId: user.id, status: 'offline' });
          console.log(`[WS] Déconnecté : ${user.username}`);
        }
      }
    });
  });
}

module.exports = { registerSocket, onlineUsers };
