import { Injectable, signal, computed } from '@angular/core';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';

export type RolUsuario = 'admin' | 'supervisor' | 'encargado' | 'lider';

export interface PerfilUsuario {
  email: string;
  nombre: string;
  rol: RolUsuario;
}

// 1. PEGA AQUÍ TU CONFIGURACIÓN DE FIREBASE CONSOLE
const firebaseConfig = {
  apiKey: "AIzaSyCTCuQcqvzmdhxH3qY1Z5mq-x2cPG2mrQk",
  authDomain: "planificacion-514618-9a310.firebaseapp.com",
  projectId: "planificacion-514618-9a310",
  storageBucket: "planificacion-514618-9a310.firebasestorage.app",
  messagingSenderId: "640597298854",
  appId: "1:640597298854:web:d839272065d5386fdc2e67",
  measurementId: "G-GBTPEWKFWR"
};

// 2. LISTA DE CORREOS AUTORIZADOS Y SUS ROLES (Gmail y Prodea)
const USUARIOS_AUTORIZADOS: Record<string, { nombre: string; rol: RolUsuario }> = {
  'rfsalazar2009@gmail.com': { nombre: 'Roberto Salazar', rol: 'admin' },
  'robertosalazar@prodea.cl': { nombre: 'Roberto Salazar (Prodea)', rol: 'admin' },
  // Ejemplos para tu equipo (reemplaza por los correos reales):
  'supervisor@prodea.cl': { nombre: 'Supervisor Planta', rol: 'supervisor' },
  'encargado@prodea.cl': { nombre: 'Encargado Turno', rol: 'encargado' },
  'lider@prodea.cl': { nombre: 'Líder Línea', rol: 'lider' }
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private app = initializeApp(firebaseConfig);
  private auth = getAuth(this.app);
  private googleProvider = new GoogleAuthProvider();

  usuario = signal<PerfilUsuario | null>(null);
  cargando = signal<boolean>(true);
  errorAuth = signal<string>('');

  rol = computed<RolUsuario | null>(() => this.usuario()?.rol ?? null);
  puedeEditarPedido = computed(() => {
    const r = this.rol();
    return r === 'admin' || r === 'supervisor';
  });

  constructor() {
    onAuthStateChanged(this.auth, (fbUser: User | null) => {
      if (fbUser && fbUser.email) {
        this.validarAcceso(fbUser.email, fbUser.displayName);
      } else {
        this.usuario.set(null);
      }
      this.cargando.set(false);
    });
  }

  private async validarAcceso(emailRaw: string, displayName?: string | null): Promise<boolean> {
    const email = emailRaw.toLowerCase().trim();
    const autorizado = USUARIOS_AUTORIZADOS[email];

    if (!autorizado) {
      await signOut(this.auth);
      this.usuario.set(null);
      this.errorAuth.set(`El correo ${email} no está autorizado en el ERP. Solicita acceso al administrador.`);
      return false;
    }

    this.errorAuth.set('');
    this.usuario.set({
      email,
      nombre: autorizado.nombre || displayName || email,
      rol: autorizado.rol
    });
    return true;
  }

  async loginCorreo(email: string, password: string): Promise<void> {
    this.errorAuth.set('');
    try {
      const cred = await signInWithEmailAndPassword(this.auth, email.trim(), password);
      if (cred.user.email) {
        await this.validarAcceso(cred.user.email, cred.user.displayName);
      }
    } catch (err: any) {
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        this.errorAuth.set('Correo o contraseña incorrectos.');
      } else if (err.code === 'auth/too-many-requests') {
        this.errorAuth.set('Demasiados intentos fallidos. Espera unos minutos o restablece tu clave.');
      } else {
        this.errorAuth.set('No se pudo iniciar sesión. Verifica tu conexión.');
      }
    }
  }

  async loginGoogle(): Promise<void> {
    this.errorAuth.set('');
    try {
      const cred = await signInWithPopup(this.auth, this.googleProvider);
      if (cred.user.email) {
        await this.validarAcceso(cred.user.email, cred.user.displayName);
      }
    } catch (err: any) {
      if (err.code !== 'auth/popup-closed-by-user') {
        this.errorAuth.set('Error al conectar con Google. Intenta nuevamente.');
      }
    }
  }

  async recuperarClave(email: string): Promise<string> {
    if (!email.trim()) return 'Ingresa tu correo primero para enviarte el enlace.';
    try {
      await sendPasswordResetEmail(this.auth, email.trim());
      return 'Te enviamos un correo para restablecer tu contraseña.';
    } catch {
      return 'No se pudo enviar el correo. Verifica que la dirección sea correcta.';
    }
  }

  async logout(): Promise<void> {
    await signOut(this.auth);
    this.usuario.set(null);
  }
}
