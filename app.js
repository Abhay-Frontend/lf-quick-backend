require("dotenv").config({ path: "./.env" });
const PORT = process.env.SERVER_PORT || 8080;
const express = require("express");
const app = express();
const bodyParser = require("body-parser");
const cors = require("cors");
const routes = require("./api/routes/index");
const cron = require("node-cron");
const { sequelize, testConnection } = require("./api/db/dbConfig");
const { syncShopifyProducts } = require("./api/shopify/shopifyDBSync");
const { allowedOrigins } = require("./api/utils/dataUtils");
const order_items = require("./api/models/orderItemsModel");
const { Op } = require("sequelize");
const {
  updateTrackingForOrderItem,
} = require("./api/services/orderMngServices");

// Import all models to ensure they are registered with Sequelize
const path = require("path");
const fs = require("fs");
const modelsDir = path.join(__dirname, "api/models");
fs.readdirSync(modelsDir).forEach((file) => {
  if (file.endsWith(".js")) {
    require(path.join(modelsDir, file));
  }
});

// Sync Database and then Start
(async () => {
  try {
    await testConnection();
    // Only sync if explicitly requested (prevents unnecessary schema checks)
    if (process.env.DB_SYNC === "true") {
      console.log("🔄 Syncing Database (alter: true)...");
      await sequelize.sync({ alter: true });
      console.log("✅ Database synced successfully!");
    } else {
      console.log("ℹ️ Skipping Database Sync (Set DB_SYNC=true to enable)");
    }
  } catch (error) {
    console.error("❌ Error starting app:", error);
  }
})();

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// CORS config
const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps, Postman)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: false, // if you need cookies/auth headers
};

app.use(cors(corsOptions));
app.use("/api", routes);

cron.schedule("0 */6 * * *", async () => {
  try {
    console.log(`Task running at ${new Date().toISOString()}`);
    // const result = await syncShopifyProducts();
    // console.log('Sync completed:', result);

    const items = await order_items.findAll({
      where: {
        shiprocketShipmentId: { [Op.ne]: null },
      },
    });

    for (const item of items) {
      await updateTrackingForOrderItem(item);
    }
  } catch (error) {
    console.error("Error during sync:", error);
  }
});

app.listen(PORT, () => {
  console.log(`App listening on port: ${PORT}`);
});

module.exports = app;
