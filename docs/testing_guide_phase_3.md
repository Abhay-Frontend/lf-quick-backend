# 🧪 Phase 3 Testing Guide: The "Mall Experience"

This document provides a strictly isolated testing protocol for **Phase 3: Inventory-First Product Discovery**.
It assumes you have executed the **Enterprise Scale Seed** so that real data exists in Delhi, Mumbai, Bangalore, Chennai, and Kolkata.

---

## 📋 1. Prerequisites
*   **Base URL:** `http://localhost:8080`
*   **Auth:** Requires `Authorization: Bearer <TOKEN>` (Login as Admin/User).
*   **Endpoint:** `GET /api/discovery/products`

---

## 🏙️ 2. Core Functional Tests (The "Happy Path")

### Test 2.1: City-Specific Filtering (The "Mall Logic")
**Scenario:** Verify that Delhi users only see products physically sitting in Delhi warehouses.
*   **Request:** `GET /api/discovery/products?city=Delhi`
*   **Expectation:**
    *   `status`: 200 OK
    *   `data.products`: Array of products (Nike, Puma, Zara, H&M...)
    *   `data.products[0].product_variants[0].inventories`: MUST have `warehouseId` belonging to Delhi.

### Test 2.2: The "Unavailable Brand" Check
**Scenario:** Chennai has limited brands (Top 5 only). Brands like **"Fila"** or **"Supreme"** might NOT be in Chennai.
*   **Request:** `GET /api/discovery/products?city=Chennai`
*   **Expectation:**
    *   Verify the list **EXCLUDES** brands that are not serviced in Chennai.
    *   Compare count with Delhi (Delhi should have more).

### Test 2.3: Zero Results (Non-Serviceable City)
**Scenario:** User is in a city we don't serve.
*   **Request:** `GET /api/discovery/products?city=Antarctica`
*   **Expectation:**
    *   `status`: 200 OK
    *   `data.products`: `[]` (Empty Array)
    *   **Note:** Do NOT accept 404. It must be a valid empty response.

---

## 🛡️ 3. Security & Stability Tests (Edge Cases)

### Test 3.1: DoS Protection (Limit Cap)
**Scenario:** Malicious user tries to fetch 1 Million rows to crash the DB.
*   **Request:** `GET /api/discovery/products?city=Delhi&limit=1000000`
*   **Expectation:**
    *   System **forces** `limit` down to **100**.
    *   Response `pagination.limit`: `100`.
    *   Response `products.length`: 100 max.

### Test 3.2: Negative Inputs (Crash prevention)
**Scenario:** User sends invalid page numbers.
*   **Request:** `GET /api/discovery/products?city=Delhi&page=-5&limit=-20`
*   **Expectation:**
    *   System defaults to `page=1`, `limit=1` (or min safe value).
    *   Server does **NOT** crash.

### Test 3.3: Case Insensitivity
**Scenario:** User types messy input.
*   **Request:** `GET /api/discovery/products?city=dElHi`
*   **Expectation:**
    *   Identical result to "Delhi". (Normalization works).

---

## 📄 4. JSON Data Contract (Reference)

Use this to valid the **Response Shape**. The payload must be **Lightweight**.

**Expected JSON Structure:**
```json
{
    "code": 200,
    "status": "success",
    "message": "Serviceable Products Retrieved",
    "data": {
        "products": [
            {
                "id": 101,
                "title": "Nike Red Shoes 42",
                "shortDescription": null,
                "brandId": 1,
                "slug": "nike-red-shoes-42",
                "imageUrls": ["..."],
                "mrp": null,
                "basePrice": 3500,
                "product_variants": [
                    {
                        "id": 501,
                        "title": "Standard",
                        "price": 3500,
                        "inventories": [
                            {
                                "availableStock": 45
                            }
                        ]
                    }
                ]
            }
        ],
        "pagination": {
            "total": 500,
            "page": 1,
            "limit": 20,
            "totalPages": 25
        }
    }
}
```

**❌ Forbidden Fields (Must NOT be present):**
*   `createdAt`, `updatedAt` (Clutter)
*   `warehouseId` (Leak details) - *Note: We expose it in `inventories` for debugging now, but in Prod this might be hidden.*
*   `vendorId` (Internal)

---

## 🛠️ 5. Troubleshooting

**"I see no products?"**
1.  Did you run `node scripts/data-fixes/seedScaleData.js`?
2.  Is your Auth Token valid?
3.  Are the Products `isActive: true`?

**"I see duplicates?"**
*   The API uses `distinct: true` on the main query. You should see Unique Products.
*   However, a Product may have *multiple* inventory records (one per warehouse) inside `product_variants.inventories`. This is correct.

