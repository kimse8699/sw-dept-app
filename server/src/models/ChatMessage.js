const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const ChatMessage = sequelize.define("ChatMessage", {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  room: { type: DataTypes.STRING(20), allowNull: false },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  userName: { type: DataTypes.STRING(50), allowNull: false },
  text: { type: DataTypes.TEXT, allowNull: false },
}, {
  tableName: "chat_messages",
  timestamps: true,
  indexes: [{ fields: ["room", "id"] }],
});

module.exports = ChatMessage;
