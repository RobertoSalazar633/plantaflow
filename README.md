# PlantaFlow — Cloud ERP & 3D Digital Twin for Food Manufacturing

Operational platform for food processing plants designed for raw material reception, **real-time 3D cold-storage management (0°C to -36°C)**, parametric quality control, production scheduling, and multilevel traceability.

Built from first principles to bridge physical plant-floor workflows (pallets, Zebra QR labels, cold chambers) with scalable cloud architecture.

## Key Modules
- **3D Digital Twin (Cold Storage):** Interactive 3D warehouse visualization built with **Three.js** for real-time rack/tunnel occupancy, tempering workflows, and production-floor dispatch.
- **Native Mobile QR Scanning:** Zero-hardware mobile scanning (`BarcodeDetector` / `jsQR`) for Zebra pallet labels directly from smartphones on the plant floor.
- **Multilevel Traceability & Genealogy:** End-to-end tracking from raw material reception to finished goods (`lotes`, `trazabilidad_consumos`, `trazabilidad_genealogia`).
- **Parametric Quality Control:** Flexible inspection engine (`calidad_parametros`, `calidad_inspecciones`, `calidad_resultados`) with consolidated reporting (`v_trazabilidad_calidad`).

## Tech Stack
- **Database:** PostgreSQL (Neon Serverless)
- **Backend:** Node.js (REST API)
- **Frontend & 3D:** Angular, Three.js, HTML5/CSS3 (PWA / Android TWA ready)
- **Infrastructure:** Google Cloud Run (`southamerica-west1`)

## Architecture & Technical Documentation
- [ADR-001: Adoption of PostgreSQL (Neon) & Domain-Driven Relational Model](./docs/adr/0001-postgresql-modelo-relacional.md)
- [Entity-Relationship Diagram (ER) — Normalized Core v2](./docs/architecture/diagrama-er.md)

## Core Domains
1. **Master Data:** `productos`, `proveedores`
2. **Purchasing & Reception:** `ordenes_compra_mp`, `ordenes_compra_items`, `recepciones`
3. **Cold Storage & 3D Locations:** `camaras`, `ubicaciones`, `lotes`
4. **Planning & Production:** `pautas_programadas`, `ordenes_produccion`
5. **Traceability & Quality:** `trazabilidad_consumos`, `trazabilidad_genealogia`, `calidad_*`
