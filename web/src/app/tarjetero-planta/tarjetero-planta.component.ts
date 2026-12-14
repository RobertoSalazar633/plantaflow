import { CamarasComponent } from '../camaras.component';
import { PoeRegistrosComponent } from '../poe-registros.component';
import { Component, OnInit , ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export interface TarjetaModulo {
  id: 'pautas' | 'marinado' | 'sin-marinado' | 'stock-pt' | 'informes';
  numero: number;
  titulo: string;
  subtitulo: string;
  icono: string;
  tema: 'celeste' | 'lavanda' | 'menta' | 'durazno' | 'amarillo';
}

export interface PautaItem {
  id: number;
  tipo_pauta: string;
  fecha_produccion: string;
  estado: string;
  seccion: string;
  codigo: string | null;
  producto: string;
  turno: string;
  bandejas_plan: number;
  total_plan: number;
  producido: number;
  kilos_pt: number;
}

export interface OrdenProduccionItem {
  id: number;
  codigo_op: string;
  fecha: string;
  turno: string;
  pauta: string;
  producto: string;
  kilos_mp: number;
  kilos_pt: number;
  kilos_pp: number;
  kilos_despunte: number;
  kilos_merma: number;
  kilos_decomiso: number;
  rendimiento_pct: number;
  estado: string;
}

@Component({
  selector: 'app-tarjetero-planta',
  standalone: true,
  imports: [CamarasComponent, PoeRegistrosComponent, CommonModule, FormsModule],
  templateUrl: './tarjetero-planta.component.html',
  styleUrls: ['./tarjetero-planta.component.css']
})
export class TarjeteroPlantaComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private readonly API_URL = 'https://plantaflow-api-912494330006.southamerica-west1.run.app';

  tarjetas: TarjetaModulo[] = [
    {
      id: 'pautas',
      numero: 1,
      titulo: 'Pautas del Turno',
      subtitulo: 'Filtro dinámico por Cliente, Propiedad y Conservación',
      icono: '📋',
      tema: 'celeste'
    },
    {
      id: 'marinado',
      numero: 2,
      titulo: 'Proceso Con Marinado',
      subtitulo: 'REG. POE-101 · Entradas MP/Despuntes → Salmuera → PT',
      icono: '🧪',
      tema: 'lavanda'
    },
    {
      id: 'sin-marinado',
      numero: 3,
      titulo: 'Proceso Sin Marinado',
      subtitulo: 'REG. POE-102 · Corte, Molidas, Envasado y Saldos',
      icono: '🥩',
      tema: 'menta'
    },
    {
      id: 'stock-pt',
      numero: 4,
      titulo: 'Stock PT, Despachos y Re-etiquetado',
      subtitulo: 'Cámara PT, Ventas Menores, Donaciones y Reprocesos',
      icono: '📦',
      tema: 'durazno'
    },
    {
      id: 'informes',
      numero: 5,
      titulo: 'Informes en Línea',
      subtitulo: 'Rendimientos, % Marinado y Balance de Masas',
      icono: '📊',
      tema: 'amarillo'
    }
  ];

  clientes: string[] = [
    'Todos', 'SMU', 'Tottus', 'Ariztía', 'Agrosuper', 'Ñubles',
    'Carozzi', 'Cencosud', 'FT Food', 'Hendaya', 'Keylogistic / NewRest',
    'La Meseta', 'Arrayanes', 'Proverde'
  ];
  filtroCliente = 'Todos';
  filtroPropiedad: 'TODOS' | 'PROPIO' | 'MAQUILA' = 'TODOS';
  filtroConservacion: 'TODOS' | 'FRESCO' | 'CONGELADO' = 'TODOS';

  // Tarjeta 1: Pautas en vivo
  pautas: PautaItem[] = [];
  cargandoPautas = false;
  errorPautas = '';

  // Tarjeta 5: Informes de Producción / Balance de Masas en vivo
  ordenesProduccion: OrdenProduccionItem[] = [];
  cargandoInformes = false;
  errorInformes = '';

  ngOnInit(): void {
    this.cargarPautas();
    this.cargarInformes();
  }

  async cargarPautas(): Promise<void> {
    this.cargandoPautas = true;
    this.errorPautas = '';
    try {
      const resp = await fetch(`${this.API_URL}/api/pautas?limit=50`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      this.pautas = json.data || [];
    } catch (err: any) {
      this.errorPautas = 'No se pudieron cargar las pautas desde la API.';
      console.error('Error cargando pautas:', err);
    } finally {
      queueMicrotask(() => this.cdr.detectChanges());
      this.cargandoPautas = false;
    }
  }

  async cargarInformes(): Promise<void> {
    this.cargandoInformes = true;
    this.errorInformes = '';
    try {
      const resp = await fetch(`${this.API_URL}/api/produccion?limit=50`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      this.ordenesProduccion = json.data || [];
    } catch (err: any) {
      this.errorInformes = 'No se pudieron cargar los informes de producción.';
      console.error('Error cargando informes:', err);
    } finally {
      queueMicrotask(() => this.cdr.detectChanges());
      this.cargandoInformes = false;
    }
  }

  get totalMpInformes(): number { return this.ordenesActivasFiltradas.reduce((a, o) => a + Number(o.kilos_mp || 0), 0); }

  get totalPtInformes(): number { return this.ordenesActivasFiltradas.reduce((a, o) => a + Number(o.kilos_pt || 0), 0); }

  get totalMermaDecomisoInformes(): number { return this.ordenesActivasFiltradas.reduce((a, o) => a + Number(o.kilos_merma || 0) + Number(o.kilos_decomiso || 0), 0); }

  get rendimientoGlobalInformes(): string { const mp = this.totalMpInformes; return mp > 0 ? ((this.totalPtInformes / mp) * 100).toFixed(1) : '0.0'; }

  get pautasFiltradas(): PautaItem[] {
    return this.pautas.filter((p) => {
      const texto = `${p.tipo_pauta || ''} ${p.producto || ''}`.toUpperCase();
      if (this.filtroCliente !== 'Todos' && !texto.includes(this.filtroCliente.toUpperCase())) {
        return false;
      }
      if (this.filtroConservacion === 'CONGELADO' && !texto.includes('CONGELAD')) {
        return false;
      }
      if (this.filtroConservacion === 'FRESCO' && texto.includes('CONGELAD')) {
        return false;
      }
      return true;
    });
  }

  traerAlFrente(index: number): void {
    if (index === 0) return;
    const [seleccionada] = this.tarjetas.splice(index, 1);
    this.tarjetas.unshift(seleccionada);
  }

  getEstiloTarjeta(index: number): Record<string, string | number> {
    const offsetX = 0;
    const offsetY = index * -52;
    const scale = 1 - index * 0.035;

    return {
      'z-index': this.tarjetas.length - index,
      'transform-origin': 'top center',
      'transform': `translate(${offsetX}px, ${offsetY}px) scale(${scale})`
    };
  }

  abrirEscaner(modo: 'ENTRADA' | 'SALIDA', moduloId: string): void {
    console.log(`Abrir cámara en modo ${modo} desde módulo: ${moduloId}`);
  }

  imprimirEtiquetaQR(moduloId: string): void {
    console.log(`Imprimir etiqueta QR / Folio desde módulo: ${moduloId}`);
  }

  filtroFechaInformes = '';
  filtroPautaInformes = 'TODAS';

  get pautasDisponiblesInformes(): string[] {
    const set = new Set<string>();
    for (const o of this.ordenesProduccion || []) {
      if (o?.pauta) set.add(o.pauta);
    }
    return Array.from(set).sort();
  }

  get ordenesFiltradas(): any[] {
    return (this.ordenesProduccion || []).filter((o: any) => {
      const okFecha = !this.filtroFechaInformes || String(o.fecha || '').slice(0, 10) === this.filtroFechaInformes;
      const okPauta = this.filtroPautaInformes === 'TODAS' || o.pauta === this.filtroPautaInformes;
      return okFecha && okPauta;
    });
  }

  get ordenesActivasFiltradas(): any[] {
    return this.ordenesFiltradas.filter((o: any) => o.estado !== 'ANULADA');
  }

  limpiarFiltrosInformes(event?: Event) {
    event?.stopPropagation();
    this.filtroFechaInformes = '';
    this.filtroPautaInformes = 'TODAS';
    this.cdr.detectChanges();
  }

  async anularOrden(op: any, event: Event) {
    event.stopPropagation();
    const motivo = window.prompt(`Motivo obligatorio para anular ${op.codigo_op || 'OP #' + op.id}:`);
    if (!motivo || !motivo.trim()) return;
    try {
      const apiBase = (this as any).API_URL || 'https://plantaflow-api-912494330006.southamerica-west1.run.app';
      const res = await fetch(`${apiBase}/api/produccion/${op.id}/anular`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ motivo: motivo.trim() })
      });
      if (!res.ok) throw new Error('Error al anular');
      op.estado = 'ANULADA';
      this.cdr.detectChanges();
    } catch (e) {
      alert('No se pudo anular la orden en Neon.');
      console.error(e);
    }
  }

}
