"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    return queryInterface.bulkInsert("roles", [
      {
        name: "ADMIN",
        permissions: [""],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: "VENDOR",
        permissions: [
          "brands",
          "warehouses",
          "products-list",
          "product-size-chart",
          "collections",
          "inventories",
          "orders",
          "exchange",
          "return",
          "return-policy",
          "delivery-and-operations",
          "promotions",
          "coupons",
          "lf-delivery-partners",
          "quick-settings",
        ],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: "USER",
        permissions: [""],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  },

  down: async (queryInterface, Sequelize) => {
    return queryInterface.bulkDelete("roles", null, {});
  },
};
