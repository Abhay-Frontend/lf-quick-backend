# Quick Commerce API Specifications (Store Locking)

## 1. Context & Serviceability
Used to determine if the user can use Quick Commerce and *which* store they are locked to.

### [NEW] Check Serviceability
*   **Endpoint:** `POST /service-availability/quick`
*   **Body:** `{ "latitude": 12.97, "longitude": 77.59 }`
*   **Response (200 OK):**
    ```json
    {
      "eligible": true,
      "quickWarehouseId": 4,  // The User is now conceptually locked to this ID
      "deliveryTime": "15 mins"
    }
    ```

## 2. Product Discovery (The "Walled Garden")
Users only see inventory from their locked warehouse.

### [MODIFY] Get Products
*   **Endpoint:** `GET /products`
*   **Query:** `?warehouseId=4` (Required if mode=quick)
*   **Logic:**
    *   If `warehouseId` provided: Join with `Inventories` using this ID. Return `0` stock if not found in this specific warehouse.
    *   If `warehouseId` missing: Return Standard Global Stock.

## 3. Cart & Locking
Enforces the single-store invariant.

### [MODIFY] Add To Cart
*   **Endpoint:** `POST /cart/add`
*   **Body:**
    ```json
    {
      "productId": 101,
      "variantId": 5,
      "warehouseId": 4, // MUST match the first item's warehouseId
      "qty": 1
    }
    ```
*   **Logic:**
    *   If Cart is Empty: Save `cart.warehouseId = 4`.
    *   If Cart has Item (Warehouse 4) and Request is (Warehouse 5): **Return 409 Conflict**. "Cannot mix items from different stores."

## 4. Checkout
Simple, deterministic execution.

### [MODIFY] Place Order
*   **Endpoint:** `POST /orders/place`
*   **Logic:**
    *   Read `cart.warehouseId`.
    *   Validate Stock Atomic: `UPDATE inventory SET stock = stock - qty ...`
    *   Create Order with `warehouseId = cart.warehouseId`.
    *   **Failure:** If Atomic Update fails -> 422 Unprocessable Entity ("Stock changed, please refresh").
