import { Component, OnInit, NgZone, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RecepcionExcelService, RecepcionMP } from './recepcion-excel.service';

@Component({
  selector: 'app-recepciones',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="contenedor">
      <div class="barra-superior">
        <h2>📦 Recepción de Materia Prima (REG. POE-48)</h2>
        <div class="controles">
          <input type="date" [ngModel]="fechaFiltro()" (ngModelChange)="fechaFiltro.set($event)" />
          <button class="btn-sec" (click)="cargarDatos(true)" [disabled]="cargando()">
            {{ cargando() ? 'Cargando...' : '🔄 Actualizar' }}
          </button>
          <button class="btn-excel" (click)="descargarHoja()" [disabled]="filtrados().length === 0">
            📥 Excel Hoja (POE-48)
          </button>
          <button class="btn-excel" (click)="descargarInforme()" [disabled]="filtrados().length === 0">
            📊 Excel Informe
          </button>
        </div>
      </div>

      <!-- Resumen rápido -->
      <div class="resumen">
        <div class="kpi"><span>Registros / Palets</span><strong>{{ filtrados().length }}</strong></div>
        <div class="kpi"><span>Total Cajas</span><strong>{{ totalCajas() | number:'1.0-0' }}</strong></div>
        <div class="kpi"><span>Total Kilos Netos</span><strong>{{ totalKilos() | number:'1.2-2' }} kg</strong></div>
      </div>

      <!-- Pestañas -->
      <div class="tabs">
        <button [class.activa]="vista() === 'hoja'" (click)="vista.set('hoja')">Hoja Recepción (Detalle)</button>
        <button [class.activa]="vista() === 'informe'" (click)="vista.set('informe')">Informe Recepción (Resumen)</button>
      </div>

      <!-- Tabla Hoja Recepción -->
      @if (vista() === 'hoja') {
        <div class="tabla-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th><th>Folio</th><th>Producto</th><th>Proveedor</th>
                <th>Envase</th><th>Faena</th><th>Factura/Guía</th>
                <th class="num">Cajas</th><th class="num">Bruto</th><th class="num">Neto (kg)</th>
              </tr>
            </thead>
            <tbody>
              @for (r of filtrados(); track r.id) {
                <tr>
                  <td>{{ r.fechaRecepcion }}</td>
                  <td>{{ r.nroFolio }}</td>
                  <td>{{ r.nombreProducto }}</td>
                  <td>{{ r.proveedor }}</td>
                  <td>{{ r.envase }}</td>
                  <td>{{ r.fechaFaena }}</td>
                  <td>{{ r.nroFacturaGuia }}</td>
                  <td class="num">{{ r.nroBultos | number:'1.0-0' }}</td>
                  <td class="num">{{ r.pesoBruto | number:'1.2-2' }}</td>
                  <td class="num"><strong>{{ r.pesoNeto | number:'1.2-2' }}</strong></td>
                </tr>
              } @empty {
                <tr><td colspan="10" class="vacio">No hay recepciones para la fecha seleccionada.</td></tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Tabla Informe Resumen -->
      @if (vista() === 'informe') {
        <div class="tabla-wrap">
          <table>
            <thead>
              <tr>
                <th>Producto</th><th>Proveedor</th><th>Envase</th>
                <th class="num">Palets</th><th class="num">Total Cajas</th><th class="num">Total Neto (kg)</th>
              </tr>
            </thead>
            <tbody>
              @for (item of resumenAgrupado(); track item.clave) {
                <tr>
                  <td>{{ item.producto }}</td>
                  <td>{{ item.proveedor }}</td>
                  <td>{{ item.envase }}</td>
                  <td class="num">{{ item.palets }}</td>
                  <td class="num">{{ item.cajas | number:'1.0-0' }}</td>
                  <td class="num"><strong>{{ item.pesoNeto | number:'1.2-2' }}</strong></td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="vacio">Sin datos para resumir.</td></tr>
              }
            </tbody>
          </table>
        </div>
      }

      <!-- Módulo Chat IA con Voz -->
      <div class="chat-box">
        <div class="chat-header">
          <h3>🤖 Asistente IA de Recepciones</h3>
          <div class="voz-controles">
            <button
              class="btn-sec"
              (click)="alternarVoz()"            >
              {{ vozActiva() ? '🔊 Respuesta con voz: ON' : '🔇 Respuesta con voz: OFF' }}
            </button>
            @if (hablando()) {

              <button class="btn-stop" (click)="detenerAudio()">⏹️ Silenciar</button>
            }
          </div>
        </div>

        <div class="chat-input">
          <button
            class="btn-mic"
            [class.escuchando]="escuchando()"
            (click)="alternarMicrofono()"
            [disabled]="consultandoIA()"
            title="Dictar pregunta por voz"
          >
            {{ escuchando() ? '🔴 Escuchando...' : '🎤 Hablar' }}
          </button>
          <input
            type="text"
            [(ngModel)]="preguntaIA"
            (keyup.enter)="consultarIA()"
            placeholder="Ej: ¿Cuántos kilos de cogote llegaron el 27 de noviembre?"
          />
          <button class="btn-ia" (click)="consultarIA()" [disabled]="consultandoIA()">
            {{ consultandoIA() ? 'Calculando...' : 'Preguntar' }}
          </button>
        </div>

        @if (respuestaIA()) {
          <div class="chat-respuesta">{{ respuestaIA() }}</div>
        }
      </div>
    </div>
  `,
  styles: [`
    .contenedor { padding: 16px; font-family: Arial, sans-serif; max-width: 1280px; margin: auto; }
    .barra-superior { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; }
    .controles { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    input[type="date"], input[type="text"] { padding: 8px 10px; border: 1px solid #ccc; border-radius: 6px; }
    button { padding: 8px 14px; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; }
    .btn-sec { background: #e2e8f0; color: #1e293b; }
    .btn-excel { background: #1d6f42; color: #fff; }
    .btn-ia { background: #1f4e78; color: #fff; }
    .btn-mic { background: #0f766e; color: #fff; }
    .btn-mic.escuchando { background: #dc2626; animation: pulso 1.2s infinite; }
    .btn-stop { background: #dc2626; color: #fff; }
    @keyframes pulso { 0%, 100% { opacity: 1; } 50% { opacity: 0.65; } }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    .resumen { display: flex; gap: 16px; margin-bottom: 16px; flex-wrap: wrap; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 18px; min-width: 160px; }
    .kpi span { display: block; font-size: 12px; color: #64748b; }
    .kpi strong { font-size: 20px; color: #0f172a; }
    .tabs { display: flex; gap: 8px; margin-bottom: 12px; }
    .tabs button { background: #f1f5f9; color: #334155; }
    .tabs button.activa { background: #1f4e78; color: #fff; }
    .tabla-wrap { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; }
    th { background: #d9e1f2; color: #000; }
    .num { text-align: right; }
    .vacio { text-align: center; padding: 20px; color: #64748b; }
    .chat-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; }
    .chat-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
    .chat-header h3 { margin: 0; }
    .voz-controles { display: flex; gap: 8px; }
    .chat-input { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .chat-input input { flex: 1; min-width: 220px; }
    .chat-respuesta { margin-top: 12px; padding: 12px; background: #fff; border-left: 4px solid #1f4e78; white-space: pre-wrap; line-height: 1.4; }
  `]
})
export class RecepcionesComponent implements OnInit {
  recepciones = signal<RecepcionMP[]>([]);
  fechaFiltro = signal<string>('');
  vista = signal<'hoja' | 'informe'>('hoja');
  cargando = signal<boolean>(false);

  preguntaIA = '';
  respuestaIA = signal<string>('');
  consultandoIA = signal<boolean>(false);

  // Estados de voz
  escuchando = signal<boolean>(false);
  vozActiva = signal<boolean>(true);
  hablando = signal<boolean>(false);
  private recognition: any = null;

  filtrados = computed(() => {
    const fecha = this.fechaFiltro();
    const lista = this.recepciones();
    if (!fecha) return lista.slice(-100);
    return lista.filter(r => String(r.fechaRecepcion).slice(0, 10) === fecha);
  });

  totalCajas = computed(() =>
    this.filtrados().reduce((acc, r) => acc + Number(r.nroBultos || 0), 0)
  );

  totalKilos = computed(() =>
    this.filtrados().reduce((acc, r) => acc + Number(r.pesoNeto || 0), 0)
  );

  resumenAgrupado = computed(() => {
    const mapa = new Map<string, any>();
    this.filtrados().forEach(r => {
      const clave = `${r.nombreProducto}|${r.proveedor}|${r.envase}`;
      const actual = mapa.get(clave) || {
        clave, producto: r.nombreProducto, proveedor: r.proveedor,
        envase: r.envase, palets: 0, cajas: 0, pesoNeto: 0
      };
      actual.palets += 1;
      actual.cajas += Number(r.nroBultos || 0);
      actual.pesoNeto += Number(r.pesoNeto || 0);
      mapa.set(clave, actual);
    });
    return Array.from(mapa.values());
  });

  constructor(private excelService: RecepcionExcelService, private ngZone: NgZone) {}

  ngOnInit() {
    this.cargarDatos();
  }

  async cargarDatos(forzar = false) {
    this.cargando.set(true);
    try {
      const url = forzar ? '/api/recepciones?refresh=true' : '/api/recepciones';
      const resp = await fetch(url);
      const json = await resp.json();
      if (json.ok) {
        this.recepciones.set(json.data);
        if (!this.fechaFiltro() && json.data.length > 0) {
          const ultimaFecha = String(json.data[json.data.length - 1].fechaRecepcion).slice(0, 10);
          this.fechaFiltro.set(ultimaFecha);
        }
      }
    } finally {
      this.cargando.set(false);
    }
  }

  descargarHoja() {
    this.excelService.descargarHojaRecepcionPOE48(this.filtrados(), this.fechaFiltro() || 'TODOS');
  }

  descargarInforme() {
    this.excelService.descargarInformeRecepcion(this.filtrados(), this.fechaFiltro() || 'TODOS');
  }

 private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];

  async alternarMicrofono() {
    // Si ya está grabando, detenemos para enviar el audio directo a Gemini
    if (this.escuchando() && this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.stop();
      return;
    }

    this.detenerAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      this.audioChunks = [];
      this.mediaRecorder = new MediaRecorder(stream, { mimeType });

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.audioChunks.push(e.data);
      };

      this.mediaRecorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(this.audioChunks, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = String(reader.result || '').split(',')[1] || '';
          this.ngZone.run(() => {
            this.escuchando.set(false);
            this.enviarAudioIA(base64, mimeType);
          });
        };
        reader.readAsDataURL(blob);
      };

      this.mediaRecorder.start();
      this.ngZone.run(() => {
        this.escuchando.set(true);
        this.respuestaIA.set('🎙️ Grabando... habla tranquilo y vuelve a presionar el botón para enviar.');
      });
    } catch (err: any) {
      this.ngZone.run(() => {
        this.escuchando.set(false);
        this.respuestaIA.set(`Error de micrófono: ${err?.message || 'permiso denegado'}`);
      });
    }
  }

  async enviarAudioIA(audioBase64: string, mimeType: string) {
    if (!audioBase64) return;
    this.consultandoIA.set(true);
    this.respuestaIA.set('🤖 Escuchando y consultando base de datos...');
    try {
      const resp = await fetch('/api/ia/recepcion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType })
      });
      const json = await resp.json();
      const textoRespuesta = json.ok ? json.respuesta : `Error: ${json.error}`;
      this.respuestaIA.set(textoRespuesta);
      if (json.ok) this.leerEnVozAlta(textoRespuesta);
    } catch (err: any) {
      this.respuestaIA.set(`Error de conexión: ${err?.message || err}`);
    } finally {
      this.consultandoIA.set(false);
    }
  }

  leerEnVozAlta(texto: string) {
    if (!this.vozActiva() || !('speechSynthesis' in window)) return;
    this.detenerAudio();

    // Prepara el texto para que suene humano al hablar
    const textoHablado = texto
      .replace(/[*#_~`>]/g, '')                       // Quita símbolos de Markdown
      .replace(/-{2,}/g, ' ')                         // Quita líneas separadoras ---
      .replace(/(\d)\.(?=\d{3}(?:[,\s]|$))/g, '$1')   // Quita puntos de miles (1.814 -> 1814)
      .replace(/,(\d+)/g, (_, dec) => {               // Convierte decimales (,40 -> " coma 4", ,00 -> "")
        const limpio = dec.replace(/0+$/, '');
        return limpio ? ` coma ${limpio}` : '';
      })
      .replace(/\bkg\b/gi, 'kilos')                   // "kg" -> "kilos"
      .replace(/\bS\/P\b/gi, 'sin piel')              // "S/P" -> "sin piel"
      .replace(/\bDESH\b/gi, 'deshuesado')            // "DESH" -> "deshuesado"
      .replace(/\bCONG\b/gi, 'congelado');            // "CONG" -> "congelado"

    const utterance = new SpeechSynthesisUtterance(textoHablado);
    utterance.lang = 'es-CL';
    utterance.rate = 1.02; // Ritmo natural

    // Si Chrome tiene una voz de Google en español, la elige (suena mucho más humana)
    const voces = window.speechSynthesis.getVoices();
    const vozNatural =
      voces.find((v) => v.lang.startsWith('es') && v.name.includes('Google')) ||
      voces.find((v) => v.lang.startsWith('es'));
    if (vozNatural) utterance.voice = vozNatural;

    window.speechSynthesis.speak(utterance);
  }
alternarVoz() {
  this.vozActiva.set(!this.vozActiva());
  if (!this.vozActiva()) {
    this.detenerAudio();
  }
}
  detenerAudio() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.hablando.set(false);
  }

  async consultarIA() {
    if (!this.preguntaIA.trim()) return;
    this.detenerAudio();
    this.consultandoIA.set(true);
    this.respuestaIA.set('');
    try {
      const resp = await fetch('/api/ia/recepcion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pregunta: this.preguntaIA })
      });
      const json = await resp.json();
      const textoRespuesta = json.ok ? json.respuesta : `Error: ${json.error}`;
      this.respuestaIA.set(textoRespuesta);
      if (json.ok) {
        this.leerEnVozAlta(textoRespuesta);
      }
    } catch (e: any) {
      this.respuestaIA.set(`Error de conexión: ${e.message}`);
    } finally {
      this.consultandoIA.set(false);
    }
  }
}
