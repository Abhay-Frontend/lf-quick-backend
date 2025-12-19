const brands = require("../models/brandsModel");
const category = require("../models/categoryModel");
const products = require("../models/productsModel");
const { successResponse, rejectResponse } = require("../utils/response");
const { uploadToS3 } = require("../utils/s3Uploader");
const { statusCode } = require("../utils/statusCode");

const getCategoriesUser = async (query) => {
  try {
    const gender = Number(query.gender);
    const catType = query.type;
    const status = query.status;

    const whereClause = {};

    if (!isNaN(gender)) {
      whereClause.parentId = gender;
    }

    if (catType) {
      whereClause.type = catType;
    }
    if (status) {
      whereClause.isActive = status === "true";
    }

    const result = await category.findAll({
      where: whereClause,
      include: [
        {
          model: category,
          as: "parentCategory",
          attributes: ["id", "name"],
        },
      ],
    });

    return successResponse(statusCode.SUCCESS.OK, "Success!", result);
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getCategoryByIdUser = async (params) => {
  try {
    const result = await category.findOne({
      where: {
        id: params?.categoryId,
      },
    });

    return successResponse(statusCode.SUCCESS.OK, "Success!", result);
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const addCategoryUser = async (payload, reqFiles) => {
  try {
    const data = {
      name: payload?.name,
      slug: payload?.slug,
      parentId: payload?.parentId,
      type: payload?.type,
    };
    const uploadedFiles = {};

    for (const [fieldName, files] of Object.entries(reqFiles)) {
      const file = files[0];
      const url = await uploadToS3(
        file.buffer,
        file.originalname,
        file.mimetype,
        "category-assets"
      );
      uploadedFiles[fieldName] = url;
    }
    data.image = uploadedFiles?.image;
    data.banner = uploadedFiles?.banner;
    const result = await category.create(data);

    if (result) return successResponse(statusCode.SUCCESS.CREATED, "Success!");
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const updateCategoryUser = async (params, payload, reqFiles) => {
  try {
    const isCategoryExist = await category.findOne({
      where: {
        id: params?.categoryId,
      },
    });
    if (
      isCategoryExist &&
      params?.categoryId !== "1" &&
      params?.categoryId !== "2" &&
      params?.categoryId !== "3"
    ) {
      const data = {
        name: payload?.name,
        slug: payload?.slug,
        parentId: payload?.parentId,
        type: payload?.type,
      };
      const uploadedFiles = {};

      for (const [fieldName, files] of Object.entries(reqFiles)) {
        const file = files[0];
        const url = await uploadToS3(
          file.buffer,
          file.originalname,
          file.mimetype,
          "category-assets"
        );
        uploadedFiles[fieldName] = url;
      }
      data.image = uploadedFiles?.image;
      data.banner = uploadedFiles?.banner;
      const result = await isCategoryExist.update(data);

      if (result)
        return successResponse(
          statusCode.SUCCESS.OK,
          "Category updated successfully!"
        );
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Category not found!"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const deleteCategoryUser = async (params) => {
  try {
    const isCategoryExist = await category.findOne({
      where: {
        id: params?.categoryId,
      },
    });
    if (
      isCategoryExist &&
      params?.categoryId !== "1" &&
      params?.categoryId !== "2" &&
      params?.categoryId !== "3"
    ) {
      const result = await isCategoryExist.destroy();
      if (result) {
        return successResponse(
          statusCode.SUCCESS.OK,
          "Category deleted successfully!"
        );
      }
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Category not found!"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getCategoryHierarchyUser = async () => {
  try {
    // fetch all categories
    const allCategories = await category.findAll({
      raw: true,
      order: [["id", "ASC"]],
    });

    // build a lookup map for quick reference
    const categoryMap = {};
    allCategories.forEach((cat) => {
      categoryMap[cat.id] = { ...cat, children: [] };
    });

    // build the tree hierarchy
    const hierarchy = [];
    allCategories.forEach((cat) => {
      if (cat.parentId) {
        // attach to its parent
        if (categoryMap[cat.parentId]) {
          categoryMap[cat.parentId].children.push(categoryMap[cat.id]);
        }
      } else {
        // top-level category (super)
        hierarchy.push(categoryMap[cat.id]);
      }
    });

    return successResponse(statusCode.SUCCESS.OK, "Success!", hierarchy);
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const subCategoryProductsUser = async (query) => {
  try {
    const { catId } = query;
    if (!catId) throw new Error("catId is required");

    // Fetch all categories
    const allCategories = await category.findAll({ raw: true });

    // Build map
    const categoryMap = {};
    allCategories.forEach((cat) => {
      categoryMap[cat.id] = { ...cat, children: [], products: [] };
    });

    // Build hierarchy
    allCategories.forEach((cat) => {
      if (cat.parentId && categoryMap[cat.parentId]) {
        categoryMap[cat.parentId].children.push(categoryMap[cat.id]);
      }
    });

    // Get all subcategory IDs recursively
    const getAllSubCategoryIds = (parentId) => {
      let ids = [parentId];
      const node = categoryMap[parentId];
      if (!node) return ids;
      for (const child of node.children) {
        ids = ids.concat(getAllSubCategoryIds(child.id));
      }
      return ids;
    };

    const allCatIds = getAllSubCategoryIds(Number(catId));

    // Fetch all products with JOIN on brand
    const allProducts = await products.findAll({
      where: {
        catId: allCatIds,
        status: true,
      },
      include: [
        {
          model: brands,
          attributes: ["name"],
          required: false,
        },
      ],
      raw: true,
      nest: true,
    });

    // Attach products to the correct category node
    allProducts.forEach((product) => {
      if (product.subCatId && categoryMap[product.subCatId]) {
        categoryMap[product.subCatId].products.push(product);
      } else if (categoryMap[product.catId]) {
        categoryMap[product.catId].products.push(product);
      }
    });

    // Return only selected category's tree (with nested products)
    return successResponse(
      statusCode.SUCCESS.OK,
      "Success!",
      categoryMap[catId]
    );
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const updateCategoryStatusUser = async (body) => {
  try {
    const categoryIds = body?.category;
    const isActive = body?.isActive;

    if (!Array.isArray(categoryIds) || categoryIds.length === 0) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Categories array is required!"
      );
    }

    await category.update(
      {
        isActive,
        updatedAt: new Date(),
      },
      {
        where: { id: categoryIds },
      }
    );

    return successResponse(
      statusCode.SUCCESS.OK,
      "Categories updated successfully!"
    );
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

module.exports = {
  getCategoriesUser,
  getCategoryByIdUser,
  addCategoryUser,
  updateCategoryUser,
  deleteCategoryUser,
  getCategoryHierarchyUser,
  subCategoryProductsUser,
  updateCategoryStatusUser,
};
