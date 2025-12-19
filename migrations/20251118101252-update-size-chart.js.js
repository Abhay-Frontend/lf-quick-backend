'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    return queryInterface.addColumn(
      'product_size_charts',         // table name
      'clothingType',                // new column name
      {
        type: Sequelize.STRING,
        allowNull: true,             // change to false if required
        after: 'productId',          // optional, works in MySQL
      }
    );
  },

  async down(queryInterface, Sequelize) {
    return queryInterface.removeColumn(
      'product_size_charts',
      'clothingType'
    );
  }
};
