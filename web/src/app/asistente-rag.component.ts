import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ConocimientoService, FuenteRag } from './conocimiento.service';

interface MensajeChat {
  rol: 'usuario' | 'asistente';
  texto: string;
  modelo?: string;
  fuentes?: FuenteRag[];
  hora: string;
}

@Component({
  selector: 'app-asistente-rag',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="rag-container">
      <div class="rag-header">
        <div>
          <h2>Asistente Técnico IA · PlantaFlow</h2>
          <p class="subtitle">Motor RAG con Gemini 4 Neon · Respuestas basadas en manuales y recetas oficiales</p>
        </div>
        <div class="tabs">
          <button [class.active]="tab() === 'chat'" (click)="tab.set('chat')">💬 Consultar IA</button>
          <button [class.active]="tab() === 'ingesta'" (click)="tab.set('ingesta')">📄 Ingestar (ADMIN)</button>
        </div>
      </div>

      <!-- TAB 1: CHAT ASISTENTE IA -->
      @if (tab() === 'chat') {
        <div class="chat-panel">
          <div class="chat-messages">
            @if (mensajes().length === 0) {
              <div class="empty-state">
                <p>Pregunta sobre recetas de marinado, tiempos de tumbling, temperaturas de cámara o protocolos HACCP.</p>
                <div class="quick-chips">
                  <button (click)="usarEjemplo('¿Cuál es la temperatura máxima del marinado de pollo y cuánto dura el tumbling?')">
                    🌡️ Marinado Pollo Clásico
                  </button>
                  <button (click)="usarEjemplo('¿Qué debo hacer si un pallet llega a 6 grados Celsius a recepción?')">
                    ❄️ Protocolo Cadena de Frío
                  </button>
                </div>
              </div>
            }

            @for (m of mensajes(); track $index) {
              <div class="msg" [class.user]="m.rol === 'usuario'" [class.bot]="m.rol === 'asistente'">
                <div class="msg-meta">
                  <strong>{{ m.rol === 'usuario' ? 'Tú' : 'PlantaFlow IA' }}</strong>
                  @if (m.modelo) { <span class="badge-model">{{ m.modelo }}</span> }
                  <span class="time">{{ m.hora }}</span>
                </div>
                <div class="msg-body" [innerHTML]="formatearTexto(m.texto)"></div>

                @if (m.fuentes && m.fuentes.length > 0) {
                  <div class="sources">
                    <span class="sources-title">Fuentes consultadas:</span>
                    <div class="source-chips">
                      @for (f of m.fuentes; track f.id) {
                        <span class="source-chip">
                          {{ f.titulo }} · {{ f.fuente || f.categoria }} ({{ f.score_hibrido }})
                        </span>
                      }
                    </div>
                  </div>
                }
              </div>
            }

            @if (cargando()) {
              <div class="msg bot loading">Consultando base vectorial y generando respuesta con Gemini 4 Neon...</div>
            }
          </div>

          <form class="chat-input-bar" (ngSubmit)="enviarPregunta()">
            <select [(ngModel)]="categoriaFiltro" name="categoriaFiltro" class="cat-select">
              <option value="TODAS">Todas las áreas</option>
              <option value="RECETA">Recetas</option>
              <option value="CALIDAD">Calidad / HACCP</option>
              <option value="PRODUCCION">Producción</option>
              <option value="DESPACHO">Despacho</option>
            </select>
            <input
              type="text"
              [(ngModel)]="preguntaInput"
              name="preguntaInput"
              placeholder="Escribe tu consulta técnica..."
              [disabled]="cargando()"
              required
            />
            <button type="submit" [disabled]="cargando() || !preguntaInput.trim()">Enviar</button>
          </form>
        </div>
      }

      <!-- TAB 2: INGESTA ADMIN -->
      @if (tab() === 'ingesta') {
        <div class="ingesta-panel">
          @if (!adminToken()) {
            <form class="card-form" (ngSubmit)="iniciarSesionAdmin()">
              <h3>Acceso Administrador</h3>
              <p class="hint">Inicia sesión con tu cuenta ADMIN para vectorizar nuevos manuales o recetas.</p>
              <input type="email" [(ngModel)]="adminEmail" name="adminEmail" placeholder="roberto@plantaflow.cl" required />
              <input type="password" [(ngModel)]="adminPass" name="adminPass" placeholder="Contraseña" required />
              <button type="submit" [disabled]="cargando()">Ingresar como ADMIN</button>
              @if (estadoIngesta()) { <p class="status-msg">{{ estadoIngesta() }}</p> }
            </form>
          } @else {
            <form class="card-form" (ngSubmit)="subirDocumento()">
              <div class="form-top">
                <h3>Nuevo Documento de Conocimiento</h3>
                <button type="button" class="btn-link" (click)="adminToken.set('')">Cerrar sesión ADMIN</button>
              </div>
              <input type="text" [(ngModel)]="docTitulo" name="docTitulo" placeholder="Título (ej. Receta Marinado Cerdo BBQ)" required />
              <div class="row-2">
                <select [(ngModel)]="docCategoria" name="docCategoria">
                  <option value="RECETA">RECETA</option>
                  <option value="CALIDAD">CALIDAD</option>
                  <option value="PRODUCCION">PRODUCCION</option>
                  <option value="DESPACHO">DESPACHO</option>
                  <option value="GENERAL">GENERAL</option>
                </select>
                <input type="text" [(ngModel)]="docFuente" name="docFuente" placeholder="Fuente (ej. Manual Producción v2)" required />
              </div>
              <textarea
                [(ngModel)]="docContenido"
                name="docContenido"
                rows="6"
                placeholder="Pega aquí el contenido técnico, porcentajes, temperaturas o procedimiento..."
                required
              ></textarea>
              <button type="submit" [disabled]="cargando()">Vectorizar y Guardar en Base IA</button>
              @if (estadoIngesta()) { <p class="status-msg">{{ estadoIngesta() }}</p> }
            </form>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .rag-container { max-width: 920px; margin: 1rem auto; padding: 1rem; font-family: system-ui, sans-serif; color: #1e293b; }
    .rag-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1rem; }
    .rag-header h2 { margin: 0; font-size: 1.35rem; color: #0f172a; }
    .subtitle { margin: 0.2rem 0 0; font-size: 0.85rem; color: #64748b; }
    .tabs { display: flex; gap: 0.5rem; }
    .tabs button { padding: 0.5rem 0.9rem; border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; cursor: pointer; font-weight: 600; }
    .tabs button.active { background: #0f172a; color: #fff; border-color: #0f172a; }
    .chat-panel { border: 1px solid #e2e8f0; border-radius: 12px; background: #f8fafc; overflow: hidden; display: flex; flex-direction: column; min-height: 460px; }
    .chat-messages { flex: 1; padding: 1rem; overflow-y: auto; display: flex; flex-direction: column; gap: 0.85rem; max-height: 520px; }
    .empty-state { text-align: center; padding: 2rem 1rem; color: #475569; }
    .quick-chips { display: flex; justify-content: center; flex-wrap: wrap; gap: 0.5rem; margin-top: 1rem; }
    .quick-chips button { padding: 0.5rem 0.85rem; border: 1px solid #cbd5e1; background: #fff; border-radius: 999px; cursor: pointer; font-size: 0.85rem; }
    .msg { padding: 0.85rem 1rem; border-radius: 10px; max-width: 88%; line-height: 1.45; white-space: pre-wrap; }
    .msg.user { align-self: flex-end; background: #0f172a; color: #fff; }
    .msg.bot { align-self: flex-start; background: #fff; border: 1px solid #e2e8f0; }
    .msg.loading { font-style: italic; color: #64748b; }
    .msg-meta { display: flex; align-items: center; gap: 0.5rem; font-size: 0.75rem; margin-bottom: 0.35rem; opacity: 0.8; }
    .badge-model { background: #e0f2fe; color: #0369a1; padding: 0.1rem 0.45rem; border-radius: 999px; font-weight: 600; }
    .sources { margin-top: 0.65rem; padding-top: 0.5rem; border-top: 1px dashed #e2e8f0; }
    .sources-title { font-size: 0.75rem; font-weight: 600; color: #475569; display: block; margin-bottom: 0.35rem; }
    .source-chips { display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .source-chip { font-size: 0.72rem; background: #f1f5f9; color: #334155; padding: 0.2rem 0.5rem; border-radius: 6px; border: 1px solid #e2e8f0; }
    .chat-input-bar { display: flex; gap: 0.5rem; padding: 0.75rem; background: #fff; border-top: 1px solid #e2e8f0; flex-wrap: wrap; }
    .cat-select { padding: 0.6rem; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; }
    .chat-input-bar input { flex: 1; min-width: 200px; padding: 0.6rem 0.8rem; border: 1px solid #cbd5e1; border-radius: 8px; }
    .chat-input-bar button { padding: 0.6rem 1.2rem; background: #2563eb; color: #fff; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; }
    .chat-input-bar button:disabled { opacity: 0.5; cursor: not-allowed; }
    .card-form { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 1.25rem; display: flex; flex-direction: column; gap: 0.75rem; }
    .card-form input, .card-form select, .card-form textarea { padding: 0.65rem; border: 1px solid #cbd5e1; border-radius: 8px; font-family: inherit; }
    .card-form button[type="submit"] { padding: 0.7rem; background: #0f172a; color: #fff; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; }
    .row-2 { display: grid; grid-template-columns: 1fr 2fr; gap: 0.5rem; }
    .form-top { display: flex; justify-content: space-between; align-items: center; }
    .btn-link { background: none; border: none; color: #dc2626; cursor: pointer; font-size: 0.85rem; text-decoration: underline; }
    .hint { margin: 0; font-size: 0.85rem; color: #64748b; }
    .status-msg { margin: 0; font-size: 0.9rem; font-weight: 600; color: #0f766e; }
  `],
})
export class AsistenteRagComponent {
  private conocimiento = inject(ConocimientoService);

  tab = signal<'chat' | 'ingesta'>('chat');
  mensajes = signal<MensajeChat[]>([]);
  cargando = signal(false);

  preguntaInput = '';
  categoriaFiltro = 'TODAS';

  adminToken = signal('');
  adminEmail = 'roberto@plantaflow.cl';
  adminPass = '';
  docTitulo = '';
  docCategoria = 'RECETA';
  docFuente = '';
  docContenido = '';
  estadoIngesta = signal('');

  usarEjemplo(texto: string) {
    this.preguntaInput = texto;
    this.enviarPregunta();
  }

  enviarPregunta() {
    const q = this.preguntaInput.trim();
    if (!q || this.cargando()) return;

    const hora = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.mensajes.update((arr) => [...arr, { rol: 'usuario', texto: q, hora }]);
    this.preguntaInput = '';
    this.cargando.set(true);

    this.conocimiento.preguntar(q, this.categoriaFiltro).subscribe({
      next: (res) => {
        this.mensajes.update((arr) => [
          ...arr,
          {
            rol: 'asistente',
            texto: res.respuesta,
            modelo: res.modelo,
            fuentes: res.fuentes,
            hora: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        this.cargando.set(false);
      },
      error: (err) => {
        this.mensajes.update((arr) => [
          ...arr,
          {
            rol: 'asistente',
            texto: `Error al consultar la API: ${err?.error?.error || err.message}`,
            hora: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        this.cargando.set(false);
      },
    });
  }

  iniciarSesionAdmin() {
    this.cargando.set(true);
    this.estadoIngesta.set('');
    this.conocimiento.loginAdmin(this.adminEmail, this.adminPass).subscribe({
      next: (res) => {
        this.adminToken.set(res.token);
        this.adminPass = '';
        this.cargando.set(false);
      },
      error: (err) => {
        this.estadoIngesta.set(`Error de acceso: ${err?.error?.error || 'Credenciales inválidas'}`);
        this.cargando.set(false);
      },
    });
  }

  subirDocumento() {
    this.cargando.set(true);
    this.estadoIngesta.set('Vectorizando documento con Gemini...');
    this.conocimiento
      .ingestar(
        {
          titulo: this.docTitulo,
          categoria: this.docCategoria,
          fuente: this.docFuente,
          contenido: this.docContenido,
        },
        this.adminToken()
      )
      .subscribe({
        next: (res) => {
          this.estadoIngesta.set(`✅ Guardado: ${res.titulo} (${res.chunks_creados} fragmento/s vectorizados).`);
          this.docTitulo = '';
          this.docFuente = '';
          this.docContenido = '';
          this.cargando.set(false);
        },
        error: (err) => {
          this.estadoIngesta.set(`❌ Error: ${err?.error?.error || err.message}`);
          this.cargando.set(false);
        },
      });
  }

  formatearTexto(texto: string): string {
    if (!texto) return '';
    return texto
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/^\* /gm, '• ')
      .replace(/\n/g, '<br>');
  }
}
