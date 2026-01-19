const { DataTypes } = require("sequelize");
const { sequelize } = require("../db/dbConfig.js");

const order_items = sequelize.define("order_items", {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },

  // Relations
  orderId: { type: DataTypes.INTEGER, allowNull: false },
  productId: { type: DataTypes.INTEGER, allowNull: false },
  variantId: { type: DataTypes.INTEGER, allowNull: true },

  // Phase 4: Strict Inventory Source
  warehouseId: { type: DataTypes.INTEGER, allowNull: false },

  // Quantity & Pricing
  quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  unitPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  discount: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  tax: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
  shippingCost: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
    allowNull: true,
  },
  total: { type: DataTypes.DECIMAL(10, 2), allowNull: false },

  // Item-level status
  status: {
    type: DataTypes.STRING,
    defaultValue: "pending",
  },

  // Shiprocket fields
  shiprocketOrderId: { type: DataTypes.STRING, allowNull: true },
  shiprocketShipmentId: { type: DataTypes.STRING, allowNull: true },
  shiprocketAwbCode: { type: DataTypes.STRING, allowNull: true },
  shiprocketCourierName: { type: DataTypes.STRING, allowNull: true },
  shiprocketShipmentStatus: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  trackURL: { type: DataTypes.STRING, allowNull: true },

  // Refunds
  razorpayRefundId: { type: DataTypes.STRING, allowNull: true },
  razorpayRefundResponse: { type: DataTypes.JSON, allowNull: true },

  // Cancellation / Return Tracking
  cancelledAt: { type: DataTypes.DATE, allowNull: true },
  internalNote: { type: DataTypes.TEXT, allowNull: true },
  reason: { type: DataTypes.TEXT, allowNull: true },
  invoiceUrl: {
    type: DataTypes.STRING,
    allowNull: true,
  },
});

// sequelize
//   .sync({ force: false })
//   .then(() => {
//     console.log("order_items table created successfully.");
//   })
//   .catch((err) => {
//     console.error("Error creating table:", err);
//   });

module.exports = order_items;
