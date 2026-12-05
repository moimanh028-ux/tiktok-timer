const { WebcastPushConnection } = require('tiktok-live-connector');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const INITIAL_HOURS = 1; // Số giờ ban đầu (1 = 1 tiếng)

const GIFT_RULES = {
  "rose": 1, "hoa hồng": 1,
  "tiktok": -1,
  "perfume": 20, "nước hoa": 20,
  "little kisses": -20, "nụ hôn nhỏ": -20,
  "finger heart": 100, "heart": 100, "thả tim": 100,
  "bouquet": -100, "bó hoa": -100,
  "money gun": 500, "súng bắn tiền": 500,
  "you're awesome": -500, "bạn thật tuyệt vời": -500
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

let currentConnection = null;
let currentUsername = "";
let retryTimeout = null;

function connectTikTok(username) {
  clearTimeout(retryTimeout);
  if (currentConnection) {
    try { currentConnection.disconnect(); } catch (e) {}
  }

  currentUsername = username.replace('@', '').trim();
  if (!currentUsername) return;

  io.emit('status', { state: 'connecting', msg: `⏳ Đang kết nối tới @${currentUsername}...` });

  let tiktokLiveConnection = new WebcastPushConnection(currentUsername);
  currentConnection = tiktokLiveConnection;

  tiktokLiveConnection.connect().then(state => {
    console.log(`✅ Đã kết nối: ${state.roomInfo.owner.nickname}`);
    io.emit('status', { state: 'connected', msg: `✅ Đã kết nối: ${state.roomInfo.owner.nickname}` });
  }).catch(err => {
    console.log(`⚠️ Chưa thấy Live của @${currentUsername}, thử lại sau 15s...`);
    io.emit('status', { state: 'waiting', msg: `⏳ Đợi @${currentUsername} bật Live (tự thử lại sau 15s)...` });
    retryTimeout = setTimeout(() => connectTikTok(currentUsername), 15000);
  });

  tiktokLiveConnection.on('gift', data => {
    if (data.giftType === 1 && !data.repeatEnd) return;
    const giftName = data.giftName.toLowerCase().trim();
    const count = data.repeatCount || 1;

    if (GIFT_RULES.hasOwnProperty(giftName)) {
      const totalHoursChanged = GIFT_RULES[giftName] * count;
      io.emit('updateTime', {
        seconds: totalHoursChanged * 3600,
        hours: totalHoursChanged,
        sender: data.uniqueId,
        giftName: data.giftName,
        count: count
      });
    }
  });

  tiktokLiveConnection.on('streamEnd', () => {
    io.emit('status', { state: 'waiting', msg: `📴 Phiên Live kết thúc. Đợi phiên mới...` });
    retryTimeout = setTimeout(() => connectTikTok(currentUsername), 15000);
  });
}

io.on('connection', (socket) => {
  socket.emit('init', { initialSeconds: INITIAL_HOURS * 3600, username: currentUsername });

  // Nhận lệnh nhập ID TikTok trực tiếp từ giao diện web
  socket.on('setUsername', (newUsername) => {
    connectTikTok(newUsername);
  });
});const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server đồng hồ đang chạy ở cổng ${PORT}`);
});
