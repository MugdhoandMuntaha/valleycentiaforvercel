# ValleyCentia: OMS Panel Architecture & Technical Context

> **Target Audience**: AI Agents and Engineers working on the ValleyCentia Order Management System (OMS).  
> **Repository Root**: `F:\valleycentia1\oms-panel`  
> **Primary Stack**: Next.js 16 (App Router + Turbopack), React 19, TypeScript 5, Tailwind CSS 4, MongoDB (Mongoose 8), NextAuth 4.  
> **Default Port**: `3002` (`http://localhost:3002`)  
> **Test Suite**: 90/90 automated tests passing (`oms-panel/tests/*.test.mjs`)

---

## 1. System Topology & Workspace Context

ValleyCentia operates as a multi-app monorepo where three independent Next.js applications share a single MongoDB Atlas database cluster, unified schemas, and real-time cache revalidation:

```mermaid
flowchart TD
    subgraph Users["End Users & Operators"]
        Customer["Customer Browser\n(Mobile & Desktop)"]
        FulfillmentTeam["Warehouse, Support & Logistics Staff"]
        AdminUser["Super Admin / Catalog Manager"]
    end

    subgraph Applications["Next.js Applications"]
        Storefront["1. Storefront (Root)\nPort: 3000 | Path: src/"]
        AdminPanel["2. Admin Panel\nPort: 3001 | Path: admin-panel/"]
        OMSPanel["3. OMS Panel (This App)\nPort: 3002 | Path: oms-panel/"]
    end

    subgraph SharedData["Database Layer"]
        MongoDB[("MongoDB Atlas Database\nShared Cluster")]
    end

    subgraph SyncEngine["Cache & Event Synchronization"]
        RevalidateAPI["Storefront Cache Invalidation\nPOST :3000/api/revalidate"]
    end

    subgraph ExternalServices["Third-Party APIs & Gateways"]
        PathaoCommerce["Pathao Commerce v2 API\n(commerce-api.pathao.com)"]
        Steadfast["Steadfast Courier API\n& Webhooks"]
        TwilioSMS["Twilio SMS & WhatsApp\nGateway"]
        GreenwebSMS["Greenweb BD SMS\nGateway"]
    end

    Customer --> Storefront
    AdminUser --> AdminPanel
    FulfillmentTeam --> OMSPanel

    Storefront --> MongoDB
    AdminPanel --> MongoDB
    OMSPanel --> MongoDB

    OMSPanel --> PathaoCommerce
    OMSPanel --> Steadfast
    OMSPanel --> TwilioSMS
    OMSPanel --> GreenwebSMS

    OMSPanel -- "notifyStorefront(['orders', 'products'])" --> RevalidateAPI
    RevalidateAPI --> Storefront
```

### The Three Applications Comparison

| Application | Path | Port | Auth Mechanism | Primary Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Storefront** | `src/` (root) | `3000` | Clerk (`@clerk/nextjs`) | Customer browsing, cart, checkout (COD/SSLCommerz), loyalty rewards, review gallery. |
| **Admin Panel** | `admin-panel/` | `3001` | NextAuth (JWT / Credentials) | Catalog management (products, categories, brands, inventory), promo banners, CMS. |
| **OMS Panel** | `oms-panel/` | `3002` | NextAuth (JWT / Credentials) | **Order fulfillment, 1-click courier dispatch, fraud scoring, parcel scanning, SMS alerts, auto-assign.** |

---

## 2. Directory Layout & App Router Structure

```text
oms-panel/
├── src/
│   ├── app/
│   │   ├── admin/
│   │   │   ├── layout.tsx                      # App shell: Sidebar, live OrderAlertsBell, auth guard
│   │   │   ├── page.tsx                        # Dashboard: Revenue KPIs, status counters, recent orders
│   │   │   ├── orders/
│   │   │   │   ├── page.tsx                    # Centralized Orders Command Center (Server Component)
│   │   │   │   ├── OrdersCommandCenterClient.tsx # High-density orders table with 1-click Zap courier booking
│   │   │   │   ├── scan/
│   │   │   │   │   ├── page.tsx                # Parcel QR / Barcode Scanner server page
│   │   │   │   │   └── ParcelScanClient.tsx    # Camera & Handheld USB scanner, handover & return intake
│   │   │   │   ├── handover/
│   │   │   │   │   └── print/
│   │   │   │   │       └── page.tsx            # Printable Courier Handover Manifest & Rider Signatures
│   │   │   │   ├── [id]/
│   │   │   │   │   ├── page.tsx                # Order details: items, address, status machine, tracking
│   │   │   │   │   └── invoice/
│   │   │   │   │       └── page.tsx            # Printable A4 tax invoice & PDF generation (jspdf)
│   │   │   │   ├── new/
│   │   │   │   │   └── page.tsx                # Manual order creation form
│   │   │   │   └── print/
│   │   │   │       └── page.tsx                # Bulk packing slip / invoice printer
│   │   │   ├── couriers/
│   │   │   │   ├── page.tsx                    # Courier Shipments & Dispatch server page
│   │   │   │   └── CourierShipmentsClient.tsx  # Product shipment tracking, live API sync & JSON inspector
│   │   │   ├── guard/
│   │   │   │   ├── page.tsx                    # Order Guard server page
│   │   │   │   └── OrderGuardClient.tsx        # Rate limiting, duplicate cooldown, IP/Phone blacklist
│   │   │   ├── incomplete/
│   │   │   │   └── page.tsx                    # Abandoned / incomplete cart recovery list
│   │   │   ├── analytics/
│   │   │   │   └── page.tsx                    # Sales analytics (15-day revenue, district breakdown)
│   │   │   └── settings/
│   │   │       └── notifications/
│   │   │           └── page.tsx                # SMS/WhatsApp provider config, templates, test sender
│   │   ├── api/
│   │   │   ├── admin/orders/
│   │   │   │   ├── stream/route.ts             # Server-Sent Events (SSE) for real-time new order alerts
│   │   │   │   └── poll/route.ts               # Fallback long-polling for real-time order alerts
│   │   │   ├── cron/
│   │   │   │   ├── courier-sync/route.ts       # Automated courier tracking polling cron
│   │   │   │   ├── auto-assign/route.ts        # Round-robin staff workload balancing cron
│   │   │   │   └── notifications-retry/route.ts # Transactional SMS retry worker cron
│   │   │   ├── webhooks/courier/
│   │   │   │   └── [provider]/route.ts         # HMAC-SHA256 authenticated Pathao & Steadfast webhooks
│   │   │   └── auth/
│   │   │       ├── [...nextauth]/route.ts      # NextAuth handlers
│   │   │       ├── register/route.ts           # Staff account registration
│   │   │       └── profile/route.ts            # Admin profile update
│   │   ├── auth/
│   │   │   └── page.tsx                        # Admin sign-in screen
│   │   ├── globals.css                         # OMS theme variables & print media rules
│   │   └── layout.tsx                          # Root HTML shell & AuthContext provider
│   ├── components/
│   │   └── admin/
│   │       └── OrderAlertsBell.tsx             # Audio chime & toast order notification listener
│   └── lib/
│       ├── mongodb.ts                          # Mongoose connection cache singleton
│       ├── sync.ts                             # notifyStorefront() cross-app revalidation client
│       ├── auth.ts                             # NextAuth configuration options
│       ├── AuthContext.tsx                     # NextAuth SessionProvider wrapper
│       ├── sanitize.ts                         # Input sanitization against NoSQL injection
│       ├── couriers/
│       │   ├── types.ts                        # ICourierAdapter, BookParcelPayload, CourierStatusResult
│       │   ├── config.ts                       # Environment config, mode switches (live/sandbox/mock)
│       │   ├── index.ts                        # Courier adapter registry
│       │   ├── pathao.ts                       # Pathao Commerce v2 API adapter (commerce-api.pathao.com)
│       │   ├── steadfast.ts                    # Steadfast courier adapter
│       │   ├── redx.ts                         # RedX courier adapter
│       │   ├── carrybee.ts                     # Carrybee courier adapter
│       │   └── normalizers/                    # Status normalizers for each courier
│       ├── fraud/
│       │   ├── score.ts                        # 0–100 risk scoring algorithm
│       │   ├── service.ts                      # CustomerRisk caching and evaluation service
│       │   ├── phone.ts                        # Bangladesh phone normalizer and operator validator
│       │   ├── multiCourier.ts                 # 5-courier delivery history aggregator
│       │   └── orderGuard.ts                   # Velocity limiter, duplicate cooldown, blacklist engine
│       ├── notifications/
│       │   ├── service.ts                      # Transactional notification queue & dispatcher
│       │   ├── providers/
│       │   │   ├── types.ts                    # ISmsProvider interface
│       │   │   ├── registry.ts                 # Provider factory (twilio, greenweb, mock)
│       │   │   ├── twilio.ts                   # Twilio SMS & WhatsApp provider (E.164 BD normalizer)
│       │   │   └── greenweb.ts                 # Greenweb Bangladesh SMS provider
│       │   └── segmentCalculator.ts            # GSM-7 vs Unicode Bangla segment & cost calculator
│       ├── db/
│       │   └── omsQueries.ts                   # Server Actions for all OMS operational features
│       └── models/                             # Mongoose models (Order, CourierEvent, CustomerRisk, etc.)
├── tests/                                      # 81 automated tests (Node test runner via tsx)
├── .env.local                                  # Local secrets & API tokens
├── package.json
└── tsconfig.json
```

---

## 3. Core Pages & Feature Specifications

### 3.1 Orders Command Center (`/admin/orders`)
- **Location**: `oms-panel/src/app/admin/orders/page.tsx` & `OrdersCommandCenterClient.tsx`
- **Capabilities**:
  - **High-Density Table**: Custom professional layout matching ValleyCentia design tokens (`var(--color-bg)`, `var(--color-accent)`).
  - **Status Counters Bar**: Pending, Incomplete, On Hold, Confirmed, Shipped, Delivered, Returning, Return Received, Return Missing.
  - **Bulk Status Updates**: Transition up to 50 orders simultaneously with batch notes.
  - **1-Click Courier Booking (⚡ Zap)**: Click the Zap button on any confirmed order to instantly book it to Pathao Commerce or Steadfast; automatically populates consignment ID and tracking URL without leaving the table.
  - **Follow-up Reminders**: Automated callback scheduler for On Hold and Scheduled orders. Overdue callbacks automatically sort to the top of the queue with visual badges.
  - **Visual Fraud Risk Indicators**: Green (Low: 0–30), Yellow (Medium: 31–60), and Red (High: 61–100) risk pills with detailed score breakdown popover.
  - **Round-Robin Staff Assignment**: Auto-assigns orders to active staff based on least open workload.

### 3.2 Courier Shipments & Live Dispatch (`/admin/couriers`)
- **Location**: `oms-panel/src/app/admin/couriers/page.tsx` & `CourierShipmentsClient.tsx`
- **Capabilities**:
  - **Product Parcel Tracking**: Displays each order's product thumbnail, product title, variant/size, SKU, quantity, and unit price.
  - **Selectable Partner Tabs**: Filter shipments by `All Couriers`, `Pathao Commerce` (with live Store ID 75465 connection indicator), `Steadfast`, `RedX`, and `Carrybee`.
  - **Live Delivery State Badges**: Real-time status from courier (`Accepted`, `In Transit`, `Delivered`, `Returning`).
  - **1-Click Live Sync (⚡)**: Directly queries Pathao Commerce's `GET /api/v2/orders/:id` endpoint on demand, updates delivery state, and logs `CourierEvent`.
  - **Raw API Response Inspector (📄)**: Modal displaying the exact live JSON response, HTTP status code, latency (ms), and endpoint from the delivery partner.
  - **Direct API Diagnostic Console**: Interactive drawer to ping courier endpoints, fetch Pathao active stores & warehouses, or test track any consignment ID without an order.

### 3.3 Parcel QR / Barcode Scanner & Handover (`/admin/orders/scan`)
- **Location**: `oms-panel/src/app/admin/orders/scan/page.tsx` & `ParcelScanClient.tsx`
- **Capabilities**:
  - **Dual Scanner Input**: Supports device camera (HTML5 QR Scanner) or high-speed handheld USB/Bluetooth barcode guns.
  - **Courier Handover Workflow**: Scanning an order auto-advances its status from `confirmed`/`processing` to `shipped` and adds it to the active manifest.
  - **Return Intake Workflow**: Scanning returned parcels records return condition notes and transitions status to `return_received`.
  - **Printable Handover Manifest (`/admin/orders/handover/print`)**: Generates an A4 manifest of handed-over parcels with summary counts and rider signature lines.

### 3.4 Order Guard & Fraud Prevention (`/admin/guard`)
- **Location**: `oms-panel/src/app/admin/guard/page.tsx` & `OrderGuardClient.tsx`
- **Capabilities**:
  - **Phone Velocity Limit**: Restricts repeated orders from the same phone number within a rolling timeframe.
  - **Duplicate Cooldown**: Places repeated identical orders on hold within a cooldown window (e.g. 15 minutes).
  - **Value & Quantity Caps**: Maximum allowed cart value and max item count per order.
  - **Blacklist Manager**: Active blocking of abusive phone numbers and IP addresses with automatic TTL expiration and hit tracking.
  - **Multi-Courier Aggregator**: Evaluates customer numbers across 5 delivery networks to calculate lifetime delivery success rate.

### 3.5 Real-Time Order Alerts & Audio Chime
- **Streaming Route**: `/api/admin/orders/stream` (Server-Sent Events)
- **Polling Fallback**: `/api/admin/orders/poll` (Checks every 15s if SSE drops)
- **Component**: `oms-panel/src/components/admin/OrderAlertsBell.tsx`
- **Behavior**: Plays an audio chime (`chime.mp3`) and displays a sliding floating alert card with customer name, items, and total amount when a new order is placed.

### 3.6 Notifications & SMS Gateway (`/admin/settings/notifications`)
- **Location**: `oms-panel/src/app/admin/settings/notifications/page.tsx`
- **Supported Providers**:
  - **Twilio**: Configured with Account SID, Auth Token, and From Number. Handles E.164 normalization for Bangladesh (`+8801...`) and WhatsApp sandbox (`whatsapp:+...`).
  - **Greenweb BD**: Direct Bangladesh local gateway with token authentication and balance inquiry.
  - **Mock Mode**: Logs simulated deliveries locally for zero-cost testing.
- **Segment Calculator**: Accurately computes GSM-7 single/multi-part (160/153 chars) vs. Unicode Bangla (70/67 chars) message parts and cost.

---

## 4. Courier & Third-Party API Specifications

### 4.1 Pathao Commerce v2 API Integration
- **Base URL**: `https://commerce-api.pathao.com`
- **Active Store ID**: `75465` ("VALLEY CENTIA")
- **Authentication**: Bearer JWT Token (`PATHAO_ACCESS_TOKEN` in `.env.local`).
- **Endpoints Used**:
  - `POST /api/v2/orders`: 1-Click order parcel booking with products array, recipient details, and COD collection amount.
  - `GET /api/v2/orders/:id`: Real-time tracking and delivery state query.
  - `GET /api/v2/warehouses`: List active stores and pickup addresses.
  - `POST /api/v2/orders/calculate-price`: Delivery fee estimation.

### 4.2 Webhook Signature Verification
- **Pathao Webhooks**: Authenticated via HMAC-SHA256 signature header (`X-Pathao-Signature`) verified in constant time (`crypto.timingSafeEqual`).
- **Steadfast Webhooks**: Authenticated via bearer token header matching `STEADFAST_WEBHOOK_TOKEN`.
- **Deduplication**: Webhooks compute a SHA-256 `payloadHash` and log to `CourierEvent` with a unique index to prevent duplicate transitions.

---

## 5. Order State Machine & Transition Rules

Managed in `oms-panel/src/lib/constants/orderTransitions.ts` and `oms-panel/src/lib/db/omsQueries.ts`:

```mermaid
stateDiagram-v2
    [*] --> pending: Storefront Checkout
    pending --> confirmed: Staff Confirms Order
    pending --> on_hold: Fraud / Guard Auto-Hold
    pending --> cancelled: Cancelled
    on_hold --> confirmed: Staff Verifies & Releases
    on_hold --> cancelled: High-Risk Cancel
    confirmed --> processing: Sent to Packing
    processing --> shipped: Handover Scan / Courier Booked
    shipped --> delivered: Courier Confirms Delivery
    shipped --> returning: Delivery Failed / Refused
    returning --> return_received: Return Intake Scan
    return_received --> return_missing: Audit Discrepancy
    delivered --> [*]: (Awards 1 Point / ৳100)
    cancelled --> [*]: (Reverses Points)
```

### Next.js 16 RSC Plain Object Serialization Rule:
> [!IMPORTANT]
> In Next.js 16 with Turbopack, props passed from Server Components to Client Components across the RSC boundary must be pure plain JSON objects. Mongoose documents containing BSON `ObjectId` buffers (e.g. `_id: { buffer: ... }`) or `.toJSON()` methods will trigger an RSC serialization error. Always sanitize database query results with `JSON.parse(JSON.stringify(result))` in Server Component pages before passing them to Client Components.

---

## 6. Background Jobs & Cron Scheduling

| Route | Frequency | Purpose |
| :--- | :--- | :--- |
| `GET /api/cron/courier-sync` | Every 10 min | Polls live status for in-transit orders from courier APIs and updates order states. |
| `GET /api/cron/notifications-retry` | Every 5 min | Retries failed transactional SMS notifications with exponential backoff. |
| `GET /api/cron/auto-assign` | Every 3 min | Distributes unassigned orders round-robin to active staff agents. |

All cron endpoints require `Authorization: Bearer <CRON_SECRET>`.

---

## 7. Testing & Quality Verification

The OMS panel maintains an automated test suite executed via Node's native test runner:

```bash
# Run all 81 automated OMS tests
npx --prefix oms-panel tsx --test oms-panel/tests/*.test.mjs

# Production Next.js 16 build verification
npm --prefix oms-panel run build
```

### Covered Test Suites (90 Passing):
1. **Costing Engine & Multi-Dispatch Point Economics** (9 tests, Acceptance A/B/C)
2. **Staff Auto-Assignment & Workload Balance Logic** (5 tests)
3. **Bangladesh Phone Normalizer & Validator** (3 tests)
4. **Steadfast Status Normalizer** (4 tests)
5. **Pathao Commerce Status Normalizer** (4 tests)
6. **RedX & Carrybee Status Normalizers** (2 tests)
7. **Fraud Risk Calculation Engine** (6 tests)
8. **Follow-up Reminders & Callback Queue Logic** (5 tests)
9. **Notification Template Rendering & Validation** (5 tests)
10. **SMS Segment Calculator (GSM-7 vs Unicode)** (5 tests)
11. **Order Guard & Velocity Rate Limiter** (5 tests)
12. **Multi-Courier History Aggregator** (2 tests)
13. **Parcel QR Scanning, Courier Handover & Return Intake** (7 tests)
14. **Pathao Commerce v2 API Payload & Booking Tests** (3 tests)
15. **Twilio SMS & WhatsApp Provider Integration** (4 tests)
16. **Webhook Authentication (HMAC-SHA256 & Constant Time)** (8 tests)

---

## 8. Unit Economics & Cost Calculator (`/admin/cost-calculator`)

The OMS panel includes an admin-only unit economics engine and what-if financial modeler:
- **Pure Engine (`src/lib/costing/calc.ts`)**: Dependency-free computation of Revenue, COGS, Gross Profit, Operating Expenses, EBITDA, Tax (0 on loss), Net Profit, and Net Margin % across 1-10 dispatch points.
- **Top Quick-Loader & Price Setter**:
  - Website products dropdown loads selling price and cost structures into the What-If calculator.
  - Clicking `[ 💾 Calculate & Set Prices to Product ]` saves the modeled selling price (`Product.basePrice`), purchase cost (`Product.costPrice` & `ProductCost.purchasePrice`), and expense overrides directly into MongoDB and refreshes the catalog table live.
  - Product table row action `⚡ Calc` links that product to the calculator and top dropdown.
- **RSC Serialization Guard**: All server props passed to client components are sanitized via `JSON.parse(JSON.stringify(data))` to prevent Next.js 16 BSON ObjectId buffer serialization issues.
