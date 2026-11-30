const express = require("express");
const router = express.Router();
const { Op } = require("sequelize");
const { Item, Reservation, User } = require("../models");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const { withLock } = require("../config/lock");

const HOUR = 60 * 60 * 1000;
const endOf = (r) => new Date(new Date(r.startTime).getTime() + (r.duration || 1) * HOUR);

// 아직 끝나지 않은 활성 예약
const upcomingReservations = async (where = {}) => {
  const list = await Reservation.findAll({
    where: { status: "active", ...where },
    order: [["startTime", "ASC"]],
  });
  const now = new Date();
  return list.filter((r) => endOf(r) > now);
};

// GET /api/reservations/items - 기자재 목록 (+ 앞으로의 예약 시간대)
router.get("/items", verifyToken, async (req, res) => {
  try {
    const { category } = req.query;
    const items = await Item.findAll({ where: category ? { category } : {}, order: [["id", "ASC"]] });
    const upcoming = await upcomingReservations();
    const now = new Date();

    res.json(
      items.map((item) => {
        const bookings = upcoming
          .filter((r) => r.itemId === item.id)
          .map((r) => ({
            id: r.id,
            startTime: r.startTime,
            duration: r.duration,
            userName: r.userName,
            mine: r.userId === req.user.id,
          }));
        const current = bookings.find((b) => new Date(b.startTime) <= now);
        return {
          ...item.toJSON(),
          available: !current,
          reservedBy: current ? current.userName : null,
          bookings,
        };
      })
    );
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/reservations/all - 전체 예약 목록 (관리자 전용) — /all 먼저 등록
router.get("/all", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const reservations = await Reservation.findAll({
      order: [["createdAt", "DESC"]],
      limit: 100,
    });
    res.json(reservations);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/reservations - 내 예약 목록 (아직 끝나지 않은 것만 status=active)
router.get("/", verifyToken, async (req, res) => {
  try {
    const reservations = await Reservation.findAll({
      where: { userId: req.user.id },
      order: [["startTime", "ASC"]],
    });
    const now = new Date();
    res.json(
      reservations.map((r) => ({
        ...r.toJSON(),
        status: r.status === "active" && endOf(r) <= now ? "completed" : r.status,
      }))
    );
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/reservations - 예약 생성
router.post("/", verifyToken, async (req, res) => {
  const { itemId, startTime, purpose } = req.body;
  const duration = Math.min(Math.max(Number(req.body.duration) || 1, 1), 4);
  if (!itemId || !startTime) {
    return res.status(400).json({ error: "itemId, startTime 필수입니다." });
  }

  const start = new Date(startTime);
  if (isNaN(start)) return res.status(400).json({ error: "잘못된 시간입니다." });
  const end = new Date(start.getTime() + duration * HOUR);
  if (end <= new Date()) {
    return res.status(400).json({ error: "이미 지난 시간입니다. 다른 시간을 선택해주세요." });
  }

  try {
    const result = await withLock(async () => {
      const item = await Item.findByPk(itemId);
      if (!item) return { status: 404, error: "기자재를 찾을 수 없습니다." };

      // 시간대가 겹치는 예약이 있는지 확인
      const others = await upcomingReservations({ itemId: item.id });
      const overlap = others.find((r) => new Date(r.startTime) < end && endOf(r) > start);
      if (overlap) {
        return { status: 409, error: `이미 예약된 시간입니다. (${overlap.userName}님 예약)` };
      }

      const user = await User.findByPk(req.user.id);
      if (!user) return { status: 401, error: "다시 로그인해주세요." };

      const reservation = await Reservation.create({
        itemId: item.id,
        itemName: item.name,
        userId: user.id,
        userName: user.name,
        startTime: start,
        duration,
        purpose: purpose || "",
      });
      return { status: 201, reservation };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    res.status(201).json(result.reservation);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /api/reservations/:id - 예약 취소
router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const reservation = await Reservation.findByPk(req.params.id);
    if (!reservation) return res.status(404).json({ error: "예약을 찾을 수 없습니다." });
    if (reservation.userId !== req.user.id) {
      return res.status(403).json({ error: "본인 예약만 취소할 수 있습니다." });
    }
    reservation.status = "cancelled";
    await reservation.save();
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
