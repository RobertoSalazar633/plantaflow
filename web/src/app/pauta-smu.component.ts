import { Component, OnInit, NgZone, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { PautaSmuService, PautaItem } from './pauta-smu.service';
import { AuthService } from './auth.service';
import { CapturaInteligenteComponent, ArchivoCapturado } from './captura-inteligente.component';

@Component({
  selector: 'app-pauta-smu',
  standalone: true,
  imports: [CommonModule, FormsModule, CapturaInteligenteComponent],
  template: `
    <div class="pauta-container">
      <!-- Encabezado superior -->
      <div class="header-top">
        <div class="logo-smu">SMU</div>
        <div class="fechas-box">
          <div class="fecha-despacho">
            Fecha Despacho:
            <input type="text" [(ngModel)]="fechaDespacho" class="input-titulo" />
          </div>
          <div class="fecha-prod">Producción: {{ fechaProduccion }}</div>
        </div>
      </div>

      <div class="timestamp">{{ ultimaActualizacion }}</div>
      <h2 class="titulo-pauta">Pauta de Produccion POLLO CERDO SMU</h2>

      <!-- Banner rosado -->
      <div class="banner-etiquetado">
        FECHA ETIQUETADO ENVASADO:
        <input type="text" [(ngModel)]="fechaEtiquetado" class="input-banner" />
      </div>

      <!-- Barra de Orden de Compra + Acciones -->
      <div class="oc-row">
        <div class="oc-input-group">
          <label><strong>ORDEN DE COMPRA:</strong></label>
          <input type="text" [(ngModel)]="ordenCompra" placeholder="Ej: 7000592741" class="input-oc" />
        </div>

        <div class="oc-actions">
          <app-captura-inteligente
            textoCamara="Foto NV"
            textoArchivo="NV (PDF/Img)"
            [aceptarPdf]="true"
            [cargando]="importandoNv"
            (capturaLista)="onNvCapturada($event)"
          ></app-captura-inteligente>

          <button (click)="iniciarDictado()" class="btn-voz" [class.escuchando]="escuchando">
            {{ escuchando ? '🔴 Escuchando...' : '🎤 Dictar Producción' }}
          </button>

          <button (click)="cargarPauta()" class="btn-recargar" [disabled]="cargando">
            {{ cargando ? 'Cargando...' : '↻ Recargar' }}
          </button>

          <button (click)="guardarPauta()" class="btn-guardar" [disabled]="guardando">
            {{ guardando ? 'Guardando...' : '💾 Guardar en Sheets' }}
          </button>

          <button (click)="enviarCierreTurno()" class="btn-correo" [disabled]="enviandoCorreo">
            {{ enviandoCorreo ? 'Enviando...' : '📧 Cerrar Turno y Enviar' }}
          </button>
        </div>
      </div>

      <!-- Feedback del dictado por voz / NV / guardado / correo -->
      <div *ngIf="mensajeVoz" class="voz-feedback">
        {{ mensajeVoz }}
      </div>

      <!-- VISTA ESCRITORIO: Tabla clásica -->
      <div class="desktop-table-wrap">
        <table class="pauta-table">
          <thead>
            <tr>
              <th rowspan="2">ID</th>
              <th rowspan="2">CODIGO</th>
              <th rowspan="2">BANDEJAS</th>
              <th rowspan="2" class="col-producto">PRODUCTO</th>
              <th colspan="3">PAUTA</th>
              <th rowspan="2">✔</th>
              <th rowspan="2">RENTAPACK<br />PRODUCIDOS</th>
              <th rowspan="2">RENTAPACK<br />FALTAN</th>
            </tr>
            <tr>
              <th>Pedido<br />Normal</th>
              <th class="th-adicional">Adicional</th>
              <th>TOTAL</th>
            </tr>
            <tr class="sub-header">
              <td colspan="7" class="bistec-title">BISTEC SMU</td>
              <td colspan="3" class="producido-title">PRODUCIDO</td>
            </tr>
          </thead>

          <tbody>
            <tr
              *ngFor="let item of items"
              [ngClass]="{
                'row-pollo': item.especie === 'POLLO',
                'row-cerdo': item.especie === 'CERDO'
              }"
            >
              <td class="center">{{ item.id }}</td>
              <td class="center bold">{{ item.codigo }}</td>
              <td class="center bandejas">{{ getBandejas(item) }}</td>
              <td class="producto-text">{{ item.producto }}</td>

              <td class="center">
                <input type="number" min="0" [(ngModel)]="item.pedidoNormal" class="num-input" />
              </td>
              <td class="center">
                <input type="number" min="0" [(ngModel)]="item.adicional" class="num-input" />
              </td>

              <td class="center bold">{{ getTotal(item) }}</td>

              <td class="center">
                <input type="checkbox" [(ngModel)]="item.completado" class="check-box" />
              </td>

              <td class="center">
                <div class="input-r-wrap">
                  <input type="number" min="0" [(ngModel)]="item.producido" class="num-input prod-input" />
                  <span>R</span>
                </div>
              </td>

              <td
                class="center bold"
                [ngClass]="{ 'sobreproduccion': getFaltan(item) < 0, 'cumplido': getFaltan(item) === 0 }"
              >
                {{ getFaltan(item) }} R
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- VISTA CELULAR: Tarjetas táctiles -->
      <div class="mobile-cards">
        <div
          *ngFor="let item of items"
          class="m-card"
          [ngClass]="{
            'row-pollo': item.especie === 'POLLO',
            'row-cerdo': item.especie === 'CERDO'
          }"
        >
          <div class="m-card-top">
            <div>
              <span class="m-badge-cod">{{ item.codigo }}</span>
              <span class="m-bandejas">{{ getBandejas(item) }} band.</span>
            </div>
            <label class="m-check-label">
              <input type="checkbox" [(ngModel)]="item.completado" class="check-box" />
              <span>Listo</span>
            </label>
          </div>

          <div class="m-producto">{{ item.producto }}</div>

          <div class="m-pauta-grid">
            <div class="m-field">
              <span>Normal</span>
              <input type="number" min="0" [(ngModel)]="item.pedidoNormal" class="m-num-sm" />
            </div>
            <div class="m-field">
              <span>Adic.</span>
              <input type="number" min="0" [(ngModel)]="item.adicional" class="m-num-sm" />
            </div>
            <div class="m-field">
              <span>Total</span>
              <strong>{{ getTotal(item) }} R</strong>
            </div>
          </div>

          <div class="m-prod-bar">
            <div class="m-stepper">
              <button type="button" class="m-step-btn" (click)="ajustarProducido(item, -1)">−</button>
              <input type="number" min="0" [(ngModel)]="item.producido" class="m-prod-input" />
              <button type="button" class="m-step-btn plus" (click)="ajustarProducido(item, 1)">+</button>
            </div>

            <div
              class="m-faltan"
              [ngClass]="{ 'sobreproduccion': getFaltan(item) < 0, 'cumplido': getFaltan(item) === 0 }"
            >
              Faltan: {{ getFaltan(item) }} R
            </div>
          </div>
        </div>
      </div>

      <!-- Pie: Notas y Kilos Totales -->
      <div class="footer-grid">
        <div class="notas-box">
          <input type="text" [(ngModel)]="notaAdicional" class="nota-amarilla" />
          <input type="text" [(ngModel)]="notaPaletizacion" class="nota-amarilla" />
        </div>

        <div class="kilos-box">
          <div class="kilo-row">
            <span>KILOS TOTAL POLLO:</span>
            <strong>{{ getKilosPorEspecie('POLLO') | number: '1.1-1' }} kg</strong>
          </div>
          <div class="kilo-row">
            <span>KILOS TOTALES CERDO:</span>
            <strong>{{ getKilosPorEspecie('CERDO') | number: '1.1-1' }} kg</strong>
          </div>
          <div class="kilo-row total-general">
            <span>TOTAL GENERAL:</span>
            <strong>{{ getKilosTotales() | number: '1.1-1' }} kg</strong>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .pauta-container {
      font-family: 'Calibri', 'Segoe UI', sans-serif;
      background: #fff;
      padding: 20px 20px 30px;
      border-radius: 8px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08);
      max-width: 1100px;
      margin: 0 auto;
    }
    .header-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .logo-smu { font-size: 42px; font-weight: 900; color: #d92323; letter-spacing: -1px; }
    .fechas-box { text-align: right; }
    .fecha-despacho { font-size: 18px; font-weight: 700; }
    .fecha-prod { font-size: 14px; color: #333; margin-top: 2px; }
    .input-titulo {
      font-size: 18px; font-weight: 700; border: 1px dashed #ccc;
      width: 240px; text-align: right; padding: 2px 6px;
    }
    .timestamp { color: #c00; font-weight: 700; font-size: 13px; margin-top: 6px; }
    .titulo-pauta { text-align: center; margin: 6px 0 10px; font-size: 22px; }
    .banner-etiquetado {
      background: #e6a8a8; text-align: center; font-size: 20px;
      font-weight: 800; padding: 8px; margin-bottom: 12px;
    }
    .input-banner {
      background: transparent; border: none; border-bottom: 1px solid #333;
      font-size: 20px; font-weight: 800; width: 90px; text-align: center;
    }
    .oc-row {
      margin-bottom: 10px; display: flex; align-items: center;
      justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }
    .oc-input-group { display: flex; align-items: center; gap: 8px; }
    .oc-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .input-oc { padding: 6px 8px; border: 1px solid #aaa; border-radius: 4px; width: 200px; }

    .btn-voz {
      background: #2563eb; color: #fff; border: none; padding: 8px 14px;
      border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 13px;
    }
    .btn-voz:hover { background: #1d4ed8; }
    .btn-voz.escuchando { background: #dc2626; animation: pulso 1.2s infinite; }
    @keyframes pulso { 0%, 100% { opacity: 1; } 50% { opacity: 0.6; } }

    .btn-recargar {
      background: #e2e8f0; color: #0f172a; border: none; padding: 8px 14px;
      border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 13px;
    }
    .btn-recargar:hover { background: #cbd5e1; }

    .btn-guardar {
      background: #198754; color: #fff; border: none; padding: 8px 16px;
      border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 13px;
    }
    .btn-guardar:hover { background: #157347; }

    .btn-correo {
      background: #7c3aed; color: #fff; border: none; padding: 8px 14px;
      border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 13px;
    }
    .btn-correo:hover { background: #6d28d9; }

    .btn-guardar:disabled, .btn-recargar:disabled, .btn-correo:disabled {
      opacity: 0.6; cursor: not-allowed;
    }

    .voz-feedback {
      background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a;
      padding: 8px 12px; border-radius: 6px; font-size: 13.5px;
      font-weight: 600; margin-bottom: 12px;
    }

    .pauta-table { width: 100%; border-collapse: collapse; font-size: 14px; }
    .pauta-table th, .pauta-table td { border: 1px solid #333; padding: 6px 8px; }
    .pauta-table th { background: #f4f4f4; font-weight: 700; }
    .th-adicional { background: #c9c2f5 !important; color: #1a1a66; }
    .sub-header td { border-top: 3px solid #000; background: #fff; }
    .bistec-title { color: #b80000; font-size: 18px; font-weight: 800; }
    .producido-title { text-align: center; font-weight: 700; }
    .row-pollo { background: #ffff99; }
    .row-cerdo { background: #ffffff; }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .bandejas { color: #c00; font-weight: 700; font-size: 16px; }
    .producto-text { color: #002060; font-weight: 600; }
    .num-input {
      width: 55px; text-align: center; font-weight: 700; font-size: 15px;
      padding: 3px; border: 1px solid #bbb; border-radius: 4px;
      background: rgba(255, 255, 255, 0.85);
    }
    .input-r-wrap { display: flex; align-items: center; justify-content: center; gap: 4px; }
    .prod-input { width: 48px; }
    .check-box { width: 20px; height: 20px; cursor: pointer; }
    .sobreproduccion { background: #f8d7da; color: #a71d2a; }
    .cumplido { background: #d4edda; color: #155724; }
    .footer-grid { display: flex; justify-content: space-between; margin-top: 16px; gap: 20px; flex-wrap: wrap; }
    .notas-box { display: flex; flex-direction: column; gap: 8px; flex: 1; min-width: 240px; }
    .nota-amarilla {
      background: #ffff00; border: 1px solid #d4d400; font-weight: 700;
      padding: 6px 10px; font-size: 14px; width: 100%; box-sizing: border-box;
    }
    .kilos-box {
      min-width: 260px; border: 1px solid #ccc; border-radius: 6px;
      padding: 10px 14px; background: #fafafa;
    }
    .kilo-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 14px; }
    .total-general { border-top: 2px solid #333; margin-top: 6px; padding-top: 6px; font-size: 16px; }

    .mobile-cards { display: none; }

    @media (max-width: 768px) {
      .pauta-container { padding: 12px 10px 24px; }
      .logo-smu { font-size: 30px; }
      .fechas-box { text-align: left; width: 100%; }
      .input-titulo { width: 100%; text-align: left; font-size: 15px; box-sizing: border-box; margin-top: 4px; }
      .titulo-pauta { font-size: 17px; }
      .banner-etiquetado { font-size: 14px; padding: 6px; }
      .input-banner { font-size: 15px; width: 70px; }

      .oc-row { flex-direction: column; align-items: stretch; }
      .oc-input-group { flex-direction: column; align-items: stretch; gap: 4px; }
      .input-oc { width: 100%; box-sizing: border-box; }
      .oc-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .oc-actions app-captura-inteligente, .btn-voz, .btn-correo { grid-column: 1 / -1; }
      .btn-voz, .btn-correo { padding: 12px; font-size: 15px; }
      .btn-recargar, .btn-guardar { padding: 11px 8px; font-size: 13.5px; }

      .desktop-table-wrap { display: none; }
      .mobile-cards { display: flex; flex-direction: column; gap: 12px; }

      .m-card {
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        padding: 12px;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
      }
      .m-card-top {
        display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;
      }
      .m-badge-cod {
        background: #0f172a; color: #fff; font-weight: 800; font-size: 13px;
        padding: 3px 8px; border-radius: 6px; margin-right: 8px;
      }
      .m-bandejas { color: #c00; font-weight: 700; font-size: 14px; }
      .m-check-label { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 13px; }
      .m-producto { color: #002060; font-weight: 700; font-size: 14px; margin-bottom: 10px; }

      .m-pauta-grid {
        display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px;
        background: rgba(255, 255, 255, 0.7); padding: 8px; border-radius: 6px;
        border: 1px solid #e2e8f0; margin-bottom: 10px;
      }
      .m-field { display: flex; flex-direction: column; align-items: center; font-size: 12px; gap: 4px; }
      .m-num-sm {
        width: 56px; text-align: center; font-weight: 700; font-size: 15px;
        padding: 4px; border: 1px solid #94a3b8; border-radius: 6px; background: #fff;
      }

      .m-prod-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
      .m-stepper { display: flex; align-items: center; gap: 6px; }
      .m-step-btn {
        width: 38px; height: 38px; border-radius: 8px; border: none;
        background: #e2e8f0; color: #0f172a; font-size: 22px; font-weight: 800;
        cursor: pointer; display: flex; align-items: center; justify-content: center;
      }
      .m-step-btn.plus { background: #2563eb; color: #fff; }
      .m-prod-input {
        width: 54px; height: 36px; text-align: center; font-size: 16px; font-weight: 800;
        border: 1px solid #64748b; border-radius: 6px; background: #fff;
      }
      .m-faltan {
        padding: 8px 12px; border-radius: 8px; font-weight: 800; font-size: 14px;
        background: #f1f5f9; border: 1px solid #cbd5e1;
      }
      .kilos-box { width: 100%; box-sizing: border-box; }
    }
  `]
})
export class PautaSmuComponent implements OnInit {
  fechaDespacho = '';
  fechaProduccion = '';
  fechaEtiquetado = '';
  ordenCompra = '';
  ultimaActualizacion = '';
  cargando = false;
  guardando = false;
  enviandoCorreo = false;
  importandoNv = false;
  escuchando = false;
  mensajeVoz = '';

  notaAdicional = 'OC ADICIONAL 7000592741 CON 2 RENTAPACK POR SKU';
  notaPaletizacion = 'PALETIZACION: 2 RENTAPACK POR PALLET';

  private readonly GRAMAJES: Record<string, number> = {
    PM25: 250, TP25: 250, PL35: 350, PD70: 700,
    CM25: 250, TC25: 250, MC60: 600, BC60: 600
  };

  items: PautaItem[] = [];

  constructor(
    private pautaService: PautaSmuService,
    private auth: AuthService,
    private http: HttpClient,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.cargarPauta();
  }

  cargarPauta(): void {
    this.cargando = true;
    this.cdr.detectChanges();
    this.pautaService.obtenerPauta().subscribe({
      next: (res) => {
        if (res.ok) {
          this.fechaDespacho = (res.fechaDespacho || '').replace(/^Fecha Despacho:\s*/i, '').trim();
          this.fechaProduccion = res.fechaProduccion;
          this.fechaEtiquetado = res.fechaEtiquetado;
          this.ordenCompra = res.ordenCompra;
          this.items = res.items.map((i) => ({
            ...i,
            gramosPorBandeja: this.GRAMAJES[i.codigo] ?? 250,
            bandejasPorRentapack: 8
          }));
          this.ultimaActualizacion = new Date().toLocaleString('es-CL');
        }
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar pauta:', err);
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  onNvCapturada(archivo: ArchivoCapturado): void {
    this.importandoNv = true;
    this.mensajeVoz = '🤖 Leyendo Nota de Venta con Gemini y cargando Rentapacks...';
    this.cdr.detectChanges();

    this.http
      .post<{
        ok: boolean;
        fechaDespacho?: string;
        ordenCompra?: string;
        cantidades?: Record<string, number>;
        error?: string;
      }>('/api/pauta-smu/importar-nv', {
        archivoBase64: archivo.base64,
        mimeType: archivo.mimeType
      })
      .subscribe({
        next: (res) => {
          if (res.ok) {
            if (res.fechaDespacho) this.fechaDespacho = res.fechaDespacho;
            if (res.ordenCompra) this.ordenCompra = res.ordenCompra;

            const cants = res.cantidades || {};
            let totalR = 0;

            this.items.forEach((item) => {
              const cant = Number(cants[item.codigo]) || 0;
              item.pedidoNormal = cant;
              item.adicional = 0;
              item.producido = 0;
              item.completado = false;
              totalR += cant;
            });

            this.mensajeVoz = `✅ Nota de Venta cargada (OC: ${this.ordenCompra || 'Sin OC'} | Total: ${totalR} R). Recuerda presionar "💾 Guardar en Sheets".`;
          } else {
            this.mensajeVoz = `⚠️ No se pudo leer la NV: ${res.error || 'Error desconocido'}`;
          }
          this.importandoNv = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Error al importar NV:', err);
          this.mensajeVoz = '❌ Error de conexión al procesar la Nota de Venta.';
          this.importandoNv = false;
          this.cdr.detectChanges();
        }
      });
  }

  ajustarProducido(item: PautaItem, delta: number): void {
    const actual = Number(item.producido) || 0;
    item.producido = Math.max(0, actual + delta);
    item.completado = this.getFaltan(item) <= 0;
    this.cdr.detectChanges();
  }

  getTotal(item: PautaItem): number {
    return (Number(item.pedidoNormal) || 0) + (Number(item.adicional) || 0);
  }

  getBandejas(item: PautaItem): number {
    return this.getTotal(item) * (item.bandejasPorRentapack ?? 8);
  }

  getFaltan(item: PautaItem): number {
    return this.getTotal(item) - (Number(item.producido) || 0);
  }

  getKilosPorEspecie(especie: 'POLLO' | 'CERDO'): number {
    return this.items
      .filter((i) => i.especie === especie)
      .reduce((acc, i) => acc + (this.getBandejas(i) * (i.gramosPorBandeja ?? 250)) / 1000, 0);
  }

  getKilosTotales(): number {
    return this.getKilosPorEspecie('POLLO') + this.getKilosPorEspecie('CERDO');
  }

  guardarPauta(): void {
    this.guardando = true;
    this.cdr.detectChanges();
    this.pautaService
      .guardarPauta({ ordenCompra: this.ordenCompra, items: this.items })
      .subscribe({
        next: (res) => {
          if (res.ok) {
            this.ultimaActualizacion = new Date().toLocaleString('es-CL');
            this.mensajeVoz = '✅ Pauta guardada correctamente en Google Sheets.';
          }
          this.guardando = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Error al guardar:', err);
          alert('❌ Error al guardar la pauta.');
          this.guardando = false;
          this.cdr.detectChanges();
        }
      });
  }

  enviarCierreTurno(): void {
    if (!confirm('¿Guardar la pauta y enviar el reporte de cierre de turno por correo?')) return;

    this.enviandoCorreo = true;
    this.cdr.detectChanges();

    const payload: any = {
      enviarCorreo: true,
      ordenCompra: this.ordenCompra,
      fechaDespacho: this.fechaDespacho,
      usuario: `${this.auth.usuario()?.nombre || 'Usuario'} (${this.auth.rol() || ''})`,
      kilosPollo: this.getKilosPorEspecie('POLLO').toFixed(1),
      kilosCerdo: this.getKilosPorEspecie('CERDO').toFixed(1),
      kilosTotal: this.getKilosTotales().toFixed(1),
      items: this.items
    };

    this.pautaService.guardarPauta(payload).subscribe({
      next: (res) => {
        if (res.ok) {
          this.ultimaActualizacion = new Date().toLocaleString('es-CL');
          this.mensajeVoz = '📧 Pauta guardada y reporte de cierre enviado por correo.';
        }
        this.enviandoCorreo = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al enviar correo:', err);
        alert('❌ Error al enviar el correo de cierre.');
        this.enviandoCorreo = false;
        this.cdr.detectChanges();
      }
    });
  }

  iniciarDictado(): void {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('Tu navegador no soporta dictado por voz. Usa Google Chrome.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'es-CL';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    this.escuchando = true;
    this.mensajeVoz = '🎙️ Habla ahora (ej: "hice 9 de cerdo molido" o "guardar pauta")...';
    this.cdr.detectChanges();

    recognition.onresult = (event: any) => {
      const texto = event.results[0][0].transcript.toLowerCase();
      this.ngZone.run(() => {
        this.procesarComandoVoz(texto);
        this.escuchando = false;
        this.cdr.detectChanges();
      });
    };

    recognition.onerror = () => {
      this.ngZone.run(() => {
        this.mensajeVoz = '⚠️ No pude escucharte bien, intenta de nuevo.';
        this.escuchando = false;
        this.cdr.detectChanges();
      });
    };

    recognition.onend = () => {
      this.ngZone.run(() => {
        this.escuchando = false;
        this.cdr.detectChanges();
      });
    };

    recognition.start();
  }

  procesarComandoVoz(texto: string): void {
    if (texto.includes('guardar')) {
      this.mensajeVoz = `🗣️ "${texto}" → Guardando en Sheets...`;
      this.guardarPauta();
      return;
    }

    const palabrasANum: Record<string, number> = {
      cero: 0, uno: 1, un: 1, dos: 2, tres: 3, cuatro: 4,
      cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
      once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
      dieciseis: 16, dieciséis: 16, veinte: 20, treinta: 30
    };

    let cantidad: number | null = null;
    const matchNum = texto.match(/\d+/);
    if (matchNum) {
      cantidad = parseInt(matchNum[0], 10);
    } else {
      for (const [palabra, valor] of Object.entries(palabrasANum)) {
        if (new RegExp(`\\b${palabra}\\b`).test(texto)) {
          cantidad = valor;
          break;
        }
      }
    }

    if (cantidad === null) {
      this.mensajeVoz = `⚠️ No detecté la cantidad en: "${texto}"`;
      return;
    }

    const mapaProductos: { codigo: string; claves: string[] }[] = [
      { codigo: 'PM25', claves: ['pollo molido', 'pm25'] },
      { codigo: 'TP25', claves: ['tiritas de pollo', 'tirita de pollo', 'tp25'] },
      { codigo: 'PL35', claves: ['pechuga laminada', 'laminada', 'pl35'] },
      { codigo: 'PD70', claves: ['pechuga deshuesada', 'deshuesada', 'pd70'] },
      { codigo: 'CM25', claves: ['cerdo molido', 'cm25'] },
      { codigo: 'TC25', claves: ['tiritas de cerdo', 'tirita de cerdo', 'tc25'] },
      { codigo: 'MC60', claves: ['medallon', 'medallón', 'mc60'] },
      { codigo: 'BC60', claves: ['bife', 'bistec', 'bc60'] }
    ];

    const matchProd = mapaProductos.find((p) =>
      p.claves.some((clave) => texto.includes(clave))
    );

    if (!matchProd) {
      this.mensajeVoz = `⚠️ No reconocí el producto en: "${texto}"`;
      return;
    }

    const item = this.items.find((i) => i.codigo === matchProd.codigo);
    if (!item) return;

    const esSuma = texto.includes('sumar') || texto.includes('más') || texto.includes('agrega');
    item.producido = esSuma ? (Number(item.producido) || 0) + cantidad : cantidad;

    if (this.getFaltan(item) <= 0) {
      item.completado = true;
    }

    this.mensajeVoz = `✅ Entendido ("${texto}") → ${item.codigo}: ${item.producido} R`;
  }
}
