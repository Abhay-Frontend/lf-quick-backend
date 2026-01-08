const { statusCode } = require("../utils/statusCode");
const { successResponse, rejectResponse } = require("../utils/response");
const warehouse = require("../models/warehouseModel");
const { fn, col, where } = require("sequelize");
const vendors = require("../models/vendorsModel");
const brands = require("../models/brandsModel");
const {
  authenticateShiprocket,
  fetchAllPickupLocations,
} = require("../utils/shipRocketAPIs");

const addWarehouseUser = async (payload) => {
  try {
    const isWarehouseExist = await warehouse.findOne({
      where: where(fn("LOWER", col("name")), payload?.name?.toLowerCase()),
    });

    if (isWarehouseExist) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.CONFLICT,
        "Warehouse already exist with the same name!"
      );
    } else {
      const data = {
        name: payload?.warehouseName,
        address: payload?.address,
        city: payload?.city,
        state: payload?.state,
        postalCode: payload?.postalCode,
        capacity: payload?.capacity,
        contactNo: payload?.contactNo,
        country: payload?.country,

        // Quick Commerce
        type: payload?.type || "standard",
        isQuickEnabled: payload?.isQuickEnabled || false,
        latitude: payload?.latitude,
        longitude: payload?.longitude,
        startTime: payload?.startTime,
        endTime: payload?.endTime,
        deliveryRadius: payload?.deliveryRadius || 50,
      };
      const result = await warehouse.create(data);
      if (result) {
        return successResponse(statusCode.SUCCESS.CREATED, "Warehouse added!");
      }
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getWarehousesUser = async (vendorID) => {
  try {
    const includeClause = [];

    if (vendorID) {
      includeClause.push({
        model: brands,
        required: true,
        include: [
          {
            model: vendors,
            where: { id: vendorID },
            attributes: [],
            through: { attributes: [] },
            required: true,
          },
        ],
        attributes: [],
        through: { attributes: [] },
      });
    }

    const result = await warehouse.findAll({
      include: includeClause,
    });
    return successResponse(statusCode.SUCCESS.OK, "Success!", result);
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const updateWarehouseUser = async (params, payload) => {
  try {
    const isWarehouseExist = await warehouse.findOne({
      where: {
        id: params?.warehouseId,
      },
    });
    if (isWarehouseExist) {
      const data = {
        name: payload?.warehouseName,
        address: payload?.address,
        city: payload?.city,
        state: payload?.state,
        postalCode: payload?.postalCode,
        capacity: payload?.capacity,
        contactNo: payload?.contactNo,
        country: payload?.country,
        updatedAt: new Date(),

        // Quick Commerce
        type: payload?.type,
        isQuickEnabled: payload?.isQuickEnabled,
        latitude: payload?.latitude,
        longitude: payload?.longitude,
        startTime: payload?.startTime,
        endTime: payload?.endTime,
        deliveryRadius: payload?.deliveryRadius,
      };
      const result = await isWarehouseExist.update(data);
      if (result) {
        return successResponse(
          statusCode.SUCCESS.OK,
          "Warehouse updated successfully!"
        );
      }
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Warehouse not found!"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const deleteWarehouseUser = async (params) => {
  try {
    const isWarehouseExist = await warehouse.findOne({
      where: {
        id: params?.warehouseId,
      },
    });
    if (isWarehouseExist) {
      const result = await isWarehouseExist.destroy();
      if (result) {
        return successResponse(
          statusCode.SUCCESS.OK,
          "Warehouse deleted successfully!"
        );
      }
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Warehouse not found!"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const syncWarehousesUser = async (params) => {
  try {
    const loginRes = await authenticateShiprocket();
    if (loginRes) {
      const shiprocketToken = loginRes.token;
      const locations = await fetchAllPickupLocations(shiprocketToken);

      if (!locations?.data?.shipping_address?.length) {
        return rejectResponse(
          statusCode.CLIENT_ERROR.NOT_FOUND,
          "No pickup locations found from Shiprocket"
        );
      }

      // Loop through and create warehouses sequentially
      for (const item of locations.data.shipping_address) {
        const payload = {
          shiprocketWhId: item?.id,
          name: item?.pickup_location,
          address: item?.address,
          city: item?.city,
          state: item?.state,
          postalCode: item?.pin_code,
          country: item?.country,
          contactNo: item?.phone,
        };

        await warehouse.upsert(payload);
      }
      return successResponse(
        statusCode.SUCCESS.CREATED,
        "Warehouses synced successfully!"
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
  addWarehouseUser,
  getWarehousesUser,
  updateWarehouseUser,
  deleteWarehouseUser,
  syncWarehousesUser,
};
