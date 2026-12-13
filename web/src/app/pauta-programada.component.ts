import { Component, Input, OnChanges, SimpleChanges, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export interface ItemPauta {
  id?: number;
  tipo_pauta?: string;
  fecha_produccion?: string;
  fecha_etiquetado?: string;
  fecha_despacho?: string;
  orden_compra?: string;
  estado?: string;
  seccion: string;
  codigo: string;
  producto: string;
  corte_mp: string;
  tipo_bandeja: string;
  turno: string;
  bandejas_plan: number;
  pedido_normal: number;
  adicional: number;
  total_plan: number;
  producido: number;
  kilos_pt: number;
}

@Component({
  selector: 'app-pauta-programada',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="pp-wrap">
      <!-- BARRA DE PESTAÑAS -->
      <div class="tabs-bar">
        <button class="tab-btn" [class.active]="tab() === 'ACTIVA'" (click)="cambiarTab('ACTIVA')">
          🟢 Turno Activo
        </button>
        <button class="tab-btn" [class.active]="tab() === 'PROGRAMADA'" (click)="cambiarTab('PROGRAMADA')">
          📅 Programadas / Cargar
        </button>
        <button class="tab-btn" [class.active]="tab() === 'CERRADA'" (click)="cambiarTab('CERRADA')">
          📚 Historial Cerrado
        </button>
      </div>

      <!-- MENSAJES -->
      <div *ngIf="mensajeOk()" class="alert-ok">{{ mensajeOk() }}</div>
      <div *ngIf="error()" class="alert-err">{{ error() }}</div>

      <!-- ===================================================== -->
      <!-- PESTAÑA 1: ACTIVA / PESTAÑA 3: CERRADA                -->
      <!-- ===================================================== -->
      @if (tab() === 'ACTIVA' || tab() === 'CERRADA') {
        <div class="card">
          <div class="card-head">
            <div>
              <h3>{{ titulo }} — {{ tab() === 'ACTIVA' ? 'Producción Activa' : 'Historial Cerrado' }}</h3>
              <small *ngIf="items().length" style="color:#475569;">
                OC: <strong>{{ items()[0].orden_compra || 'S/N' }}</strong> ·
                Prod: <strong>{{ items()[0].fecha_produccion | slice:0:10 }}</strong> ·
                Despacho: <strong>{{ items()[0].fecha_despacho || 'D+1' }}</strong>
              </small>
            </div>
            <div class="filtros">
              <input *ngIf="tab() === 'CERRADA'" type="date" [(ngModel)]="filtroFecha" (change)="cargarDatos()" />
              <button class="btn-sec" (click)="cargarDatos()">↻ Actualizar</button>
            </div>
          </div>

          <!-- RESUMEN DE KILOS POR CORTE MP -->
          <div class="cortes-grid" *ngIf="resumenCortes().length">
            <div class="corte-chip" *ngFor="let c of resumenCortes()">
              <span>{{ c.corte }}</span>
              <strong>{{ c.kilos }} kg PT</strong>
            </div>
            <div class="corte-chip total">
              <span>TOTAL PAUTA</span>
              <strong>{{ totalKilosPt() }} kg PT</strong>
            </div>
          </div>

          <div class="table-wrap" *ngIf="items().length; else sinItems">
            <table>
              <thead>
                <tr>
                  <th>Cód.</th>
                  <th>Producto / Bandeja</th>
                  <th>Bandejas</th>
                  <th>Plan</th>
                  <th>Producido</th>
                  <th>Faltante</th>
                  <th>Kilos PT</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let it of items()">
                  <td><strong>{{ it.codigo || '-' }}</strong></td>
                  <td>
                    <strong>{{ it.producto }}</strong><br />
                    <small style="color:#64748b;">{{ it.seccion }} · {{ it.corte_mp }} · {{ it.tipo_bandeja }}</small>
                  </td>
                  <td>{{ it.bandejas_plan }}</td>
                  <td><strong>{{ it.total_plan }}</strong></td>
                  <td>
                    @if (tab() === 'ACTIVA') {
                      <div class="inline-edit">
                        <input type="number" min="0" [(ngModel)]="it.producido" style="width:70px;" />
                        <button class="btn-mini" (click)="actualizarAvance(it)">✓</button>
                      </div>
                    } @else {
                      <strong>{{ it.producido }}</strong>
                    }
                  </td>
                  <td [class.faltante-ok]="(it.total_plan - it.producido) <= 0">
                    <strong>{{ Math.max(0, it.total_plan - it.producido) }}</strong>
                  </td>
                  <td class="c-pt"><strong>{{ it.kilos_pt }} kg</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
          <ng-template #sinItems>
            <div class="empty">
              No hay registros en estado <strong>{{ tab() }}</strong>.
              <span *ngIf="tab() === 'ACTIVA'">Carga una pauta en "Programadas / Cargar" y actívala para iniciar el turno.</span>
            </div>
          </ng-template>
        </div>
      }

      <!-- ===================================================== -->
      <!-- PESTAÑA 2: PROGRAMADAS Y CARGA INTELIGENTE (FOTO/PDF) -->
      <!-- ===================================================== -->
      @if (tab() === 'PROGRAMADA') {
        <!-- BLOQUE A: CAMBIO DE JORNADA (ACTIVAR PAUTA PROGRAMADA) -->
        <div class="card" *ngIf="fechasProgramadas().length">
          <h3>🔄 Cambio de Jornada (Cerrar Hoy → Activar Mañana)</h3>
          <p class="hint">Al activar una fecha programada, la pauta activa actual pasa a <strong>Historial Cerrado</strong> y el nuevo turno ve la nueva pauta de inmediato.</p>
          <div class="jornada-bar">
            <select [(ngModel)]="fechaActivar">
              <option *ngFor="let f of fechasProgramadas()" [value]="f">Pauta Programada: {{ f }}</option>
            </select>
            <button class="btn-green" (click)="cambiarJornada()" [disabled]="cargando()">
              🚀 Cerrar Jornada Actual y Activar {{ fechaActivar }}
            </button>
          </div>
        </div>

        <!-- BLOQUE B: ZONA DE CARGA POR CÁMARA / ARRASTRAR / PDF -->
        <div class="card">
          <h3>📸 Cargar Nueva Pauta Programada (Foto, Arrastrar o PDF)</h3>

          <div
            class="dropzone"
            [class.dragging]="arrastrando()"
            (dragover)="onDragOver($event)"
            (dragleave)="arrastrando.set(false)"
            (drop)="onDrop($event)"
          >
            <p *ngIf="!leyendoIA()">Arrastra aquí tu imagen o PDF de la pauta, o usa los botones:</p>
            <p *ngIf="leyendoIA()" style="color:#2563eb; font-weight:700;">⏳ Leyendo pauta con Gemini IA...</p>

            <div class="upload-btns">
              <label class="btn-upload">
                📷 Tomar Foto (Celular)
                <input type="file" accept="image/*" capture="environment" (change)="onFileSelected($event)" hidden />
              </label>
              <label class="btn-upload slate">
                📄 Subir Imagen o PDF
                <input type="file" accept="image/*,application/pdf" (change)="onFileSelected($event)" hidden />
              </label>
              <button class="btn-sec" (click)="agregarFilaManual()">➕ Agregar Fila Manual</button>
            </div>
          </div>

          <!-- ENCABEZADO DEL BORRADOR A GUARDAR -->
          <div class="grid-meta">
            <label>
              Fecha Producción *
              <input type="date" [(ngModel)]="meta.fecha_produccion" />
            </label>
            <label>
              Fecha Despacho (D+1)
              <input type="text" [(ngModel)]="meta.fecha_despacho" placeholder="Ej: Jueves 10/12 - 8am" />
            </label>
            <label>
              Orden de Compra (OC)
              <input type="text" [(ngModel)]="meta.orden_compra" placeholder="Ej: 48056912" />
            </label>
            <label>
              Guardar como
              <select [(ngModel)]="meta.estado">
                <option value="PROGRAMADA">PROGRAMADA (Futura)</option>
                <option value="ACTIVA">ACTIVA (Turno Actual)</option>
              </select>
            </label>
          </div>

          <!-- TABLA EDITABLE DEL BORRADOR -->
          <div class="table-wrap" *ngIf="borrador().length" style="margin-top:12px;">
            <table>
              <thead>
                <tr>
                  <th>Cód.</th>
                  <th>Producto</th>
                  <th>Corte MP</th>
                  <th>Bandejas</th>
                  <th>Plan</th>
                  <th>Kilos PT</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let b of borrador(); let i = index">
                  <td><input class="in-sm" [(ngModel)]="b.codigo" style="width:65px;" /></td>
                  <td><input class="in-sm" [(ngModel)]="b.producto" style="min-width:210px;" /></td>
                  <td><input class="in-sm" [(ngModel)]="b.corte_mp" style="width:110px;" /></td>
                  <td><input class="in-sm" type="number" [(ngModel)]="b.bandejas_plan" style="width:70px;" /></td>
                  <td><input class="in-sm" type="number" [(ngModel)]="b.total_plan" style="width:65px;" /></td>
                  <td><input class="in-sm" type="number" [(ngModel)]="b.kilos_pt" style="width:70px;" /></td>
                  <td><button class="btn-del" (click)="quitarFila(i)">✕</button></td>
                </tr>
              </tbody>
            </table>
          </div>

          <button
            *ngIf="borrador().length"
            class="btn-primary"
            (click)="guardarLote()"
            [disabled]="cargando()"
          >
            {{ cargando() ? 'Guardando en Neon...' : '💾 Guardar Pauta (' + borrador().length + ' productos)' }}
          </button>
        </div>

        <!-- BLOQUE C: DETALLE DE PAUTAS YA PROGRAMADAS -->
        <div class="card" *ngIf="items().length">
          <h3>📋 Detalle de Pautas Programadas en Neon ({{ items().length }} filas)</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha Prod.</th>
                  <th>OC</th>
                  <th>Cód.</th>
                  <th>Producto</th>
                  <th>Corte MP</th>
                  <th>Plan</th>
                  <th>Kilos PT</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let it of items()">
                  <td><strong>{{ it.fecha_produccion | slice:0:10 }}</strong></td>
                  <td>{{ it.orden_compra }}</td>
                  <td>{{ it.codigo }}</td>
                  <td>{{ it.producto }}</td>
                  <td><span class="tag">{{ it.corte_mp || '-' }}</span></td>
                  <td><strong>{{ it.total_plan }}</strong></td>
                  <td class="c-pt"><strong>{{ it.kilos_pt }} kg</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .pp-wrap { display: flex; flex-direction: column; gap: 16px; }
    .tabs-bar { display: flex; gap: 8px; flex-wrap: wrap; }
    .tab-btn { padding: 9px 16px; border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer; color: #334155; }
    .tab-btn.active { background: #0f172a; color: #fff; border-color: #0f172a; }

    .card { background: #fff; border-radius: 12px; padding: 18px 20px; box-shadow: 0 1px 3px rgba(0,0,0,.07); }
    .card h3 { margin: 0 0 10px; font-size: 16px; color: #0f172a; }
    .card-head { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
    .hint { margin: 0 0 12px; font-size: 13px; color: #475569; }

    .cortes-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .corte-chip { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 12px; font-size: 12px; display: flex; flex-direction: column; }
    .corte-chip strong { color: #0f172a; font-size: 14px; }
    .corte-chip.total { background: #dcfce7; border-color: #86efac; }
    .corte-chip.total strong { color: #166534; }

    .dropzone { border: 2px dashed #94a3b8; border-radius: 10px; padding: 18px; text-align: center; background: #f8fafc; margin-bottom: 14px; transition: background 0.15s, border-color 0.15s; }
    .dropzone.dragging { background: #eff6ff; border-color: #2563eb; }
    .upload-btns { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
    .btn-upload { display: inline-block; padding: 9px 14px; border-radius: 8px; background: #2563eb; color: #fff; font-weight: 700; font-size: 13px; cursor: pointer; }
    .btn-upload.slate { background: #0f172a; }

    .grid-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
    label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: #334155; }
    input, select { padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 7px; font-size: 13px; }
    .in-sm { padding: 5px 7px; font-size: 12.5px; }

    .jornada-bar { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
    .btn-green { padding: 9px 16px; border: none; border-radius: 8px; background: #16a34a; color: #fff; font-weight: 700; cursor: pointer; font-size: 13px; }
    .btn-primary { margin-top: 14px; width: 100%; padding: 11px; border: none; border-radius: 8px; background: #2563eb; color: #fff; font-weight: 700; font-size: 14px; cursor: pointer; }
    .btn-sec { padding: 8px 12px; border: 1px solid #cbd5e1; background: #f1f5f9; border-radius: 7px; font-weight: 600; font-size: 13px; cursor: pointer; color: #1e293b; }
    .btn-mini { padding: 5px 9px; border: none; border-radius: 6px; background: #16a34a; color: #fff; font-weight: 700; cursor: pointer; }
    .btn-del { padding: 4px 8px; border: none; border-radius: 6px; background: #fee2e2; color: #b91c1c; font-weight: 700; cursor: pointer; }
    .inline-edit { display: flex; align-items: center; gap: 4px; }

    .table-wrap { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th { background: #f8fafc; text-align: left; padding: 9px 10px; border-bottom: 1px solid #e2e8f0; color: #475569; white-space: nowrap; }
    td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .tag { background: #e0f2fe; color: #0369a1; padding: 2px 6px; border-radius: 5px; font-size: 11px; font-weight: 700; }
    .c-pt { color: #15803d; }
    .faltante-ok { color: #16a34a; }
    .empty { padding: 24px; text-align: center; color: #64748b; font-size: 13.5px; }

    .alert-ok { background: #dcfce7; color: #166534; padding: 10px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; }
    .alert-err { background: #fee2e2; color: #991b1b; padding: 10px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; }
  `]
})
export class PautaProgramadaComponent implements OnChanges {
  @Input() tipoPauta: string = 'TOTTUS_VACUNO';
  @Input() titulo: string = 'Pauta de Producción';

  Math = Math;

  tab = signal<'ACTIVA' | 'PROGRAMADA' | 'CERRADA'>('ACTIVA');
  items = signal<ItemPauta[]>([]);
  borrador = signal<ItemPauta[]>([]);
  cargando = signal<boolean>(false);
  leyendoIA = signal<boolean>(false);
  arrastrando = signal<boolean>(false);
  mensajeOk = signal<string>('');
  error = signal<string>('');

  filtroFecha = '';
  fechaActivar = '';

  meta = {
    fecha_produccion: new Date().toISOString().slice(0, 10),
    fecha_despacho: '',
    orden_compra: '',
    estado: 'PROGRAMADA'
  };

  fechasProgramadas = computed(() => {
    const set = new Set<string>();
    this.items().forEach((i) => {
      if (i.fecha_produccion) set.add(String(i.fecha_produccion).slice(0, 10));
    });
    return Array.from(set).sort();
  });

  resumenCortes = computed(() => {
    const mapa = new Map<string, number>();
    this.items().forEach((i) => {
      const k = (i.corte_mp || 'OTROS').trim().toUpperCase();
      mapa.set(k, +( (mapa.get(k) || 0) + (Number(i.kilos_pt) || 0) ).toFixed(1));
    });
    return Array.from(mapa.entries()).map(([corte, kilos]) => ({ corte, kilos }));
  });

  totalKilosPt = computed(() =>
    +this.items().reduce((acc, i) => acc + (Number(i.kilos_pt) || 0), 0).toFixed(1)
  );

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['tipoPauta']) {
      this.borrador.set([]);
      this.mensajeOk.set('');
      this.error.set('');
      this.cargarDatos();
    }
  }

  cambiarTab(nueva: 'ACTIVA' | 'PROGRAMADA' | 'CERRADA') {
    this.tab.set(nueva);
    this.mensajeOk.set('');
    this.error.set('');
    this.cargarDatos();
  }

  async cargarDatos() {
    this.cargando.set(true);
    try {
      const params = new URLSearchParams({
        tipo_pauta: this.tipoPauta,
        estado: this.tab()
      });
      if (this.tab() === 'CERRADA' && this.filtroFecha) {
        params.set('fecha', this.filtroFecha);
      }
      const res = await fetch(`/api/pautas-programadas?${params.toString()}`);
      const data = await res.json();
      if (data.ok) {
        this.items.set(data.items || []);
        const fechas = this.fechasProgramadas();
        if (fechas.length && !this.fechaActivar) {
          this.fechaActivar = fechas[0];
        }
      }
    } catch (err: any) {
      this.error.set(err.message || 'Error consultando pautas');
    } finally {
      this.cargando.set(false);
    }
  }

  async actualizarAvance(it: ItemPauta) {
    if (!it.id) return;
    try {
      const res = await fetch(`/api/pautas-programadas/${it.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ producido: Number(it.producido) || 0 })
      });
      const data = await res.json();
      if (data.ok) {
        this.mensajeOk.set(`✅ Avance actualizado para ${it.producto}`);
      }
    } catch (err: any) {
      this.error.set(err.message || 'Error actualizando avance');
    }
  }

  async cambiarJornada() {
    if (!this.fechaActivar) return;
    this.cargando.set(true);
    this.error.set('');
    this.mensajeOk.set('');
    try {
      const res = await fetch('/api/pautas-programadas/cambiar-jornada', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo_pauta: this.tipoPauta,
          fecha_activar: this.fechaActivar
        })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error cambiando jornada');
      this.mensajeOk.set(`🚀 Jornada actualizada: ${data.cerradas} cerradas → ${data.activadas} activadas (${this.fechaActivar}).`);
      this.tab.set('ACTIVA');
      await this.cargarDatos();
    } catch (err: any) {
      this.error.set(err.message || 'Error de conexión');
    } finally {
      this.cargando.set(false);
    }
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.arrastrando.set(true);
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.arrastrando.set(false);
    const file = ev.dataTransfer?.files?.[0];
    if (file) this.procesarArchivo(file);
  }

  onFileSelected(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.procesarArchivo(file);
    input.value = '';
  }

  procesarArchivo(file: File) {
    this.leyendoIA.set(true);
    this.error.set('');
    this.mensajeOk.set('');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const resultStr = String(reader.result || '');
        const base64 = resultStr.split(',')[1];
        const res = await fetch('/api/pautas-programadas/leer-archivo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            base64,
            mimeType: file.type || 'image/jpeg',
            tipo_pauta: this.tipoPauta
          })
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'No se pudo leer el archivo');

        const d = data.datos;
        if (d.orden_compra) this.meta.orden_compra = d.orden_compra;
        if (d.fecha_despacho) this.meta.fecha_despacho = d.fecha_despacho;
        this.borrador.set(Array.isArray(d.items) ? d.items : []);
        this.mensajeOk.set(`✅ Se detectaron ${this.borrador().length} productos. Revisa y haz clic en Guardar.`);
      } catch (err: any) {
        this.error.set(err.message || 'Error leyendo archivo con IA');
      } finally {
        this.leyendoIA.set(false);
      }
    };
    reader.readAsDataURL(file);
  }

  agregarFilaManual() {
    this.borrador.update((lista) => [
      ...lista,
      {
        seccion: '',
        codigo: '',
        producto: '',
        corte_mp: '',
        tipo_bandeja: '',
        turno: 'DIA',
        bandejas_plan: 0,
        pedido_normal: 0,
        adicional: 0,
        total_plan: 0,
        producido: 0,
        kilos_pt: 0
      }
    ]);
  }

  quitarFila(idx: number) {
    this.borrador.update((lista) => lista.filter((_, i) => i !== idx));
  }

  async guardarLote() {
    if (!this.borrador().length) return;
    this.cargando.set(true);
    this.error.set('');
    this.mensajeOk.set('');
    try {
      const res = await fetch('/api/pautas-programadas/lote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo_pauta: this.tipoPauta,
          ...this.meta,
          items: this.borrador()
        })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error guardando pauta');

      this.mensajeOk.set(`✅ Pauta guardada en Neon (${data.cantidad} filas como ${this.meta.estado}).`);
      this.borrador.set([]);
      if (this.meta.estado === 'ACTIVA') this.tab.set('ACTIVA');
      await this.cargarDatos();
    } catch (err: any) {
      this.error.set(err.message || 'Error guardando lote');
    } finally {
      this.cargando.set(false);
    }
  }
}
