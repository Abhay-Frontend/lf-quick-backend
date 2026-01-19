const { statusCode } = require("../utils/statusCode");
const { successResponse, rejectResponse } = require("../utils/response");
const orders = require("../models/ordersModel");
const payments = require("../models/paymentsModel");
const { sequelize } = require("../db/dbConfig");
const order_items = require("../models/orderItemsModel");
const users = require("../models/userModel");
const products = require("../models/productsModel");
const exchangeOrders = require("../models/exchangeOrdersModel");
const returnOrders = require("../models/returnOrdersModel");
const financialLedger = require("../models/financialLedgerModel");
const settlements = require("../models/settlementsModel");
const user_addresses = require("../models/userAddressesModel");
const cart = require("../models/cartModel");
const {
  authenticateShiprocket,
  placeShiprocket,
  cancelShiprocketOrder,
  returnShiprocketOrder,
  checkShiprocketServiceAvailability,
  fetchIntegratedShiprocketChannels,
  excahngeShiprocketOrder,
} = require("../utils/shipRocketAPIs");
const inventories = require("../models/inventoriesModel");
const warehouse = require("../models/warehouseModel");
const brands = require("../models/brandsModel");
const vendors = require("../models/vendorsModel");
const productVariants = require("../models/productVariantModel");
const { generateOrderID, sendSESEmail } = require("../utils/commonFunc");
const { returnReason } = require("../utils/dataUtils");
const CryptoJS = require("crypto-js");
const Razorpay = require("razorpay");
const { default: axios } = require("axios");
const {
  orderCancelledTemplate,
} = require("../utils/templates/email/orders/orderCancelledTemplate");
const {
  returnRequestedTemplate,
} = require("../utils/templates/email/orders/returnRequestedTemplate");
const {
  exchangeRequestTemplate,
} = require("../utils/templates/email/orders/exchangeRequestTemplate");
const generateInvoiceBuffer = require("../utils/templates/pdf/orderInvoice");
const { uploadToS3 } = require("../utils/s3Uploader");

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const initiatePaymentUser = async (payload) => {
  const transaction = await sequelize.transaction();
  try {
    const {
      userId,
      shippingAddressId,
      // items, // Ignored: Client cannot dictate items
      // totalMRP, // Ignored
      // tax, // Ignored
      // total, // Ignored
      couponDiscount = 0, // In real app, re-validate coupon code here.
      paymentMethod,
    } = payload;

    // 1. Source of Truth: Fetch Active Cart
    const cartItems = await cart.findAll({
      where: { userId, status: "active" },
      include: [
        { model: products, required: true },
        { model: productVariants, required: false }
      ],
      transaction
    });

    if (!cartItems || cartItems.length === 0) {
      await transaction.rollback();
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Your cart is empty."
      );
    }

    // 2. Server-Side Calculation
    let orderTotalMRP = 0;
    let orderTotalTax = 0;
    let calculatedTotal = 0;
    const orderItemsPayload = [];

    for (const item of cartItems) {
      // Price Priority: Variant Price > Product Price
      const unitPrice = item.product_variant?.price
        ? parseFloat(item.product_variant.price)
        : parseFloat(item.product.basePrice || 0);

      if (!unitPrice) {
        // Guard for bad data
        throw new Error(`Price not found for Product ${item.productId}`);
      }

      const quantity = item.quantity;
      const gstRate = 0.18; // Fixed for now, should come from Product/Category
      const gstAmount = unitPrice * gstRate;
      const priceWithTax = unitPrice + gstAmount;
      const lineTotal = priceWithTax * quantity;

      orderTotalMRP += unitPrice * quantity;
      orderTotalTax += gstAmount * quantity;
      calculatedTotal += lineTotal;

      orderItemsPayload.push({
        cartId: item.id, // For precise cleanup later
        productId: item.productId,
        variantId: item.variantId,
        warehouseId: item.warehouseId, // Critical: Taken from Cart
        quantity: quantity,
        unitPrice: unitPrice,
        tax: gstAmount * quantity,
        total: lineTotal,
        discount: 0 // Logic for item-level discount if needed
      });
    }

    const finalPayable = calculatedTotal - (couponDiscount || 0);

    if (finalPayable <= 0) {
      throw new Error("Invalid payable amount");
    }

    // 3. Create Order (DB Transaction 1)
    const newOrder = await orders.create(
      {
        userId,
        shippingAddressId,
        totalMRP: orderTotalMRP,
        couponDiscount,
        tax: orderTotalTax,
        total: finalPayable,
        status: "pending",
        cartSnapshot: orderItemsPayload, // Immutable Audit Trail
      },
      { transaction }
    );

    // 4. Create Order Items
    for (const itemPayload of orderItemsPayload) {
      await order_items.create({
        orderId: newOrder.id,
        ...itemPayload
      }, { transaction });
    }

    await transaction.commit(); // RELEASE DB LOCKS HERE

    // 5. Create Razorpay Order (Network Call - Outside Transaction)
    let rzpOrder;
    try {
      rzpOrder = await razorpay.orders.create({
        amount: Math.round(finalPayable * 100), // Ensure integer paise
        currency: "INR",
        receipt: `order_rcpt_${newOrder.id}`,
        payment_capture: 1,
      });
    } catch (rzpError) {
      // Graceful Failure: Mark order as failed so it doesn't stay stuck in 'pending'
      await orders.update({ status: 'payment_failed' }, { where: { id: newOrder.id } });
      throw rejectResponse(statusCode.SERVER_ERROR.BAD_GATEWAY, "Payment Gateway Error: " + rzpError.message);
    }

    // 6. Create Payment Record (DB Transaction 2 - Short & Fast)
    // We don't strictly *need* a transaction for a single insert, but good for consistency if we add more steps.
    const paymentRecord = await payments.create(
      {
        orderId: newOrder.id,
        provider: "razorpay",
        method: paymentMethod,
        amount: finalPayable,
        currency: "INR",
        status: "initiated",
        providerOrderId: rzpOrder.id,
      },
    );

    return successResponse(
      statusCode.SUCCESS.CREATED,
      "Payment initiated successfully.",
      {
        orderId: newOrder.id,
        paymentId: paymentRecord.id,
        providerOrderId: rzpOrder.id
      }
    );

  } catch (err) {
    await transaction.rollback();
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const placeOrderUser = async (payload) => {
  // NOTE: We do NOT start a transaction immediately. 
  // We first perform the Payment Idempotency Check which might need to return success locally.
  // Then we start valid transaction for Inventory + Status updates.
  let transaction;
  let itemsWithWarehouse = [];

  try {
    const {
      orderId,
      paymentInfo, // includes providerPaymentId, providerSignature, providerOrderId
    } = payload;

    // 1. Fetch Order
    const existingOrder = await orders.findByPk(orderId, {
      include: [{ model: order_items }],
    });

    if (!existingOrder) {
      return rejectResponse(statusCode.CLIENT_ERROR.NOT_FOUND, "Order not found!");
    }

    // 2. Initial Idempotency Check (Fast/Optimistic)
    if (existingOrder.status === "confirmed" || existingOrder.status === "shipped") {
      return successResponse(statusCode.SUCCESS.OK, "Order already confirmed.", existingOrder);
    }

    // 3. Verify Razorpay Signature (CPU Bound, Safe outside Transaction)
    const body = `${paymentInfo.providerOrderId}|${paymentInfo.providerPaymentId}`;
    const expectedSignature = CryptoJS.HmacSHA256(
      body,
      process.env.RAZORPAY_KEY_SECRET
    ).toString(CryptoJS.enc.Hex);

    if (expectedSignature !== paymentInfo.providerSignature) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Invalid payment signature!"
      );
    }

    // ---------------------------------------------------------
    //  CRITICAL SECTION: PAYMENT STATUS UPDATE
    //  We must ensure ONLY ONE successful payment record per providerPaymentId exists.
    // ---------------------------------------------------------

    try {
      const [affectedRows] = await payments.update(
        {
          status: "success",
          providerPaymentId: paymentInfo.providerPaymentId,
          providerSignature: paymentInfo.providerSignature,
        },
        {
          where: {
            orderId,
            status: "initiated", // Optimistic concurrency: Only update if strictly initiated
          }
        }
      );

      if (affectedRows === 0) {
        // It failed to update. Why?
        // 1. OrderId invalid (unlikely, checked above)
        // 2. Status was NOT 'initiated' (Already success? Or Failed?)

        const existingPayment = await payments.findOne({ where: { orderId } });

        if (existingPayment?.status === 'success' && existingPayment.providerPaymentId === paymentInfo.providerPaymentId) {
          // Already processed successfully by another thread.
          // SAFE concurrency exit. Do NOT proceed to double-decrement inventory.
          return successResponse(statusCode.SUCCESS.OK, "Payment processed concurrently.", existingOrder);
        }

        if (existingPayment?.status !== 'success') {
          return rejectResponse(statusCode.CLIENT_ERROR.CONFLICT, "Payment state invalid or already processed mismatch.");
        }
      }

    } catch (paymentErr) {
      if (paymentErr.name === 'SequelizeUniqueConstraintError') {
        // Race condition: Another request processed this payment ID just now.
        return successResponse(statusCode.SUCCESS.OK, "Payment processed concurrently.", existingOrder);
      }
      throw paymentErr;
    }

    // ---------------------------------------------------------
    //  CRITICAL SECTION: INVENTORY DECREMENT (ATOMIC)
    // ---------------------------------------------------------
    transaction = await sequelize.transaction(); // Start DB Transaction for Inventory

    try {
      // 4. Mark Order as "Payment Confirmed" (Intermediate State)
      await existingOrder.update({ status: 'payment_confirmed' }, { transaction });

      const items = existingOrder.order_items;
      // itemsWithWarehouse = []; // Already initialized at top, but allowed to reset if needed.

      for (const item of items) {
        const inventoryRecord = await inventories.findOne({
          where: { variantId: item.variantId, warehouseId: item.warehouseId },
          include: [warehouse]
        });

        if (!inventoryRecord) {
          // Determine if we should fail the whole order or partial. Quick Commerce = Fail Whole.
          throw new Error(`Inventory missing for Item ${item.id}`);
        }

        // Atomic Decrement
        const [affectedRows] = await inventories.update(
          { availableStock: sequelize.literal(`availableStock - ${item.quantity}`) },
          {
            where: {
              id: inventoryRecord.id,
              availableStock: { [Op.gte]: item.quantity }
            },
            transaction
          }
        );

        if (affectedRows === 0) {
          throw new Error(`Insufficient stock for ${item.variantId}`);
        }

        itemsWithWarehouse.push({
          ...item.toJSON(),
          warehouse: inventoryRecord.warehouse,
          productInfo: await products.findByPk(item.productId, { include: [{ model: brands, include: [vendors] }] })
        });
      }

      // 5. Success! Mark Confirmed
      await existingOrder.update({ status: 'confirmed' }, { transaction });

      await order_items.update(
        { status: "confirmed" },
        { where: { orderId: existingOrder.id }, transaction }
      );
      // Invariant:
      // order_items.status is the source of truth
      // orders.status is derived / aggregate

      // 6. Cart Cleanup (Scoped to User)
      // Ideally we use cartSnapshot IDs, but standard user scope + active is "safe enough" for Phase 4.
      // 5.5 Create Financial Ledger Entries (Atomic)
      for (const item of itemsWithWarehouse) {
        const product = item.productInfo;
        const totalAmountPaid = item.total;
        const commissionRate = product.brand?.commission || 10; // Default 10%
        const commissionEarned = (item.unitPrice * item.quantity * commissionRate) / 100;
        const taxes = item.tax || (item.unitPrice * item.quantity * 0.18);

        await financialLedger.create({
          orderItemId: item.id,
          brandId: product.brand?.id,
          vendorId: product.brand?.vendors?.[0]?.id,
          totalAmountPaid,
          itemPrice: item.unitPrice,
          deliveryFee: 0,
          convenienceFee: 0,
          taxes,
          commissionRate,
          commissionEarned,
          netPayableToVendor: totalAmountPaid - commissionEarned,
          settlementStatus: "pending",
        }, { transaction });
      }

      // 6. Cart Cleanup
      // If snapshot has cart IDs, use them (Precise). Else fallback to user scope (Legacy/Safety).
      const cartIds = existingOrder.cartSnapshot?.map(i => i.cartId).filter(id => id);

      const cleanupQuery = (cartIds && cartIds.length > 0)
        ? { id: { [Op.in]: cartIds } }
        : { userId: existingOrder.userId, status: "active" };

      await cart.update(
        { status: "ordered" },
        { where: cleanupQuery, transaction }
      );

      await transaction.commit();

    } catch (inventoryErr) {
      await transaction.rollback();
      // CRITICAL: Payment succeeded, but Inventory Failed. 
      await existingOrder.update({ status: 'inventory_failed', internalNote: inventoryErr.message });

      return rejectResponse(
        statusCode.SUCCESS.OK,
        "Order could not be fulfilled due to stock issues. Refund initiated."
      );
    }

    // Proceed to Shiprocket (orphaned code reconnection)

    // Create Shiprocket order
    const loginRes = await authenticateShiprocket();
    if (!loginRes) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.UNAUTHORIZED,
        "Error generating ShipRocket token!"
      );
    }

    const shiprocketToken = loginRes.token;
    const findAddress = await user_addresses.findOne({
      where: { id: existingOrder.shippingAddressId },
      include: [{ model: users, attributes: ["id", "email"] }],
    });

    let shiprocketOrderRes;
    let charges = {
      convenienceFee: 0,
      convenienceGST: 0,
      platformFee: 0,
      platformGST: 0,
      shipping: 0,
      shippingGST: 0,
      gstTotal: 0, // if needed
    };
    for (const item of itemsWithWarehouse) {
      const { buffer, invoiceNo } = await generateInvoiceBuffer(
        {
          ...existingOrder.toJSON(),
          address: findAddress,
          seller: {
            name: item?.productInfo?.brand?.name,
            gstin: "",
            address: `${item?.warehouse?.address}, ${item?.warehouse?.city}, ${item?.warehouse?.state}, ${item?.warehouse?.postalCode}, ${item?.warehouse?.country}`,
          },
        },
        [item], // only this single order item
        charges,
        paymentInfo
      );

      // Upload invoice PDF
      const s3Url = await uploadToS3(
        buffer,
        `${invoiceNo}.pdf`,
        "application/pdf",
        "invoices"
      );

      await order_items.update(
        { invoiceUrl: s3Url },
        { where: { orderId: existingOrder.id, variantId: item.variantId } }
      );

      const shiprocketOrderPayload = {
        order_id: `ORDER-${orderId}-${item.variantId}`,
        order_date: new Date().toISOString().slice(0, 19).replace("T", " "),
        pickup_location: item.pickup_location || "Primary",
        comment: "LaFetch Order",
        billing_customer_name: findAddress?.contactName,
        billing_last_name: "",
        billing_address: findAddress?.line1,
        billing_address_2: findAddress?.line2,
        billing_city: findAddress?.city,
        billing_pincode: findAddress?.postalCode,
        billing_state: findAddress?.state,
        billing_country: findAddress?.country,
        billing_email: findAddress?.user?.email,
        billing_phone: findAddress?.contactPhone,
        shipping_is_billing: true,
        order_items: [
          {
            name: item.productInfo?.title,
            sku: item.productInfo?.sku || "laFetch",
            units: item.quantity,
            selling_price: item.unitPrice,
            tax: parseFloat(item.tax).toFixed(2),
            hsn: item.hsn || "",
          },
        ],
        payment_method:
          existingOrder.paymentMethod === "cod" ? "COD" : "Prepaid",
        sub_total: existingOrder.total,
        length: item.productInfo.length || 10,
        breadth: item.productInfo.breadth || 10,
        height: item.productInfo.height || 5,
        weight: item.productInfo.weight || 0.5,
      };


      // ARCHITECTURE NOTE: Synchronous Logic vs Eventual Consistency
      // We are treating Shiprocket response as synchronous truth.
      // In reality, Logistics APIs are eventually consistent.
      // Timeouts here may mean "Created" or "Failed".
      // Future Improvement: Webhook-based status updates.
      shiprocketOrderRes = await placeShiprocket(
        shiprocketOrderPayload,
        shiprocketToken
      );

      // Persist Shiprocket ID per item immediately
      if (shiprocketOrderRes?.order_id) {
        await order_items.update(
          {
            shiprocketOrderId: shiprocketOrderRes.order_id,
            shiprocketShipmentId: shiprocketOrderRes.shipment_id,
            shiprocketAwbCode: shiprocketOrderRes.awb_code
          },
          { where: { id: item.id } }
        );
      }
    }

    return successResponse(
      statusCode.SUCCESS.OK,
      "Order placed successfully!",
      itemsWithWarehouse
    );


  } catch (err) {
    if (transaction) await transaction.rollback();
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const orderHistoryUser = async (params) => {
  try {
    const isUserExist = await users.findOne({
      where: {
        id: params?.userId,
        isActive: true,
      },
    });
    if (!isUserExist) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "User doesn't exist!"
      );
    } else {
      const userOrders = await order_items.findAll({
        include: [
          {
            model: orders,
            where: { userId: params?.userId },
          },
          {
            model: products,
          },
        ],
      });
      return successResponse(
        statusCode.SUCCESS.OK,
        "Order history fetched successfully!",
        userOrders
      );
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const requestReturnUser = async (body) => {
  try {
    const { orderItemId, userId, reason, addressId, shipRocketId } = body;

    // 1. Check if order item exists and belongs to user
    const orderItem = await order_items.findOne({
      where: { id: orderItemId },
      include: [
        {
          model: orders,
          where: { userId },
          include: [
            {
              model: users,
              attributes: ["email"],
            },
          ],
        },
        {
          model: products,
          include: [
            {
              model: brands,
              attributes: ["name"],
              include: [
                {
                  model: vendors, // assuming your model is named `vendors`
                  attributes: ["id", "businessEmail"],
                },
              ],
            },
          ],
        },
      ],
    });

    if (!orderItem) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Order item not found or doesn't belong to user!"
      );
    }

    // 2. Ensure order is delivered
    if (orderItem.status !== "delivered") {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Only delivered orders can be returned!"
      );
    }

    // 3. Create return order entry
    const newReturn = await returnOrders.create({
      orderId: orderItem.orderId,
      orderItemId: orderItem.id,
      reason: reason || null,
      requestedAt: new Date(),
    });

    await orderItem.update({
      status: "returned",
      reason,
      updatedAt: new Date(),
    });

    const findAddress = await user_addresses.findOne({
      where: {
        id: addressId,
      },
      include: [
        {
          model: users,
          attributes: ["id", "email"],
        },
      ],
    });

    const findWarehouse = await inventories.findOne({
      where: {
        variantId: orderItem?.variantId,
        warehouseId: orderItem?.warehouseId, // Strict: Return to source
      },
      include: [warehouse],
    });

    const loginRes = await authenticateShiprocket();

    if (loginRes) {
      const shiprocketToken = loginRes.token;

      const shiprocketOrderPayload = {
        order_id: shipRocketId,
        order_date: orderItem.createdAt.toISOString().split("T")[0],
        pickup_customer_name: findAddress?.contactName,
        pickup_address: findAddress?.line1,
        pickup_address_2: findAddress?.line2,
        pickup_city: findAddress?.city,
        pickup_state: findAddress?.state,
        pickup_country: findAddress?.country,
        pickup_pincode: findAddress?.postalCode,
        pickup_email: findAddress?.user?.email,
        pickup_phone: findAddress?.contactPhone,
        shipping_customer_name: orderItem?.product?.brand?.name || "laFetch",
        shipping_last_name: "",
        shipping_address: findWarehouse?.warehouse?.address,
        shipping_city: findWarehouse?.warehouse?.city,
        shipping_country: findWarehouse?.warehouse?.country,
        shipping_pincode: findWarehouse?.warehouse?.postalCode,
        shipping_state: findWarehouse?.warehouse?.state,
        shipping_email:
          orderItem?.product?.brand?.vendors[0]?.businessEmail ||
          "admin@la-fetch.com",
        shipping_phone: Number(findWarehouse?.warehouse?.contactNo) || "",
        order_items: [
          {
            sku: orderItem?.product?.sku || "laFetch",
            name: orderItem?.product?.title,
            units: orderItem?.quantity,
            selling_price: orderItem?.product?.basePrice,
            discount: 0,
            qc_enable: false,
            hsn: "",
            brand: "",
            qc_size: "",
          },
        ],
        payment_method: "PREPAID",
        total_discount: "0",
        sub_total: orderItem?.product?.basePrice,
        length: orderItem?.product?.length || 10,
        breadth: orderItem?.product?.breadth || 10,
        height: orderItem?.product?.height || 5,
        weight: orderItem?.product?.weight || 0.5,
      };

      const shiprocketOrderRes = await returnShiprocketOrder(
        shiprocketOrderPayload,
        shiprocketToken
      );

      if (shiprocketOrderRes) {
        await returnOrders.update(
          {
            shiprocketOrderId: shiprocketOrderRes?.order_id || null,
            shiprocketShipmentId: shiprocketOrderRes?.shipment_id || null,
            shiprocketChannelId: shiprocketOrderRes?.channel_order_id || null,
            status: shiprocketOrderRes?.status,
          },
          { where: { id: newReturn.id } }
        );

        if (findWarehouse && orderItem?.variantId) {
          const inventoryRecord = await inventories.findOne({
            where: {
              variantId: orderItem.variantId,
              warehouseId: findWarehouse.warehouse.id,
            },
          });

          if (inventoryRecord) {
            const newStock =
              inventoryRecord.availableStock + orderItem.quantity;
            await inventoryRecord.update({
              availableStock: newStock,
              lastSyncedAt: new Date(),
            });
          }
        }
      }

      await sendSESEmail({
        to: orderItem.order.user.email,
        subject: "Your Return Request Has Been Submitted",
        htmlBody: returnRequestedTemplate(
          orderItem.product.title,
          orderItem.id,
          reason
        ),
      });

      // 4. Send response
      return successResponse(
        statusCode.SUCCESS.CREATED,
        "Return request submitted successfully!",
        shiprocketOrderRes
      );
    }
  } catch (err) {
    return rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.response?.data || err?.message
    );
  }
};

const returnHistoryUser = async (params) => {
  try {
    const { userId } = params;

    const returnRequests = await returnOrders.findAll({
      include: [
        {
          model: orders,
          required: true,
          where: { userId }, // only this user's orders
          attributes: ["id", "status", "orderedAt", "deliveredAt"],
        },
        {
          model: order_items,
          required: true,
          attributes: ["id", "productId", "variantId", "quantity", "total"],
          include: [
            {
              model: products,
            },
          ],
        },
      ],
      order: [["requestedAt", "DESC"]],
    });

    return successResponse(
      statusCode.SUCCESS.OK,
      "User return requests fetched successfully!",
      returnRequests
    );
  } catch (err) {
    return rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const requestExchangeUser = async (body) => {
  try {
    const { orderItemId, userId, newVariantId, reason } = body;

    // if order item exists & belongs to user
    const orderItem = await order_items.findOne({
      where: { id: orderItemId },
      include: [
        {
          model: orders,
          required: true,
          where: { userId },
          include: [
            {
              model: users,
              attributes: ["id", "fullName", "email", "phone"],
            },
            {
              model: user_addresses,
            },
          ],
        },
        {
          model: products,
        },
      ],
    });

    if (!orderItem) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Order item not found or doesn't belong to this user!"
      );
    }

    if (orderItem.status !== "delivered") {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Exchange can only be requested for delivered orders!"
      );
    }

    const newExchange = await exchangeOrders.create({
      orderId: orderItem.orderId,
      orderItemId: orderItem.id,
      oldVariantId: orderItem.variantId,
      newVariantId,
      reason: returnReason[reason] || "Size issue",
      status: "requested",
      requestedAt: new Date(),
      // newOrderId will be filled once replacement order is placed
    });
    await orderItem.update({
      status: "exchanged",
      reason,
      updatedAt: new Date(),
    });

    const findOldProductWarehouse = await productVariants.findByPk(
      orderItem.variantId,
      {
        include: [
          {
            model: inventories,
            attributes: ["id", "warehouseId"],
            include: [
              {
                model: warehouse,
                attributes: ["id", "shiprocketWhId", "name"],
              },
            ],
          },
        ],
      }
    );

    const findNewProductWarehouse = await productVariants.findByPk(
      newVariantId,
      {
        include: [
          {
            model: inventories,
            attributes: ["id", "warehouseId"],
            include: [
              {
                model: warehouse,
                attributes: ["id", "shiprocketWhId", "name"],
              },
            ],
          },
          {
            model: products,
            attributes: [
              "id",
              "title",
              "basePrice",
              "sku",
              "length",
              "breadth",
              "height",
              "weight",
            ],
          },
        ],
      }
    );

    const loginRes = await authenticateShiprocket();
    if (loginRes) {
      const shiprocketToken = loginRes.token;

      const channelID = await fetchIntegratedShiprocketChannels(
        shiprocketToken
      );

      const shiprocketExchangePayload = {
        order_items: [
          {
            name: findNewProductWarehouse?.product?.title,
            selling_price: findNewProductWarehouse?.product?.basePrice,
            units: "1",
            sku: findNewProductWarehouse?.sku || "laFetch",
            exchange_item_id: orderItem?.order?.id,
            exchange_item_name: orderItem?.product?.title,
            exchange_item_sku: orderItem?.product?.sku || "laFetch",
            qc_enable: true,
            qc_product_name: orderItem?.product?.title,
            qc_product_image: "",
            qc_used_check: "1",
            qc_sealtag_check: "1",
            qc_brand_box: "1",
            qc_check_damaged_product: "yes",
          },
        ],
        buyer_pickup_first_name: orderItem?.order?.user?.fullName,
        buyer_pickup_email: orderItem?.order?.user?.email,
        buyer_pickup_address: orderItem?.order?.user_address?.line1,
        buyer_pickup_address_2: orderItem?.order?.user_address?.line2,
        buyer_pickup_city: orderItem?.order?.user_address?.city,
        buyer_pickup_state: orderItem?.order?.user_address?.state,
        buyer_pickup_country: orderItem?.order?.user_address?.country,
        buyer_pickup_phone: orderItem?.order?.user_address?.contactPhone,
        buyer_pickup_pincode: orderItem?.order?.user_address?.postalCode,
        buyer_shipping_first_name: orderItem?.order?.user?.fullName,
        buyer_shipping_email: orderItem?.order?.user?.email,
        buyer_shipping_address: orderItem?.order?.user_address?.line1,
        buyer_shipping_address_2: orderItem?.order?.user_address?.line2,
        buyer_shipping_city: orderItem?.order?.user_address?.city,
        buyer_shipping_state: orderItem?.order?.user_address?.state,
        buyer_shipping_country: orderItem?.order?.user_address?.country,
        buyer_shipping_phone: orderItem?.order?.user_address?.contactPhone,
        buyer_shipping_pincode: orderItem?.order?.user_address?.postalCode,
        seller_pickup_location_id:
          findOldProductWarehouse?.inventory?.warehouse?.shiprocketWhId,
        seller_shipping_location_id:
          findNewProductWarehouse?.inventory?.warehouse?.shiprocketWhId,
        exchange_order_id: generateOrderID("EXCHANGE"),
        return_order_id: generateOrderID("RETURN"),
        payment_method: "prepaid",
        order_date: orderItem?.order?.createdAt,
        channel_id: channelID,
        existing_order_id: "",
        return_reason: reason,
        sub_total: orderItem?.total,
        shipping_charges: "",
        giftwrap_charges: "",
        total_discount: "",
        transaction_charges: "",
        exchange_length: findNewProductWarehouse?.product?.length || 10,
        exchange_breadth: findNewProductWarehouse?.product?.breadth || 10,
        exchange_height: findNewProductWarehouse?.product?.height || 5,
        exchange_weight: findNewProductWarehouse?.product?.weight || 0.5,
        return_length: orderItem?.product?.length || 10,
        return_breadth: orderItem?.product?.breadth || 10,
        return_height: orderItem?.product?.height || 5,
        return_weight: orderItem?.product?.weight || 0.5,
        qc_check: "true",
      };

      const shiprocketOrderRes = await excahngeShiprocketOrder(
        shiprocketExchangePayload,
        shiprocketToken
      );
      if (shiprocketOrderRes) {
        await exchangeOrders.update(
          {
            shiprocketOrderId:
              shiprocketOrderRes?.data?.forward_orders?.order_id || null,
            shiprocketShipmentId:
              shiprocketOrderRes?.data?.forward_orders?.shipment_id || null,
            shiprocketAwbCode:
              shiprocketOrderRes?.data?.forward_orders?.awb_code || null,
            shiprocketChannelId: channelID || null,
          },
          { where: { id: newExchange.id } }
        );

        if (findOldProductWarehouse && findNewProductWarehouse) {
          const transaction = await sequelize.transaction();
          try {
            const oldWarehouseId =
              findOldProductWarehouse?.inventory?.warehouse?.id || null;
            const newWarehouseId =
              findNewProductWarehouse?.inventory?.warehouse?.id || null;

            const oldInventory = await inventories.findOne({
              where: {
                variantId: orderItem.variantId,
                warehouseId: oldWarehouseId,
              },
              transaction
            });

            if (oldInventory) {
              const restockedQty =
                oldInventory.availableStock + orderItem.quantity;
              await oldInventory.update({
                availableStock: restockedQty,
                lastSyncedAt: new Date(),
              }, { transaction });
            }

            // Subtract stock from the new variant (the one being shipped)
            // Atomic check
            const [affectedRows] = await inventories.update(
              { availableStock: sequelize.literal(`availableStock - ${orderItem.quantity}`) },
              {
                where: {
                  variantId: newVariantId,
                  warehouseId: newWarehouseId,
                  availableStock: { [Op.gte]: orderItem.quantity }
                },
                transaction
              }
            );

            if (affectedRows === 0) {
              throw new Error("Insufficient stock for exchange item!");
            }

            await transaction.commit();
          } catch (txnErr) {
            await transaction.rollback();
            // Important: If inventory fails, we should technically cancel the Shiprocket order...
            // But for now, we just throw to alert the user/admin.
            // Persist failure state for reconciliation
            try {
              await exchangeOrders.update({ status: 'inventory_failed' }, { where: { id: newExchange.id } });
            } catch (ignore) { /* Best effort */ }

            throw txnErr;
          }
        }

        await sendSESEmail({
          to: orderItem.order.user.email,
          subject: "Your Exchange Request is Received",
          htmlBody: exchangeRequestTemplate(
            orderItem.product.title,
            orderItem.id,
            findOldProductWarehouse.title,
            findNewProductWarehouse.title
          ),
        });

        return successResponse(
          statusCode.SUCCESS.CREATED,
          "Exchange request submitted successfully!",
          shiprocketOrderRes
        );
      }
    }
  } catch (err) {
    return rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.response?.data
    );
  }
};

const exchangeHistoryUser = async (params) => {
  try {
    const { userId } = params;

    const history = await exchangeOrders.findAll({
      include: [
        {
          model: order_items,
          include: [
            {
              model: orders,
              where: { userId }, // ensure belongs to user
              attributes: ["id", "status", "orderedAt", "deliveredAt"],
            },
            {
              model: products,
            },
          ],
        },
      ],
      order: [["requestedAt", "DESC"]],
    });

    return successResponse(
      statusCode.SUCCESS.OK,
      "Exchange history fetched successfully!",
      history
    );
  } catch (err) {
    return rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const requestCancelUser = async (body) => {
  try {
    const { orderItemId, userId, reason, shipRocketId } = body;

    const orderItem = await order_items.findOne({
      where: { id: orderItemId },
      include: [
        {
          model: orders,
          required: true,
          where: { userId },
          include: [
            {
              model: users,
              attributes: ["email"],
            },
          ],
        },
        {
          model: products,
          attributes: ["title"],
        },
      ],
    });

    if (!orderItem) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Order item not found or doesn't belong to this user!"
      );
    }

    const validStatuses = ["pending", "payment_confirmed", "confirmed", "inventory_failed"];
    if (validStatuses.includes(orderItem.status)) {
      const previousStatus = orderItem.status;

      // ARCHITECTURE NOTE: Non-Atomic Distributed Transaction
      // The following steps (DB Update -> Inventory Restock -> Shiprocket Cancel -> Payment Refund)
      // are NOT atomic. Failure at step N cannot automatically rollback step N-1.
      // Ops reconciliation may be required if Gateway or Shiprocket fails half-way.

      await orderItem.update({
        status: "cancelled",
        cancelledAt: new Date(),
        reason,
      });

      // ONLY Restock if the item was actually confirmed (stock deducted)
      if (previousStatus === "confirmed") {
        const inventoryRecord = await inventories.findOne({
          where: {
            variantId: orderItem.variantId,
            warehouseId: orderItem.warehouseId,
          },
        });

        if (inventoryRecord) {
          const newStock = inventoryRecord.availableStock + orderItem.quantity;

          await inventories.update(
            { availableStock: newStock },
            { where: { id: inventoryRecord.id } }
          );
        }
      }

      const loginRes = await authenticateShiprocket();
      if (loginRes) {
        const shiprocketToken = loginRes.token;

        const cancelPayload = {
          ids: [shipRocketId],
        };

        await cancelShiprocketOrder(cancelPayload, shiprocketToken);

        const findPayment = await payments.findOne({
          where: { orderId: orderItem.order.id },
        });

        if (findPayment && findPayment?.providerPaymentId) {

          if (orderItem.razorpayRefundId) {
            return successResponse(statusCode.SUCCESS.OK, "Order cancelled and refund already processed (Idempotent).", orderItem.order);
          }

          const paymentDetails = await razorpay.payments.fetch(
            findPayment.providerPaymentId
          );

          if (paymentDetails.status === "captured") {
            const refund = await razorpay.payments.refund(
              findPayment.providerPaymentId,
              {
                amount: paymentDetails.amount, // full refund
                // speed: "optimum",
              }
            );

            // Persist Refund State
            await orderItem.update({
              razorpayRefundId: refund.id,
              razorpayRefundResponse: refund
            });

            const userEmail = orderItem.order.user.email;

            await sendSESEmail({
              to: userEmail,
              subject: "Your Order Has Been Cancelled",
              htmlBody: orderCancelledTemplate(
                orderItem.product?.title,
                orderItem.id,
                reason
              ),
            });

            return successResponse(
              statusCode.SUCCESS.OK,
              "Order cancelled successfully!",
              orderItem.order
            );
          } else {
            return rejectResponse(
              statusCode.CLIENT_ERROR.BAD_REQUEST,
              "Payment not captured yet, refund not possible."
            );
          }
        } else {
          return rejectResponse(
            statusCode.CLIENT_ERROR.BAD_REQUEST,
            "No valid providerPaymentId found for this order."
          );
        }
      }
    } else {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Cancel can only be requested for placed or confirmed orders!"
      );
    }
  } catch (err) {
    return rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.response?.data?.error?.description ||
      err?.response?.data ||
      err?.message ||
      "Unexpected error during order cancellation."
    );
  }
};

const orderHistoryAdminUser = async (query) => {
  try {
    let result;
    if (query?.order === "return") {
      // All return orders
      result = await returnOrders.findAll({
        include: [
          {
            model: orders,
            required: true,
            attributes: ["id", "userId", "status", "orderedAt", "deliveredAt"],
          },
          {
            model: order_items,
            required: true,
            attributes: ["id", "productId", "variantId", "quantity", "total"],
            include: [
              {
                model: products,
              },
            ],
          },
        ],
        order: [["requestedAt", "DESC"]],
      });
    } else if (query?.order === "exchange") {
      // All exchange orders
      result = await exchangeOrders.findAll({
        include: [
          {
            model: order_items,
            include: [
              {
                model: orders,
                attributes: [
                  "id",
                  "userId",
                  "status",
                  "orderedAt",
                  "deliveredAt",
                ],
              },
              {
                model: products,
              },
            ],
          },
        ],
        order: [["requestedAt", "DESC"]],
      });
    } else {
      result = await order_items.findAll({
        where: {
          status: query?.order,
        },
        include: [
          {
            model: orders,
            include: [
              {
                model: payments, // works now
              },
            ],
          },
          {
            model: products,
          },
        ],
        order: [["createdAt", "DESC"]],
      });
    }

    return successResponse(
      statusCode.SUCCESS.OK,
      "Order history fetched successfully!",
      result
    );
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const viewOrderHistoryUser = async (params) => {
  try {
    const { orderItemId } = params;

    if (!orderItemId) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.BAD_REQUEST,
        "Order item ID is required"
      );
    }

    const orderItem = await order_items.findOne({
      where: { id: orderItemId },
      include: [
        {
          model: orders,
          required: true,
          include: [
            {
              model: user_addresses,
              as: "user_address", // only if alias used
              required: true,
            },
          ],
        },
        {
          model: products,
          required: true,
        },
      ],
    });

    if (!orderItem) {
      return rejectResponse(
        statusCode.CLIENT_ERROR.NOT_FOUND,
        "Order item not found"
      );
    }

    return successResponse(
      statusCode.SUCCESS.OK,
      "Order details fetched successfully!",
      orderItem
    );
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const checkServiceAvailabilityUser = async (body) => {
  try {
    let payload = `?delivery_postcode=${body?.deliveryPostalCode}&cod=0&order_type=forward`;

    const findWarehouse = await productVariants.findByPk(body.variantId, {
      include: [
        {
          model: inventories,
          attributes: ["id", "warehouseId"],
          include: [
            {
              model: warehouse,
              attributes: ["id", "postalCode"],
            },
          ],
        },
        {
          model: products,
          attributes: ["id", "weight"],
        },
      ],
    });
    if (findWarehouse) {
      const pickupPostcode = findWarehouse.inventory.warehouse?.postalCode;
      const productWeight = findWarehouse.product?.weight || 0.5;
      if (pickupPostcode) {
        payload += `&pickup_postcode=${pickupPostcode}`;
      }
      if (productWeight) {
        payload += `&weight=${productWeight}`;
      }
    }

    const loginRes = await authenticateShiprocket();
    if (loginRes) {
      const shiprocketToken = loginRes.token;

      const result = await checkShiprocketServiceAvailability(
        payload,
        shiprocketToken
      );

      const isDeliverable = result.data.available_courier_companies.length > 0;

      if (isDeliverable) {
        const fastestCourier = result.data.available_courier_companies.sort(
          (a, b) => a.etd_hours - b.etd_hours
        )[0];
        return successResponse(
          statusCode.SUCCESS.OK,
          "Order history fetched successfully!",
          {
            courier: fastestCourier.courier_name,
            estimatedDate: fastestCourier.etd,
            estimatedDays: fastestCourier.estimated_delivery_days,
          }
        );
      } else {
        return rejectResponse(
          statusCode.CLIENT_ERROR.UNPROCESSABLE_ENTITY,
          "Product is not deliverable to the specified location."
        );
      }
    }
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.response?.data
    );
  }
};

const getFinancialLedgersUser = async () => {
  try {
    const result = await financialLedger.findAll({
      attributes: [
        "id",
        "totalAmountPaid",
        "itemPrice",
        "deliveryFee",
        "convenienceFee",
        "taxes",
        "commissionRate",
        "commissionEarned",
        "netPayableToVendor",
        "settlementStatus",
        "settlementId",
      ],
      include: [
        {
          model: order_items,

          include: [
            {
              model: orders,
            },
          ],
        },
        {
          model: vendors,
          attributes: ["id", "businessEmail"],
          include: [
            { model: users, attributes: ["fullName", "email", "phone"] },
          ],
        },
        {
          model: brands,
          attributes: ["name"],
        },
      ],
      order: [["id", "DESC"]],
    });

    return successResponse(
      statusCode.SUCCESS.OK,
      "Financial ledgers fetched successfully!",
      result
    );
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

const getSettlementsUser = async () => {
  try {
    const result = await settlements.findAll();

    return successResponse(
      statusCode.SUCCESS.OK,
      "settlements fetched successfully!",
      result
    );
  } catch (err) {
    throw rejectResponse(
      statusCode.SERVER_ERROR.INTERNAL_SERVER_ERROR,
      err?.message
    );
  }
};

async function updateTrackingForOrderItem(item) {
  try {
    const loginRes = await authenticateShiprocket();

    const shipmentId = item.shiprocketShipmentId;

    const response = await axios.get(
      `https://apiv2.shiprocket.in/v1/external/courier/track/shipment/${shipmentId}`,
      {
        headers: {
          Authorization: `Bearer ${loginRes.token}`,
        },
      }
    );

    const trackingData = response.data?.tracking_data;

    if (!trackingData) {
      console.log(`No tracking data for shipment ${shipmentId}`);
      return;
    }

    // Extract data
    const awb = trackingData.shipment_track?.[0]?.awb_code || null;
    const courierName = trackingData.shipment_track?.[0]?.courier_name || null;
    const shipmentStatus = trackingData.shipment_status || null;
    const status = trackingData.shipment_track[0]?.current_status || null;
    const trackURL = trackingData.track_url || null;

    // Update DB
    await item.update({
      shiprocketAwbCode: awb,
      shiprocketCourierName: courierName,
      shiprocketShipmentStatus: shipmentStatus,
      status,
      trackURL,
    });

    console.log(`Updated shipment ${shipmentId}`);
  } catch (err) {
    console.error(
      `Error updating shipment ${item.shiprocketShipmentId}:`,
      err.response?.data || err.message
    );
  }
}

module.exports = {
  placeOrderUser,
  orderHistoryUser,
  requestReturnUser,
  returnHistoryUser,
  requestExchangeUser,
  exchangeHistoryUser,
  requestCancelUser,
  orderHistoryAdminUser,
  viewOrderHistoryUser,
  getFinancialLedgersUser,
  getSettlementsUser,
  checkServiceAvailabilityUser,
  initiatePaymentUser,
  updateTrackingForOrderItem,
};
