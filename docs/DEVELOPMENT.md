# MAHAKUMBH INTELLIGENCE — Development & Operations Documentation

**Subtitle:** Integrated Crowd Intelligence & Mela Operations Platform  
**Target Event:** Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027  
**Mode:** `DEMO MODE` (All telemetry, boundaries, facility markers, and alerts are simulated for prototype evaluation.)

---

## 1. Implemented Modules

| Module | Route | Capabilities |
| :--- | :--- | :--- |
| Authentication & RBAC Gate | `/login` | scrypt-verified login, HMAC-SHA256 JWT tokens, 5-role demo switcher |
| Overview Dashboard | `/dashboard` | KPI strip, embedded MapLibre GIS theater, zone occupancy cards, 12h population trend, zone comparison, density distribution, incidents & audit feed |
| Live GIS Command Map | `/live-map` | Full-viewport Leaflet GIS map with 8 toggleable layers, Carto Dark / OSM / Satellite / Terrain basemaps, `leaflet.heat` heatmap, location/zone search, Nashik/Trimbakeshwar quick-focus, popups, fullscreen |
| Population Distribution | `/population` | Zone-wise simulated occupancy, capacity utilization, inflow/outflow rates, confidence & data freshness indicators |
| Crowd Density Monitoring | `/density` | Zone pax/m² cards, active congestion warnings, historical average density chart, configurable thresholds |
| Crowd Movement Analytics | `/movement` | Corridor flow rates (pax/min), velocity (m/s), bottleneck detection, inflow vs outflow charts |
| Important Locations | `/locations` | Searchable, filterable directory across 11 categories, Add/Edit/Delete CRUD, deep-link to GIS map |
| Zone Management | `/zones` | Full Zone CRUD (create, update, delete), capacities, departments, linked location counts |
| Emergency Management | `/incidents` | Incident logging, severity badges, status workflow (`open` → `dispatched` → `on_site` → `contained` → `closed`), GIS locate |
| Live Alerts | `/alerts` | Alert creation, severity color coding, acknowledge, assign, resolve with notes, WebSocket live toast notifications |
| Analytics & Reports | `/analytics` | Hourly/daily charts, zone comparison, incident & alert breakdowns, date/zone filters, CSV export (`zones`, `alerts`, `incidents`) |
| User Management | `/users` | RBAC roles matrix, operator directory, create/suspend accounts (`super_admin`), full audit log table |
| System Settings | `/settings` | Simulation interval & toggle controls, manual simulation tick, DB/EventBus status, standby sensor adapter overview |

---

## 2. Project Structure

```text
mahakumbh-intelligence/
├── frontend/                  # Next.js App Router + TypeScript + Tailwind + MapLibre + Recharts
│   ├── src/app/               # All 12 command center pages + login
│   ├── src/components/        # CommandShell, CommandMap (MapLibre), Badges
│   ├── src/context/           # Auth + WebSocket + Toast Notification Context
│   ├── src/services/          # Typed API client & CSV download helper
│   └── src/types/             # Shared TypeScript interfaces
├── backend/                   # Node.js + Express + WebSocket + Zod + node:sqlite (PostGIS-ready)
│   └── src/
│       ├── config/            # Environment configuration
│       ├── middleware/        # JWT auth, RBAC permissions, audit logger
│       ├── routes/            # REST endpoints (auth, dashboard, gis, zones, locations, etc.)
│       ├── services/          # DB bootstrap, seedData, simulator, Redis-ready eventBus
│       ├── websocket/         # /ws server broadcasting live simulation & alert events
│       └── scripts/           # seed.ts & test-api.ts integration suite
├── database/
│   ├── migrations/            # 001_init_postgis.sql (PostgreSQL + PostGIS schema)
│   └── seeds/                 # 001_seed_data.sql
├── geo-data/                  # Demonstration GeoJSON boundaries, locations & roads/bridges
├── docs/DEVELOPMENT.md        # Architecture & developer guide
├── docker-compose.yml         # Optional PostGIS + Redis stack
└── README.md
```

---

## 3. Setup Instructions

### Prerequisites
- Node.js v22+ or v24+ (tested on Node v24.18.0)
- npm 10+

### Quick Start (Zero-Config Local Prototype)
1. **Start Backend API & WebSocket Server:**
   ```bash
   cd backend
   npm install
   npm run build
   npm run dev
   ```
   The backend listens on `http://localhost:4000` (REST `/api/*` and WebSocket `/ws`) and auto-seeds `backend/data/mahakumbh_demo.sqlite` on first startup.

2. **Start Frontend Command Center:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:3000`.

### Optional PostgreSQL + PostGIS + Redis Stack
```bash
docker compose up -d
```
Update `backend/.env` with `DB_DRIVER=postgres` and `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mahakumbh_intelligence`.

---

## 4. Environment Variables

### `backend/.env.example`
- `PORT=4000`
- `FRONTEND_ORIGIN=http://localhost:3000`
- `JWT_SECRET=...`
- `SESSION_TTL_HOURS=12`
- `DB_DRIVER=sqlite` (`sqlite` or `postgres`)
- `SQLITE_PATH=./data/mahakumbh_demo.sqlite`
- `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mahakumbh_intelligence`
- `REDIS_URL=` (optional Redis Pub/Sub connection string)
- `DEMO_MODE=true`
- `SIMULATION_ENABLED=true`
- `SIMULATION_INTERVAL_MS=5000`

### `frontend/.env.example`
- `NEXT_PUBLIC_API_URL=http://localhost:4000/api`
- `NEXT_PUBLIC_WS_URL=ws://localhost:4000/ws`
- `NEXT_PUBLIC_DEMO_MODE=true`

---

## 5. REST API Endpoints

- `GET /api/health` — Service & demo-mode health check
- `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `GET /api/dashboard/overview` — KPIs, trend series, recent incidents/alerts, audit feed
- `GET /api/gis/layers` — GeoJSON collections (`zones`, `heatmap`, `locations`, `gates`, `incidents`, `roadsAndBridges`, `crowdMovement`)
- `GET /api/population` — Zone-wise simulated population & inflow/outflow trends
- `GET /api/density`, `PUT /api/density/thresholds` — Density readings, warnings & threshold updates
- `GET /api/movement` — Crowd movement corridors & velocity metrics
- `GET|POST /api/zones`, `GET|PUT|DELETE /api/zones/:id` — Zone CRUD
- `GET|POST /api/locations`, `PUT|DELETE /api/locations/:id` — Important Locations CRUD
- `GET|POST /api/alerts`, `POST /api/alerts/:id/{acknowledge,assign,resolve}` — Alert workflow
- `GET|POST /api/incidents`, `PATCH /api/incidents/:id/status` — Incident dispatch & status updates
- `GET /api/analytics`, `GET /api/analytics/export?type=zones|alerts|incidents` — Analytics & CSV export
- `GET|POST /api/users`, `PATCH /api/users/:id`, `GET /api/users/roles`, `GET /api/users/audit-logs`
- `GET /api/settings`, `PUT /api/settings/simulation`, `POST /api/settings/simulation/tick`

---

## 6. Remaining Integrations & Known Limitations
- **Official Data Feeds:** Official Nashik–Trimbakeshwar GIS boundaries, verified utility coordinates, CCTV aggregate headcount APIs, and gate turnstile IoT streams are not connected in this prototype; all values are generated by the `DEMO MODE` simulation engine and clearly labeled.
- **Privacy Design:** The platform processes aggregate anonymous zone/corridor counts only and intentionally excludes facial recognition or individual tracking.
- **PostgreSQL Runtime Adapter:** Full PostGIS SQL migrations and `docker-compose.yml` are provided; the active local prototype defaults to Node's built-in `node:sqlite` so it runs immediately without an external Postgres service.
