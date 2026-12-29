// Robot city relay: rooms of phones, forwards robot positions and chat.
const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = process.env.SERVER_PORT || process.env.PORT || 8486;
const rooms = new Map();

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' });
  res.end('robot-relay ok, rooms=' + rooms.size);
});

const wss = new WebSocketServer({ server });

function sendTo(room, msg, except) {
  const set = rooms.get(room);
  if (!set) return;
  const data = JSON.stringify(msg);
  for (const client of set) {
    if (client !== except && client.readyState === 1) {
      try { client.send(data); } catch (e) {}
    }
  }
}

wss.on('connection', ws => {
  ws.id = Math.random().toString(36).slice(2, 9);
  ws.room = null;
  ws.send(JSON.stringify({ t: 'welcome', id: ws.id }));

  ws.on('message', raw => {
    let msg = null;
    try { msg = JSON.parse(String(raw)); } catch (e) { return; }
    if (!msg || !msg.t) return;

    if (msg.t === 'join') {
      const code = String(msg.code || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 10);
      if (!code) return;
      ws.room = code;
      if (!rooms.has(code)) rooms.set(code, new Set());
      rooms.get(code).add(ws);
      ws.send(JSON.stringify({ t: 'joined', code, id: ws.id, peers: rooms.get(code).size }));
      sendTo(code, { t: 'hi', id: ws.id }, ws);
      return;
    }

    if (!ws.room) return;
    msg.from = ws.id;
    sendTo(ws.room, msg, ws);
  });

  ws.on('close', () => {
    if (ws.room && rooms.has(ws.room)) {
      rooms.get(ws.room).delete(ws);
      sendTo(ws.room, { t: 'bye', id: ws.id }, ws);
      if (!rooms.get(ws.room).size) rooms.delete(ws.room);
    }
  });
  ws.on('error', () => {});
});

server.listen(PORT, () => console.log('robot relay listening on ' + PORT));
