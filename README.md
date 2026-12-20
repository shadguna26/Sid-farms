# DairyFlow — Sid's Farm Distribution & Reconciliation Prototype

**DEMO DATA:** This prototype uses synthetic data for Sid's Farm. The API connector is **simulated** (local POST endpoint), and map coordinates are synthetic around Hyderabad (no live vehicle GPS, no live ERPNext/OMS integration).

## Three USPs Built Into This Prototype

1. **Hybrid System (One Idempotent Pipeline)**
   - **Excel/CSV Upload** (`/upload`) using `exceljs` + `csv-parse` (never `npm xlsx`), SHA-256 duplicate-file detection, alias resolution, row-level validation & error CSV export.
   - **Manual Entry** (`/manual`) for Dispatch, Sale, and Payment.
   - **Simulated API Connector** (`POST /api/connector/ingest`, header `x-api-key`) monitored at `/connector`.
   - Same record arriving across all three channels resolves to **one** record (`(docType, externalRef)` idempotency).

2. **Map Tracking** (`/map`)
   - Leaflet + OpenStreetMap tiles with an automatic **schematic SVG fallback** if tiles fail to load (plus a manual toggle button).
   - Directed lanes colored by deviation status (`MATCHED`, `EXPLAINED`, `UNEXPLAINED`, `PENDING`, `INTERNAL`, `RETURN`).
   - Filters by delivery date and SKU. Clicking any lane displays underlying movements and links directly to the order trace.

3. **Intelligent Reconciliation Tracking** (`/reconciliation`, `/reconciliation/[id]`, `/exceptions`)
   - Pure, deterministic, unit-tested engine in [src/lib/reconcile.ts](file:///c:/Users/bless/final/src/lib/reconcile.ts).
   - Four separate statuses per order line: **Quantity**, **Sales**, **Payment**, **Data Quality**.
   - First-boundary shortage rule (dispatch shortages are never double-counted at sales).
   - Full traceability: PO Line → T-2 Plan Version → Movement → Sale → Invoice/Adjustment → Payment Allocation → Evidence → Exception.
   - Optional deterministic text summary toggle on the detail page, clearly labelled **suggestion** and **off by default**.

## Quick Start

### 1. Environment Variables
Copy `.env.example` to `.env`:
```env
DATABASE_URL="file:./dev.db"
SESSION_SECRET="change-me-in-production"
CONNECTOR_API_KEY="dairyflow-sim-key-2026"
CLOSE_CUTOFF_HOUR="22"
```

### 2. Install & Initialize Database
```bash
npm install
npx prisma generate
npm run db:push
npm run db:seed
```

To **reset** the database cleanly back to scenarios A–L:
```bash
npm run db:reset
```

### 3. Run the App
```bash
npm run dev
```
Open `http://localhost:3000`.

### 4. Demo Login Accounts
| Role    | Email                      | Password      | Permissions |
| ------- | -------------------------- | ------------- | ----------- |
| Admin   | `admin@dairyflow.demo`     | `Admin@123`   | Full access |
| Analyst | `analyst@dairyflow.demo`   | `Analyst@123` | Read, upload, manual entry, exceptions |
| Viewer  | `viewer@dairyflow.demo`    | `Viewer@123`  | Read-only (API returns `403` on writes) |

### 5. Run Unit Tests (Vitest)
```bash
npm test
```

## Seeded Scenarios (A–L)
- **A** (`PO-A-500`): Perfect match (500 intended, 500 dispatched, 500 sold, paid in full).
- **B** (`PO-B-1000`): 1,000 intended, 995 dispatched (`3 out_of_stock` + `2 damaged`), 995 sold = `EXPLAINED`.
- **C** (`PO-C-995`): 995 dispatched, 990 sold, 5 unexplained → auto-opens an Exception.
- **D** (`PO-D-50K`): Invoice ₹50,000, paid ₹40,000 (`PARTIAL`, ₹10,000 gap).
- **E** (`PO-E-1000`): Partial dispatches 600 + 300, 100 pending (future close cutoff → `PENDING`).
- **F** (`INT-F-001`, `INT-F-002`): 100 units `PLANT → DC → SITE` `INTERNAL_TRANSFER` (excluded from deliveries & sales).
- **G** (`PO-G-DUP`): Duplicate PO ref (`DUPLICATE` data quality) + duplicate SHA-256 file batch.
- **H** (`PO-H-20K`): Invoice ₹20,000 paid in two tranches ₹10,000 + ₹5,000.
- **I** (`PO-I1-18K`, `PO-I2-12K`): One ₹30,000 payment allocated across two invoices (₹18,000 + ₹12,000).
- **J** (`PO-J-RET`): 300 delivered, 285 sold, 15 `RETURN` (`customer_return`) shown separately.
- **K** (`PO-K-IDEMP`): Same dispatch `DISP-K-001` via Excel, Manual, and Simulated API = 1 `Movement` record.
- **L** (`PO-L-POST`): Post-cutoff order change v1 (400) → v2 (450, `post_cutoff_change`), never overwrites v1.

## Simulated API Example
```bash
curl -X POST http://localhost:3000/api/connector/ingest \
  -H "Content-Type: application/json" \
  -H "x-api-key: dairyflow-sim-key-2026" \
  -d '{
    "docType": "DISPATCH",
    "rows": [{
      "externalRef": "DISP-K-001",
      "poNumber": "PO-K-IDEMP",
      "date": "2026-12-19",
      "fromLocationCode": "DC-HYD-W",
      "toLocationCode": "DEST-ZPT-02",
      "skuCodeOrAlias": "SF-CM-1000",
      "qtyPacks": 200
    }]
  }'
```

## Theming & Motion Settings
- **Design tokens:** Edit [src/styles/tokens.css](file:///c:/Users/bless/final/src/styles/tokens.css) to swap the entire palette (`--df-bg`, `--df-surface`, `--df-border`, `--df-ink`, `--df-muted`, `--df-primary`, `--df-primary-soft`, `--df-accent`, `--df-success`, `--df-warning`, `--df-error`).
- **Dark mode:** Optional light/dark toggle button in the sidebar footer adds/removes `class="dark"` on `<html>`.
- **Plain-language labels:** All renamed terms and `"What does this mean?"` tooltip definitions live in [src/lib/labels.ts](file:///c:/Users/bless/final/src/lib/labels.ts).
- **Motion & accessibility:** Pointer grid spotlight ([GridSpotlight.tsx](file:///c:/Users/bless/final/src/components/GridSpotlight.tsx)) and drifting icons ([FloatingIcons.tsx](file:///c:/Users/bless/final/src/components/FloatingIcons.tsx)) use throttled `requestAnimationFrame` + CSS transforms only, stay off data tables/forms, and automatically disable on touch devices or when `prefers-reduced-motion: reduce` is enabled.

## Hard Rules & Assumptions
- **No distributors anywhere** (no role, entity, or screen). `AGENT` is strictly a customer type.
- **Money**: stored as integer **paise**; **quantities**: integer **packs** (litres derived from `packSizeMl`).
- **Pre-tax comparisons**: invoices are imported as-is; GST is never recomputed.
- **SQLite default**: uses SQLite (`file:./dev.db`) out of the box since PostgreSQL is not installed locally; switching `provider = "postgresql"` in `prisma/schema.prisma` works without changing application code.
- **Out of scope**: live ERPNext/OMS, live vehicle GPS, what-if simulator, batch/expiry tracking, PDF export, notifications, Customer/SKU/PO CRUD screens.
