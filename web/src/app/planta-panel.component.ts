import { Component, OnInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-planta-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div style="font-family: Arial, sans-serif; max-width: 1100px; margin: 0 auto; padding: 16px;">
      <h2 style="margin-bottom: 12px; color: #1e293b;">Control de Planta, Pautas y Despachos</h2>

      <!-- NAVEGACIÓN DE PESTAÑAS -->
      <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 20px;">
        <button (click)="tab = 'pauta'; cargarPautas()" [style]="btnTab(tab === 'pauta')">1. Pauta del Turno</button>
        <button (click)="tab = 'bascula'; cargarPautas()" [style]="btnTab(tab === 'bascula')">2. Estación Báscula</button>
        <button (click)="tab = 'informe'; cargarInforme()" [style]="btnTab(tab === 'informe')">3. Informe Virtual</button>
        <button (click)="tab = 'despacho'" [style]="btnTab(tab === 'despacho')">4. Despacho PT</button>
      </div>

      <!-- MENSAJE DE ESTADO -->
      <div *ngIf="mensaje" [style]="alertaStyle(esError)">
        {{ mensaje }}
      </div>

      <!-- ========================================================= -->
      <!-- PESTAÑA 1: PAUTA DEL TURNO                                -->
      <!-- ========================================================= -->
      <div *ngIf="tab === 'pauta'" style="background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px;">
        <h3 style="margin-top: 0;">Nueva Orden en Pauta</h3>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px;">
          <select [(ngModel)]="nuevaPauta.tipo_pauta_codigo" style="padding: 10px;">
            <option value="">-- Seleccionar Pauta --</option>
            <option *ngFor="let t of tiposPauta" [value]="t.codigo">{{ t.nombre }}</option>
          </select>
          <select [(ngModel)]="nuevaPauta.turno" style="padding: 10px;">
            <option value="DIA">Turno DÍA</option>
            <option value="NOCHE">Turno NOCHE</option>
          </select>
          <select [(ngModel)]="nuevaPauta.area" style="padding: 10px;">
            <option value="PREPARACION">PREPARACIÓN</option>
            <option value="ELABORACION">ELABORACIÓN</option>
          </select>
          <input [(ngModel)]="nuevaPauta.orden_produccion" placeholder="OP (ej. OP-201)" style="padding: 10px;" />
          <input [(ngModel)]="nuevaPauta.sku" placeholder="SKU (ej. PT-BLQ-CERDO-01)" style="padding: 10px;" />
          <input [(ngModel)]="nuevaPauta.nombre_producto" placeholder="Producto" style="padding: 10px;" />
          <input [(ngModel)]="nuevaPauta.cliente_propietario" placeholder="Cliente (PRODEA / SMU...)" style="padding: 10px;" />
          <select [(ngModel)]="nuevaPauta.tipo_propiedad" style="padding: 10px;">
            <option value="PROPIO">PROPIO</option>
            <option value="MAQUILA">MAQUILA</option>
          </select>
          <input type="number" [(ngModel)]="nuevaPauta.cantidad_solicitada" (ngModelChange)="sincronizarKilos()" placeholder="Cant. solicitada" style="padding: 10px;" />
          <select [(ngModel)]="nuevaPauta.unidad_solicitada" (ngModelChange)="sincronizarKilos()" style="padding: 10px;">
            <option value="KG">KG</option>
            <option value="CAJA">CAJA</option>
            <option value="RENTAPACK">RENTAPACK</option>
            <option value="BANDEJA">BANDEJA</option>
          </select>
          <input type="number" [(ngModel)]="nuevaPauta.kilos_programados" placeholder="Kilos totales (KG)" style="padding: 10px;" />
        </div>
        <button (click)="guardarPauta()" [disabled]="cargando"
          style="margin-top: 12px; padding: 12px 20px; background: #0f766e; color: #fff; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">
          + Agregar a Pauta
        </button>

        <h3 style="margin-top: 24px;">Pautas Activas</h3>
        <div style="overflow-x: auto;">
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <thead>
              <tr style="background: #f1f5f9; text-align: left;">
                <th style="padding: 8px;">OP</th>
                <th style="padding: 8px;">Pauta</th>
                <th style="padding: 8px;">Turno</th>
                <th style="padding: 8px;">Producto</th>
                <th style="padding: 8px;">Solicitado</th>
                <th style="padding: 8px;">KG Prog.</th>
                <th style="padding: 8px;">Acción</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let p of pautas" style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 8px; font-weight: bold;">{{ p.orden_produccion }}</td>
                <td style="padding: 8px;">{{ p.nombre_pauta || p.tipo_pauta_codigo }}</td>
                <td style="padding: 8px;">{{ p.turno }}</td>
                <td style="padding: 8px;">{{ p.nombre_producto }} ({{ p.sku }})</td>
                <td style="padding: 8px;">{{ p.cantidad_solicitada }} {{ p.unidad_solicitada }}</td>
                <td style="padding: 8px;">{{ p.kilos_programados }} kg</td>
                <td style="padding: 8px;">
                  <button (click)="seleccionarParaBascula(p)"
                    style="padding: 6px 10px; background: #2563eb; color: #fff; border: none; border-radius: 6px; cursor: pointer;">
                    Pesar / Operar
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- ========================================================= -->
      <!-- PESTAÑA 2: ESTACIÓN BÁSCULA / MOVIMIENTOS                 -->
      <!-- ========================================================= -->
      <div *ngIf="tab === 'bascula'" style="background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px;">
        <h3 style="margin-top: 0;">Registrar Movimiento en Báscula</h3>

        <!-- VISOR DE CÁMARA QR (Solo visible al escanear) -->
        <div *ngIf="escaneandoQR" style="margin-bottom: 14px; padding: 12px; background: #0f172a; border-radius: 10px; text-align: center;">
          <video #videoQR autoplay playsinline style="width: 100%; max-width: 360px; border-radius: 8px;"></video>
          <div style="margin-top: 8px;">
            <button (click)="detenerEscanerQR()"
              style="padding: 8px 16px; background: #dc2626; color: #fff; border: none; border-radius: 6px; font-weight: bold; cursor: pointer;">
              Cerrar Cámara
            </button>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px;">
          <div>
            <label style="font-weight: bold; display: block; margin-bottom: 4px;">Orden de Producción (OP)</label>
            <input [(ngModel)]="tx.orden_produccion" placeholder="Ej. OP-201" style="width: 100%; padding: 12px; font-size: 16px; box-sizing: border-box;" />
          </div>

          <div>
            <label style="font-weight: bold; display: block; margin-bottom: 4px;">Folio / QR del Pallet</label>
            <div style="display: flex; gap: 6px;">
              <input [(ngModel)]="tx.nro_folio" placeholder="Escanear o escribir folio" style="flex: 1; padding: 12px; font-size: 16px; min-width: 0;" />
              <button type="button" (click)="iniciarEscanerQR()" title="Escanear QR con cámara"
                style="padding: 0 12px; background: #0284c7; color: #fff; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; white-space: nowrap;">
                📷 QR
              </button>
            </div>
          </div>

          <div>
            <label style="font-weight: bold; display: block; margin-bottom: 4px;">Etapa / Acción</label>
            <select [(ngModel)]="tx.etapa_codigo" style="width: 100%; padding: 12px; font-size: 16px; box-sizing: border-box;">
              <option value="SALIDA_A_SALA">Salida a Sala (MP → Tránsito)</option>
              <option value="DESEMPAQUE_BANDEJA">Desempaque / Bandeja (→ PP)</option>
              <option value="CONSUMO_OP">Consumo en OP</option>
              <option value="DEVOLUCION_CAMARA">Devolución a Cámara (Saldo)</option>
              <option value="PROCESO_MAQUINA">Proceso Máquina (PP)</option>
              <option value="EMPAQUE_PT">Empaque PT (Terminado)</option>
              <option value="MERMA_DECOMISO">Merma / Aserrín / Decomiso</option>
            </select>
          </div>

          <div>
            <label style="font-weight: bold; display: block; margin-bottom: 4px;">SKU Producto</label>
            <input [(ngModel)]="tx.sku_producto" placeholder="Ej. PT-BLQ-CERDO-01" style="width: 100%; padding: 12px; font-size: 16px; box-sizing: border-box;" />
          </div>

          <div>
            <label style="font-weight: bold; display: block; margin-bottom: 4px;">Saldo Final en Báscula (KG)</label>
            <div style="display: flex; gap: 6px;">
              <input type="number" [(ngModel)]="tx.saldo_final" placeholder="Ej. 400 (0 si total)" style="flex: 1; padding: 12px; font-size: 16px; min-width: 0;" />
              <input #inputFotoBascula type="file" accept="image/*" capture="environment" (change)="leerFotoBascula($event)" style="display: none;" />
              <button type="button" (click)="inputFotoBascula.click()" [disabled]="leyendoBascula"
                style="padding: 0 12px; background: #0f766e; color: #fff; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; white-space: nowrap;">
                {{ leyendoBascula ? 'Leyendo...' : '📷 Pesa' }}
              </button>
            </div>
          </div>

          <div>
            <label style="font-weight: bold; display: block; margin-bottom: 4px;">O Kilos Consumidos / Salida (KG)</label>
            <input type="number" [(ngModel)]="tx.kilos_consumidos" placeholder="Opcional si ya pusiste Saldo Final" style="width: 100%; padding: 12px; font-size: 16px; box-sizing: border-box;" />
          </div>

          <div>
            <label style="font-weight: bold; display: block; margin-bottom: 4px;">Cámara Destino (si devuelve)</label>
            <select [(ngModel)]="tx.camara_destino" style="width: 100%; padding: 12px; font-size: 16px; box-sizing: border-box;">
              <option value="">-- Seleccionar Cámara --</option>
              <option *ngFor="let c of camarasDestino" [value]="c.codigo">{{ c.nombre }}</option>
            </select>
          </div>

          <div>
            <label style="font-weight: bold; display: block; margin-bottom: 4px;">Responsable</label>
            <input [(ngModel)]="tx.responsable" placeholder="Nombre operario" style="width: 100%; padding: 12px; font-size: 16px; box-sizing: border-box;" />
          </div>
        </div>

        <!-- ACORDEÓN DE TRAZABILIDAD EXTRA (FILM, ADITIVO, MÁQUINA) -->
        <details style="margin-top: 14px; background: #f8fafc; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0;">
          <summary style="cursor: pointer; font-weight: bold; color: #334155;">+ Datos de proceso, máquina o lotes de insumos (Film / Etiqueta / Aditivo)</summary>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-top: 10px;">
            <input [(ngModel)]="tx.maquina" placeholder="Máquina (ej. Cubeteadora 1)" style="padding: 10px;" />
            <input type="number" [(ngModel)]="tx.dotacion_personas" placeholder="Dotación (personas)" style="padding: 10px;" />
            <input type="number" [(ngModel)]="tx.minutos_duracion" placeholder="Duración (minutos)" style="padding: 10px;" />
            <input [(ngModel)]="txExtra.lote_aditivo" placeholder="Lote Aditivo" style="padding: 10px;" />
            <input [(ngModel)]="txExtra.lote_film" placeholder="Lote Film / Bolsa" style="padding: 10px;" />
            <input [(ngModel)]="txExtra.lote_etiqueta" placeholder="Lote Etiqueta" style="padding: 10px;" />
          </div>
        </details>

        <button (click)="registrarTransaccion()" [disabled]="cargando"
          style="margin-top: 16px; width: 100%; padding: 14px; background: #16a34a; color: #fff; border: none; border-radius: 8px; font-size: 18px; font-weight: bold; cursor: pointer;">
          Confirmar Movimiento en Neon
        </button>
      </div>

      <!-- ========================================================= -->
      <!-- PESTAÑA 3: INFORME VIRTUAL DE TURNO (ADMINISTRACIÓN)      -->
      <!-- ========================================================= -->
      <div *ngIf="tab === 'informe'" style="background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
          <h3 style="margin: 0;">Informe Virtual de Turno (Puente Prep / Elab)</h3>
          <button (click)="cargarInforme()" style="padding: 8px 14px; background: #0284c7; color: #fff; border: none; border-radius: 6px; cursor: pointer;">
            Actualizar
          </button>
        </div>
        <div style="overflow-x: auto;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <thead>
              <tr style="background: #f1f5f9; text-align: left;">
                <th style="padding: 8px;">Fecha</th>
                <th style="padding: 8px;">Turno</th>
                <th style="padding: 8px;">Pauta</th>
                <th style="padding: 8px;">OP / Producto</th>
                <th style="padding: 8px;">Prog. (KG)</th>
                <th style="padding: 8px;">Entrada MP</th>
                <th style="padding: 8px;">Producido</th>
                <th style="padding: 8px;">Devuelto</th>
                <th style="padding: 8px;">Merma</th>
                <th style="padding: 8px;">Rend. %</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let r of informe" style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 8px;">{{ r.fecha | date:'dd/MM/yyyy' }}</td>
                <td style="padding: 8px;">{{ r.turno }}</td>
                <td style="padding: 8px;">{{ r.nombre_pauta }}</td>
                <td style="padding: 8px;"><b>{{ r.orden_produccion }}</b> - {{ r.nombre_producto }}</td>
                <td style="padding: 8px;">{{ r.kilos_programados }}</td>
                <td style="padding: 8px;">{{ r.kilos_entrada_mp }}</td>
                <td style="padding: 8px; font-weight: bold; color: #15803d;">{{ r.kilos_producidos }}</td>
                <td style="padding: 8px;">{{ r.kilos_devueltos_camara }}</td>
                <td style="padding: 8px; color: #b91c1c;">{{ r.kilos_merma }}</td>
                <td style="padding: 8px; font-weight: bold;">{{ r.rendimiento_pct }}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- ========================================================= -->
      <!-- PESTAÑA 4: DESPACHO DE PRODUCTO TERMINADO                 -->
      <!-- ========================================================= -->
      <div *ngIf="tab === 'despacho'" style="background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px;">
        <h3 style="margin-top: 0;">Registrar Despacho de PT</h3>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px;">
          <input [(ngModel)]="despacho.nro_despacho" placeholder="N° Despacho (ej. DESP-001)" style="padding: 10px;" />
          <input [(ngModel)]="despacho.cliente" placeholder="Cliente (ej. NEWREST)" style="padding: 10px;" />
          <input [(ngModel)]="despacho.nro_guia" placeholder="N° Guía" style="padding: 10px;" />
          <input [(ngModel)]="despacho.nro_factura" placeholder="N° Factura" style="padding: 10px;" />
          <input [(ngModel)]="despacho.patente_camion" placeholder="Patente Camión" style="padding: 10px;" />
          <input type="number" [(ngModel)]="despacho.temperatura_camion" placeholder="Temp. Camión (°C)" style="padding: 10px;" />
        </div>

        <h4 style="margin-top: 16px; margin-bottom: 8px;">Folio a Despachar</h4>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px;">
          <input [(ngModel)]="itemDespacho.nro_folio" placeholder="Folio / QR" style="padding: 10px;" />
          <input [(ngModel)]="itemDespacho.sku" placeholder="SKU" style="padding: 10px;" />
          <input [(ngModel)]="itemDespacho.nombre_producto" placeholder="Producto" style="padding: 10px;" />
          <input type="number" [(ngModel)]="itemDespacho.bultos" placeholder="Bultos / Cajas" style="padding: 10px;" />
          <input type="number" [(ngModel)]="itemDespacho.kilos_despachados" placeholder="Kilos" style="padding: 10px;" />
        </div>

        <button (click)="registrarDespacho()" [disabled]="cargando"
          style="margin-top: 16px; padding: 12px 24px; background: #7c3aed; color: #fff; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">
          Confirmar Despacho y Descontar Stock
        </button>
      </div>
    </div>
  `
})
export class PlantaPanelComponent implements OnInit, OnDestroy {
  @ViewChild('videoQR') videoQR?: ElementRef<HTMLVideoElement>;

  tab: 'pauta' | 'bascula' | 'informe' | 'despacho' = 'pauta';
  cargando = false;
  mensaje = '';
  esError = false;

  escaneandoQR = false;
  leyendoBascula = false;
  private streamQR: MediaStream | null = null;
  private qrInterval: any = null;

  camarasDestino = [
    { codigo: 'CAM-1', nombre: 'Cámara 1 (Congelado MP)' },
    { codigo: 'CAM-2', nombre: 'Cámara 2 (Congelado PT)' },
    { codigo: 'CAM-3', nombre: 'Cámara 3 (Maquila)' },
    { codigo: 'CAM-FRESCOS', nombre: 'Cámara Frescos / Mantención' },
    { codigo: 'TUNEL-1', nombre: 'Túnel de Congelado 1' },
    { codigo: 'TUNEL-2', nombre: 'Túnel de Congelado 2' },
    { codigo: 'ANTECAMARA', nombre: 'Antecámara / Despacho' }
  ];

  tiposPauta: any[] = [];
  pautas: any[] = [];
  informe: any[] = [];

  nuevaPauta: any = {
    tipo_pauta_codigo: 'CONGELADO_PRODEA', turno: 'DIA', area: 'ELABORACION',
    orden_produccion: '', sku: '', nombre_producto: '',
    tipo_propiedad: 'PROPIO', cliente_propietario: 'PRODEA',
    cantidad_solicitada: null, unidad_solicitada: 'KG', kilos_programados: null
  };

  tx: any = {
    etapa_codigo: 'CONSUMO_OP', nro_folio: '', orden_produccion: '',
    sku_producto: '', saldo_final: null, kilos_consumidos: null,
    camara_destino: '', maquina: '', dotacion_personas: null,
    minutos_duracion: null, responsable: ''
  };
  txExtra: any = { lote_aditivo: '', lote_film: '', lote_etiqueta: '' };

  despacho: any = {
    nro_despacho: '', cliente: '', tipo_propiedad: 'PROPIO',
    nro_guia: '', nro_factura: '', patente_camion: '', temperatura_camion: null
  };
  itemDespacho: any = { nro_folio: '', sku: '', nombre_producto: '', bultos: 0, kilos_despachados: null };

  ngOnInit() {
    this.cargarTiposPauta();
    this.cargarPautas();
  }

  ngOnDestroy() {
    this.detenerEscanerQR();
  }

  btnTab(activo: boolean) {
    return `padding: 10px 16px; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; background: ${activo ? '#0f172a' : '#e2e8f0'}; color: ${activo ? '#fff' : '#1e293b'};`;
  }

  alertaStyle(err: boolean) {
    return `padding: 12px; border-radius: 8px; margin-bottom: 14px; font-weight: bold; background: ${err ? '#fee2e2' : '#dcfce7'}; color: ${err ? '#991b1b' : '#166534'};`;
  }

  mostrar(msg: string, err = false) {
    this.mensaje = msg;
    this.esError = err;
  }

  sincronizarKilos() {
    if (this.nuevaPauta.unidad_solicitada === 'KG') {
      this.nuevaPauta.kilos_programados = this.nuevaPauta.cantidad_solicitada;
    }
  }

  async iniciarEscanerQR() {
    if (!('BarcodeDetector' in window)) {
      this.mostrar('Tu navegador no soporta escaneo QR nativo. Usa Chrome en Android o pistola USB/Bluetooth.', true);
      return;
    }
    try {
      this.escaneandoQR = true;
      this.streamQR = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setTimeout(() => {
        if (this.videoQR?.nativeElement) {
          this.videoQR.nativeElement.srcObject = this.streamQR;
          const detector = new (window as any).BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13'] });
          this.qrInterval = setInterval(async () => {
            if (!this.videoQR?.nativeElement) return;
            try {
              const codes = await detector.detect(this.videoQR.nativeElement);
              if (codes.length > 0) {
                this.tx.nro_folio = codes[0].rawValue;
                this.mostrar(`Folio escaneado: ${codes[0].rawValue}`);
                this.detenerEscanerQR();
              }
            } catch {}
          }, 400);
        }
      }, 100);
    } catch (e: any) {
      this.escaneandoQR = false;
      this.mostrar('No se pudo abrir la cámara: ' + e.message, true);
    }
  }

  detenerEscanerQR() {
    if (this.qrInterval) clearInterval(this.qrInterval);
    if (this.streamQR) this.streamQR.getTracks().forEach(t => t.stop());
    this.streamQR = null;
    this.escaneandoQR = false;
  }

  async leerFotoBascula(event: any) {
    const file: File = event.target.files?.[0];
    if (!file) return;
    this.leyendoBascula = true;
    this.mostrar('Comprimiendo y leyendo foto...');

    try {
      // 1. Achicar la foto a máx. 800px y comprimirla en JPEG para no colgar el celular
      const base64 = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(url);
          const max = 800;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          resolve(dataUrl.split(',')[1]);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error('No se pudo procesar la imagen'));
        };
        img.src = url;
      });

      // 2. Enviar con límite de 15 segundos para evitar que quede colgado
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const res = await fetch('/api/planta/leer-bascula', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType: 'image/jpeg' }),
        signal: controller.signal
      }).then(r => r.json()).finally(() => clearTimeout(timeout));

      if (!res.ok) throw new Error(res.error);
      this.tx.saldo_final = res.peso_kg;
      this.mostrar(`Peso leído: ${res.peso_kg} kg`);
    } catch (e: any) {
      const msg = e.name === 'AbortError'
        ? 'Tiempo agotado (15s). Intenta de nuevo.'
        : e.message;
      this.mostrar(msg, true);
    } finally {
      this.leyendoBascula = false;
      event.target.value = '';
    }
  }

  async cargarTiposPauta() {
    const res = await fetch('/api/pautas/tipos').then(r => r.json());
    if (res.ok) this.tiposPauta = res.tipos;
  }

  async cargarPautas() {
    const res = await fetch('/api/pautas').then(r => r.json());
    if (res.ok) this.pautas = res.pautas;
  }

  async cargarInforme() {
    const res = await fetch('/api/informes/turno').then(r => r.json());
    if (res.ok) this.informe = res.informe;
  }

  async guardarPauta() {
    this.cargando = true;
    try {
      const res = await fetch('/api/pautas', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.nuevaPauta)
      }).then(r => r.json());
      if (!res.ok) throw new Error(res.error);
      this.mostrar(`Orden ${res.pauta.orden_produccion} agregada a la pauta.`);
      this.nuevaPauta.orden_produccion = '';
      this.cargarPautas();
    } catch (e: any) {
      this.mostrar(e.message, true);
    } finally { this.cargando = false; }
  }

  seleccionarParaBascula(p: any) {
    this.tx.orden_produccion = p.orden_produccion;
    this.tx.sku_producto = p.sku;
    this.tab = 'bascula';
    this.mostrar(`Orden ${p.orden_produccion} cargada en báscula.`);
  }

  async registrarTransaccion() {
    this.cargando = true;
    try {
      const payload = { ...this.tx, metricas_extra: this.txExtra };
      const res = await fetch('/api/planta/transaccion', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(r => r.json());
      if (!res.ok) throw new Error(res.error);
      this.mostrar(`Movimiento registrado. Consumidos: ${res.kilos_consumidos} kg | Saldo: ${res.saldo_despues} kg (${res.nuevo_estado})`);
    } catch (e: any) {
      this.mostrar(e.message, true);
    } finally { this.cargando = false; }
  }

  async registrarDespacho() {
    this.cargando = true;
    try {
      const payload = { ...this.despacho, items: [this.itemDespacho] };
      const res = await fetch('/api/despachos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(r => r.json());
      if (!res.ok) throw new Error(res.error);
      this.mostrar(`Despacho ${res.despacho.nro_despacho} registrado (${res.items_procesados} folio descontado).`);
    } catch (e: any) {
      this.mostrar(e.message, true);
    } finally { this.cargando = false; }
  }
}
