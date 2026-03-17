require('dotenv').config();
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const path = require('path');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

app.use(express.json());
app.use(express.static(path.join(__dirname)));

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: { folder: 'messenger', allowed_formats: ['jpg', 'png', 'gif'] }
});
const upload = multer({ storage });

mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('MongoDB 연결 성공! 🎉'))
  .catch(err => console.log('MongoDB 연결 실패:', err));

const userSchema = new mongoose.Schema({
  name: String,
  password: String,
  emoji: { type: String, default: '😊' },
  avatar: { type: String, default: '' },
  status: { type: String, default: '안녕하세요!' },
  createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', userSchema);

const messageSchema = new mongoose.Schema({
  name: String,
  text: String,
  time: String,
  createdAt: { type: Date, default: Date.now }
});
const Message = mongoose.model('Message', messageSchema);

app.post('/register', async (req, res) => {
  try {
    const { name, password } = req.body;
    const exists = await User.findOne({ name });
    if (exists) return res.json({ success: false, message: '이미 있는 이름이에요!' });
    const hashed = await bcrypt.hash(password, 10);
    const user = new User({ name, password: hashed });
    await user.save();
    res.json({ success: true, message: '가입 완료! 😊' });
  } catch (err) {
    res.json({ success: false, message: '오류가 발생했어요.' });
  }
});

app.post('/login', async (req, res) => {
  try {
    const { name, password } = req.body;
    const user = await User.findOne({ name });
    if (!user) return res.json({ success: false, message: '없는 이름이에요!' });
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.json({ success: false, message: '비밀번호가 틀렸어요!' });
    const token = jwt.sign({ name }, process.env.JWT_SECRET);
    res.json({ success: true, token, emoji: user.emoji, avatar: user.avatar, status: user.status });
  } catch (err) {
    res.json({ success: false, message: '오류가 발생했어요.' });
  }
});

app.post('/upload-avatar', upload.single('avatar'), async (req, res) => {
  try {
    const { name } = req.body;
    const avatarUrl = req.file.path;
    await User.findOneAndUpdate({ name }, { avatar: avatarUrl });
    res.json({ success: true, avatar: avatarUrl });
  } catch (err) {
    res.json({ success: false, message: '업로드 실패했어요.' });
  }
});

app.get('/messages', async (req, res) => {
  const messages = await Message.find().sort({ createdAt: 1 }).limit(50);
  res.json(messages);
});

const users = {};

io.on('connection', (socket) => {
  socket.on('join', (name) => {
    users[socket.id] = name;
    io.emit('userList', Object.values(users));
    io.emit('message', { type: 'system', text: name + '님이 입장했습니다! 👋' });
  });

  socket.on('message', async (data) => {
    const msg = new Message({ name: users[socket.id], text: data.text, time: data.time });
    await msg.save();
    io.emit('message', { type: 'chat', name: users[socket.id], text: data.text, time: data.time });
  });

  socket.on('typing', () => {
    socket.broadcast.emit('typing', users[socket.id]);
  });

  socket.on('disconnect', () => {
    const name = users[socket.id];
    delete users[socket.id];
    io.emit('userList', Object.values(users));
    if (name) io.emit('message', { type: 'system', text: name + '님이 나갔습니다.' });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('서버 실행 중: http://localhost:' + PORT);
});