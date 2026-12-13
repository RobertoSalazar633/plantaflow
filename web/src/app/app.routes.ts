import { Routes } from '@angular/router';
import { RecepcionesComponent } from './recepciones.component';
import { PautaSmuComponent } from './pauta-smu.component';

export const routes: Routes = [
  { path: 'recepciones', component: RecepcionesComponent },
  { path: 'pauta-smu', component: PautaSmuComponent }
];
