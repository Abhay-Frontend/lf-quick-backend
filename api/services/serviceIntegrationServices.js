const {
  successResponse,
  rejectResponse,
} = require("../utils/response");
const { statusCode } = require("../utils/statusCode");
const { normalizeCity } = require("../utils/dataUtils");
const warehouse = require("../models/warehouseModel");
const brands = require("../models/brandsModel");
const { Op } = require("sequelize");

// Mock Data for Standard Service Integration (Preserved from original)
const getServicesIntegrationUser = async () => {
  return successResponse(
    statusCode.SUCCESS.OK,
    "Services integration data retrieved successfully",
    {
      services: ["Standard Delivery", "Quick Commerce"],
      status: "active"
    }
  );
};

/**
 * Service: Discovery API - Get Brands available for Quick Commerce in a City.
 * Strategy: Catalog-First Discovery.
 * Answers: "Which brands have Quick Commerce operations in this city?"
 * 
 * NOTE: This result is city-wide cacheable.
 * 
 * @param {string} rawCity - User input city
 * @returns {Promise<Object>} - Service Response format
 */
const getServiceableBrandsService = async (rawCity) => {
  try {
    // 1. Centralized Normalization
    const city = normalizeCity(rawCity);

    if (!city) {
      // Graceful Fallback for empty input
      return successResponse(statusCode.SUCCESS.OK, "No serviceable brands found", []);
    }

    // 2. Query Active Quick Commerce Warehouses
    // Optimization Note: In strictly normalized DBs, query Brands directly via warehouse_brand_map.
    // Current MVP: Query Warehouses -> Include Brands to avoid complex joins on un-mapped tables.
    const activeWarehouses = await warehouse.findAll({
      where: {
        city: { [Op.iLike]: city }, // Database handles case-insensitivity
        type: "quick_commerce",
        isQuickEnabled: true,
        isActive: true,
      },
      include: [
        {
          model: brands,
          attributes: ["id", "name"],
          through: { attributes: [] },
        },
      ],
    });

    // 3. Brand Aggregation (Deduplication)
    const brandMap = new Map();

    activeWarehouses.forEach((wh) => {
      if (wh.brands && Array.isArray(wh.brands)) {
        wh.brands.forEach((brand) => {
          if (!brandMap.has(brand.id)) {
            brandMap.set(brand.id, {
              brandId: brand.id,
              name: brand.name,
              isQuickAvailable: true,
            });
          }
        });
      }
    });

    const serviceableBrands = Array.from(brandMap.values());

    return successResponse(
      statusCode.SUCCESS.OK,
      "Serviceable Brands Retrieved",
      serviceableBrands
    );

  } catch (err) {
    console.error("Service Layer Error [getServiceableBrandsService]:", err);
    throw err; // Let controller handle the error response
  }
};

module.exports = {
  getServicesIntegrationUser,
  getServiceableBrandsService
};
