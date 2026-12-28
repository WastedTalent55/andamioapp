import {CapitalizeOnBlurDirective} from '../../../shared/directives/capitalize-on-blur.directive';

import {
  Component,
  NgZone,
  OnInit,
  AfterViewInit,
  inject,
  QueryList,
  ViewChildren
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

declare var google: any;

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CapitalizeOnBlurDirective, CommonModule, FormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.css']
})
export class RegisterComponent implements OnInit, AfterViewInit {
  @ViewChildren(CapitalizeOnBlurDirective) private names!: QueryList<CapitalizeOnBlurDirective>;


  private authService = inject(AuthService);
  private router = inject(Router);
  private ngZone = inject(NgZone);

  name = '';
  email = '';
  password = '';
  confirmPassword = '';

  showEmailForm = false;
  loading = false;
  googleLoadFailed = false;

  registrationMessage = '';
  errorMessage = '';

  ngOnInit() {}

  ngAfterViewInit() {
    this.waitForGoogleAndRender();
  }

  private waitForGoogleAndRender(intentos = 0) {
    const listo = typeof google !== 'undefined' && google?.accounts?.id;

    if (listo) {
      google.accounts.id.initialize({
        client_id: '990420064714-v1g3927kpik6bo5tqjuj4qjl86dgd9ff.apps.googleusercontent.com',
        callback: (response: any) => this.handleGoogleLogin(response)
      });

      const contenedor = document.getElementById('google-btn');

      if (contenedor) {
        google.accounts.id.renderButton(
          contenedor,
          { theme: 'outline', size: 'large', width: '100%' }
        );
      }

      return;
    }

    if (intentos < 20) {
      setTimeout(() => this.waitForGoogleAndRender(intentos + 1), 250);
    } else {
      this.ngZone.run(() => {
        this.googleLoadFailed = true;
      });
    }
  }

  handleGoogleLogin(response: any) {
    this.authService.loginWithGoogle(response.credential).subscribe({
      next: () => {
        this.ngZone.run(() => {
          this.router.navigate(['/dashboard']);
        });
      },
      error: (err) => {
        this.ngZone.run(() => {
          this.errorMessage =
            err?.error?.message || 'No se pudo crear tu cuenta con Google.';
        });
      }
    });
  }

  signUpWithEmail() {
    this.showEmailForm = true;
    this.errorMessage = '';
    this.registrationMessage = '';
  }

  register() {
    if (this.names.some(field => !field.finish())) return;
    this.errorMessage = '';
    this.registrationMessage = '';

    if (!this.name.trim() || !this.email.trim() ||
        !this.password || !this.confirmPassword) {
      this.errorMessage = 'Completa todos los campos.';
      return;
    }

    if (this.password.length < 8) {
      this.errorMessage = 'La contraseña debe tener al menos 8 caracteres.';
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.errorMessage = 'Las contraseñas no coinciden.';
      return;
    }

    this.loading = true;

    this.authService.registerWithEmail(
      this.name.trim(),
      this.email.trim(),
      this.password
    ).subscribe({
      next: (response) => {
        this.loading = false;
        this.registrationMessage =
          response.message || 'Revisa tu correo para verificar tu cuenta.';

        this.name = '';
        this.email = '';
        this.password = '';
        this.confirmPassword = '';
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage =
          err?.error?.message || 'No se pudo completar el registro.';
      }
    });
  }
}
