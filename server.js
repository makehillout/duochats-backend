const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] }
});

let waiting = [];
let pairs = new Map();
let users = new Map();

function getOnlineCount() {
  return io.engine.clientsCount || 0;
}

io.on('connection', (socket) => {
  console.log('Conectado:', socket.id);
  io.emit('online-count', getOnlineCount());

  socket.on('set-country', (country) => {
    users.set(socket.id, { country: country || 'XX' });
  });

  socket.on('find-partner', () => {
    waiting = waiting.filter(id => id !== socket.id);

    if (waiting.length > 0) {
      const partnerId = waiting.shift();
      const partnerSocket = io.sockets.sockets.get(partnerId);

      if (partnerSocket) {
        pairs.set(socket.id, partnerId);
        pairs.set(partnerId, socket.id);

        const myCountry = users.get(socket.id)?.country || 'XX';
        const partnerCountry = users.get(partnerId)?.country || 'XX';

        socket.emit('partner-found', { country: partnerCountry });
        partnerSocket.emit('partner-found', { country: myCountry });
      } else {
        waiting.push(socket.id);
        socket.emit('waiting');
      }
    } else {
      waiting.push(socket.id);
      socket.emit('waiting');
    }
  });

  socket.on('typing', () => {
    const partnerId = pairs.get(socket.id);
    if (partnerId) io.to(partnerId).emit('partner-typing');
  });

  socket.on('stop-typing', () => {
    const partnerId = pairs.get(socket.id);
    if (partnerId) io.to(partnerId).emit('partner-stop-typing');
  });

  socket.on('message', (data) => {
    const partnerId = pairs.get(socket.id);
    if (partnerId) {
      io.to(partnerId).emit('message', { text: data.text });
    }
  });

  socket.on('next', () => {
    const partnerId = pairs.get(socket.id);
    if (partnerId) {
      pairs.delete(socket.id);
      pairs.delete(partnerId);
      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) partnerSocket.emit('partner-left');
    }
    waiting = waiting.filter(id => id !== socket.id);
    socket.emit('searching');
  });

  socket.on('disconnect', () => {
    console.log('Desconectado:', socket.id);
    const partnerId = pairs.get(socket.id);
    if (partnerId) {
      pairs.delete(socket.id);
      pairs.delete(partnerId);
      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) partnerSocket.emit('partner-left');
    }
    waiting = waiting.filter(id => id !== socket.id);
    users.delete(socket.id);
    io.emit('online-count', getOnlineCount());
  });
});

app.get('/', (req, res) => res.send('DuoChat Backend OK'));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Puerto ' + PORT));
