import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface ArchivoCapturado {
  base64: string;
  mimeType: string;
  nombre: string;
}

@Component({
  selector: 'app-captura-inteligente',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="cap-wrap">
      <!-- Input 1: Cámara trasera directa (Celular) -->
      <input
        #camInput
        type="file"
        accept="image/*"
        capture="environment"
        style="display: none"
        (change)="procesarInput($event)"
      />

      <!-- Input 2: Archivo o PDF (PC / Galería) -->
      <input
        #fileInput
        type="file"
        [accept]="aceptarPdf ? 'image/*,application/pdf' : 'image/*'"
        style="display: none"
        (change)="procesarInput($event)"
      />

      <button
        type="button"
        class="btn-cap cam"
        [disabled]="cargando"
        (click)="camInput.click()"
      >
        {{ cargando ? '⏳ Procesando...' : '📷 ' + textoCamara }}
      </button>

      <button
        type="button"
        class="btn-cap file"
        [disabled]="cargando"
        (click)="fileInput.click()"
      >
        📂 {{ textoArchivo }}
      </button>

      <span class="paste-hint" *ngIf="permitirPegar && !cargando">
        o presiona <strong>Ctrl + V</strong>
      </span>
    </div>
  `,
  styles: [`
    .cap-wrap {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .btn-cap {
      border: none;
      padding: 8px 12px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      color: #fff;
    }
    .btn-cap:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-cap.cam { background: #0284c7; }
    .btn-cap.cam:hover { background: #0369a1; }
    .btn-cap.file { background: #334155; }
    .btn-cap.file:hover { background: #1e293b; }
    .paste-hint {
      font-size: 12px;
      color: #475569;
      background: #f1f5f9;
      padding: 4px 8px;
      border-radius: 5px;
      border: 1px dashed #94a3b8;
    }
    @media (max-width: 768px) {
      .cap-wrap { width: 100%; display: grid; grid-template-columns: 1fr 1fr; }
      .btn-cap { padding: 11px 8px; font-size: 13.5px; }
      .paste-hint { display: none; }
    }
  `]
})
export class CapturaInteligenteComponent {
  @Input() textoCamara = 'Foto Cámara';
  @Input() textoArchivo = 'Archivo / PDF';
  @Input() aceptarPdf = true;
  @Input() permitirPegar = true;
  @Input() cargando = false;

  @Output() capturaLista = new EventEmitter<ArchivoCapturado>();

  @HostListener('window:paste', ['$event'])
  onPaste(event: ClipboardEvent): void {
    if (!this.permitirPegar || this.cargando) return;
    const items = event.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          this.leerArchivo(file, 'captura-portapapeles.png');
          break;
        }
      }
    }
  }

  procesarInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.leerArchivo(file, file.name);
    input.value = '';
  }

  private leerArchivo(file: File, nombre: string): void {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1];
      if (base64) {
        this.capturaLista.emit({
          base64,
          mimeType: file.type || 'image/png',
          nombre
        });
      }
    };
    reader.readAsDataURL(file);
  }
}
