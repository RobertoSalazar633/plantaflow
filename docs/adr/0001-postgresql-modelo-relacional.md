# ADR-001: Adopción de PostgreSQL (Neon) y Modelo Relacional por Dominios

* **Estado:** Aceptado
* **Fecha:** 2026-12-08
* **Autor:** Roberto Salazar
* **Proyecto:** PlantaFlow (Control de Recepción, Calidad, Producción y Trazabilidad)

---

## 1. Contexto
La operación diaria de recepción de materias primas, control de calidad en planta, programación de producción, almacenamiento en cámaras de frío (0°C a -36°C) y cuadratura de inventarios dependía de folios manuscritos y planillas de cálculo. Este esquema provoca errores de digitación, inconsistencias de stock, pérdida de trazabilidad ante auditorías sanitarias o de clientes, y bloquea el escalamiento de PlantaFlow como producto comercial (SaaS) para otras plantas de alimentos.

Se requiere una arquitectura de datos con integridad transaccional estricta (ACID), soporte concurrente para múltiples roles (recepción, calidad, producción y administración) y trazabilidad multinivel de principio a fin.

---

## 2. Decisión
Se adopta **PostgreSQL** (alojado en **Neon** serverless) como motor principal de base de datos, estructurado en un **modelo relacional normalizado de 15 tablas base y 1 vista analítica**, agrupado en cinco dominios funcionales:

### Arquitectura de Dominios y Entidades

| Dominio | Entidades (Tablas / Vistas) | Responsabilidad Principal |
| :--- | :--- | :--- |
| **1. Maestros** | `productos`, `proveedores` | Catálogos base de materias primas, productos terminados y proveedores habilitados. |
| **2. Compras y Recepción** | `ordenes_compra_mp`, `ordenes_compra_items`, `recepciones`, `recepciones_mp` | Gestión de órdenes de compra de materia prima y registro de ingresos físicos a planta (folios, pesos, taras). |
| **3. Planificación y Producción** | `pautas_programadas`, `ordenes_produccion` | Programación de pautas diarias y control de ejecución de órdenes de producción. |
| **4. Trazabilidad y Genealogía** | `lotes`, `lotes_trazabilidad`, `trazabilidad_consumos`, `trazabilidad_genealogia` | Control de lotes y reconstrucción multinivel (hacia atrás y hacia adelante) de consumos y transformaciones. |
| **5. Control de Calidad Paramétrico** | `calidad_parametros`, `calidad_inspecciones`, `calidad_resultados` | Registro dinámico de inspecciones y mediciones de calidad sin alterar el esquema al agregar nuevos parámetros. |
| **6. Capa de Lectura (Vistas)** | `v_trazabilidad_calidad` *(VIEW)* | Vista consolidada que une trazabilidad de lotes con inspecciones y resultados de calidad para consultas rápidas desde el backend. |

> **Referencias vivas del esquema:**
> * Diagrama Entidad-Relación: `docs/architecture/diagrama-er.md`
> * Definición técnica exacta (DDL): `db/schema.sql`

---

## 3. Alternativas Consideradas

### Opción A: Mantener Google Sheets / AppSheet como base principal
* **Pros:** Puesta en marcha inmediata y baja barrera inicial para usuarios administrativos.
* **Contras:** Ausencia de integridad referencial real, cuellos de botella de concurrencia al crecer el volumen de pallets/lotes y nula viabilidad para empaquetar como SaaS multi-empresa.
* **Motivo de descarte:** Insuficiente para trazabilidad alimentaria crítica y escalamiento comercial.

### Opción B: Base de datos NoSQL (ej. Firestore / MongoDB)
* **Pros:** Esquema flexible y prototipado veloz.
* **Contras:** La genealogía de lotes, el control de calidad paramétrico y las cuadraturas de inventario son altamente relacionales y requieren transacciones ACID y cruces (`JOIN`) eficientes.
* **Motivo de descarte:** Mayor complejidad operativa para garantizar consistencia estricta de stock y trazabilidad.

---

## 4. Consecuencias

### Positivas
* **Integridad ACID:** Cada recepción, inspección de calidad y consumo de lote queda respaldado sin registros huérfanos.
* **Trazabilidad auditable:** Permite responder en segundos qué materia prima e inspección de calidad respaldan cualquier lote producido.
* **Flexibilidad en Calidad:** El modelo paramétrico (`calidad_parametros` + `calidad_resultados`) permite incorporar nuevos controles (temperatura, pH, organolépticos, etc.) sin modificar tablas.
* **Costo eficiente y escalable:** Neon serverless mantiene el costo cercano a cero durante el piloto y prepara el terreno para una futura arquitectura multi-tenant.

### Negativas y Deuda Técnica Identificada
* **Migraciones controladas:** Todo cambio estructural debe gestionarse mediante scripts SQL versionados (`ALTER TABLE`).
* **Consolidación pendiente (Deuda Técnica):** Coexisten tablas de iteraciones previas y actuales (`recepciones` / `recepciones_mp` y `lotes` / `lotes_trazabilidad`). Se planifica una migración de limpieza para consolidar una única fuente de verdad por entidad antes del lanzamiento a múltiples clientes.
