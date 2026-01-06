# The LF-Backend: Comprehensive System Overview

This document provides a "Theory of Everything" visual analysis of the LF-Backend codebase. It connects every major component, API, and database model to show exactly how the system works.

## 1. Global System Architecture (The Big Picture)
This diagram shows how the Express Server acts as the central hub, integrating with the Database, External APIs (Razorpay, Shiprocket), and supporting services (Cron, S3).

```mermaid
graph TB
    subgraph "External World"
        UserApp[User App / Web]
        AdminPanel[Admin / Brand Panel]
        Shopify[Shopify Store]
        Razorpay[Razorpay Payment Gateway]
        Shiprocket[Shiprocket Logistics]
        AWS[AWS S3]
        SES[AWS SES Email]
    end

    subgraph "LF-Backend (Node.js/Express)"
        direction TB
        Entry[app.js]
        
        subgraph "Core Layers"
            Router[API Routes (api/routes/index.js)]
            Controllers[Controllers Layer]
            Services[Services Layer (Business Logic)]
            Models[Sequelize Models]
        end
        
        subgraph "Background Tasks"
            Cron[Cron Jobs (app.js)]
            ShopifySync[Shopify Product Sync]
        end

        Entry --> Router
        Router --> Controllers
        Controllers --> Services
        Services --> Models
        
        Cron --> ShopifySync
        ShopifySync --> Services
    end

    subgraph "Data Storage"
        DB[(PostgreSQL Database)]
    end

    %% Connections
    UserApp -->|HTTPS| Entry
    AdminPanel -->|HTTPS| Entry
    Shopify -->|Webhooks/API| ShopifySync
    
    Services -->|verifySignature| Razorpay
    Services -->|pushOrder| Shiprocket
    Services -->|uploadFile| AWS
    Services -->|sendEmail| SES
    
    Models <-->|SQL| DB
```

---

## 2. The "Mega-Map" of API Endpoints
A comprehensive taxonomy of all available API routes, grouped by their functional domain.

```mermaid
mindmap
  root((LF-Backend API))
    Auth
      POST /auth/register
      POST /auth/login
      POST /auth/refresh-token
      POST /auth/verify-otp
      DELETE /auth/account/:id
    Products
      GET /products (Filterable)
      GET /products/:id
      POST /products (Admin)
      PUT /products/status
      Services: Search, Inventory Check
    Cart
      POST /cart/add
      GET /cart/:userId
      DELETE /cart/remove
      POST /cart/sync (Guest->User)
    Orders
      POST /orders/initiate-payment
      POST /orders/place (Confirm)
      GET /orders/history/:userId
      GET /orders/admin/history
      POST /orders/return
      POST /orders/exchange
    Profile
      GET /profile/:id
      PUT /profile/:id
      GET /wishlist/:userId
    Brands & Vendors
      GET /brands
      POST /brands (Onboarding)
      GET /vendor/profile
      POST /vendor/update
    Logistics
      GET /warehouse
      POST /warehouse/add
      GET /service-availability (Pincode)
    CMS / Marketing
      GET /blogs
      POST /blogs
      GET /banners
      POST /push-campaign
```

---

## 3. Core Business Process: "The User Journey"
This flowchart traces the data path for the most critical user actions: **Auth -> Browse -> Cart -> Checkout -> Delivery**.

```mermaid
flowchart TD
    %% Nodes
    Start((User Opens App))
    AuthCheck{Has Token?}
    Login[Login / OTP]
    Browse[Browse Products]
    AddToCart[Add to Cart]
    InvCheck1{Stock Available?}
    CartDB[(Cart Table)]
    Checkout[Proceed to Pay]
    Address[Select Address]
    InitPay[Initiate Payment (Razorpay)]
    PaySuccess{Payment Success?}
    StockDed[Deduct Stock (Warehouse Specific)]
    OrderDB[(Orders Table)]
    Ledger[Create Financial Ledger]
    Ship[Push to Shiprocket]
    Email[Send Confirmation Email]
    Deliver[Delivery & Tracking]

    %% Flow
    Start --> AuthCheck
    AuthCheck -- No --> Login
    AuthCheck -- Yes --> Browse
    Login --> Browse
    
    Browse --> AddToCart
    AddToCart --> InvCheck1
    InvCheck1 -- No --> Error(Out of Stock Msg)
    InvCheck1 -- Yes --> CartDB
    
    CartDB --> Checkout
    Checkout --> Address
    Address --> InitPay
    InitPay --> PaySuccess
    
    PaySuccess -- Fail --> Retry(Retry Payment)
    PaySuccess -- Success --> StockDed
    
    StockDed --> OrderDB
    OrderDB --> Ledger
    OrderDB --> Ship
    
    Ship --> Email
    Email --> Deliver
    
    subgraph "Complex Logic Zone"
    StockDed
    Ledger
    Ship
    end
    
    style StockDed fill:#f9f,stroke:#333
    style Ledger fill:#f9f,stroke:#333
    style Ship fill:#f9f,stroke:#333
```

---

## 4. Admin & Operations Flow: "The Product Lifecycle"
How a product gets into the system, is managed, and eventually returned.

```mermaid
sequenceDiagram
    participant Admin
    participant Svc as ProductService
    participant S3 as AWS S3
    participant DB as Database
    participant Ware as Warehouse
    participant User
    participant Logistic as Shiprocket

    Note over Admin, DB: 1. Product Onboarding
    Admin->>Svc: Create Product (Info, Price, Variants)
    Svc->>S3: Upload Images (Main + Variant)
    S3-->>Svc: Image URLs
    Svc->>DB: Insert Product & Variants
    Svc->>DB: Insert Inventory (Mapped to Warehouse)
    DB-->>Admin: Product Live

    Note over User, DB: 2. Purchase & Fulfillment
    User->>Svc: Buy Item
    Svc->>DB: Decrement Stock (Warehouse Specific)
    Svc->>DB: Create Financial Ledger (Vendor Payout Calc)
    
    Note over User, Logistic: 3. Post-Delivery (Return/Exchange)
    User->>Svc: Request Return (Reason, Photo)
    Svc->>DB: Mark Item 'Return Requested'
    Svc->>Logistic: Schedule Reverse Pickup
    Logistic-->>Svc: Pickup Scheduled
    Svc-->>User: "Pickup by Tuesday"
    
    Note over Admin, DB: 4. Settlement
    Admin->>Svc: View Financial Ledger
    Svc->>DB: Calculate Net Payable (Price - Comm - Tax)
    Svc-->>Admin: "Pay Vendor X ₹500"
```

---

## 5. The Data Universe (Complete ERD)
A massive Entity Relationship Diagram showing all major tables and their foreign key connections.

```mermaid
erDiagram
    Users ||--o{ UserAddresses : has
    Users ||--o{ Orders : places
    Users ||--o{ Cart : has
    Users ||--o{ Wishlist : has
    Users ||--o{ Reviews : writes
    
    Brands ||--o{ Products : owns
    Brands ||--o{ Vendors : authorized
    Brands ||--o{ ReturnPolicy : sets
    
    Vendors ||--o{ FinancialLedger : earns
    
    Products ||--o{ ProductVariants : has
    Products ||--o{ Reviews : gets
    Products ||--o{ ProductSizeCharts : has
    
    ProductVariants ||--o{ Inventories : stock_at
    ProductVariants ||--o{ Cart : item
    ProductVariants ||--o{ OrderItems : item
    
    Warehouse ||--o{ Inventories : stores
    
    Orders ||--o{ OrderItems : contains
    Orders ||--o{ Payments : paid_via
    Orders ||--o{ OrderAddress : shipped_to
    
    OrderItems ||--o{ FinancialLedger : accounts_for
    OrderItems ||--o{ ReturnOrders : returned_in
    OrderItems ||--o{ ExchangeOrders : exchanged_in
    
    %% Key Entities Detail
    Users {
        int idPK
        string email
        string phone
        string role "Admin/User/Vendor"
    }
    
    Products {
        int idPK
        string title
        float basePrice
        int brandIdFK
        bool isFeatured
    }
    
    ProductVariants {
        int idPK
        string sku
        string color
        string size
    }
    
    Inventories {
        int idPK
        int variantIdFK
        int warehouseIdFK
        int availableStock
    }
    
    Orders {
        int idPK
        float totalAmount
        string status "Pending/Confirmed/Delivered"
    }
    
    FinancialLedger {
        int idPK
        float commissionEarned
        float netPayableToVendor
        string settlementStatus
    }
```
