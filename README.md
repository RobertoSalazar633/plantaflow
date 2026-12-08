# PlantaFlow — ERP de Recepción, Calidad y Trazabilidad

Plataforma operacional para plantas procesadoras de alimentos orientada al control de recepción de materias primas, gestión de cámaras de frío (0°C a -36°C), control de calidad paramétrico, programación de producción y trazabilidad multinivel.

## Stack Tecnológico
* **Base de datos:** PostgreSQL (Neon Serverless)
* **Backend:** Node.js
* **Frontend:** Angular
* **Infraestructura:** Google Cloud Run

## Arquitectura y Documentación Técnica
* [ADR-001: Adopción de PostgreSQL (Neon) y Modelo Relacional por Dominios](./docs/adr/0001-postgresql-modelo-relacional.md)
* [Diagrama Entidad-Relación (ER) — Núcleo Normalizado v2](./docs/architecture/diagrama-er.md)

## Dominios Principales
1. **Maestros:** `productos`, `proveedores`
2. **Compras y Recepción:** `ordenes_compra_mp`, `ordenes_compra_items`, `recepciones`
3. **Planificación y Producción:** `pautas_programadas`, `ordenes_produccion`
4. **Trazabilidad y Genealogía:** `lotes`, `trazabilidad_consumos`, `trazabilidad_genealogia`
5. **Control de Calidad Paramétrico:** `calidad_parametros`, `calidad_inspecciones`, `calidad_resultados` y vista consolidada `v_trazabilidad_calidad`
