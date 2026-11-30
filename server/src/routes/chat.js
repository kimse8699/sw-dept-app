const express = require("express");
const router = express.Router();
const { Op } = require("sequelize");
const { ChatMessage, User } = require("../models");
const { verifyToken } = require("../middleware/auth");

// 채팅방 목록 (앱의 MessengerScreen과 같은 id 사용)
const ROOMS = ["notice", "y1", "y2", "y3", "y4"];
const MAX_LEN = 500;

const loadUser = async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) res.status(401).json({ error: "다시 로그인해주세요." });
  return user;
};

// 전시용: 로그인 없이 쓰므로 모든 방을 누구나 읽고 쓸 수 있음 (공지방 글쓰기만 관리자)
const canRead = () => true;
// 공지방 글쓰기는 관리자만
const canWrite = (user, room) => (room === "notice" ? user.isAdmin : canRead(user, room));

const toJSON = (m) => ({
  id: m.id,
  room: m.room,
  userId: m.userId,
  sender: m.userName,
  text: m.text,
  createdAt: m.createdAt,
});

// GET /api/chat/rooms - 볼 수 있는 방들의 마지막 메시지
router.get("/rooms", verifyToken, async (req, res) => {
  try {
    const user = await loadUser(req, res);
    if (!user) return;
    const rooms = ROOMS.filter((r) => canRead(user, r));
    const result = await Promise.all(
      rooms.map(async (room) => {
        const last = await ChatMessage.findOne({ where: { room }, order: [["id", "DESC"]] });
        const count = await ChatMessage.count({ where: { room } });
        return { id: room, last: last ? toJSON(last) : null, count, canWrite: canWrite(user, room) };
      })
    );
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/chat/:room/messages?after=<id> - 메시지 목록 (after 이후 새 메시지만)
router.get("/:room/messages", verifyToken, async (req, res) => {
  const { room } = req.params;
  if (!ROOMS.includes(room)) return res.status(404).json({ error: "없는 채팅방입니다." });

  try {
    const user = await loadUser(req, res);
    if (!user) return;
    if (!canRead(user, room)) return res.status(403).json({ error: "참여할 수 없는 채팅방입니다." });

    const after = Number(req.query.after) || 0;
    let messages;
    if (after > 0) {
      messages = await ChatMessage.findAll({
        where: { room, id: { [Op.gt]: after } },
        order: [["id", "ASC"]],
        limit: 200,
      });
    } else {
      // 처음 들어올 때는 최근 100개
      messages = (await ChatMessage.findAll({ where: { room }, order: [["id", "DESC"]], limit: 100 })).reverse();
    }
    res.json({ messages: messages.map(toJSON), canWrite: canWrite(user, room) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/chat/:room/messages - 메시지 보내기
router.post("/:room/messages", verifyToken, async (req, res) => {
  const { room } = req.params;
  if (!ROOMS.includes(room)) return res.status(404).json({ error: "없는 채팅방입니다." });

  const text = String(req.body.text || "").trim();
  if (!text) return res.status(400).json({ error: "메시지를 입력해주세요." });
  if (text.length > MAX_LEN) return res.status(400).json({ error: `메시지는 ${MAX_LEN}자까지 보낼 수 있습니다.` });

  try {
    const user = await loadUser(req, res);
    if (!user) return;
    if (!canWrite(user, room)) {
      return res.status(403).json({
        error: room === "notice" ? "공지방은 관리자만 글을 쓸 수 있습니다." : "참여할 수 없는 채팅방입니다.",
      });
    }
    const msg = await ChatMessage.create({ room, userId: user.id, userName: user.name, text });
    res.status(201).json(toJSON(msg));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
