import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-page">
      <div class="login-card">
        <div class="login-header">
          <h1>SISTEMA ERP PLANTA</h1>
          <p>Planificación, Recepción e Inventario</p>
        </div>

        <form (ngSubmit)="entrarConCorreo()" class="login-form">
          <div class="field">
            <label>Correo institucional (Prodea) o Gmail</label>
            <input
              type="email"
              [(ngModel)]="email"
              name="email"
              placeholder="nombre@prodea.cl"
              required
            />
          </div>

          <div class="field">
            <label>Contraseña</label>
            <input
              type="password"
              [(ngModel)]="password"
              name="password"
              placeholder="••••••••"
              required
            />
          </div>

          <button type="submit" class="btn-primary" [disabled]="enviando">
            {{ enviando ? 'Ingresando...' : 'Iniciar Sesión' }}
          </button>
        </form>

        <button type="button" class="btn-link" (click)="olvidasteClave()">
          ¿Olvidaste tu contraseña?
        </button>

        <div class="divider"><span>o continúa con</span></div>

        <button type="button" class="btn-google" (click)="entrarConGoogle()" [disabled]="enviando">
          <span>G</span> Continuar con Google
        </button>

        <div *ngIf="auth.errorAuth()" class="msg-error">{{ auth.errorAuth() }}</div>
        <div *ngIf="mensajeInfo" class="msg-info">{{ mensajeInfo }}</div>
      </div>
    </div>
  `,
  styles: [`
    .login-page {
      min-height: 100vh; display: flex; align-items: center; justify-content: center;
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
      padding: 16px; font-family: system-ui, -apple-system, sans-serif;
    }
    .login-card {
      background: #fff; width: 100%; max-width: 400px; border-radius: 14px;
      padding: 28px 24px; box-shadow: 0 12px 30px rgba(0, 0, 0, 0.25);
    }
    .login-header { text-align: center; margin-bottom: 22px; }
    .login-header h1 { margin: 0; font-size: 20px; color: #0f172a; letter-spacing: 0.5px; }
    .login-header p { margin: 4px 0 0; font-size: 13px; color: #64748b; }
    .login-form { display: flex; flex-direction: column; gap: 14px; }
    .field { display: flex; flex-direction: column; gap: 5px; }
    .field label { font-size: 13px; font-weight: 600; color: #334155; }
    .field input {
      padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px;
      font-size: 14px; outline: none;
    }
    .field input:focus { border-color: #2563eb; }
    .btn-primary {
      background: #2563eb; color: #fff; border: none; padding: 11px;
      border-radius: 8px; font-size: 14px; font-weight: 700; cursor: pointer; margin-top: 4px;
    }
    .btn-primary:hover { background: #1d4ed8; }
    .btn-link {
      background: none; border: none; color: #2563eb; font-size: 12.5px;
      cursor: pointer; margin: 10px auto 0; display: block;
    }
    .divider {
      display: flex; align-items: center; text-align: center; margin: 18px 0;
      color: #94a3b8; font-size: 12px;
    }
    .divider::before, .divider::after { content: ''; flex: 1; border-bottom: 1px solid #e2e8f0; }
    .divider span { padding: 0 10px; }
    .btn-google {
      width: 100%; background: #fff; color: #0f172a; border: 1px solid #cbd5e1;
      padding: 10px; border-radius: 8px; font-size: 14px; font-weight: 700;
      cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;
    }
    .btn-google span { color: #ea4335; font-weight: 900; font-size: 16px; }
    .btn-google:hover { background: #f8fafc; }
    .msg-error {
      margin-top: 14px; padding: 10px; border-radius: 8px;
      background: #fef2f2; color: #b91c1c; font-size: 13px; font-weight: 600;
    }
    .msg-info {
      margin-top: 14px; padding: 10px; border-radius: 8px;
      background: #eff6ff; color: #1d4ed8; font-size: 13px; font-weight: 600;
    }
  `]
})
export class LoginComponent {
  email = '';
  password = '';
  enviando = false;
  mensajeInfo = '';

  constructor(public auth: AuthService) {}

  async entrarConCorreo(): Promise<void> {
    this.enviando = true;
    this.mensajeInfo = '';
    await this.auth.loginCorreo(this.email, this.password);
    this.enviando = false;
  }

  async entrarConGoogle(): Promise<void> {
    this.enviando = true;
    this.mensajeInfo = '';
    await this.auth.loginGoogle();
    this.enviando = false;
  }

  async olvidasteClave(): Promise<void> {
    this.mensajeInfo = await this.auth.recuperarClave(this.email);
  }
}
