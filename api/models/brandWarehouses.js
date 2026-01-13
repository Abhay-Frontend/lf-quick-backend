const { DataTypes } = require("sequelize");
const { sequelize } = require("../db/dbConfig");

const brandWarehouses = sequelize.define("brand_warehouses", {
  brandId: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    references: {
      model: "brands",
      key: "id",
    },
  },
  warehouseId: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    references: {
      model: "warehouses",
      key: "id",
    },
  },
}, {
  timestamps: false
});

module.exports = brandWarehouses;
