/**
 * 초기 데이터 입력
 *
 *   npm run seed            → DB가 비어 있을 때만 입력
 *   npm run seed -- --force → 모든 데이터(채팅·투표·예약 포함)를 지우고 다시 입력
 *
 * 관리자 비밀번호는 server/.env 의 ADMIN_PASSWORD 로 정한다.
 */
require("dotenv").config();
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const {
  sequelize, User, Notice, Poll, PollOption, Item, ChatMessage,
} = require("./src/models");

const FORCE = process.argv.includes("--force");
const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;
const ago = (ms) => new Date(Date.now() - ms);

async function seed() {
  try {
    if (!process.env.ADMIN_PASSWORD) {
      throw new Error("server/.env 에 ADMIN_PASSWORD 를 설정해주세요.");
    }

    if (FORCE) {
      await sequelize.sync({ force: true });
      console.log("⚠️  --force: 기존 데이터를 모두 지웠습니다");
    } else {
      await sequelize.sync();
      if ((await User.count()) > 0) {
        console.log("ℹ️  이미 데이터가 있어 건너뜁니다. 초기화하려면: npm run seed -- --force");
        return;
      }
    }

    // ── 유저 ─────────────────────────────────────
    // 예시 학생 계정은 로그인할 일이 없으므로 무작위 비밀번호
    const randomPw = () => bcrypt.hash(crypto.randomBytes(16).toString("hex"), 10);
    const YEAR = { y1: "1학년", y2: "2학년", y3: "3학년", y4: "4학년" };
    const mk = async (name, studentId, yearId, extra = {}) => ({
      name, studentId, yearId, yearLabel: YEAR[yearId], password: await randomPw(), ...extra,
    });

    const admin = await User.create({
      name: "학과 사무실",
      studentId: "00000000",
      password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10),
      yearId: "y1",
      yearLabel: "1학년",
      isAdmin: true,
    });
    const students = await User.bulkCreate([
      await mk("이민준", "20251101", "y1"),
      await mk("박지은", "20251102", "y1"),
      await mk("최수연", "20241201", "y2"),
      await mk("김도현", "20241202", "y2"),
      await mk("홍길동", "20231301", "y3"),
      await mk("이영희", "20231302", "y3"),
      await mk("졸업준비위원회", "20221401", "y4"),
      await mk("정하늘", "20221402", "y4"),
    ]);
    const S = Object.fromEntries(students.map((u) => [u.name, u]));
    console.log(`✅ 유저 ${students.length + 1}명 생성`);

    // ── 공지사항 ─────────────────────────────────
    const notice = (title, type, content, daysAgo, views) => ({
      title, type, content, views,
      createdById: admin.id, createdByName: admin.name,
      createdAt: ago(daysAgo * DAY), updatedAt: ago(daysAgo * DAY),
    });
    await Notice.bulkCreate([
      notice("2026 소프트웨어융합학과 졸업작품전시회 안내", "필독",
        "소프트웨어융합학과 졸업작품전시회에 오신 것을 환영합니다!\n\n■ 이 앱은 전시 기간 동안 실제로 동작합니다.\n  - 투표: 다른 관람객의 투표 결과가 실시간으로 쌓입니다.\n  - 채팅: 가입한 학년의 채팅방에서 다른 관람객과 대화할 수 있습니다.\n  - 기자재 예약: 원하는 시간대를 예약해보세요.\n\n즐거운 관람 되세요!", 0.05, 0),
      notice("2026년 1학기 기말고사 일정 및 유의사항 안내", "필독",
        "안녕하세요, 소프트웨어융합학과 학생 여러분.\n\n■ 시험 기간: 2026년 6월 16일(화) ~ 6월 20일(토)\n■ 시험 범위: 각 교과목 교수님께 확인\n\n■ 유의사항\n- 시험 시작 10분 전까지 입실 완료\n- 신분증(학생증) 반드시 지참\n- 부정행위 적발 시 해당 과목 0점 처리", 3, 412),
      notice("2026년 국가장학금 2차 신청 기간 안내", "장학",
        "■ 신청 방법: 한국장학재단 홈페이지 또는 모바일 앱\n■ 지원 대상: 대학(원)에 재·편입학하는 학생\n\n※ 가구원 정보 제공 동의 필요\n※ 기한 내 미신청 시 장학금 수혜 불가\n\n문의: 학생처 장학팀", 4, 228),
      notice("수강 변경(취소) 신청 기간 안내", "학사",
        "■ 신청 방법: 학생정보시스템 → 수강신청 메뉴\n■ 유의사항\n  - 수강 취소 시 해당 학점 반영 불가\n  - 최소 이수 학점(12학점) 미만이 되지 않도록 주의\n\n문의: 교학처 학사팀", 5, 267),
      notice("캡스톤 디자인 최종 발표 일정 및 장소 안내", "학사",
        "■ 장소: 공학관 B101호\n\n■ 평가 항목\n  - 주제 구체성 (20점)\n  - 기술적 완성도 (40점)\n  - 발표 능력 (20점)\n  - Q&A 대응 (20점)", 6, 198),
      notice("소프트웨어융합학과 MT 참가 신청 안내", "일반",
        "안녕하세요, 소프트웨어융합학과 학생회입니다.\n\n■ 장소: 가평 (버스 이동)\n■ 참가비: 4만원\n\n많은 참여 부탁드립니다!", 7, 134),
      notice("실습실 기자재 파손·분실 시 보고 절차 안내", "필독",
        "1. 즉시 조교 또는 담당 교수님께 구두 보고\n2. 학과 사무실 방문 후 '기자재 파손 보고서' 작성\n3. 파손 원인에 따라 변상 여부 결정", 9, 88),
    ]);
    console.log("✅ 공지사항 7개 생성");

    // ── 투표 ─────────────────────────────────────
    const poll = async (title, desc, isActive, deadline, options) => {
      const total = options.reduce((s, [, v]) => s + v, 0);
      const p = await Poll.create({ title, desc, isActive, deadline, total, createdById: admin.id });
      await PollOption.bulkCreate(options.map(([text, votes]) => ({ pollId: p.id, text, votes })));
    };
    const inAWeek = new Date(Date.now() + 7 * DAY);
    await poll("가장 인상 깊은 졸업작품은?", "전시를 둘러보고 마음에 드는 분야에 투표해주세요!", true, inAWeek, [
      ["AI · 머신러닝", 0], ["웹/앱 서비스", 0], ["게임 · 메타버스", 0], ["IoT · 하드웨어", 0],
    ]);
    await poll("다음 학과 세미나 주제 선택", "다음 세미나에서 다룰 주제를 투표해주세요.", true, inAWeek, [
      ["AI · 머신러닝 최신 트렌드", 21], ["클라우드 & DevOps 실전", 14], ["웹/앱 창업 사례 분석", 8], ["사이버보안 기초와 실습", 4],
    ]);
    await poll("학과 대표 티셔츠 디자인 선택", "최종 3개 디자인 중 선호하는 안을 선택해주세요.", false, ago(20 * DAY), [
      ["A안 - 심플 로고 포인트", 12], ["B안 - 미니멀 타이포그래피", 51], ["C안 - 컬러블록 패턴", 26],
    ]);
    await poll("1학기 학과 행사 만족도 조사", "이번 학기 학과 행사에 대한 만족도를 알려주세요.", false, ago(14 * DAY), [
      ["매우 만족", 18], ["만족", 22], ["보통", 11], ["불만족", 3],
    ]);
    console.log("✅ 투표 4개 생성");

    // ── 기자재 ───────────────────────────────────
    await Item.bulkCreate([
      { name: '맥북 프로 14" (1번)', category: "노트북", description: "Apple M3 Pro · 18GB RAM" },
      { name: '맥북 프로 14" (2번)', category: "노트북", description: "Apple M3 Pro · 18GB RAM" },
      { name: "ThinkPad X1 Carbon", category: "노트북", description: "Intel i7 · 16GB RAM" },
      { name: "Dell XPS 15", category: "노트북", description: "Intel i9 · 32GB RAM" },
      { name: "엡손 EB-2265U", category: "빔프로젝터", description: "WUXGA 5500안시 · 레이저" },
      { name: "소니 VPL-FHZ85", category: "빔프로젝터", description: "WUXGA 8000안시" },
      { name: "소니 ZV-E10 (1번)", category: "촬영장비", description: "APS-C · 미러리스 카메라" },
      { name: "소니 ZV-E10 (2번)", category: "촬영장비", description: "APS-C · 미러리스 카메라" },
      { name: "DJI 오즈모 포켓 3", category: "촬영장비", description: "소형 짐벌 카메라" },
      { name: "Arduino Mega Kit", category: "실습장비", description: "아두이노 메가 + 센서 세트" },
      { name: "Raspberry Pi 4B", category: "실습장비", description: "8GB RAM · 공식 키트" },
      { name: "Meta Quest 3", category: "VR/AR", description: "VR 헤드셋 · 128GB" },
      { name: "Microsoft HoloLens 2", category: "VR/AR", description: "AR 헤드셋 · 혼합현실" },
    ]);
    console.log("✅ 기자재 13개 생성");

    // ── 채팅 첫 메시지 ───────────────────────────
    const msg = (room, user, text, minutesAgo) => ({
      room, userId: user.id, userName: user.name, text,
      createdAt: ago(minutesAgo * MIN), updatedAt: ago(minutesAgo * MIN),
    });
    await ChatMessage.bulkCreate([
      msg("notice", admin, "📌 졸업작품전시회에 오신 것을 환영합니다!\n\n가입한 학년의 채팅방에서 다른 관람객과 자유롭게 대화해보세요.", 60),
      msg("y1", S["이민준"], "안녕하세요! 전시 보러 오신 분들 반가워요 👋", 50),
      msg("y1", S["박지은"], "AI 작품 부스 꼭 가보세요!", 45),
      msg("y2", S["최수연"], "자료구조 시험 범위 어디까지예요?", 55),
      msg("y2", S["김도현"], "트리까지래요! 그래프는 안 나온대요", 52),
      msg("y3", S["홍길동"], "다들 캡스톤 주제 정했나요?", 58),
      msg("y3", S["이영희"], "저는 AI 기반 학습 도우미로 생각 중이에요", 54),
      msg("y4", S["졸업준비위원회"], "졸업작품전시회 준비하느라 다들 고생 많았어요! 🎓", 40),
      msg("y4", S["정하늘"], "관람객분들 많이 와주셔서 감사합니다 🙏", 35),
    ]);
    console.log("✅ 채팅 메시지 생성");

    console.log("\n🎉 초기 데이터 입력 완료!");
    console.log("   관리자 계정 → 학번: 00000000 / 비밀번호: .env 의 ADMIN_PASSWORD");
  } catch (err) {
    console.error("❌ 시드 오류:", err.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

seed();
