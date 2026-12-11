const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

let waitingUsers = [];
let pairs = new Map();

io.on('connection', (socket) => {
  console.log('Usuario conectado:', socket.id);

  socket.on('find-partner', () => {
    waitingUsers = waitingUsers.filter(id => id !== socket.id);

    if (waitingUsers.length > 0) {
      const partnerId = waitingUsers.shift();
      const partnerSocket = io.sockets.sockets.get(partnerId);

      if (partnerSocket) {
        pairs.set(socket.id, partnerId);
        pairs.set(partnerId, socket.id);

        socket.emit('partner-found', { partnerId });
        partnerSocket.emit('partner-found', { partnerId: socket.id });
      } else {
        waitingUsers.push(socket.id);
        socket.emit('waiting');
      }
    } else {
      waitingUsers.push(socket.id);
      socket.emit('waiting');
    }
  });

  socket.on('message', (data) => {
    const partnerId = pairs.get(socket.id);
    if (partnerId) {
      io.to(partnerId).emit('message', { text: data.text, from: 'partner' });
    }
  });

  socket.on('next', () => {
    const partnerId = pairs.get(socket.id);
    if (partnerId) {
      pairs.delete(socket.id);
      pairs.delete(partnerId);
      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) {
        partnerSocket.emit('partner-left');
      }
    }
    waitingUsers = waitingUsers.filter(id => id !== socket.id);
    socket.emit('searching');
  });

  socket.on('disconnect', () => {
    console.log('Usuario desconectado:', socket.id);
    const partnerId = pairs.get(socket.id);
    if (partnerId) {
      pairs.delete(socket.id);
      pairs.delete(partnerId);
      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) {
        partnerSocket.emit('partner-left');
      }
    }
    waitingUsers = waitingUsers.filter(id => id !== socket.id);
  });
});

app.get('/', (req, res) => {
  res.send('DuoChat\'s Backend funcionando');
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});
