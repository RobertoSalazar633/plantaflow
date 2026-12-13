const express = require('express');
const router = express.Router();
const pool = require('./db');

// GET /api/camaras -> Resumen de cámaras con total de posiciones y lotes activos
router.get('/', async (req, res) => {
  try {
    const sql = `
      SELECT
        c.id,
        c.codigo,
        c.nombre,
        c.temp_objetivo_c,
        c.tipo_uso,
        c.activa,
        COUNT(DISTINCT u.id)::int AS total_posiciones,
        COUNT(DISTINCT v.lote_id)::int AS lotes_activos
      FROM camaras c
      LEFT JOIN ubicaciones_camara u
        ON u.camara_id = c.id AND u.activa = true
      LEFT JOIN v_inventario_camaras v
        ON UPPER(v.camara) = UPPER(c.codigo) OR UPPER(v.nombre_camara) = UPPER(c.nombre)
      WHERE c.activa = true
      GROUP BY c.id, c.codigo, c.nombre, c.temp_objetivo_c, c.tipo_uso, c.activa
      ORDER BY c.id ASC
    `;
    const result = await pool.query(sql);
    res.json({ total: result.rowCount, data: result.rows });
  } catch (err) {
    console.error('Error en GET /api/camaras:', err);
    res.status(500).json({ error: 'Error consultando resumen de cámaras' });
  }
});

// GET /api/camaras/inventario?camara=CAM-1&estado=EN_CAMARA&q=...
router.get('/inventario', async (req, res) => {
  try {
    const { camara, estado, q } = req.query;
    const limit = Math.min(parseInt(req.query.limit, 10) || 100, 300);

    const conditions = [];
    const params = [];

    if (camara) {
      params.push(camara.toUpperCase());
      const idx = params.length;
      conditions.push(`(UPPER(camara) = $${idx} OR UPPER(nombre_camara) = $${idx})`);
    }
    if (estado) {
      params.push(estado.toUpperCase());
      conditions.push(`UPPER(estado_operativo) = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(`(folio_prodea ILIKE $${idx} OR nro_pallet ILIKE $${idx} OR marca ILIKE $${idx} OR posicion_rack ILIKE $${idx})`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(limit);

    const sql = `
      SELECT *
      FROM v_inventario_camaras
      ${whereClause}
      ORDER BY camara ASC, posicion_rack ASC NULLS LAST, lote_id DESC
      LIMIT $${params.length}
    `;
    const result = await pool.query(sql, params);
    res.json({ total: result.rowCount, data: result.rows });
  } catch (err) {
    console.error('Error en GET /api/camaras/inventario:', err);
    res.status(500).json({ error: 'Error consultando inventario en cámaras' });
  }
});

// GET /api/camaras/:codigo/posiciones -> Posiciones (racks/túneles) + lotes activos de una cámara
router.get('/:codigo/posiciones', async (req, res) => {
  try {
    const codigo = String(req.params.codigo || '').trim();
    const camRes = await pool.query(
      `SELECT * FROM camaras WHERE UPPER(codigo) = UPPER($1) OR id::text = $1 LIMIT 1`,
      [codigo]
    );
    if (camRes.rowCount === 0) {
      return res.status(404).json({ error: `Cámara "${codigo}" no encontrada` });
    }
    const camara = camRes.rows[0];

    const posRes = await pool.query(
      `SELECT id, codigo_posicion, tipo_espacio, activa
       FROM ubicaciones_camara
       WHERE camara_id = $1 AND activa = true
       ORDER BY codigo_posicion ASC`,
      [camara.id]
    );

    const invRes = await pool.query(
      `SELECT *
       FROM v_inventario_camaras
       WHERE UPPER(camara) = UPPER($1) OR UPPER(nombre_camara) = UPPER($2)
       ORDER BY posicion_rack ASC NULLS LAST, lote_id DESC`,
      [camara.codigo, camara.nombre]
    );

    res.json({
      camara,
      total_posiciones: posRes.rowCount,
      total_lotes: invRes.rowCount,
      posiciones: posRes.rows,
      lotes: invRes.rows
    });
  } catch (err) {
    console.error('Error en GET /api/camaras/:codigo/posiciones:', err);
    res.status(500).json({ error: 'Error consultando posiciones de cámara' });
  }
});

module.exports = router;