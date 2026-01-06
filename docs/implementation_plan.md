# Implementation Plan: Quick Commerce Integration

## Goal
Enable "Quick Delivery" (Hyperlocal) alongside the existing "Standard Delivery" model. The system will determine eligibility based on the user's location relative to "Quick Commerce" warehouses and inventory availability.

## User Review Required
> [!IMPORTANT]  
> **Geospatial Data**: We will need to store Latitude/Longitude for Warehouses to perform radius checks. Ensure the frontend can provide User's Lat/Long or accurate Pincode for mapping.

> [!WARNING]  
> **Order Splitting**: If a cart contains both "Quick" and "Standard" items, they may need to be split into separate shipments or orders. For this MVP, we will treat them as separate Shipments within the same Order structure, leveraging the existing `order_items` flexibility.

## Proposed Changes

### 1. Database Schema Updates
#### [MODIFY] [warehouseModel.js](file:///d:/LF-Backend/api/models/warehouseModel.js)
- Add `type`: ENUM('standard', 'quick_commerce') - Default 'standard'.
- Add `latitude`: FLOAT.
- Add `longitude`: FLOAT.
- Add `deliveryRadius`: INTEGER (in km, e.g., 5, 10).
- Add `startTime`, `endTime`: TIME (for operating hours).

#### [MODIFY] [ordersModel.js](file:///d:/LF-Backend/api/models/ordersModel.js)
- Add `fulfillmentMode`: ENUM('standard', 'quick', 'hybrid') - Default 'standard'.

### 2. Serviceability & Inventory Logic
#### [NEW] [geoUtils.js](file:///d:/LF-Backend/api/utils/geoUtils.js)
- Implement `calculateDistance(lat1, lon1, lat2, lon2)` using Haversine formula.

#### [MODIFY] [serviceIntegrationController.js](file:///d:/LF-Backend/api/controllers/serviceIntegrationController.js)
- **New Endpoint**: `POST /service-availability/hyperlocal`
- **Input**: User Lat/Long + Cart Items.
- **Logic**:
    1. Find all active `quick_commerce` warehouses.
    2. Filter warehouses within `deliveryRadius` of user.
    3. Check if requested items are in stock at these specific "nearby" warehouses.
    4. Return `eligible: true/false` and `estimatedTime`.

### 3. Order Processing Flow
#### [MODIFY] [orderMngServices.js](file:///d:/LF-Backend/api/services/orderMngServices.js)
- In `placeOrderUser`:
    - Check the `fulfillmentMode` from the request.
    - If `quick`, assign the specific `warehouseId` (Hyperlocal store) to the `order_items`.
    - Skip standard Shiprocket flow if using a different Quick Commerce provider, OR use `placeShiprocketHyperlocal` (if supported).

### 4. Back-Office / Admin
#### [MODIFY] [warehouseRoutes.js](file:///d:/LF-Backend/api/routes/warehouseRoutes.js)
- Update validation to accept new lat/long fields.

## Verification Plan

### Automated Tests
- **Unit Test (GeoUtils)**: Verify `calculateDistance` returns correct km for known coordinates.
- **Integration Test (Serviceability)**:
    1. Create a "Quick" warehouse at Loc A with Radius 10km.
    2. Mock User location at Loc B (5km away) -> Should be Eligible.
    3. Mock User location at Loc C (15km away) -> Should be Ineligible.

### Manual Verification
1. **Admin Setup**: 
   - Add a new Warehouse with type `quick_commerce`, Lat/Long, and Radius.
   - Add stock for "Test Product" specifically in this warehouse.
2. **User Flow**:
   - Call `checkServiceAvailability` with coordinates inside the radius.
   - Verify response confirms Quick Delivery.
   - Place an order.
   - Verify in DB that `order_items` are assigned to the Quick Warehouse.
