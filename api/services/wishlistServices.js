const { statusCode } = require("../utils/statusCode");
const { successResponse, rejectResponse } = require("../utils/response");
const { responseMessages } = require("../utils/dataUtils");
const wishlist = require("../models/wishlistModel");
const products = require("../models/productsModel");
const wishlistBoards = require("../models/wishlistBoardsModel");
const users = require("../models/userModel");
const { sequelize } = require("../db/dbConfig");
const { Sequelize } = require("sequelize");

const getWishlistBoardsUser = async (params) => {
  try {
    const result = await wishlistBoards.findAll({
      where: {
        userId: params?.userId,
      },
      attributes: {
        include: [
          [
            sequelize.fn("COUNT", sequelize.col("wishlists.id")),
            "productCount",
          ],

          // Pick first product imageUrl
          [
            sequelize.literal(`(
              SELECT p."imageUrls"[1]
              FROM wishlists w
              JOIN products p ON p.id = w."productId"
              WHERE w."boardId" = wishlist_boards.id
              LIMIT 1
            )`),
            "thumbnail",
          ],
        ],
      },

      include: [
        {
          model: wishlist,
          as: "wishlists",
          attributes: [],
          required: false,
        },
      ],

      group: ["wishlist_boards.id"],
    });

    return successResponse(statusCode.SUCCESS.OK, "Success!", result);
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const addWishlistBoardUser = async (payload) => {
  try {
    const data = {
      userId: payload?.userId,
      name: payload?.name,
    };

    const result = await wishlistBoards.create(data);

    if (payload?.productId) {
      const data = {
        userId: payload?.userId,
        boardId: result?.id,
        productId: payload?.productId,
      };
      const addWishlist = await wishlist.create(data);
      if (addWishlist)
        return successResponse(
          statusCode.SUCCESS.CREATED,
          "Product added to Wishlist Board!"
        );
    } else {
      return successResponse(
        statusCode.SUCCESS.CREATED,
        "Wishlist Board added successfully!"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const deleteWishlistBoardUser = async (payload) => {
  try {
    const findWishlist = await wishlist.findAll({
      where: {
        boardId: payload?.boardId,
      },
    });

    if (findWishlist) {
      await wishlist.destroy({
        where: {
          boardId: payload?.boardId,
        },
      });
    }

    const findBoard = await wishlistBoards.findOne({
      where: {
        id: payload?.boardId,
      },
    });
    if (findBoard) {
      const result = await findBoard.destroy();

      if (result) {
        return successResponse(
          statusCode.SUCCESS.OK,
          "Wishlist Board deleted successfully!"
        );
      }
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const renameBoardUser = async (params, payload) => {
  try {
    const findBoard = await wishlistBoards.findOne({
      where: {
        id: params?.boardId,
      },
    });

    if (findBoard) {
      const data = {
        name: payload?.name,
      };
      const result = await findBoard.update(data);
      if (result) {
        return successResponse(
          statusCode.SUCCESS.OK,
          "Wishlist Board renamed successfully!"
        );
      }
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getWishlistUser = async (payload) => {
  try {
    const result = await wishlist.findAll({
      where: {
        boardId: payload?.boardId,
      },
      include: [products],
      attributes: ["id"],
    });
    if (result) {
      return successResponse(statusCode.SUCCESS.OK, "Success!", result);
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        responseMessages.USER_NOT_EXIST
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const addToWishlistUser = async (payload) => {
  try {
    const data = {
      userId: payload?.userId,
      productId: payload?.productId,
      boardId: payload?.boardId,
    };

    // Check if already exists
    const isExist = await wishlist.findOne({
      where: {
        userId: data.userId,
        productId: data.productId,
        boardId: data.boardId,
      },
    });

    if (isExist) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.CONFLICT,
        "Product already exist in wishlist!"
      );
    }

    const result = await wishlist.create(data);

    if (result) {
      return successResponse(
        statusCode.SUCCESS.CREATED,
        "Wishlist added successfully!"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const removeFromWishlistUser = async (payload) => {
  try {
    const isProductExist = await wishlist.findOne({
      where: {
        userId: payload?.userId,
        productId: payload?.productId,
        boardId: payload?.boardId,
      },
    });

    const result = await isProductExist.destroy();

    if (result) {
      return successResponse(
        statusCode.SUCCESS.OK,
        "Product removed from wishlist successfully!"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getAllWishlistUser = async () => {
  try {
    const boardsWithProducts = await wishlistBoards.findAll({
      include: [
        {
          model: wishlist,
          include: [
            {
              model: products,
              // attributes: ["id", "title", "price", "image"], // optional
            },
          ],
          // ✅ use separate: true to avoid join grouping issues
          separate: true,
        },
      ],
      attributes: {
        include: [
          [
            Sequelize.literal(`(
        SELECT COUNT(*)
        FROM wishlists AS w
        WHERE w."boardId" = "wishlist_boards"."id"
      )`),
            "productCount",
          ],
        ],
      },

      order: [["id", "DESC"]],
    });

    if (boardsWithProducts) {
      return successResponse(
        statusCode.SUCCESS.OK,
        "Success!",
        boardsWithProducts
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

module.exports = {
  getWishlistBoardsUser,
  addWishlistBoardUser,
  deleteWishlistBoardUser,
  renameBoardUser,
  getWishlistUser,
  addToWishlistUser,
  removeFromWishlistUser,
  getAllWishlistUser,
};
