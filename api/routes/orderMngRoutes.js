const express = require("express");
const router = express.Router();
const { isAuthorized } = require("../middleware/authMiddleware");
const {
  placeOrder,
  orderHistory,
  requestReturn,
  returnHistory,
  requestExchange,
  exchangeHistory,
  requestCancel,
  orderHistoryAdmin,
  viewOrderHistory,
  getFinancialLedgers,
  getSettlements,
  checkServiceAvailability,
  initiatePayment,
} = require("../controllers/orderMngController");

router.post("/initiate-payment", isAuthorized, initiatePayment);
router.post("/place-order", isAuthorized, placeOrder);
router.get("/order-history/:userId", isAuthorized, orderHistory);

// return order
router.post("/request-return", isAuthorized, requestReturn);
router.get("/return-history/:userId", isAuthorized, returnHistory);

// return order
router.post("/request-exchange", isAuthorized, requestExchange);
router.get("/exchange-history/:userId", isAuthorized, exchangeHistory);

// cancel order
router.post("/request-cancel", isAuthorized, requestCancel);

router.get("/order-history", isAuthorized, orderHistoryAdmin);
router.get("/view-order-history/:orderItemId", isAuthorized, viewOrderHistory);

router.post("/check-serviceability", checkServiceAvailability);

// accounting & settlement
router.get("/get-financial-ledgers", isAuthorized, getFinancialLedgers);
router.get("/get-settlements", isAuthorized, getSettlements);

module.exports = router;
