# Backend API Wire Diagrams

This document contains Mermaid diagrams visualizing the backend architecture, API structure, detailed flow sequences, and data models of the `LF-Backend` system.

## 1. High-Level System Architecture

This diagram illustrates the layered architecture of the backend, following the MVC (Model-View-Controller) pattern with an added Service layer for business logic.

```mermaid
graph TD
    Client[Client App / Frontend]
    
    subgraph "Express Server (app.js)"
        Middleware[Global Middleware<br/>(CORS, BodyParser, Auth)]
        Router[Main Router<br/>(api/routes/index.js)]
        
        Client -->|HTTP Request| Middleware
        Middleware --> Router
    end
    
    subgraph "API Layer"
        CartRoute[Cart Routes]
        ProductRoute[Product Routes]
        AuthRoute[Auth Routes]
        OrderRoute[Order Routes]
        OtherRoutes[Other Routes...]
        
        Router -->|/auth| AuthRoute
        Router -->|/products| ProductRoute
        Router -->|/cart| CartRoute
        Router -->|/orders| OrderRoute
        Router -->|...| OtherRoutes
    end
    
    subgraph "Controller Layer"
        CartCtrl[Cart Controller]
        ProductCtrl[Product Controller]
        AuthCtrl[Auth Controller]
        OrderCtrl[Order Controller]
        
        CartRoute -->|Call| CartCtrl
        ProductRoute -->|Call| ProductCtrl
        AuthRoute -->|Call| AuthCtrl
        OrderRoute -->|Call| OrderCtrl
    end
    
    subgraph "Service Layer (Business Logic)"
        CartSvc[Cart Service]
        ProductSvc[Product Service]
        AuthSvc[Auth Service]
        OrderSvc[Order Service]
        
        CartCtrl -->|Delegate| CartSvc
        ProductCtrl -->|Delegate| ProductSvc
        AuthCtrl -->|Delegate| AuthSvc
        OrderCtrl -->|Delegate| OrderSvc
    end
    
    subgraph "Data Access Layer (Sequelize Models)"
        CartModel[(Cart Model)]
        ProductModel[(Product Model)]
        UserModel[(User Model)]
        OrderModel[(Order Model)]
        
        CartSvc -->|Query| CartModel
        CartSvc -->|Query| ProductModel
        ProductSvc -->|Query| ProductModel
        AuthSvc -->|Query| UserModel
        OrderSvc -->|Query| OrderModel
    end
    
    CartModel -.->|SQL| DB[(PostgreSQL Database)]
    ProductModel -.->|SQL| DB
    UserModel -.->|SQL| DB
    OrderModel -.->|SQL| DB
```

## 2. API Route Map

A consolidated view of the available API endpoints organized by domain.

```mermaid
mindmap
  root((API Routes))
    Auth
      (POST) /auth/register
      (POST) /auth/login
    Products
      (GET) /products
      (GET) /products/:id
      (POST) /products
    Cart
      (POST) /cart/add-to-cart
      (GET) /cart/cart-items/:userId
      (DELETE) /cart/cart-item
      (POST) /cart/sync
    Orders
      (POST) /orders/create
      (GET) /orders/:userId
    Users
      (GET) /profile/:id
      (PUT) /profile/:id
    Brands
      (GET) /brands
    Categories
      (GET) /categories
    Wishlist
      (GET) /wishlist/:userId
      (POST) /wishlist/add
```

## 3. Sequence Diagram: Add Item to Cart

Detailed interaction flow for the `POST /api/add-to-cart` endpoint, showing the propagation of the request through the layers.

```mermaid
sequenceDiagram
    autonumber
    actor User as Client
    participant API as Express Router (/api/add-to-cart)
    participant Auth as AuthMiddleware
    participant Ctrl as CartController
    participant Svc as CartService
    participant CModel as CartModel
    participant DB as Database

    User->>API: POST /api/add-to-cart (userId, productId, variantId)
    API->>Auth: isAuthorized()
    
    alt Not Authorized
        Auth-->>User: 401 Unauthorized
    else Authorized
        Auth->>Ctrl: addToCart(req, res)
        Ctrl->>Svc: addToCartUser(payload)
        
        Svc->>CModel: findOne({userId, productId, variantId})
        CModel->>DB: SELECT * FROM carts WHERE ...
        DB-->>CModel: Result (null or existing item)
        CModel-->>Svc: existingCartItem
        
        alt Item Already Exists
            Svc-->>Ctrl: RejectResponse (409 Conflict)
            Ctrl-->>User: 409 Conflict "Already in cart"
        else Item Is New
            Svc->>CModel: create({userId, productId, variantId})
            CModel->>DB: INSERT INTO carts ...
            DB-->>CModel: New Cart Instance
            CModel-->>Svc: result
            Svc-->>Ctrl: SuccessResponse (201 Created)
            Ctrl-->>User: 201 Created "Item added"
        end
    end
```

## 4. Entity Relationship Diagram (ERD)

Data models and their relationships, focusing on the core e-commerce flow inferred from the codebase.

```mermaid
erDiagram
    Users ||--o{ Cart : "has items in"
    Users ||--o{ Orders : "places"
    Users ||--o{ UserProfile : "has"
    
    Products ||--o{ Cart : "is in"
    Products ||--o{ OrderItems : "is in"
    Products ||--o{ ProductVariants : "has"
    
    Brands ||--o{ Products : "manufactures"
    Vendors ||--o{ Products : "supplies"
    Categories ||--o{ Products : "classifies"
    
    Cart {
        int id PK
        int userId FK
        int productId FK
        int variantId FK
        enum status "active, ordered, removed"
    }

    Products {
        int id PK
        string title
        string type
        int brandId FK
        int vendorId FK
        float basePrice
        float mrp
        boolean isFeatured
    }

    ProductVariants {
        int id PK
        int productId FK
        string sku
        string size
        string color
        int stock
    }

    Users {
        int id PK
        string email
        string phone
        string role
    }

    Orders {
        int id PK
        int userId FK
        float totalAmount
        string paymentStatus
        string orderStatus
    }
```
