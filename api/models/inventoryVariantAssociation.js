const inventories = require("./inventoriesModel");
const products = require("./productsModel");
const productVariants = require("./productVariantModel");
const warehouse = require("./warehouseModel");

const associateInventoryVariant = () => {
  // Inventory <-> Variant
  inventories.belongsTo(productVariants, { foreignKey: "variantId" });
  productVariants.hasMany(inventories, { foreignKey: "variantId" });

  // Inventory <-> Warehouse
  inventories.belongsTo(warehouse, { foreignKey: "warehouseId" });
  warehouse.hasMany(inventories, { foreignKey: "warehouseId" });

  // Variant <-> Product
  productVariants.belongsTo(products, { foreignKey: "productId" });
  products.hasMany(productVariants, { foreignKey: "productId" });
};

module.exports = associateInventoryVariant;
