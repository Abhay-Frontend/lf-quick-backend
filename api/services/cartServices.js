const { statusCode } = require("../utils/statusCode");
const { successResponse, rejectResponse } = require("../utils/response");
const { responseMessages } = require("../utils/dataUtils");
const cart = require("../models/cartModel");
const products = require("../models/productsModel");
const productVariants = require("../models/productVariantModel");

const { Op } = require("sequelize");
const { resolveCityContext } = require("../utils/discoveryContext");
const inventories = require("../models/inventoriesModel");

const addToCartUser = async (payload) => {
  try {
    const { userId, productId, variantId, city, status } = payload;

    // 1. Quick Commerce Guard: City is required to resolve warehouse
    if (!city) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "City context is required for Quick Commerce cart."
      );
    }

    // 2. Resolve Context
    const context = await resolveCityContext(city);
    if (!context || !context.hasService) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Quick Commerce is not available in your city."
      );
    }

    // 3. Product Status Guard
    const product = await products.findOne({
      where: { id: productId, status: true },
    });
    if (!product) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Product is no longer available."
      );
    }

    // 4. STICKY CHECK: Does this item ALREADY exist in active cart?
    const existingCartItem = await cart.findOne({
      where: {
        userId,
        productId,
        variantId,
        status: "active",
      },
    });

    if (existingCartItem) {
      // 4a. Validate stock at the *EXISTING* warehouse (Sticky Logic)
      const inventory = await inventories.findOne({
        where: {
          variantId,
          warehouseId: existingCartItem.warehouseId,
          availableStock: { [Op.gt]: 0 },
        },
      });

      if (!inventory) {
        return rejectResponse(
          statusCode.CLIENT_ERROR.CONFLICT,
          "Item is no longer available from the selected warehouse."
        );
      }

      // 4b. Increment Quantity
      await existingCartItem.increment("quantity", { by: 1 });
      return successResponse(
        statusCode.SUCCESS.OK,
        "Cart updated: Quantity increased.",
        existingCartItem
      );
    }

    // 5. NEW ITEM LOGIC

    // 5.1 Cross-City Guard (Single-City Cart Invariant)
    const userActiveCart = await cart.findOne({
      where: { userId, status: "active" },
      attributes: ["warehouseId"],
    });

    if (userActiveCart && userActiveCart.warehouseId) {
      if (!context.warehouseIds.includes(userActiveCart.warehouseId)) {
        return rejectResponse(
          statusCode.CLIENT_ERROR.CONFLICT,
          "Your cart contains items from a different city. Please clear your cart to switch locations."
        );
      }
    }

    // 5.2 Validate Variant Integrity
    const variant = await productVariants.findOne({
      where: { id: variantId, productId },
    });

    if (!variant) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Invalid product-variant combination."
      );
    }

    // 5.3 Resolve Best Warehouse (New Selection)
    const inventory = await inventories.findOne({
      where: {
        variantId,
        warehouseId: { [Op.in]: context.warehouseIds },
        availableStock: { [Op.gt]: 0 },
      },
      order: [["availableStock", "DESC"]],
    });

    if (!inventory) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Product is out of stock in your area."
      );
    }

    // 5.4 Create New Cart Item (With Concurrency Handling)
    try {
      const result = await cart.create({
        userId,
        productId,
        variantId,
        warehouseId: inventory.warehouseId,
        quantity: 1,
        status: "active",
      });

      return successResponse(
        statusCode.SUCCESS.CREATED,
        "Item added to cart",
        result
      );
    } catch (createErr) {
      // 5.5 Handle Race Condition (Duplicate Entry)
      if (createErr.name === "SequelizeUniqueConstraintError") {
        const retryItem = await cart.findOne({
          where: {
            userId,
            productId,
            variantId,
            status: "active",
          },
        });

        if (retryItem) {
          await retryItem.increment("quantity", { by: 1 });
          return successResponse(
            statusCode.SUCCESS.OK,
            "Cart updated: Quantity increased.",
            retryItem
          );
        }
      }
      // If not unique error, rethrow
      throw createErr;
    }

  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getCartItemsUser = async (params) => {
  try {
    const result = await cart.findAll({
      where: {
        userId: params?.userId,
        status: "active", // Filter ACTIVE items only
      },
      attributes: { exclude: ["warehouseId"] }, // Hide backend implementation detail
      include: [products, productVariants],
    });

    return successResponse(statusCode.SUCCESS.OK, "Success!", result);
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const removeCartItemUser = async (body) => {
  try {
    // strict removal
    const whereCondition = {
      userId: body?.userId,
      productId: body?.productId,
      status: "active", // Target ACTIVE items only
    };

    if (body.variantId) whereCondition.variantId = body.variantId;
    // WarehouseId might not be passed by FE if hidden, so rely on Product+Variant+Active scope
    if (body.warehouseId) whereCondition.warehouseId = body.warehouseId;

    const findCartItem = await cart.findOne({
      where: whereCondition,
    });

    if (findCartItem) {
      if (findCartItem.quantity > 1) {
        await findCartItem.decrement("quantity", { by: 1 });
        return successResponse(
          statusCode.SUCCESS.OK,
          "Cart item quantity decreased."
        );
      } else {
        await findCartItem.destroy();
        return successResponse(
          statusCode.SUCCESS.OK,
          "Cart Item removed successfully!"
        );
      }
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Cart item not found!"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const cartSyncUser = async (body) => {
  try {
    // Guard: Disable sync for Quick Commerce for now to prevent corruption
    return rejectResponse(
      statusCode.CLIENT_ERROR.FORBIDDEN,
      "Cart Sync is disabled for Quick Commerce flows. Please add items manually."
    );
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

module.exports = {
  addToCartUser,
  getCartItemsUser,
  removeCartItemUser,
  cartSyncUser,
};
