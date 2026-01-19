const {
  getServicesIntegrationUser,
  getServiceableBrandsService,
  getServiceableProductsService
} = require("../services/serviceIntegrationServices");

const { rejectResponse } = require("../utils/response");
const { statusCode } = require("../utils/statusCode");

/**
 * Discovery API: Get Brands available for Quick Commerce in a City.
 * Endpoint: GET /service-availability/brands?city=Delhi
 */

const getServiceableBrands = async (req, res) => {
  try {
    const rawCity = typeof req.query.city === "string" ? req.query.city : null;
    const result = await getServiceableBrandsService(rawCity);
    return res.status(result.status).json(result);
  } catch (err) {
    console.error("Controller Error:", err);
    return res.status(statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR).json(
      rejectResponse(statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR, err.message)
    );
  }
};

const getServiceableProducts = async (req, res) => {
  try {
    const city = typeof req.query.city === "string" ? req.query.city : null;
    const { page, limit } = req.query;

    if (!city) {
      return res.status(statusCode.CLIENT_ERROR.BAD_REQUEST).json(
        rejectResponse(statusCode.CLIENT_ERROR.BAD_REQUEST, "City is required")
      );
    }
    const result = await getServiceableProductsService(city, page, limit);
    return res.status(result.status).json(result);
  } catch (err) {
    console.error("Controller Error:", err);
    return res.status(statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR).json(
      rejectResponse(statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR, err.message)
    );
  }
};

const getServicesIntegration = async (req, res) => {
  try {
    const result = await getServicesIntegrationUser();
    res.status(result.status).json(result);
  } catch (err) {
    res.status(err?.status).json(err);
  }
};

module.exports = {
  getServicesIntegration,
  getServiceableBrands,
  getServiceableProducts
};
