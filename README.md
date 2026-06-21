Live demo-https://shiptower.onrender.com

# ShipTower — Unified Logistics Intelligence Platform

A mini logistics-tech platform inspired by real-world post-purchase systems
(ClickPost, Shiprocket, Shipsy). Built to demonstrate backend architecture
decisions that matter at scale: courier abstraction, idempotent webhook
handling, NDR risk scoring, and statistical anomaly detection — not just CRUD.

## Why this project

Companies like ClickPost solve one core problem: e-commerce brands work with
8-15 different courier partners, each with its own API shape, and need a
single unified system to manage orders, track shipments, predict failed
deliveries, and reconcile COD cash — at scale (1M+ shipments/day for ClickPost).

This project recreates that core architecture at a learnable scale.

## Architecture

```
┌─────────────┐      ┌──────────────────┐      ┌─────────────────────┐
│   Frontend   │ ───▶ │   Express API    │ ───▶ │  Courier Abstraction │
│  (Dashboard) │ ◀─── │   /api/*         │      │  Layer (Strategy)    │
└─────────────┘      └──────────────────┘      └─────────────────────┘
       ▲                      │                      │        │       │
       │ Socket.io            ▼                      ▼        ▼       ▼
       │              ┌──────────────┐          Delhivery  BlueDash EkartLogix
       └────────────  │  Webhook      │          Adapter    Adapter  Adapter
                       │  Simulator    │
                       │  (cron, 3s)   │
                       └──────────────┘
                              │
                ┌─────────────┴─────────────┐
                ▼                           ▼
        ┌───────────────┐          ┌──────────────────┐
        │  NDR Risk      │          │  COD Reconciliation│
        │  Scoring        │          │  + Z-score anomaly │
        │  Service        │          │  detection          │
        └───────────────┘          └──────────────────┘
```

## Core design decisions (the "why" behind the code)

**1. Courier Abstraction Layer — Strategy Pattern**
`services/courierAdapters.js`. Every courier (Delhivery, BlueDash, EkartLogix)
has a different `createShipment`/`trackShipment` API shape in real life. The
adapter pattern means the rest of the app calls one consistent interface.
Adding a new courier later = one new class + one factory line. Nothing else
in the codebase changes.

**2. Idempotent webhook processing**
`services/webhookSimulator.js` uses a `processedEvents` Set to guard against
processing the same status event twice — a real requirement, since couriers
frequently resend webhooks on their end.

**3. NDR risk scoring — explainable, swappable**
`services/ndrRiskService.js` is a transparent rule-based weighted scorer today
(features: prior attempts, COD flag, pincode pattern, order value, customer
history). It's deliberately written so the *scoring function* is the only
thing you'd swap for a real Python/FastAPI + scikit-learn classification
model later — same inputs, same `{risk_score, risk_level}` output shape.

**4. COD reconciliation with statistical anomaly detection**
`services/codReconciliationService.js` doesn't just flag "any mismatch" — it
computes a z-score per courier against that courier's own historical
variance pattern, and only flags genuinely anomalous remittance behavior
(|z| > 1.5). This is closer to how real fraud/delay detection works.

**5. Real-time dashboard via Socket.io**
The webhook simulator emits `shipment:update` events; the dashboard listens
and re-renders only the affected shipment row — no polling.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Backend | Node.js + Express | Matches your existing JS/Node skillset |
| Data | In-memory store (schema-ready for PostgreSQL) | Zero-setup demo; swap `db/store.js` for `pg` queries when ready |
| Real-time | Socket.io | Live shipment tracking without polling |
| Scheduling | node-cron | Simulates courier webhooks |
| Frontend | Vanilla JS + Chart.js | Fast to ship; swap for React+Recharts if you extend this |

## Running it

```bash
npm install
node server.js
```

Then open **http://localhost:4000** — dashboard, live tracking, and all APIs
run from the same server.

## API Reference

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/orders` | Create order → routes through courier abstraction layer |
| `GET` | `/api/orders` | List all orders |
| `GET` | `/api/shipments` | List all shipments with order data joined |
| `GET` | `/api/shipments/:awb/track` | Live track via courier adapter |
| `GET` | `/api/ndr/risk` | Top at-risk shipments, ML-style scoring |
| `GET` | `/api/cod/reconciliation` | COD summary + z-score anomalies |
| `GET` | `/api/couriers/performance` | Success rate per courier |
| `GET` | `/api/dashboard/summary` | Top-line stats for the dashboard header |

## Next steps to extend this (good "what would you add" interview answer)

1. **Swap in-memory store for real PostgreSQL** — schema is already designed
   in `db/store.js` comments; this is a drop-in replacement, not a rewrite.
2. **Move NDR scoring to a Python FastAPI microservice** with an actual
   trained classifier (logistic regression / random forest on historical
   delivery data) — the Node service already calls it like an API boundary.
3. **Multi-tenant support** — add a `seller_id` to orders/shipments and
   row-level scoping, so multiple sellers can use one deployment (SaaS model).
4. **Redis** for idempotency keys and live-status caching instead of an
   in-process Set, so it survives server restarts and scales horizontally.
5. **BullMQ queue** for NDR reattempt scheduling instead of inline cron logic.

## Project structure

```
shiptower/
├── server.js                      # Express + Socket.io entry point
├── routes/api.js                  # All REST endpoints
├── services/
│   ├── courierAdapters.js         # Strategy pattern — courier abstraction
│   ├── ndrRiskService.js          # NDR risk scoring (ML-service-ready)
│   ├── codReconciliationService.js # Z-score anomaly detection
│   └── webhookSimulator.js        # Cron-based webhook simulation
├── db/store.js                    # In-memory data + schema design
└── public/index.html              # Dashboard UI (Chart.js, Socket.io client)
```
