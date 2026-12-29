# AgriPartners (AGP) 🌾

[![Version](https://img.shields.io/badge/Version-0.1.0-1B4332.svg)](#)
[![Frontend](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript%20%2B%20Vite-1B4332.svg)](#tech-stack)
[![Backend](https://img.shields.io/badge/Backend-Node.js%20(Express)%20%2B%20Prisma%207%20%2B%20WS-1F2937.svg)](#tech-stack)
[![Database](https://img.shields.io/badge/Database-PostgreSQL%20%2B%20Redis-1F2937.svg)](#tech-stack)
[![Positioning](https://img.shields.io/badge/Model-B2B%20Matchmaking%20(Zero%20Payments)-A16207.svg)](#non-financial-b2b-positioning)

**AgriPartners (AGP)** is a B2B/B2C agricultural marketplace and collaboration platform connecting the key actors of the agricultural value chain: **Producers (Agriculteurs), Cooperatives, Wholesalers (Grossistes), Retailers (Détaillants), Transporters, Warehouse Managers (Magasiniers), Processors (Transformateurs), Agronomist Experts, and Final Consumers**.

---

## 🎯 Non-Financial B2B Positioning

AgriPartners is strictly an **information exchange, supply-demand matching, negotiation, and logistics coordination** platform. To stay compliant with financial regulations (Cameroon & France), the platform **does not process payments, wallets, escrow, or financial transactions**:
- Price and quantity terms are negotiated transparently on-platform; settlement happens offline directly between parties.
- Order closure relies on **double physical delivery confirmation** (`Initiée` → `Clôturée`) and **delivery incident reporting** (`En litige`), backed by mutual trust ratings.

---

## ✨ Core Features (v0.1.0)

### 1. Marketplace & Real-Time Bidding (`OP-20` / `ROG-09`)
- **Live Bid Negotiation Chat**: Real-time bidirectional messaging over authenticated WebSockets (`/ws` using JSON `{ type: 'AUTH', token }`) with a 3-second fallback sync and zero page refreshes.
- **Safe Two-Step Bid Acceptance**: Offer decision controls are physically separated at the top of the negotiation modal (away from the message composer) and require an explicit confirmation checkbox to prevent accidental acceptance.
- **Atomic Stock Locking**: Accepting a bid deducts the negotiated quantity, creates the order (`Commande` + `Composer`), and automatically expires incompatible pending bids.

### 2. Cooperative Governance (`/cooperatives`, `ROG-15` / `ROG-16` / `ULT-07`)
- **Organization-First Model**: Cooperatives are governed entities composed of existing platform members (standalone `Coopérative` user signups and orphaned cooperative lots are disabled).
- **Member Management**: Autocomplete user search for inviting existing platform users, join requests, and role management (`Admin`, `Gestionnaire`, `Membre`).
- **Pooled Offers vs. Individual Offers**:
  - **Pooled Cooperative Lots**: Published inside `/cooperatives` by members with a Producer profile via a modal, approved by the cooperative admin (maker-checker `ROG-16`), backed by validated member volume contributions (`apport_membre`), and negotiable by the cooperative bureau.
  - **Individual Producer Lots**: Published directly on the producer's personal dashboard with an automatic **"Membre de [Coopérative]"** trust badge on the marketplace.

### 3. Logistics & Transporter Workflows (`OP-09` / `OP-10`)
- **Fleet & Route Matching**: Transporters manage their vehicle fleet, submit tariff candidatures on open delivery requests, get assigned atomically, and confirm delivery.
- **Arrival-Ordered Active Trips**: Active transporter courses are sorted chronologically by arrival (newest first).
- **Bidirectional Clickable Notifications**: Every transport event (`TRANSPORT_NEW`, `TRANSPORT_CANDIDATURE`, `TRANSPORT_ASSIGNED`, `TRANSPORT_DELIVERED`) notifies both sides in real time with a direct link (`/?trajet=<id>`) opening the shared `TrajetDetailsModal`.

### 4. Post-Delivery Closure, Incidents, Ratings & B2C Republication (`OP-08` / `OP-17`)
- **Double Confirmation & Closure**: Both buyer and producer confirm physical delivery/reception (`Clôturée`), automatically marking the lot `Vendu` and notifying all participants (`/?commande=<id>`).
- **Incident Reporting (`RS-08.2`)**: Either party can flag a delivery or quality incident (`En litige`), immediately notifying producer, buyer, and assigned transporter.
- **Triangular 5-Star Ratings (`RS-08.3` / `ROG-06`)**: Once an order is closed, **Buyer ↔ Producer ↔ Transporter** can rate each other (duplicate ratings per order/target are blocked with `409`; non-participants with `403`).
- **One-Click B2C Retail Republication**: Retailers (`Détaillant`) and Wholesalers (`Grossiste`) can republish closed wholesale orders directly as B2C retail offers (`type_lot: 'Détail'`, `vente_au_detail: true`) with origin traceability.

### 5. AgriNetwork B2B (`/network`) & Persistent Notification History
- **AgriNetwork**: Actor directory, partner connection requests, real-time direct messaging, actor/cooperative follows, and communities/forums.
- **Actionable Navbar Alerts & Producer History**: All bid, transport, order, rating, network, and cooperative notifications are persisted in PostgreSQL (`public.notification`), accessible via the navbar Bell (**Non lues / Historique** + **Tout marquer lu**) and a dedicated **Historique Notifications** tab in the Producer dashboard with category filters and clickable deep links.

### 6. Local Cryptographic Traceability
- Quality certificates use local **SHA-256 hash chaining** (`hash_courant` / `hash_parent` via PostgreSQL trigger `trg_chainage_hash_certificat`) for tamper-evident auditability without blockchain overhead.

---

## 📂 MERISE Design Documentation

All functional, organizational, logical, and physical design artifacts live in [design/](design/):

| Deliverable | Description | File |
| :--- | :--- | :--- |
| **Master Index** | MERISE table of contents | [MERISE.txt](design/MERISE.txt) |
| **Actors & Value Flows** | Ecosystem roles & interactions | [acteurs.txt](design/acteurs.txt) |
| **MCD** | Conceptual Data Model & Mermaid ERD | [agp_mcd.txt](design/agp_mcd.txt) |
| **MCT** | Conceptual Processing Model (`OP-01` – `OP-20`) | [agp_mct.txt](design/agp_mct.txt) |
| **MOD** | Organizational Data Model & Security Rules (`ROG-01` – `ROG-16`) | [agp_mod.txt](design/agp_mod.txt) |
| **MOT** | Organizational Processing Model | [agp_mot.txt](design/agp_mot.txt) |
| **MLD** | Relational Logical Data Model (3NF) | [agp_mld.txt](design/agp_mld.txt) |
| **MLT** | Logical Processing Model, API & Architecture | [agp_mlt.txt](design/agp_mlt.txt) |
| **MPD** | Complete PostgreSQL Physical Schema | [agp_mpd.sql](design/agp_mpd.sql) |
| **Session Summary** | Architecture decisions & roadmap | [session_summary.md](design/session_summary.md) |

---

## 🚀 Quick Start (Docker Compose)

### Prerequisites
- Docker & Docker Compose
- PostgreSQL 13+ (host service or container)
- Node.js 20+ (optional, for local non-Docker dev)

### Setup & Launch

1. **Configure environment variables** (never commit `.env`):
```bash
cp .env.example .env
# Edit .env with your PostgreSQL DATABASE_URL and strong JWT_SECRET
```

2. **Initialize PostgreSQL schema** (first-time setup):
```bash
psql "<your_database_url_without_query_params>" < design/agp_mpd.sql
```

3. **Build and start services**:
```bash
docker compose build --no-cache backend frontend
docker compose up -d
```

Services:
- **Frontend (Nginx + React/Vite SPA)**: `http://localhost`
- **Backend API & WebSocket (`/ws`)**: `http://localhost:5000`
- **Redis**: `localhost:6379`

4. **Verify health**:
```bash
docker compose ps
docker compose logs --tail=20 backend
```

See [ADMIN_SETUP.md](ADMIN_SETUP.md) for creating and managing administrator accounts.

---

## 🔌 Key API Endpoints

All protected endpoints require `Authorization: Bearer <jwt_token>`. WebSockets connect to `/ws` and authenticate by sending `{ "type": "AUTH", "token": "<jwt_token>" }` after connection open (never in URL query parameters).

| Area | Method & Path | Description |
| :--- | :--- | :--- |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Individual actor signup, login & profile |
| **Lots** | `GET /api/lots`, `POST /api/lots`, `PUT /api/lots/:id`, `DELETE /api/lots/:id` | Marketplace catalog & individual lot CRUD |
| **Bids** | `POST /api/bids`, `GET /api/bids/my`, `GET /api/bids/:id`, `PUT /api/bids/:id/status` | Offer submission, detail, accept/refuse |
| **Bid Chat** | `GET /api/bids/:id/messages`, `POST /api/bids/:id/messages` | Private `ROG-09` negotiation messages |
| **Orders** | `GET /api/commandes/me`, `PUT /api/commandes/:id/confirm-acheteur`, `PUT /api/commandes/:id/confirm-vendeur`, `PUT /api/commandes/:id/incident` | Double physical confirmation, closure & incident alerts |
| **Ratings** | `POST /api/evaluations/utilisateur`, `GET /api/evaluations/utilisateur/:id` | Triangular 5-star ratings (`ROG-06`) |
| **Transport** | `POST /api/trajets`, `GET /api/trajets/disponibles`, `GET /api/trajets/:id`, `POST /api/trajets/:id/candidatures`, `PUT /api/trajets/:id/assign`, `GET /api/trajets/mes-courses`, `PUT /api/trajets/:id/livraison` | Full logistics lifecycle & fleet management (`/api/vehicules`) |
| **Cooperatives** | `GET /api/cooperatives`, `POST /api/cooperatives`, `GET /api/cooperatives/me`, `POST /api/cooperatives/:id/invite`, `POST /api/cooperatives/:id/lots`, `PUT /api/cooperatives/:id/lots/:lotId/validate`, `POST /api/cooperatives/:id/lots/:lotId/apports` | Cooperative governance, member invites, lot validation & pooled contributions |
| **AgriNetwork** | `GET /api/network/directory`, `POST /api/network/connections`, `GET /api/network/messages/:id`, `GET /api/network/communities` | B2B networking, direct messages, follows & forums |
| **Notifications** | `GET /api/notifications`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all` | Persistent notification history & read state |
| **Admin** | `GET /api/admin/users`, `/lots`, `/commandes`, `/articles` | Admin console endpoints (`is_admin` required) |

---

## 📦 Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19 + TypeScript + Vite + Bootstrap 5 (unified 4-color corporate palette) |
| **Backend** | Node.js 20 + Express + TypeScript + `ws` (WebSockets) + Zod validation |
| **ORM** | Prisma 7 (`@prisma/adapter-pg`) |
| **Database** | PostgreSQL 13+ |
| **Cache** | Redis 7 Alpine |
| **Runtime** | Docker Compose + Nginx 1.25 Alpine |

---

## 🔐 Security Highlights

- **Secrets Hygiene**: All secrets (`DATABASE_URL`, `JWT_SECRET`) loaded exclusively from gitignored `.env` (template in `.env.example`); backend refuses to start without `JWT_SECRET`.
- **Authentication & Authorization**: HS256-pinned JWT verification, bcrypt password hashing, server-side ownership enforcement (`ROG-09` for bid chat, `ROG-10` for vehicles/orders, `ROG-15`/`ROG-16` for cooperatives, `ROG-06` for anti-duplicate post-closure ratings).
- **WebSocket Auth**: Tokens are sent in the first JSON `AUTH` message, never in URL query parameters.
- **Input & Query Safety**: Parameterized Prisma ORM queries, Zod schema validation, UUID path validation, and strict MIME allow-listing on image uploads.

---

## 📋 Project Structure

```text
agripartners/
├── docker-compose.yml              # Backend, Frontend (Nginx) & Redis services
├── .env.example                    # Environment variable template
├── ADMIN_SETUP.md                  # Admin account setup guide
├── README.md                       # Project documentation
├── backend/
│   ├── prisma/schema.prisma        # Prisma 7 schema (PostgreSQL)
│   ├── src/
│   │   ├── index.ts                # Core REST API, WebSocket hub, bids, orders, logistics
│   │   ├── cooperatives.ts         # Cooperative governance, lots, apports & activities
│   │   └── network.ts              # AgriNetwork B2B directory, connections, DMs & forums
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.tsx                 # Routing, auth & role dispatch
│   │   ├── producteur/             # Producer dashboard, safe bid modal & notif history
│   │   ├── cooperative/            # Cooperative governance workspace
│   │   ├── transporteur/           # Transporter fleet, offers & arrival-sorted courses
│   │   ├── network/                # AgriNetwork B2B pages
│   │   ├── detaillant/             # Retailer entry (uses AcheteurPage)
│   │   ├── grossiste/              # Wholesaler entry (uses AcheteurPage)
│   │   ├── consommateur/           # B2C consumer marketplace
│   │   ├── admin/                  # Admin console
│   │   └── shared/
│   │       ├── AcheteurPage.tsx    # Shared B2B/B2C buyer dashboard & B2C republish
│   │       ├── NetworkNavAlerts.tsx# Actionable navbar bell (unread + history) & DMs
│   │       ├── TrajetDetailsModal.tsx # Shared transport offer details modal
│   │       └── LotDetailsModal.tsx # Lot details with cooperative traceability
│   └── Dockerfile
└── design/                         # Complete MERISE methodology documentation
```

---

## 📞 Project Metadata

- **Owner**: Cedric Elie / AgriPartners
- **Repository**: https://github.com/CedricElie/agripartners
- **Current Release**: `0.1.0`
