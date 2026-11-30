const express = require("express");
const router = express.Router();
const { Poll, PollOption, PollVote } = require("../models");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const sequelize = require("../config/database");
const { withLock } = require("../config/lock");

// GET /api/polls - 투표 목록
router.get("/", verifyToken, async (req, res) => {
  try {
    const { active } = req.query;
    const where = active !== undefined ? { isActive: active === "true" } : {};

    const polls = await Poll.findAll({
      where,
      include: [{ model: PollOption, as: "options" }],
      order: [["id", "ASC"], [{ model: PollOption, as: "options" }, "id", "ASC"]],
    });

    // 내 투표 여부 포함
    const userId = req.user.id;
    const result = await Promise.all(
      polls.map(async (poll) => {
        const myVote = await PollVote.findOne({
          where: { pollId: poll.id, userId },
        });
        return {
          ...poll.toJSON(),
          myVote: myVote ? myVote.optionId : null,
        };
      })
    );
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/polls/:id/vote - 투표하기
router.post("/:id/vote", verifyToken, async (req, res) => {
  const optionId = Number(req.body.optionId);
  const pollId = Number(req.params.id);
  if (!optionId) return res.status(400).json({ error: "optionId 필수입니다." });

  try {
    const result = await withLock(async () => {
      const poll = await Poll.findByPk(pollId);
      if (!poll || !poll.isActive) return { status: 400, error: "진행 중인 투표가 아닙니다." };

      const option = await PollOption.findOne({ where: { id: optionId, pollId } });
      if (!option) return { status: 400, error: "잘못된 선택지입니다." };

      const existing = await PollVote.findOne({ where: { pollId, userId: req.user.id } });
      if (existing) return { status: 409, error: "이미 투표했습니다." };

      await PollVote.create({ pollId, userId: req.user.id, optionId });
      await option.increment("votes", { by: 1 });
      await poll.increment("total", { by: 1 });
      return { status: 200 };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/polls - 투표 생성 (관리자 전용)
router.post("/", verifyToken, verifyAdmin, async (req, res) => {
  const { title, desc, options, deadline } = req.body;
  if (!title || !options?.length) {
    return res.status(400).json({ error: "title, options 필수입니다." });
  }

  const t = await sequelize.transaction();
  try {
    const poll = await Poll.create(
      {
        title,
        desc: desc || "",
        deadline: deadline ? new Date(deadline) : null,
        createdById: req.user.id,
      },
      { transaction: t }
    );
    await PollOption.bulkCreate(
      options.map((text) => ({ pollId: poll.id, text })),
      { transaction: t }
    );
    await t.commit();
    res.status(201).json({ id: poll.id });
  } catch (e) {
    await t.rollback();
    res.status(500).json({ error: e.message });
  }
});

// PATCH /api/polls/:id/close - 투표 마감 (관리자 전용)
router.patch("/:id/close", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const poll = await Poll.findByPk(req.params.id);
    if (!poll) return res.status(404).json({ error: "투표를 찾을 수 없습니다." });
    poll.isActive = false;
    await poll.save();
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
