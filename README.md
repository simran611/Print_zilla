# Printora

A **full-stack e-commerce website for 3D-printed products** with automated **Bambu Lab MakerWorld** catalog syncing, dynamic rule-based pricing, custom print quoting, and proactive multi-platform infrastructure monitoring with automatic failover storage.

---

## Why This Exists

Running a 3D-printing storefront on free/cloud tiers creates two operational bottlenecks: manually converting external 3D models into priced listings, and avoiding silent outages when database or serverless storage quotas fill up. **Printora** addresses both in a single full-stack platform:

1. **Model → Storefront Automation:** Ingests Bambu Lab MakerWorld models via background workers, verifies licenses, extracts print specs, selects print profiles, caches media, and computes itemized prices automatically.
2. **Proactive Reliability Before Failure:** Monitors live quota health across **Vercel**, **Neon Postgres**, **Firestore**, **GitHub**, and ephemeral storage—triggering early warnings and automatically offloading compressed overflow records from Postgres to Firestore before limits cause downtime.

---

## Core Features

- **E-Commerce Storefront:** Product catalog with variants, cart, multi-address checkout, coupons, order tracking with status history, product Q&A, reviews, returns, stock alerts, and a **custom 3D-print quote** flow.
- **Bambu Lab MakerWorld Sync Pipeline:** `Redis` + `BullMQ` background workers handle model ingestion, license verification, spec extraction, description generation, image caching, and variant syncing.
- **Rule-Based Dynamic Pricing Engine:** Calculates transparent, itemized product price breakdowns from print parameters and configurable pricing rules.
- **Storage Monitoring & Auto-Failover:** Real-time quota telemetry (`ok` / `warning` / `critical`) across cloud platforms paired with gzip-compressed failover offloading of raw payloads, sync logs, analytics events, notifications, and leads to Firestore.
- **Auth & Multi-Channel Notifications:** Phone OTP session authentication, Web Push notifications, in-app notification feeds, and security violation logging hardened with `@fastify/helmet`, CORS, and compression.
- **Admin Operations Console:** Dedicated panels for marketplace operations, live chat threads, visitor/event analytics, affiliate partner links & conversions, feedback/leads, store settings, and system health monitoring.

---

## Architecture

```mermaid
flowchart LR
  Client["Storefront & Admin UI (React 19 + TS + Tailwind v4)"] <-->|"REST API + Zod"| API["Fastify 5 Backend"]
  API <--> Prisma["Prisma ORM (36 Models / Neon Postgres)"]
  API <--> Queue["Redis + BullMQ Workers (MakerWorld Sync & Pricing)"]
  API --> Health["Infra Health Monitor (Vercel / Neon / Firestore / GitHub)"]
  Health -->|"Compressed Auto-Failover"| Firestore["Firebase Firestore Overflow Store"]
  API --> Notify["Web Push & In-App Notifications"]
```

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7
- **Backend:** Fastify 5, TypeScript, Zod, Prisma 6, PostgreSQL (Neon)
- **Async & Caching:** Redis (`ioredis`), BullMQ
- **Resilience & Cloud:** Firebase Admin / Firestore (compressed overflow storage), Vercel
- **Notifications & Testing:** Web Push, Vitest

---

## Getting Started

```bash
# 1. Install frontend dependencies
npm install

# 2. Install backend dependencies & generate Prisma client
cd backend
npm install
npx prisma generate

# 3. Configure environment variables (see backend/.env.example)

# 4. Run frontend and backend in development
npm run dev          # inside root (frontend)
npm run dev          # inside backend/ (API)
npm run worker:sync  # inside backend/ (MakerWorld sync worker)
```

---

## Project Structure

```text
├── src/                # React 19 storefront, auth, cart, product & admin dashboards
├── backend/
│   ├── prisma/         # Prisma schema (36 models) & database seed
│   ├── src/
│   │   ├── routes/     # Catalog, cart, orders, custom print, auth, notifications & admin APIs
│   │   ├── services/   # MakerWorld sync, pricing, health telemetry & Firestore failover
│   │   └── workers/    # BullMQ background sync worker
│   └── tests/          # Vitest test suites
└── api/                # Serverless deployment entrypoint
```
