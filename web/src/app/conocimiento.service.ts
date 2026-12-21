import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface FuenteRag {
  id: number;
  titulo: string;
  categoria: string;
  fuente: string;
  score_hibrido: string;
}

export interface RespuestaRag {
  pregunta: string;
  respuesta: string;
  modelo: string;
  fuentes: FuenteRag[];
}

export interface IngestaPayload {
  titulo: string;
  categoria: string;
  fuente: string;
  contenido: string;
}

@Injectable({ providedIn: 'root' })
export class ConocimientoService {
  private http = inject(HttpClient);
  private readonly apiBase = 'https://plantaflow-api-912494330006.southamerica-west1.run.app';

  preguntar(pregunta: string, categoria?: string, limite = 4): Observable<RespuestaRag> {
    const body: Record<string, unknown> = { pregunta, limite };
    if (categoria && categoria !== 'TODAS') body['categoria'] = categoria;
    return this.http.post<RespuestaRag>(`${this.apiBase}/api/conocimiento/preguntar`, body);
  }

  loginAdmin(email: string, password: string): Observable<{ token: string; usuario?: any }> {
    return this.http.post<{ token: string; usuario?: any }>(`${this.apiBase}/api/auth/login`, {
      email,
      password,
    });
  }

  ingestar(payload: IngestaPayload, token: string): Observable<any> {
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return this.http.post(`${this.apiBase}/api/conocimiento/ingestar`, payload, { headers });
  }
}
