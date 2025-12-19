const { DataTypes } = require("sequelize");
const { sequelize } = require("../db/dbConfig");

const ProductCollectionMap = sequelize.define(
  "product_collection_map",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    productId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    collectionId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
  },
  {
    tableName: "product_collection_map",
    timestamps: false,
    indexes: [
      {
        unique: true,
        fields: ["productId", "collectionId"],
      },
    ],
  }
);

// sequelize
//   .sync({ force: false })
//   .then(() => {
//     console.log("product_collection_map table created successfully.");
//   })
//   .catch((err) => {
//     console.error("Error creating table:", err);
//   });

module.exports = ProductCollectionMap;
