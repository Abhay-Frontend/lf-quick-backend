const { DataTypes } = require("sequelize");
const { sequelize } = require("../db/dbConfig.js");
const users = require("./userModel.js");
const products = require("./productsModel.js");
const productVariants = require("./productVariantModel.js");

const cart = sequelize.define("cart", {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },

  userId: { type: DataTypes.INTEGER, allowNull: false },
  productId: { type: DataTypes.INTEGER, allowNull: false },

  // Phase 4: Strict Variant-First Architecture
  // Every product must have a variant (even if default). Nulls allow duplicate rows.
  variantId: { type: DataTypes.INTEGER, allowNull: false },

  // Phase 4: Quick Commerce - Source of Truth
  warehouseId: {
    type: DataTypes.INTEGER,
    allowNull: true, // Nullable for standard flow, Required for Quick Commerce
  },

  quantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1,
  },

  status: {
    type: DataTypes.ENUM("active", "ordered", "removed"),
    defaultValue: "active",
  },
}, {
  // Phase 4: Active Cart Uniqueness Constraint
  indexes: [
    {
      unique: true,
      fields: ["userId", "productId", "variantId"], // Optimized: Status is filter, not field
      where: {
        status: "active",
      },
      name: "unique_active_cart_item" // Explicit name for easier debugging
    }
  ]
});

cart.belongsTo(users, { foreignKey: "userId" });
cart.belongsTo(products, { foreignKey: "productId" });
cart.belongsTo(productVariants, { foreignKey: "variantId" });

// sequelize
//   .sync({ force: false })
//   .then(() => {
//     console.log("cart table created successfully.");
//   })
//   .catch((err) => {
//     console.error("Error creating table:", err);
//   });

module.exports = cart;
