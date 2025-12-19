const { DataTypes } = require("sequelize");
const { sequelize } = require("../db/dbConfig.js");
const users = require("./userModel.js");
const productVariants = require("./productVariantModel.js");
const order_items = require("./orderItemsModel.js");

const reviews = sequelize.define("reviews", {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  orderItemId: { type: DataTypes.INTEGER, allowNull: false },
  variantId: { type: DataTypes.INTEGER, allowNull: false },
  rating: { type: DataTypes.INTEGER, allowNull: false },
  comment: { type: DataTypes.TEXT, allowNull: true },
});

reviews.belongsTo(users, { foreignKey: "userId" });
reviews.belongsTo(productVariants, { foreignKey: "variantId" });
reviews.belongsTo(order_items, { foreignKey: "orderItemId" });

// sequelize
//   .sync({ force: false })
//   .then(() => {
//     console.log("reviews table created successfully.");
//   })
//   .catch((err) => {
//     console.error("Error creating table:", err);
//   });

module.exports = reviews;
