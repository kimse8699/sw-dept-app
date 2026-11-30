/**
 * 서버 프로세스 하나 안에서 쓰기 작업을 한 번에 하나씩 실행하는 잠금.
 * SQLite는 동시에 여러 연결이 쓰면 "database is locked" 오류가 나므로
 * 투표·예약처럼 "확인 후 저장"하는 작업은 이 잠금 안에서 실행한다.
 */
let chain = Promise.resolve();

function withLock(fn) {
  const run = chain.then(() => fn());
  chain = run.catch(() => {});
  return run;
}

module.exports = { withLock };
