# Quick Commerce API Specifications

This document defines the new and modified API endpoints required to support Quick Commerce (Hyperlocal Delivery).

## 1. User App - Serviceability & Product Discovery

### [NEW] Check Hyperlocal Serviceability
Used when the user grants location access or enters a delivery location.
*   **Endpoint:** `POST /service-availability/hyperlocal`
*   **Auth:** Optional (Guest/User)
*   **Body:**
    ```json
    {
      "latitude": 12.9716,
      "longitude": 77.5946,
      "cartItems": [ { "productId": 101, "variantId": 5, "quantity": 1 } ] // Optional: check stock
    }
    ```
*   **Response (200 OK):**
    ```json
    {
      "isQuickCommerceAvailable": true,
      "warehouseId": 4, // The nearest serving store
      "estimatedDeliveryTime": "15-30 mins"
    }
    ```

### [MODIFY] Get Products
Fetch products, filtering out those not available in the local quick-store if the user is in "Quick Mode".
*   **Endpoint:** `GET /products`
*   **Query Params:**
    *   `mode`: `quick` (optional)
    *   `lat`, `long`: (required if mode=quick)
*   **Logic:** If `mode=quick`, filter inventory availability against the *nearest* warehouse.

---

## 2. Cart & Checkout

### [MODIFY] Add To Cart
Ensure cart consistency (User cannot mix "Quick" and "Standard" items in this Phase).
*   **Endpoint:** `POST /cart/add-to-cart`
*   **Body:**
    ```json
    {
      "userId": 123,
      "productId": 456,
      "variantId": 789,
      "fulfillmentMode": "quick" // optional, default standard
    }
    ```
*   **Logic:**
    *   Check existing cart items. If `fulfillmentMode` differs -> Return 409 Conflict ("Clear cart to switch modes").

### [MODIFY] Initiate Payment (Place Order Step 1)
Pass the mode to lock the warehouse allocation.
*   **Endpoint:** `POST /orders/initiate-payment`
*   **Body:**
    ```json
    {
       "userId": 123,
       "items": [...],
       "addressId": 55,
       "fulfillmentMode": "quick", 
       "userLocation": { "lat": 12.97, "long": 77.59 } // Verify distance one last time
    }
    ```

---

## 3. Order Management

### [MODIFY] Place Order (Step 2 - Confirmation)
*   **Endpoint:** `POST /orders/place`
*   **Logic:**
    *   If `fulfillmentMode` is `quick`, assign `warehouseId` in `order_items` table based on the hyperlocal store, NOT the central warehouse.
    *   Route to Hyperlocal Logistics Provider (e.g., Dunzo/Shadowfax) instead of Shiprocket Standard.

---

## 4. Admin / Operations

### [MODIFY] Add Warehouse
*   **Endpoint:** `POST /warehouse/add`
*   **Body:**
    ```json
    {
      "name": "Koramangala Dark Store",
      "type": "quick_commerce", // NEW
      "latitude": 12.935,      // NEW
      "longitude": 77.614,     // NEW
      "deliveryRadius": 5,     // NEW (km)
      "address": "..."
    }
    ```

### [MODIFY] Update Warehouse
*   **Endpoint:** `PUT /warehouse/:id`
*   **Body:** Supports `latitude`, `longitude`, `deliveryRadius`, `isActive`.

### [NEW] Get Nearby Warehouses
Helper for admin to visualize coverage.
*   **Endpoint:** `GET /warehouse/nearby`
*   **Query:** `lat`, `long`
*   **Response:** List of warehouses sorted by distance.
