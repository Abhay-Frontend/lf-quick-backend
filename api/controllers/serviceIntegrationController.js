const {
  getServicesIntegrationUser,
  getServiceableBrandsService
} = require("../services/serviceIntegrationServices");
const { rejectResponse } = require("../utils/response");
const { statusCode } = require("../utils/statusCode");

/**
 * Discovery API: Get Brands available for Quick Commerce in a City.
 * Endpoint: GET /service-availability/brands?city=Delhi
 */
const getServiceableBrands = async (req, res) => {
  try {
    const rawCity = req.query.city;
    const result = await getServiceableBrandsService(rawCity);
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
};
