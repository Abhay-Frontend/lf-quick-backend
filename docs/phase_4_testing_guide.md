# Phase 4 Testing Guide: Quick Commerce & Order Resilience

Use this guide to validate the Cart, Checkout, and Order Management flows.

## 🔑 Prerequisites
*   **Base URL**: `http://localhost:5000/api` (Adjust port if needed)
*   **Headers**: 
    *   `Content-Type: application/json`
    *   `Authorization: Bearer <YOUR_ACCESS_TOKEN>`

---

## 🛒 1. Cart Management

### A. Add Item to Cart
**Endpoint**: `POST /cart/add-to-cart`

**Description**: Adds an item to the user's cart. Enforces warehouse/city checks.

**Payload**:
```json
{
  "userId": 1,
  "productId": 101,
  "variantId": 505,
  "quantity": 2
}
```

### B. View Cart
**Endpoint**: `GET /cart/cart-items/:userId`

**Description**: Fetches active cart items with checking inventory availability.

*Example*: `/cart/cart-items/1`

### C. Remove Item
**Endpoint**: `DELETE /cart/cart-item`

**Description**: Removes a specific variant from the cart.

**Payload**:
```json
{
  "userId": 1,
  "variantId": 505
}
```

---

## 💳 2. Checkout Flow (Transactional)

### A. Initiate Payment
**Endpoint**: `POST /orders/initiate-payment`

**Description**: 
1. Validates Cart (Stock, Prices).
2. Calculates Tax & Totals.
3. Creates **Razorpay Order**.
4. Does **NOT** modify inventory yet.

**Payload**:
```json
{
  "userId": 1,
  "shippingAddressId": 10,
  "paymentMethod": "prepaid", 
  "couponDiscount": 0
}
```

**Response** (Save these fields for the next step):
```json
{
  "success": true,
  "data": {
    "orderId": "order_12345", 
    "amount": 50000, 
    "currency": "INR",
    "key": "rzp_test_..."
  }
}
```

### B. Place Order (Confirm Payment)
**Endpoint**: `POST /orders/place-order`

**Description**: 
1. Verifies Razorpay Signature.
2. **Atomically Deducts Inventory**.
3. Updates Status to `confirmed`.
4. Creates **Shiprocket Order** per item.
5. Clears specific items from Cart.

**Payload**:
```json
{
  "orderId": "order_12345", 
  "paymentInfo": {
    "providerPaymentId": "pay_ABC123",
    "providerSignature": "generated_signature_hash" 
  }
}
```
*Note: For testing signatures, use an online HmacSHA256 generator with your `RAZORPAY_KEY_SECRET`.*

---

## 📦 3. Order Management & Returns

### A. Cancel Order Item
**Endpoint**: `POST /orders/request-cancel`

**Description**: 
*   Allowed statuses: `pending`, `payment_confirmed`, `confirmed`.
*   If `confirmed`, it **Restocks Inventory**.
*   Initiates **Razorpay Refund** if paid.

**Payload**:
```json
{
  "userId": 1,
  "orderItemId": 202,
  "reason": "Changed my mind"
}
```

### B. Request Return
**Endpoint**: `POST /orders/request-return`

**Description**: 
*   Allowed only for `delivered` items.
*   Creates Return Shipment in Shiprocket.
*   **Restocks to Original Warehouse**.

**Payload**:
```json
{
  "userId": 1,
  "orderItemId": 202,
  "reason": "Defective product",
  "addressId": 10,
  "shipRocketId": "123456" 
}
```

### C. Request Exchange
**Endpoint**: `POST /orders/request-exchange`

**Description**: 
*   **Atomic Transaction**: Restocks Old + Deducts New.
*   Fails if New Item OOS.
*   Creates Exchange Order in Shiprocket.

**Payload**:
```json
{
  "userId": 1,
  "orderItemId": 202,
  "newVariantId": 506,
  "addressId": 10,
  "reason": "Size issue"
}
```

---

## 🛡️ 4. Validation Checklist
| Scenario | Expected Outcome |
| :--- | :--- |
| **Concurrency** | Try placing same order twice. 2nd attempt should pass (idempotent) or fail gracefully, but inventory must NOT decrement twice. |
| **Inventory** | Check `inventories` table. Stock should equal `Initial - Quantity Purchased`. |
| **Refunds** | Check `order_items` table. `razorpayRefundId` should be populated after cancellation. |
| **Ghost Cart** | Add item to cart in Tab B while Tab A is checking out. Tab B item should remain in cart after Tab A checkout. |
