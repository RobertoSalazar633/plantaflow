import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-despachos',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div style="display:flex; flex-direction:column; gap:16px; max-width:1120px;">
      <!-- TARJETERO DE 4 TIPOS DE DESPACHO -->
      <div [style.outline]="tourPaso === 1 ? '3px solid #2563eb' : 'none'" [style.borderRadius]="'14px'" [style.padding]="tourPaso === 1 ? '4px' : '0'" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:10px;">
        @for (t of tipos; track t.id) {
          <button type="button" (click)="seleccionarTipo(t.id)"
            [style.background]="form.tipo_despacho === t.id ? '#0f172a' : '#ffffff'"
            [style.color]="form.tipo_despacho === t.id ? '#ffffff' : '#0f172a'"
            [style.borderColor]="form.tipo_despacho === t.id ? '#0f172a' : '#cbd5e1'"
            style="padding:14px; border-radius:14px; border:2px solid; cursor:pointer; text-align:left; box-shadow:0 2px 8px rgba(15,23,42,0.04); transition:all .15s;">
            <div style="font-size:0.95rem; font-weight:700; margin-bottom:4px;">{{ t.icono }} {{ t.nombre }}</div>
            <div [style.color]="form.tipo_despacho === t.id ? '#cbd5e1' : '#64748b'" style="font-size:0.76rem;">
              {{ t.subtitulo }}
            </div>
          </button>
        }
      </div>

      <!-- FORMULARIO DEL TARJETERO ACTIVO -->
      <div style="background:#fff; border-radius:16px; padding:18px; border:1px solid #e2e8f0; box-shadow:0 4px 12px rgba(15,23,42,0.04);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0; color:#0f172a;">{{ tipoActual.icono }} {{ tipoActual.nombre }}</h3>
            <p style="margin:2px 0 0; font-size:0.82rem; color:#64748b;">{{ tipoActual.subtitulo }} · Actualiza el inventario en tiempo real y libera Cámaras 3D.</p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <label style="padding:8px 13px; border-radius:8px; background:#0f172a; color:#fff; cursor:pointer; font-weight:600; font-size:0.84rem; display:inline-flex; align-items:center; gap:6px;">
              {{ leyendoNV ? '⏳ Leyendo NV...' : '📷 Cargar NV desde Foto' }}
              <input type="file" accept="image/*" capture="environment" (change)="onFotoNV($event)" [disabled]="leyendoNV" style="display:none;">
            </label>
            <button type="button" (click)="iniciarTour()" style="padding:7px 12px; border-radius:8px; border:1px solid #2563eb; background:#eff6ff; color:#1d4ed8; cursor:pointer; font-weight:700;">? Guia con Beto</button>
            <button type="button" (click)="cargarTodo()" style="padding:7px 12px; border-radius:8px; border:1px solid #cbd5e1; background:#f8fafc; cursor:pointer; font-weight:600;">
              ↻ Actualizar Stock
            </button>
          </div>
        </div>

        <!-- RESUMEN DE PRODUCTOS LEÍDOS DE LA NV -->
        @if (productosNV.length > 0) {
          <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; padding:10px 12px; margin-bottom:14px;">
            <div style="font-weight:700; color:#1e3a8a; font-size:0.84rem; margin-bottom:6px;">
              📄 Productos solicitados en Nota de Venta ({{ productosNV.length }})
            </div>
            <div style="display:flex; flex-direction:column; gap:4px; font-size:0.82rem; color:#1e40af;">
              @for (p of productosNV; track $index) {
                <div>• <strong>{{ p.codigo }}</strong> — {{ p.descripcion }}: <strong>{{ p.cantidad }} {{ p.unidad }}</strong></div>
              }
            </div>
          </div>
        }

        <!-- DATOS DE CABECERA NV -->
        <div [style.outline]="tourPaso === 2 ? '3px solid #2563eb' : 'none'" [style.borderRadius]="'10px'" [style.padding]="tourPaso === 2 ? '6px' : '0'" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:10px; margin-bottom:14px;">
          <input [(ngModel)]="form.nro_nv" placeholder="N° Nota de Venta (NV)" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.nro_guia" placeholder="N° Guía / Folio *" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.cliente" placeholder="Cliente *" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.sucursal" placeholder="Sucursal / CD" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.oc_cliente" placeholder="N° OC Cliente" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.chofer" placeholder="Chofer" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.patente_camion" placeholder="Patente (ej. CB-YJ-77)" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.temp_camion_c" type="number" step="0.1" placeholder="T° Camión (°C)" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.sello" placeholder="Sello (ej. PRODEA 0200251)" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.termografo_1" placeholder="Termógrafo 1" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.termografo_2" placeholder="Termógrafo 2" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
          <input [(ngModel)]="form.nro_factura" placeholder="N° Factura (opcional)" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px;">
        </div>

        <!-- PICKING DE PALLETS -->
        <div [style.outline]="tourPaso === 3 ? '3px solid #2563eb' : 'none'" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:12px; margin-bottom:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
            <div style="font-weight:700; color:#0f172a; font-size:0.88rem;">
              📦 Picking desde Cámaras ({{ disponibles.length }} pallets activos)
            </div>
            <label style="padding:7px 12px; border-radius:8px; background:#2563eb; color:#fff; cursor:pointer; font-weight:600; font-size:0.82rem; display:inline-flex; align-items:center; gap:6px;">
              {{ leyendoEtiqueta ? '⏳ Leyendo etiqueta...' : '📷 Pickear Etiqueta (Prodea / Agrosuper)' }}
              <input type="file" accept="image/*" capture="environment" (change)="onFotoEtiqueta($event)" [disabled]="leyendoEtiqueta" style="display:none;">
            </label>
          </div>

          <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:10px;">
            <select [(ngModel)]="loteSeleccionadoId" style="flex:1; min-width:240px; padding:8px; border:1px solid #cbd5e1; border-radius:8px; background:#fff;">
              <option [ngValue]="null">-- Selecciona un pallet en cámara --</option>
              @for (l of disponibles; track l.lote_id) {
                <option [ngValue]="l.lote_id">
                  [{{ l.camara_codigo || 'Sin Cám' }} · {{ l.posicion_rack || 'Piso' }}] Folio {{ l.folio_prodea }} · Pallet {{ l.nro_pallet }} ({{ l.marca || 'Prodea' }})
                </option>
              }
            </select>
            <input [(ngModel)]="pickCajas" type="number" [placeholder]="esFrescoProdea ? 'Rentapack (Cjs)' : 'Cajas'" style="width:120px; padding:8px; border:1px solid #cbd5e1; border-radius:8px;">
            <input [(ngModel)]="pickKilos" type="number" step="0.1" placeholder="Kilos *" style="width:105px; padding:8px; border:1px solid #cbd5e1; border-radius:8px;">
            @if (esFrescoProdea) {
              <select [(ngModel)]="pickModoPeso" style="padding:8px; border:1px solid #cbd5e1; border-radius:8px; background:#fff;">
                <option value="FIJO">Peso Fijo</option>
                <option value="VARIABLE">Peso Variable</option>
              </select>
            }
            @if (esMaquila) {
              <input [(ngModel)]="pickCodigoCliente" placeholder="Cód. Palletizado Cliente" style="width:190px; padding:8px; border:1px solid #cbd5e1; border-radius:8px;">
              <input [(ngModel)]="pickFechaElab" type="date" title="Fecha Elaboración" style="padding:8px; border:1px solid #cbd5e1; border-radius:8px;">
            }
            <button type="button" (click)="agregarItem()" style="padding:8px 14px; border-radius:8px; border:none; background:#0f172a; color:#fff; font-weight:600; cursor:pointer;">
              + Agregar
            </button>
          </div>

          @if (items.length > 0) {
            <div style="overflow-x:auto;">
              <table style="width:100%; border-collapse:collapse; font-size:0.83rem; background:#fff; border-radius:8px; overflow:hidden;">
                <thead>
                  <tr style="background:#e2e8f0; text-align:left;">
                    <th style="padding:7px 10px;">Cámara</th>
                    <th style="padding:7px 10px;">Folio Prodea</th>
                    <th style="padding:7px 10px;">Pallet</th>
                    <th style="padding:7px 10px;">Cajas</th>
                    <th style="padding:7px 10px;">Kilos</th>
                    @if (esMaquila) { <th style="padding:7px 10px;">Cód. Palletizado</th> }
                    <th style="padding:7px 10px;"></th>
                  </tr>
                </thead>
                <tbody>
                  @for (it of items; track $index; let i = $index) {
                    <tr style="border-top:1px solid #e2e8f0;">
                      <td style="padding:7px 10px;">{{ it.camara_codigo }}</td>
                      <td style="padding:7px 10px;"><strong>{{ it.folio_prodea || '-' }}</strong></td>
                      <td style="padding:7px 10px;">{{ it.nro_pallet || '-' }}</td>
                      <td style="padding:7px 10px;">{{ it.cajas }}</td>
                      <td style="padding:7px 10px;"><strong>{{ it.kilos_despachados }} kg</strong></td>
                      @if (esMaquila) { <td style="padding:7px 10px;">{{ it.codigo_pallet_cliente || '-' }}</td> }
                      <td style="padding:7px 10px;">
                        <button type="button" (click)="quitarItem(i)" style="border:none; background:transparent; color:#dc2626; cursor:pointer; font-weight:700;">✕</button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>

        @if (mensaje) {
          <div style="padding:10px 12px; border-radius:8px; margin-bottom:10px; font-size:0.85rem; font-weight:600;"
               [style.background]="esError ? '#fef2f2' : '#f0fdf4'"
               [style.color]="esError ? '#b91c1c' : '#15803d'">
            {{ mensaje }}
          </div>
        }

        <button type="button" (click)="confirmarDespacho()" [disabled]="guardando" [style.outline]="tourPaso === 4 ? '4px solid #2563eb' : 'none'"
          style="padding:11px 20px; border-radius:10px; border:none; background:#16a34a; color:#fff; font-weight:700; font-size:0.92rem; cursor:pointer;">
          {{ guardando ? 'Guardando...' : '🚚 Confirmar Despacho y Liberar Cámara 3D' }}
        </button>
      </div>

      <!-- HISTORIAL -->
      <div style="background:#fff; border-radius:16px; padding:18px; border:1px solid #e2e8f0;">
        <h4 style="margin:0 0 10px; color:#0f172a;">📋 Últimos Despachos Registrados ({{ historial.length }})</h4>
        @if (historial.length > 0) {
          <div style="overflow-x:auto;">
            <table style="width:100%; border-collapse:collapse; font-size:0.83rem;">
              <thead>
                <tr style="background:#f1f5f9; text-align:left;">
                  <th style="padding:8px;">Fecha</th>
                  <th style="padding:8px;">Tipo</th>
                  <th style="padding:8px;">NV / Guía</th>
                  <th style="padding:8px;">Cliente</th>
                  <th style="padding:8px;">Patente / Sello</th>
                  <th style="padding:8px;">Pallets</th>
                  <th style="padding:8px;">Cajas</th>
                  <th style="padding:8px;">Kilos</th>
                </tr>
              </thead>
              <tbody>
                @for (d of historial; track d.id) {
                  <tr style="border-top:1px solid #e2e8f0;">
                    <td style="padding:8px;">{{ d.fecha_despacho | slice:0:16 }}</td>
                    <td style="padding:8px;">{{ d.tipo_despacho }}</td>
                    <td style="padding:8px;"><strong>{{ d.nro_nv || '-' }}</strong> / {{ d.nro_guia }}</td>
                    <td style="padding:8px;">{{ d.cliente }}</td>
                    <td style="padding:8px;">{{ d.patente_camion || '-' }} · {{ d.sello || '-' }}</td>
                    <td style="padding:8px;">{{ d.total_pallets }}</td>
                    <td style="padding:8px;">{{ d.total_cajas }}</td>
                    <td style="padding:8px;"><strong>{{ d.total_kilos }} kg</strong></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p style="margin:0; color:#64748b; font-size:0.85rem;">Aún no hay despachos registrados.</p>
        }
      </div>
      @if (tourPaso > 0) {
        <div style="position:fixed; bottom:20px; right:20px; width:340px; max-width:90vw; background:#0f172a; color:#fff; border-radius:14px; padding:16px; box-shadow:0 12px 30px rgba(15,23,42,0.35); z-index:9999; border:2px solid #3b82f6;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span style="font-size:11px; font-weight:700; color:#93c5fd; text-transform:uppercase;">Beto · Paso {{ tourPaso }} de 4</span>
            <button type="button" (click)="tourPaso = 0" style="border:none; background:transparent; color:#94a3b8; cursor:pointer; font-weight:700;">X</button>
          </div>
          <div style="font-weight:700; font-size:15px; margin-bottom:6px;">{{ tourActual.titulo }}</div>
          <div style="font-size:13px; color:#cbd5e1; line-height:1.4; margin-bottom:12px;">{{ tourActual.texto }}</div>
          <div style="display:flex; justify-content:space-between; gap:8px;">
            <button type="button" (click)="tourPaso = tourPaso - 1" [disabled]="tourPaso <= 1" style="padding:6px 12px; border-radius:8px; border:1px solid #475569; background:transparent; color:#fff; cursor:pointer; font-size:12px;">Anterior</button>
            @if (tourPaso < 4) {
              <button type="button" (click)="tourPaso = tourPaso + 1" style="padding:6px 14px; border-radius:8px; border:none; background:#2563eb; color:#fff; font-weight:700; cursor:pointer; font-size:12px;">Siguiente -&gt;</button>
            } @else {
              <button type="button" (click)="tourPaso = 0" style="padding:6px 14px; border-radius:8px; border:none; background:#16a34a; color:#fff; font-weight:700; cursor:pointer; font-size:12px;">Entendido</button>
            }
          </div>
        </div>
      }
    </div>
  `
})
export class DespachosComponent implements OnInit {
  private readonly API_URL = 'https://plantaflow-api-912494330006.southamerica-west1.run.app';
  private cdr = inject(ChangeDetectorRef);

  tipos = [
    { id: 'CONG_PRODEA', icono: '❄️', nombre: 'Congelado Prodea', subtitulo: 'Facturación por KG · Folio rojo y cajas' },
    { id: 'FRESCO_PRODEA', icono: '📦', nombre: 'Fresco Prodea (SMU / Tottus)', subtitulo: 'Rentapack · Peso fijo o variable' },
    { id: 'FRESCO_MAQUILA', icono: '🏭', nombre: 'Fresco Maquila (Agrosuper)', subtitulo: 'Folio Prodea + Cód. Palletizado' },
    { id: 'CONG_MAQUILA', icono: '🧊', nombre: 'Congelado Maquila (Agro / Ariz / Ñuble)', subtitulo: 'Pallets + Cód. Palletizado + Fecha Elab.' }
  ];

  form: any = {
    tipo_despacho: 'CONG_PRODEA',
    nro_nv: '', nro_guia: '', cliente: '', sucursal: '', oc_cliente: '',
    chofer: '', patente_camion: '', temp_camion_c: null, sello: '',
    termografo_1: '', termografo_2: '', nro_factura: ''
  };

  disponibles: any[] = [];
  historial: any[] = [];
  items: any[] = [];
  productosNV: any[] = [];

  loteSeleccionadoId: number | null = null;
  pickCajas: number | null = null;
  pickKilos: number | null = null;
  pickCodigoCliente = '';
  pickFechaElab = '';
  pickModoPeso = 'FIJO';

  guardando = false;
  leyendoNV = false;
  leyendoEtiqueta = false;
  mensaje = '';
  esError = false;
  tourPaso = 0;
  tourPasos = [
    { titulo: '1. Elige el tipo de despacho', texto: 'Selecciona arriba si vas a facturar Congelado Prodea, Fresco (SMU/Tottus) o Maquila (Agrosuper/Ariztia/Nuble).' },
    { titulo: '2. Carga la Nota de Venta', texto: 'Usa "Cargar NV desde Foto" para que Beto complete cliente, sucursal y productos automaticamente, o completalos a mano.' },
    { titulo: '3. Haz el picking de pallets', texto: 'Presiona "Pickear Etiqueta" para leer la etiqueta roja Prodea o blanca Agrosuper con camara, o elige un pallet activo.' },
    { titulo: '4. Confirma y libera Camaras 3D', texto: 'Cuando la lista de pallets este lista, presiona el boton verde para actualizar el inventario y liberar la posicion en Camaras 3D.' }
  ];
  get tourActual() { return this.tourPasos[this.tourPaso - 1] || this.tourPasos[0]; }
  iniciarTour(): void { this.tourPaso = 1; }

  get tipoActual() {
    return this.tipos.find(t => t.id === this.form.tipo_despacho) || this.tipos[0];
  }
  get esMaquila(): boolean {
    return this.form.tipo_despacho === 'FRESCO_MAQUILA' || this.form.tipo_despacho === 'CONG_MAQUILA';
  }
  get esFrescoProdea(): boolean {
    return this.form.tipo_despacho === 'FRESCO_PRODEA';
  }

  seleccionarTipo(id: string): void {
    this.form.tipo_despacho = id;
  }

  ngOnInit(): void {
    this.cargarTodo();
  }

  private leerArchivoBase64(file: File): Promise<{ base64: string; mimeType: string }> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const base64 = res.includes(',') ? res.split(',')[1] : res;
        resolve({ base64, mimeType: file.type || 'image/jpeg' });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async onFotoNV(event: any): Promise<void> {
    const file: File = event?.target?.files?.[0];
    if (!file) return;
    this.leyendoNV = true;
    this.mensaje = '';
    this.cdr.detectChanges();
    try {
      const { base64, mimeType } = await this.leerArchivoBase64(file);
      const resp = await fetch('/api/despachos/ocr-nv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType })
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'No se pudo leer la NV');
      const d = json.data || {};
      if (d.nro_nv) this.form.nro_nv = d.nro_nv;
      if (d.nro_nv && !this.form.nro_guia) this.form.nro_guia = d.nro_nv;
      if (d.cliente) this.form.cliente = d.cliente;
      if (d.sucursal) this.form.sucursal = d.sucursal;
      if (d.oc_cliente) this.form.oc_cliente = d.oc_cliente;
      if (d.chofer) this.form.chofer = d.chofer;
      if (d.patente_camion) this.form.patente_camion = d.patente_camion;
      if (d.nro_factura) this.form.nro_factura = d.nro_factura;
      if (d.tipo_sugerido && this.tipos.some(t => t.id === d.tipo_sugerido)) {
        this.form.tipo_despacho = d.tipo_sugerido;
      }
      this.productosNV = Array.isArray(d.productos) ? d.productos : [];
      this.mensaje = `✅ Nota de Venta leída (${this.form.cliente || 'OK'} · ${this.productosNV.length} productos).`;
      this.esError = false;
    } catch (err: any) {
      this.mensaje = 'Error leyendo NV: ' + (err.message || err);
      this.esError = true;
    } finally {
      this.leyendoNV = false;
      if (event?.target) event.target.value = '';
      this.cdr.detectChanges();
    }
  }

  async onFotoEtiqueta(event: any): Promise<void> {
    const file: File = event?.target?.files?.[0];
    if (!file) return;
    this.leyendoEtiqueta = true;
    this.mensaje = '';
    this.cdr.detectChanges();
    try {
      const { base64, mimeType } = await this.leerArchivoBase64(file);
      const resp = await fetch('/api/despachos/ocr-etiqueta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType })
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'No se pudo leer la etiqueta');
      const d = json.data || {};

      // Busca si el folio existe en cámara activa para enlazarlo a Cámaras 3D
      const match = d.folio_prodea
        ? this.disponibles.find(l => String(l.folio_prodea || '').includes(String(d.folio_prodea)))
        : null;

      this.items.push({
        lote_id: match ? match.lote_id : null,
        camara_codigo: match ? (match.camara_codigo || 'Cámara') : 'Cámara (OCR)',
        folio_prodea: d.folio_prodea || (match ? match.folio_prodea : null),
        nro_pallet: match ? match.nro_pallet : (d.lote || 'OCR'),
        cajas: Number(d.cajas) || 1,
        kilos_despachados: Number(d.kilos_netos) || 0,
        codigo_pallet_cliente: d.codigo_pallet_cliente || null,
        fecha_elaboracion: d.fecha_elaboracion || null,
        unidad_medida: this.esFrescoProdea ? 'UN' : 'KG',
        modo_peso: this.esFrescoProdea ? this.pickModoPeso : 'VARIABLE'
      });

      this.mensaje = `✅ Etiqueta agregada (${d.origen || 'OCR'}: ${d.kilos_netos || 0} kg · ${d.cajas || 1} cjs${d.codigo_pallet_cliente ? ' · ' + d.codigo_pallet_cliente : ''}).`;
      this.esError = false;
    } catch (err: any) {
      this.mensaje = 'Error leyendo etiqueta: ' + (err.message || err);
      this.esError = true;
    } finally {
      this.leyendoEtiqueta = false;
      if (event?.target) event.target.value = '';
      this.cdr.detectChanges();
    }
  }

  async cargarTodo(): Promise<void> {
    try {
      const [rDisp, rHist] = await Promise.all([
        fetch(`${this.API_URL}/api/despachos/disponibles`),
        fetch(`${this.API_URL}/api/despachos`)
      ]);
      const jDisp = await rDisp.json();
      const jHist = await rHist.json();
      this.disponibles = jDisp.data || [];
      this.historial = jHist.data || [];
    } catch {
      this.mensaje = 'Error cargando datos de despachos.';
      this.esError = true;
    } finally {
      this.cdr.detectChanges();
    }
  }

  agregarItem(): void {
    if (!this.loteSeleccionadoId || !this.pickKilos || this.pickKilos <= 0) {
      this.mensaje = 'Selecciona un pallet e ingresa los kilos a despachar.';
      this.esError = true;
      return;
    }
    const lote = this.disponibles.find(l => l.lote_id === this.loteSeleccionadoId);
    if (!lote) return;
    if (this.items.some(i => i.lote_id === lote.lote_id)) {
      this.mensaje = 'Ese pallet ya está en la lista de picking.';
      this.esError = true;
      return;
    }
    this.items.push({
      lote_id: lote.lote_id,
      camara_codigo: lote.camara_codigo || 'Sin Cám',
      folio_prodea: lote.folio_prodea,
      nro_pallet: lote.nro_pallet,
      cajas: Number(this.pickCajas) || 0,
      kilos_despachados: Number(this.pickKilos),
      codigo_pallet_cliente: this.esMaquila ? (this.pickCodigoCliente || null) : null,
      fecha_elaboracion: this.esMaquila ? (this.pickFechaElab || null) : null,
      unidad_medida: this.esFrescoProdea ? 'UN' : 'KG',
      modo_peso: this.esFrescoProdea ? this.pickModoPeso : 'VARIABLE'
    });
    this.loteSeleccionadoId = null;
    this.pickCajas = null;
    this.pickKilos = null;
    this.pickCodigoCliente = '';
    this.pickFechaElab = '';
    this.mensaje = '';
  }

  quitarItem(index: number): void {
    this.items.splice(index, 1);
  }

  async confirmarDespacho(): Promise<void> {
    if (!this.form.nro_guia || !this.form.cliente || this.items.length === 0) {
      this.mensaje = 'Completa N° Guía, Cliente y agrega al menos 1 pallet.';
      this.esError = true;
      return;
    }
    this.guardando = true;
    this.mensaje = '';
    try {
      const resp = await fetch(`${this.API_URL}/api/despachos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...this.form, items: this.items })
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'Error al despachar');
      this.mensaje = `✅ Despacho #${json.data.id} registrado (${json.pallets_despachados} pallets procesados).`;
      this.esError = false;
      this.items = [];
      this.productosNV = [];
      this.form.nro_nv = '';
      this.form.nro_guia = '';
      this.form.sello = '';
      await this.cargarTodo();
    } catch (err: any) {
      this.mensaje = err.message || 'No se pudo registrar el despacho.';
      this.esError = true;
    } finally {
      this.guardando = false;
      this.cdr.detectChanges();
    }
  }
}
