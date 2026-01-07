# Project Timeline: "Store Locking" Strategy
**Goal:** Risk-free Quick Commerce MVP. Guarantees 1 fulfillment center per order.

## Phase 1: Data & Admin
*   **Database:**
    *   `Warehouse`: Add `isQuickEnabled` (Bool), `city` (String), `latitude/longitude` (Float), `deliveryRadius` (Int).
    *   `Orders`: Add `fulfillmentMode`, `warehouseId` (FK).
*   **Admin:**
    *   Setup 2 stores in same city with *different* inventory for testing.

## Phase 2: Context Selection
*   **Serviceability (`POST /service-availability/quick`):**
    *   Input: User Location.
    *   Logic: Find *single best* warehouse (Nearest + Within city). 
    *   **Selection Strategy:** The "best" warehouse is selected based on proximity first, with stock availability as a hard constraint. Load-based optimization is deferred.
    *   Output: `quickWarehouseId`.
    *   **Security:** The backend treats `warehouseId` as a hint only and validates it on every request against warehouse status and cart context.
*   **Context:** Frontend stores this `quickWarehouseId` in session/local storage.

## Phase 3: The "Walled Garden"
*   **Product Listing (`GET /products`):**
    *   Input: `warehouseId` (from Session).
    *   Logic: ONLY return items/stock from this specific warehouse.
*   **Cart Consistency:**
    *   **Rule:** A cart is bound to a `warehouseId`.
    *   **Invariant:** Once a cart is bound to a warehouse, all subsequent operations (listing, cart, checkout) must validate against the same `warehouseId`.
    *   **Location Change:** If the user’s location changes mid-session, the cart context is invalidated and serviceability must be re-evaluated.
    *   **Location Drift:** If user location no longer matches the locked warehouse’s serviceable area, checkout fails and serviceability must be re-evaluated.
    *   first-add: Set Cart's `warehouseId`.
    *   next-add: If product not in Cart's warehouse -> Error ("Item unavailable at your store").

## Phase 4: The "Happy Path" Checkout
*   **Checkout:**
    *   No complex routing logic needed.
    *   We already know the `warehouseId` from the Cart.
    *   Directly assign `order_items` -> `warehouseId`.
    *   Logistics: Trigger rider for that specific location.
    *   **Assumption:** Inventory rows are warehouse-scoped. All stock mutations operate strictly within a single warehouse context.
    *   **Inventory Rule:** Stock is decremented atomically at order placement time. No inventory mutation occurs during browsing or cart operations.
    *   **Failure Handling:** If the selected warehouse becomes unavailable or out of stock at checkout, the order fails gracefully and the user is prompted to reselect serviceability.

## Phase 5: QA
*   **Test:** Standard Delivery (ensure no regressions).
*   **Test:** Quick Delivery (ensure "Out of Stock" if item exists in City but not in *My Store*).

## Future Extensibility
This strategy can later evolve to multi-warehouse routing or dynamic reassignment without changing order or cart contracts. This shows long-term thinking without committing to it.