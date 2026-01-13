# Enterprise Verification Protocol: Quick Commerce (Phase 1, 2 & 3)

This document outlines the strict validation steps to certify the **Data Architecture (Phase 1)** and **Brand Discovery Engine (Phase 2)**.

## 📋 Prerequisites
*   **Environment:** Local (`npm run dev`)
*   **Tooling:** Postman or Curl (Git Bash / PowerShell)

---

## 🔐 Step 1: Authentication (Generate Token)
Before accessing any protected endpoints, you must authenticate as an **Administrator**.

*   **Endpoint:** `POST /api/auth/sign-in`
*   **Objective:** Obtain a valid `Bearer Token`.

**Request (Curl):**
```bash
curl -X POST http://localhost:8080/api/auth/sign-in \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@lafetch.com",
    "password": "123456"
}'
```

**Success Criteria:**
*   Returns `200 OK`.
*   Response contains `"token"`.
*   **Action:** Copy the token string (e.g., `eyJ...`). You will use it as `Authorization: Bearer <TOKEN>` for all subsequent steps.

---

## 🏗️ Step 2: Verify Phase 1 (Data & Schema)
Verify that the system correctly handles Quick Commerce Warehouse data.

### 2.1 Validate Seeded Warehouses
Ensure the warehouses (Delhi, Mumbai, Bangalore) exist and are flagged correctly.

**Endpoint:** `GET /api/warehouses`
**Objective:** Confirm `type: "quick_commerce"` and `isQuickEnabled: true`.

**Request (Curl):**
```bash
curl -X GET http://localhost:8080/api/warehouses \
  -H "Authorization: Bearer <YOUR_TOKEN>"
```

**Success Criteria:**
*   Returns List of Warehouses.
*   Find `"Nike Delhi Hub"`: Check `type` is `"quick_commerce"`.
*   Find `"Nike Mumbai Flagship"`: Check `type` is `"quick_commerce"`.

---

## 🚀 Step 3: Verify Phase 2 (Brand Discovery Engine)
Verify the "Catalog-First" Serviceability Logic.

### 3.1 Positive Case: Delhi (Multi-Warehouse Deduplication)
Delhi has **2** warehouses (Hub + Dwarka). The API must return **1** unique Brand (Nike).

**Endpoint:** `GET /api/discovery/brands?city=Delhi`

**Request (Curl):**
```bash
curl -X GET "http://localhost:8080/api/discovery/brands?city=Delhi" \
  -H "Authorization: Bearer <YOUR_TOKEN>"
```

**Success Criteria:**
*   **Status:** `200 OK`
*   **Data:** Array containing `{ name: "Nike" }`.
*   **Logic Check:** Ensure "Nike" appears **only once** (Deduplication verifies Service Layer logic).

### 3.2 Positive Case: Mumbai (New Territory)
Mumbai has 1 warehouse.

**Request:** `GET ...?city=Mumbai`
**Success Criteria:** Returns `[{ "name": "Nike" }]`.

### 3.3 Normalization Check (Case Insensitivity)
Test system robustness against user input variance.

**Request:** `GET ...?city=delhi` (lowercase)
**Success Criteria:** Returns same result as 3.1. (Verifies `normalizeCity` utility).

### 3.4 Negative Case (Non-Serviceable Area)
Test a city with no Quick Commerce presence (e.g., Chennai).

**Request:** `GET ...?city=Chennai`
**Success Criteria:**
*   **Status:** `200 OK` (Not 404/500).
*   **Data:** `[]` (Empty Array). (Verifies Graceful Degradation).

---

## 🛍️ Step 4: Verify Phase 3 (The "Mall Experience")
Verify the Inventory-First Product Discovery.

### 4.1 Positive Case: Delhi Products
**Endpoint:** `GET /api/discovery/products?city=Delhi`
**Expected:**
*   Products from Nike, Puma, Zara.
*   **Adidas should be absent** (No warehouse in Delhi).

**Request (Curl):**
```bash
curl -X GET "http://localhost:8080/api/discovery/products?city=Delhi" \
  -H "Authorization: Bearer <YOUR_TOKEN>"
```

### 4.2 Positive Case: Mumbai Products
**Endpoint:** `GET /api/discovery/products?city=Mumbai`
**Expected:** 
*   Products from Nike, Adidas.
*   **Puma should be absent**.

### 4.3 Scalability & Security Test
**Test:** Try to break the system with invalid inputs.

**Request (Pagination & Limits):**
`GET ...?city=Delhi&page=1&limit=1000`

**Success Criteria:**
*   Returns `200 OK`.
*   Check `pagination.limit` in response. It should be **100** (System enforced cap), NOT 1000.
*   This proves DoS protection is active.

---

## ✅ Sign-Off Checklist
- [ ] Auth Token Generated
- [ ] Warehouse Metadata Verified (Type: Quick)
- [ ] Discovery (Delhi) returns Nike (Deduplicated)
- [ ] Discovery (Mumbai) returns Nike
- [ ] Discovery (Chennai) returns Empty
- [ ] **Phase 3:** Product List matches City Inventory (Delhi vs Mumbai)
- [ ] **Phase 3:** Security Guards active (Limit capped at 100)
