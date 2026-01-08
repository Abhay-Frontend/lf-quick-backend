const { DataTypes } = require("sequelize");
const { sequelize } = require("../db/dbConfig.js");

const warehouse = sequelize.define("warehouse", {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  shiprocketWhId: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  address: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  city: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  state: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  postalCode: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  country: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  contactNo: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  capacity: {
    type: DataTypes.STRING,
    allowNull: true,
  },

  // Quick Commerce Fields
  type: {
    type: DataTypes.ENUM("standard", "quick_commerce"),
    defaultValue: "standard",
  },
  isQuickEnabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  latitude: {
    type: DataTypes.FLOAT,
    allowNull: true,
  },
  longitude: {
    type: DataTypes.FLOAT,
    allowNull: true,
  },

  // Operational Hours for Quick Commerce
  startTime: {
    type: DataTypes.TIME, // Format: 'HH:MM:SS'
    allowNull: true,
  },
  endTime: {
    type: DataTypes.TIME, // Format: 'HH:MM:SS'
    allowNull: true,
  },
  deliveryRadius: {
    type: DataTypes.INTEGER, // in kilometers
    allowNull: true,
    defaultValue: 50,
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
});

// sequelize
//   .sync({ force: false })
//   .then(() => {
//     console.log("warehouse table created successfully.");
//   })
//   .catch((err) => {
//     console.error("Error creating table:", err);
//   });

module.exports = warehouse;
