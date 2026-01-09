# Implementation Plan: Quick Commerce Integration

## 1. Executive Summary
**Objective:** Enable a robust, enterprise-grade Quick Commerce capability for Apparel/Fashion.
**Key Architectural Requirement:** Support "Multi-Brand, Multi-Warehouse" carts. A user in "Delhi" must be able to concurrently purchase items from a "Nike Delhi Hub" and a "Levis Delhi Hub" in a single transaction.
**Fulfilment Strategy:** "Split Shipments". One user-facing Order is internally split into multiple logical Shipments (Fulfillment Groups), each routed to its respective source warehouse.

## 2. Technical Scope & Architecture

### 2.1 Core Strategy: "Brand-City Resolution"
Unlike Grocery (which locks a user to a *single* store), Apparel requires **Brand-Specific** resolution.
*   **Trigger:** User enters text City (e.g., "Delhi") or Pincode.
*   **Resolution:** The backend identifies all capable Brand Warehouses in that City.
*   **Constraint:** Serviceability is a binary decision based on `(City == Warehouse.City) && (Brand ∈ Warehouse.Brands)`.
*   **Geo-Spatial:** `geoUtils.js` is used *strictly* for SLA estimation (ETA) and is **not** a blocking filter.

### 2.2 Database Schema (Phase 1 - Completed)
*   **Warehouse:**
    *   `type`: 'standard' | 'quick_commerce'
    *   `city`: String (Indexed for lookup)
    *   `deliveryRadius`: Int (Optional, for analytics)
    *   `isQuickEnabled`: Boolean
*   **Orders:**
    *   `fulfillmentMode`: 'standard' | 'quick' | 'hybrid'
    *   `warehouseId`: Added as FK (Nullable on parent, critical for child groups)

---

## 3. Detailed Component Design

### 3.1 Phase 2. Serviceability Engine (Brand Discovery)
#### [NEW] [serviceIntegrationController.js](file:///d:/LF-Backend/api/controllers/serviceIntegrationController.js)
- **Endpoint**: `GET /service-availability/brands?city=Delhi`
- **Input**: `city` (Query Param).
- **Process**:
    1.  **Validation**: Normalize City (Trim, Lowercase).
    2.  **Query**: Find Active `quick_commerce` warehouses in this city.
    3.  **Aggregation**: Join with `Brands` table and Extract **Unique** Brand IDs.
        - *Logic:* If "Nike" is served by 3 warehouses in Delhi, it appears ONCE in the list.
    4.  **Output**: List of `{ brandId, brandName, isQuickEnabled: true }`.
    *   **Note:** `warehouseId` is purposefully NOT returned to prevent abstraction leaks. Warehouse binding happens at Cart/Checkout, not Discovery.

### 3.2 Phase 3: Product Catalog (The "Mall Experience")
**Goal:** Show relevant inventory only.

#### API: `GET /products`
*   **Modification:**
    *   Accept `allowedWarehouseIds` (Array) header/param.
    *   **Filter:** `JOIN inventories WHERE warehouseId IN (allowedWarehouseIds) AND stock > 0`.
*   **UX Implication:** A user will only see "Quick" tags on items available in their city's specific brand hubs.

### 3.3 Phase 4: Order Orchestration (Split Shipments)
**Goal:** Atomic transaction for multi-source fulfillment.

#### Logic: `placeOrderUser`
1.  **Validation:** Re-run Serviceability Check (Context Selection) to ensure stock hasn't moved.
2.  **Grouping:** Partition Cart Items by `warehouseId`.
    *   *Group A:* Nike Items -> WH #101
    *   *Group B:* Levis Items -> WH #102
3.  **Transaction Start:**
    *   Create **Parent Order** (Total Amount).
    *   **Iterate Groups:**
        *   Create **Order Items** with `warehouseId = Group.Key`.
        *   **Atomic Decrement:** `UPDATE inventory SET count = count - qty WHERE warehouseId = ?`
        *   **Logistics:** Trigger Shiprocket/Rider request for this specific subgroup.
4.  **Transaction Commit:** If any group fails availability check, **Rollback Entire Order**.

---

## 4. Verification & QA Strategy

### 4.1 Automated Tests
*   **Unit:** `geoUtils` (verify math accuracy, null safety).
*   **Integration:**
    *   *Scenario 1:* User in "Delhi". Active Nike Delhi Hub. Active Levis Mumbai Hub.
    *   *Expect:* Nike items serviceable. Levis items **not** serviceable.

### 4.2 Manual Validation
1.  **Setup:** Define "Nike Delhi" and "Levis Delhi" warehouses.
2.  **Execution:** Add one item from each brand.
3.  **Checkout:** Verify Database `order_items` table shows distinct `warehouseId` values for the two items, sharing the same `orderId`.

## 5. Security & Risk
*   **Inventory Contention:** High risk of race conditions during "Split".
*   **Mitigation:** `REPEATABLE READ` isolation level or Optimistic Locking on inventory rows during checkout.
