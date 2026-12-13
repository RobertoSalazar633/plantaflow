import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface PautaItem {
  row: number;
  id: number;
  codigo: string;
  especie: 'POLLO' | 'CERDO';
  bandejas: number;
  producto: string;
  pedidoNormal: number;
  adicional: number;
  total: number;
  completado: boolean;
  producido: number;
  faltan: number;
  gramosPorBandeja?: number;
  bandejasPorRentapack?: number;
}

export interface PautaResponse {
  ok: boolean;
  fechaDespacho: string;
  fechaProduccion: string;
  fechaEtiquetado: string;
  ordenCompra: string;
  items: PautaItem[];
}

@Injectable({ providedIn: 'root' })
export class PautaSmuService {
  private readonly API_URL =
    'https://script.google.com/macros/s/AKfycbyA9Dkgw87kfOypPn1V-G3hNYbSLUG67-bpp_xqst-NXNTwb2Oy7a9oe57lAfaRzX6w/exec';

  constructor(private http: HttpClient) {}

  obtenerPauta(): Observable<PautaResponse> {
    return this.http.get<PautaResponse>(this.API_URL);
  }

  guardarPauta(payload: { ordenCompra: string; items: PautaItem[] }): Observable<any> {
    const headers = new HttpHeaders({ 'Content-Type': 'text/plain;charset=utf-8' });
    return this.http.post(this.API_URL, JSON.stringify(payload), { headers });
  }
}
