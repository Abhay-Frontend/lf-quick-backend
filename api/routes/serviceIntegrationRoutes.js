const express = require("express");
const router = express.Router();
const { isAuthorized } = require("../middleware/authMiddleware");
const {
  getServicesIntegration,
  getServiceableBrands
} = require("../controllers/serviceIntegrationController");

// Standard Service Integration
router.get("/services-integration", isAuthorized, getServicesIntegration);

// Phase 2: Brand Discovery (City-Wide)
router.get("/brands", isAuthorized, getServiceableBrands);

module.exports = router;
