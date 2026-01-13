const express = require("express");
const router = express.Router();
const { isAuthorized } = require("../middleware/authMiddleware");
const {
  getServicesIntegration,
  getServiceableBrands,
  getServiceableProducts
} = require("../controllers/serviceIntegrationController");

// Standard Service Integration
router.get("/services-integration", isAuthorized, getServicesIntegration);

// Phase 2: Brand Discovery (City-Wide)
router.get("/discovery/brands", isAuthorized, getServiceableBrands);

// Phase 3: Product Discovery (Inventory-Aware)
router.get("/discovery/products", isAuthorized, getServiceableProducts);

module.exports = router;
