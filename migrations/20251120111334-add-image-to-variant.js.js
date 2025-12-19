'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Add imageSrc column
    await queryInterface.addColumn('product_variants', 'imageSrc', {
      type: Sequelize.STRING,
      allowNull: true,
      after: 'selectedOptions', // optional, works in MySQL
    });

    // Add imageAlt column
    await queryInterface.addColumn('product_variants', 'imageAlt', {
      type: Sequelize.STRING,
      allowNull: true,
      after: 'imageSrc', // optional
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('product_variants', 'imageAlt');
    await queryInterface.removeColumn('product_variants', 'imageSrc');
  }
};
