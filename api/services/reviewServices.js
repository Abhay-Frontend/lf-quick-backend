const { statusCode } = require("../utils/statusCode");
const { successResponse, rejectResponse } = require("../utils/response");
const reviews = require("../models/reviewsModel");
const users = require("../models/userModel");
const productVariants = require("../models/productVariantModel");

const addReviewUser = async (payload) => {
  try {
    const isReviewExist = await reviews.findOne({
      where: {
        userId: payload?.userId,
        variantId: payload?.variantId,
        orderItemId: payload?.orderItemId,
      },
    });

    if (isReviewExist) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.CONFLICT,
        "Review Already Exist"
      );
    } else {
      const data = {
        userId: payload?.userId,
        orderItemId: payload?.orderItemId,
        variantId: payload?.variantId,
        rating: payload?.rating,
        comment: payload?.comment,
      };
      const result = await reviews.create(data);
      return successResponse(
        statusCode.SUCCESS.CREATED,
        "Review added",
        result
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getReviewsUser = async (query) => {
  try {
    if (query?.productId) {
      const isReviewExist = await reviews.findAll({
        include: [
          {
            model: users,
            // attributes: ["id"],
          },
          {
            model: productVariants,
            // attributes: ["id"],
            where: { productId: query.productId }, // filter reviews by variant's productId
          },
        ],
      });
      return successResponse(statusCode.SUCCESS.OK, "Success!", isReviewExist);
    } else {
      const allReviews = await reviews.findAll();
      return successResponse(statusCode.SUCCESS.OK, "Success!", allReviews);
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

module.exports = {
  addReviewUser,
  getReviewsUser,
};
