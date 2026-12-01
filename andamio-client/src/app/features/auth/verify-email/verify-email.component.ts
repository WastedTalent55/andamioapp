
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './verify-email.component.html',
  styleUrl: './verify-email.component.css'
})
export class VerifyEmailComponent implements OnInit {

  private route = inject(ActivatedRoute);
  private authService = inject(AuthService);

  loading = true;
  verified = false;
  message = '';

  ngOnInit() {
    const token = this.route.snapshot.queryParamMap.get('token');

    if (!token) {
      this.loading = false;
      this.message = 'El enlace de verificación no es válido.';
      return;
    }

    this.authService.verifyEmail(token).subscribe({
      next: (response) => {
        this.loading = false;
        this.verified = true;
        this.message = response.message;
      },
      error: (err) => {
        this.loading = false;
        this.message =
          err?.error?.message || 'No se pudo verificar tu correo.';
      }
    });
  }
}
