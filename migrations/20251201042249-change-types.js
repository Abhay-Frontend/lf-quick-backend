'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Change brands.description to TEXT
    await queryInterface.changeColumn(
      'brands',
      'description',
      {
        type: Sequelize.TEXT,
        allowNull: true
      }
    );

    // Change return_policies.description to TEXT
    await queryInterface.changeColumn(
      'return_policies',
      'description',
      {
        type: Sequelize.TEXT,
        allowNull: false
      }
    );
  },

  async down(queryInterface, Sequelize) {
    // Revert brands.description back to STRING
    await queryInterface.changeColumn(
      'brands',
      'description',
      {
        type: Sequelize.STRING,
        allowNull: true
      }
    );

    // Revert return_policies.description back to STRING
    await queryInterface.changeColumn(
      'return_policies',
      'description',
      {
        type: Sequelize.STRING,
        allowNull: false
      }
    );
  }
};
