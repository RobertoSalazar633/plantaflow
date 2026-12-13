import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { FilaPautaCongelado, ProductoMaestro } from './pauta-congelado.component';

export interface PautaCongeladoResponse {
  ok: boolean;
  fechaPauta: string;
  maestroProductos: ProductoMaestro[];
  filas: FilaPautaCongelado[];
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class PautaCongeladoService {
  private readonly API_URL = 'https://script.google.com/macros/s/AKfycbzM6HLoHMf1hwIy-DvFm_1__XjRZH3vVQoQvz99XbdyTEY1V1jp6IWUSuE5SGOF-YfDFA/exec';

  constructor(private http: HttpClient) {}

  obtenerPauta(): Observable<PautaCongeladoResponse> {
    return this.http.get<PautaCongeladoResponse>(this.API_URL);
  }

  guardarPauta(payload: {
    fechaPauta: string;
    filas: FilaPautaCongelado[];
    enviarCorreo?: boolean;
    usuario?: string;
  }): Observable<{ ok: boolean; updatedAt?: string; error?: string }> {
    const headers = new HttpHeaders({ 'Content-Type': 'text/plain;charset=utf-8' });
    return this.http.post<{ ok: boolean; updatedAt?: string; error?: string }>(
      this.API_URL,
      JSON.stringify(payload),
      { headers }
    );
  }

  importarDesdeImagen(
    imagenBase64: string,
    mimeType: string,
    maestroProductos: ProductoMaestro[]
  ): Observable<{ ok: boolean; fechaPauta?: string; filas?: FilaPautaCongelado[]; error?: string }> {
    return this.http.post<{ ok: boolean; fechaPauta?: string; filas?: FilaPautaCongelado[]; error?: string }>(
      '/api/pauta-congelado/importar-imagen',
      { imagenBase64, mimeType, maestroProductos }
    );
  }
}
