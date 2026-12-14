import { Camara3dVisorComponent } from './camara-3d-visor.component';
import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';

interface CamaraResumen {
  id: number;
  codigo: string;
  nombre: string;
  temp_objetivo_c: number;
  tipo_uso: string;
  total_posiciones: number;
  lotes_activos: number;
}

interface DetalleCamara {
  camara: CamaraResumen;
  total_posiciones: number;
  total_lotes: number;
  posiciones: { id: number; codigo_posicion: string; tipo_espacio: string }[];
  lotes: any[];
}

@Component({
  selector: 'app-camaras',
  standalone: true,
  imports: [Camara3dVisorComponent, CommonModule],
  template: `
    <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px; margin-bottom: 18px; box-shadow: 0 4px 12px rgba(15,23,42,0.05);">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px;">
        <div>
          <h3 style="margin: 0; color: #0f172a;">❄️ Cámaras de Frío y Túneles en Vivo (Neon)</h3>
          <small style="color: #64748b;">Haz clic en cualquier cámara para ver sus posiciones y lotes activos.</small>
        </div>
        <button
          type="button"
          (click)="cargarCamaras()"
          style="padding: 8px 14px; border-radius: 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 600; cursor: pointer;"
        >
          {{ cargando ? 'Cargando...' : '↻ Actualizar' }}
        </button>
      </div>

      @if (errorMsg) {
        <p style="color: #dc2626; font-size: 0.9rem;">{{ errorMsg }}</p>
      }

      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px;">
        @for (c of camaras; track c.id) {
          <div
            (click)="seleccionarCamara(c.codigo)"
            [style.border]="detalle?.camara?.codigo === c.codigo ? '2px solid #0284c7' : '1px solid #e2e8f0'"
            style="background: #f8fafc; border-radius: 12px; padding: 12px; cursor: pointer; transition: all 0.15s;"
          >
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <strong style="color: #0369a1; font-size: 0.9rem;">{{ c.codigo }}</strong>
              <span
                [style.background]="+c.temp_objetivo_c <= -18 ? '#dbeafe' : '#dcfce7'"
                [style.color]="+c.temp_objetivo_c <= -18 ? '#1d4ed8' : '#15803d'"
                style="padding: 2px 8px; border-radius: 999px; font-size: 0.78rem; font-weight: 700;"
              >
                {{ c.temp_objetivo_c }} °C
              </span>
            </div>
            <div style="font-size: 0.85rem; color: #0f172a; font-weight: 600; margin-bottom: 6px;">
              {{ c.nombre }}
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 0.78rem; color: #475569;">
              <span>Posiciones: <strong>{{ c.total_posiciones }}</strong></span>
              <span>Lotes: <strong [style.color]="c.lotes_activos > 0 ? '#15803d' : '#64748b'">{{ c.lotes_activos }}</strong></span>
            </div>
          </div>
        }
      </div>

      @if (cargandoDetalle) {
        <p style="margin: 14px 0 0; color: #64748b; font-size: 0.88rem;">Cargando detalle de cámara...</p>
      }

      @if (detalle && !cargandoDetalle) {
        <div style="margin-top: 16px; border-top: 1px solid #e2e8f0; padding-top: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <h4 style="margin: 0; color: #0f172a;">
              📍 {{ detalle.camara.codigo }} · {{ detalle.camara.nombre }} ({{ detalle.total_lotes }} lotes / {{ detalle.total_posiciones }} posiciones)
            </h4>
            <button
              type="button"
              (click)="detalle = null"
              style="border: none; background: transparent; color: #64748b; cursor: pointer; font-weight: 600;"
            >
              ✖ Cerrar
            </button>
          </div>

          <app-camara-3d-visor [detalle]="detalle" />
            @if (detalle.lotes.length > 0) {
            <div style="overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 10px;">
              <table style="width: 100%; border-collapse: collapse; font-size: 0.84rem; background: #fff;">
                <thead>
                  <tr style="background: #f1f5f9; text-align: left;">
                    <th style="padding: 8px 10px;">Posición</th>
                    <th style="padding: 8px 10px;">Folio Prodea</th>
                    <th style="padding: 8px 10px;">Pallet</th>
                    <th style="padding: 8px 10px;">Marca / Procedencia</th>
                    <th style="padding: 8px 10px;">Faena</th>
                    <th style="padding: 8px 10px;">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of detalle.lotes; track l.lote_id) {
                    <tr style="border-top: 1px solid #e2e8f0;">
                      <td style="padding: 8px 10px;"><strong>{{ l.posicion_rack || '-' }}</strong></td>
                      <td style="padding: 8px 10px;">{{ l.folio_prodea }}</td>
                      <td style="padding: 8px 10px;">{{ l.nro_pallet }}</td>
                      <td style="padding: 8px 10px;">{{ l.marca }} · {{ l.procedencia }}</td>
                      <td style="padding: 8px 10px;">{{ l.fecha_faena | slice:0:10 }}</td>
                      <td style="padding: 8px 10px;"><strong>{{ l.estado_operativo }}</strong></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p style="margin: 0; color: #64748b; font-size: 0.88rem;">
              Sin lotes activos registrados en esta cámara ({{ detalle.total_posiciones }} posiciones disponibles).
            </p>
          }
        </div>
      }
    </div>
  `
})
export class CamarasComponent implements OnInit {
  private readonly API_URL = 'https://plantaflow-api-912494330006.southamerica-west1.run.app';
  private cdr = inject(ChangeDetectorRef);

  camaras: CamaraResumen[] = [];
  cargando = false;
  errorMsg = '';

  detalle: DetalleCamara | null = null;
  cargandoDetalle = false;

  ngOnInit(): void {
    this.cargarCamaras();
  }

  async cargarCamaras(): Promise<void> {
    this.cargando = true;
    this.errorMsg = '';
    this.cdr.detectChanges();
    try {
      const resp = await fetch(`${this.API_URL}/api/camaras`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      this.camaras = json.data || [];
    } catch (err) {
      this.errorMsg = 'No se pudieron cargar las cámaras desde la API.';
    } finally {
      this.cargando = false;
      this.cdr.detectChanges();
    }
  }

  async seleccionarCamara(codigo: string): Promise<void> {
    this.cargandoDetalle = true;
    this.cdr.detectChanges();
    try {
      const resp = await fetch(`${this.API_URL}/api/camaras/${encodeURIComponent(codigo)}/posiciones`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      this.detalle = await resp.json();
    } catch (err) {
      this.detalle = null;
    } finally {
      this.cargandoDetalle = false;
      this.cdr.detectChanges();
    }
  }
}
