import { Routes } from '@angular/router';
import { RecepcionesComponent } from './recepciones.component';
import { PautaSmuComponent } from './pauta-smu.component';
import { AsistenteRagComponent } from './asistente-rag.component';

export const routes: Routes = [
  { path: 'recepciones', component: RecepcionesComponent },
  { path: 'pauta-smu', component: PautaSmuComponent },
  { path: 'asistente-ia', component: AsistenteRagComponent }
];
