"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    return queryInterface.addColumn(
      "products", // table name
      "vendorId", // new column name
      {
        type: Sequelize.INTEGER,
        allowNull: true, // change to false if required
      }
    );
  },

  async down(queryInterface, Sequelize) {},
};
