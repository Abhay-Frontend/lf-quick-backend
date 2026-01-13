# Phase 3 Summary: The "Mall Experience" (Product Discovery)

## 1. Objective
To build an **"Inventory-Aware Discovery Engine"**.
Unlike standard e-commerce (where you see everything), Quick Commerce requires showing specific products **physically available** in local warehouses.

## 2. Deliverables (The "What")

### A. New API Endpoint
*   **Route:** `GET /api/discovery/products`
*   **Purpose:** Lists products purchasable in a specific city *right now*.
*   **Safety:** Protected by `isAuthorized`.
*   **Contract:** 
    *   Success: `200 OK`
    *   No Results: `200 OK` with `data: []` (Graceful)

### B. Core Architecture Changes (Enterprise Grade)
1.  **Discovery Context Pattern (`api/utils/discoveryContext.js`)**:
    *   Centralized logic to resolve `City -> [Warehouse IDs]`.
    *   Prevents re-computing this logic in every service.
    *   **Security:** Frontend *never* sends Warehouse IDs. Server resolves them strictly from City.

2.  **Service Layer Logic (`getServiceableProductsService`)**:
    *   Uses **Strict Inner Joins**:
        `Products` → `Variants` → `Inventory (Stock > 0)` → `Warehouse (City Match)`
    *   **Result:** Exact physical availability.

3.  **Scalability & Security Guards**:
    *   **Pagination:** Implemented `page/limit` with `distinct: true` count.
    *   **DoS Protection:** `limit` is strictly capped at **100**.
    *   **Crash Protection:** Negative inputs are sanitized (e.g., `page=-5` -> `page=1`).

## 3. How it Works (The Flow)
1.  **User Request:** "I am in Delhi" (`?city=Delhi`).
2.  **Context Resolution:** Server maps "Delhi" -> `[Warehouse_A, Warehouse_B]`.
3.  **Inventory Query:** DB fetches products having stock > 0 in *specifically* those warehouses.
4.  **Optimization:** Response payload is stripped of unused fields (timestamps, internal metrics) to be lightweight.

## 4. Testing & Verification

### Scenario A: The "City Filter"
*   **Delhi:** Should see **Nike Air Jordan**, **Puma Nitro**.
*   **Mumbai:** Should see **Nike Air Jordan**, **Adidas Yeezy**.
*   **Chennai:** Should see **Empty List** `[]`.

### Scenario B: Scalability
*   **Pagination:** Request `?limit=1` -> Should get 1 item + `pagination` metadata.
*   **Abuse Test:** Request `?limit=1000` -> Should get max 100 items. (Guard Active).
