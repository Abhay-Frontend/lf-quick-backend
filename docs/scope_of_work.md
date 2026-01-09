# Scope of Work (SOW): Enterprise Quick Commerce Integration

## 1. Project Overview
**Project Name:** Quick Commerce Module for LF-Backend
**Objective:** Transform the existing monolithic e-commerce backend to support "Quick Commerce" (Hyperlocal) capabilities specifically tailored for the Apparel/Fashion industry.
**Key Differentiator:** implementation of a **Multi-Brand, Multi-Warehouse** architecture where a single consumer order can be fulfilled dynamically from multiple brand-specific micro-hubs within the same city.

---

## 2. Core Functional Requirements

### 2.1 Dynamic Serviceability Engine (The "Gatekeeper")
*   **Requirement:** System must determine purchase eligibility based on User Location (`City`) and Real-time Inventory in that specific city.
*   **Brand-Driven Resolution:** Serviceability is not generic; it is granular per Brand. Use case: User in "Zone A" may be serviceable for Brand X but not Brand Y.
*   **Deliverable:** `POST /service-availability/quick` endpoint.

### 2.2 Multi-Warehouse Catalog (The "Mall Experience")
*   **Requirement:** Product Listing APIs must filter inventory dynamically based on a "Context List" of eligible warehouses.
*   **Experience:** Users see a unified catalog but "Quick Delivery" tags only appear on items available in their local city hubs.

### 2.3 Split-Shipment Order Processing
*   **Requirement:** The Order Management System (OMS) must support **Split Fulfillment**.
*   **Logic:** A single cart containing items from multiple distinct sources (e.g., Warehouse A and Warehouse B) must be split into:
    *   **Parent Order:** Single transaction for the user.
    *   **Child Shipments:** Multiple logistical requests routed to respective warehouses.
*   **Safety:** Inventory must be decremented atomically per warehouse to prevent overselling.

---

## 3. Technical Architecture Scope

### 3.1 Database & Schema
*   **Warehouses:** Enhanced with `Type` (Standard/Quick), `City`, `Coordinates`, and `Timings`.
*   **Inventory:** Scoped strictly to `WarehouseID`.
*   **Orders:** Enhanced to support `FulfillmentMode` (Standard/Quick) and `WarehouseID` separation.

### 3.2 Geospatial Logic
*   **Scope:** Implementation of Haversine formula (`geoUtils.js`) for **Analytics and ETA Estimation only**.
*   **Exclusion:** Geospatial Radius (e.g., "5km circle") will **NOT** be used as a hard serviceability blocker to support city-wide logic.

---

## 4. Project Phases & Deliverables

| Phase | Module | Deliverables | Status |
| :--- | :--- | :--- | :--- |
| **Phase 1** | **Foundation** | Schema Updates, Admin APIs, Geo Utilities. | ✅ Completed |
| **Phase 2** | **Serviceability** | Generic `checkQuickServiceability` Controller & API. | ⏳ Pending |
| **Phase 3** | **Catalog** | Updated `GET /products` with Warehouse Context filtering. | ⏳ Pending |
| **Phase 4** | **Checkout** | Split-Shipment Logic, Atomic Inventory Decrement, Routing. | ⏳ Pending |
| **Phase 5** | **QA** | Integration Testing & Load Verification. | ⏳ Pending |

---

## 5. Out of Scope (Exclusions)
*   **Dynamic Rider Allocation:** We will trigger the logistics provider (e.g., Shiprocket/Dunzo), but we are *not* building a custom rider dispatch algorithm.
*   **Real-time map tracking:** Frontend map UI implementation is out of backend scope (API returns coordinates/ETA only).
*   **Complex Inventory Balancing:** Automated stock transfer between warehouses is out of scope for MVP.

---

## 6. Acceptance Criteria
1.  **Multi-Source Cart:** Application successfully processes a single order containing items from 2 different Quick Commerce warehouses.
2.  **Accuracy:** System correctly rejects an item if the specific Brand's warehouse in that city is offline or OOS.
3.  **Stability:** No regression on existing Standard Delivery flows.
