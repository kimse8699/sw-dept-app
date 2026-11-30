require("dotenv").config();
const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const { sequelize } = require("./src/models");

if (!process.env.JWT_SECRET) {
  console.error("❌ JWT_SECRET 환경변수가 없습니다. server/.env 에 설정해주세요.");
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;

// ── 미들웨어
app.use(cors());
app.use(express.json());
app.use(morgan("dev"));

// ── 라우터
app.use("/api/auth", require("./src/routes/auth"));
app.use("/api/users", require("./src/routes/users"));
app.use("/api/notices", require("./src/routes/notices"));
app.use("/api/polls", require("./src/routes/polls"));
app.use("/api/reservations", require("./src/routes/reservations"));
app.use("/api/chat", require("./src/routes/chat"));
app.use("/api/chatbot", require("./src/routes/chatbot"));

// ── 헬스체크
app.get("/api", (req, res) => {
  res.json({
    status: "ok",
    message: "SW 소프트웨어융합학과 API 서버",
    version: "1.0.0",
  });
});

app.use("/api", (req, res) => res.status(404).json({ error: "없는 API 경로입니다." }));

// ── 웹 앱 (expo export -p web 결과물) 제공
const WEB_DIR = process.env.WEB_DIR || path.join(__dirname, "../dist");
if (fs.existsSync(WEB_DIR)) {
  app.use(express.static(WEB_DIR));
  // 새로고침해도 앱이 열리도록 나머지 경로는 index.html로
  app.get("*", (req, res) => res.sendFile(path.join(WEB_DIR, "index.html")));
  console.log(`🌐 웹 앱 제공: ${WEB_DIR}`);
} else {
  console.log(`⚠️  웹 앱 폴더가 없습니다 (${WEB_DIR}). 루트에서 npx expo export -p web 실행 필요`);
}

// ── 에러 핸들러
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: "서버 오류가 발생했습니다." });
});

// ── DB 연결 후 서버 시작
// SQLite에서는 alter가 테이블을 다시 만들면서 데이터를 잃을 수 있어 MySQL에서만 사용
const syncOptions = sequelize.getDialect() === "mysql" ? { alter: true } : {};

sequelize
  .sync(syncOptions)
  .then(() => {
    console.log(`✅ DB 연결 성공 (${sequelize.getDialect()}) — 테이블 동기화 완료`);
    app.listen(PORT, () => {
      console.log(`🚀 서버 실행 중 → http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("❌ DB 연결 실패:", err.message);
    process.exit(1);
  });
