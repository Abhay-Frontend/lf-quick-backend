# Project Timeline: "Brand-City Resolution" Strategy
**Goal:** Enterprise-grade Apparel Quick Commerce. Supports "Nike from Hub A" and "Levis from Hub B" in a single cart.

## Phase 1: Data & Admin (Completed)
*   **Database:**
    *   `Warehouse`: Add `isQuickEnabled`, `city`, `type`. (Removed `deliveryRadius` - City is the boundary).
    *   `Orders`: Add `fulfillmentMode`, `warehouseId`.
*   **Admin:**
    *   Setup Brand-Specific warehouses (e.g., Nike Hub, Levis Hub) in the same city.

## Phase 2: City-Wide Brand Discovery (Serviceability)
*   **Serviceability (`POST /service-availability/discovery`):**
    *   Input: `User City` (e.g., "Delhi").
    *   **Goal:** Answer "Which brands have Quick Commerce operations in this city?" (Catalog-First approach).
    *   Logic: Find all active `quick_commerce` warehouses in the city -> Extract unique Brands.
    *   Output: `ServiceableBrands` List (e.g., `[{ brand: "Nike", warehouseId: 101 }, { brand: "Levis", warehouseId: 102 }]`).
*   **Context:** Frontend receives this list to toggle "Quick" badges on the catalog for any item belonging to these brands.

## Phase 3: The "Mall Experience"
*   **Product Listing (`GET /products`):**
    *   Input: `allowedWarehouseIds` (from Phase 2 Discovery).
    *   Logic: Show "Quick" badge on items that belong to the serviceable brands/warehouses.
*   **Cart Experience:**
    *   **Rule:** A cart can contain items from multiple brands/warehouses.
    *   **Validation:** On "Add to Cart", verify the specific item's brand matches one of the serviceable warehouses for the user's city.

## Phase 4: Checkout & Split Shipments
*   **Checkout Logic:**
    *   **Grouping:** The backend groups cart items by their target `warehouseId`.
    *   **Split Fulfillment:**
        *   Group 1 (Nike): Created as Shipment A -> Assigned to Nike Hub.
        *   Group 2 (Levis): Created as Shipment B -> Assigned to Levis Hub.
    *   **Inventory Rule:** Stock is decremented from the specific warehouse for that group.
    *   **Failure Handling:** If *one* group fails (e.g., Nike OOS), the user is notified to review that specific part of the cart.

## Phase 5: QA
*   **Test:** Multi-Brand Order (Nike + Levis).
*   **Test:** Split Routing (Verify 2 separate logistics requests are generated).

## Future Extensibility
This model naturally supports "Marketplace" logic where vendors ship from different locations. It is the most robust architecture for fashion/apparel.