# AgriPartners (AGP) 🌾

[![Architecture](https://img.shields.io/badge/Architecture-Cloud--Native%20%2F%20Kubernetes-blue.svg)](#architecture-technique)
[![Frontend](https://img.shields.io/badge/Frontend-Vue.js%20%2F%20React%20%2B%20Vite%20%2B%20Tailwind-green.svg)](#architecture-technique)
[![Backend](https://img.shields.io/badge/Backend-Node.js%20(Fastify%2FExpress)%20%2B%20Prisma-darkgreen.svg)](#architecture-technique)
[![Database](https://img.shields.io/badge/Database-PostgreSQL%20(15%2B)%20%2B%20Redis-blue.svg)](#architecture-technique)
[![License](https://img.shields.io/badge/License-Proprietary-red.svg)](#)

AgriPartners (AGP) est une plateforme collaborative B2B et marketplace à forte valeur ajoutée, conçue spécifiquement pour connecter les maillons clés de l'écosystème agricole : producteurs, coopératives, grossistes, détaillants, transporteurs logistiques, magasiniers et experts agronomes. 

Initialement pensé en 2013, le projet a été entièrement repensé et modernisé en **2026** pour adopter une architecture Cloud-Native, une traçabilité cryptographique locale sans blockchain, et des outils avancés d'intelligence artificielle et d'IoT thermique.

---

## 📂 Structure du Projet & Dossier Design

Toute l'analyse fonctionnelle, logique, organisationnelle et physique du projet est documentée selon la méthodologie **MERISE** dans le dossier [design/](design/) :

| Livrable | Rôle / Description | Lien du Fichier |
| :--- | :--- | :--- |
| **Index Master** | Index général et table des matières de la conception MERISE. | [MERISE.txt](design/MERISE.txt) |
| **Acteurs & Services** | Cartographie des 15 rôles et flux de valeur bidirectionnels. | [acteurs.txt](design/acteurs.txt) |
| **MCD** | Modèle Conceptuel des Données (Entités, Associations & Diagramme ERD Mermaid). | [agp_mcd.txt](design/agp_mcd.txt) |
| **MCT** : | Modèle Conceptuel des Traitements (20 Opérations événementielles & Flowchart). | [agp_mct.txt](design/agp_mct.txt) |
| **MOD** | Modèle Organisationnel des Données (Matrice CRUD & 9 Règles de Sécurité/ROG). | [agp_mod.txt](design/agp_mod.txt) |
| **MOT** | Modèle Organisationnel des Traitements (Phases manuelles/systèmes & temps réel/asynchrones). | [agp_mot.txt](design/agp_mot.txt) |
| **MLD** | Modèle Logique des Données (Traduction relationnelle en 3NF). | [agp_mld.txt](design/agp_mld.txt) |
| **MLT** | Modèle Logique des Traitements (Cinématique des écrans, API REST / WS & K8s Architecture). | [agp_mlt.txt](design/agp_mlt.txt) |
| **MPD** | Modèle Physique des Données (Script SQL de création PostgreSQL complet). | [agp_mpd.sql](design/agp_mpd.sql) |
| **Synthèse Session** | Compte-rendu et feuille de route des travaux de conception. | [session_summary.md](design/session_summary.md) |

---

## 🚀 Innovations Clés & Choix d'Architecture

### 1. Traçabilité Cryptographique Locale (Anti-Falsification)
Pour garantir l'intégrité absolue des certificats de qualité délivrés par les inspecteurs sans subir la complexité et les coûts d'une blockchain, AgriPartners implémente un **Chaînage de Hash Local** au niveau de la base de données.
*   Chaque certificat de qualité est lié cryptographiquement au précédent via des colonnes `hash_courant` et `hash_parent`.
*   Un trigger PostgreSQL (`trg_chainage_hash_certificat`) calcule de manière transparente un hash **SHA-256** combinant le certificat et son parent lors de l'insertion.
*   Toute altération malveillante d'une note brise instantanément la chaîne et lève une alerte de sécurité.

### 2. Système de Négociation Dynamique (Bidding Mutex)
La plateforme intègre un moteur de négociation directe de gré à gré (quantité et prix unitaires) :
*   **Compteurs Temps Réel** : Un trigger maintient à jour le champ `nombre_bids_ouverts` sur les fiches produits pour stimuler la concurrence.
*   **Messagerie Contextuelle Fermée** : Tchats privés sécurisés et isolés par offre de bid (`ROG-09`).
*   **Transaction Lock & Cascade Expiration** : L'acceptation d'un bid par le vendeur est gérée par la procédure stockée atomique `pr_accepter_bid`. Elle verrouille les stocks, déduit la quantité vendue, génère automatiquement le bon de commande, et **expire en cascade** toutes les offres concurrentes en attente qui dépassent désormais la quantité restante disponible.

### 3. Architecture Cloud-Native & Orchestration Kubernetes (K8s)
La plateforme est découpée en services stateless, optimisés pour la conteneurisation Docker :
*   **Front-End** : Single Page Application (SPA) responsive sous **Vue.js (ou React) + Vite + Tailwind CSS**. Vite compile le code en assets statiques purs, hébergés dans un conteneur **Nginx Alpine** ultra-léger (< 30 Mo d'image, < 15 Mo de RAM). Cela garantit des performances maximales et une mise à l'échelle automatique instantanée via le Horizontal Pod Autoscaler (HPA) de Kubernetes.
*   **Back-End** : API stateless sous **Node.js (Express / Fastify) + Prisma ORM** conteneurisée sous Alpine Linux. Hautement disponible, elle intègre des sondes de santé (`livenessProbe` / `readinessProbe`) pour l'autorétablissement par Kubernetes.

---

## 🛠️ Schéma SQL & Initialisation de la Base de Données

Le script SQL complet de création de base de données PostgreSQL est disponible sous [design/agp_mpd.sql](design/agp_mpd.sql).

### Initialisation locale (Docker)
Pour démarrer rapidement une instance PostgreSQL et exécuter le schéma AgriPartners :

1. Démarrez un conteneur PostgreSQL :
```bash
docker run --name agp-postgres -e POSTGRES_DB=agripartners -e POSTGRES_PASSWORD=<your_postgres_password> -p 5432:5432 -d postgres:15-alpine
```

2. Injectez le script SQL :
```bash
docker exec -i agp-postgres psql -U postgres -d agripartners < design/agp_mpd.sql
```

3. Exécutez l'acceptation transactionnelle d'un Bid de test via la procédure PostgreSQL :
```sql
CALL pr_accepter_bid('UUID-DU-BID-ICI');
```

---

---

## 🚀 Quick Start Guide

### Prerequisites
- Docker & Docker Compose
- PostgreSQL 13+ (or use Docker)
- Node.js 20+ (for local development)

### Launch with Docker Compose

1. **Clone & Configure Environment**:
```bash
cd agripartners
cp .env.example .env
# Edit .env with your PostgreSQL DATABASE_URL and JWT_SECRET
```

2. **Build and Start All Services**:
```bash
docker compose up --build -d
```

Services will be available at:
- **Frontend**: http://localhost (Nginx - React/Vite SPA)
- **Backend API**: http://localhost:5000
- **Redis Cache**: localhost:6379
- **PostgreSQL**: Configured via `DATABASE_URL` in `.env`

3. **Check Service Status**:
```bash
docker compose ps
docker compose logs -f backend
```

### Admin Access

See [ADMIN_SETUP.md](ADMIN_SETUP.md) for creating and managing admin accounts.

**Admin Features**:
- Access to `/admin` dashboard
- User management
- Product lot management
- Order management
- Article/blog management

**Login**: http://localhost → Enter credentials → Access `/admin` console

---

## 💾 Database Management

### Backup Database
```bash
PGPASSWORD=<db_password> pg_dump -h <db_host> -U <db_user> -d agripartners_db > backup_agripartners_$(date +%Y%m%d_%H%M%S).sql
```

### Restore Backup
```bash
PGPASSWORD=<db_password> psql -h <db_host> -U <db_user> -d agripartners_db < backup_agripartners_YYYYMMDD_HHMMSS.sql
```

### Apply Database Schema Changes (Prisma)
```bash
docker compose exec backend npm run prisma:push
```

### Run Database Migrations
```bash
docker compose exec backend npm run prisma:migrate
```

---

## 🏗️ Development & Local Setup

### Backend Development
```bash
cd backend
npm install
npm run dev              # Start with hot reload on port 5000
```

### Frontend Development
```bash
cd frontend
npm install
npm run dev              # Start Vite dev server on port 5173
```

### API Documentation

**Key Endpoints**:
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login user |
| GET | `/api/auth/me` | Get current user profile |
| GET | `/api/status` | API health check |
| GET | `/api/admin/users` | List all users (admin only) |
| GET | `/api/admin/lots` | List all product lots (admin only) |
| GET | `/api/admin/commandes` | List all orders (admin only) |
| GET | `/api/admin/articles` | List all articles (admin only) |

**Authentication**: Include JWT token in header:
```bash
Authorization: Bearer <your_jwt_token>
```

---

## 📦 Tech Stack (2026)

| Layer | Technology | Version |
|-------|------------|---------|
| **Frontend** | React + Vite + Tailwind CSS | Latest |
| **Backend** | Node.js + Express.js | v20 |
| **ORM** | Prisma | v7.8.0 |
| **Database** | PostgreSQL | v13+ |
| **Cache** | Redis | v7-alpine |
| **Auth** | JWT (jsonwebtoken) | v9.0.3 |
| **Password Hash** | bcryptjs | v3.0.3 |
| **Container** | Docker + Docker Compose | Latest |
| **Reverse Proxy** | Nginx | 1.25-alpine |

---

## 🔐 Security Features

✅ **Implemented**:
- JWT-based authentication with 24h expiration
- Bcryptjs password hashing (salt rounds: 10)
- Admin role-based access control (`is_admin` flag)
- Protected `/admin` endpoints with middleware
- Secure database credentials via environment variables
- CORS enabled for cross-origin requests
- WebSocket support with Bearer token validation

⚠️ **Recommendations**:
- Change default admin password immediately after first login
- Implement HTTPS in production (SSL/TLS)
- Rotate JWT secret regularly
- Enable database connection pooling
- Implement audit logging for admin actions
- Set up proper backup & disaster recovery procedures

---

## 📋 Project Files

```
agripartners/
├── docker-compose.yml          # Multi-service orchestration
├── ADMIN_SETUP.md              # Admin user setup documentation
├── README.md                   # This file
├── backend/                    # Node.js Express API
│   ├── src/
│   │   └── index.ts            # Main server entry point
│   ├── prisma/
│   │   ├── schema.prisma       # Data models with is_admin field
│   │   └── migrations/         # Database migrations
│   ├── create_admin_user.ts    # Admin user seed script
│   └── Dockerfile              # Backend container definition
├── frontend/                   # React + Vite SPA
│   ├── src/
│   │   ├── App.tsx             # Main app component with routing
│   │   └── admin/
│   │       └── AdminPage.tsx   # Admin dashboard component
│   ├── vite.config.ts          # Vite build configuration
│   └── Dockerfile              # Frontend container definition
└── design/                     # MERISE methodology documentation
    ├── agp_mpd.sql             # Physical data model (SQL schema)
    ├── agp_mcd.txt             # Conceptual data model
    └── ... (other MERISE artifacts)
```

---

## 🔄 Deployment Pipeline

### Development Environment
- **Compose**: `docker compose up` (all 3 services locally)
- **Database**: PostgreSQL (configured via `.env`)

### Production Readiness
- **Kubernetes Manifests**: Ready for deployment on K8s clusters
- **Health Checks**: Liveness & readiness probes configured
- **Scaling**: Horizontal Pod Autoscaler ready (stateless design)
- **Database**: Managed PostgreSQL instance recommended

### CI/CD Recommendations
1. Build Docker images on every commit
2. Run tests in separate build stage
3. Push to container registry
4. Deploy to staging environment
5. Smoke tests & integration tests
6. Promote to production

---

## 📞 Contact & Collaboration

*   **Propriétaire** : Cedric Elie / AgriPartners
*   **Version** : 2.0.0 (Perspectives 2026 - Kubernetes & Traçabilité Cryptographique)
*   **Status** : Prêt pour la phase de prototypage technique (MPT)
*   **Last Updated** : May 24, 2026 - Admin role implementation complete