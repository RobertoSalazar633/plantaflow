import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';
import { CapturaInteligenteComponent, ArchivoCapturado } from './captura-inteligente.component';

interface ItemOc {
  id?: number;
  codigo: string;
  nombre: string;
  kilosSolicitados: number;
  kilosRecibidos?: number;
  palletsRecibidos?: number;
}

interface PalletRegistrado {
  loteId: string;
  nroOc: string;
  nroFolio: string;
  nombreProducto: string;
  proveedor: string;
  fechaFaena: string;
  nroBultos: number;
  pesoBruto: number;
  taraPalet?: number;
  taraCaja?: number;
  pesoNeto: number;
  envase?: string;
  nroFacturaGuia?: string;
  nacionalidad?: string;
  responsable?: string;
}

interface OrdenCompraAbierta {
  nroOc: string;
  proveedor: string;
  fechaEmision: string;
  fechaEntrega: string;
  estado: string;
  items: ItemOc[];
  pallets: PalletRegistrado[];
}

@Component({
  selector: 'app-recepcion-oc',
  standalone: true,
  imports: [CommonModule, FormsModule, CapturaInteligenteComponent],
  template: `
    <div class="roc-wrap">
      <!-- ENCABEZADO -->
      <div class="roc-header">
        <div>
          <h2>🧾 Recepción con OC, Pesa y Trazabilidad QR</h2>
          <p class="sub">Carga la Orden de Compra, pesa pallet a pallet y genera su etiqueta QR única.</p>
        </div>
        <button class="btn slate" (click)="cargarOrdenesAbiertas()" [disabled]="cargandoLista">
          {{ cargandoLista ? 'Cargando...' : '↻ Actualizar OCs' }}
        </button>
      </div>

      <!-- PESTAÑAS: RECEPCIÓN VS INFORMES DEL DÍA -->
      <div class="subtabs">
        <button class="subtab-btn" [class.active]="subvista === 'recepcion'" (click)="subvista = 'recepcion'">
          📦 Recepción & Pesa
        </button>
        <button class="subtab-btn" [class.active]="subvista === 'informe'" (click)="abrirInformeDia()">
          📊 Informes del Día (Resumen / Detalle)
        </button>
      </div>

      <div *ngIf="mensaje" class="banner">{{ mensaje }}</div>

      <!-- ================================================================ -->
      <!-- VISTA 1: RECEPCIÓN & PESA                                        -->
      <!-- ================================================================ -->
      <div *ngIf="subvista === 'recepcion'">
        <!-- 1. CAPTURAR NUEVA ORDEN DE COMPRA -->
        <div class="card">
          <div class="card-head">
            <h3>1. Abrir Nueva Orden de Compra (Foto / PDF / Ctrl + V)</h3>
            <app-captura-inteligente
              textoCamara="Foto OC"
              textoArchivo="Subir OC (PDF/Img)"
              [aceptarPdf]="true"
              [cargando]="leyendoOc"
              (capturaLista)="onOcCapturada($event)"
            ></app-captura-inteligente>
          </div>

          <!-- Formulario de revisión antes de guardar la OC -->
          <div *ngIf="borradorOc" class="borrador-box">
            <div class="grid-4">
              <div>
                <label>Nro. OC</label>
                <input class="inp" [(ngModel)]="borradorOc.nroOc" />
              </div>
              <div>
                <label>Proveedor</label>
                <input class="inp" [(ngModel)]="borradorOc.proveedor" />
              </div>
              <div>
                <label>Fecha Emisión</label>
                <input class="inp" type="date" [(ngModel)]="borradorOc.fechaEmision" />
              </div>
              <div>
                <label>Fecha Entrega</label>
                <input class="inp" type="date" [(ngModel)]="borradorOc.fechaEntrega" />
              </div>
            </div>

            <table class="mini-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Producto</th>
                  <th>Kilos Solicitados</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let it of borradorOc.items; let i = index">
                  <td><input class="inp sm" [(ngModel)]="it.codigo" /></td>
                  <td><input class="inp" [(ngModel)]="it.nombre" /></td>
                  <td><input class="inp sm" type="number" step="0.01" [(ngModel)]="it.kilosSolicitados" /></td>
                  <td><button class="btn-x" (click)="borradorOc.items.splice(i, 1)">✕</button></td>
                </tr>
              </tbody>
            </table>

            <div class="borrador-actions">
              <button class="btn slate" (click)="agregarItemBorrador()">+ Agregar Producto</button>
              <div>
                <button class="btn slate" (click)="borradorOc = null">Cancelar</button>
                <button class="btn green" (click)="guardarOcAbierta()" [disabled]="guardandoOc">
                  {{ guardandoOc ? 'Guardando...' : '✅ Confirmar y Abrir OC' }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 2. ÓRDENES DE COMPRA ABIERTAS -->
        <div class="card">
          <h3>2. Órdenes Abiertas en Recepción ({{ ordenes.length }})</h3>

          <div *ngIf="ordenes.length === 0" class="empty">
            No hay Órdenes de Compra abiertas aún. Sube o fotografía una OC arriba para comenzar.
          </div>

          <div class="oc-tabs" *ngIf="ordenes.length > 0">
            <button
              *ngFor="let oc of ordenes"
              class="oc-pill"
              [class.active]="ocActiva?.nroOc === oc.nroOc"
              (click)="seleccionarOc(oc)"
            >
              <strong>OC {{ oc.nroOc }}</strong> · {{ oc.proveedor }}
            </button>
          </div>

          <!-- DETALLE DE LA OC SELECCIONADA -->
          <div *ngIf="ocActiva" class="oc-detalle">
            <!-- Barras de avance por producto -->
            <div class="avance-grid">
              <div
                *ngFor="let it of ocActiva.items"
                class="avance-card"
                [class.selected]="palletForm.nombreProducto === it.nombre"
                (click)="seleccionarProducto(it)"
              >
                <div class="av-top">
                  <strong>{{ it.nombre }}</strong>
                  <span class="badge-pallets">{{ it.palletsRecibidos || 0 }} pallets</span>
                </div>
                <div class="av-nums">
                  <span>Recibido: <strong>{{ (it.kilosRecibidos || 0) | number:'1.1-2' }} kg</strong></span>
                  <span>OC: <strong>{{ it.kilosSolicitados | number:'1.1-2' }} kg</strong></span>
                </div>
                <div class="progress-bg">
                  <div class="progress-fill" [style.width.%]="getPorcentaje(it)"></div>
                </div>
                <div class="av-dif" [class.neg]="getDiferencia(it) < 0">
                  Diferencia: {{ getDiferencia(it) | number:'1.1-2' }} kg
                </div>
              </div>
            </div>

            <!-- 3. FORMULARIO DE PESAJE PALLET A PALLET -->
            <div class="pesaje-box">
              <div class="pesaje-head">
                <h4>⚖️ Ingresar Pallet para: <span class="prod-sel">{{ palletForm.nombreProducto || 'Selecciona un producto arriba' }}</span></h4>
                <app-captura-inteligente
                  textoCamara="Foto Pesa"
                  textoArchivo="Imagen Pesa"
                  [aceptarPdf]="false"
                  [permitirPegar]="false"
                  [cargando]="leyendoPesa"
                  (capturaLista)="onPesaCapturada($event)"
                ></app-captura-inteligente>
              </div>

              <!-- Datos fijos del camión (se mantienen entre pallets) -->
              <div class="grid-5">
                <div>
                  <label>Nro. Factura / Guía</label>
                  <input class="inp" [(ngModel)]="palletForm.nroFacturaGuia" placeholder="Ej: 98322" />
                </div>
                <div>
                  <label>Marca / Envase</label>
                  <input class="inp" [(ngModel)]="palletForm.envase" placeholder="Ej: GUARANI" />
                </div>
                <div>
                  <label>Fecha Faena</label>
                  <input class="inp" type="date" [(ngModel)]="palletForm.fechaFaena" />
                </div>
                <div>
                  <label>Nacionalidad</label>
                  <input class="inp" [(ngModel)]="palletForm.nacionalidad" placeholder="CHILE / PARAGUAY" />
                </div>
                <div>
                  <label>Tara Caja (kg)</label>
                  <input class="inp" type="number" step="0.05" [(ngModel)]="palletForm.taraCaja" />
                </div>
              </div>

              <!-- Datos variables de este pallet -->
              <div class="grid-5 pallet-vars">
                <div>
                  <label>Nro. Folio</label>
                  <input class="inp bold" [(ngModel)]="palletForm.nroFolio" placeholder="Ej: 1192349" />
                </div>
                <div>
                  <label>Peso Bruto (kg)</label>
                  <input class="inp bold azul" type="number" step="0.1" [(ngModel)]="palletForm.pesoBruto" />
                </div>
                <div>
                  <label>Nro. Bultos / Cajas</label>
                  <input class="inp bold" type="number" min="0" [(ngModel)]="palletForm.nroBultos" />
                </div>
                <div>
                  <label>Tara Pallet (kg)</label>
                  <input class="inp bold" type="number" step="0.5" [(ngModel)]="palletForm.taraPalet" />
                </div>
                <div class="neto-box">
                  <span>PESO NETO</span>
                  <strong>{{ getPesoNetoCalculado() | number:'1.2-2' }} kg</strong>
                </div>
              </div>

              <div class="pesaje-footer">
                <button
                  class="btn green big"
                  (click)="registrarPallet()"
                  [disabled]="guardandoPallet || !palletForm.nombreProducto || palletForm.pesoBruto <= 0"
                >
                  {{ guardandoPallet ? 'Guardando...' : '💾 Guardar Pallet y Generar QR' }}
                </button>
              </div>
            </div>

            <!-- 4. PALLETS REGISTRADOS EN ESTA OC -->
            <div *ngIf="ocActiva.pallets.length > 0" class="pallets-list">
              <h4>📦 Pallets Registrados en OC {{ ocActiva.nroOc }} ({{ ocActiva.pallets.length }})</h4>
              <div class="table-wrap">
                <table class="mini-table">
                  <thead>
                    <tr>
                      <th>Lote QR</th>
                      <th>Folio</th>
                      <th>Producto</th>
                      <th>Bultos</th>
                      <th>Bruto</th>
                      <th>Neto</th>
                      <th>Etiqueta</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let p of ocActiva.pallets">
                      <td><strong>{{ p.loteId }}</strong></td>
                      <td>{{ p.nroFolio }}</td>
                      <td>{{ p.nombreProducto }}</td>
                      <td>{{ p.nroBultos }}</td>
                      <td>{{ p.pesoBruto }} kg</td>
                      <td><strong>{{ p.pesoNeto }} kg</strong></td>
                      <td>
                        <button class="btn slate sm-btn" (click)="verQr(p)">🏷️ Ver QR</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ================================================================ -->
      <!-- VISTA 2: INFORMES DEL DÍA (RESUMEN EN LÍNEA + DETALLE)           -->
      <!-- ================================================================ -->
      <div *ngIf="subvista === 'informe'" class="card">
        <div class="inf-toolbar">
          <div class="inf-fecha-group">
            <label>Fecha del Informe:</label>
            <input type="date" class="inp" [(ngModel)]="fechaInforme" (change)="cargarInformeDia()" />
            <button
              class="badge-estado"
              [class.cerrada]="estadoRecepcion === 'CERRADA RECEPCION'"
              (click)="alternarEstadoRecepcion()"
              title="Clic para cambiar entre Abierta y Cerrada"
            >
              {{ estadoRecepcion }}
            </button>
          </div>

          <div class="inf-actions">
            <button class="btn slate" (click)="cargarInformeDia()" [disabled]="cargandoInforme">
              {{ cargandoInforme ? 'Cargando...' : '↻ Actualizar' }}
            </button>
            <button class="btn green" (click)="descargarExcelDia()" [disabled]="informeDetalle.length === 0">
              📥 Descargar Excel
            </button>
            <button class="btn" (click)="enviarInformeCorreo()" [disabled]="enviandoCorreo || informeResumen.length === 0">
              {{ enviandoCorreo ? 'Enviando...' : '📧 Enviar por Correo' }}
            </button>
          </div>
        </div>

        <!-- RESUMEN IGUAL A LA IMAGEN -->
        <div class="inf-titulo-box">
          <h3>INFORME DE RECEPCION EN LINEA</h3>
          <div class="inf-fecha-banner">{{ formatearFechaLarga(fechaInforme) }}</div>
        </div>

        <div class="table-wrap">
          <table class="inf-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Nro. FACTURA</th>
                <th>PROVEEDOR</th>
                <th>PRODUCTO</th>
                <th class="right">KILOS</th>
                <th>MARCA</th>
                <th>HORA</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let r of informeResumen; let i = index">
                <td class="center">{{ i + 1 }}</td>
                <td>{{ r.nroFactura }}</td>
                <td>{{ r.proveedor }}</td>
                <td><strong>{{ r.producto }}</strong></td>
                <td class="right"><strong>{{ r.kilos | number:'1.2-2' }}</strong></td>
                <td>{{ r.marca }}</td>
                <td class="center">{{ r.hora }}</td>
              </tr>
              <tr *ngIf="informeResumen.length === 0">
                <td colspan="7" class="empty">No hay recepciones registradas para esta fecha.</td>
              </tr>
            </tbody>
            <tfoot *ngIf="informeResumen.length > 0">
              <tr class="fila-total-naranja">
                <td colspan="4"><strong>Suma total</strong></td>
                <td class="right"><strong>{{ informeTotalKilos | number:'1.2-2' }}</strong></td>
                <td colspan="2"></td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- DETALLE PALLET A PALLET -->
        <h4 style="margin: 22px 0 10px;">📋 Detalle de Pallets del Día ({{ informeDetalle.length }})</h4>
        <div class="table-wrap">
          <table class="mini-table">
            <thead>
              <tr>
                <th>Lote QR</th>
                <th>Folio</th>
                <th>O/C</th>
                <th>Factura/Guía</th>
                <th>Producto</th>
                <th>Proveedor</th>
                <th>Envase</th>
                <th>Faena</th>
                <th>Bultos</th>
                <th>Bruto</th>
                <th>T. Palet</th>
                <th>T. Caja</th>
                <th>Neto (kg)</th>
                <th>Responsable</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let d of informeDetalle">
                <td><strong>{{ d.loteId }}</strong></td>
                <td>{{ d.nroFolio }}</td>
                <td>{{ d.nroOc }}</td>
                <td>{{ d.nroFacturaGuia }}</td>
                <td>{{ d.nombreProducto }}</td>
                <td>{{ d.proveedor }}</td>
                <td>{{ d.envase }}</td>
                <td>{{ d.fechaFaena }}</td>
                <td>{{ d.nroBultos }}</td>
                <td>{{ d.pesoBruto }}</td>
                <td>{{ d.taraPalet }}</td>
                <td>{{ d.taraCaja }}</td>
                <td><strong>{{ d.pesoNeto | number:'1.2-2' }}</strong></td>
                <td>{{ d.responsable }}</td>
              </tr>
              <tr *ngIf="informeDetalle.length === 0">
                <td colspan="14" class="empty">Sin pallets registrados para esta fecha.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- MODAL ETIQUETA QR IMPRIMIBLE -->
      <div *ngIf="palletQrActivo" class="modal-backdrop" (click)="palletQrActivo = null">
        <div class="qr-modal" (click)="$event.stopPropagation()">
          <div id="etiqueta-imprimible" class="etiqueta-card">
            <div class="etq-header">PRODEA S.A. · TRAZABILIDAD MP</div>
            <div class="etq-lote">{{ palletQrActivo.loteId }}</div>
            <img [src]="getQrUrl(palletQrActivo)" alt="Código QR Lote" class="qr-img" />
            <div class="etq-prod">{{ palletQrActivo.nombreProducto }}</div>
            <div class="etq-grid">
              <div><strong>OC:</strong> {{ palletQrActivo.nroOc }}</div>
              <div><strong>Folio:</strong> {{ palletQrActivo.nroFolio || '-' }}</div>
              <div><strong>Bultos:</strong> {{ palletQrActivo.nroBultos }}</div>
              <div><strong>Faena:</strong> {{ palletQrActivo.fechaFaena || '-' }}</div>
            </div>
            <div class="etq-neto">PESO NETO: {{ palletQrActivo.pesoNeto | number:'1.2-2' }} kg</div>
          </div>

          <div class="modal-actions">
            <button class="btn green" (click)="imprimirEtiqueta()">🖨️ Imprimir Etiqueta</button>
            <button class="btn slate" (click)="palletQrActivo = null">Cerrar</button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .roc-wrap { max-width: 1200px; margin: 0 auto; font-family: system-ui, sans-serif; }
    .roc-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
    .roc-header h2 { margin: 0; font-size: 20px; color: #0f172a; }
    .sub { margin: 4px 0 0; font-size: 13px; color: #64748b; }
    .subtabs { display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
    .subtab-btn { background: #e2e8f0; border: none; padding: 9px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; color: #334155; font-size: 13.5px; }
    .subtab-btn.active { background: #0f172a; color: #fff; }
    .banner { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; padding: 10px 14px; border-radius: 8px; font-weight: 600; margin-bottom: 14px; font-size: 13.5px; }
    .card { background: #fff; border-radius: 10px; padding: 18px; box-shadow: 0 1px 4px rgba(0,0,0,0.08); margin-bottom: 16px; }
    .card h3 { margin: 0 0 12px; font-size: 15.5px; color: #0f172a; }
    .card-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .btn { border: none; padding: 8px 14px; border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 13px; color: #fff; background: #2563eb; }
    .btn.green { background: #16a34a; }
    .btn.slate { background: #e2e8f0; color: #0f172a; }
    .btn.big { padding: 11px 20px; font-size: 14px; }
    .btn.sm-btn { padding: 4px 9px; font-size: 12px; }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .inp { width: 100%; box-sizing: border-box; padding: 7px 9px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; }
    .inp.bold { font-weight: 700; font-size: 14px; }
    .inp.azul { background: #eff6ff; border-color: #3b82f6; color: #1d4ed8; }
    label { display: block; font-size: 11.5px; font-weight: 700; color: #475569; margin-bottom: 3px; }

    .borrador-box { margin-top: 14px; padding-top: 14px; border-top: 1px solid #e2e8f0; }
    .grid-4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-bottom: 12px; }
    .grid-5 { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 12px; }
    .borrador-actions { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: 12px; flex-wrap: wrap; }
    .borrador-actions > div { display: flex; gap: 8px; }

    .oc-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
    .oc-pill { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 8px 12px; border-radius: 8px; cursor: pointer; font-size: 13px; color: #334155; }
    .oc-pill.active { background: #0f172a; color: #fff; border-color: #0f172a; }

    .avance-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .avance-card { border: 2px solid #e2e8f0; border-radius: 10px; padding: 12px; cursor: pointer; transition: border-color 0.15s; }
    .avance-card.selected { border-color: #2563eb; background: #f8fafc; }
    .av-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 6px; font-size: 13.5px; }
    .badge-pallets { background: #e0f2fe; color: #0369a1; font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 999px; white-space: nowrap; }
    .av-nums { display: flex; justify-content: space-between; font-size: 12.5px; color: #475569; margin-bottom: 6px; }
    .progress-bg { height: 8px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin-bottom: 6px; }
    .progress-fill { height: 100%; background: #16a34a; transition: width 0.3s; }
    .av-dif { font-size: 12px; font-weight: 700; color: #0f172a; }
    .av-dif.neg { color: #dc2626; }

    .pesaje-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; margin-bottom: 16px; }
    .pesaje-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
    .pesaje-head h4 { margin: 0; font-size: 14.5px; }
    .prod-sel { color: #2563eb; }
    .pallet-vars { background: #fff; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0; }
    .neto-box { background: #dcfce7; border: 1px solid #86efac; border-radius: 6px; padding: 6px 10px; display: flex; flex-direction: column; justify-content: center; align-items: center; }
    .neto-box span { font-size: 10.5px; font-weight: 800; color: #166534; }
    .neto-box strong { font-size: 18px; color: #14532d; }
    .pesaje-footer { display: flex; justify-content: flex-end; }

    .inf-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
    .inf-fecha-group { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .inf-fecha-group .inp { width: auto; }
    .inf-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .badge-estado { background: #22c55e; color: #052e16; border: none; padding: 7px 14px; border-radius: 6px; font-weight: 900; font-size: 12.5px; cursor: pointer; }
    .badge-estado.cerrada { background: #ef4444; color: #fff; }
    .inf-titulo-box { margin-bottom: 10px; }
    .inf-titulo-box h3 { margin: 0 0 6px; font-size: 18px; color: #0f172a; }
    .inf-fecha-banner { display: inline-block; background: #dbeafe; padding: 5px 14px; font-weight: 800; font-size: 15px; border-radius: 4px; color: #0f172a; }
    .inf-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .inf-table th { background: #0f3a60; color: #fff; padding: 8px 10px; border: 1px solid #0f172a; text-align: left; }
    .inf-table td { border: 1px solid #94a3b8; padding: 7px 10px; }
    .inf-table .right { text-align: right; }
    .inf-table .center { text-align: center; }
    .fila-total-naranja td:first-child { background: #f97316; color: #000; }
    .fila-total-naranja td { background: #fff7ed; font-size: 14.5px; border-top: 2px solid #0f172a; }

    .table-wrap { overflow-x: auto; }
    .mini-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .mini-table th, .mini-table td { border: 1px solid #e2e8f0; padding: 7px 9px; text-align: left; }
    .mini-table th { background: #f8fafc; font-weight: 700; }
    .btn-x { background: transparent; border: none; color: #dc2626; font-weight: 800; cursor: pointer; }
    .empty { text-align: center; padding: 20px; color: #64748b; font-size: 13.5px; }

    .modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.65); display: flex; align-items: center; justify-content: center; z-index: 2000; padding: 16px; }
    .qr-modal { background: #fff; border-radius: 12px; padding: 20px; max-width: 360px; width: 100%; text-align: center; }
    .etiqueta-card { border: 2px solid #0f172a; border-radius: 8px; padding: 14px; margin-bottom: 14px; }
    .etq-header { font-size: 11px; font-weight: 800; letter-spacing: 0.5px; color: #475569; }
    .etq-lote { font-size: 20px; font-weight: 900; color: #0f172a; margin: 4px 0; }
    .qr-img { width: 170px; height: 170px; margin: 6px auto; display: block; }
    .etq-prod { font-size: 14px; font-weight: 800; color: #1e3a8a; margin-bottom: 8px; }
    .etq-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; font-size: 12px; text-align: left; margin-bottom: 8px; }
    .etq-neto { background: #0f172a; color: #fff; font-weight: 800; font-size: 15px; padding: 6px; border-radius: 5px; }
    .modal-actions { display: flex; justify-content: center; gap: 10px; }
  `]
})
export class RecepcionOcComponent implements OnInit {
  subvista: 'recepcion' | 'informe' = 'recepcion';
  ordenes: OrdenCompraAbierta[] = [];
  ocActiva: OrdenCompraAbierta | null = null;
  borradorOc: { nroOc: string; proveedor: string; fechaEmision: string; fechaEntrega: string; items: ItemOc[] } | null = null;
  palletQrActivo: PalletRegistrado | null = null;

  mensaje = '';
  cargandoLista = false;
  leyendoOc = false;
  guardandoOc = false;
  leyendoPesa = false;
  guardandoPallet = false;

  // Estado Informes del Día
  fechaInforme = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
  estadoRecepcion: 'ABIERTA RECEPCION' | 'CERRADA RECEPCION' = 'ABIERTA RECEPCION';
  cargandoInforme = false;
  enviandoCorreo = false;
  informeResumen: any[] = [];
  informeDetalle: any[] = [];
  informeTotalKilos = 0;

  palletForm = {
    nombreProducto: '',
    nroFacturaGuia: '',
    envase: '',
    fechaFaena: '',
    nacionalidad: 'CHILE',
    taraCaja: 0.75,
    nroFolio: '',
    pesoBruto: 0,
    nroBultos: 0,
    taraPalet: 20
  };

  constructor(
    private http: HttpClient,
    private auth: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.cargarOrdenesAbiertas();
  }

  cargarOrdenesAbiertas(mantenerOc?: string): void {
    this.cargandoLista = true;
    this.http.get<{ ok: boolean; ordenes: OrdenCompraAbierta[] }>('/api/recepcion-oc/abiertas').subscribe({
      next: (res) => {
        if (res.ok) {
          this.ordenes = res.ordenes || [];
          const target = mantenerOc || this.ocActiva?.nroOc;
          const encontrada = this.ordenes.find((o) => o.nroOc === target) || this.ordenes[0] || null;
          if (encontrada) this.seleccionarOc(encontrada);
        }
        this.cargandoLista = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargandoLista = false;
        this.cdr.detectChanges();
      }
    });
  }

  onOcCapturada(archivo: ArchivoCapturado): void {
    this.leyendoOc = true;
    this.mensaje = '🤖 Leyendo Orden de Compra con Gemini...';
    this.cdr.detectChanges();

    this.http.post<{ ok: boolean; oc?: any; error?: string }>('/api/recepcion-oc/leer-oc', {
      archivoBase64: archivo.base64,
      mimeType: archivo.mimeType
    }).subscribe({
      next: (res) => {
        if (res.ok && res.oc) {
          this.borradorOc = {
            nroOc: res.oc.nroOc || '',
            proveedor: res.oc.proveedor || '',
            fechaEmision: res.oc.fechaEmision || '',
            fechaEntrega: res.oc.fechaEntrega || '',
            items: Array.isArray(res.oc.items) ? res.oc.items : []
          };
          this.mensaje = `✅ OC ${this.borradorOc.nroOc} leída. Revisa los kilos y presiona "Confirmar y Abrir OC".`;
        } else {
          this.mensaje = `⚠️ No se pudo leer la OC: ${res.error}`;
        }
        this.leyendoOc = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.mensaje = '❌ Error de conexión al leer la OC.';
        this.leyendoOc = false;
        this.cdr.detectChanges();
      }
    });
  }

  agregarItemBorrador(): void {
    if (!this.borradorOc) return;
    this.borradorOc.items.push({ codigo: '', nombre: '', kilosSolicitados: 0 });
  }

  guardarOcAbierta(): void {
    if (!this.borradorOc) return;
    this.guardandoOc = true;
    const nroOc = this.borradorOc.nroOc;

    this.http.post<{ ok: boolean; error?: string }>('/api/recepcion-oc/crear', this.borradorOc).subscribe({
      next: (res) => {
        if (res.ok) {
          this.mensaje = `✅ OC ${nroOc} abierta y lista para recibir pallets.`;
          this.borradorOc = null;
          this.cargarOrdenesAbiertas(nroOc);
        } else {
          this.mensaje = `⚠️ Error al guardar OC: ${res.error}`;
        }
        this.guardandoOc = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.mensaje = '❌ Error al guardar la OC en Neon.';
        this.guardandoOc = false;
        this.cdr.detectChanges();
      }
    });
  }

  seleccionarOc(oc: OrdenCompraAbierta): void {
    this.ocActiva = oc;
    if (oc.items.length > 0 && !oc.items.some((i) => i.nombre === this.palletForm.nombreProducto)) {
      this.palletForm.nombreProducto = oc.items[0].nombre;
    }
  }

  seleccionarProducto(it: ItemOc): void {
    this.palletForm.nombreProducto = it.nombre;
  }

  onPesaCapturada(archivo: ArchivoCapturado): void {
    this.leyendoPesa = true;
    this.mensaje = '⚖️ Leyendo visor de la pesa con Gemini...';
    this.cdr.detectChanges();

    this.http.post<{ ok: boolean; pesoBruto?: number; error?: string }>('/api/recepcion-oc/leer-pesa', {
      archivoBase64: archivo.base64,
      mimeType: archivo.mimeType
    }).subscribe({
      next: (res) => {
        if (res.ok && res.pesoBruto) {
          this.palletForm.pesoBruto = res.pesoBruto;
          this.mensaje = `✅ Peso leído de la pesa: ${res.pesoBruto} kg.`;
        } else {
          this.mensaje = '⚠️ No se logró leer un peso claro. Intenta otra foto o ingrésalo manual.';
        }
        this.leyendoPesa = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.mensaje = '❌ Error al procesar la foto de la pesa.';
        this.leyendoPesa = false;
        this.cdr.detectChanges();
      }
    });
  }

  getPesoNetoCalculado(): number {
    const bruto = Number(this.palletForm.pesoBruto) || 0;
    const tPalet = Number(this.palletForm.taraPalet) || 0;
    const bultos = Number(this.palletForm.nroBultos) || 0;
    const tCaja = Number(this.palletForm.taraCaja) || 0;
    return Math.max(0, bruto - tPalet - bultos * tCaja);
  }

  getPorcentaje(it: ItemOc): number {
    if (!it.kilosSolicitados) return 0;
    return Math.min(100, ((it.kilosRecibidos || 0) / it.kilosSolicitados) * 100);
  }

  getDiferencia(it: ItemOc): number {
    return (it.kilosRecibidos || 0) - (it.kilosSolicitados || 0);
  }

  registrarPallet(): void {
    if (!this.ocActiva) return;
    this.guardandoPallet = true;

    const payload = {
      nroOc: this.ocActiva.nroOc,
      proveedor: this.ocActiva.proveedor,
      responsable: this.auth.usuario()?.nombre || 'Operador',
      ...this.palletForm
    };

    this.http.post<{ ok: boolean; pallet?: PalletRegistrado; error?: string }>(
      '/api/recepcion-oc/registrar-pallet',
      payload
    ).subscribe({
      next: (res) => {
        if (res.ok && res.pallet) {
          this.mensaje = `✅ Pallet registrado con código único ${res.pallet.loteId} (${res.pallet.pesoNeto} kg netos).`;
          this.palletQrActivo = res.pallet;
          this.palletForm.pesoBruto = 0;
          this.palletForm.nroFolio = '';
          this.cargarOrdenesAbiertas(this.ocActiva?.nroOc);
        } else {
          this.mensaje = `⚠️ Error al registrar pallet: ${res.error}`;
        }
        this.guardandoPallet = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.mensaje = '❌ Error de conexión al guardar el pallet.';
        this.guardandoPallet = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ==================== INFORMES DEL DÍA ====================
  abrirInformeDia(): void {
    this.subvista = 'informe';
    this.cargarInformeDia();
  }

  alternarEstadoRecepcion(): void {
    this.estadoRecepcion =
      this.estadoRecepcion === 'ABIERTA RECEPCION' ? 'CERRADA RECEPCION' : 'ABIERTA RECEPCION';
  }

  cargarInformeDia(): void {
    this.cargandoInforme = true;
    this.http.get<any>(`/api/recepcion-oc/informe-dia?fecha=${this.fechaInforme}`).subscribe({
      next: (res) => {
        if (res.ok) {
          this.informeResumen = res.resumen || [];
          this.informeDetalle = res.detalle || [];
          this.informeTotalKilos = res.totalKilos || 0;
        }
        this.cargandoInforme = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargandoInforme = false;
        this.cdr.detectChanges();
      }
    });
  }

  formatearFechaLarga(fechaIso: string): string {
    if (!fechaIso) return '';
    const [y, m, d] = fechaIso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const diaSemana = dt.toLocaleDateString('es-CL', { weekday: 'long' });
    return `${diaSemana} ${d}/ ${m} /${y}`;
  }

  generarHtmlInforme(): string {
    const filas = this.informeResumen.map((r, i) => `
      <tr>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${i + 1}</td>
        <td style="border:1px solid #333;padding:6px;">${r.nroFactura}</td>
        <td style="border:1px solid #333;padding:6px;">${r.proveedor}</td>
        <td style="border:1px solid #333;padding:6px;"><b>${r.producto}</b></td>
        <td style="border:1px solid #333;padding:6px;text-align:right;"><b>${Number(r.kilos).toFixed(2)}</b></td>
        <td style="border:1px solid #333;padding:6px;">${r.marca}</td>
        <td style="border:1px solid #333;padding:6px;text-align:center;">${r.hora}</td>
      </tr>`).join('');

    const badgeBg = this.estadoRecepcion === 'ABIERTA RECEPCION' ? '#22c55e' : '#ef4444';
    return `
      <div style="font-family:Arial,sans-serif;">
        <h2>INFORME DE RECEPCION EN LINEA <span style="background:${badgeBg};padding:4px 10px;font-size:13px;">${this.estadoRecepcion}</span></h2>
        <p style="background:#dbeafe;display:inline-block;padding:4px 10px;font-weight:bold;">${this.formatearFechaLarga(this.fechaInforme)}</p>
        <table style="border-collapse:collapse;width:100%;font-size:13px;">
          <thead>
            <tr style="background:#0f3a60;color:#fff;">
              <th style="border:1px solid #333;padding:6px;">#</th>
              <th style="border:1px solid #333;padding:6px;">Nro. FACTURA</th>
              <th style="border:1px solid #333;padding:6px;">PROVEEDOR</th>
              <th style="border:1px solid #333;padding:6px;">PRODUCTO</th>
              <th style="border:1px solid #333;padding:6px;">KILOS</th>
              <th style="border:1px solid #333;padding:6px;">MARCA</th>
              <th style="border:1px solid #333;padding:6px;">HORA</th>
            </tr>
          </thead>
          <tbody>${filas}</tbody>
          <tfoot>
            <tr>
              <td colspan="4" style="border:1px solid #333;padding:6px;background:#f97316;font-weight:bold;">Suma total</td>
              <td style="border:1px solid #333;padding:6px;text-align:right;font-weight:bold;">${this.informeTotalKilos.toFixed(2)}</td>
              <td colspan="2" style="border:1px solid #333;padding:6px;"></td>
            </tr>
          </tfoot>
        </table>
      </div>`;
  }

  descargarExcelDia(): void {
    const detalleFilas = this.informeDetalle.map((d) => `
      <tr>
        <td>${d.loteId}</td><td>${d.nroFolio}</td><td>${d.nroOc}</td><td>${d.nroFacturaGuia}</td>
        <td>${d.nombreProducto}</td><td>${d.proveedor}</td><td>${d.envase}</td><td>${d.fechaFaena}</td>
        <td>${d.nroBultos}</td><td>${d.pesoBruto}</td><td>${d.taraPalet}</td><td>${d.taraCaja}</td>
        <td>${d.pesoNeto}</td><td>${d.responsable}</td>
      </tr>`).join('');

    const htmlExcel = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
        <head><meta charset="UTF-8"></head>
        <body>
          ${this.generarHtmlInforme()}
          <br/><br/>
          <h3>DETALLE DE PALLETS DEL DIA</h3>
          <table border="1">
            <tr>
              <th>LOTE_QR</th><th>NRO FOLIO</th><th>O/C</th><th>FACTURA/GUIA</th><th>PRODUCTO</th>
              <th>PROVEEDOR</th><th>ENVASE</th><th>FAENA</th><th>BULTOS</th><th>BRUTO</th>
              <th>TARA PALET</th><th>TARA CAJA</th><th>PESO NETO</th><th>RESPONSABLE</th>
            </tr>
            ${detalleFilas}
          </table>
        </body>
      </html>`;

    const blob = new Blob([htmlExcel], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Informe_Recepcion_${this.fechaInforme}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  }

  enviarInformeCorreo(): void {
    if (!confirm('¿Enviar el Informe de Recepción en Línea a la lista interna?')) return;

    this.enviandoCorreo = true;
    this.http.post<any>('/api/recepcion-oc/enviar-informe-dia', {
      fecha: this.fechaInforme,
      fechaTexto: this.formatearFechaLarga(this.fechaInforme),
      htmlBody: this.generarHtmlInforme()
    }).subscribe({
      next: (res) => {
        this.mensaje = res.ok
          ? `📧 Informe enviado correctamente a la lista interna (${res.enviadoA}).`
          : `⚠️ Error al enviar correo: ${res.error}`;
        this.enviandoCorreo = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.mensaje = '❌ Error de conexión al enviar el correo.';
        this.enviandoCorreo = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ==================== ETIQUETA QR ====================
  verQr(p: PalletRegistrado): void {
    this.palletQrActivo = p;
  }

  getQrUrl(p: PalletRegistrado): string {
    const texto = `LOTE:${p.loteId}|OC:${p.nroOc}|FOLIO:${p.nroFolio}|PROD:${p.nombreProducto}|NETO:${p.pesoNeto}KG`;
    return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(texto)}`;
  }

  imprimirEtiqueta(): void {
    const contenido = document.getElementById('etiqueta-imprimible')?.innerHTML;
    if (!contenido) return;
    const win = window.open('', '_blank', 'width=400,height=550');
    if (!win) return;
    win.document.write(`
      <html>
        <head>
          <title>Etiqueta QR</title>
          <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 10px; }
            .etq-header { font-size: 11px; font-weight: bold; }
            .etq-lote { font-size: 20px; font-weight: 900; margin: 4px 0; }
            .qr-img { width: 170px; height: 170px; margin: 6px auto; display: block; }
            .etq-prod { font-size: 14px; font-weight: bold; margin-bottom: 8px; }
            .etq-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; font-size: 12px; text-align: left; margin-bottom: 8px; }
            .etq-neto { background: #000; color: #fff; font-weight: bold; font-size: 15px; padding: 6px; }
          </style>
        </head>
        <body onload="window.print(); window.close();">${contenido}</body>
      </html>
    `);
    win.document.close();
  }
}
