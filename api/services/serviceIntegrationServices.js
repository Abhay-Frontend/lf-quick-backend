const {
  successResponse,
  rejectResponse,
} = require("../utils/response");
const { statusCode } = require("../utils/statusCode");
const { normalizeCity } = require("../utils/dataUtils");
const warehouse = require("../models/warehouseModel");
const brands = require("../models/brandsModel");
const products = require("../models/productsModel");
const productVariants = require("../models/productVariantModel");
const inventories = require("../models/inventoriesModel");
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
const { resolveCityContext } = require("../utils/discoveryContext");

// ... (Mock Data function remains same) ...

/**
 * Service: Discovery API - Get Brands available for Quick Commerce in a City.
 * Strategy: Uses Discovery Context.
 */
const getServiceableBrandsService = async (rawCity) => {
  try {
    // 1. Resolve Context (Lightweight & Centralized)
    const context = await resolveCityContext(rawCity);

    if (!context || !context.hasService) {
      return successResponse(statusCode.SUCCESS.OK, "No serviceable brands found", []);
    }

    // 2. Fetch Brand Details (using IDs from Context)
    // Optimization: We already have IDs, just fetch names/metadata.
    const serviceableBrands = await brands.findAll({
      where: {
        id: { [Op.in]: context.brandIds },
        isActive: true
      },
      attributes: ["id", "name", "logo"] // Minimal Payload
    });

    // Add "isQuickAvailable" flag (redundant but consistent with contract)
    const response = serviceableBrands.map(b => ({
      brandId: b.id,
      name: b.name,
      logo: b.logo,
      isQuickAvailable: true
    }));

    return successResponse(
      statusCode.SUCCESS.OK,
      "Serviceable Brands Retrieved",
      response
    );

  } catch (err) {
    console.error("Service Layer Error [getServiceableBrandsService]:", err);
    throw err;
  }
};

/**
 * Service: Product Discovery API - Get Products available in a specific City.
 * Strategy: Inventory-First (Context Aware)
 * Optimization: Minimal Payload (Fix 3)
 */
const getServiceableProductsService = async (rawCity, page = 1, limit = 20) => {
  try {
    // 1. Resolve Context
    const context = await resolveCityContext(rawCity);

    if (!context || !context.hasService) {
      return successResponse(statusCode.SUCCESS.OK, "No products found", []);
    }

    // Input Validation & Safety Guards
    const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
    const safePage = Math.max(parseInt(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    // 2. Query Products (Only in resolved Warehouses)
    const availableProducts = await products.findAndCountAll({
      where: {
        status: true,
        brandId: { [Op.in]: context.brandIds } // Optimization: Filter by Brand Scope first
      },
      attributes: ["id", "title", "shortDescription", "brandId", "slug", "imageUrls", "mrp", "basePrice"],
      distinct: true, // Ensure we paginate by PRODUCT, not by join rows
      limit: safeLimit,
      offset: offset,
      include: [
        {
          model: productVariants,
          required: true,
          attributes: ["id", "title", "price", "imageSrc"],
          include: [
            {
              model: inventories,
              required: true,
              where: {
                warehouseId: { [Op.in]: context.warehouseIds },
                availableStock: { [Op.gt]: 0 },
              },
              attributes: ["availableStock"],
            },
          ],
        },
      ],
      order: [['id', 'DESC']] // Consistent ordering is required for pagination
    });

    return successResponse(
      statusCode.SUCCESS.OK,
      "Serviceable Products Retrieved",
      {
        products: availableProducts.rows,
        pagination: {
          total: availableProducts.count,
          page: safePage,
          limit: safeLimit,
          totalPages: Math.ceil(availableProducts.count / safeLimit)
        }
      }
    );

  } catch (err) {
    console.error("Service Layer Error [getServiceableProductsService]:", err);
    throw err;
  }
};

module.exports = {
  getServicesIntegrationUser,
  getServiceableBrandsService,
  getServiceableProductsService
};
