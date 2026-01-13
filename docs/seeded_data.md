# Seeded Data Reference

This document tracks the test data currently available in your local database.

## 1. Authentication
*   **Role:** Admin
*   **Email:** `admin@lafetch.com`
*   **Password:** `123456`

---

## 2. Brands
| ID | Brand |
| :--- | :--- |
| **1** | Nike |
| **2** | Puma |
| **3** | Adidas |
| **4** | Zara |

---

## 3. Warehouses (Quick Commerce)

**Delhi**
*   `Nike Delhi Hub` (Nike) - *Serviceable*
*   `Puma Delhi Store` (Puma) - *Serviceable*
*   `Zara Delhi Store` (Zara) - *Serviceable*

**Mumbai**
*   `Nike Mumbai Flagship` (Nike) - *Serviceable*
*   `Adidas Mumbai Store` (Adidas) - *Serviceable*

**Bangalore**
*   `Nike Bangalore Hub` (Nike) - *Serviceable*
*   `Puma Bangalore Hub` (Puma) - *Serviceable*
*   `Zara Bangalore Store` (Zara) - *Serviceable*

---

## 4. "Mix and Match" Scenarios (Phase 2 Testing)

### 📍 Delhi
*   **Query:** `GET /api/discovery/brands?city=Delhi`
*   **Expected:** Nike, Puma, Zara

### 📍 Mumbai
*   **Query:** `GET /api/discovery/brands?city=Mumbai`
*   **Expected:** Nike, Adidas
*   *(Puma & Zara should be MISSING)*

### 📍 Bangalore
*   **Query:** `GET /api/discovery/brands?city=Bangalore`
*   **Expected:** Nike, Puma, Zara
*   *(Adidas should be MISSING)*

---

## 5. Products (Phase 3 Prep)
Each brand has 1 product with inventory in their respective warehouses.
*   **Nike:** Air Jordan 1
*   **Puma:** Nitro Running
*   **Adidas:** Yeezy 350
*   **Zara:** Floral Summer Dress
