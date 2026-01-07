# Implementation Plan: Quick Commerce (Store Locking Strategy)

## Goal
Enable Enterprise-grade Quick Commerce by strictly bounding a user session to a single warehouse context. This eliminates "Impossible Routes" and guarantees 100% fulfillability at checkout.

## User Review Required
> [!IMPORTANT]  
> **Invariant**: Once a cart is bound to a `warehouseId`, all subsequent operations (listing, cart, checkout) **MUST** validate against this same ID. No "Hybrid Carts" allowed.

> [!WARNING]  
> **Checkout Failure**: If stock runs out during the session, the checkout will fail gracefully. We explicitly do **not** attempt separate shipments or dynamic rerouting in this MVP to preserve data integrity.

## Proposed Changes

### 1. Database Schema (Phase 1)
#### [MODIFY] [warehouseModel.js](file:///d:/LF-Backend/api/models/warehouseModel.js)
- `type`: ENUM('standard', 'quick_commerce')
- `isQuickEnabled`: BOOLEAN
- `latitude`, `longitude`, `deliveryRadius`

#### [MODIFY] [ordersModel.js](file:///d:/LF-Backend/api/models/ordersModel.js)
- `fulfillmentMode`: ENUM('standard', 'quick')
- `warehouseId`: INTEGER (The single source of truth for execution)

### 2. Core Logic & Safety (Phase 2 & 3)
#### [NEW] [serviceIntegrationController.js](file:///d:/LF-Backend/api/controllers/serviceIntegrationController.js)
- **Endpoint**: `POST /service-availability/quick`
- **Output**: Returns the *Single Best* `warehouseId`.
- **Selection Strategy:** Proximity first, Stock hard constraint.
- **Security Check**: Backend treats this ID as a hint but validates it against the User's Lat/Long on *every* request.

#### [MODIFY] [cartController.js](file:///d:/LF-Backend/api/controllers/cartController.js)
- **Session Locking**: 
    - On `addToCart`: Check if Cart is empty.
    - If Empty: Set `cart.warehouseId = request.warehouseId`.
    - If Not Empty: Verify `cart.warehouseId === request.warehouseId`. If mismatch -> **409 Conflict**.

### 3. Order Processing (Phase 4)
#### [MODIFY] [orderMngServices.js](file:///d:/LF-Backend/api/services/orderMngServices.js)
- **Assumption:** Inventory is warehouse-scoped.
- **Atomic decrement**: `UPDATE inventory SET stock = stock - qty WHERE id = ? AND stock >= qty`
- **Routing**: Directly assign the Cart's locked `warehouseId` to the Order. No complex routing logic needed.

## Verification Plan

### Automated Tests
- **Invariant Test**: Try adding Item A (Warehouse 1) then Item B (Warehouse 2). Assert **409 Error**.
- **Concurrency Test**: Simulate 10 users buying the last item. Assert exactly 1 success, 9 failures.

### Manual Verification
1.  **Context**: Log in, set location to "Zone A".
2.  **Browsing**: verify I *only* see products from Store A.
3.  **Locking**: Try to "hack" the API to add an item from Store B. Verify backend rejection.
4.  **Checkout**: Complete order. Verify DB shows `warehouseId = Store A`.
