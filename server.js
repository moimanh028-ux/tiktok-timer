const { WebcastPushConnection } = require('tiktok-live-connector');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

// ================= CẤU HÌNH CỦA BẠN =================
const TIKTOK_USERNAME = "ten_tiktok_cua_ban"; // Điền ID TikTok của bạn vào đây
const INITIAL_HOURS = 1; // Số giờ ban đầu khi mở web (1 = 1 tiếng)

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
// ====================================================

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*"
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

function connectTikTok() {
  if (!TIKTOK_USERNAME || TIKTOK_USERNAME === "ten_tiktok_cua_ban") {
    console.log("⚠️ Bạn chưa điền ID TikTok trong file server.js!");
    return;
  }

  let tiktokLiveConnection = new WebcastPushConnection(TIKTOK_USERNAME);

  tiktokLiveConnection.connect().then(state => {
    console.log(`✅ Đã kết nối phòng Live của: ${state.roomInfo.owner.nickname}`);
  }).catch(err => {
    console.log('⏳ Đang đợi kênh bật Live... Thử kết nối lại sau 15 giây.');
    setTimeout(connectTikTok, 15000);
  });

  tiktokLiveConnection.on('gift', data => {
    if (data.giftType === 1 && !data.repeatEnd) return;

    const giftName = data.giftName.toLowerCase().trim();
    const count = data.repeatCount || 1;
    console.log(`🎁 ${data.uniqueId} vừa tặng ${count}x [${data.giftName}]`);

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
    console.log('📴 Phiên Live kết thúc. Đợi phiên mới sau 15 giây...');
    setTimeout(connectTikTok, 15000);
  });

  tiktokLiveConnection.on('error', err => {
    console.error('⚠️ Lỗi luồng dữ liệu:', err.message);
  });
}

connectTikTok();

io.on('connection', (socket) => {
  socket.emit('init', { initialSeconds: INITIAL_HOURS * 3600 });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server đồng hồ đang chạy ở cổng ${PORT}`);
});