import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

interface LoteTrazabilidad {
  lote_id: number;
  nro_folio: string;
  lote_qr: string;
  fecha_recepcion: string;
  nro_oc: string;
  nro_factura_guia: string;
  proveedor: string;
  proveedor_rut: string;
  producto_codigo: string;
  producto: string;
  fecha_faena: string;
  nro_bultos: number;
  peso_neto: number;
  saldo_actual: number;
  camara: string;
  posicion: string;
  estado_lote: string;
  responsable: string;
}

interface ControlCalidad {
  inspeccion_id: number;
  etapa: string;
  inspector: string;
  estado_calidad: string;
  parametro: string;
  medicion: string;
  conforme: boolean;
}

interface FichaTrazabilidad {
  lote: LoteTrazabilidad;
  total_controles: number;
  controles_calidad: ControlCalidad[];
}

@Component({
  selector: 'app-trazabilidad',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div style="max-width: 1100px; margin: 0 auto; font-family: 'Segoe UI', system-ui, sans-serif;">
      <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; margin-bottom: 18px; box-shadow: 0 4px 12px rgba(15,23,42,0.05);">
        <h2 style="margin: 0 0 6px; color: #0f172a; font-size: 1.35rem;">🧬 Trazabilidad QR / Folio en Vivo</h2>
        <p style="margin: 0 0 14px; color: #64748b; font-size: 0.9rem;">
          Consulta la ficha del lote, ubicación en cámara y controles de calidad directo desde Neon.
        </p>

        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
          <input
            type="text"
            [(ngModel)]="codigoBusqueda"
            (ngModelChange)="errorMsg = ''"
            (keyup.enter)="buscarFicha()"
            placeholder="Ej: 1192265 o QR-20261128-1192265"
            style="flex: 1; min-width: 240px; padding: 10px 14px; border-radius: 10px; border: 1px solid #cbd5e1; font-size: 0.95rem;"
          />
          <button
            type="button"
            (click)="buscarFicha()"
            [disabled]="cargando"
            style="padding: 10px 18px; border-radius: 10px; border: none; background: #0284c7; color: #fff; font-weight: 600; cursor: pointer;"
          >
            {{ cargando ? 'Buscando...' : '🔍 Buscar Folio / QR' }}
          </button>
          <button
            type="button"
            (click)="cargarRecientes()"
            style="padding: 10px 14px; border-radius: 10px; border: 1px solid #cbd5e1; background: #f8fafc; color: #0f172a; font-weight: 600; cursor: pointer;"
          >
            ↻ Recientes
          </button>
        </div>

        @if (errorMsg) {
          <p style="margin: 12px 0 0; color: #dc2626; font-size: 0.9rem; font-weight: 500;">{{ errorMsg }}</p>
        }
      </div>

      @if (ficha) {
        <div style="background: #fff; border: 1px solid #bae6fd; border-radius: 16px; padding: 20px; margin-bottom: 18px; box-shadow: 0 6px 16px rgba(2,132,199,0.08);">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 14px;">
            <div>
              <span style="background: #e0f2fe; color: #0369a1; padding: 4px 10px; border-radius: 999px; font-size: 0.8rem; font-weight: 700;">
                FOLIO {{ ficha.lote.nro_folio }}
              </span>
              <span style="margin-left: 8px; color: #475569; font-size: 0.85rem;">{{ ficha.lote.lote_qr }}</span>
              <h3 style="margin: 6px 0 0; color: #0f172a;">{{ ficha.lote.producto }} ({{ ficha.lote.producto_codigo }})</h3>
            </div>
            <span style="background: #dcfce7; color: #15803d; padding: 6px 12px; border-radius: 999px; font-size: 0.85rem; font-weight: 700;">
              {{ ficha.lote.estado_lote }}
            </span>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 18px; font-size: 0.88rem;">
            <div style="background: #f8fafc; padding: 10px; border-radius: 10px;">
              <small style="color: #64748b; display: block;">Proveedor</small>
              <strong>{{ ficha.lote.proveedor }}</strong> ({{ ficha.lote.proveedor_rut }})
            </div>
            <div style="background: #f8fafc; padding: 10px; border-radius: 10px;">
              <small style="color: #64748b; display: block;">OC / Guía</small>
              <strong>{{ ficha.lote.nro_oc }}</strong> · {{ ficha.lote.nro_factura_guia }}
            </div>
            <div style="background: #f8fafc; padding: 10px; border-radius: 10px;">
              <small style="color: #64748b; display: block;">Ubicación en Cámara</small>
              <strong>{{ ficha.lote.camara }}</strong> · Pos. {{ ficha.lote.posicion }}
            </div>
            <div style="background: #f8fafc; padding: 10px; border-radius: 10px;">
              <small style="color: #64748b; display: block;">Peso Neto / Saldo</small>
              <strong>{{ ficha.lote.peso_neto }} kg</strong> / <strong style="color: #0369a1;">{{ ficha.lote.saldo_actual }} kg</strong> ({{ ficha.lote.nro_bultos }} bultos)
            </div>
            <div style="background: #f8fafc; padding: 10px; border-radius: 10px;">
              <small style="color: #64748b; display: block;">Recepción / Faena</small>
              <strong>{{ ficha.lote.fecha_recepcion | slice:0:10 }}</strong> / {{ ficha.lote.fecha_faena | slice:0:10 }}
            </div>
            <div style="background: #f8fafc; padding: 10px; border-radius: 10px;">
              <small style="color: #64748b; display: block;">Responsable</small>
              <strong>{{ ficha.lote.responsable }}</strong>
            </div>
          </div>

          <h4 style="margin: 0 0 10px; color: #0f172a;">✅ Controles de Calidad ({{ ficha.total_controles }})</h4>
          <div style="overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px;">
            <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem;">
              <thead>
                <tr style="background: #f1f5f9; text-align: left;">
                  <th style="padding: 8px 10px;">Etapa</th>
                  <th style="padding: 8px 10px;">Parámetro</th>
                  <th style="padding: 8px 10px;">Medición</th>
                  <th style="padding: 8px 10px;">Inspector</th>
                  <th style="padding: 8px 10px;">Estado</th>
                </tr>
              </thead>
              <tbody>
                @for (c of ficha.controles_calidad; track $index) {
                  <tr style="border-top: 1px solid #e2e8f0;">
                    <td style="padding: 8px 10px;">{{ c.etapa }}</td>
                    <td style="padding: 8px 10px;"><strong>{{ c.parametro }}</strong></td>
                    <td style="padding: 8px 10px;">{{ c.medicion }}</td>
                    <td style="padding: 8px 10px;">{{ c.inspector }}</td>
                    <td style="padding: 8px 10px;">
                      <span [style.color]="c.conforme ? '#15803d' : '#dc2626'" style="font-weight: 700;">
                        {{ c.conforme ? '✔ ' + c.estado_calidad : '✖ ' + c.estado_calidad }}
                      </span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px;">
        <h4 style="margin: 0 0 10px; color: #0f172a;">📋 Folios con Trazabilidad Reciente</h4>
        @if (recientes.length === 0) {
          <p style="color: #64748b; font-size: 0.9rem; margin: 0;">Sin registros cargados.</p>
        } @else {
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            @for (r of recientes; track r.nro_folio) {
              <button
                type="button"
                (click)="seleccionarFolio(r.nro_folio)"
                style="padding: 8px 12px; border-radius: 10px; border: 1px solid #cbd5e1; background: #f8fafc; cursor: pointer; text-align: left; font-size: 0.85rem;"
              >
                <strong>{{ r.nro_folio }}</strong> · {{ r.producto }} ({{ r.camara }})
              </button>
            }
          </div>
        }
      </div>
    </div>
  `
})
export class TrazabilidadComponent implements OnInit {
  private readonly API_URL = 'https://plantaflow-api-912494330006.southamerica-west1.run.app';
  private cdr = inject(ChangeDetectorRef);

  codigoBusqueda = '1192265';
  cargando = false;
  errorMsg = '';
  ficha: FichaTrazabilidad | null = null;
  recientes: any[] = [];

  ngOnInit(): void {
    this.cargarRecientes();
    this.buscarFicha();
  }

  async cargarRecientes(): Promise<void> {
    try {
      const resp = await fetch(`${this.API_URL}/api/trazabilidad?limit=30`);
      if (!resp.ok) return;
      const json = await resp.json();
      const vistos = new Set<string>();
      this.recientes = (json.data || []).filter((row: any) => {
        if (!row.nro_folio || vistos.has(row.nro_folio)) return false;
        vistos.add(row.nro_folio);
        return true;
      });
    } catch (err) {
      console.error('Error cargando recientes:', err);
    } finally {
      this.cdr.detectChanges();
    }
  }

  seleccionarFolio(folio: string): void {
    this.codigoBusqueda = folio;
    this.buscarFicha();
  }

  async buscarFicha(): Promise<void> {
    const code = this.codigoBusqueda.trim();
    if (!code) return;
    this.cargando = true;
    this.errorMsg = '';
    this.ficha = null;
    this.cdr.detectChanges();

    try {
      const resp = await fetch(`${this.API_URL}/api/trazabilidad/${encodeURIComponent(code)}`);
      const json = await resp.json();
      if (!resp.ok) {
        this.ficha = null;
        this.errorMsg = json.error || `No se encontró el código "${code}".`;
        return;
      }
      this.ficha = json;
    } catch (err) {
      this.ficha = null;
      this.errorMsg = 'Error conectando con la API de trazabilidad.';
    } finally {
      this.cargando = false;
      this.cdr.detectChanges();
    }
  }
}
