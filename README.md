# MAHAKUMBH INTELLIGENCE

**Integrated Crowd Intelligence & Mela Operations Platform**  
*Target Event: Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027*

> **DEMO MODE NOTICE:** This prototype operates with simulated telemetry, demonstration GeoJSON boundaries, and sample infrastructure markers. Do not treat simulated values as official real-world Mela data.

## Features
- **Live GIS Command Map (Leaflet + leaflet.heat):** Multi-provider tile switching (CARTO Dark, OpenStreetMap, Esri Satellite, OpenTopoMap) with toggleable Population Heatmap, Crowd Density choropleth, 11-category Important Locations, Emergency Incidents, Entry/Exit Gates, Roads & Bridges, Admin Boundaries, and animated Crowd Movement corridors.
- **Real-Time Telemetry & Alerts:** WebSocket stream (`/ws`) pushing live simulated crowd updates and toast notifications.
- **Full Operational CRUD & Workflows:** Manage Zones, Important Locations, Emergency Incidents, Live Alerts (acknowledge/assign/resolve), configurable Density Thresholds, and CSV Reports.
- **RBAC Security:** 5 operator roles (`Super Administrator`, `Command Center Administrator`, `Zone Officer`, `Emergency Response Operator`, `Read-only Observer`) with `scrypt` password hashing, JWT sessions, and audit logs.

## Quick Start
```bash
# 1. Start Backend (http://localhost:4000)
cd backend
npm install
npm run dev

# 2. Start Frontend (http://localhost:3000)
cd ../frontend
npm install
npm run dev
```

See [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) for architecture, environment variables, API documentation, and PostgreSQL/PostGIS setup.
