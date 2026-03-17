const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// 정적 파일 서빙
app.use(express.static(path.join(__dirname)));

// 사용자 목록
const users = {};

io.on('connection', (socket) => {
  console.log('새 사용자 연결됨:', socket.id);

  // 로그인
  socket.on('login', (name) => {
    users[socket.id] = name;
    io.emit('userList', Object.values(users));
    io.emit('message', {
      type: 'system',
      text: name + '님이 입장했습니다! 👋'
    });
  });

  // 메시지 전송
  socket.on('message', (data) => {
    io.emit('message', {
      type: 'chat',
      name: users[socket.id],
      text: data.text,
      time: data.time
    });
  });

  // 입력 중
  socket.on('typing', () => {
    socket.broadcast.emit('typing', users[socket.id]);
  });

  // 연결 해제
  socket.on('disconnect', () => {
    const name = users[socket.id];
    delete users[socket.id];
    io.emit('userList', Object.values(users));
    io.emit('message', {
      type: 'system',
      text: name + '님이 나갔습니다.'
    });
  });
});

server.listen(3000, () => {
  console.log('서버 실행 중: http://localhost:3000');
});