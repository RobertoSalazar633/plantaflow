import { Component , Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-poe-registros',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div style="font-family: Arial, sans-serif; max-width: 1200px; margin: 24px auto; padding: 16px; background: #f8fafc; border: 2px solid #cbd5e1; border-radius: 12px;">
      <!-- SELECTOR PRINCIPAL POE-101 vs POE-102 -->
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 16px;">
        <h2 style="margin: 0; color: #0f172a;">Registros Oficiales de Planta (Prototipo POE)</h2>
        <div style="display: flex; gap: 8px;">
          <button (click)="poe = '101'" [style]="btnPoe(poe === '101')">REG. POE-101 · Preparación</button>
          <button (click)="poe = '102'" [style]="btnPoe(poe === '102')">REG. POE-102 · Sala Elaboración</button>
        </div>
      </div>

      <!-- ===================================================================== -->
      <!-- REG. POE-101: CONTROL DE PROCESOS ESPECIALES "PREPARACIÓN"            -->
      <!-- ===================================================================== -->
      <div *ngIf="poe === '101'" style="background: #fff; border: 1px solid #94a3b8; border-radius: 10px; padding: 16px;">
        <!-- ENCABEZADO POE-101 -->
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px;">
          <div>
            <div style="font-size: 12px; font-weight: bold; color: #475569;">PRODEA · REG. POE-101</div>
            <div style="font-size: 18px; font-weight: bold; color: #0f172a;">CONTROL DE PROCESO ESPECIALES "PREPARACIÓN"</div>
          </div>
          <div style="background: #e2e8f0; padding: 8px 14px; border-radius: 8px; text-align: center;">
            <div style="font-size: 11px; font-weight: bold; color: #334155;">% MARINADO</div>
            <div style="font-size: 20px; font-weight: bold; color: #0f766e;">{{ porcentajeMarinado101 | number:'1.1-2' }}%</div>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; margin-bottom: 16px;">
          <input type="date" (click)="$event.stopPropagation(); $any($event.target).showPicker?.()" [(ngModel)]="cab101.fecha" style="padding: 8px; background: #fef08a; font-weight: bold; border: 1px solid #94a3b8;" />
          <select [(ngModel)]="cab101.turno" style="padding: 8px; border: 1px solid #94a3b8;">
            <option value="DIA">TURNO: DÍA</option>
            <option value="NOCHE">TURNO: NOCHE</option>
          </select>
          <input [(ngModel)]="cab101.proceso" placeholder="Proceso" style="padding: 8px; background: #fef08a; font-weight: bold; border: 1px solid #94a3b8;" />
          <input [(ngModel)]="cab101.asistente" placeholder="Asistente Control" style="padding: 8px; border: 1px solid #94a3b8;" />
          <input [(ngModel)]="cab101.encargado" placeholder="Enc / Líder Turno" style="padding: 8px; border: 1px solid #94a3b8;" />
        </div>

        <!-- SUB-PESTAÑAS POR COLOR (POE-101) -->
        <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px;">
          <button (click)="sub101 = 'entrada'" [style]="btnSub(sub101 === 'entrada', '#bae6fd', '#0369a1')">1. Entradas MP</button>
          <button (click)="sub101 = 'marinado'" [style]="btnSub(sub101 === 'marinado', '#bbf7d0', '#15803d')">2. Marinado / Carga</button>
          <button (click)="sub101 = 'salida'" [style]="btnSub(sub101 === 'salida', '#fed7aa', '#c2410c')">3. Producto Final</button>
          <button (click)="sub101 = 'saldo'" [style]="btnSub(sub101 === 'saldo', '#fef08a', '#a16207')">4. Saldos / Decomisos</button>
        </div>

        <!-- BLOQUE 1: ENTRADAS MP -->
        <div *ngIf="sub101 === 'entrada'" style="background: #f0f9ff; border: 1px solid #7dd3fc; border-radius: 8px; padding: 12px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px;">
          <input [(ngModel)]="f101.mp_entrada" placeholder="Materia Prima Entrada" style="padding: 10px;" />
          <input type="date" (click)="$event.stopPropagation(); $any($event.target).showPicker?.()" [(ngModel)]="f101.fecha_folio" style="padding: 10px;" />
          <input [(ngModel)]="f101.nro_folio" placeholder="N° Folio MP" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f101.bulto" placeholder="Bulto" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f101.kilos_entrada" placeholder="Kilos Entrada (kg)" style="padding: 10px;" />
        </div>

        <!-- BLOQUE 2: MARINADO / CARGA -->
        <div *ngIf="sub101 === 'marinado'" style="background: #f0fdf4; border: 1px solid #86efac; border-radius: 8px; padding: 12px; display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px;">
          <input type="number" [(ngModel)]="f101.carga_inicial" placeholder="Carga Inicial (kg)" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f101.salmuera" placeholder="Salmuera (kg)" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f101.base_cubo" placeholder="Base Cubo (kg)" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f101.agua" placeholder="Agua (kg)" style="padding: 10px;" />
          <div style="padding: 10px; background: #ede9fe; border-radius: 6px; font-weight: bold; color: #5b21b6;">
            Carga Final: {{ cargaFinalActual101 | number:'1.1-2' }} kg
          </div>
        </div>

        <!-- BLOQUE 3: PRODUCTO FINAL -->
        <div *ngIf="sub101 === 'salida'" style="background: #fff7ed; border: 1px solid #fdba74; border-radius: 8px; padding: 12px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px;">
          <input type="number" [(ngModel)]="f101.kg_pallet_final" placeholder="Kg Pallet Final" style="padding: 10px;" />
          <input [(ngModel)]="f101.nro_folio_final" placeholder="N° Folio Final" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f101.nro_bulto_final" placeholder="N° Bulto Final" style="padding: 10px;" />
          <input [(ngModel)]="f101.detalle_prod_final" placeholder="Detalle del Producto Final" style="padding: 10px;" />
        </div>

        <!-- BLOQUE 4: SALDOS Y DECOMISOS -->
        <div *ngIf="sub101 === 'saldo'" style="background: #fefce8; border: 1px solid #fde047; border-radius: 8px; padding: 12px; display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px;">
          <input [(ngModel)]="f101.nro_folio_saldo" placeholder="N° Folio Saldo" style="padding: 10px;" />
          <input [(ngModel)]="f101.desc_saldo" placeholder="Descripción Saldo MP" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f101.kg_saldo" placeholder="Kg. Saldo" style="padding: 10px;" />
          <input [(ngModel)]="f101.nro_folio_decom" placeholder="N° Folio Decom." style="padding: 10px;" />
          <input type="number" [(ngModel)]="f101.kg_decom" placeholder="Kg. Decom." style="padding: 10px;" />
        </div>

        <button (click)="agregarFila101()"
          style="margin-top: 12px; padding: 10px 18px; background: #0f766e; color: #fff; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">
          + Agregar Registro a Planilla POE-101
        </button>

        <!-- TABLA ESPEJO EXCEL POE-101 -->
        <div style="overflow-x: auto; margin-top: 16px;">
          <table style="width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #94a3b8;">
            <thead>
              <tr>
                <th style="background: #dbeafe; padding: 6px; border: 1px solid #94a3b8;">MP Entrada</th>
                <th style="background: #dbeafe; padding: 6px; border: 1px solid #94a3b8;">Folio</th>
                <th style="background: #dbeafe; padding: 6px; border: 1px solid #94a3b8;">Kg Ent.</th>
                <th style="background: #e9d5ff; padding: 6px; border: 1px solid #94a3b8;">Carga Ini.</th>
                <th style="background: #dcfce7; padding: 6px; border: 1px solid #94a3b8;">Salm/Base/Agua</th>
                <th style="background: #e9d5ff; padding: 6px; border: 1px solid #94a3b8;">Carga Fin.</th>
                <th style="background: #fed7aa; padding: 6px; border: 1px solid #94a3b8;">Kg Pallet Fin.</th>
                <th style="background: #fed7aa; padding: 6px; border: 1px solid #94a3b8;">Producto Final</th>
                <th style="background: #fef08a; padding: 6px; border: 1px solid #94a3b8;">Kg Saldo</th>
                <th style="background: #fef08a; padding: 6px; border: 1px solid #94a3b8;">Kg Decom.</th>
                <th style="background: #f1f5f9; padding: 6px; border: 1px solid #94a3b8;">X</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let r of filas101; let i = index">
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.mp_entrada }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.nro_folio }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.kilos_entrada || 0 }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.carga_inicial || 0 }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ (r.salmuera || 0) + (r.base_cubo || 0) + (r.agua || 0) }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; font-weight: bold;">{{ r.carga_final }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; font-weight: bold;">{{ r.kg_pallet_final || 0 }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.detalle_prod_final }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.kg_saldo || 0 }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.kg_decom || 0 }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">
                  <button (click)="filas101.splice(i, 1)" style="background: #ef4444; color: #fff; border: none; border-radius: 4px; cursor: pointer;">×</button>
                </td>
              </tr>
              <tr *ngIf="filas101.length === 0">
                <td colspan="11" style="padding: 12px; text-align: center; color: #64748b;">Aún no hay filas en POE-101. Carga los bloques de arriba y presiona "+ Agregar Registro".</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- ===================================================================== -->
      <!-- REG. POE-102: CONTROL DE PRODUCTO "SALA ELABORACIÓN"                  -->
      <!-- ===================================================================== -->
      <div *ngIf="poe === '102'" style="background: #fff; border: 1px solid #94a3b8; border-radius: 10px; padding: 16px;">
        <!-- ENCABEZADO POE-102 -->
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px;">
          <div>
            <div style="font-size: 12px; font-weight: bold; color: #475569;">PRODEA · REG. POE-102</div>
            <div style="font-size: 18px; font-weight: bold; color: #0f172a;">CONTROL DE PRODUCTO "SALA ELABORACIÓN"</div>
          </div>
          <div style="display: flex; gap: 10px;">
            <div style="background: #e2e8f0; padding: 8px 14px; border-radius: 8px; text-align: center;">
              <div style="font-size: 11px; font-weight: bold; color: #334155;">% APROVECHAMIENTO</div>
              <div style="font-size: 20px; font-weight: bold; color: #15803d;">{{ aprovechamiento102 | number:'1.1-2' }}%</div>
            </div>
            <div style="background: #fef9c3; padding: 8px 14px; border-radius: 8px; text-align: center;">
              <div style="font-size: 11px; font-weight: bold; color: #854d0e;">DIFERENCIA (KG)</div>
              <div style="font-size: 20px; font-weight: bold; color: #b45309;">{{ diferencia102 | number:'1.1-2' }}</div>
            </div>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; margin-bottom: 16px;">
          <input type="date" (click)="$event.stopPropagation(); $any($event.target).showPicker?.()" [(ngModel)]="cab102.fecha" style="padding: 8px; background: #fef08a; font-weight: bold; border: 1px solid #94a3b8;" />
          <select [(ngModel)]="cab102.turno" style="padding: 8px; border: 1px solid #94a3b8;">
            <option value="DIA">TURNO: DÍA</option>
            <option value="NOCHE">TURNO: NOCHE</option>
          </select>
          <input [(ngModel)]="cab102.linea" placeholder="Línea (Cubos/Juliana/Medallón)" style="padding: 8px; background: #fef08a; font-weight: bold; border: 1px solid #94a3b8;" />
          <input [(ngModel)]="cab102.maquina" placeholder="Máquina (ej. MAGURIT)" style="padding: 8px; background: #fef08a; font-weight: bold; border: 1px solid #94a3b8;" />
          <input [(ngModel)]="cab102.encargado" placeholder="Enc. Producción" style="padding: 8px; border: 1px solid #94a3b8;" />
          <input [(ngModel)]="cab102.asistente" placeholder="Asist. Control" style="padding: 8px; border: 1px solid #94a3b8;" />
        </div>

        <!-- SUB-PESTAÑAS POR COLOR (POE-102) -->
        <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px;">
          <button (click)="sub102 = 'entrada'" [style]="btnSub(sub102 === 'entrada', '#bae6fd', '#0369a1')">1. Entradas</button>
          <button (click)="sub102 = 'salida'" [style]="btnSub(sub102 === 'salida', '#fed7aa', '#c2410c')">2. Producción Terminada</button>
          <button (click)="sub102 = 'saldo'" [style]="btnSub(sub102 === 'saldo', '#fef08a', '#a16207')">3. Saldos / Despuntes / Decomisos</button>
        </div>

        <!-- BLOQUE 1: ENTRADAS -->
        <div *ngIf="sub102 === 'entrada'" style="background: #f0f9ff; border: 1px solid #7dd3fc; border-radius: 8px; padding: 12px; display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px;">
          <input [(ngModel)]="f102.nro_folio" placeholder="N° Folio Entrada" style="padding: 10px;" />
          <input type="date" (click)="$event.stopPropagation(); $any($event.target).showPicker?.()" [(ngModel)]="f102.fecha_folio" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f102.bulto" placeholder="Bulto" style="padding: 10px;" />
          <input [(ngModel)]="f102.detalle_entrada" placeholder="Detalle Producto Entrada" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f102.peso_neto_entrada" placeholder="Peso Neto Entrada (kg)" style="padding: 10px;" />
        </div>

        <!-- BLOQUE 2: PRODUCCIÓN TERMINADA -->
        <div *ngIf="sub102 === 'salida'" style="background: #fff7ed; border: 1px solid #fdba74; border-radius: 8px; padding: 12px; display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px;">
          <input [(ngModel)]="f102.detalle_pt" placeholder="Detalle Producto Terminado" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f102.kg_cajas" placeholder="Kg. Cajas" style="padding: 10px;" />
          <input [(ngModel)]="f102.tipo_envasado" placeholder="Tipo Envasado" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f102.nro_cajas" placeholder="N° Cajas" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f102.kg_salida_pt" placeholder="Kg. Salida PT" style="padding: 10px;" />
          <input [(ngModel)]="f102.nro_folio_pt" placeholder="N° Folio PT" style="padding: 10px;" />
        </div>

        <!-- BLOQUE 3: SALDOS, DESPUNTES Y DECOMISOS -->
        <div *ngIf="sub102 === 'saldo'" style="background: #fefce8; border: 1px solid #fde047; border-radius: 8px; padding: 12px; display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px;">
          <input [(ngModel)]="f102.nro_folio_saldo" placeholder="N° Folio Saldo" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f102.kg_saldo" placeholder="Kg. Saldo" style="padding: 10px;" />
          <input [(ngModel)]="f102.nro_folio_desp" placeholder="N° Folio Desp/Aserr" style="padding: 10px;" />
          <input type="number" [(ngModel)]="f102.kg_desp" placeholder="Kg Desp/Aserr/Cortado" style="padding: 10px;" />
          <select [(ngModel)]="f102.desc_desp" style="padding: 10px;">
            <option value="">-- Descripción Despunte --</option>
            <option value="DESPUNTE">DESPUNTE</option>
            <option value="ASERRIN">ASERRÍN</option>
            <option value="CORTADO">CORTADO</option>
          </select>
          <input [(ngModel)]="f102.nro_folio_decom" placeholder="N° Folio Decom." style="padding: 10px;" />
          <input type="number" [(ngModel)]="f102.kg_decom" placeholder="Kg. Decom." style="padding: 10px;" />
        </div>

        <button (click)="agregarFila102()"
          style="margin-top: 12px; padding: 10px 18px; background: #2563eb; color: #fff; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">
          + Agregar Registro a Planilla POE-102
        </button>

        <!-- TABLA ESPEJO EXCEL POE-102 -->
        <div style="overflow-x: auto; margin-top: 16px;">
          <table style="width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #94a3b8;">
            <thead>
              <tr>
                <th style="background: #dbeafe; padding: 6px; border: 1px solid #94a3b8;">N° Folio</th>
                <th style="background: #dbeafe; padding: 6px; border: 1px solid #94a3b8;">Producto Entrada</th>
                <th style="background: #dbeafe; padding: 6px; border: 1px solid #94a3b8;">Peso Neto Ent.</th>
                <th style="background: #fed7aa; padding: 6px; border: 1px solid #94a3b8;">Producto Terminado</th>
                <th style="background: #fed7aa; padding: 6px; border: 1px solid #94a3b8;">Cajas</th>
                <th style="background: #fed7aa; padding: 6px; border: 1px solid #94a3b8;">Kg Salida PT</th>
                <th style="background: #fed7aa; padding: 6px; border: 1px solid #94a3b8;">Folio PT</th>
                <th style="background: #fef08a; padding: 6px; border: 1px solid #94a3b8;">Kg Saldo</th>
                <th style="background: #bfdbfe; padding: 6px; border: 1px solid #94a3b8;">Kg Desp/Aserr</th>
                <th style="background: #fef08a; padding: 6px; border: 1px solid #94a3b8;">Kg Decom.</th>
                <th style="background: #f1f5f9; padding: 6px; border: 1px solid #94a3b8;">X</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let r of filas102; let i = index">
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.nro_folio }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.detalle_entrada }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; font-weight: bold;">{{ r.peso_neto_entrada || 0 }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.detalle_pt }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.nro_cajas || 0 }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; font-weight: bold; color: #15803d;">{{ r.kg_salida_pt || 0 }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.nro_folio_pt }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.kg_saldo || 0 }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">{{ r.kg_desp || 0 }} ({{ r.desc_desp || '-' }})</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; color: #b91c1c;">{{ r.kg_decom || 0 }}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">
                  <button (click)="filas102.splice(i, 1)" style="background: #ef4444; color: #fff; border: none; border-radius: 4px; cursor: pointer;">×</button>
                </td>
              </tr>
              <tr *ngIf="filas102.length === 0">
                <td colspan="11" style="padding: 12px; text-align: center; color: #64748b;">Aún no hay filas en POE-102. Carga los bloques de arriba y presiona "+ Agregar Registro".</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `
})
export class PoeRegistrosComponent {
  private readonly API_URL = 'https://plantaflow-api-912494330006.southamerica-west1.run.app';
  @Input() poe: '101' | '102' = '102';
  sub101: 'entrada' | 'marinado' | 'salida' | 'saldo' = 'entrada';
  sub102: 'entrada' | 'salida' | 'saldo' = 'entrada';

  cab101 = { fecha: new Date().toISOString().slice(0, 10), turno: 'NOCHE', proceso: 'PREPARACIÓN BLOQUE - MANGA CHURRASCO', asistente: 'FIORELLA BARRETO', encargado: 'SOFIA VERGARA' };
  f101: any = {};
  filas101: any[] = [];

  cab102 = { fecha: new Date().toISOString().slice(0, 10), turno: 'NOCHE', linea: 'CUBOS/JULIANAS/MEDALLÓN', maquina: 'MAGURIT', encargado: 'SOFIA VERGARA', asistente: 'FIORELLA BARRETO' };
  f102: any = {};
  filas102: any[] = [];

  btnPoe(activo: boolean) {
    return `padding: 10px 16px; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; background: ${activo ? '#0f172a' : '#e2e8f0'}; color: ${activo ? '#fff' : '#1e293b'};`;
  }

  btnSub(activo: boolean, bg: string, border: string) {
    return `padding: 8px 14px; border-radius: 8px; font-weight: bold; cursor: pointer; background: ${bg}; color: #0f172a; border: 2px solid ${activo ? border : 'transparent'};`;
  }

  get cargaFinalActual101() {
    return (Number(this.f101.carga_inicial) || 0) + (Number(this.f101.salmuera) || 0) + (Number(this.f101.base_cubo) || 0) + (Number(this.f101.agua) || 0);
  }

  get porcentajeMarinado101() {
    const ini = this.filas101.reduce((a, r) => a + (Number(r.carga_inicial) || 0), 0);
    const fin = this.filas101.reduce((a, r) => a + (Number(r.carga_final) || 0), 0);
    return ini > 0 ? ((fin - ini) / ini) * 100 : 0;
  }

  async agregarFila101() {
    const fila = { ...this.f101, carga_final: this.cargaFinalActual101 };
    this.filas101.push(fila);
    this.f101 = {};
    const cab: any = (this as any).cab101 || {};
    try {
      await fetch(`${this.API_URL}/api/produccion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha: cab.fecha || new Date().toISOString().slice(0, 10),
          turno: cab.turno || 'NOCHE',
          pauta: 'POE-101_MARINADO',
          producto: fila.producto_final || fila.mp_entrada || 'POE-101 Preparación',
          kilos_mp: Number(fila.kg_entrada || fila.carga_inicial || 0),
          kilos_pt: Number(fila.kg_pallet_fin || fila.carga_final || 0),
          kilos_pp: Number(fila.kg_saldo || 0),
          kilos_despunte: 0,
          kilos_merma: 0,
          kilos_decomiso: Number(fila.kg_decom || 0),
          responsable: cab.encargado || 'Planta'
        })
      });
    } catch (e) {
      console.error('Error guardando POE-101 en Neon:', e);
    }
  }

  get aprovechamiento102() {
    const ent = this.filas102.reduce((a, r) => a + (Number(r.peso_neto_entrada) || 0), 0);
    const sal = this.filas102.reduce((a, r) => a + (Number(r.kg_salida_pt) || 0), 0);
    return ent > 0 ? (sal / ent) * 100 : 0;
  }

  get diferencia102() {
    const ent = this.filas102.reduce((a, r) => a + (Number(r.peso_neto_entrada) || 0), 0);
    const totSal = this.filas102.reduce((a, r) =>
      a + (Number(r.kg_salida_pt) || 0) + (Number(r.kg_saldo) || 0) + (Number(r.kg_desp) || 0) + (Number(r.kg_decom) || 0), 0);
    return ent - totSal;
  }

  async agregarFila102() {
    const fila = { ...this.f102 };
    this.filas102.push(fila);
    this.f102 = {};
    try {
      await fetch(`${this.API_URL}/api/produccion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha: this.cab102.fecha || new Date().toISOString().slice(0, 10),
          turno: this.cab102.turno || 'NOCHE',
          pauta: 'POE-102_ELABORACION',
          producto: fila.producto_terminado || fila.detalle_producto_entrada || fila.producto_entrada || 'POE-102 Elaboración',
          kilos_mp: Number(fila.peso_neto_entrada || 0),
          kilos_pt: Number(fila.kg_salida_pt || 0),
          kilos_pp: Number(fila.kg_saldo || 0),
          kilos_despunte: Number(fila.kg_desp || 0),
          kilos_merma: 0,
          kilos_decomiso: Number(fila.kg_decom || 0),
          responsable: this.cab102.encargado || 'Planta'
        })
      });
    } catch (e) {
      console.error('Error guardando POE-102 en Neon:', e);
    }
  }
}
