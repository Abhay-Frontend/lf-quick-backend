const { successResponse, rejectResponse } = require("../utils/response");
const { statusCode } = require("../utils/statusCode");
const products = require("../models/productsModel");
const brands = require("../models/brandsModel");
const category = require("../models/categoryModel");
const { responseMessages } = require("../utils/dataUtils");
const banners = require("../models/bannerModel");
const productVariants = require("../models/productVariantModel");
const { syncShopifyProducts } = require("../shopify/shopifyDBSync");
const { uploadToS3 } = require("../utils/s3Uploader");
const productSizeCharts = require("../models/productSizeChartsModel");
const shopifyAccounts = require("../models/shopifyAccountsModel");
const productCollection = require("../models/productCollectionModel");
const { Op, Sequelize } = require("sequelize");
const { sequelize } = require("../db/dbConfig");
const banner_products = require("../models/bannerProducts");
const inventories = require("../models/inventoriesModel");
const vendors = require("../models/vendorsModel");
const returnPolicies = require("../models/returnPolicyModel");
const ProductCollectionMap = require("../models/productCollectionMapModel");

// products
const getProductsUser = async (query) => {
  try {
    const genderParam = Number(query.gender);
    const catId = Number(query.catId);
    const subCatId = Number(query.subCatId);
    const status = Number(query?.status);

    // Pagination inputs
    const hasPagination = query.page !== undefined;
    let limit, offset, page;
    if (hasPagination) {
      page = Number(query.page) || 1;
      limit = 20;
      offset = (page - 1) * limit;
    }

    const whereClause = {
      ...(query?.status && { status: status === 1 ? true : false }),
    };

    if (genderParam) {
      whereClause.superCatId = genderParam;
    }
    if (catId) {
      whereClause.catId = catId;
    }
    if (subCatId) {
      whereClause.subCatId = subCatId;
    }

    const includeClause = [];

    if (query?.of) {
      includeClause.push({
        model: brands,
        required: true,
        include: [
          {
            model: vendors,
            where: { id: query?.of },
            attributes: [],
            through: { attributes: [] },
            required: true,
          },
        ],
        attributes: [],
      });
    } else {
      includeClause.push({
        model: brands,
        attributes: ["name"],
      });
    }

    includeClause.push({
      model: productVariants,
      as: "variants",
      attributes: ["id", "selectedOptions"],
      include: [
        {
          model: inventories,
          attributes: ["availableStock", "reservedStock"],
        },
      ],
    });

    const result = await products.findAndCountAll({
      where: whereClause,
      include: includeClause,
      order: [["id", "DESC"]],
      ...(hasPagination && { limit, offset }),
    });

    return successResponse(statusCode.SUCCESS.OK, "Success!", {
      currentPage: page,
      perPage: limit,
      totalProducts: result.count,
      totalPages: Math.ceil(result.count / limit),
      products: result.rows,
    });
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getProductByIdUser = async (params) => {
  try {
    const product = await products.findOne({
      where: {
        id: params?.productId,
      },
      include: [brands, category],
    });
    if (product) {
      const variants = await productVariants.findAll({
        where: { productId: product.id },
        include: inventories,
      });

      const returnPolicy = await returnPolicies.findOne({
        where: {
          brandId: product.brandId,
          isActive: true, // only active policies
        },
        attributes: ["id", "name", "description"],
      });

      const result = {
        ...product.toJSON(),
        variants,
        returnPolicy,
      };

      return successResponse(statusCode.SUCCESS.OK, "Success!", result);
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        responseMessages.PRODUCT_NOT_EXIST
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const updateProductUser = async (params, body, reqFiles) => {
  try {
    const isProductExist = await products.findOne({
      where: {
        id: params?.productId,
      },
    });
    if (isProductExist) {
      const data = {
        type: body?.type,
        title: body?.title,
        shortDescription: body?.shortDescription,
        description: body?.description,
        slug: body?.slug,
        tags: JSON.parse(body?.tags),

        superCatId: body?.superCatId,
        catId: body?.catId,
        subCatId: body?.subCatId,
        brandId: body?.brandId,

        isFeatured: body?.isFeatured,

        sku: body?.sku,
        lfSku: body?.lfSku,

        seoTitle: body?.seoTitle,
        seoDescription: body?.seoDescription,

        targetGenders: JSON.parse(body?.targetGenders),
        fabrics: JSON.parse(body?.fabrics),
        colorPatterns: JSON.parse(body?.colorPatterns),

        hasCOD: body?.hasCOD,
        hasExchange: body?.hasExchange,
        exchangeDays: body?.exchangeDays,
        manufacturingAmount: body?.manufacturingAmount,
        mrp: body?.mrp,
        msp: body?.msp,
        lfMsp: body?.lfMsp,
        netAmount: body?.netAmount,

        weight: body?.weight,
        length: body?.length,
        breadth: body?.breadth,
        height: body?.height,
        updatedAt: new Date(),
      };
      // Handle multiple image uploads
      if (reqFiles?.image && reqFiles.image.length > 0) {
        const urls = [];
        for (const image of reqFiles.image) {
          const url = await uploadToS3(
            image.buffer,
            image.originalname,
            image.mimetype,
            "product-assets"
          );
          urls.push(url);
        }

        data.imageUrls = urls;
      }
      const result = await isProductExist.update(data);

      if (body?.collectionIds) {
        const collectionIds = Array.isArray(body.collectionIds)
          ? body.collectionIds
          : JSON.parse(body.collectionIds);

        // Remove old mappings
        await ProductCollectionMap.destroy({
          where: { productId: result.id },
        });

        // Add new mappings
        if (collectionIds.length) {
          const mappings = collectionIds.map((collectionId) => ({
            productId: result.id,
            collectionId,
          }));

          await ProductCollectionMap.bulkCreate(mappings, {
            ignoreDuplicates: true,
          });
        }
      }

      if (body?.variants) {
        const variants = JSON.parse(body?.variants);
        if (variants.length) {
          let lowestPrice = Number.POSITIVE_INFINITY;
          for (const variantEdge of variants) {
            const price = parseFloat(variantEdge.price);

            if (price && price < lowestPrice) {
              lowestPrice = price;
            }

            const variantData = {
              productId: result.id,
              title: variantEdge.title,
              price: price,
              selectedOptions: variantEdge.selectedOptions,
            };
            const isVariantAdded = await productVariants.create(variantData);

            let inventoryData = {
              variantId: isVariantAdded.id,
              availableStock: variantEdge.inventoryQuantity,
              warehouseId: variantEdge.warehouseId,
              lastSyncedAt: new Date(),
            };

            await inventories.create(inventoryData);
          }

          if (lowestPrice !== Number.POSITIVE_INFINITY) {
            await result.update({ basePrice: lowestPrice });
          }
        }
      }
      return successResponse(statusCode.SUCCESS.OK, "Success!", result);
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        responseMessages.PRODUCT_NOT_EXIST
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const updateProductStatusUser = async (body) => {
  try {
    const productIds = body?.products;
    const status = body?.status;

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Products array is required!"
      );
    }

    await products.update(
      {
        status,
        updatedAt: new Date(),
      },
      {
        where: { id: productIds },
      }
    );

    return successResponse(
      statusCode.SUCCESS.OK,
      "Products updated successfully!"
    );
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const onboardProductUser = async (body, reqFiles) => {
  try {
    const data = {
      type: body?.type,
      title: body?.title,
      shortDescription: body?.shortDescription,
      description: body?.description,
      slug: body?.slug,
      tags: JSON.parse(body?.tags),

      superCatId: body?.superCatId,
      catId: body?.catId,
      subCatId: body?.subCatId,
      brandId: body?.brandId,

      isFeatured: body?.isFeatured,

      sku: body?.sku,
      lfSku: body?.lfSku,

      seoTitle: body?.seoTitle,
      seoDescription: body?.seoDescription,

      targetGenders: JSON.parse(body?.targetGenders),
      fabrics: JSON.parse(body?.fabrics),
      colorPatterns: JSON.parse(body?.colorPatterns),

      publishedAt: new Date().toISOString().split(".")[0] + "Z",
      addedFrom: "admin",
      hasCOD: body?.hasCOD,
      hasExchange: body?.hasExchange,
      exchangeDays: body?.exchangeDays,
      manufacturingAmount: body?.manufacturingAmount,
      mrp: body?.mrp,
      msp: body?.msp,
      lfMsp: body?.lfMsp,
      netAmount: body?.netAmount,

      weight: body?.weight,
      length: body?.length,
      breadth: body?.breadth,
      height: body?.height,
    };
    // Handle multiple image uploads
    if (reqFiles?.image && reqFiles.image.length > 0) {
      const urls = [];
      for (const image of reqFiles.image) {
        const url = await uploadToS3(
          image.buffer,
          image.originalname,
          image.mimetype,
          "product-assets"
        );
        urls.push(url);
      }

      data.imageUrls = urls;
    }
    const result = await products.create(data);
    if (result) {
      if (body?.collectionIds) {
        const collectionIds = Array.isArray(body.collectionIds)
          ? body.collectionIds
          : JSON.parse(body.collectionIds);

        if (collectionIds.length) {
          const mappings = collectionIds.map((collectionId) => ({
            productId: result.id,
            collectionId,
          }));

          await ProductCollectionMap.bulkCreate(mappings, {
            ignoreDuplicates: true, // safety for unique index
          });
        }
      }

      // ---------------------------------------
      // VARIANT IMAGE UPLOAD (variantImage_0…)
      // ---------------------------------------
      const variantImagesMap = {};

      // reqFiles may be object or array depending on multer config
      const allFiles = Array.isArray(reqFiles)
        ? reqFiles
        : Object.values(reqFiles).flat();

      for (const file of allFiles) {
        if (file.fieldname?.startsWith("variantImage_")) {
          const index = file.fieldname.split("_")[1]; // "0", "1", "2"

          const url = await uploadToS3(
            file.buffer,
            file.originalname,
            file.mimetype,
            "variant-assets"
          );

          if (!variantImagesMap[index]) variantImagesMap[index] = [];
          variantImagesMap[index].push(url);
        }
      }

      // --------------------------
      // HANDLE VARIANTS
      // --------------------------
      let lowestPrice = Number.POSITIVE_INFINITY;
      const variants = JSON.parse(body?.variants);

      for (let i = 0; i < variants.length; i++) {
        const variantEdge = variants[i];
        const price = parseFloat(variantEdge.price);

        if (price && price < lowestPrice) lowestPrice = price;

        const variantData = {
          title: variantEdge.title.toUpperCase(),
          price: price,
          selectedOptions: variantEdge.selectedOptions,
          productId: result.id,

          // only 1 image per variant
          imageSrc: variantImagesMap[i]?.[0] || null,
        };

        const isVariantAdded = await productVariants.create(variantData);

        await inventories.create({
          variantId: isVariantAdded.id,
          availableStock: variantEdge.inventoryQuantity,
          warehouseId: variantEdge.warehouseId,
          lastSyncedAt: new Date(),
        });
      }

      if (lowestPrice !== Number.POSITIVE_INFINITY) {
        await result.update({ basePrice: lowestPrice });
      }
    }

    return successResponse(
      statusCode.SUCCESS.CREATED,
      "Product added successfully!"
    );
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const updateProductVariantUser = async (params, body, reqFile) => {
  try {
    const isVariantExist = await productVariants.findOne({
      where: {
        id: params?.variantId,
      },
    });
    if (isVariantExist) {
      let imageSrc = isVariantExist.imageSrc;

      if (reqFile) {
        imageSrc = await uploadToS3(
          reqFile.buffer,
          reqFile.originalname,
          reqFile.mimetype,
          "variant-assets"
        );
      }

      const data = {
        title: body?.title,
        price: body?.price,
        selectedOptions: body?.selectedOptions,
        imageSrc,
        updatedAt: new Date(),
      };
      const result = await isVariantExist.update(data);
      if (result) {
        const findInventory = await inventories.findOne({
          where: {
            variantId: params?.variantId,
          },
        });
        if (findInventory) {
          let inventoryData = {
            variantId: params?.variantId,
            availableStock: body.inventoryQuantity,
            reservedStock: body.reservedStock,
            warehouseId: body.warehouseId,
            lastSyncedAt: new Date(),
          };
          await findInventory.update(inventoryData);
        }

        return successResponse(
          statusCode.SUCCESS.OK,
          "Product variant updated successfully!"
        );
      }
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Product variant doesn't exist!"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const deleteProductVariantUser = async (params) => {
  try {
    const isVariantExist = await productVariants.findOne({
      where: {
        id: params?.variantId,
      },
    });
    if (isVariantExist) {
      const inventory = await inventories.findOne({
        where: { variantId: params?.variantId },
      });

      if (inventory) {
        await inventories.destroy();
      }

      await productVariants.destroy();

      return successResponse(
        statusCode.SUCCESS.OK,
        "Product variant and inventory deleted successfully!"
      );
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        responseMessages.PRODUCT_NOT_EXIST
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const deleteProductUser = async (productIds) => {
  try {
    if (!Array.isArray(productIds) || productIds.length === 0) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Product IDs array is required"
      );
    }

    const t = await sequelize.transaction();

    try {
      // get all variants of products
      const variants = await productVariants.findAll({
        where: { productId: productIds },
        attributes: ["id"],
        transaction: t,
      });

      const variantIds = variants.map((v) => v.id);

      if (variantIds.length > 0) {
        // delete all inventories of these variants
        await inventories.destroy({
          where: { variantId: variantIds },
          transaction: t,
        });

        // delete the variants
        await productVariants.destroy({
          where: { id: variantIds },
          transaction: t,
        });
      }

      // delete the products
      const deletedProducts = await products.destroy({
        where: { id: productIds },
        transaction: t,
      });

      // commit
      await t.commit();

      return successResponse(
        statusCode.SUCCESS.OK,
        `${deletedProducts} product(s) deleted successfully!`
      );
    } catch (err) {
      await t.rollback();
      throw err;
    }
  } catch (error) {
    return rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER,
      error.message
    );
  }
};

// banner
const getBannersUser = async (query) => {
  try {
    const categoryId = Number(query.gender);
    const whereClause = {};

    if (!isNaN(categoryId)) {
      whereClause.categoryId = categoryId;
    }
    const result = await banners.findAll({
      where: whereClause,
      include: [
        {
          model: brands,
          attributes: ["id", "name"],
        },
        {
          model: category,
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

const getBannerByIdUser = async (params) => {
  try {
    const result = await banners.findOne({
      where: { id: params?.bannerId },
      include: [
        {
          model: category,
          attributes: ["id", "name"],
        },
        {
          model: brands,
          attributes: ["id", "name"],
        },
        {
          model: products,
          through: { attributes: [] },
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

const addBannerUser = async (payload, reqFiles) => {
  try {
    const { title, categoryId, brandId, productIds } = payload;
    if (categoryId > 3 || categoryId < 1) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.CONFLICT,
        "Category can be either men, women or accessories"
      );
    } else {
      const data = {
        title,
        categoryId,
        brandId,
      };
      if (Object.keys(reqFiles).length) {
        const image = reqFiles?.image[0];
        if (image) {
          const url = await uploadToS3(
            image.buffer,
            image.originalname,
            image.mimetype,
            "banner-assets"
          );
          data.image = url;
        }
      }
      const result = await banners.create(data);
      const parseIDs = JSON.parse(productIds);
      if (parseIDs && parseIDs.length > 0) {
        const bannerProductData = parseIDs.map((pid, index) => ({
          bannerId: result.id,
          productId: pid,
          sortOrder: index + 1,
        }));

        await banner_products.bulkCreate(bannerProductData);
      }
      return successResponse(statusCode.SUCCESS.CREATED, "Success!", result);
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const updateBannerUser = async (params, payload, reqFiles) => {
  try {
    const isBannerExist = await banners.findOne({
      where: {
        id: params.bannerId,
      },
    });
    if (isBannerExist) {
      const { title, categoryId, brandId, productIds } = payload;
      if (categoryId > 3 || categoryId < 1) {
        return rejectResponse(
          statusCode.CLIENT_ERROR.CONFLICT,
          "Category can be either men, women or accessories"
        );
      } else {
        const data = {
          title,
          categoryId,
          brandId,
        };
        if (Object.keys(reqFiles).length) {
          const image = reqFiles?.image[0];
          if (image) {
            const url = await uploadToS3(
              image.buffer,
              image.originalname,
              image.mimetype,
              "banner-assets"
            );
            data.image = url;
          }
        }

        const result = await isBannerExist.update(data);

        await banner_products.destroy({
          where: { bannerId: params.bannerId },
        });
        const parseIDs = JSON.parse(productIds);
        if (parseIDs && parseIDs.length > 0) {
          const bannerProductData = parseIDs.map((pid, index) => ({
            bannerId: params.bannerId,
            productId: pid,
            sortOrder: index + 1,
          }));

          await banner_products.bulkCreate(bannerProductData);
        }
        return successResponse(statusCode.SUCCESS.OK, "Success!", result);
      }
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        responseMessages.BANNER_NOT_EXIST
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const deleteBannerUser = async (params) => {
  try {
    const isBannerExist = await banners.findOne({
      where: {
        id: params.bannerId,
      },
    });
    if (isBannerExist) {
      const result = await isBannerExist.destroy();
      if (result) return successResponse(statusCode.SUCCESS.OK, "Success!");
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        responseMessages.BANNER_NOT_EXIST
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const syncProductsUser = async (query) => {
  try {
    const vendorId = query?.vendorId;
    if (vendorId) {
      const getShopifyCred = await shopifyAccounts.findOne({
        where: {
          vendorId,
        },
      });
      if (getShopifyCred) {
        const SHOPIFY_API_URL = getShopifyCred?.apiURL;
        const ACCESS_TOKEN = getShopifyCred?.accessToken;

        const result = await syncShopifyProducts(
          SHOPIFY_API_URL,
          ACCESS_TOKEN,
          vendorId
        );

        return successResponse(result?.status, result?.message);
      } else {
        return rejectResponse(
          statusCode.CLIENT_ERROR.NOT_FOUND,
          "No shopify account linked with the vendor"
        );
      }
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Please provide vendor ID"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getSizeChartsUser = async (vendorID) => {
  try {
    const includeClause = [
      {
        model: brands,
        attributes: ["id", "name"],
      },
      {
        model: category,
        as: "superCategory",
        attributes: ["id", "name"],
      },
      {
        model: category,
        as: "category",
        attributes: ["id", "name"],
      },
      {
        model: category,
        as: "subCategory",
        attributes: ["id", "name"],
      },
    ];

    if (vendorID) {
      includeClause.push({
        model: brands,
        required: true,
        attributes: ["id", "name"],
        include: [
          {
            model: vendors,
            where: { id: vendorID },
            attributes: [],
            through: { attributes: [] },
            required: true,
          },
        ],
      });
    }

    const result = await productSizeCharts.findAll({
      include: includeClause,
      order: [["id", "DESC"]],
    });

    return successResponse(statusCode.SUCCESS.OK, "Success!", result);
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const fetchSizeChartUser = async (query) => {
  try {
    const result = await productSizeCharts.findOne({
      where: {
        brandId: query?.brandId,
        superCatId: query?.superCatId,
        catId: query?.catId,
        subCatId: query?.subCatId,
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

const addSizeChartUser = async (payload, reqFiles) => {
  try {
    const isSizeChartExist = await productSizeCharts.findOne({
      where: {
        title: payload?.title,
      },
    });
    if (isSizeChartExist) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.CONFLICT,
        "Size chart already exist with same title"
      );
    } else {
      const data = {
        title: payload?.title,
        brandId: payload?.brandId,
        superCatId: payload?.superCatId,
        catId: payload?.catId,
        subCatId: payload?.subCatId,
        clothingType: payload?.clothingType,
        sizeChartData: payload?.sizeChartData,
      };
      if (Object.keys(reqFiles).length) {
        const image = reqFiles?.sizeGuideImage[0];
        if (image) {
          const url = await uploadToS3(
            image.buffer,
            image.originalname,
            image.mimetype,
            "size-chart-assets"
          );
          data.sizeGuideImage = url;
        }
      }
      const result = await productSizeCharts.create(data);
      if (result) {
        return successResponse(statusCode.SUCCESS.OK, "Success!", result);
      }
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const updateSizeChartUser = async (params, payload, reqFiles) => {
  try {
    const isSizeChartExist = await productSizeCharts.findOne({
      where: {
        id: params?.sizeChartId,
      },
    });
    if (!isSizeChartExist) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Size chart doesn't exist"
      );
    } else {
      if (payload?.title && payload?.title !== isSizeChartExist.title) {
        const isTitleTaken = await productSizeCharts.findOne({
          where: { title: payload.title },
        });
        if (isTitleTaken) {
          return rejectResponse(
            statusCode.CLIENT_ERROR.CONFLICT,
            "Title already in use"
          );
        }
      }
      const data = {
        title: payload?.title,
        brandId: payload?.brandId,
        superCatId: payload?.superCatId,
        catId: payload?.catId,
        subCatId: payload?.subCatId,
        clothingType: payload?.clothingType,
        sizeChartData: payload?.sizeChartData,
      };
      if (Object.keys(reqFiles).length) {
        const image = reqFiles?.sizeGuideImage[0];
        if (image) {
          const url = await uploadToS3(
            image.buffer,
            image.originalname,
            image.mimetype,
            "size-chart-assets"
          );
          data.sizeGuideImage = url;
        }
      }
      const result = await isSizeChartExist.update(data);
      if (result) {
        return successResponse(statusCode.SUCCESS.OK, "Success!", result);
      }
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const deleteSizeChartUser = async (params) => {
  try {
    const isSizeChartExist = await productSizeCharts.findOne({
      where: {
        id: params?.sizeChartId,
      },
    });
    if (isSizeChartExist) {
      const result = await isSizeChartExist.destroy();
      if (result) return successResponse(statusCode.SUCCESS.OK, "Success!");
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Size chart doesn't exist"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getSizeChartByIdUser = async (params) => {
  try {
    const result = await productSizeCharts.findOne({
      where: {
        id: params?.sizeChartId,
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

const getProductCollectionsUser = async (query) => {
  try {
    const whereClause = {};

    if (query?.of) {
      whereClause.vendorId = query?.of;
    }
    const result = await productCollection.findAll({
      where: whereClause,
    });
    return successResponse(statusCode.SUCCESS.OK, "Success!", result);
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const addProductCollectionUser = async (payload, vendorID) => {
  try {
    const isCollectionExist = await productCollection.findOne({
      where: {
        name: payload?.name,
      },
    });
    if (isCollectionExist) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.CONFLICT,
        "Product collection already exist with same name"
      );
    } else {
      const data = {
        name: payload?.name,
        desc: payload?.desc,
        vendorId: vendorID,
      };
      const result = await productCollection.create(data);
      if (result) {
        return successResponse(statusCode.SUCCESS.OK, "Success!", result);
      }
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const updateProductCollectionUser = async (params, payload) => {
  try {
    const isCollectionExist = await productCollection.findOne({
      where: {
        id: params?.collectionId,
      },
    });
    if (!isCollectionExist) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Product collection doesn't exist"
      );
    } else {
      if (payload?.name && payload?.name !== isCollectionExist.title) {
        const isNameTaken = await productCollection.findOne({
          where: {
            name: payload.name,
            id: { [Op.ne]: params?.collectionId },
          },
        });
        if (isNameTaken) {
          return rejectResponse(
            statusCode.CLIENT_ERROR.CONFLICT,
            "Collection name already in use!"
          );
        }
      }
      const data = {
        name: payload?.name,
        desc: payload?.desc,
        updatedAt: new Date(),
      };

      const result = await isCollectionExist.update(data);
      if (result) {
        return successResponse(statusCode.SUCCESS.OK, "Success!", result);
      }
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const deleteProductCollectionUser = async (params) => {
  try {
    const isCollectionExist = await productCollection.findOne({
      where: {
        id: params?.collectionId,
      },
    });
    if (isCollectionExist) {
      const result = await isCollectionExist.destroy();
      if (result)
        return successResponse(
          statusCode.SUCCESS.OK,
          "Collection deleted successfully!"
        );
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Product collection doesn't exist!"
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getCollectionWithProductsUser = async (query) => {
  try {
    const genderParam = Number(query.gender);
    const limitProducts = query?.limit === "true";

    const productWhere = { status: true };
    if (genderParam) productWhere.superCatId = genderParam;

    const collections = await productCollection.findAll({
      attributes: ["id", "name", "desc", "vendorId"],
    });

    const result = await Promise.all(
      collections.map(async (collection) => {
        const productQuery = {
          where: productWhere,
          include: [
            {
              model: productCollection,
              as: "collections",
              where: { id: collection.id },
              through: { attributes: [] },
            },
            { model: brands },

            /* ---------- VARIANTS + INVENTORY ---------- */
            {
              model: productVariants,
              as: "variants",
              attributes: ["id", "selectedOptions", "price"],
              include: [
                {
                  model: inventories,
                  attributes: ["availableStock", "reservedStock"],
                },
              ],
            },
          ],
          order: [["createdAt", "DESC"]],
        };

        if (limitProducts) {
          productQuery.limit = 12;
        }

        const productsList = await products.findAll(productQuery);

        return {
          ...collection.toJSON(),
          products: productsList,
        };
      })
    );

    return successResponse(statusCode.SUCCESS.OK, "Success!", result);
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err.message
    );
  }
};

const productSearchUser = async (query) => {
  try {
    const search = query?.key;
    if (!search || search.trim() === "") {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Search term is required!"
      );
    }
    const result = await products.findAll({
      where: {
        [Op.or]: [
          { title: { [Op.iLike]: `%${search}%` } }, // case-insensitive
          // { description: { [Op.iLike]: `%${search}%` } },
          // { sku: { [Op.iLike]: `%${search}%` } },
          { tags: { [Op.contains]: [search] } },
        ],
        status: true,
      },
      order: [["createdAt", "DESC"]],
    });
    return successResponse(
      statusCode.SUCCESS.OK,
      "Products fetched successfully!",
      result
    );
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const productSuggestionUser = async (query) => {
  try {
    const search = query?.key;

    if (!search || search.trim() === "") {
      return rejectResponse(
        res,
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Search term is required!"
      );
    }

    const result = await products.findAll({
      attributes: [
        //  title + tags
        "title",
        "tags",
      ],
      where: {
        status: true,
        [Op.or]: [
          { title: { [Op.iLike]: `%${search}%` } },
          sequelize.where(
            sequelize.literal(
              `EXISTS (SELECT 1 FROM unnest("products"."tags") AS tag WHERE tag ILIKE '%${search}%')`
            ),
            true
          ),
        ],
      },
      limit: 10,
    });

    // Extract keywords from results
    let suggestions = [];

    result.forEach((item) => {
      if (
        item.title &&
        item.title.toLowerCase().includes(search.toLowerCase())
      ) {
        suggestions.push(item.title);
      }
      if (item.tags && item.tags.length > 0) {
        item.tags.forEach((tag) => {
          if (tag.toLowerCase().includes(search.toLowerCase())) {
            suggestions.push(tag);
          }
        });
      }
    });

    // Deduplicate
    suggestions = [...new Set(suggestions)];

    return successResponse(
      statusCode.SUCCESS.OK,
      "Suggestions fetched successfully!",
      suggestions
    );
  } catch (error) {
    return rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      "Something went wrong!"
    );
  }
};

const getBrandProductsUser = async (payload) => {
  try {
    const result = await products.findAll({
      where: {
        brandId: payload?.brandId,
      },
      attributes: ["id", "title"],
    });
    return successResponse(
      statusCode.SUCCESS.OK,
      "Data fetched successfully!",
      result
    );
  } catch (error) {
    return rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      "Something went wrong!"
    );
  }
};

const viewProductVariantsUser = async (payload) => {
  try {
    const result = await productVariants.findAll({
      where: {
        productId: payload?.productId,
      },
      attributes: ["id", "title", "price"],
      include: [
        {
          model: inventories,
          attributes: ["id", "availableStock", "reservedStock"],
        },
      ],
    });
    return successResponse(
      statusCode.SUCCESS.OK,
      "Product variants fetched successfully!",
      result
    );
  } catch (error) {
    return rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      "Something went wrong!"
    );
  }
};

const filterProductsUser = async (query) => {
  try {
    const {
      sort,
      brandIds,
      minPrice,
      maxPrice,
      superCatId,
      catId,
      subCatId,
      brandId,
      collectionID,
      key,
    } = query;

    const where = { status: true };

    if (superCatId) where.superCatId = superCatId;
    if (catId) where.catId = catId;
    if (subCatId) where.subCatId = subCatId;
    if (brandId) where.brandId = brandId;
    if (collectionID) where.collectionID = collectionID;

    if (key && key.trim() !== "") {
      where[Op.or] = [
        { title: { [Op.iLike]: `%${key}%` } },
        { tags: { [Op.contains]: [key] } },
      ];
    }

    if (brandIds) {
      const brandArray = Array.isArray(brandIds)
        ? brandIds
        : brandIds.split(",").filter((id) => id.trim() !== "");

      if (brandArray.length > 0) {
        where.brandId = { [Op.in]: brandArray };
      }
    }

    if (minPrice && maxPrice) {
      where.basePrice = { [Op.between]: [minPrice, maxPrice] };
    } else if (minPrice) {
      where.basePrice = { [Op.gte]: minPrice };
    } else if (maxPrice) {
      where.basePrice = { [Op.lte]: maxPrice };
    }

    let order = [["createdAt", "DESC"]];

    switch (sort) {
      case "price_asc":
        order = [[Sequelize.literal('"basePrice"'), "ASC"]];
        break;

      case "price_desc":
        order = [[Sequelize.literal('"basePrice"'), "DESC"]];
        break;

      case "rating":
        order = [[Sequelize.literal("rating"), "DESC"]];
        break;

      case "discount":
        order = [
          [Sequelize.literal('((mrp - "basePrice") / mrp) * 100'), "DESC"],
        ];
        break;

      case "whats_new":
        order = [["createdAt", "DESC"]];
        break;
    }

    const result = await products.findAll({
      where,
      order,
      include: [
        {
          model: brands,
          as: "brand",
          attributes: ["id", "name"],
        },
      ],
    });

    return successResponse(
      statusCode.SUCCESS.OK,
      "Products fetched successfully!",
      result
    );
  } catch (error) {
    return rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      "Something went wrong!"
    );
  }
};

module.exports = {
  getProductsUser,
  getProductByIdUser,
  updateProductUser,
  getBannersUser,
  getBannerByIdUser,
  addBannerUser,
  updateBannerUser,
  deleteBannerUser,
  syncProductsUser,
  getSizeChartsUser,
  addSizeChartUser,
  updateSizeChartUser,
  deleteSizeChartUser,
  getSizeChartByIdUser,
  updateProductStatusUser,
  deleteProductUser,
  onboardProductUser,
  updateProductVariantUser,
  deleteProductVariantUser,
  getProductCollectionsUser,
  addProductCollectionUser,
  updateProductCollectionUser,
  deleteProductCollectionUser,
  getCollectionWithProductsUser,
  productSearchUser,
  productSuggestionUser,
  getBrandProductsUser,
  viewProductVariantsUser,
  filterProductsUser,
  fetchSizeChartUser,
};
