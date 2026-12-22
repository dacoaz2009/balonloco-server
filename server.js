const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Servidor de Balon Loco funcionando');
});

const wss = new WebSocketServer({ server, maxPayload: 4096 });

function avisarConectados() {
  const msg = JSON.stringify({ tipo: 'conectados', total: wss.clients.size });
  wss.clients.forEach(c => {
    if (c.readyState === WebSocket.OPEN) c.send(msg);
  });
}

wss.on('connection', ws => {
  ws.vivo = true;
  ws.on('pong', () => ws.vivo = true);
  ws.on('error', () => {});
  ws.on('message', datos => {
    // Aqui ira el modo competitivo
  });
  ws.on('close', avisarConectados);
  avisarConectados();
});

// Limpia conexiones muertas
setInterval(() => {
  wss.clients.forEach(ws => {
    if (!ws.vivo) return ws.terminate();
    ws.vivo = false;
    ws.ping();
  });
}, 30000);

server.listen(process.env.PORT || 3000);
