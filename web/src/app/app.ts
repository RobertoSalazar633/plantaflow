import { Component, OnInit, NgZone, signal, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RecepcionesComponent } from './recepciones.component';
import { RecepcionOcComponent } from './recepcion-oc.component';
import { PautaSmuComponent } from './pauta-smu.component';
import { LoginComponent } from './login.component';
import { AuthService, RolUsuario } from './auth.service';
import { PautaCongeladoComponent } from './pauta-congelado.component';
import { TrazabilidadComponent } from './trazabilidad.component';
import { CamarasComponent } from './camaras.component';
import { DespachosComponent } from './despachos.component';
import { AsistenteRagComponent } from './asistente-rag.component';
import { OrdenesProduccionComponent } from './ordenes-produccion.component';
import { PautaProgramadaComponent } from './pauta-programada.component';
import { PlantaPanelComponent } from './planta-panel.component';
import { PoeRegistrosComponent } from './poe-registros.component';
import { TarjeteroPlantaComponent } from './tarjetero-planta/tarjetero-planta.component';

export type RegistroHoja = Record<string, string | number>;

export interface ItemInventario {
  codigo: string;
  nombre: string;
  categoria: 'Materia Prima' | 'Insumo';
  ubicacion: string;
  stock: number;
  unidad: string;
}

export interface IngredienteReceta {
  codigo: string;
  nombre: string;
  cantidadPorCaja: number;
  unidad: string;
}

export interface RecetaProducto {
  id: string;
  nombre: string;
  rendimientoKgCaja: number;
  ingredientes: IngredienteReceta[];
}

export interface Pedido {
  id: string;
  cliente: string;
  productoId: string;
  productoNombre: string;
  cajas: number;
  fechaEntrega: string;
  estado: 'Recibido' | 'Programado en Planta' | 'Producido / Listo' | 'Despachado';
}

export interface OrdenEjecutada {
  id: string;
  pedidoOrigen: string;
  cliente: string;
  hora: string;
  producto: string;
  cajas: number;
  consumoDetalle: string;
}

type VistaERP =
  | 'resumen'
  | 'sheet-productos'
  | 'sheet-produccion'
  | 'sheet-despachos'
  | 'recepciones'
  | 'recepcion-oc'
  | 'pedidos'
  | 'produccion'
  | 'pauta-smu'
  | 'pauta-congelado'
  | 'pauta-smu-vacuno'
  | 'pauta-tottus'
  | 'pauta-frescos'
  | 'trazabilidad'
  | 'bodega'
  | 'recetas'
  | 'calidad'
  | 'inventario-online'
  | 'camaras-3d'
  | 'despachos'
  | 'asistente-ia';

type GrupoMenu = 'recepcion' | 'produccion' | 'calidad' | 'bodega' | 'sheets';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RecepcionesComponent,
    PautaSmuComponent,
    PautaCongeladoComponent,
    TrazabilidadComponent,
    CamarasComponent,
    DespachosComponent,
    AsistenteRagComponent,
    OrdenesProduccionComponent,
    PautaProgramadaComponent,
    PlantaPanelComponent,
    RecepcionOcComponent,
    TarjeteroPlantaComponent,
    PoeRegistrosComponent,
    LoginComponent
  ],
  styles: `
    :host { display: block; font-family: system-ui, -apple-system, sans-serif; color: #0f172a; }
    .loading-screen { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #0f172a; color: #e2e8f0; font-size: 16px; font-weight: 600; }
    .layout { display: flex; min-height: 100vh; background: #f1f5f9; }
    .sidebar { width: 275px; background: #0f172a; color: #e2e8f0; display: flex; flex-direction: column; flex-shrink: 0; overflow-y: auto; }
    .brand { padding: 18px 20px; border-bottom: 1px solid #1e293b; }
    .brand h1 { margin: 0; font-size: 16px; color: #fff; letter-spacing: .5px; }
    .brand span { font-size: 12px; color: #38bdf8; }

    .nav-accordion { display: flex; align-items: center; justify-content: space-between; padding: 11px 18px; font-size: 11.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: .6px; cursor: pointer; user-select: none; border-top: 1px solid #1e293b; transition: background 0.15s, color 0.15s; }
    .nav-accordion:hover { background: #1e293b; color: #fff; }
    .nav-accordion .chevron { font-size: 12px; transition: transform 0.2s ease; }
    .nav-accordion.open .chevron { transform: rotate(90deg); color: #38bdf8; }
    .nav-items { background: #0b1120; padding: 4px 0; }

    .nav-btn { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 18px 9px 22px; color: #cbd5e1; cursor: pointer; font-size: 13px; border-left: 3px solid transparent; transition: background 0.15s; }
    .nav-btn:hover { background: #1e293b; color: #fff; }
    .nav-btn.active { background: #1e293b; color: #fff; border-left-color: #3b82f6; font-weight: 600; }
    .nav-btn.top-level { padding-left: 18px; }

    .pill { background: #334155; color: #f8fafc; border-radius: 999px; padding: 2px 7px; font-size: 10.5px; font-weight: 700; }
    .pill.green { background: rgba(148, 163, 184, 0.22); color: #cbd5e1; }
    .pill.pronto { background: #334155; color: #94a3b8; font-weight: 600; }
    .dot-hoy { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #22c55e; margin-right: 4px; box-shadow: 0 0 6px #22c55e; }

    .side-footer { margin-top: auto; padding: 16px 18px; border-top: 1px solid #1e293b; font-size: 12px; color: #94a3b8; line-height: 1.6; }
    .rol-tag { display: inline-block; background: #1e293b; color: #38bdf8; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; text-transform: uppercase; margin-top: 4px; }
    .btn-logout { width: 100%; margin-top: 10px; padding: 7px; border: 1px solid #334155; background: #1e293b; color: #f87171; border-radius: 6px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .btn-logout:hover { background: #dc2626; color: #fff; border-color: #dc2626; }

    .main { flex: 1; padding: 26px 30px 90px; overflow-x: auto; }
    .topbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 20px; }
    .topbar h2 { margin: 4px 0 0; font-size: 22px; }
    .tag-sec { font-size: 11px; font-weight: 700; color: #2563eb; text-transform: uppercase; }
    .sync-bar { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 10px 14px; border-radius: 8px; font-size: 13px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 22px; }
    .kpi { background: #fff; border-radius: 12px; padding: 18px; box-shadow: 0 1px 3px rgba(0,0,0,.07); border-left: 4px solid #2563eb; cursor: pointer; }
    .kpi.green { border-left-color: #16a34a; }
    .kpi.amber { border-left-color: #d97706; }
    .kpi.teal { border-left-color: #0d9488; }
    .kpi-label { font-size: 12px; color: #64748b; font-weight: 600; display: flex; align-items: center; gap: 6px; }
    .kpi-val { font-size: 28px; font-weight: 800; margin: 6px 0 2px; color: #0f172a; }
    .kpi-sub { font-size: 12px; color: #64748b; }
    .card { background: #fff; border-radius: 12px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,.07); margin-bottom: 20px; }
    .card h3 { margin: 0 0 14px; font-size: 16px; }
    .toolbar { display: flex; gap: 10px; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-bottom: 14px; }
    .input { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; }
    .btn { border: none; border-radius: 6px; padding: 8px 14px; font-size: 13px; font-weight: 600; cursor: pointer; background: #2563eb; color: #fff; }
    .btn.green { background: #16a34a; color: #fff; }
    .btn.amber { background: #d97706; }
    .btn.slate { background: #e2e8f0; color: #1e293b; }
    .btn-sm { padding: 5px 9px; font-size: 12px; margin-right: 4px; }
    .table-wrap { overflow-x: auto; max-height: 540px; overflow-y: auto; border: 1px solid #e2e8f0; border-radius: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { position: sticky; top: 0; background: #f8fafc; text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 700; white-space: nowrap; }
    td { padding: 9px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    tr:hover td { background: #f8fafc; }
    .badge { padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; }
    .b-recibido { background: #dbeafe; color: #1d4ed8; }
    .b-programado { background: #fef3c7; color: #b45309; }
    .b-listo { background: #dcfce7; color: #15803d; }
    .b-despachado { background: #e2e8f0; color: #475569; }
    .empty { padding: 28px; text-align: center; color: #64748b; font-size: 14px; }

    .mobile-menu-btn { display: none; background: #0f172a; color: #fff; border: none; padding: 8px 12px; border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 14px; }
    .sidebar-backdrop { display: none; }
    @media (max-width: 768px) {
      .mobile-menu-btn { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 8px; }
      .sidebar { position: fixed; top: 0; left: 0; bottom: 0; z-index: 1000; transform: translateX(-100%); transition: transform 0.25s ease; }
      .sidebar.open { transform: translateX(0); }
      .sidebar-backdrop.open { display: block; position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55); z-index: 999; }
      .main { padding: 14px 12px 90px; width: 100%; box-sizing: border-box; }
    }
  `,
  template: `
    @if (auth.cargando()) {
      <div class="loading-screen">Cargando SISTEMA ERP PLANTA...</div>
    } @else if (!auth.usuario()) {
      <app-login></app-login>
    } @else {
      <div class="layout">
        <div class="sidebar-backdrop" [class.open]="menuAbierto()" (click)="menuAbierto.set(false)"></div>

        <!-- MENÚ LATERAL EXPANDIBLE -->
        <aside class="sidebar" [class.open]="menuAbierto()">
          <div class="brand">
            <h1>PLANTAFLOW ERP</h1>
            <span>Planificación e Inventario</span>
          </div>

          <!-- PANEL GENERAL -->
          @if (puedeVer('resumen')) {
            <div class="nav-btn top-level" [class.active]="vista() === 'resumen'" (click)="cambiarVista('resumen')">
              <span>📊 Resumen Operativo</span>
            </div>
          }

          <!-- GRUPO: RECEPCIÓN -->
          @if (puedeVer('recepcion-oc') || puedeVer('recepciones')) {
            <div class="nav-accordion" [class.open]="gruposAbiertos().recepcion" (click)="toggleGrupo('recepcion')">
              <span>📥 Recepción</span>
              <span class="chevron">▸</span>
            </div>
            @if (gruposAbiertos().recepcion) {
              <div class="nav-items">
                @if (puedeVer('recepcion-oc')) {
                  <div class="nav-btn" [class.active]="vista() === 'recepcion-oc'" (click)="cambiarVista('recepcion-oc')">
                    <span>🧾 Recepción OC / QR</span>
                  </div>
                }
                @if (puedeVer('recepciones')) {
                  <div class="nav-btn" [class.active]="vista() === 'recepciones'" (click)="cambiarVista('recepciones')">
                    <span>📋 Recepciones del Día</span>
                  </div>
                }
              </div>
            }
          }

          <!-- GRUPO: PRODUCCIÓN -->
          @if (puedeVer('pauta-congelado') || puedeVer('pauta-smu') || puedeVer('pauta-smu-vacuno') || puedeVer('pauta-tottus') || puedeVer('pauta-frescos')) {
            <div class="nav-accordion" [class.open]="gruposAbiertos().produccion" (click)="toggleGrupo('produccion')">
              <span>⚙️ Producción</span>
              <span class="chevron">▸</span>
            </div>
            @if (gruposAbiertos().produccion) {
              <div class="nav-items">
                @if (puedeVer('pauta-congelado')) {
                  <div class="nav-btn" [class.active]="vista() === 'pauta-congelado'" (click)="cambiarVista('pauta-congelado')">
                    <span><span *ngIf="esDiaActivo([1,2,3,4,5,6])" class="dot-hoy" title="Activa hoy"></span>❄️ Pauta Congelado</span>
                    <span class="pill green">L-S</span>
                  </div>
                }
                @if (puedeVer('pauta-smu')) {
                  <div class="nav-btn" [class.active]="vista() === 'pauta-smu'" (click)="cambiarVista('pauta-smu')">
                    <span><span *ngIf="esDiaActivo([1,2,3,4])" class="dot-hoy" title="Activa hoy"></span>🐔 Pauta SMU Pollo-Cerdo</span>
                    <span class="pill green">L-J</span>
                  </div>
                }
                @if (puedeVer('pauta-smu-vacuno')) {
                  <div class="nav-btn" [class.active]="vista() === 'pauta-smu-vacuno'" (click)="cambiarVista('pauta-smu-vacuno')">
                    <span><span *ngIf="esDiaActivo([2,3])" class="dot-hoy" title="Activa hoy"></span>🐄 Pauta SMU Vacuno</span>
                    <span class="pill green">Ma-Mi</span>
                  </div>
                }
                @if (puedeVer('pauta-tottus')) {
                  <div class="nav-btn" [class.active]="vista() === 'pauta-tottus'" (click)="cambiarVista('pauta-tottus')">
                    <span><span *ngIf="esDiaActivo([1,3,5])" class="dot-hoy" title="Activa hoy"></span>🐄 Pauta Tottus Vacuno</span>
                    <span class="pill green">L-Mi-V</span>
                  </div>
                }
                @if (puedeVer('pauta-frescos')) {
                  <div class="nav-btn" [class.active]="vista() === 'pauta-frescos'" (click)="cambiarVista('pauta-frescos')">
                    <span><span *ngIf="esDiaActivo([1,2,3,4,5])" class="dot-hoy" title="Activa hoy"></span>🌿 Pauta Frescos</span>
                    <span class="pill green">L-V</span>
                  </div>
                }
              </div>
            }
          }

          <!-- GRUPO: CONTROL DIGITAL -->
          @if (puedeVer('produccion')) {
            <div class="nav-accordion" [class.open]="grupoControlDigital" (click)="grupoControlDigital = !grupoControlDigital">
              <span>💻 Control Digital</span>
              <span class="chevron">▸</span>
            </div>
            @if (grupoControlDigital) {
              <div class="nav-items">
                <div class="nav-btn" [class.active]="vista() === 'produccion'" (click)="cambiarVista('produccion')">
                  <span>🏭 Órdenes en Planta</span>
                  <span class="pill">{{ ordenesPendientes().length }}</span>
                </div>
              </div>
            }
          }

          <!-- GRUPO: CALIDAD Y TRAZABILIDAD -->
          @if (puedeVer('trazabilidad') || puedeVer('calidad')) {
            <div class="nav-accordion" [class.open]="gruposAbiertos().calidad" (click)="toggleGrupo('calidad')">
              <span>🔎 Calidad y Trazabilidad</span>
              <span class="chevron">▸</span>
            </div>
            @if (gruposAbiertos().calidad) {
              <div class="nav-items">
                @if (puedeVer('trazabilidad')) {
                  <div class="nav-btn" [class.active]="vista() === 'trazabilidad'" (click)="cambiarVista('trazabilidad')">
                    <span>🧬 Trazabilidad QR / Folio</span>
                  </div>
                }
                @if (puedeVer('calidad')) {
                  <div class="nav-btn" [class.active]="vista() === 'calidad'" (click)="cambiarVista('calidad')">
                    <span>✅ Control de Calidad</span>
                  </div>
                }
              </div>
            }
          }

          <!-- GRUPO: INVENTARIO GERENCIA -->
          @if (puedeVer('inventario-online')) {
            <div class="nav-accordion" [class.open]="grupoInventarioGerencia" (click)="grupoInventarioGerencia = !grupoInventarioGerencia">
              <span>📈 Inventario Gerencia</span>
              <span class="chevron">▸</span>
            </div>
            @if (grupoInventarioGerencia) {
              <div class="nav-items">
                <div class="nav-btn" [class.active]="vista() === 'inventario-online'" (click)="cambiarVista('inventario-online')">
                  <span>🌐 Inventario on line</span>
                </div>
              </div>
            }
          }

          <!-- GRUPO: PLANTA 3D -->
          <!-- GRUPO: VENTAS -->
          <div class="nav-btn" [class.active]="vista() === 'asistente-ia'" (click)="cambiarVista('asistente-ia')">
            <span>🤖 Asistente IA</span>
          </div>
          @if (puedeVer('despachos')) {
            <div class="nav-accordion" [class.open]="grupoVentas" (click)="grupoVentas = !grupoVentas">
              <span>🛒 Ventas</span>
              <span class="chevron">▸</span>
            </div>
            @if (grupoVentas) {
              <div class="nav-items">
                <div class="nav-btn" [class.active]="vista() === 'despachos'" (click)="cambiarVista('despachos')">
                  <span>🚚 Despachos / NV</span>
                </div>
              </div>
            }
          }
          @if (puedeVer('camaras-3d')) {
            <div class="nav-accordion" [class.open]="grupoPlanta3d" (click)="grupoPlanta3d = !grupoPlanta3d">
              <span>🧊 Planta 3D</span>
              <span class="chevron">▸</span>
            </div>
            @if (grupoPlanta3d) {
              <div class="nav-items">
                <div class="nav-btn" [class.active]="vista() === 'camaras-3d'" (click)="cambiarVista('camaras-3d')">
                  <span>❄️ Cámaras 3D</span>
                </div>
              </div>
            }
          }

          <!-- PODA_MENU -->
          @if (false) {
            <!-- GRUPO: BODEGA Y COMERCIAL -->
            @if (puedeVer('pedidos') || puedeVer('bodega') || puedeVer('recetas')) {
              <div class="nav-accordion" [class.open]="gruposAbiertos().bodega" (click)="toggleGrupo('bodega')">
                <span>📦 Bodega y Comercial</span>
                <span class="chevron">▸</span>
              </div>
              @if (gruposAbiertos().bodega) {
                <div class="nav-items">
                  @if (puedeVer('pedidos')) {
                    <div class="nav-btn" [class.active]="vista() === 'pedidos'" (click)="cambiarVista('pedidos')">
                      <span>📋 Pedidos Comerciales</span>
                      <span class="pill">{{ pedidosActivos() }}</span>
                    </div>
                  }
                  @if (puedeVer('bodega')) {
                    <div class="nav-btn" [class.active]="vista() === 'bodega'" (click)="cambiarVista('bodega')">
                      <span>📦 Materias Primas e Insumos</span>
                    </div>
                  }
                  @if (puedeVer('recetas')) {
                    <div class="nav-btn" [class.active]="vista() === 'recetas'" (click)="cambiarVista('recetas')">
                      <span>📑 Fórmulas / Recetas</span>
                    </div>
                  }
                </div>
              }
            }

            <!-- GRUPO: PLANILLAS EN VIVO (SHEETS) -->
            @if (puedeVer('sheet-productos')) {
              <div class="nav-accordion" [class.open]="gruposAbiertos().sheets" (click)="toggleGrupo('sheets')">
                <span>📑 Planillas en Vivo</span>
                <span class="chevron">▸</span>
              </div>
              @if (gruposAbiertos().sheets) {
                <div class="nav-items">
                  <div class="nav-btn" [class.active]="vista() === 'sheet-productos'" (click)="cambiarVista('sheet-productos')">
                    <span>📦 Productos Hoja</span>
                    <span class="pill green">{{ productosSheet().length }}</span>
                  </div>
                  <div class="nav-btn" [class.active]="vista() === 'sheet-produccion'" (click)="cambiarVista('sheet-produccion')">
                    <span>🏭 Producción Hoja</span>
                    <span class="pill green">{{ produccionSheet().length }}</span>
                  </div>
                  <div class="nav-btn" [class.active]="vista() === 'sheet-despachos'" (click)="cambiarVista('sheet-despachos')">
                    <span>🚚 Despachos Hoja</span>
                    <span class="pill green">{{ despachosSheet().length }}</span>
                  </div>
                </div>
              }
            }
          }

          <div class="side-footer">
            <div>Usuario: <strong>{{ auth.usuario()?.nombre }}</strong></div>
            <div style="font-size: 11px; opacity: 0.8;">{{ auth.usuario()?.email }}</div>
            <div class="rol-tag">{{ auth.rol() }}</div>
            <button class="btn-logout" (click)="auth.logout()">Cerrar sesión</button>
          </div>
        </aside>

        <!-- ÁREA PRINCIPAL -->
        <main class="main">
          <div class="topbar">
            <div>
              <button class="mobile-menu-btn" (click)="menuAbierto.set(!menuAbierto())">☰ Menú</button>
              <div class="tag-sec">Control Operativo en Tiempo Real</div>
              <h2>{{ tituloVista() }}</h2>
            </div>

            <div class="sync-bar" style="display: none;">
              <span *ngIf="ultimaSincronizacion(); else sinSync">
                ✅ Sincronizado ({{ origenDatos() }}): <strong>{{ formatearHora(ultimaSincronizacion()) }}</strong>
              </span>
              <ng-template #sinSync>
                <span>ℹ️ Sin datos en memoria aún. Usa el botón verde 🔄 para leer tu Google Sheet.</span>
              </ng-template>
              <button class="btn green btn-sm" (click)="abrirModalSincronizacion()">🔄 Sincronizar Hoja</button>
              <button class="btn slate btn-sm" (click)="cargarDesdeServidor()">↻ Refrescar</button>
            </div>
          </div>

          <!-- 1. RESUMEN OPERATIVO -->
          <section *ngIf="vista() === 'resumen'">
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:18px;margin-bottom:18px;box-shadow:0 4px 12px rgba(15,23,42,0.04);">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
              <div>
                <h3 style="margin:0;color:#0f172a;font-size:1.05rem;">Guia Rapida de PlantaFlow — Aprende a usar la app</h3>
                <div style="color:#64748b;font-size:0.82rem;">Sigue el flujo real de la planta. Despliega "Ver pasos" o abre directo cada modulo.</div>
              </div>
              <span style="background:#eff6ff;color:#1d4ed8;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;">v1.0 Piloto</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
              <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:14px;">
                <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">1. Recepcion MP</div>
                <details style="font-size:12px;color:#475569;margin-bottom:10px;">
                  <summary style="cursor:pointer;font-weight:600;color:#0f172a;">Ver pasos (3)</summary>
                  <ol style="padding-left:16px;margin:6px 0 0;">
                    <li>Sube foto de la OC o escanea QR.</li>
                    <li>Registra kilos y pallets recibidos.</li>
                    <li>En Recepciones del Dia puedes preguntar por voz.</li>
                  </ol>
                </details>
                <button type="button" (click)="cambiarVista('recepcion-oc')" style="padding:6px 10px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-size:12px;font-weight:600;cursor:pointer;">Ir a Recepcion -&gt;</button>
              </div>
              <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:14px;">
                <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">2. Produccion y Pautas</div>
                <details style="font-size:12px;color:#475569;margin-bottom:10px;">
                  <summary style="cursor:pointer;font-weight:600;color:#0f172a;">Ver pasos (3)</summary>
                  <ol style="padding-left:16px;margin:6px 0 0;">
                    <li>Elige la pauta del dia (Congelado, SMU, Tottus o Frescos).</li>
                    <li>Ingresa lo producido por producto.</li>
                    <li>Presiona Enviar Cierre de Turno al finalizar.</li>
                  </ol>
                </details>
                <button type="button" (click)="cambiarVista('pauta-congelado')" style="padding:6px 10px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-size:12px;font-weight:600;cursor:pointer;">Ir a Pautas -&gt;</button>
              </div>
              <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:14px;">
                <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">3. Camaras 3D</div>
                <details style="font-size:12px;color:#475569;margin-bottom:10px;">
                  <summary style="cursor:pointer;font-weight:600;color:#0f172a;">Ver pasos (3)</summary>
                  <ol style="padding-left:16px;margin:6px 0 0;">
                    <li>Selecciona una camara o tunel en el panel superior.</li>
                    <li>Rota y haz zoom para ver racks ocupados.</li>
                    <li>Haz clic en un pallet para ver folio, lote y kilos.</li>
                  </ol>
                </details>
                <button type="button" (click)="cambiarVista('camaras-3d')" style="padding:6px 10px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-size:12px;font-weight:600;cursor:pointer;">Abrir Camaras 3D -&gt;</button>
              </div>
              <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:14px;">
                <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">4. Ventas y Despachos</div>
                <details style="font-size:12px;color:#475569;margin-bottom:10px;">
                  <summary style="cursor:pointer;font-weight:600;color:#0f172a;">Ver pasos (3)</summary>
                  <ol style="padding-left:16px;margin:6px 0 0;">
                    <li>Elige el tipo de despacho o saca foto a la Nota de Venta.</li>
                    <li>Pickea las etiquetas Prodea/Agrosuper con camara.</li>
                    <li>Confirma para descontar stock y liberar Camaras 3D.</li>
                  </ol>
                </details>
                <button type="button" (click)="cambiarVista('despachos')" style="padding:6px 10px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-size:12px;font-weight:600;cursor:pointer;">Ir a Despachos -&gt;</button>
              </div>
            </div>
          </div>
            <div class="kpis">
              <div class="kpi" (click)="cambiarVista('sheet-productos')">
                <div class="kpi-label">PRODUCTOS EN PLANILLA</div>
                <div class="kpi-val">{{ productosSheet().length }}</div>
                <div class="kpi-sub">Click para ver catálogo completo →</div>
              </div>
              <div class="kpi amber" (click)="cambiarVista('sheet-produccion')">
                <div class="kpi-label">REGISTROS PRODUCCIÓN</div>
                <div class="kpi-val">{{ produccionSheet().length }}</div>
                <div class="kpi-sub">+ {{ historialProduccion().length }} órdenes ejecutadas hoy →</div>
              </div>
              <div class="kpi teal" (click)="cambiarVista('sheet-despachos')">
                <div class="kpi-label">DESPACHOS SINCRONIZADOS</div>
                <div class="kpi-val">{{ despachosSheet().length }}</div>
                <div class="kpi-sub">Click para revisar guías y envíos →</div>
              </div>
              <div class="kpi green" (click)="cambiarVista('pedidos')">
                <div class="kpi-label">PEDIDOS / MOVIMIENTOS</div>
                <div class="kpi-val">{{ pedidosActivos() }}</div>
                <div class="kpi-sub">{{ movimientos() }} movimientos internos en sesión</div>
              </div>
            </div>

            <div class="card">
              <div class="toolbar">
                <h3>🏭 Últimos Registros de Producción (Google Sheets)</h3>
                <button class="btn slate btn-sm" (click)="cambiarVista('sheet-produccion')">Ver todos ({{ produccionSheet().length }})</button>
              </div>
              <div class="table-wrap" *ngIf="produccionSheet().length; else vacioResumen">
                <table>
                  <thead>
                    <tr>
                      <th *ngFor="let col of columnasProduccion()">{{ col }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let fila of produccionSheet().slice(0, 8)">
                      <td *ngFor="let col of columnasProduccion()">{{ fila[col] }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="card">
              <div class="toolbar">
                <h3>🚚 Últimos Despachos Registrados (Google Sheets)</h3>
                <button class="btn slate btn-sm" (click)="cambiarVista('sheet-despachos')">Ver todos ({{ despachosSheet().length }})</button>
              </div>
              <div class="table-wrap" *ngIf="despachosSheet().length; else vacioResumen">
                <table>
                  <thead>
                    <tr>
                      <th *ngFor="let col of columnasDespachos()">{{ col }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let fila of despachosSheet().slice(0, 8)">
                      <td *ngFor="let col of columnasDespachos()">{{ fila[col] }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <ng-template #vacioResumen>
              <div class="empty">
                Haz clic en <strong>🔄 Sincronizar Hoja</strong> arriba a la derecha para cargar los datos de tu plantilla.
              </div>
            </ng-template>
          </section>

          <!-- 2. VISTAS DINÁMICAS DE LA PLANILLA -->
          <section *ngIf="vista() === 'sheet-productos' || vista() === 'sheet-produccion' || vista() === 'sheet-despachos'">
            <div class="card">
              <div class="toolbar">
                <input
                  class="input"
                  style="min-width: 280px;"
                  type="text"
                  [(ngModel)]="busqueda"
                  placeholder="🔍 Buscar por código, producto, cliente, fecha..."
                />
                <div style="font-size: 13px; color: #475569;">
                  Mostrando <strong>{{ filasHojaFiltradas().length }}</strong> registros
                </div>
              </div>

              <div class="table-wrap" *ngIf="filasHojaFiltradas().length; else sinFilasSheet">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th *ngFor="let col of columnasVistaActual()">{{ col }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let fila of filasHojaFiltradas(); let idx = index">
                      <td style="color: #94a3b8; font-weight: 600;">{{ idx + 1 }}</td>
                      <td *ngFor="let col of columnasVistaActual()">{{ fila[col] }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <ng-template #sinFilasSheet>
                <div class="empty">
                  No hay registros que coincidan o aún no se ha sincronizado la hoja con el botón verde 🔄.
                </div>
              </ng-template>
            </div>
          </section>

          <!-- 3. PEDIDOS COMERCIALES -->
          <section *ngIf="vista() === 'pedidos'">
            <div class="card">
              <h3>➕ Ingresar Nuevo Pedido Comercial</h3>
              <div class="toolbar" style="justify-content: flex-start;">
                <input class="input" placeholder="Cliente / Destino" [(ngModel)]="nuevoCliente" />
                <select class="input" [(ngModel)]="nuevoProductoId">
                  <option *ngFor="let r of recetas()" [value]="r.id">{{ r.nombre }}</option>
                </select>
                <input class="input" type="number" min="1" style="width: 100px;" placeholder="Cajas" [(ngModel)]="nuevasCajas" />
                <input class="input" type="date" [(ngModel)]="nuevaFecha" />
                <button class="btn" (click)="crearPedido()">Agregar Pedido</button>
              </div>
            </div>

            <div class="card">
              <h3>📋 Cartera de Pedidos</h3>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Cliente</th>
                      <th>Producto</th>
                      <th>Cajas</th>
                      <th>Entrega</th>
                      <th>Estado</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let p of pedidos()">
                      <td><strong>{{ p.id }}</strong></td>
                      <td>{{ p.cliente }}</td>
                      <td>{{ p.productoNombre }}</td>
                      <td>{{ p.cajas }}</td>
                      <td>{{ p.fechaEntrega }}</td>
                      <td><span [class]="estadoClase(p.estado)">{{ p.estado }}</span></td>
                      <td>
                        <button *ngIf="p.estado === 'Recibido'" class="btn amber btn-sm" (click)="enviarAProduccion(p.id)">
                          Enviar a Producción →
                        </button>
                        <button *ngIf="p.estado === 'Producido / Listo'" class="btn green btn-sm" (click)="despacharPedido(p.id)">
                          🚚 Despachar
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <!-- 4. PRODUCCIÓN EN PLANTA -->
          <section *ngIf="vista() === 'produccion'">
            <app-tarjetero-planta></app-tarjetero-planta>
            <!-- PODA_PRODUCCION -->
            @if (false) {
              <app-ordenes-produccion></app-ordenes-produccion>
              <app-planta-panel></app-planta-panel>
              <app-poe-registros></app-poe-registros>
              <div class="card" style="margin-top: 20px;">
                <h3>⚙️ Órdenes Programadas en Planta</h3>
                <div class="table-wrap" *ngIf="ordenesPendientes().length; else sinPendientes">
                  <table>
                    <thead>
                      <tr>
                        <th>Pedido</th>
                        <th>Cliente</th>
                        <th>Producto</th>
                        <th>Cajas</th>
                        <th>Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr *ngFor="let p of ordenesPendientes()">
                        <td><strong>{{ p.id }}</strong></td>
                        <td>{{ p.cliente }}</td>
                        <td>{{ p.productoNombre }}</td>
                        <td>{{ p.cajas }}</td>
                        <td>
                          <button class="btn green btn-sm" (click)="ejecutarOrdenPedido(p)">
                            ▶ Ejecutar y Descontar MP
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <ng-template #sinPendientes>
                  <div class="empty">No hay órdenes pendientes de ejecución en este momento.</div>
                </ng-template>
              </div>

              <div class="card" *ngIf="historialProduccion().length">
                <h3>✅ Historial Ejecutado en Sesión</h3>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>OP</th>
                        <th>Hora</th>
                        <th>Producto</th>
                        <th>Cajas</th>
                        <th>Consumo MP / Insumos</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr *ngFor="let op of historialProduccion()">
                        <td><strong>{{ op.id }}</strong></td>
                        <td>{{ op.hora }}</td>
                        <td>{{ op.producto }}</td>
                        <td>{{ op.cajas }}</td>
                        <td>{{ op.consumoDetalle }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            }
          </section>

          <!-- 5. BODEGA MATERIAS PRIMAS E INSUMOS -->
          <section *ngIf="vista() === 'bodega'">
            <app-camaras></app-camaras>
            <div class="card">
              <h3>📦 Saldos de Cámaras y Bodegas</h3>
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Código</th>
                      <th>Descripción</th>
                      <th>Categoría</th>
                      <th>Ubicación</th>
                      <th>Disponible</th>
                      <th>Recepción / Ajuste</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let item of inventario(); let i = index">
                      <td>{{ item.codigo }}</td>
                      <td><strong>{{ item.nombre }}</strong></td>
                      <td>{{ item.categoria }}</td>
                      <td>{{ item.ubicacion }}</td>
                      <td><strong>{{ item.stock }} {{ item.unidad }}</strong></td>
                      <td>
                        <button class="btn green btn-sm" (click)="ajustarStock(i, 50)">+50</button>
                        <button class="btn btn-sm" (click)="ajustarStock(i, 10)">+10</button>
                        <button class="btn amber btn-sm" (click)="ajustarStock(i, -5)">-5</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <!-- 6. FÓRMULAS / RECETAS -->
          <section *ngIf="vista() === 'recetas'">
            <div class="card" *ngFor="let r of recetas()">
              <h3>📑 {{ r.nombre }} ({{ r.rendimientoKgCaja }} kg / caja)</h3>
              <table>
                <thead>
                  <tr>
                    <th>Código MP</th>
                    <th>Ingrediente / Insumo</th>
                    <th>Consumo por Caja</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let ing of r.ingredientes">
                    <td>{{ ing.codigo }}</td>
                    <td>{{ ing.nombre }}</td>
                    <td>{{ ing.cantidadPorCaja }} {{ ing.unidad }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- 7. CONTROL DE CALIDAD -->
          <section *ngIf="vista() === 'calidad'">
            <div class="card">
              <h3>✅ Parámetros PCC y Cadena de Frío</h3>
              <table>
                <thead>
                  <tr>
                    <th>Punto de Control</th>
                    <th>Rango Objetivo</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Recepción Materia Prima Cárnica</td>
                    <td>0 °C a 4 °C</td>
                    <td><span class="badge b-listo">Conforme</span></td>
                  </tr>
                  <tr>
                    <td>Cámara Producto Terminado Congelado</td>
                    <td>Menor o igual a -18 °C</td>
                    <td><span class="badge b-listo">Conforme</span></td>
                  </tr>
                  <tr>
                    <td>Detector de Metales Línea Empaque</td>
                    <td>Fe 1.5 mm / No-Fe 2.0 mm / Inox 2.5 mm</td>
                    <td><span class="badge b-listo">Verificado</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- 8. RECEPCIONES MP -->
          @if (vista() === 'recepciones') {
            <app-recepciones></app-recepciones>
          }

          <!-- 9. PAUTA SMU POLLO-CERDO -->
          @if (vista() === 'pauta-smu') {
            <app-pauta-smu></app-pauta-smu>
          }

          <!-- 10. PAUTA CONGELADO -->
          @if (vista() === 'pauta-congelado') {
            <app-pauta-congelado></app-pauta-congelado>
          }

          <!-- 11. TRAZABILIDAD MULTINIVEL -->
          @if (vista() === 'trazabilidad') {
            <app-trazabilidad></app-trazabilidad>
          }

          <!-- 12. RECEPCIÓN OC / QR -->
          @if (vista() === 'recepcion-oc') {
            <app-recepcion-oc></app-recepcion-oc>
          }

          <!-- 13. PAUTAS PROGRAMADAS (SMU VACUNO, TOTTUS VACUNO Y FRESCOS) -->
          @if (vista() === 'pauta-smu-vacuno') {
            <app-pauta-programada tipoPauta="SMU_VACUNO" titulo="🐄 Pauta SMU Vacuno"></app-pauta-programada>
          }

          @if (vista() === 'pauta-tottus') {
            <app-pauta-programada tipoPauta="TOTTUS_VACUNO" titulo="🐄 Pauta Tottus Vacuno"></app-pauta-programada>
          }

          @if (vista() === 'pauta-frescos') {
            <app-pauta-programada tipoPauta="FRESCOS" titulo="🌿 Pauta Frescos (Molidas)"></app-pauta-programada>
          }

          <!-- 14. INVENTARIO GERENCIA ON LINE -->
          @if (vista() === 'inventario-online') {
            <section>
              <div class="toolbar">
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                  <button class="btn btn-sm" [class.slate]="filtroPropiedadInv() !== 'TODOS'" (click)="filtroPropiedadInv.set('TODOS')">Todos</button>
                  <button class="btn btn-sm" [class.slate]="filtroPropiedadInv() !== 'PROPIO'" (click)="filtroPropiedadInv.set('PROPIO')">Propio</button>
                  <button class="btn btn-sm" [class.slate]="filtroPropiedadInv() !== 'MAQUILA'" (click)="filtroPropiedadInv.set('MAQUILA')">Maquila</button>
                </div>
                <span style="font-size: 12px; color: #64748b;">Vista ejecutiva en línea (Propio / Maquila)</span>
              </div>

              <div class="kpis">
                <div class="kpi">
                  <div class="kpi-label">🐄 MATERIAS PRIMAS (MP)</div>
                  <div class="kpi-val">0 kg</div>
                  <div class="kpi-sub">Disponible en cámaras de frío</div>
                </div>
                <div class="kpi amber">
                  <div class="kpi-label">⚙️ PRODUCTOS EN PROCESO</div>
                  <div class="kpi-val">0 kg</div>
                  <div class="kpi-sub">En línea / temperado / marinado</div>
                </div>
                <div class="kpi teal">
                  <div class="kpi-label">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0d9488" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M12 17H5V9h5l2 3v5z"/>
                      <path d="M7 9V5h4l2 4"/>
                      <path d="M15 4v13h6"/>
                      <path d="M15 13h5"/>
                      <circle cx="7" cy="18" r="2"/>
                      <circle cx="13" cy="18" r="2"/>
                    </svg>
                    PRODUCTOS EN TRÁNSITO
                  </div>
                  <div class="kpi-val">0 kg</div>
                  <div class="kpi-sub">En túnel / traslado interno</div>
                </div>
                <div class="kpi green">
                  <div class="kpi-label">📦 PRODUCTOS TERMINADOS (PT)</div>
                  <div class="kpi-val">0 kg</div>
                  <div class="kpi-sub">Listos para despacho</div>
                </div>
              </div>

              <div class="card">
                <h3>📋 Detalle por Categoría ({{ filtroPropiedadInv() }})</h3>
                <div class="empty">
                  Módulo listo. En el siguiente paso conectamos esta vista directamente a las tablas de <strong>Neon</strong> para mostrar los kilos reales en línea.
                </div>
              </div>
            </section>
          }

          <!-- 15. CÁMARAS 3D (GEMELO DIGITAL) -->
          @if (vista() === 'asistente-ia') {
          <app-asistente-rag></app-asistente-rag>
        }
        @if (vista() === 'despachos') {
            <app-despachos></app-despachos>
          }
          @if (vista() === 'camaras-3d') {
            <app-camaras></app-camaras>
          }
        </main>
      </div>
    }
  `
})
export class App implements OnInit {
  grupoControlDigital = true;
  grupoInventarioGerencia = true;
  grupoVentas = true;
  grupoPlanta3d = true;
  filtroPropiedadInv = signal<'TODOS' | 'PROPIO' | 'MAQUILA'>('TODOS');
  vista = signal<VistaERP>('resumen');
  menuAbierto = signal<boolean>(false);
  busqueda = '';

  gruposAbiertos = signal<Record<GrupoMenu, boolean>>({
    recepcion: true,
    produccion: true,
    calidad: true,
    bodega: false,
    sheets: false
  });

  productosSheet = signal<RegistroHoja[]>([]);
  produccionSheet = signal<RegistroHoja[]>([]);
  despachosSheet = signal<RegistroHoja[]>([]);
  ultimaSincronizacion = signal<string | null>(null);
  origenDatos = signal<string>('Google Sheets');

  movimientos = signal<number>(0);
  historialProduccion = signal<OrdenEjecutada[]>([]);

  inventario = signal<ItemInventario[]>([
    { codigo: 'MP-001', nombre: 'Pulpa de cerdo enfriada', categoria: 'Materia Prima', ubicacion: 'Cámara 1', stock: 300, unidad: 'kg' },
    { codigo: 'MP-002', nombre: 'Pechuga deshuesada granel', categoria: 'Materia Prima', ubicacion: 'Cámara 2', stock: 220, unidad: 'kg' },
    { codigo: 'MP-003', nombre: 'Marinador / Salmuera base', categoria: 'Materia Prima', ubicacion: 'Bodega Secos', stock: 50, unidad: 'kg' },
    { codigo: 'INS-001', nombre: 'Cajas máster exportación', categoria: 'Insumo', ubicacion: 'Bodega A-1', stock: 45, unidad: 'un' },
    { codigo: 'INS-002', nombre: 'Bolsas vacío termocontraíbles', categoria: 'Insumo', ubicacion: 'Bodega A-2', stock: 120, unidad: 'un' },
    { codigo: 'INS-003', nombre: 'Etiquetas térmicas rollo', categoria: 'Insumo', ubicacion: 'Estante B-4', stock: 80, unidad: 'un' }
  ]);

  recetas = signal<RecetaProducto[]>([
    {
      id: 'PT-001',
      nombre: 'Pulpa Cerdo Marinada Vacío (Caja 10 kg)',
      rendimientoKgCaja: 10,
      ingredientes: [
        { codigo: 'MP-001', nombre: 'Pulpa de cerdo enfriada', cantidadPorCaja: 9.2, unidad: 'kg' },
        { codigo: 'MP-003', nombre: 'Marinador / Salmuera base', cantidadPorCaja: 0.8, unidad: 'kg' },
        { codigo: 'INS-001', nombre: 'Cajas máster exportación', cantidadPorCaja: 1, unidad: 'un' },
        { codigo: 'INS-002', nombre: 'Bolsas vacío termocontraíbles', cantidadPorCaja: 2, unidad: 'un' }
      ]
    },
    {
      id: 'PT-002',
      nombre: 'Pechuga Deshuesada IQF (Caja 10 kg)',
      rendimientoKgCaja: 10,
      ingredientes: [
        { codigo: 'MP-002', nombre: 'Pechuga deshuesada granel', cantidadPorCaja: 10, unidad: 'kg' },
        { codigo: 'INS-001', nombre: 'Cajas máster exportación', cantidadPorCaja: 1, unidad: 'un' },
        { codigo: 'INS-003', nombre: 'Etiquetas térmicas rollo', cantidadPorCaja: 2, unidad: 'un' }
      ]
    }
  ]);

  pedidos = signal<Pedido[]>([
    {
      id: 'PED-101',
      cliente: 'Distribuidora Central',
      productoId: 'PT-001',
      productoNombre: 'Pulpa Cerdo Marinada Vacío (Caja 10 kg)',
      cajas: 12,
      fechaEntrega: new Date().toISOString().slice(0, 10),
      estado: 'Programado en Planta'
    }
  ]);

  nuevoCliente = '';
  nuevoProductoId = 'PT-001';
  nuevasCajas = 10;
  nuevaFecha = new Date().toISOString().slice(0, 10);

  pedidosActivos = computed(() => this.pedidos().filter((p: Pedido) => p.estado !== 'Despachado').length);
  ordenesPendientes = computed(() => this.pedidos().filter((p: Pedido) => p.estado === 'Programado en Planta'));

  columnasProduccion = computed(() => this.extraerColumnas(this.produccionSheet()));
  columnasDespachos = computed(() => this.extraerColumnas(this.despachosSheet()));

  columnasVistaActual = computed(() => {
    if (this.vista() === 'sheet-productos') return this.extraerColumnas(this.productosSheet());
    if (this.vista() === 'sheet-produccion') return this.extraerColumnas(this.produccionSheet());
    if (this.vista() === 'sheet-despachos') return this.extraerColumnas(this.despachosSheet());
    return [];
  });

  private readonly PERMISOS: Record<RolUsuario, VistaERP[]> = {
    admin: [
      'resumen', 'sheet-productos', 'sheet-produccion', 'sheet-despachos',
      'recepciones', 'recepcion-oc', 'pedidos', 'produccion',
      'pauta-smu', 'pauta-congelado', 'pauta-smu-vacuno', 'pauta-tottus', 'pauta-frescos',
      'bodega', 'recetas', 'calidad', 'trazabilidad', 'inventario-online', 'camaras-3d', 'despachos', 'asistente-ia'
    ],
    supervisor: [
      'resumen', 'recepciones', 'recepcion-oc', 'pedidos', 'produccion',
      'pauta-smu', 'pauta-congelado', 'pauta-smu-vacuno', 'pauta-tottus', 'pauta-frescos',
      'calidad', 'trazabilidad', 'inventario-online', 'camaras-3d', 'despachos', 'asistente-ia'
    ],
    encargado: [
      'recepciones', 'recepcion-oc', 'produccion',
      'pauta-smu', 'pauta-congelado', 'pauta-smu-vacuno', 'pauta-tottus', 'pauta-frescos',
      'bodega', 'camaras-3d', 'despachos', 'asistente-ia'
    ],
    lider: [
      'pauta-smu', 'pauta-congelado', 'pauta-smu-vacuno', 'pauta-tottus', 'pauta-frescos',
      'produccion'
    ]
  };

  constructor(private ngZone: NgZone, public auth: AuthService) {
    effect(() => {
      const r = this.auth.rol();
      if (r && !this.PERMISOS[r].includes(this.vista())) {
        this.vista.set('pauta-smu');
      }
    });
  }

  toggleGrupo(grupo: GrupoMenu): void {
    this.gruposAbiertos.update((g) => ({ ...g, [grupo]: !g[grupo] }));
  }

  esDiaActivo(dias: number[]): boolean {
    return dias.includes(new Date().getDay());
  }

  puedeVer(v: VistaERP): boolean {
    const r = this.auth.rol();
    return r ? this.PERMISOS[r].includes(v) : false;
  }

  ngOnInit(): void {
    const respaldo = localStorage.getItem('erp_planilla_sincronizada');
    if (respaldo) {
      try {
        this.aplicarDatosSincronizados(JSON.parse(respaldo));
      } catch {
        // Ignorar si el JSON previo estaba incompleto
      }
    }

    this.cargarDesdeServidor();

    window.addEventListener('erp-datos-actualizados', (ev: Event) => {
      const customEv = ev as CustomEvent;
      if (customEv.detail) {
        this.ngZone.run(() => {
          this.aplicarDatosSincronizados(customEv.detail);
        });
      }
    });
  }

  async cargarDesdeServidor(): Promise<void> {
    try {
      const res = await fetch('/api/inventario/actual');
      if (!res.ok) return;
      const data = await res.json();
      if (
        (Array.isArray(data.productos) && data.productos.length > 0) ||
        (Array.isArray(data.produccion) && data.produccion.length > 0) ||
        (Array.isArray(data.despachos) && data.despachos.length > 0)
      ) {
        this.ngZone.run(() => {
          this.aplicarDatosSincronizados(data);
        });
      }
    } catch (err) {
      console.error('Error consultando /api/inventario/actual:', err);
    }
  }

  aplicarDatosSincronizados(data: Record<string, unknown>): void {
    if (Array.isArray(data['productos'])) {
      this.productosSheet.set(data['productos'] as RegistroHoja[]);
    }
    if (Array.isArray(data['produccion'])) {
      this.produccionSheet.set(data['produccion'] as RegistroHoja[]);
    }
    if (Array.isArray(data['despachos'])) {
      this.despachosSheet.set(data['despachos'] as RegistroHoja[]);
    }
    if (typeof data['ultimaActualizacion'] === 'string') {
      this.ultimaSincronizacion.set(data['ultimaActualizacion']);
    }
    if (typeof data['origen'] === 'string') {
      this.origenDatos.set(data['origen']);
    }
  }

  abrirModalSincronizacion(): void {
    const win = window as unknown as { toggleModalExec?: () => void };
    if (typeof win.toggleModalExec === 'function') {
      win.toggleModalExec();
    }
  }

  cambiarVista(nueva: VistaERP): void {
    this.busqueda = '';
    this.vista.set(nueva);
    this.menuAbierto.set(false);
  }

  tituloVista(): string {
    const titulos: Record<VistaERP, string> = {
      resumen: '📊 Resumen Operativo General',
      'sheet-productos': '📦 Catálogo Maestro de Productos (Google Sheets)',
      'sheet-produccion': '🏭 Registro Histórico de Producción (Google Sheets)',
      'sheet-despachos': '🚚 Control de Despachos y Guías (Google Sheets)',
      recepciones: '📥 Recepciones del Día (POE-48)',
      'recepcion-oc': '🧾 Recepción con OC, Pesa y QR',
      pedidos: '📋 Cartera de Pedidos Comerciales',
      produccion: '⚙️ Ejecución de Producción en Planta',
      'pauta-smu': '🐔 Pauta SMU Pollo - Cerdo',
      'pauta-congelado': '❄️ Pauta de Producción Congelado',
      'pauta-smu-vacuno': '🐄 Pauta SMU Vacuno',
      'pauta-tottus': '🐄 Pauta Tottus Vacuno',
      'pauta-frescos': '🌿 Pauta Frescos',
      trazabilidad: '🧬 Trazabilidad Multinivel (QR / Folio)',
      bodega: '📦 Materias Primas e Insumos en Bodega',
      recetas: '📑 Maestro de Fórmulas y Recetas',
      calidad: '✅ Aseguramiento y Control de Calidad',
      'inventario-online': '📈 Inventario Gerencia — En Línea',
      'despachos': '🚚 Despachos y Picking — Notas de Venta',
      'asistente-ia': '🤖 Asistente Técnico IA (Gemini 4 Neon)',
      'camaras-3d': '🧊 Cámaras 3D — Gemelo Digital de Planta'
    };
    return titulos[this.vista()];
  }

  extraerColumnas(filas: RegistroHoja[]): string[] {
    if (!filas || filas.length === 0) return [];
    const setCols = new Set<string>();
    filas.slice(0, 15).forEach((f: RegistroHoja) => {
      Object.keys(f).forEach((k: string) => {
        if (k && k.trim() !== '') setCols.add(k);
      });
    });
    return Array.from(setCols);
  }

  filasHojaFiltradas(): RegistroHoja[] {
    let base: RegistroHoja[] = [];
    if (this.vista() === 'sheet-productos') base = this.productosSheet();
    if (this.vista() === 'sheet-produccion') base = this.produccionSheet();
    if (this.vista() === 'sheet-despachos') base = this.despachosSheet();

    const termino = this.busqueda.trim().toLowerCase();
    if (!termino) return base;

    return base.filter((fila: RegistroHoja) =>
      Object.values(fila).some((val: string | number) =>
        String(val ?? '').toLowerCase().includes(termino)
      )
    );
  }

  formatearHora(iso: string | null): string {
    if (!iso) return '';
    const fecha = new Date(iso);
    return isNaN(fecha.getTime()) ? iso : fecha.toLocaleString('es-CL');
  }

  crearPedido(): void {
    if (!this.nuevoCliente.trim() || this.nuevasCajas <= 0) return;
    const receta = this.recetas().find((r: RecetaProducto) => r.id === this.nuevoProductoId) || this.recetas()[0];
    const nuevo: Pedido = {
      id: `PED-${101 + this.pedidos().length}`,
      cliente: this.nuevoCliente.trim(),
      productoId: receta.id,
      productoNombre: receta.nombre,
      cajas: Number(this.nuevasCajas),
      fechaEntrega: this.nuevaFecha,
      estado: 'Recibido'
    };
    this.pedidos.update((lista: Pedido[]) => [nuevo, ...lista]);
    this.nuevoCliente = '';
    this.movimientos.update((m: number) => m + 1);
  }

  enviarAProduccion(id: string): void {
    this.pedidos.update((lista: Pedido[]) =>
      lista.map((p: Pedido) => (p.id === id ? { ...p, estado: 'Programado en Planta' } : p))
    );
    this.movimientos.update((m: number) => m + 1);
  }

  ejecutarOrdenPedido(pedido: Pedido): void {
    const receta = this.recetas().find((r: RecetaProducto) => r.id === pedido.productoId);
    const reqs = (receta ? receta.ingredientes : []).map((ing: IngredienteReceta) => ({
      codigo: ing.codigo,
      nombre: ing.nombre,
      unidad: ing.unidad,
      requerido: +(ing.cantidadPorCaja * pedido.cajas).toFixed(2)
    }));

    this.inventario.update((lista: ItemInventario[]) =>
      lista.map((item: ItemInventario) => {
        const consumo = reqs.find((r) => r.codigo === item.codigo);
        return consumo ? { ...item, stock: Math.max(0, +(item.stock - consumo.requerido).toFixed(2)) } : item;
      })
    );

    this.pedidos.update((lista: Pedido[]) =>
      lista.map((p: Pedido) => (p.id === pedido.id ? { ...p, estado: 'Producido / Listo' } : p))
    );

    const detalle = reqs.map((r) => `${r.requerido} ${r.unidad} ${r.nombre}`).join(' | ') || 'Sin consumo asociado';
    const op: OrdenEjecutada = {
      id: `OP-${1001 + this.historialProduccion().length}`,
      pedidoOrigen: pedido.id,
      cliente: pedido.cliente,
      hora: new Date().toLocaleTimeString('es-CL'),
      producto: pedido.productoNombre,
      cajas: pedido.cajas,
      consumoDetalle: detalle
    };

    this.historialProduccion.update((h: OrdenEjecutada[]) => [op, ...h]);
    this.movimientos.update((m: number) => m + Math.max(1, reqs.length));
  }

  despacharPedido(id: string): void {
    this.pedidos.update((lista: Pedido[]) =>
      lista.map((p: Pedido) => (p.id === id ? { ...p, estado: 'Despachado' } : p))
    );
    this.movimientos.update((m: number) => m + 1);
  }

  ajustarStock(indice: number, cambio: number): void {
    this.inventario.update((lista: ItemInventario[]) =>
      lista.map((prod: ItemInventario, idx: number) =>
        idx === indice ? { ...prod, stock: Math.max(0, +(prod.stock + cambio).toFixed(2)) } : prod
      )
    );
    this.movimientos.update((m: number) => m + 1);
  }

  estadoClase(estado: Pedido['estado']): string {
    if (estado === 'Recibido') return 'badge b-recibido';
    if (estado === 'Programado en Planta') return 'badge b-programado';
    if (estado === 'Producido / Listo') return 'badge b-listo';
    return 'badge b-despachado';
  }
}
