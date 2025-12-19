"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    return queryInterface.bulkInsert("services_integrations", [
      {
        name: "bulkSMS",
        link: "https://www.bulksmsplans.com/v2/",
        email: "sayudh@la-fetch.com",
        password: "lafetch@123",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: "ShipRocket",
        link: "https://app.shiprocket.in/welcome",
        email: "",
        password: "",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: "Razorpay",
        link: "https://razorpay.com/",
        email: "",
        password: "",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: "Amazon SES (Simple Email Service)",
        link: "https://ap-south-1.console.aws.amazon.com/ses/home?region=ap-south-1#/account",
        email: "",
        password: "",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  },

  down: async (queryInterface, Sequelize) => {
    return queryInterface.bulkDelete("services_integration", null, {});
  },
};
