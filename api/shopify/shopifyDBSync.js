const { callShopifyGraphQL } = require("./callShopifyGraphQL");
const products = require("../models/productsModel");
const productVariants = require("../models/productVariantModel");
const { statusCode } = require("../utils/statusCode");
const { rejectResponse, successResponse } = require("../utils/response");
const inventories = require("../models/inventoriesModel");

async function syncShopifyProducts(SHOPIFY_API_URL, ACCESS_TOKEN, vendorId) {
  try {
    const allProducts = await callShopifyGraphQL(SHOPIFY_API_URL, ACCESS_TOKEN);

    if (!Array.isArray(allProducts)) {
      return rejectResponse(statusCode.CLIENT_ERROR.CONFLICT, allProducts);
    }

    // Loop through every product node
    for (const node of allProducts) {
      let productRecord = await products.findOne({
        where: { shopifyProductId: node.id },
      });

      const genderLabels =
        node.metafield?.references?.edges?.map(
          (e) => e.node.fields.find((f) => f.key === "label")?.value
        ) || [];

      const colorOptions =
        node.options.find((opt) => opt.name === "Color")?.values || [];

      const fabricOptions =
        node.options.find((opt) => opt.name === "Fabric")?.values || [];

      const firstVariant = node.variants.edges[0]?.node;

      const baseProductPayload = {
        type: node.productType,
        title: node.title,
        description: node.description,
        tags: node.tags || [],
        publishedAt:
          node.publishedAt || new Date().toISOString().split(".")[0] + "Z",
        imageUrls: node.images?.edges?.map((img) => img.node.originalSrc) || [],

        shopifyProductId: node.id,
        shopifyHandle: node.handle,
        shopifyCreatedAt: node.createdAt,
        shopifyUpdatedAt: node.updatedAt,

        // Pricing
        mrp: firstVariant?.compareAtPrice,
        manufacturingAmount: firstVariant?.compareAtPrice,
        netAmount: firstVariant?.price,

        // SEO
        seoTitle: node.seo?.title || null,
        seoDescription: node.seo?.description || null,

        // Metafields
        targetGenders: genderLabels,
        fabrics: fabricOptions,
        colorPatterns: colorOptions,

        addedFrom: "shopify",
        vendorId
      };

      if (!productRecord) {
        productRecord = await products.create(baseProductPayload);
      } else {
        await productRecord.update(baseProductPayload);
      }

      // ---------------------------------
      // VARIANTS + INVENTORY
      // ---------------------------------
      let lowestPrice = Number.POSITIVE_INFINITY;

      for (const variantEdge of node.variants.edges) {
        const variant = variantEdge.node;
        const price = parseFloat(variant.price);

        if (!isNaN(price) && price < lowestPrice) {
          lowestPrice = price;
        }

        let existingVariant = await productVariants.findOne({
          where: { shopifyVariantId: variant.id },
        });

        const variantImage = variant.image || null;
        const variantPayload = {
          title: variant.title,
          price: price,
          selectedOptions: variant.selectedOptions,
          imageSrc: variantImage?.originalSrc || null,
          imageAlt: variantImage?.altText || null,
        };

        if (!existingVariant) {
          existingVariant = await productVariants.create({
            ...variantPayload,
            productId: productRecord.id,
            shopifyVariantId: variant.id,
          });
        } else {
          await existingVariant.update(variantPayload);
        }

        // --------------------
        // INVENTORY UPSERT
        // --------------------
        let existingInventory = await inventories.findOne({
          where: { variantId: existingVariant.id },
        });

        const inventoryPayload = {
          availableStock: variant.inventoryQuantity,
          lastSyncedAt: new Date(),
        };

        if (!existingInventory) {
          await inventories.create({
            variantId: existingVariant.id,
            ...inventoryPayload,
          });
        } else {
          await existingInventory.update(inventoryPayload);
        }
      }

      // ------------------------------
      // UPDATE LOWEST BASE PRICE
      // ------------------------------
      if (lowestPrice !== Number.POSITIVE_INFINITY) {
        await productRecord.update({ basePrice: lowestPrice });
      }
    }

    return successResponse(statusCode.SUCCESS.OK, "Product sync success!");
  } catch (error) {
    throw rejectResponse(
      statusCode.CLIENT_ERROR.CONFLICT,
      error.response?.data || error.message
    );
  }
}

module.exports = {
  syncShopifyProducts,
};
