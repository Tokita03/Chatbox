// server/index.js — point d'entrée
const express      = require('express');
const http         = require('http');
const { Server }   = require('socket.io');
const cookieParser = require('cookie-parser');
const path         = require('path');

const routes            = require('./routes');
const { registerSocket } = require('./socket');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: { origin: '*', credentials: true },
});

const PORT = process.env.PORT || 3000;

// ── MIDDLEWARE ──
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '../public')));

// ── ROUTES API ──
app.use('/api', routes);

// ── SOCKET.IO ──
registerSocket(io);

// ── FALLBACK SPA ──
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// ── LANCEMENT ──
server.listen(PORT, () => {
  console.log(`\n✦ Aurum Chat démarré sur http://localhost:${PORT}\n`);
});
