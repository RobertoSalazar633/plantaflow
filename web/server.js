const express = require('express');
const path = require('path');
const fs = require('fs');
const { Pool } = require('pg');

const app = express();
app.use(express.json({ limit: '20mb' }));

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    })
  : null;

// Opcional: puedes pegar aquí tu URL /exec fija o ingresarla una sola vez desde el botón verde en pantalla
const APPS_SCRIPT_EXEC_URL = process.env.APPS_SCRIPT_URL || '';

let estadoInventario = {
  ultimaActualizacion: null,
  origen: null,
  productos: [],
  produccion: [],
  despachos: []
};

// Normaliza llaves por si tu Apps Script devuelve mayúsculas o minúsculas (Productos vs productos)
function extraerArreglo(obj, posiblesClaves) {
  if (!obj || typeof obj !== 'object') return [];
  for (const clave of posiblesClaves) {
    if (Array.isArray(obj[clave])) return obj[clave];
  }
  return [];
}
// --- SYNC RECEPCION_APP (Google Sheets) -> NEON (recepciones_mp) ---
function limpiarSegmento(valor, maxLen = 20) {
  return String(valor || 'SIN_DATO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, maxLen);
}

function generarLotePadre(f) {
  const prov = limpiarSegmento(f.proveedor, 15);
  const fact = limpiarSegmento(f.nro_factura_guia, 15);
  const prod = limpiarSegmento(f.nombre_producto, 18);
  const fecha = String(f.fecha_faena || 'SIN_FECHA').replace(/-/g, '');
  return `${prov}-${fact}-${prod}-${fecha}`;
}

app.post('/api/sync/recepcion-mp', async (req, res) => {
  if (!pool) {
    return res.status(500).json({ error: 'DATABASE_URL no configurada' });
  }
  const apiKey = req.headers['x-sync-key'];
  if (!apiKey || apiKey !== process.env.SYNC_API_KEY) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  const filas = Array.isArray(req.body.filas) ? req.body.filas : [];
  if (filas.length === 0) {
    return res.json({ ok: true, procesadas: 0 });
  }

  const query = `
    INSERT INTO recepciones_mp (
      nro_palet, camara, posicion, nro_folio, cqr,
      fecha_recepcion, nombre_producto, proveedor, envase,
      fecha_faena, nro_factura_guia, nro_bultos, peso_bruto,
      tara_palet, tara_caja, nacionalidad, responsable,
      orden_compra, peso_neto, lote_padre, actualizado_en
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20, NOW()
    )
    ON CONFLICT (nro_folio) WHERE nro_folio IS NOT NULL AND nro_folio <> ''
    DO UPDATE SET
      nro_palet        = EXCLUDED.nro_palet,
      camara           = COALESCE(NULLIF(EXCLUDED.camara, ''), recepciones_mp.camara),
      posicion         = COALESCE(NULLIF(EXCLUDED.posicion, ''), recepciones_mp.posicion),
      cqr              = COALESCE(NULLIF(EXCLUDED.cqr, ''), recepciones_mp.cqr),
      fecha_recepcion  = EXCLUDED.fecha_recepcion,
      nombre_producto  = EXCLUDED.nombre_producto,
      proveedor        = EXCLUDED.proveedor,
      envase           = EXCLUDED.envase,
      fecha_faena      = EXCLUDED.fecha_faena,
      nro_factura_guia = EXCLUDED.nro_factura_guia,
      nro_bultos       = EXCLUDED.nro_bultos,
      peso_bruto       = EXCLUDED.peso_bruto,
      tara_palet       = EXCLUDED.tara_palet,
      tara_caja        = EXCLUDED.tara_caja,
      nacionalidad     = EXCLUDED.nacionalidad,
      responsable      = EXCLUDED.responsable,
      orden_compra     = EXCLUDED.orden_compra,
      peso_neto        = EXCLUDED.peso_neto,
      lote_padre       = EXCLUDED.lote_padre,
      actualizado_en   = NOW();
  `;

  try {
    let procesadas = 0;
    for (const f of filas) {
      if (!f.nro_folio) continue;
      const folioLimpio = String(f.nro_folio).trim();
      const lotePadre = generarLotePadre(f);

      await pool.query(query, [
        f.nro_palet || null,
        f.camara || null,
        f.posicion || null,
        folioLimpio,
        f.cqr || folioLimpio,
        f.fecha_recepcion || null,
        f.nombre_producto || null,
        f.proveedor || null,
        f.envase || null,
        f.fecha_faena || null,
        f.nro_factura_guia || null,
        f.nro_bultos ?? null,
        f.peso_bruto ?? null,
        f.tara_palet ?? null,
        f.tara_caja ?? null,
        f.nacionalidad || null,
        f.responsable || null,
        f.orden_compra || null,
        f.peso_neto ?? null,
        lotePadre
      ]);
      procesadas++;
    }
    res.json({ ok: true, procesadas });
  } catch (err) {
    console.error('Error sync recepciones_mp:', err);
    res.status(500).json({ error: err.message });
  }
});
// ============================================================================
// ENDPOINTS: GERENCIA, FÓRMULAS (BOM) Y TRANSACCIONES DE PLANTA (KARDEX)
// ============================================================================

// 1. Resumen ejecutivo en línea para Gerencia (MP, Tránsito, PP, PT)
app.get('/api/gerencia/inventario-resumen', async (req, res) => {
  if (!pool) return res.status(500).json({ error: 'DATABASE_URL no configurada' });
  try {
    const { rows } = await pool.query('SELECT * FROM v_resumen_inventario_gerencia');
    res.json({ ok: true, resumen: rows });
  } catch (err) {
    console.error('Error inventario-resumen:', err);
    res.status(500).json({ error: err.message });
  }
});

// 2. Explosión de fórmula (BOM) para X kilos de pauta
// Ejemplo: GET /api/formulas/PT-BLQ-CERDO-01/explosion?kilos=4000
app.get('/api/formulas/:sku/explosion', async (req, res) => {
  if (!pool) return res.status(500).json({ error: 'DATABASE_URL no configurada' });
  const kilos = Number(req.query.kilos || 0);
  if (!kilos || kilos <= 0) {
    return res.status(400).json({ error: 'Debes enviar ?kilos= mayor a 0' });
  }

  try {
    const { rows } = await pool.query(
      `SELECT
         c.sku, c.nombre_producto, c.tipo_propiedad, c.cliente_propietario,
         d.tipo_componente, d.componente_sku, d.nombre_componente,
         d.cantidad_o_porcentaje, d.unidad, d.trazable,
         CASE
           WHEN d.unidad = '%' THEN ROUND($2::numeric * (d.cantidad_o_porcentaje / 100.0), 2)
           ELSE ROUND($2::numeric * d.cantidad_o_porcentaje, 2)
         END AS requerido,
         CASE WHEN d.unidad = '%' THEN 'KG' ELSE SPLIT_PART(d.unidad, '/', 1) END AS unidad_requerida
       FROM formulas_cabecera c
       JOIN formulas_detalle d ON d.formula_id = c.id
       WHERE c.sku = $1 AND c.activa = TRUE
       ORDER BY d.id`,
      [req.params.sku, kilos]
    );
    res.json({ ok: true, kilos_pauta: kilos, componentes: rows });
  } catch (err) {
    console.error('Error explosion formula:', err);
    res.status(500).json({ error: err.message });
  }
});
// ============================================================================
// ENDPOINTS: CATÁLOGO DE PAUTAS, PAUTA DIARIA, INFORME VIRTUAL Y DESPACHOS
// ============================================================================

// 1. Listar catálogo escalable de tipos de pauta (SMU, Tottus, Agrosuper, Prodea...)
app.get('/api/pautas/tipos', async (req, res) => {
  if (!pool) return res.status(500).json({ error: 'DATABASE_URL no configurada' });
  try {
    const { rows } = await pool.query(
      'SELECT * FROM tipos_pauta WHERE activa = TRUE ORDER BY orden_visual, nombre'
    );
    res.json({ ok: true, tipos: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Consultar pauta diaria (filtrable por fecha, turno y tipo_pauta_codigo)
app.get('/api/pautas', async (req, res) => {
  if (!pool) return res.status(500).json({ error: 'DATABASE_URL no configurada' });
  const { fecha, turno, tipo_pauta_codigo } = req.query;
  try {
    const { rows } = await pool.query(
      `SELECT p.*, tp.nombre AS nombre_pauta
       FROM pauta_produccion_diaria p
       LEFT JOIN tipos_pauta tp ON tp.codigo = p.tipo_pauta_codigo
       WHERE ($1::date IS NULL OR p.fecha = $1::date)
         AND ($2::text IS NULL OR p.turno = $2)
         AND ($3::text IS NULL OR p.tipo_pauta_codigo = $3)
       ORDER BY p.fecha DESC, p.turno, p.id DESC`,
      [fecha || null, turno || null, tipo_pauta_codigo || null]
    );
    res.json({ ok: true, pautas: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Crear nueva orden en la pauta diaria (soporta Rentapack, Cajas, Bandejas o KG)
app.post('/api/pautas', async (req, res) => {
  if (!pool) return res.status(500).json({ error: 'DATABASE_URL no configurada' });
  const {
    fecha, turno = 'DIA', area = 'ELABORACION', tipo_pauta_codigo,
    orden_produccion, sku, nombre_producto,
    tipo_propiedad = 'PROPIO', cliente_propietario = 'PRODEA',
    cantidad_solicitada, unidad_solicitada = 'KG',
    kilos_programados, metadata = {}, notas
  } = req.body;

  if (!orden_produccion || !sku || !nombre_producto || !kilos_programados) {
    return res.status(400).json({
      error: 'orden_produccion, sku, nombre_producto y kilos_programados son obligatorios'
    });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO pauta_produccion_diaria (
        fecha, turno, area, tipo_pauta_codigo, orden_produccion, sku, nombre_producto,
        tipo_propiedad, cliente_propietario, cantidad_solicitada, unidad_solicitada,
        kilos_programados, metadata, notas
      ) VALUES (
        COALESCE($1::date, CURRENT_DATE), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
      ) RETURNING *`,
      [
        fecha || null, turno, area, tipo_pauta_codigo || null, orden_produccion,
        sku, nombre_producto, tipo_propiedad, cliente_propietario,
        cantidad_solicitada ?? kilos_programados, unidad_solicitada,
        kilos_programados, JSON.stringify(metadata), notas || null
      ]
    );
    res.json({ ok: true, pauta: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Informe Virtual de Turno para Administración (Prep / Elab)
app.get('/api/informes/turno', async (req, res) => {
  if (!pool) return res.status(500).json({ error: 'DATABASE_URL no configurada' });
  const { fecha, turno, tipo_pauta_codigo } = req.query;
  try {
    const { rows } = await pool.query(
      `SELECT * FROM v_informe_virtual_turno
       WHERE ($1::date IS NULL OR fecha = $1::date)
         AND ($2::text IS NULL OR turno = $2)
         AND ($3::text IS NULL OR tipo_pauta_codigo = $3)`,
      [fecha || null, turno || null, tipo_pauta_codigo || null]
    );
    res.json({ ok: true, informe: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Registrar Despacho de PT (Cabecera + Detalle + Descuento automático de stock y Kardex)
app.post('/api/despachos', async (req, res) => {
  if (!pool) return res.status(500).json({ error: 'DATABASE_URL no configurada' });
  const {
    nro_despacho, cliente, tipo_propiedad = 'PROPIO',
    nro_factura, nro_guia, nota_venta, patente_camion,
    chofer, temperatura_camion, responsable, observaciones,
    items = [] // [{ nro_folio, sku, nombre_producto, bultos, kilos_despachados }]
  } = req.body;

  if (!nro_despacho || !cliente || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'nro_despacho, cliente e items[] son obligatorios' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const cabRes = await client.query(
      `INSERT INTO despachos_pt (
        nro_despacho, cliente, tipo_propiedad, nro_factura, nro_guia, nota_venta,
        patente_camion, chofer, temperatura_camion, responsable, observaciones
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [
        nro_despacho, cliente, tipo_propiedad, nro_factura || null, nro_guia || null,
        nota_venta || null, patente_camion || null, chofer || null,
        temperatura_camion ?? null, responsable || null, observaciones || null
      ]
    );
    const despacho = cabRes.rows[0];

    for (const item of items) {
      const mpRes = await client.query(
        'SELECT lote_padre, peso_actual, peso_neto FROM recepciones_mp WHERE nro_folio = $1 FOR UPDATE',
        [item.nro_folio]
      );
      const mp = mpRes.rows[0] || {};
      const saldoAntes = Number(mp.peso_actual ?? mp.peso_neto ?? item.kilos_despachados);
      const saldoDespues = Math.max(0, saldoAntes - Number(item.kilos_despachados));

      await client.query(
        `INSERT INTO despachos_pt_detalle (
          despacho_id, nro_folio, lote_padre, sku, nombre_producto, bultos, kilos_despachados
        ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          despacho.id, item.nro_folio, mp.lote_padre || null,
          item.sku, item.nombre_producto, item.bultos || 0, item.kilos_despachados
        ]
      );

      await client.query(
        `INSERT INTO transacciones_planta (
          etapa_codigo, nro_folio, lote_padre, sku_producto,
          tipo_propiedad, cliente_propietario, estado_inventario,
          kilos_entrada, kilos_salida, saldo_antes, saldo_despues,
          responsable, metricas_extra
        ) VALUES ('DESPACHO_PT',$1,$2,$3,$4,$5,'DESPACHADO',$6,$7,$6,$8,$9,$10)`,
        [
          item.nro_folio, mp.lote_padre || null, item.sku,
          tipo_propiedad, cliente, saldoAntes, item.kilos_despachados,
          saldoDespues, responsable || null,
          JSON.stringify({ nro_despacho, nro_guia, nro_factura, patente_camion, bultos: item.bultos || 0 })
        ]
      );

      if (mpRes.rows.length > 0) {
        await client.query(
          `UPDATE recepciones_mp
           SET peso_actual = $1,
               estado = CASE WHEN $1 <= 0 THEN 'DESPACHADO' ELSE estado END,
               actualizado_en = NOW()
           WHERE nro_folio = $2`,
          [saldoDespues, item.nro_folio]
        );
      }
    }

    await client.query('COMMIT');
    res.json({ ok: true, despacho, items_procesados: items.length });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});
// 3. Registrar transacción de planta (consumo, devolución 700 -> 400 kg, desempaque, etc.)
app.post('/api/planta/transaccion', async (req, res) => {
  if (!pool) return res.status(500).json({ error: 'DATABASE_URL no configurada' });

  const {
    etapa_codigo,        // Ej: 'CONSUMO_OP', 'DEVOLUCION_CAMARA', 'DESEMPAQUE_BANDEJA'
    nro_folio,           // QR / Folio del pallet
    orden_produccion,    // Ej: 'OP-104'
    sku_producto,        // Ej: 'PT-BLQ-CERDO-01'
    kilos_consumidos,    // Opcional: si envías kilos_consumidos o saldo_final
    saldo_final,         // Ej: 400 (el sistema calcula solo 700 - 400 = 300 consumidos)
    camara_destino,
    posicion_destino,
    dotacion_personas,
    minutos_duracion,
    maquina,
    responsable,
    metricas_extra       // JSON opcional: { odometro_ini, odometro_fin, lote_aditivo, temp }
  } = req.body;

  if (!etapa_codigo || !nro_folio) {
    return res.status(400).json({ error: 'etapa_codigo y nro_folio son obligatorios' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Buscar etapa y pallet actual
    const etapaRes = await client.query('SELECT * FROM etapas_proceso WHERE codigo = $1', [etapa_codigo]);
    if (etapaRes.rows.length === 0) throw new Error(`Etapa no existe: ${etapa_codigo}`);
    const etapa = etapaRes.rows[0];

    const mpRes = await client.query(
      'SELECT * FROM recepciones_mp WHERE nro_folio = $1 FOR UPDATE',
      [nro_folio]
    );
    if (mpRes.rows.length === 0) throw new Error(`Folio no encontrado: ${nro_folio}`);
    const mp = mpRes.rows[0];

    const saldoAntes = Number(mp.peso_actual ?? mp.peso_neto ?? 0);
    let saldoDespues = saldoAntes;
    let kilosSalida = 0;

    if (saldo_final !== undefined && saldo_final !== null) {
      saldoDespues = Number(saldo_final);
      kilosSalida = Math.max(0, saldoAntes - saldoDespues);
    } else if (kilos_consumidos !== undefined && kilos_consumidos !== null) {
      kilosSalida = Number(kilos_consumidos);
      saldoDespues = Math.max(0, saldoAntes - kilosSalida);
    }

    // Estado final del pallet en recepciones_mp
    let nuevoEstadoMp = mp.estado;
    if (saldoDespues <= 0) {
      nuevoEstadoMp = 'CONSUMIDO';
    } else if (etapa.estado_destino === 'MP') {
      nuevoEstadoMp = 'EN_CAMARA';
    } else if (etapa.estado_destino === 'EN_TRANSITO') {
      nuevoEstadoMp = 'EN_TRANSITO';
    } else if (etapa.estado_destino === 'PP') {
      nuevoEstadoMp = 'EN_PROCESO';
    } else if (etapa.estado_destino === 'PT') {
      nuevoEstadoMp = 'TERMINADO';
    }

    // 1) Insertar en Kardex inmutable
    const txRes = await client.query(
      `INSERT INTO transacciones_planta (
        etapa_codigo, nro_folio, lote_padre, orden_produccion, sku_producto,
        tipo_propiedad, cliente_propietario, estado_inventario,
        kilos_entrada, kilos_salida, saldo_antes, saldo_despues,
        camara_destino, posicion_destino, dotacion_personas, minutos_duracion,
        maquina, responsable, metricas_extra
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19
      ) RETURNING *`,
      [
        etapa_codigo,
        nro_folio,
        mp.lote_padre,
        orden_produccion || null,
        sku_producto || null,
        mp.tipo_propiedad || 'PROPIO',
        mp.cliente_propietario || 'PRODEA',
        etapa.estado_destino || 'MP',
        saldoAntes,
        kilosSalida,
        saldoAntes,
        saldoDespues,
        camara_destino || mp.camara,
        posicion_destino || mp.posicion,
        dotacion_personas ?? null,
        minutos_duracion ?? null,
        maquina || null,
        responsable || null,
        JSON.stringify(metricas_extra || {})
      ]
    );

    // 2) Actualizar foto actual en recepciones_mp (sin tocar peso_neto original)
    await client.query(
      `UPDATE recepciones_mp
       SET peso_actual = $1,
           estado = $2,
           camara = COALESCE($3, camara),
           posicion = COALESCE($4, posicion),
           actualizado_en = NOW()
       WHERE nro_folio = $5`,
      [saldoDespues, nuevoEstadoMp, camara_destino || null, posicion_destino || null, nro_folio]
    );

    await client.query('COMMIT');
    res.json({
      ok: true,
      transaccion: txRes.rows[0],
      saldo_antes: saldoAntes,
      kilos_consumidos: kilosSalida,
      saldo_despues: saldoDespues,
      nuevo_estado: nuevoEstadoMp
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error transaccion planta:', err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});
// 1. Ruta NUEVA: Sincroniza directo leyendo tu URL /exec de Apps Script
app.post('/api/inventario/sincronizar-exec', async (req, res) => {
  try {
    const execUrl = ((req.body && req.body.execUrl) || APPS_SCRIPT_EXEC_URL || '').trim();

    if (!execUrl || !execUrl.startsWith('https://script.google.com/macros/')) {
      return res.status(400).json({
        error: 'Pega una URL válida de Apps Script (debe comenzar con https://script.google.com/macros/... y terminar en /exec).'
      });
    }

    const respuesta = await fetch(execUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { Accept: 'application/json' }
    });

    const textoCrudo = await respuesta.text();
    let json;
    try {
      json = JSON.parse(textoCrudo);
    } catch (parseErr) {
      return res.status(400).json({
        error: 'Apps Script devolvió HTML en lugar de JSON. Verifica que en "Gestionar implementaciones" la opción "Quién tiene acceso" esté en "Cualquier persona".'
      });
    }

    const fuente = json.data && typeof json.data === 'object' ? json.data : json;

    const productos = extraerArreglo(fuente, ['productos', 'Productos', 'PRODUCTOS']);
    const produccion = extraerArreglo(fuente, ['produccion', 'Produccion', 'Producción', 'PRODUCCION']);
    const despachos = extraerArreglo(fuente, ['despachos', 'Despachos', 'DESPACHOS']);

    estadoInventario = {
      ultimaActualizacion: new Date().toISOString(),
      origen: 'Apps Script (/exec)',
      productos,
      produccion,
      despachos
    };

    console.log(
      `[Sync Apps Script OK] Productos: ${productos.length} | Producción: ${produccion.length} | Despachos: ${despachos.length}`
    );

    return res.status(200).json({
      success: true,
      ultimaActualizacion: estadoInventario.ultimaActualizacion,
      datos: estadoInventario,
      message: `Sincronizado en vivo: ${productos.length} Productos, ${produccion.length} Producción y ${despachos.length} Despachos.`
    });
  } catch (error) {
    console.error('Error conectando con Apps Script:', error);
    return res.status(500).json({
      error: 'No se pudo conectar con la URL /exec: ' + error.message
    });
  }
});

// 2. Ruta EXISTENTE: Carga manual de archivos CSV / Excel por separado
app.post('/api/inventario/importar', (req, res) => {
  try {
    const body = req.body || {};
    const actualizados = [];

    if (Array.isArray(body.productos)) {
      estadoInventario.productos = body.productos;
      actualizados.push(`${body.productos.length} productos`);
    }
    if (Array.isArray(body.produccion)) {
      estadoInventario.produccion = body.produccion;
      actualizados.push(`${body.produccion.length} registros de producción`);
    }
    if (Array.isArray(body.despachos)) {
      estadoInventario.despachos = body.despachos;
      actualizados.push(`${body.despachos.length} despachos`);
    }

    if (actualizados.length === 0) {
      return res.status(400).json({ error: 'No se recibieron filas válidas para actualizar.' });
    }

    estadoInventario.ultimaActualizacion = new Date().toISOString();
    estadoInventario.origen = 'Archivo manual';

    return res.status(200).json({
      success: true,
      ultimaActualizacion: estadoInventario.ultimaActualizacion,
      message: `Cargado: ${actualizados.join(', ')}.`,
      totales: `En memoria: ${estadoInventario.productos.length} Productos | ${estadoInventario.produccion.length} Producción | ${estadoInventario.despachos.length} Despachos`
    });
  } catch (error) {
    return res.status(500).json({ error: 'Error interno al procesar el archivo.' });
  }
});

// 3. Ruta GET para que Angular consulte los datos cargados
app.get('/api/inventario/actual', (req, res) => {
  return res.status(200).json(estadoInventario);
});

// 4. Vista segura de Quiebres (sin exponer API_KEY ni códigos al navegador)
app.get("/api/quiebres", async (req, res) => {
  try {
    const url = "https://script.google.com/macros/s/AKfycbyLqUV8YBxd1Y2kxyT_Jyi0KMbr3cYfJ4Oys1KmfSFPOFN1OmQUlL0XCUyNbp8_sNVD/exec?key=MI_CLAVE_SECRETA_2026&vista=quiebres";
    const resp = await fetch(url);
    const data = await resp.json();
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: "No se pudo consultar quiebres." });
  }
});

// 5. Recepciones MP (Modo Híbrido: Google Sheets -> Neon PostgreSQL)
const URL_RECEPCION_MP = "https://script.google.com/macros/s/AKfycbwGaTEvMBUP-csPEa-0Wu20yCONs7WTPQKDKVmWUui2pTmLKS3fBzZHjP40lC0ykoQgiA/exec";

function normalizarFechaISO(val) {
  if (!val) return "";
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);

  // Soporta DD-MM-YYYY, DD/MM/YYYY o DD.MM.YYYY (ej: 27-11-2026 o 18.07.2026)
  const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) {
    const [, dd, mm, yyyy] = m;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }

  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(d);
  }
  return s;
}

function fechaValidaSQL(val) {
  const iso = normalizarFechaISO(val);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
}

async function sincronizarSheetsANeon() {
  const resp = await fetch(URL_RECEPCION_MP);
  const json = await resp.json();
  if (!json.ok) throw new Error(json.error || "Error al leer RECEPCION_MP");

  const mapaUnicos = new Map();
  json.data.forEach((r, idx) => {
    // Solo ignora si la fila está realmente vacía (sin producto y sin peso)
    if (!r.nombreProducto && !Number(r.pesoNeto)) return;
    const idNum = Number(r.id) || (1000000 + idx);
    mapaUnicos.set(idNum, {
      ...r,
      id: idNum,
      fechaRecepcion: fechaValidaSQL(r.fechaRecepcion),
      fechaFaena: fechaValidaSQL(r.fechaFaena),
    });
  });

  const filas = Array.from(mapaUnicos.values());
  if (pool && filas.length > 0) {
    const tamanoLote = 200;
    for (let i = 0; i < filas.length; i += tamanoLote) {
      const lote = filas.slice(i, i + tamanoLote);
      const valores = [];
      const placeholders = lote.map((r, idx) => {
        const base = idx * 20;
        valores.push(
          Number(r.id), r.nroPalet || '', r.camara || '', r.posicion || '',
          r.nroFolio || '', r.cqr || '', r.fechaRecepcion, r.nombreProducto || '',
          r.proveedor || '', r.envase || '', r.fechaFaena, r.nroFacturaGuia || '',
          Number(r.nroBultos || 0), Number(r.pesoBruto || 0), Number(r.taraPalet || 0),
          Number(r.taraCaja || 0), r.nacionalidad || '', r.responsable || '',
          r.ordenCompra || '', Number(r.pesoNeto || 0)
        );
        return `(${Array.from({ length: 20 }, (_, k) => `$${base + k + 1}`).join(',')})`;
      });

      await pool.query(`
        INSERT INTO recepciones_mp (
          id, nro_palet, camara, posicion, nro_folio, cqr, fecha_recepcion,
          nombre_producto, proveedor, envase, fecha_faena, nro_factura_guia,
          nro_bultos, peso_bruto, tara_palet, tara_caja, nacionalidad,
          responsable, orden_compra, peso_neto
        ) VALUES ${placeholders.join(',')}
        ON CONFLICT (id) DO UPDATE SET
          nro_palet = EXCLUDED.nro_palet, camara = EXCLUDED.camara,
          posicion = EXCLUDED.posicion, nro_folio = EXCLUDED.nro_folio,
          cqr = EXCLUDED.cqr, fecha_recepcion = EXCLUDED.fecha_recepcion,
          nombre_producto = EXCLUDED.nombre_producto, proveedor = EXCLUDED.proveedor,
          envase = EXCLUDED.envase, fecha_faena = EXCLUDED.fecha_faena,
          nro_factura_guia = EXCLUDED.nro_factura_guia, nro_bultos = EXCLUDED.nro_bultos,
          peso_bruto = EXCLUDED.peso_bruto, tara_palet = EXCLUDED.tara_palet,
          tara_caja = EXCLUDED.tara_caja, nacionalidad = EXCLUDED.nacionalidad,
          responsable = EXCLUDED.responsable, orden_compra = EXCLUDED.orden_compra,
          peso_neto = EXCLUDED.peso_neto, actualizado_en = NOW()
      `, valores);
    }
  }
  return filas;
}

const SQL_LEER_RECEPCIONES = `
  SELECT
    id, nro_palet AS "nroPalet", camara, posicion, nro_folio AS "nroFolio", cqr,
    TO_CHAR(fecha_recepcion, 'YYYY-MM-DD') AS "fechaRecepcion",
    nombre_producto AS "nombreProducto", proveedor, envase,
    TO_CHAR(fecha_faena, 'YYYY-MM-DD') AS "fechaFaena",
    nro_factura_guia AS "nroFacturaGuia",
    nro_bultos::float AS "nroBultos", peso_bruto::float AS "pesoBruto",
    tara_palet::float AS "taraPalet", tara_caja::float AS "taraCaja",
    nacionalidad, responsable, orden_compra AS "ordenCompra",
    peso_neto::float AS "pesoNeto"
  FROM recepciones_mp
  ORDER BY fecha_recepcion ASC, id ASC
`;

async function obtenerRecepcionesMP(forzar = false) {
  if (!pool) {
    return await sincronizarSheetsANeon();
  }

  if (forzar) {
    await sincronizarSheetsANeon();
  }

  let res = await pool.query(SQL_LEER_RECEPCIONES);

  if (res.rows.length === 0) {
    await sincronizarSheetsANeon();
    res = await pool.query(SQL_LEER_RECEPCIONES);
  }

  return res.rows;
}

app.get("/api/recepciones", async (req, res) => {
  try {
    const forzar = req.query.refresh === "true";
    const data = await obtenerRecepcionesMP(forzar);
    return res.status(200).json({ ok: true, total: data.length, data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// 6. Chat IA con Function Calling exacto sobre RECEPCION_MP
app.post("/api/ia/recepcion", express.json({ limit: "15mb" }), async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: "Falta GEMINI_API_KEY en Cloud Run." });

    const pregunta = (req.body && req.body.pregunta || "").trim();
    const audioBase64 = req.body && req.body.audioBase64;
    const mimeType = (req.body && req.body.mimeType) || "audio/webm";

    if (!pregunta && !audioBase64) {
      return res.status(400).json({ error: "Escribe una pregunta o envía un audio." });
    }

    const { GoogleGenAI, Type } = await import("@google/genai");
    const ai = new GoogleGenAI({ apiKey });
    const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());

    const tools = [{
      functionDeclarations: [{
        name: "consultarKilosRecibidos",
        description: "Calcula kilos netos, cajas y palets exactos filtrando por producto, proveedor o rango de fechas.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            producto: { type: Type.STRING, description: "Nombre o parte del producto (ej: trutro, abastero, trimming, cogote, pulpa)" },
            proveedor: { type: Type.STRING, description: "Nombre o parte del proveedor (ej: Agrosuper, Don Pollo, Carnes Ñubles)" },
            fechaInicio: { type: Type.STRING, description: "Fecha inicio YYYY-MM-DD" },
            fechaFin: { type: Type.STRING, description: "Fecha fin YYYY-MM-DD" }
          }
        }
      }]
    }];

    // Si viene audio, se envía directo a Gemini; si no, va el texto
    const partesUsuario = audioBase64
      ? [
          { inlineData: { mimeType, data: audioBase64 } },
          { text: "Escucha la consulta de voz del usuario sobre recepciones de planta y usa consultarKilosRecibidos para responder con cifras exactas." }
        ]
      : [{ text: pregunta }];

    const primeraResp = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: [{ role: "user", parts: partesUsuario }],
      config: {
        systemInstruction: `Eres el asistente IA de recepciones de una planta procesadora de carnes en Chile (PRODEA). Hoy es ${hoy}. Si el usuario no indica el año, asume ${hoy.slice(0, 4)}. Vocabulario frecuente de planta: trutro pollo deshuesado, abastero, pulpa pierna, posta negra, lomo liso, lomo centro, pechuga, asiento, osobuco, cogote block, recortes trimming 80/20, Agrosuper, Don Pollo, Carnes Ñubles, Interandina. Usa siempre consultarKilosRecibidos para responder con cifras exactas y tono ejecutivo claro.`,
        tools
      }
    });

    if (primeraResp.functionCalls && primeraResp.functionCalls.length > 0) {
      const call = primeraResp.functionCalls[0];
      const { producto, proveedor, fechaInicio, fechaFin } = call.args || {};
      const datos = await obtenerRecepcionesMP();

      const coincideFlexible = (textoBase, busqueda) => {
        if (!busqueda) return true;
        const limpiar = (t) =>
          String(t || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/\btruto\b/g, "trutro");
        const base = limpiar(textoBase);
        const conectores = new Set(["de", "del", "la", "el", "los", "las", "en", "con", "sin", "para", "por"]);
        const palabras = limpiar(busqueda).split(/\s+/).filter((p) => p.length > 1 && !conectores.has(p));
        return palabras.every((p) => base.includes(p) || (p.length >= 4 && base.includes(p.slice(0, 4))));
      };

      const filtrados = datos.filter((r) => {
        const fechaISO = String(r.fechaRecepcion || "").slice(0, 10);
        if (producto && !coincideFlexible(r.nombreProducto, producto)) return false;
        if (proveedor && !coincideFlexible(r.proveedor, proveedor)) return false;
        if (fechaInicio && fechaISO < fechaInicio) return false;
        if (fechaFin && fechaISO > fechaFin) return false;
        return true;
      });

      const totalKilosNetos = Number(filtrados.reduce((acc, r) => acc + Number(r.pesoNeto || 0), 0).toFixed(2));
      const totalCajas = filtrados.reduce((acc, r) => acc + Number(r.nroBultos || 0), 0);
      const porProducto = {};
      filtrados.forEach((r) => {
        porProducto[r.nombreProducto] = Number(((porProducto[r.nombreProducto] || 0) + Number(r.pesoNeto || 0)).toFixed(2));
      });

      const respuestaFinal = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: [
          { role: "user", parts: partesUsuario },
          primeraResp.candidates[0].content,
          { role: "user", parts: [{ functionResponse: { name: call.name, response: { registros: filtrados.length, totalKilosNetos, totalCajas, porProducto } } }] }
        ]
      });

      const textoFinal =
        respuestaFinal.text ||
        respuestaFinal.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join("\n") ||
        `Encontré ${filtrados.length} registros con un total de ${totalKilosNetos} kilos netos y ${totalCajas} cajas.`;

      return res.status(200).json({ ok: true, respuesta: textoFinal });
    }

    const textoDirecto = primeraResp.text || "No pude interpretar la consulta. Intenta indicando una fecha o producto.";
    return res.status(200).json({ ok: true, respuesta: textoDirecto });
  } catch (err) {
    console.error("Error en /api/ia/recepcion:", err);
    return res.status(200).json({ ok: false, respuesta: "Error del servidor: " + err.message, error: err.message });
  }
});

app.post("/api/ia/recepcion", express.json({ limit: "15mb" }), async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: "Falta configurar GEMINI_API_KEY en Cloud Run." });

    const pregunta = (req.body && req.body.pregunta || "").trim();
    if (!pregunta) return res.status(400).json({ error: "Escribe una pregunta." });

    const urlSheet = "https://script.google.com/macros/s/AKfycbyLqUV8YBxd1Y2kxyT_Jyi0KMbr3cYfJ4Oys1KmfSFPOFN1OmQUlL0XCUyNbp8_sNVD/exec?key=MI_CLAVE_SECRETA_2026&vista=quiebres";
    const dataResp = await fetch(urlSheet);
    const erp = await dataResp.json();

    const prompt = [
      "Eres el asistente de planificación e inventario de planta.",
      "Responde en español, de forma clara, directa y con cifras exactas basadas SOLO en estos datos del ERP (JSON).",
      "Si un producto tiene saldo negativo (Stock Inicial + Produccion - Despachos < 0), indícalo claramente como quiebre.",
      "No inventes datos ni menciones códigos internos.",
      "Fecha actual: " + new Date().toISOString().split("T")[0],
      "DATOS DEL ERP: " + JSON.stringify(erp),
      "PREGUNTA DEL USUARIO: " + pregunta
    ].join("\n\n");

    const aiResp = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-4-argon:generateContent", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });

    const aiData = await aiResp.json();
    const texto = aiData?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!texto) return res.status(500).json({ error: aiData?.error?.message || "Sin respuesta de Gemini." });

    return res.status(200).json({ respuesta: texto });
  } catch (err) {
    return res.status(500).json({ error: "Error al consultar el asistente IA." });
  }
});

// 7. Importar Pauta Congelado desde Imagen con Gemini
app.post('/api/pauta-congelado/importar-imagen', async (req, res) => {
  try {
    const { imagenBase64, mimeType, maestroProductos = [] } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ ok: false, error: 'Falta configurar GEMINI_API_KEY en Cloud Run.' });
    }
    if (!imagenBase64) {
      return res.status(400).json({ ok: false, error: 'No se recibió ninguna imagen.' });
    }

    const catalogoTexto = maestroProductos
      .map(p => `${p.codigo} | ${p.nombre}`)
      .join('\n');

    const prompt = `
Eres un asistente de planificación de planta de alimentos (PRODEA).
Analiza la imagen de la "PAUTA PRODUCCION CONGELADO" y extrae TODOS los ítems con producto o kilos solicitados.

Reglas estrictas:
1. "sala" debe ser exactamente una de: "ELABORACION", "PREPARACION", "PORCIONADO", "MOLIDAS_AGROSUPER", "RECEPCION", "DESPACHO".
2. "subseccion" debe corresponder a la etiqueta vertical de la tabla (ej: "CHURRASCOS", "CUBOS", "MOLIDAS", "MANGAS", "BLOQUE", "PORCIONADO", "AGROSUPER").
3. "turno" debe ser "NOCHE", "DIA" o "".
4. "solicitado" debe ser un número entero en kilos (ej: 2.500 -> 2500). Si está vacío, pon 0.
5. "observacion": guarda aquí notas en rojo o entre paréntesis (ej: "se despacha lunes 07 dic", "utilizar 5.100 kilos de pulpa").
6. Cruza cada producto contra este MAESTRO OFICIAL (código | nombre). Si encuentras coincidencia clara (aunque haya errores de tipeo como "Agrusuper"), devuelve el "codigo" y "producto" oficiales. Si NO existe en el maestro, deja "codigo": "" y pon el texto limpio en "producto".

MAESTRO OFICIAL:
${catalogoTexto}

Devuelve SOLO un JSON válido con esta estructura exacta:
{
  "fechaPauta": "YYYY-MM-DD",
  "filas": [
    {
      "sala": "ELABORACION",
      "subseccion": "CHURRASCOS",
      "turno": "NOCHE",
      "codigo": "P-012",
      "producto": "Nombre oficial o texto leído",
      "solicitado": 2500,
      "observacion": ""
    }
  ]
}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType || 'image/png', data: imagenBase64 } }
          ]
        }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1
        }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(500).json({ ok: false, error: data.error?.message || 'Error en Gemini API' });
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);

    return res.json({ ok: true, fechaPauta: parsed.fechaPauta || '', filas: parsed.filas || [] });
  } catch (err) {
    console.error('Error importando imagen:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// 8. Importar Nota de Venta (Imagen o PDF) para Pauta SMU
app.post('/api/pauta-smu/importar-nv', async (req, res) => {
  try {
    const { archivoBase64, mimeType } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ ok: false, error: 'Falta configurar GEMINI_API_KEY en Cloud Run.' });
    }
    if (!archivoBase64) {
      return res.status(400).json({ ok: false, error: 'No se recibió ningún archivo.' });
    }

    const prompt = `
Eres un asistente de planificación de PRODEA S.A.
Analiza esta Nota de Venta (NV) de SMU (Rendic Hermanos) y extrae los datos exactos para la Pauta de Producción SMU.

Mapeo obligatorio de códigos NV a códigos SMU:
- 1107570 -> PM25 (Molida Pollo 250g)
- 1107061 -> TP25 (Tiritas Pollo 250g)
- 1108810 -> PL35 (Pechuga Laminada 350g)
- 1106955 -> PD70 (Pechuga Deshuesada 700g)
- 1109095 -> CM25 (Molida Cerdo 250g)
- 1109013 -> TC25 (Tiritas Cerdo 250g)
- 1109415 -> MC60 (Medallón Lomo Cerdo 600g)
- 1109724 -> BC60 (Bife Lomo Cerdo 600g)

Reglas:
1. "fechaDespacho": toma la "Fecha de Entrega" y formatéala como "DíaSemana DD/MM - 8am" (ej: si es 08/12/2026 -> "Martes 08/12 - 8am").
2. "ordenCompra": extrae el número de "N° OC" (solo dígitos/texto limpio).
3. "cantidades": objeto donde cada clave es el código SMU y el valor es el número entero de la columna "Cantidad" (Rentapack). Si un producto no aparece en la NV, pon 0.

Devuelve SOLO un JSON válido con esta estructura exacta:
{
  "fechaDespacho": "Martes 08/12 - 8am",
  "ordenCompra": "7000593232",
  "cantidades": {
    "PM25": 0,
    "TP25": 0,
    "PL35": 0,
    "PD70": 0,
    "CM25": 0,
    "TC25": 0,
    "MC60": 0,
    "BC60": 0
  }
}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType || 'image/png', data: archivoBase64 } }
          ]
        }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1
        }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(500).json({ ok: false, error: data.error?.message || 'Error en Gemini API' });
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);

    return res.json({
      ok: true,
      fechaDespacho: parsed.fechaDespacho || '',
      ordenCompra: parsed.ordenCompra || '',
      cantidades: parsed.cantidades || {}
    });
  } catch (err) {
    console.error('Error importando NV SMU:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/asistente", (req, res) => {
  return res.sendFile(path.join(__dirname, "public", "asistente.html"));
});

// ============================================================================
// 9. RECEPCIÓN CON OC, PESAJE POR FOTO Y TRAZABILIDAD QR (NEON POSTGRESQL)
// ============================================================================
async function inicializarTablasTrazabilidad() {
  if (!pool) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ordenes_compra_mp (
        nro_oc VARCHAR(50) PRIMARY KEY,
        proveedor VARCHAR(200) NOT NULL,
        fecha_emision DATE,
        fecha_entrega DATE,
        estado VARCHAR(30) DEFAULT 'ABIERTA',
        creado_en TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ordenes_compra_items (
        id SERIAL PRIMARY KEY,
        nro_oc VARCHAR(50) REFERENCES ordenes_compra_mp(nro_oc) ON DELETE CASCADE,
        codigo_producto VARCHAR(50),
        nombre_producto VARCHAR(250) NOT NULL,
        kilos_solicitados NUMERIC(12, 2) NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS lotes_trazabilidad (
        lote_id VARCHAR(60) PRIMARY KEY,
        tipo VARCHAR(10) NOT NULL DEFAULT 'MP',
        nro_oc VARCHAR(50),
        nro_folio VARCHAR(50),
        nombre_producto VARCHAR(250) NOT NULL,
        proveedor VARCHAR(200),
        envase VARCHAR(120),
        fecha_faena DATE,
        nro_factura_guia VARCHAR(80),
        nro_bultos INTEGER DEFAULT 0,
        peso_bruto NUMERIC(12, 2) DEFAULT 0,
        tara_palet NUMERIC(10, 2) DEFAULT 0,
        tara_caja NUMERIC(10, 2) DEFAULT 0,
        peso_neto NUMERIC(12, 2) DEFAULT 0,
        saldo_disponible NUMERIC(12, 2) DEFAULT 0,
        nacionalidad VARCHAR(80),
        responsable VARCHAR(120),
        creado_en TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS trazabilidad_genealogia (
        id SERIAL PRIMARY KEY,
        lote_madre_id VARCHAR(60) REFERENCES lotes_trazabilidad(lote_id),
        lote_hijo_id VARCHAR(60) REFERENCES lotes_trazabilidad(lote_id),
        kilos_usados NUMERIC(12, 2) NOT NULL,
        sala VARCHAR(80),
        responsable VARCHAR(120),
        fecha_proceso TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log('[Neon] Tablas de OC y Trazabilidad QR verificadas OK.');
  } catch (err) {
    console.error('[Neon] Error creando tablas de trazabilidad:', err.message);
  }
}
inicializarTablasTrazabilidad();

// 9.1 Leer Orden de Compra desde Imagen o PDF con Gemini
app.post('/api/recepcion-oc/leer-oc', async (req, res) => {
  try {
    const { archivoBase64, mimeType } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ ok: false, error: 'Falta GEMINI_API_KEY.' });
    if (!archivoBase64) return res.status(400).json({ ok: false, error: 'No se recibió archivo.' });

    const prompt = `
Eres un asistente de recepción de planta de alimentos (PRODEA S.A.).
Analiza esta Orden de Compra (OC) y extrae los datos exactos.
Devuelve SOLO un JSON válido con esta estructura:
{
  "nroOc": "28091",
  "proveedor": "COM. INTERANDINA",
  "fechaEmision": "YYYY-MM-DD",
  "fechaEntrega": "YYYY-MM-DD",
  "items": [
    {
      "codigo": "1037005",
      "nombre": "ASIENTO VACIO PARA CICLO 3",
      "kilosSolicitados": 1629.64
    }
  ]
}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType || 'image/jpeg', data: archivoBase64 } }
          ]
        }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
      })
    });

    const data = await response.json();
    if (!response.ok) return res.status(500).json({ ok: false, error: data.error?.message || 'Error Gemini' });

    const parsed = JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
    return res.json({ ok: true, oc: parsed });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// 9.2 Guardar una OC abierta en Neon
app.post('/api/recepcion-oc/crear', async (req, res) => {
  if (!pool) return res.status(500).json({ ok: false, error: 'Neon DATABASE_URL no configurada.' });
  try {
    const { nroOc, proveedor, fechaEmision, fechaEntrega, items = [] } = req.body;
    if (!nroOc || !proveedor) return res.status(400).json({ ok: false, error: 'Falta Nro. OC o Proveedor.' });

    await pool.query(
      `INSERT INTO ordenes_compra_mp (nro_oc, proveedor, fecha_emision, fecha_entrega, estado)
       VALUES ($1, $2, $3, $4, 'ABIERTA')
       ON CONFLICT (nro_oc) DO UPDATE SET proveedor = EXCLUDED.proveedor, fecha_entrega = EXCLUDED.fecha_entrega`,
      [String(nroOc).trim(), proveedor.trim(), fechaValidaSQL(fechaEmision), fechaValidaSQL(fechaEntrega)]
    );

    await pool.query(`DELETE FROM ordenes_compra_items WHERE nro_oc = $1`, [String(nroOc).trim()]);

    for (const it of items) {
      await pool.query(
        `INSERT INTO ordenes_compra_items (nro_oc, codigo_producto, nombre_producto, kilos_solicitados)
         VALUES ($1, $2, $3, $4)`,
        [String(nroOc).trim(), it.codigo || '', it.nombre || '', Number(it.kilosSolicitados) || 0]
      );
    }

    return res.json({ ok: true, nroOc: String(nroOc).trim() });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// 9.3 Listar OCs abiertas con su avance real (kilos recibidos vs solicitados)
app.get('/api/recepcion-oc/abiertas', async (req, res) => {
  if (!pool) return res.json({ ok: true, ordenes: [] });
  try {
    const ocs = await pool.query(`
      SELECT nro_oc AS "nroOc", proveedor,
             TO_CHAR(fecha_emision, 'YYYY-MM-DD') AS "fechaEmision",
             TO_CHAR(fecha_entrega, 'YYYY-MM-DD') AS "fechaEntrega",
             estado
      FROM ordenes_compra_mp
      WHERE estado = 'ABIERTA'
      ORDER BY creado_en DESC
      LIMIT 30
    `);

    const resultado = [];
    for (const oc of ocs.rows) {
      const itemsRes = await pool.query(`
        SELECT i.id, i.codigo_producto AS "codigo", i.nombre_producto AS "nombre",
               i.kilos_solicitados::float AS "kilosSolicitados",
               COALESCE((
                 SELECT SUM(l.peso_neto)::float
                 FROM lotes_trazabilidad l
                 WHERE l.nro_oc = i.nro_oc AND l.nombre_producto = i.nombre_producto
               ), 0) AS "kilosRecibidos",
               COALESCE((
                 SELECT COUNT(*)::int
                 FROM lotes_trazabilidad l
                 WHERE l.nro_oc = i.nro_oc AND l.nombre_producto = i.nombre_producto
               ), 0) AS "palletsRecibidos"
        FROM ordenes_compra_items i
        WHERE i.nro_oc = $1
        ORDER BY i.id ASC
      `, [oc.nroOc]);

      const lotesRes = await pool.query(`
        SELECT lote_id AS "loteId", nro_folio AS "nroFolio", nombre_producto AS "nombreProducto",
               nro_bultos AS "nroBultos", peso_bruto::float AS "pesoBruto",
               tara_palet::float AS "taraPalet", tara_caja::float AS "taraCaja",
               peso_neto::float AS "pesoNeto", TO_CHAR(fecha_faena, 'YYYY-MM-DD') AS "fechaFaena",
               envase, nro_factura_guia AS "nroFacturaGuia", nacionalidad, responsable
        FROM lotes_trazabilidad
        WHERE nro_oc = $1
        ORDER BY creado_en DESC
      `, [oc.nroOc]);

      resultado.push({ ...oc, items: itemsRes.rows, pallets: lotesRes.rows });
    }

    return res.json({ ok: true, ordenes: resultado });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// 9.4 Leer visor digital de la pesa por foto con Gemini
app.post('/api/recepcion-oc/leer-pesa', async (req, res) => {
  try {
    const { archivoBase64, mimeType } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ ok: false, error: 'Falta GEMINI_API_KEY.' });
    if (!archivoBase64) return res.status(400).json({ ok: false, error: 'No se recibió foto.' });

    const prompt = `
Lee el número principal del visor digital de esta balanza/pesa industrial en kilogramos.
Devuelve SOLO un JSON válido: { "pesoBruto": 790.5 }
Si no se logra leer un número claro, devuelve { "pesoBruto": 0 }.`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType || 'image/jpeg', data: archivoBase64 } }
          ]
        }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
      })
    });

    const data = await response.json();
    const parsed = JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
    return res.json({ ok: true, pesoBruto: Number(parsed.pesoBruto) || 0 });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// 9.5 Registrar Pallet recibido y generar Código Único (Lote QR)
app.post('/api/recepcion-oc/registrar-pallet', async (req, res) => {
  if (!pool) return res.status(500).json({ ok: false, error: 'Neon DATABASE_URL no configurada.' });
  try {
    const b = req.body || {};
    const pesoBruto = Number(b.pesoBruto) || 0;
    const taraPalet = Number(b.taraPalet) || 0;
    const taraCaja = Number(b.taraCaja) || 0;
    const nroBultos = Number(b.nroBultos) || 0;
    const pesoNeto = Number(Math.max(0, pesoBruto - taraPalet - (nroBultos * taraCaja)).toFixed(2));

    // Genera código único: MP-YYMMDD-XXXX (ej: MP-261204-4821)
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
    const yymmdd = hoy.replace(/-/g, '').slice(2);
    const sufijo = String(Math.floor(1000 + Math.random() * 9000));
    const loteId = `MP-${yymmdd}-${sufijo}`;

    await pool.query(`
      INSERT INTO lotes_trazabilidad (
        lote_id, tipo, nro_oc, nro_folio, nombre_producto, proveedor,
        envase, fecha_faena, nro_factura_guia, nro_bultos,
        peso_bruto, tara_palet, tara_caja, peso_neto, saldo_disponible,
        nacionalidad, responsable
      ) VALUES ($1,'MP',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13,$14,$15)
    `, [
      loteId, b.nroOc || '', b.nroFolio || '', b.nombreProducto || '', b.proveedor || '',
      b.envase || '', fechaValidaSQL(b.fechaFaena), b.nroFacturaGuia || '', nroBultos,
      pesoBruto, taraPalet, taraCaja, pesoNeto, b.nacionalidad || 'CHILE', b.responsable || ''
    ]);

    // Espejo automático en segundo plano hacia RECEPCION_MP (pestaña RECEPCION_APP)
    const urlEspejoSheets = 'https://script.google.com/macros/s/AKfycbwGaTEvMBUP-csPEa-0Wu20yCONs7WTPQKDKVmWUui2pTmLKS3fBzZHjP40lC0ykoQgiA/exec';
    fetch(urlEspejoSheets, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: 'MI_CLAVE_SECRETA_2026',
        loteId,
        nroOc: b.nroOc || '',
        nroFolio: b.nroFolio || '',
        nombreProducto: b.nombreProducto || '',
        proveedor: b.proveedor || '',
        envase: b.envase || '',
        fechaFaena: b.fechaFaena || '',
        nroFacturaGuia: b.nroFacturaGuia || '',
        nroBultos,
        pesoBruto,
        taraPalet,
        taraCaja,
        pesoNeto,
        nacionalidad: b.nacionalidad || 'CHILE',
        responsable: b.responsable || ''
      })
    }).catch((e) => console.error('[Sheets Espejo] Error:', e.message));

    return res.json({
      ok: true,
      pallet: {
        loteId,
        nroOc: b.nroOc || '',
        nroFolio: b.nroFolio || '',
        nombreProducto: b.nombreProducto || '',
        proveedor: b.proveedor || '',
        fechaFaena: b.fechaFaena || '',
        nroBultos,
        pesoBruto,
        pesoNeto
      }
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// 9.6 Obtener Informe del Día (Resumen + Detalle) desde Neon
app.get('/api/recepcion-oc/informe-dia', async (req, res) => {
  if (!pool) return res.json({ ok: true, resumen: [], detalle: [], totalKilos: 0 });
  try {
    const hoyChile = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
    const fecha = req.query.fecha || hoyChile;

    const resumenRes = await pool.query(`
      SELECT
        COALESCE(NULLIF(nro_factura_guia, ''), 'S/N') AS "nroFactura",
        COALESCE(proveedor, '') AS "proveedor",
        COALESCE(nombre_producto, '') AS "producto",
        ROUND(SUM(peso_neto)::numeric, 2)::float AS "kilos",
        COALESCE(envase, '') AS "marca",
        TO_CHAR(MIN(creado_en AT TIME ZONE 'America/Santiago'), 'HH24:MI') AS "hora"
      FROM lotes_trazabilidad
      WHERE tipo = 'MP'
        AND DATE(creado_en AT TIME ZONE 'America/Santiago') = $1::date
      GROUP BY nro_factura_guia, proveedor, nombre_producto, envase
      ORDER BY MIN(creado_en) ASC
    `, [fecha]);

    const detalleRes = await pool.query(`
      SELECT
        lote_id AS "loteId",
        nro_oc AS "nroOc",
        nro_folio AS "nroFolio",
        TO_CHAR(creado_en AT TIME ZONE 'America/Santiago', 'DD-MM') AS "fechaRecepcion",
        TO_CHAR(creado_en AT TIME ZONE 'America/Santiago', 'HH24:MI') AS "hora",
        nombre_producto AS "nombreProducto",
        proveedor,
        envase,
        TO_CHAR(fecha_faena, 'DD-MM') AS "fechaFaena",
        nro_factura_guia AS "nroFacturaGuia",
        nro_bultos AS "nroBultos",
        peso_bruto::float AS "pesoBruto",
        tara_palet::float AS "taraPalet",
        tara_caja::float AS "taraCaja",
        peso_neto::float AS "pesoNeto",
        nacionalidad,
        responsable
      FROM lotes_trazabilidad
      WHERE tipo = 'MP'
        AND DATE(creado_en AT TIME ZONE 'America/Santiago') = $1::date
      ORDER BY creado_en ASC
    `, [fecha]);

    const totalKilos = Number(
      resumenRes.rows.reduce((acc, r) => acc + (Number(r.kilos) || 0), 0).toFixed(2)
    );

    return res.json({
      ok: true,
      fecha,
      resumen: resumenRes.rows,
      detalle: detalleRes.rows,
      totalKilos
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// 9.7 Enviar Informe del Día por correo vía Apps Script
app.post('/api/recepcion-oc/enviar-informe-dia', async (req, res) => {
  try {
    const { fecha, fechaTexto, destinatarios, htmlBody } = req.body;
    const urlEspejoSheets = 'https://script.google.com/macros/s/AKfycbwGaTEvMBUP-csPEa-0Wu20yCONs7WTPQKDKVmWUui2pTmLKS3fBzZHjP40lC0ykoQgiA/exec';

    const resp = await fetch(urlEspejoSheets, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: 'MI_CLAVE_SECRETA_2026',
        accion: 'enviarCorreoInforme',
        fecha,
        fechaTexto,
        destinatarios,
        htmlBody
      })
    });

    const data = await resp.json();
    return res.json(data);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/registrar", express.json(), async (req, res) => {
  try {
    const url = "https://script.google.com/macros/s/AKfycbyLqUV8YBxd1Y2kxyT_Jyi0KMbr3cYfJ4Oys1KmfSFPOFN1OmQUlL0XCUyNbp8_sNVD/exec";
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...req.body, key: "MI_CLAVE_SECRETA_2026" })
    });
    const data = await resp.json();
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: "No se pudo guardar el registro." });
  }
});

app.get("/registrar", (req, res) => {
  return res.sendFile(path.join(__dirname, "public", "registrar.html"));
});

app.get("/saldos", (req, res) => {
  return res.sendFile(path.join(__dirname, "public", "saldos.html"));
});

app.get("/quiebres", (req, res) => {
  return res.sendFile(path.join(__dirname, "public", "quiebres.html"));
});
// === CONFIGURACIÓN PWA Y GOOGLE PLAY STORE (TWA) ===
app.use('/icons', express.static(path.join(__dirname, 'public', 'icons')));

app.get('/manifest.webmanifest', (req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json');
  res.json({
    name: 'MiInventario - Control de Planta',
    short_name: 'MiInventario',
    description: 'Recepción con OC, pesaje, trazabilidad QR e inventario de planta.',
    theme_color: '#0f172a',
    background_color: '#f8fafc',
    display: 'standalone',
    orientation: 'portrait',
    scope: '/',
    start_url: '/',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
    ]
  });
});

app.get('/sw.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript');
  res.send(`
    self.addEventListener('install', () => self.skipWaiting());
    self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
    self.addEventListener('fetch', () => {});
  `);
});

app.get('/privacidad', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Política de Privacidad - MiInventario</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 780px; margin: 32px auto; padding: 0 20px; color: #1e293b; line-height: 1.6; }
    h1 { color: #0f172a; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px; }
    h2 { color: #0f3a60; margin-top: 24px; font-size: 18px; }
  </style>
</head>
<body>
  <h1>Política de Privacidad – MiInventario</h1>
  <p>Última actualización: Diciembre 2026</p>
  <h2>1. Uso de la aplicación</h2>
  <p>MiInventario es una aplicación de gestión operativa para recepción de materias primas, pesaje, trazabilidad QR, planificación e inventario. El acceso está restringido a usuarios autorizados.</p>
  <h2>2. Permiso de cámara y archivos</h2>
  <p>La cámara y galería se utilizan únicamente para fotografiar Órdenes de Compra, documentos y visores de balanzas industriales. Las imágenes no se comparten con terceros con fines publicitarios.</p>
  <h2>3. Contacto</h2>
  <p>Para soporte o eliminación de datos, escriba a: <strong>rfsalazar2009@gmail.com</strong>.</p>
</body>
</html>`);
});

app.get('/.well-known/assetlinks.json', (req, res) => {
  const filePath = path.join(__dirname, 'public', '.well-known', 'assetlinks.json');
  if (fs.existsSync(filePath)) return res.sendFile(filePath);
  return res.status(404).json({ error: 'assetlinks.json aún no configurado' });
});
// GET /api/trazabilidad?codigo=F-300 (o ?codigo=PT-C)
app.get('/api/trazabilidad', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const codigo = (req.query.codigo || '').trim();
    if (!codigo) {
      return res.status(400).json({ ok: false, error: 'Falta el parámetro ?codigo=' });
    }

    // 1. Resolver si el usuario ingresó un Folio manual o un Lote QR
    const resolveSql = `
      SELECT
        CASE
          WHEN folio_padre = $1 THEN lote_padre
          WHEN folio_hijo  = $1 THEN lote_hijo
        END AS lote
      FROM trazabilidad_consumos
      WHERE folio_padre = $1 OR folio_hijo = $1
      LIMIT 1;
    `;
    const resolveRes = await pool.query(resolveSql, [codigo]);
    const lote = resolveRes.rows[0]?.lote || codigo;

    // 2. Consulta recursiva HACIA ATRÁS (Origen / Ingredientes)
    const atrasSql = `
      WITH RECURSIVE genealogia AS (
        SELECT
          1 AS nivel,
          lote_hijo,
          lote_padre,
          COALESCE(NULLIF(folio_hijo, ''), 'Sin folio manual') AS folio_hijo,
          COALESCE(NULLIF(folio_padre, ''), 'Sin folio manual') AS folio_padre,
          tipo_mov,
          kilos,
          orden_prod,
          ARRAY[lote_hijo, lote_padre]::VARCHAR[] AS ruta
        FROM trazabilidad_consumos
        WHERE lote_hijo = $1

        UNION ALL

        SELECT
          g.nivel + 1,
          t.lote_hijo,
          t.lote_padre,
          COALESCE(NULLIF(t.folio_hijo, ''), 'Sin folio manual'),
          COALESCE(NULLIF(t.folio_padre, ''), 'Sin folio manual'),
          t.tipo_mov,
          t.kilos,
          t.orden_prod,
          g.ruta || t.lote_padre
        FROM trazabilidad_consumos t
        INNER JOIN genealogia g ON t.lote_hijo = g.lote_padre
        WHERE NOT (t.lote_padre = ANY(g.ruta)) AND g.nivel < 50
      )
      SELECT
        nivel,
        lote_hijo || ' (' || folio_hijo || ')' AS producto,
        lote_padre || ' (' || folio_padre || ')' AS ingrediente,
        tipo_mov AS tipo,
        kilos::FLOAT AS kilos,
        orden_prod AS orden
      FROM genealogia
      ORDER BY nivel;
    `;

    // 3. Consulta recursiva HACIA ADELANTE (Destino / Recall)
    const adelanteSql = `
      WITH RECURSIVE destino AS (
        SELECT
          1 AS nivel,
          lote_padre,
          lote_hijo,
          COALESCE(NULLIF(folio_padre, ''), 'Sin folio manual') AS folio_padre,
          COALESCE(NULLIF(folio_hijo, ''), 'Sin folio manual') AS folio_hijo,
          tipo_mov,
          kilos,
          orden_prod,
          ARRAY[lote_padre, lote_hijo]::VARCHAR[] AS ruta
        FROM trazabilidad_consumos
        WHERE lote_padre = $1

        UNION ALL

        SELECT
          d.nivel + 1,
          t.lote_padre,
          t.lote_hijo,
          COALESCE(NULLIF(t.folio_padre, ''), 'Sin folio manual'),
          COALESCE(NULLIF(t.folio_hijo, ''), 'Sin folio manual'),
          t.tipo_mov,
          t.kilos,
          t.orden_prod,
          d.ruta || t.lote_hijo
        FROM trazabilidad_consumos t
        INNER JOIN destino d ON t.lote_padre = d.lote_hijo
        WHERE NOT (t.lote_hijo = ANY(d.ruta)) AND d.nivel < 50
      )
      SELECT
        nivel,
        lote_padre || ' (' || folio_padre || ')' AS desde,
        lote_hijo || ' (' || folio_hijo || ')' AS hacia,
        tipo_mov AS tipo,
        kilos::FLOAT AS kilos,
        orden_prod AS orden
      FROM destino
      ORDER BY nivel;
    `;

    const [atrasRes, adelanteRes] = await Promise.all([
      pool.query(atrasSql, [lote]),
      pool.query(adelanteSql, [lote])
    ]);

    res.json({
      ok: true,
      buscado: codigo,
      loteResuelto: lote,
      haciaAtras: atrasRes.rows,
      haciaAdelante: adelanteRes.rows
    });
  } catch (err) {
    console.error('Error trazabilidad GET:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/trazabilidad (Registrar consumo / envasado / reproceso)
app.post('/api/trazabilidad', async (req, res) => {
  try {
    const {
      orden = '',
      tipo = 'CONSUMO_PP',
      lotePadre,
      loteHijo,
      kilos,
      responsable = '',
      folioPadre = null,
      folioHijo = null
    } = req.body;

    if (!lotePadre || !loteHijo || !kilos) {
      return res.status(400).json({ ok: false, error: 'lotePadre, loteHijo y kilos son obligatorios' });
    }

    const insertSql = `
      INSERT INTO trazabilidad_consumos
        (orden_prod, tipo_mov, lote_padre, lote_hijo, kilos, responsable, folio_padre, folio_hijo)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *;
    `;

    const result = await pool.query(insertSql, [
      orden,
      tipo,
      String(lotePadre).trim(),
      String(loteHijo).trim(),
      Number(kilos),
      responsable,
      folioPadre ? String(folioPadre).trim() : null,
      folioHijo ? String(folioHijo).trim() : null
    ]);

    res.status(201).json({ ok: true, movimiento: result.rows[0] });
  } catch (err) {
    console.error('Error trazabilidad POST:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});
// GET /api/ordenes-produccion?fecha=2026-12-07&pauta=TOTTUS_VACUNO&producto=Posta
app.get('/api/ordenes-produccion', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const { fecha, pauta, producto } = req.query;
    const condiciones = [];
    const valores = [];

    if (fecha) {
      valores.push(String(fecha).trim());
      condiciones.push(`fecha = $${valores.length}`);
    }
    if (pauta) {
      valores.push(String(pauta).trim());
      condiciones.push(`pauta = $${valores.length}`);
    }
    if (producto) {
      valores.push(`%${String(producto).trim()}%`);
      condiciones.push(`producto ILIKE $${valores.length}`);
    }

    const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const sql = `
      SELECT *
      FROM ordenes_produccion
      ${where}
      ORDER BY fecha DESC, id DESC
      LIMIT 200;
    `;
    const result = await pool.query(sql, valores);
    res.json({ ok: true, ordenes: result.rows });
  } catch (err) {
    console.error('Error GET /api/ordenes-produccion:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/ordenes-produccion (Registra OP + Balance de Masas)
app.post('/api/ordenes-produccion', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const {
      codigo_op,
      fecha,
      turno = 'DIA',
      pauta,
      producto,
      rentapacks_plan = 0,
      rentapacks_real = 0,
      kilos_mp = 0,
      kilos_pt = 0,
      kilos_pp = 0,
      kilos_despunte = 0,
      kilos_merma = 0,
      kilos_decomiso = 0,
      motivo_decomiso = null,
      responsable = '',
      estado = 'CERRADA'
    } = req.body;

    if (!pauta || !producto) {
      return res.status(400).json({ ok: false, error: 'Pauta y Producto son obligatorios.' });
    }

    const fechaFinal = fecha || new Date().toISOString().slice(0, 10);
    const codigoFinal = (codigo_op && String(codigo_op).trim())
      || `OP-${fechaFinal.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const insertSQL = `
      INSERT INTO ordenes_produccion (
        codigo_op, fecha, turno, pauta, producto,
        rentapacks_plan, rentapacks_real,
        kilos_mp, kilos_pt, kilos_pp, kilos_despunte, kilos_merma, kilos_decomiso,
        motivo_decomiso, responsable, estado
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
      RETURNING *;
    `;

    const result = await pool.query(insertSQL, [
      codigoFinal,
      fechaFinal,
      String(turno).trim().toUpperCase(),
      String(pauta).trim(),
      String(producto).trim(),
      Number(rentapacks_plan) || 0,
      Number(rentapacks_real) || 0,
      Number(kilos_mp) || 0,
      Number(kilos_pt) || 0,
      Number(kilos_pp) || 0,
      Number(kilos_despunte) || 0,
      Number(kilos_merma) || 0,
      Number(kilos_decomiso) || 0,
      motivo_decomiso ? String(motivo_decomiso).trim() : null,
      responsable ? String(responsable).trim() : null,
      String(estado).trim().toUpperCase()
    ]);

    res.status(201).json({ ok: true, orden: result.rows[0] });
  } catch (err) {
    console.error('Error POST /api/ordenes-produccion:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});
// ============================================================
// PAUTAS PROGRAMADAS (TOTTUS VACUNO, SMU VACUNO, FRESCOS, ETC.)
// ============================================================

// 1. GET /api/pautas-programadas?tipo_pauta=TOTTUS_VACUNO&estado=ACTIVA&fecha=2026-12-09
app.get('/api/pautas-programadas', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const { tipo_pauta, estado, fecha } = req.query;
    const cond = [];
    const vals = [];

    if (tipo_pauta) {
      vals.push(String(tipo_pauta).trim());
      cond.push(`tipo_pauta = $${vals.length}`);
    }
    if (estado) {
      vals.push(String(estado).trim().toUpperCase());
      cond.push(`estado = $${vals.length}`);
    }
    if (fecha) {
      vals.push(String(fecha).trim());
      cond.push(`fecha_produccion = $${vals.length}`);
    }

    const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
    const sql = `
      SELECT *
      FROM pautas_programadas
      ${where}
      ORDER BY fecha_produccion DESC, id ASC
      LIMIT 300;
    `;
    const result = await pool.query(sql, vals);
    res.json({ ok: true, items: result.rows });
  } catch (err) {
    console.error('Error GET /api/pautas-programadas:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 2. POST /api/pautas-programadas/lote (Guarda una pauta completa con sus filas)
app.post('/api/pautas-programadas/lote', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const {
      tipo_pauta,
      fecha_produccion,
      fecha_etiquetado = null,
      fecha_despacho = '',
      orden_compra = '',
      estado = 'PROGRAMADA',
      items = []
    } = req.body;

    if (!tipo_pauta || !fecha_produccion || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'Faltan tipo_pauta, fecha_produccion o items.' });
    }

    const insertados = [];
    for (const it of items) {
      if (!it.producto) continue;
      const normal = Number(it.pedido_normal) || 0;
      const adic = Number(it.adicional) || 0;
      const total = Number(it.total_plan) || (normal + adic);

      const q = `
        INSERT INTO pautas_programadas (
          tipo_pauta, fecha_produccion, fecha_etiquetado, fecha_despacho, orden_compra, estado,
          seccion, codigo, producto, corte_mp, tipo_bandeja, turno,
          bandejas_plan, pedido_normal, adicional, total_plan, producido, kilos_pt
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
        RETURNING *;
      `;
      const r = await pool.query(q, [
        String(tipo_pauta).trim(),
        fecha_produccion,
        fecha_etiquetado || fecha_produccion,
        String(fecha_despacho || '').trim(),
        String(orden_compra || '').trim(),
        String(estado).trim().toUpperCase(),
        String(it.seccion || '').trim(),
        String(it.codigo || '').trim(),
        String(it.producto).trim(),
        String(it.corte_mp || '').trim().toUpperCase(),
        String(it.tipo_bandeja || '').trim(),
        String(it.turno || 'DIA').trim().toUpperCase(),
        Number(it.bandejas_plan) || 0,
        normal,
        adic,
        total,
        Number(it.producido) || 0,
        Number(it.kilos_pt) || 0
      ]);
      insertados.push(r.rows[0]);
    }

    res.status(201).json({ ok: true, cantidad: insertados.length, items: insertados });
  } catch (err) {
    console.error('Error POST /api/pautas-programadas/lote:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 3. PATCH /api/pautas-programadas/:id (Actualiza avance producido en vivo)
app.patch('/api/pautas-programadas/:id', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const id = Number(req.params.id);
    const { producido } = req.body;
    const r = await pool.query(
      'UPDATE pautas_programadas SET producido = $1 WHERE id = $2 RETURNING *;',
      [Number(producido) || 0, id]
    );
    if (!r.rows.length) return res.status(404).json({ ok: false, error: 'Fila no encontrada.' });
    res.json({ ok: true, item: r.rows[0] });
  } catch (err) {
    console.error('Error PATCH /api/pautas-programadas/:id:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 4. POST /api/pautas-programadas/cambiar-jornada (Cierra ACTIVA y activa la PROGRAMADA de la fecha elegida)
app.post('/api/pautas-programadas/cambiar-jornada', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const { tipo_pauta, fecha_activar } = req.body;
    if (!tipo_pauta || !fecha_activar) {
      return res.status(400).json({ ok: false, error: 'Indica tipo_pauta y fecha_activar.' });
    }

    const cerradas = await pool.query(
      `UPDATE pautas_programadas
       SET estado = 'CERRADA'
       WHERE tipo_pauta = $1 AND estado = 'ACTIVA'
       RETURNING id;`,
      [String(tipo_pauta).trim()]
    );

    const activadas = await pool.query(
      `UPDATE pautas_programadas
       SET estado = 'ACTIVA'
       WHERE tipo_pauta = $1 AND fecha_produccion = $2 AND estado = 'PROGRAMADA'
       RETURNING id;`,
      [String(tipo_pauta).trim(), fecha_activar]
    );

    res.json({
      ok: true,
      cerradas: cerradas.rowCount,
      activadas: activadas.rowCount
    });
  } catch (err) {
    console.error('Error POST /api/pautas-programadas/cambiar-jornada:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 5. POST /api/pautas-programadas/leer-archivo (Extrae tabla desde Foto o PDF con Gemini)
app.post('/api/pautas-programadas/leer-archivo', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const { base64, mimeType, tipo_pauta } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ ok: false, error: 'Falta GEMINI_API_KEY en el servidor.' });
    }
    if (!base64 || !mimeType) {
      return res.status(400).json({ ok: false, error: 'Falta imagen o PDF en base64.' });
    }

    const prompt = `Analiza esta pauta de producción (${tipo_pauta}) y devuelve SOLO un JSON válido (sin markdown ni texto extra) con esta estructura exacta:
{
  "orden_compra": "string",
  "fecha_despacho": "string",
  "items": [
    {
      "seccion": "string (ej: BISTEC TOTTUS, MOLIDA TOTTUS, BISTEC SMU, MOLIDAS AGROSUPER)",
      "codigo": "string (ej: BPNT, BAT, BLLS)",
      "producto": "string completo",
      "corte_mp": "string en mayúsculas (ej: POSTA NEGRA, ASIENTO, LOMO LISO, GANSO, CERDO, POLLO)",
      "tipo_bandeja": "string (ej: H35 negra, H50 transparente, F40 lechosa)",
      "turno": "DIA o NOCHE",
      "bandejas_plan": 0,
      "pedido_normal": 0,
      "adicional": 0,
      "total_plan": 0,
      "kilos_pt": 0
    }
  ]
}`;

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: base64 } }
            ]
          }]
        })
      }
    );

    const data = await resp.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanJson = rawText.replace(/```json|```/gi, '').trim();
    const parsed = JSON.parse(cleanJson);
    res.json({ ok: true, datos: parsed });
  } catch (err) {
    console.error('Error POST /api/pautas-programadas/leer-archivo:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});
// ============================================================
// TRAZABILIDAD + CALIDAD (VISTA NORMALIZADA EN NEON)
// ============================================================

// GET /api/trazabilidad-calidad?folio=1192265  (o ?qr=QR-...)
app.get('/api/trazabilidad-calidad', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const { folio, qr } = req.query;
    const cond = [];
    const vals = [];

    if (folio) {
      vals.push(String(folio).trim());
      cond.push(`nro_folio = $${vals.length}`);
    }
    if (qr) {
      vals.push(String(qr).trim());
      cond.push(`lote_qr = $${vals.length}`);
    }

    const where = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
    const sql = `
      SELECT *
      FROM v_trazabilidad_calidad
      ${where}
      ORDER BY fecha_recepcion DESC, lote_id DESC
      LIMIT 200;
    `;
    const result = await pool.query(sql, vals);
    res.json({ ok: true, items: result.rows });
  } catch (err) {
    console.error('Error GET /api/trazabilidad-calidad:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ============================================================
// ESCÁNER DE PAPELETAS PRODEA (MANUSCRITAS CON AUDITORÍA)
// ============================================================

// POST /api/recepciones/leer-papeleta
app.post('/api/recepciones/leer-papeleta', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const { base64, mimeType } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ ok: false, error: 'Falta GEMINI_API_KEY en el servidor.' });
    if (!base64 || !mimeType) return res.status(400).json({ ok: false, error: 'Falta la imagen en base64.' });

    const prompt = `Eres un experto leyendo papeletas manuscritas de recepción de planta PRODEA.
Extrae los datos de esta foto y devuelve SOLO un JSON válido (sin markdown) con esta estructura:
{
  "nro_folio": "string (solo dígitos)",
  "tipo": "MP | PP | PT",
  "movimiento": "ENT | SAL",
  "fecha": "YYYY-MM-DD",
  "producto": "string limpio",
  "proveedor": "string (ej: Agrosuper, Don Pollo, Frigomarc)",
  "fecha_faena": "string (ej: 27-11)",
  "tara_pallet": 0,
  "tara_envase": 0,
  "bultos": 0,
  "peso_bruto": 0,
  "peso_neto": 0,
  "responsable": "string"
}
Reglas clave:
- Si en Responsable dice "ts" o "TS", devuelve "Tiare".
- Si dice "dt", "DT" o "DA", devuelve "Dagoberto".
- Si está vacío, devuelve "".
- Usa punto decimal en los números (ej: 837.45).`;

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: base64 } }
            ]
          }]
        })
      }
    );

    const data = await resp.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const d = JSON.parse(raw.replace(/```json|```/gi, '').trim());

    const bruto = Number(d.peso_bruto) || 0;
    const tPallet = Number(d.tara_pallet) || 0;
    const tEnvase = Number(d.tara_envase) || 0;
    const bultos = Number(d.bultos) || 0;
    const netoLeido = Number(d.peso_neto) || 0;
    const netoCalculado = +(bruto - tPallet - (bultos * tEnvase)).toFixed(2);
    const diferencia = +(netoLeido - netoCalculado).toFixed(2);

    res.json({
      ok: true,
      papeleta: {
        ...d,
        peso_neto_calculado: netoCalculado,
        diferencia_taras: diferencia,
        cuadra: Math.abs(diferencia) <= 0.1
      }
    });
  } catch (err) {
    console.error('Error POST /api/recepciones/leer-papeleta:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});
// ============================================================
// INVENTARIO GERENCIA ON LINE (MP, EN PROCESO, EN TRÁNSITO, PT)
// ============================================================
app.get('/api/inventario/gerencia-online', async (req, res) => {
  if (!pool) return res.status(500).json({ ok: false, error: 'DATABASE_URL no configurada' });
  try {
    const { rows } = await pool.query(`
      SELECT
        nro_folio,
        nro_palet,
        camara,
        fecha_recepcion,
        nombre_producto,
        proveedor,
        COALESCE(peso_actual, peso_neto, 0)::numeric AS kg,
        COALESCE(UPPER(estado), 'EN_CAMARA') AS estado,
        COALESCE(UPPER(tipo_propiedad), 'PROPIO') AS tipo_propiedad,
        COALESCE(cliente_propietario, 'PRODEA') AS cliente_propietario
      FROM recepciones_mp
      WHERE COALESCE(peso_actual, peso_neto, 0) > 0
      ORDER BY fecha_recepcion DESC NULLS LAST, id DESC
      LIMIT 300
    `);
    res.json({ ok: true, items: rows });
  } catch (err) {
    console.error('Error en /api/inventario/gerencia-online:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});


// === OCR DESPACHOS: NOTA DE VENTA Y ETIQUETAS (PRODEA / AGROSUPER) ===
app.post('/api/despachos/ocr-nv', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ ok: false, error: 'Falta GEMINI_API_KEY en el servidor.' });
    const { imageBase64, mimeType = 'image/jpeg' } = req.body;
    if (!imageBase64) return res.status(400).json({ ok: false, error: 'Falta imagen.' });

    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Analiza esta foto de una Nota de Venta (NV) de Prodea S.A. y devuelve SOLO un JSON válido (sin markdown ni texto extra) con esta estructura exacta:
{
  "nro_nv": "string o null",
  "cliente": "string o null",
  "sucursal": "string o null",
  "oc_cliente": "string o null",
  "chofer": "string o null",
  "patente_camion": "string o null",
  "nro_factura": "string o null",
  "tipo_sugerido": "CONG_PRODEA | FRESCO_PRODEA | FRESCO_MAQUILA | CONG_MAQUILA",
  "productos": [
    { "codigo": "string", "descripcion": "string", "unidad": "KG o UN", "cantidad": 0, "peso": 0 }
  ]
}
Reglas:
- Si el cliente es Agrosuper, Ariztía o Carnes Ñuble, usa FRESCO_MAQUILA (si dice fresco) o CONG_MAQUILA (si es congelado).
- Si el cliente es Rendic/SMU o Tottus y unidad es UN, usa FRESCO_PRODEA.
- En otros casos usa CONG_PRODEA.
- Extrae los números limpios (sin puntos de miles, decimal con punto).`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: [
        { inlineData: { data: imageBase64, mimeType } },
        prompt
      ]
    });

    const raw = (response.text || '').replace(/```json|```/g, '').trim();
    const data = JSON.parse(raw);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('Error /api/despachos/ocr-nv:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/despachos/ocr-etiqueta', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(500).json({ ok: false, error: 'Falta GEMINI_API_KEY en el servidor.' });
    const { imageBase64, mimeType = 'image/jpeg' } = req.body;
    if (!imageBase64) return res.status(400).json({ ok: false, error: 'Falta imagen.' });

    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Analiza esta etiqueta de producto cárnico (puede ser etiqueta roja de Prodea o etiqueta blanca de palletizado Agrosuper/Maquila) y devuelve SOLO un JSON válido (sin markdown ni texto extra):
{
  "origen": "PRODEA | AGROSUPER | OTRO",
  "folio_prodea": "string o null (ej. 1196195)",
  "lote": "string o null (ej. 261214)",
  "codigo_pallet_cliente": "string o null (ej. 282010015439)",
  "cajas": 0,
  "kilos_netos": 0,
  "fecha_elaboracion": "YYYY-MM-DD o null",
  "producto": "string o null"
}
Reglas:
- En etiqueta blanca Agrosuper: el número gigante arriba (ej. 282010015439) es codigo_pallet_cliente, "Emb." son las cajas, "Neto" son los kilos_netos, y la fecha DD/MM/YYYY conviértela a YYYY-MM-DD.
- En etiqueta roja Prodea: lee "Folio", "Lote", "Peso Neto" (en kilos_netos) y "Elab" (en YYYY-MM-DD); si es 1 caja pon cajas: 1.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: [
        { inlineData: { data: imageBase64, mimeType } },
        prompt
      ]
    });

    const raw = (response.text || '').replace(/```json|```/g, '').trim();
    const data = JSON.parse(raw);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('Error /api/despachos/ocr-etiqueta:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

const rutaAngular18 = path.join(__dirname, 'dist', 'mi-inventario', 'browser');
const rutaAngularClasica = path.join(__dirname, 'dist', 'mi-inventario');
const carpetaEstatica = fs.existsSync(rutaAngular18) ? rutaAngular18 : rutaAngularClasica;

app.use(express.static(carpetaEstatica));

app.get('*', (req, res) => {
  const indexPath = path.join(carpetaEstatica, 'index.html');
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  return res.status(404).send('No se encontró la compilación de Angular en /dist.');
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`ERP Planta escuchando en puerto ${PORT}`);
});
