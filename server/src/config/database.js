const path = require("path");
const { Sequelize } = require("sequelize");

/**
 * DB_DIALECT=sqlite (기본) → server/data/app.db 파일 하나에 저장 (전시용 배포에 사용)
 * DB_DIALECT=mysql         → 기존 MySQL 설정 사용
 */
const dialect = process.env.DB_DIALECT || "sqlite";

let sequelize;

if (dialect === "sqlite") {
  sequelize = new Sequelize({
    dialect: "sqlite",
    storage: process.env.SQLITE_PATH || path.join(__dirname, "../../data/app.db"),
    logging: false,
    retry: { match: [/SQLITE_BUSY/], max: 5 },
  });
} else {
  sequelize = new Sequelize(
    process.env.DB_NAME || "sw_dept",
    process.env.DB_USER || "root",
    process.env.DB_PASSWORD || "",
    {
      host: process.env.DB_HOST || "localhost",
      port: process.env.DB_PORT || 3306,
      dialect: "mysql",
      timezone: "+09:00",
      logging: false,
    }
  );
}

module.exports = sequelize;
