import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

interface OrdenProduccion {
  id: number;
  codigo_op: string;
  fecha: string;
  turno: string;
  pauta: string;
  producto: string;
  rentapacks_plan: number;
  rentapacks_real: number;
  kilos_mp: number;
  kilos_pt: number;
  kilos_pp: number;
  kilos_despunte: number;
  kilos_merma: number;
  kilos_decomiso: number;
  motivo_decomiso?: string;
  rendimiento_pct: number;
  responsable?: string;
  estado: string;
}

@Component({
  selector: 'app-ordenes-produccion',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="op-wrap">
      <!-- FORMULARIO DE REGISTRO Y BALANCE DE MASAS -->
      <div class="card">
        <h3>⚙️ Registrar Orden de Producción (Balance de Masas)</h3>

        <div class="grid-form">
          <label>
            Fecha
            <input type="date" [(ngModel)]="form.fecha" />
          </label>
          <label>
            Turno
            <select [(ngModel)]="form.turno">
              <option value="DIA">Turno Día</option>
              <option value="NOCHE">Turno Noche</option>
            </select>
          </label>
          <label>
            Pauta *
            <select [(ngModel)]="form.pauta">
              <option value="CONGELADO">Congelado</option>
              <option value="SMU_POLLO_CERDO">SMU Pollo - Cerdo</option>
              <option value="SMU_VACUNO">SMU Vacuno</option>
              <option value="TOTTUS_VACUNO">Tottus Vacuno</option>
              <option value="FRESCOS">Frescos</option>
            </select>
          </label>
          <label class="span-2">
            Producto *
            <input type="text" [(ngModel)]="form.producto" placeholder="Ej: Posta Negra Bandeja 350g" />
          </label>
          <label>
            Responsable
            <input type="text" [(ngModel)]="form.responsable" placeholder="Nombre líder" />
          </label>
        </div>

        <div class="subtitulo">Unidades y Balance de Kilos (MP = PT + PP + Despunte + Merma + Decomiso)</div>

        <div class="grid-kilos">
          <label>
            Rentapacks Plan
            <input type="number" min="0" step="1" [(ngModel)]="form.rentapacks_plan" />
          </label>
          <label>
            Rentapacks Real
            <input type="number" min="0" step="1" [(ngModel)]="form.rentapacks_real" />
          </label>
          <label class="hl-mp">
            MP Entrante (kg) *
            <input type="number" min="0" step="0.1" [(ngModel)]="form.kilos_mp" />
          </label>
          <label class="hl-pt">
            PT Producido (kg)
            <input type="number" min="0" step="0.1" [(ngModel)]="form.kilos_pt" />
          </label>
          <label>
            PP Saldo (kg)
            <input type="number" min="0" step="0.1" [(ngModel)]="form.kilos_pp" />
          </label>
          <label>
            Despunte (kg)
            <input type="number" min="0" step="0.1" [(ngModel)]="form.kilos_despunte" />
          </label>
          <label>
            Merma (kg)
            <input type="number" min="0" step="0.1" [(ngModel)]="form.kilos_merma" />
          </label>
          <label class="hl-dec">
            Decomiso (kg)
            <input type="number" min="0" step="0.1" [(ngModel)]="form.kilos_decomiso" />
          </label>
        </div>

        <div *ngIf="form.kilos_decomiso > 0" style="margin-top:10px;">
          <label class="full-label">
            Motivo de Decomiso (Calidad)
            <input type="text" [(ngModel)]="form.motivo_decomiso" placeholder="Ej: Caída al piso, pérdida de cadena de frío, envase dañado..." />
          </label>
        </div>

        <!-- RESUMEN DE CUADRATURA EN VIVO -->
        <div class="balance-bar" [class.ok]="diferencia === 0 && form.kilos_mp > 0" [class.warn]="diferencia !== 0">
          <span><strong>Rendimiento PT:</strong> {{ rendimientoPct }}%</span>
          <span><strong>Total Salidas:</strong> {{ totalSalidas }} kg</span>
          <span>
            <strong>Diferencia:</strong>
            {{ diferencia > 0 ? '+' + diferencia : diferencia }} kg
            <small *ngIf="diferencia === 0 && form.kilos_mp > 0">(Cuadra 100%)</small>
            <small *ngIf="diferencia !== 0">(Revisar kilos)</small>
          </span>
        </div>

        <button class="btn-save" (click)="guardar()" [disabled]="guardando()">
          {{ guardando() ? 'Guardando en Neon...' : '💾 Guardar Orden de Producción' }}
        </button>

        <div *ngIf="mensajeOk()" class="alert-ok">{{ mensajeOk() }}</div>
        <div *ngIf="error()" class="alert-err">{{ error() }}</div>
      </div>

      <!-- HISTORIAL DIARIO FILTRABLE -->
      <div class="card">
        <div class="hist-header">
          <h3>📋 Historial de Producción por Día y Producto</h3>
          <div class="filtros">
            <input type="date" [(ngModel)]="filtroFecha" (change)="cargarHistorial()" />
            <select [(ngModel)]="filtroPauta" (change)="cargarHistorial()">
              <option value="">Todas las pautas</option>
              <option value="CONGELADO">Congelado</option>
              <option value="SMU_POLLO_CERDO">SMU Pollo - Cerdo</option>
              <option value="SMU_VACUNO">SMU Vacuno</option>
              <option value="TOTTUS_VACUNO">Tottus Vacuno</option>
              <option value="FRESCOS">Frescos</option>
            </select>
            <input
              type="text"
              [(ngModel)]="filtroProducto"
              (keyup.enter)="cargarHistorial()"
              placeholder="Filtrar producto..."
            />
            <button class="btn-filter" (click)="cargarHistorial()">Buscar</button>
            <button class="btn-clear" (click)="limpiarFiltros()">Limpiar</button>
          </div>
        </div>

        <div class="table-wrap" *ngIf="ordenes().length; else sinOrdenes">
          <table>
            <thead>
              <tr>
                <th>OP / Fecha</th>
                <th>Pauta / Turno</th>
                <th>Producto</th>
                <th>R.Pack</th>
                <th>MP</th>
                <th>PT</th>
                <th>PP</th>
                <th>Desp.</th>
                <th>Merma</th>
                <th>Decom.</th>
                <th>Rend.</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let op of ordenes()">
                <td>
                  <strong>{{ op.codigo_op }}</strong><br />
                  <small>{{ op.fecha | slice:0:10 }}</small>
                </td>
                <td>
                  <span class="tag">{{ op.pauta }}</span><br />
                  <small>{{ op.turno }}</small>
                </td>
                <td>
                  <strong>{{ op.producto }}</strong><br />
                  <small *ngIf="op.responsable">{{ op.responsable }}</small>
                </td>
                <td>{{ op.rentapacks_real }} / {{ op.rentapacks_plan }}</td>
                <td><strong>{{ op.kilos_mp }}</strong></td>
                <td class="c-pt"><strong>{{ op.kilos_pt }}</strong></td>
                <td>{{ op.kilos_pp }}</td>
                <td>{{ op.kilos_despunte }}</td>
                <td>{{ op.kilos_merma }}</td>
                <td [class.c-dec]="op.kilos_decomiso > 0">{{ op.kilos_decomiso }}</td>
                <td><span class="pill-rend">{{ op.rendimiento_pct }}%</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <ng-template #sinOrdenes>
          <p class="empty">No hay órdenes registradas para este filtro todavía.</p>
        </ng-template>
      </div>
    </div>
  `,
  styles: [`
    .op-wrap { display: flex; flex-direction: column; gap: 18px; }
    .card { background: #fff; border-radius: 12px; padding: 18px 20px; box-shadow: 0 1px 3px rgba(0,0,0,.07); }
    .card h3 { margin: 0 0 14px; font-size: 16px; color: #0f172a; }
    .subtitulo { margin: 16px 0 10px; font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: .4px; }

    .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
    .grid-kilos { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
    .span-2 { grid-column: span 2; }
    label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: #334155; }
    input, select { padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 7px; font-size: 13.5px; }
    .hl-mp input { border-color: #2563eb; background: #eff6ff; font-weight: 700; }
    .hl-pt input { border-color: #16a34a; background: #f0fdf4; font-weight: 700; }
    .hl-dec input { border-color: #dc2626; background: #fef2f2; }
    .full-label { width: 100%; }

    .balance-bar { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-top: 14px; padding: 10px 14px; border-radius: 8px; font-size: 13px; background: #f8fafc; border: 1px solid #cbd5e1; }
    .balance-bar.ok { background: #dcfce7; border-color: #86efac; color: #166534; }
    .balance-bar.warn { background: #fef3c7; border-color: #fcd34d; color: #92400e; }

    .btn-save { margin-top: 12px; width: 100%; padding: 11px; border: none; border-radius: 8px; background: #2563eb; color: #fff; font-weight: 700; font-size: 14px; cursor: pointer; }
    .btn-save:disabled { opacity: 0.6; cursor: not-allowed; }
    .alert-ok { margin-top: 10px; background: #dcfce7; color: #166534; padding: 10px; border-radius: 8px; font-size: 13px; }
    .alert-err { margin-top: 10px; background: #fee2e2; color: #991b1b; padding: 10px; border-radius: 8px; font-size: 13px; }

    .hist-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
    .filtros { display: flex; flex-wrap: wrap; gap: 8px; }
    .btn-filter { padding: 8px 14px; border: none; border-radius: 7px; background: #0f172a; color: #fff; font-weight: 600; cursor: pointer; }
    .btn-clear { padding: 8px 12px; border: none; border-radius: 7px; background: #e2e8f0; color: #334155; font-weight: 600; cursor: pointer; }

    .table-wrap { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th { background: #f8fafc; text-align: left; padding: 9px 10px; border-bottom: 1px solid #e2e8f0; color: #475569; white-space: nowrap; }
    td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .tag { background: #e0f2fe; color: #0369a1; padding: 2px 6px; border-radius: 5px; font-size: 11px; font-weight: 700; }
    .c-pt { color: #15803d; }
    .c-dec { color: #dc2626; font-weight: 700; }
    .pill-rend { background: #dcfce7; color: #166534; padding: 2px 7px; border-radius: 999px; font-weight: 700; font-size: 11.5px; }
    .empty { text-align: center; color: #64748b; padding: 24px; font-size: 13.5px; }
  `]
})
export class OrdenesProduccionComponent implements OnInit {
  ordenes = signal<OrdenProduccion[]>([]);
  guardando = signal<boolean>(false);
  mensajeOk = signal<string>('');
  error = signal<string>('');

  filtroFecha = '';
  filtroPauta = '';
  filtroProducto = '';

  form = {
    fecha: new Date().toISOString().slice(0, 10),
    turno: 'DIA',
    pauta: 'TOTTUS_VACUNO',
    producto: '',
    rentapacks_plan: 0,
    rentapacks_real: 0,
    kilos_mp: 0,
    kilos_pt: 0,
    kilos_pp: 0,
    kilos_despunte: 0,
    kilos_merma: 0,
    kilos_decomiso: 0,
    motivo_decomiso: '',
    responsable: ''
  };

  get totalSalidas(): number {
    return +(
      (Number(this.form.kilos_pt) || 0) +
      (Number(this.form.kilos_pp) || 0) +
      (Number(this.form.kilos_despunte) || 0) +
      (Number(this.form.kilos_merma) || 0) +
      (Number(this.form.kilos_decomiso) || 0)
    ).toFixed(2);
  }

  get diferencia(): number {
    return +((Number(this.form.kilos_mp) || 0) - this.totalSalidas).toFixed(2);
  }

  get rendimientoPct(): number {
    const mp = Number(this.form.kilos_mp) || 0;
    const pt = Number(this.form.kilos_pt) || 0;
    return mp > 0 ? +((pt / mp) * 100).toFixed(1) : 0;
  }

  ngOnInit(): void {
    this.cargarHistorial();
  }

  async cargarHistorial() {
    try {
      const params = new URLSearchParams();
      if (this.filtroFecha) params.set('fecha', this.filtroFecha);
      if (this.filtroPauta) params.set('pauta', this.filtroPauta);
      if (this.filtroProducto.trim()) params.set('producto', this.filtroProducto.trim());

      const res = await fetch(`/api/ordenes-produccion?${params.toString()}`);
      const data = await res.json();
      if (data.ok) this.ordenes.set(data.ordenes || []);
    } catch (err) {
      console.error('Error cargando historial OP:', err);
    }
  }

  limpiarFiltros() {
    this.filtroFecha = '';
    this.filtroPauta = '';
    this.filtroProducto = '';
    this.cargarHistorial();
  }

  async guardar() {
    if (!this.form.producto.trim() || Number(this.form.kilos_mp) <= 0) {
      this.error.set('Ingresa el Producto y los kilos de Materia Prima (MP).');
      return;
    }
    this.guardando.set(true);
    this.error.set('');
    this.mensajeOk.set('');

    try {
      const res = await fetch('/api/ordenes-produccion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.form)
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error al guardar OP');

      this.mensajeOk.set(`✅ Orden ${data.orden.codigo_op} guardada (Rendimiento: ${data.orden.rendimiento_pct}%)`);
      this.form.producto = '';
      this.form.rentapacks_plan = 0;
      this.form.rentapacks_real = 0;
      this.form.kilos_mp = 0;
      this.form.kilos_pt = 0;
      this.form.kilos_pp = 0;
      this.form.kilos_despunte = 0;
      this.form.kilos_merma = 0;
      this.form.kilos_decomiso = 0;
      this.form.motivo_decomiso = '';
      await this.cargarHistorial();
    } catch (err: any) {
      this.error.set(err.message || 'Error de conexión');
    } finally {
      this.guardando.set(false);
    }
  }
}
