const { DataTypes } = require("sequelize");
const { sequelize } = require("../db/dbConfig.js");

const orders = sequelize.define("orders", {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

  // Relations
  userId: { type: DataTypes.INTEGER, allowNull: false },

  deliveryPartnerId: { type: DataTypes.INTEGER, allowNull: true },

  payoutId: { type: DataTypes.STRING, allowNull: true },

  status: {
    type: DataTypes.ENUM(
      "pending",
      "payment_confirmed",
      "confirmed",
      "shipped",
      "delivered",
      "cancelled",
      "inventory_failed",
      "payment_failed"
    ),
    defaultValue: "pending",
  },

  // Quick Commerce
  fulfillmentMode: {
    type: DataTypes.ENUM("standard", "quick"),
    defaultValue: "standard",
  },
  warehouseId: {
    type: DataTypes.INTEGER,
    allowNull: true, // Null for standard orders (central WH) or if handled differently
  },



  // Financials
  totalMRP: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  couponDiscount: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  tax: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  total: { type: DataTypes.DECIMAL(10, 2), allowNull: false },

  // Timeline
  orderedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },

  shippingAddressId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },

  // Admin
  internalNote: { type: DataTypes.TEXT, allowNull: true },

  // Phase 4.6: Audit Trail
  cartSnapshot: {
    type: DataTypes.JSONB,
    allowNull: true, // Populated during order creation
    comment: "Immutable snapshot of cart items at checkout",
  },
});

// sequelize
//   .sync({ force: false })
//   .then(() => {
//     console.log("orders table created successfully.");
//   })
//   .catch((err) => {
//     console.error("Error creating table:", err);
//   });

module.exports = orders;
