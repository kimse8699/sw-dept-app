/**
 * 학과 AI 챗봇 통로
 *
 * 앱 → (이 서버: 관람객 확인 + 질문 횟수 제한) → 챗봇 서버(chatbot-service, Python)
 * 챗봇 서버는 같은 컴퓨터의 127.0.0.1:8000 에서만 열려 있고, 바깥에서는 이 통로로만 쓸 수 있다.
 */
const express = require("express");
const { Readable } = require("stream");
const router = express.Router();
const { verifyToken } = require("../middleware/auth");

const CHATBOT_URL = process.env.CHATBOT_URL || "http://127.0.0.1:8000";

// Groq 무료 요금제 한도(분당 토큰)를 여러 관람객이 나눠 쓰므로 1인당 횟수를 제한
const PER_MINUTE = Number(process.env.CHATBOT_PER_MINUTE || 4);
const PER_DAY = Number(process.env.CHATBOT_PER_DAY || 40);
const usage = new Map(); // userId -> 최근 질문 시각 목록

function allow(userId) {
  const now = Date.now();
  const list = (usage.get(userId) || []).filter((t) => now - t < 24 * 60 * 60 * 1000);
  if (list.filter((t) => now - t < 60 * 1000).length >= PER_MINUTE) {
    usage.set(userId, list);
    return "잠깐만요! 질문이 너무 빨라요. 1분쯤 뒤에 다시 질문해 주세요.";
  }
  if (list.length >= PER_DAY) {
    usage.set(userId, list);
    return "오늘 질문 횟수를 모두 사용했어요. 궁금한 점은 학과 사무실(054-820-5911)로 문의해 주세요.";
  }
  list.push(now);
  usage.set(userId, list);
  return null;
}

const cleanHistory = (history) =>
  (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

// POST /api/chatbot  { question, history } → SSE (token / sources / error / done)
router.post("/", verifyToken, async (req, res) => {
  const question = String(req.body?.question || "").trim();
  if (!question) return res.status(400).json({ error: "질문을 입력해 주세요." });
  if (question.length > 500) return res.status(400).json({ error: "질문은 500자까지 입력할 수 있어요." });

  const limited = allow(req.user.id);
  if (limited) return res.status(429).json({ error: limited });

  const abort = new AbortController();
  res.on("close", () => abort.abort()); // 관람객이 화면을 나가면 챗봇 요청도 중단

  let upstream;
  try {
    upstream = await fetch(`${CHATBOT_URL}/api/chat?format=sse`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, history: cleanHistory(req.body?.history) }),
      signal: abort.signal,
    });
  } catch {
    return res.status(503).json({ error: "챗봇이 잠시 쉬고 있어요. 조금 뒤에 다시 시도해 주세요." });
  }
  if (!upstream.ok || !upstream.body) {
    return res.status(502).json({ error: "챗봇 응답을 받지 못했어요. 다시 시도해 주세요." });
  }

  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform", // no-transform: 중간 압축으로 실시간 전송이 막히지 않게
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();

  Readable.fromWeb(upstream.body)
    .on("error", () => res.end())
    .pipe(res);
});

module.exports = router;
