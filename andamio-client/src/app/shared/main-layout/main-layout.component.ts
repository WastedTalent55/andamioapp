
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from '../layout/sidebar/sidebar.component';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, SidebarComponent],
  template: `
    <div class="main-layout">

      <app-sidebar></app-sidebar>

      <main class="content-container">

        <div
          class="landscape-notice"
          *ngIf="showLandscapeNotice"
        >
          <span class="landscape-notice-icon" aria-hidden="true">
  <svg viewBox="0 0 24 24" fill="none">
    <rect
      x="7"
      y="3"
      width="10"
      height="18"
      rx="2"
      transform="rotate(90 12 12)"
      stroke="currentColor"
      stroke-width="1.8"
    />
    <path
      d="M9 7.5H15"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
    />
    <path
      d="M17.5 5.5L20 8L17.5 10.5"
      stroke="#FFB800"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</span>
          <div class="landscape-notice-text">
            <strong>Trabaja con más espacio</strong>
            <span>
              Te recomendamos girar tu dispositivo a horizontal
              para disfrutar de una mejor experiencia.
            </span>
          </div>

          <button
            type="button"
            class="landscape-notice-close"
            aria-label="Cerrar aviso"
            (click)="closeLandscapeNotice()"
          >
            &times;
          </button>
        </div>

        <router-outlet></router-outlet>

      </main>

    </div>
  `,
  styleUrls: ['./main-layout.component.css']
})

export class MainLayoutComponent {

  showLandscapeNotice = true;

  closeLandscapeNotice(): void {
    this.showLandscapeNotice = false;
  }

}
