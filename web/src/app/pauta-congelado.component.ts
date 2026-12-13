import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PautaCongeladoService } from './pauta-congelado.service';
import { AuthService } from './auth.service';
import { CapturaInteligenteComponent, ArchivoCapturado } from './captura-inteligente.component';

export type SalaTipo =
  | 'ELABORACION'
  | 'PREPARACION'
  | 'PORCIONADO'
  | 'MOLIDAS_AGROSUPER'
  | 'RECEPCION'
  | 'DESPACHO';

export interface ProductoMaestro {
  codigo: string;
  nombre: string;
  subseccionSugerida?: string;
}

export interface FilaPautaCongelado {
  id: number;
  sala: SalaTipo;
  subseccion: string;
  turno: 'DIA' | 'NOCHE' | '';
  codigo: string;
  producto: string;
  solicitado: number;
  prodNoche: number;
  prodDia: number;
  observacion?: string;
}

@Component({
  selector: 'app-pauta-congelado',
  standalone: true,
  imports: [CommonModule, FormsModule, CapturaInteligenteComponent],
  template: `
    <div class="cong-container">
      <!-- Encabezado y KPIs Globales -->
      <div class="header-bar">
        <div>
          <h2 class="titulo">❄️ Pauta de Producción Congelado</h2>
          <div class="fecha-row">
            <label>Fecha Pauta:</label>
            <input type="date" [(ngModel)]="fechaPauta" class="input-fecha" />
            <span class="maestro-pill" *ngIf="maestroProductos.length > 0">
              {{ maestroProductos.length }} productos en maestro
            </span>
          </div>
        </div>

        <div class="kpi-strip">
          <div class="kpi-card">
            <span>Solicitado</span>
            <strong>{{ getTotalSolicitado() | number:'1.0-0' }} kg</strong>
          </div>
          <div class="kpi-card verde">
            <span>Producido</span>
            <strong>{{ getTotalProducido() | number:'1.0-0' }} kg</strong>
          </div>
          <div class="kpi-card azul">
            <span>Avance</span>
            <strong>{{ getPorcentajeAvance() | number:'1.0-1' }}%</strong>
          </div>
        </div>
      </div>

      <!-- Barra de Acciones -->
      <div class="actions-bar">
        <div class="actions-left">
          <button (click)="agregarFilaEnSalaActual()" class="btn btn-add">
            + Agregar Ítem en {{ getNombreSala(salaActiva) }}
          </button>

          <app-captura-inteligente
            textoCamara="Foto Pauta"
            textoArchivo="Imagen Pauta"
            [aceptarPdf]="false"
            [cargando]="importandoImagen"
            (capturaLista)="onImagenCapturada($event)"
          ></app-captura-inteligente>
        </div>

        <div class="actions-right">
          <button (click)="cargarDatos()" class="btn btn-recargar" [disabled]="cargando">
            {{ cargando ? 'Cargando...' : '↻ Recargar' }}
          </button>
          <button (click)="guardarPauta()" class="btn btn-guardar" [disabled]="guardando">
            {{ guardando ? 'Guardando...' : '💾 Guardar Pauta' }}
          </button>
          <button (click)="cerrarTurnoYEnviar()" class="btn btn-correo" [disabled]="enviandoCorreo">
            {{ enviandoCorreo ? 'Enviando...' : '📧 Cerrar Turno y Enviar' }}
          </button>
        </div>
      </div>

      <div *ngIf="mensajeEstado" class="estado-banner">
        {{ mensajeEstado }}
      </div>

      <!-- Pestañas de las 6 Salas -->
      <div class="tabs-bar">
        <button
          *ngFor="let tab of salas"
          (click)="salaActiva = tab.id"
          [class.active]="salaActiva === tab.id"
          class="tab-btn"
        >
          <span>{{ tab.icono }} {{ tab.nombre }}</span>
          <span class="tab-badge">{{ contarFilasSala(tab.id) }}</span>
        </button>
      </div>

      <!-- Datalist del Maestro Oficial (hoja Productos) -->
      <datalist id="maestro-productos-list">
        <option *ngFor="let p of maestroProductos" [value]="p.nombre">
          {{ p.codigo }}
        </option>
      </datalist>

      <!-- Tabla de la Sala Activa -->
      <div class="table-wrap">
        <table class="cong-table">
          <thead>
            <tr>
              <th>Subsección</th>
              <th>Turno</th>
              <th style="min-width: 260px;">Producto (Buscador Maestro)</th>
              <th>Cód.</th>
              <th>Solicitado (kg)</th>
              <th class="th-noche">Prod. Noche</th>
              <th class="th-dia">Prod. Día</th>
              <th>Total (kg)</th>
              <th>Faltan</th>
              <th></th>
            </tr>
          </thead>

          <tbody>
            <tr *ngFor="let fila of getFilasSalaActiva()">
              <td>
                <select [(ngModel)]="fila.subseccion" class="select-sm">
                  <option *ngFor="let sub of getSubsecciones(salaActiva)" [value]="sub">
                    {{ sub }}
                  </option>
                </select>
              </td>

              <td>
                <select
                  [(ngModel)]="fila.turno"
                  class="select-turno"
                  [ngClass]="{
                    'turno-noche': fila.turno === 'NOCHE',
                    'turno-dia': fila.turno === 'DIA'
                  }"
                >
                  <option value="">--</option>
                  <option value="NOCHE">NOCHE</option>
                  <option value="DIA">DÍA</option>
                </select>
              </td>

              <td>
                <input
                  type="text"
                  list="maestro-productos-list"
                  [(ngModel)]="fila.producto"
                  (ngModelChange)="autocompletarCodigo(fila)"
                  placeholder="Escribe o selecciona producto..."
                  class="input-prod"
                />
                <div *ngIf="fila.observacion" class="obs-nota">
                  📝 {{ fila.observacion }}
                </div>
              </td>

              <td class="center">
                <span class="cod-pill" [class.sin-cod]="!fila.codigo">
                  {{ fila.codigo || 'S/C' }}
                </span>
              </td>

              <td class="center">
                <input type="number" min="0" [(ngModel)]="fila.solicitado" class="num-input" />
              </td>

              <td class="center">
                <input type="number" min="0" [(ngModel)]="fila.prodNoche" class="num-input noche-bg" />
              </td>

              <td class="center">
                <input type="number" min="0" [(ngModel)]="fila.prodDia" class="num-input dia-bg" />
              </td>

              <td class="center bold">
                {{ getTotalFila(fila) | number:'1.0-0' }}
              </td>

              <td
                class="center bold"
                [ngClass]="{
                  'ok': getFaltanFila(fila) <= 0 && fila.solicitado > 0,
                  'pendiente': getFaltanFila(fila) > 0
                }"
              >
                {{ getFaltanFila(fila) | number:'1.0-0' }}
              </td>

              <td class="center">
                <button (click)="eliminarFila(fila.id)" class="btn-del" title="Eliminar fila">✕</button>
              </td>
            </tr>

            <tr *ngIf="getFilasSalaActiva().length === 0">
              <td colspan="10" class="empty-row">
                No hay ítems cargados en <strong>{{ getNombreSala(salaActiva) }}</strong>.
                Haz clic en <em>"+ Agregar Ítem"</em> o usa <em>"📷 Foto Pauta"</em>.
              </td>
            </tr>
          </tbody>

          <tfoot *ngIf="getFilasSalaActiva().length > 0">
            <tr class="subtotal-row">
              <td colspan="4" class="right"><strong>Subtotal {{ getNombreSala(salaActiva) }}:</strong></td>
              <td class="center"><strong>{{ getSubtotalSala(salaActiva, 'solicitado') | number:'1.0-0' }}</strong></td>
              <td class="center"><strong>{{ getSubtotalSala(salaActiva, 'prodNoche') | number:'1.0-0' }}</strong></td>
              <td class="center"><strong>{{ getSubtotalSala(salaActiva, 'prodDia') | number:'1.0-0' }}</strong></td>
              <td class="center"><strong>{{ getSubtotalProducidoSala(salaActiva) | number:'1.0-0' }}</strong></td>
              <td colspan="2"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  `,
  styles: [`
    .cong-container {
      font-family: 'Segoe UI', Calibri, sans-serif;
      background: #fff;
      padding: 18px;
      border-radius: 10px;
      box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
      max-width: 1250px;
      margin: 0 auto;
    }
    .header-bar {
      display: flex; justify-content: space-between; align-items: center;
      flex-wrap: wrap; gap: 14px; margin-bottom: 14px;
    }
    .titulo { margin: 0; font-size: 22px; color: #0f172a; }
    .fecha-row { display: flex; align-items: center; gap: 8px; margin-top: 6px; font-size: 14px; font-weight: 600; flex-wrap: wrap; }
    .input-fecha { padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-weight: 600; }
    .maestro-pill {
      background: #e0f2fe; color: #0369a1; font-size: 12px; padding: 3px 8px;
      border-radius: 12px; font-weight: 700;
    }

    .kpi-strip { display: flex; gap: 10px; flex-wrap: wrap; }
    .kpi-card {
      background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px;
      padding: 8px 14px; display: flex; flex-direction: column; min-width: 110px;
    }
    .kpi-card span { font-size: 11px; color: #475569; text-transform: uppercase; font-weight: 700; }
    .kpi-card strong { font-size: 18px; color: #0f172a; }
    .kpi-card.verde { background: #ecfdf5; border-color: #6ee7b7; }
    .kpi-card.azul { background: #eff6ff; border-color: #93c5fd; }

    .actions-bar {
      display: flex; justify-content: space-between; align-items: center;
      flex-wrap: wrap; gap: 10px; margin-bottom: 12px;
    }
    .actions-left, .actions-right { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .btn {
      border: none; padding: 9px 14px; border-radius: 6px; font-weight: 700;
      cursor: pointer; font-size: 13px; color: #fff;
    }
    .btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-add { background: #0f172a; }
    .btn-add:hover { background: #1e293b; }
    .btn-recargar { background: #e2e8f0; color: #0f172a; }
    .btn-recargar:hover { background: #cbd5e1; }
    .btn-guardar { background: #198754; }
    .btn-guardar:hover { background: #157347; }
    .btn-correo { background: #7c3aed; }
    .btn-correo:hover { background: #6d28d9; }

    .estado-banner {
      background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a;
      padding: 8px 12px; border-radius: 6px; font-weight: 600; margin-bottom: 12px; font-size: 13.5px;
    }

    .tabs-bar {
      display: flex; gap: 6px; overflow-x: auto; padding-bottom: 6px;
      border-bottom: 2px solid #e2e8f0; margin-bottom: 14px;
    }
    .tab-btn {
      background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 8px 8px 0 0;
      padding: 8px 12px; font-weight: 700; font-size: 13px; cursor: pointer;
      display: flex; align-items: center; gap: 6px; white-space: nowrap; color: #334155;
    }
    .tab-btn.active { background: #2563eb; color: #fff; border-color: #2563eb; }
    .tab-badge {
      background: rgba(0, 0, 0, 0.12); padding: 1px 7px; border-radius: 10px; font-size: 11px;
    }
    .tab-btn.active .tab-badge { background: rgba(255, 255, 255, 0.25); }

    .table-wrap { overflow-x: auto; }
    .cong-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .cong-table th, .cong-table td { border: 1px solid #cbd5e1; padding: 6px 8px; }
    .cong-table th { background: #f8fafc; font-weight: 700; color: #0f172a; }
    .th-noche { background: #fef08a !important; }
    .th-dia { background: #bbf7d0 !important; }

    .select-sm, .select-turno, .input-prod, .num-input {
      padding: 5px 6px; border: 1px solid #cbd5e1; border-radius: 5px; font-size: 13px;
    }
    .input-prod { width: 100%; box-sizing: border-box; font-weight: 600; }
    .obs-nota { font-size: 11.5px; color: #b91c1c; margin-top: 3px; font-weight: 600; }
    .num-input { width: 72px; text-align: center; font-weight: 700; }
    .noche-bg { background: #fefce8; }
    .dia-bg { background: #f0fdf4; }

    .select-turno { font-weight: 700; }
    .turno-noche { background: #fde047; color: #0f172a; }
    .turno-dia { background: #4ade80; color: #0f172a; }

    .cod-pill {
      background: #0f172a; color: #fff; padding: 3px 8px; border-radius: 5px;
      font-weight: 700; font-size: 12px; white-space: nowrap;
    }
    .cod-pill.sin-cod { background: #fee2e2; color: #991b1b; }

    .center { text-align: center; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .ok { background: #dcfce7; color: #166534; }
    .pendiente { background: #fef9c3; color: #854d0e; }
    .subtotal-row { background: #f1f5f9; }
    .empty-row { text-align: center; padding: 24px; color: #64748b; }
    .btn-del {
      background: transparent; border: none; color: #dc2626; font-weight: 800;
      cursor: pointer; font-size: 15px;
    }
  `]
})
export class PautaCongeladoComponent implements OnInit {
  fechaPauta = new Date().toISOString().split('T')[0];
  salaActiva: SalaTipo = 'ELABORACION';
  mensajeEstado = '';
  cargando = false;
  guardando = false;
  enviandoCorreo = false;
  importandoImagen = false;
  private nextId = 1;

  salas: { id: SalaTipo; nombre: string; icono: string }[] = [
    { id: 'ELABORACION', nombre: 'Elaboración', icono: '🥩' },
    { id: 'PREPARACION', nombre: 'Preparación', icono: '🔪' },
    { id: 'PORCIONADO', nombre: 'Porcionado', icono: '⚖️' },
    { id: 'MOLIDAS_AGROSUPER', nombre: 'Molidas Agrosuper', icono: '🏭' },
    { id: 'RECEPCION', nombre: 'Recepción MP Hoy', icono: '📥' },
    { id: 'DESPACHO', nombre: 'Despacho Congelado', icono: '🚚' }
  ];

  maestroProductos: ProductoMaestro[] = [];
  filas: FilaPautaCongelado[] = [];

  constructor(
    private congeladoService: PautaCongeladoService,
    private auth: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.cargarDatos();
  }

  cargarDatos(): void {
    this.cargando = true;
    this.mensajeEstado = '⏳ Cargando maestro de productos y pauta...';
    this.cdr.detectChanges();

    this.congeladoService.obtenerPauta().subscribe({
      next: (res) => {
        if (res.ok) {
          this.fechaPauta = res.fechaPauta || this.fechaPauta;
          this.maestroProductos = res.maestroProductos || [];
          this.filas = res.filas || [];
          const maxId = this.filas.reduce((m, f) => Math.max(m, Number(f.id) || 0), 0);
          this.nextId = maxId + 1;
          this.mensajeEstado = `✅ Conectado (${this.maestroProductos.length} productos cargados desde Sheets).`;
        } else {
          this.mensajeEstado = `⚠️ Error al cargar: ${res.error || 'Respuesta inválida'}`;
        }
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar Pauta Congelado:', err);
        this.mensajeEstado = '❌ No se pudo conectar con Google Sheets.';
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  onImagenCapturada(archivo: ArchivoCapturado): void {
    this.importandoImagen = true;
    this.mensajeEstado = '🤖 Analizando imagen con Gemini y cruzando con maestro de productos...';
    this.cdr.detectChanges();

    this.congeladoService
      .importarDesdeImagen(archivo.base64, archivo.mimeType, this.maestroProductos)
      .subscribe({
        next: (res) => {
          if (res.ok && res.filas) {
            if (res.fechaPauta) this.fechaPauta = res.fechaPauta;

            const nuevasFilas: FilaPautaCongelado[] = res.filas.map((f) => ({
              id: this.nextId++,
              sala: f.sala || 'ELABORACION',
              subseccion: f.subseccion || this.getSubsecciones(f.sala || 'ELABORACION')[0],
              turno: f.turno || '',
              codigo: f.codigo || '',
              producto: f.producto || '',
              solicitado: Number(f.solicitado) || 0,
              prodNoche: 0,
              prodDia: 0,
              observacion: f.observacion || ''
            }));

            this.filas = [...this.filas, ...nuevasFilas];
            const sinCodigo = nuevasFilas.filter(f => !f.codigo).length;
            this.mensajeEstado = `✅ Se importaron ${nuevasFilas.length} ítems.` +
              (sinCodigo > 0 ? ` ⚠️ ${sinCodigo} quedaron sin código (S/C) para revisión.` : '');
          } else {
            this.mensajeEstado = `⚠️ Error al leer imagen: ${res.error}`;
          }
          this.importandoImagen = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error(err);
          this.mensajeEstado = '❌ Error de conexión al procesar la imagen.';
          this.importandoImagen = false;
          this.cdr.detectChanges();
        }
      });
  }

  getSubsecciones(sala: SalaTipo): string[] {
    const mapa: Record<SalaTipo, string[]> = {
      ELABORACION: ['CHURRASCOS', 'CUBOS', 'MOLIDAS'],
      PREPARACION: ['MANGAS', 'BLOQUE', 'MOLIDAS'],
      PORCIONADO: ['PORCIONADO'],
      MOLIDAS_AGROSUPER: ['AGROSUPER'],
      RECEPCION: ['RECEPCION MP'],
      DESPACHO: ['DESPACHO CONGELADO']
    };
    return mapa[sala];
  }

  getNombreSala(sala: SalaTipo): string {
    return this.salas.find(s => s.id === sala)?.nombre || sala;
  }

  getFilasSalaActiva(): FilaPautaCongelado[] {
    return this.filas.filter(f => f.sala === this.salaActiva);
  }

  contarFilasSala(sala: SalaTipo): number {
    return this.filas.filter(f => f.sala === sala).length;
  }

  autocompletarCodigo(fila: FilaPautaCongelado): void {
    const texto = fila.producto.trim().toLowerCase();
    const match = this.maestroProductos.find(
      p => p.nombre.toLowerCase() === texto || p.codigo.toLowerCase() === texto
    );
    fila.codigo = match ? match.codigo : '';
  }

  agregarFilaEnSalaActual(): void {
    this.filas.push({
      id: this.nextId++,
      sala: this.salaActiva,
      subseccion: this.getSubsecciones(this.salaActiva)[0],
      turno: 'DIA',
      codigo: '',
      producto: '',
      solicitado: 0,
      prodNoche: 0,
      prodDia: 0
    });
  }

  eliminarFila(id: number): void {
    this.filas = this.filas.filter(f => f.id !== id);
  }

  getTotalFila(f: FilaPautaCongelado): number {
    return (Number(f.prodNoche) || 0) + (Number(f.prodDia) || 0);
  }

  getFaltanFila(f: FilaPautaCongelado): number {
    return (Number(f.solicitado) || 0) - this.getTotalFila(f);
  }

  getSubtotalSala(sala: SalaTipo, campo: 'solicitado' | 'prodNoche' | 'prodDia'): number {
    return this.filas
      .filter(f => f.sala === sala)
      .reduce((acc, f) => acc + (Number(f[campo]) || 0), 0);
  }

  getSubtotalProducidoSala(sala: SalaTipo): number {
    return this.filas
      .filter(f => f.sala === sala)
      .reduce((acc, f) => acc + this.getTotalFila(f), 0);
  }

  getTotalSolicitado(): number {
    return this.filas.reduce((acc, f) => acc + (Number(f.solicitado) || 0), 0);
  }

  getTotalProducido(): number {
    return this.filas.reduce((acc, f) => acc + this.getTotalFila(f), 0);
  }

  getPorcentajeAvance(): number {
    const sol = this.getTotalSolicitado();
    return sol > 0 ? (this.getTotalProducido() / sol) * 100 : 0;
  }

  guardarPauta(): void {
    this.guardando = true;
    this.cdr.detectChanges();

    this.congeladoService.guardarPauta({
      fechaPauta: this.fechaPauta,
      filas: this.filas
    }).subscribe({
      next: (res) => {
        this.mensajeEstado = res.ok
          ? '✅ Pauta Congelado guardada correctamente en Google Sheets.'
          : `⚠️ Error al guardar: ${res.error}`;
        this.guardando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al guardar:', err);
        alert('❌ Error al guardar la Pauta Congelado.');
        this.guardando = false;
        this.cdr.detectChanges();
      }
    });
  }

  cerrarTurnoYEnviar(): void {
    if (!confirm('¿Guardar la Pauta Congelado y enviar el correo de cierre de turno?')) return;

    this.enviandoCorreo = true;
    this.cdr.detectChanges();

    this.congeladoService.guardarPauta({
      fechaPauta: this.fechaPauta,
      filas: this.filas,
      enviarCorreo: true,
      usuario: `${this.auth.usuario()?.nombre || 'Usuario'} (${this.auth.rol() || ''})`
    }).subscribe({
      next: (res) => {
        this.mensajeEstado = res.ok
          ? '📧 Pauta guardada y reporte de cierre enviado por correo.'
          : `⚠️ Error al enviar correo: ${res.error}`;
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
}
