
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/auth`;

  // Guardar sesión
  private saveSession(response: any) {
    if (response.success) {
      localStorage.setItem('andamio_token', response.token);
      localStorage.setItem('tenant_id', response.tenant_id);
      localStorage.setItem('andamio_user_name', response.user_name);
    }
  }

  // INICIO DE SESIÓN CON GOOGLE
  loginWithGoogle(googleToken: string) {
    return this.http.post<any>(`${this.apiUrl}/google`, {
      token: googleToken
    }).pipe(
      tap(response => this.saveSession(response))
    );
  }

  // REGISTRO CON CORREO
  registerWithEmail(name: string, email: string, password: string) {
    return this.http.post<any>(`${this.apiUrl}/register`, {
      name,
      email,
      password
    });
  }

  // VERIFICAR CORREO
  verifyEmail(token: string) {
    return this.http.get<any>(`${this.apiUrl}/verify-email`, {
      params: { token }
    });
  }

  // INICIO DE SESIÓN CON CORREO
  loginWithEmail(email: string, password: string) {
    return this.http.post<any>(`${this.apiUrl}/login`, {
      email,
      password
    }).pipe(
      tap(response => this.saveSession(response))
    );
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem('andamio_token');
  }

  // CERRAR SESIÓN
  logout() {
    localStorage.removeItem('andamio_token');
    localStorage.removeItem('tenant_id');
    localStorage.removeItem('andamio_user_name');
  }
}
