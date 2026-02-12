const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Serve static files
app.use(express.static(__dirname));

// Game state storage
const rooms = new Map();

// Generate 4-digit room code
function generateRoomCode() {
  let code;
  do {
    code = Math.floor(1000 + Math.random() * 9000).toString();
  } while (rooms.has(code));
  return code;
}

// Socket connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Create room
  socket.on('createRoom', (nickname) => {
    const roomCode = generateRoomCode();
    const room = {
      code: roomCode,
      host: socket.id,
      players: [{ id: socket.id, nickname, isHost: true }],
      gameState: 'lobby', // lobby, setup, playing, verification
      targetLetter: null,
      roundStarted: false,
      stopClicked: false,
      submissions: new Map()
    };
    
    rooms.set(roomCode, room);
    socket.join(roomCode);
    socket.emit('roomCreated', { roomCode, isHost: true });
    socket.emit('playerList', room.players);
    console.log(`Room created: ${roomCode} by ${nickname}`);
  });

  // Join room
  socket.on('joinRoom', ({ roomCode, nickname }) => {
    const room = rooms.get(roomCode);
    
    if (!room) {
      socket.emit('joinError', 'Room not found');
      return;
    }

    if (room.gameState !== 'lobby') {
      socket.emit('joinError', 'Game has already started');
      return;
    }

    const player = { id: socket.id, nickname, isHost: false };
    room.players.push(player);
    socket.join(roomCode);
    socket.emit('roomJoined', { roomCode, isHost: false });
    
    // Notify all players in room
    io.to(roomCode).emit('playerList', room.players);
    console.log(`${nickname} joined room ${roomCode}`);
  });

  // Host selects target letter
  socket.on('setTargetLetter', ({ roomCode, letter }) => {
    const room = rooms.get(roomCode);
    if (room && room.host === socket.id) {
      room.targetLetter = letter.toUpperCase();
      room.gameState = 'setup';
      io.to(roomCode).emit('targetLetterSet', letter.toUpperCase());
    }
  });

  // Host starts round
  socket.on('startRound', ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (room && room.host === socket.id) {
      room.gameState = 'playing';
      room.roundStarted = true;
      room.stopClicked = false;
      room.submissions.clear();
      io.to(roomCode).emit('roundStarted');
    }
  });

  // Player submits answers
  socket.on('submitAnswers', ({ roomCode, answers }) => {
    const room = rooms.get(roomCode);
    if (room && !room.stopClicked) {
      const player = room.players.find(p => p.id === socket.id);
      if (player) {
        room.submissions.set(socket.id, {
          nickname: player.nickname,
          answers,
          timestamp: Date.now()
        });
        socket.emit('submissionReceived');
      }
    }
  });

  // Player clicks BUS COMPLETE
  socket.on('busComplete', ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (room && room.roundStarted && !room.stopClicked) {
      room.stopClicked = true;
      room.gameState = 'verification';
      io.to(roomCode).emit('roundStopped', { stoppedBy: socket.id });
    }
  });

  // Host submits verification scores
  socket.on('submitScores', ({ roomCode, scores }) => {
    const room = rooms.get(roomCode);
    if (room && room.host === socket.id) {
      io.to(roomCode).emit('scoresSubmitted', scores);
      // Reset for next round
      room.gameState = 'lobby';
      room.roundStarted = false;
      room.stopClicked = false;
      room.targetLetter = null;
      room.submissions.clear();
    }
  });

  // Disconnect handling
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    
    // Find and remove player from rooms
    for (const [code, room] of rooms.entries()) {
      const playerIndex = room.players.findIndex(p => p.id === socket.id);
      if (playerIndex !== -1) {
        room.players.splice(playerIndex, 1);
        
        // If host disconnected, close room
        if (room.host === socket.id) {
          io.to(code).emit('roomClosed');
          rooms.delete(code);
        } else {
          io.to(code).emit('playerList', room.players);
        }
        break;
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});