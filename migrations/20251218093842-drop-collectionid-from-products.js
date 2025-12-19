"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    return queryInterface.sequelize.transaction(async (t) => {
      await queryInterface.removeColumn("products", "collectionID", {
        transaction: t,
      });
    });
  },

  down: async (queryInterface, Sequelize) => {
    return queryInterface.sequelize.transaction(async (t) => {
      await queryInterface.addColumn(
        "products",
        "collectionID",
        {
          type: Sequelize.ARRAY(Sequelize.INTEGER),
          allowNull: true,
        },
        { transaction: t }
      );
    });
  },
};
