# Diagrama Entidad-Relación (ER) — PlantaFlow

Este diagrama refleja el **Núcleo Relacional Normalizado (v2)** alojado en PostgreSQL (Neon), el cual alimenta la vista consolidada `v_trazabilidad_calidad`.

```mermaid
erDiagram
    proveedores ||--o{ recepciones : "entrega"
    recepciones ||--o{ lotes : "genera"
    productos ||--o{ lotes : "clasifica"
    lotes ||--o{ calidad_inspecciones : "se_inspecciona_en"
    calidad_inspecciones ||--o{ calidad_resultados : "contiene"
    calidad_parametros ||--o{ calidad_resultados : "define_criterio"

    proveedores {
        integer id PK
        varchar nombre
        varchar rut
        varchar nacionalidad_default
        boolean activo
        timestamptz creado_en
    }

    productos {
        integer id PK
        varchar codigo
        varchar nombre
        varchar categoria
        varchar envase_default
        numeric tara_envase_default
        boolean activo
        timestamptz creado_en
    }

    recepciones {
        integer id PK
        integer proveedor_id FK
        date fecha_recepcion
        varchar nro_oc
        varchar nro_factura_guia
        varchar responsable
        text observaciones
        timestamptz creado_en
    }

    lotes {
        integer id PK
        integer recepcion_id FK
        integer producto_id FK
        varchar lote_qr
        varchar nro_folio
        date fecha_faena
        varchar nacionalidad
        varchar envase
        integer nro_bultos
        numeric peso_bruto
        numeric tara_pallet
        numeric tara_envase
        numeric peso_neto
        numeric saldo_actual
        varchar camara
        varchar posicion
        varchar fm
        varchar estado
        timestamptz creado_en
    }

    calidad_inspecciones {
        integer id PK
        integer lote_id FK
        varchar etapa
        timestamptz fecha_inspeccion
        varchar inspector
        varchar resultado_global
        text observaciones
    }

    calidad_parametros {
        integer id PK
        varchar nombre
        varchar tipo_dato
        varchar unidad
        numeric rango_min
        numeric rango_max
        boolean activo
    }

    calidad_resultados {
        integer id PK
        integer inspeccion_id FK
        integer parametro_id FK
        numeric valor_numerico
        varchar valor_texto
        boolean conforme
    }
```
