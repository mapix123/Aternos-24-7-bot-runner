
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const mc = require('minecraft-protocol');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

/* ================= config ================= */

const config = {
  server: {
    host: 'serve.aternos.me',
    port: 25565,
    username: 'cool_247_bot',
    version: false
  },
  reconnect: {
    interval: 40000
  },
  web: {
    port: 3000
  }
};

/* ================= state ================= */

let bot = null;
let status = 'offline';
let keepAliveInterval = null;

/* ================= utils ================= */

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

function setStatus(newStatus) {
  status = newStatus;
  io.emit('bot_status', status);
}

/* ================= web ================= */

app.use(express.static(path.join(__dirname)));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'webmain.html'));
});

io.on('connection', socket => {
  log('web client connected');
  socket.emit('bot_status', status);

  socket.on('control_bot', cmd => {
    if (cmd === 'start') startBot();
    if (cmd === 'stop') stopBot();
    if (cmd === 'reconnect') reconnectBot();
  });
});

/* ================= bot ================= */

function startBot() {
  if (bot) {
    log('bot already running');
    return;
  }

  log('starting bot...');
  setStatus('connecting');

  bot = mc.createClient({
    host: config.server.host,
    port: config.server.port,
    username: config.server.username,
    version: config.server.version
  });

  bot.on('login', () => {
    log(`bot logged in as ${bot.username}`);
    setStatus('online');
    startKeepAlive();
  });

  bot.on('chat', (packet) => {
    const msg = packet.message.toLowerCase();

    if (msg.includes('!ping')) {
      bot.write('chat', { message: 'pong' });
    }

    if (msg.includes('!status')) {
      bot.write('chat', { message: `bot status: ${status}` });
    }

    if (msg.includes('!disconnect')) {
      stopBot();
    }
  });

  bot.on('end', () => {
    log('bot disconnected');
    cleanupBot();
    scheduleReconnect();
  });

  bot.on('error', err => {
    log(`bot error: ${err.message}`);
    cleanupBot();
    scheduleReconnect();
  });
}

function stopBot() {
  if (!bot) return;
  log('stopping bot...');
  bot.end();
  cleanupBot();
  setStatus('offline');
}

function reconnectBot() {
  log('reconnecting bot...');
  stopBot();
  setTimeout(startBot, 1000);
}

function cleanupBot() {
  if (keepAliveInterval) {
    clearInterval(keepAliveInterval);
    keepAliveInterval = null;
  }
  bot = null;
}

function scheduleReconnect() {
  setStatus('offline');
  setTimeout(() => {
    if (!bot) startBot();
  }, config.reconnect.interval);
}

function startKeepAlive() {
  keepAliveInterval = setInterval(() => {
    if (!bot) return;
    try {
      bot.write('keep_alive', { keepAliveId: Date.now() });
    } catch {}
  }, 10000);
}

/* ================= start ================= */

server.listen(config.web.port, () => {
  log(`web server running on port ${config.web.port}`);
});