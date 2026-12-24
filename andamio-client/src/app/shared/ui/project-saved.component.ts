import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  standalone: true,
  selector: 'app-project-saved',
  template: `@if (saved) { <p role="status">Cambios del proyecto guardados.</p> }`,
  styles: ['p { color: var(--andamio-verde-obra); }']
})
export class ProjectSavedComponent {
  private navigation = inject(Router).getCurrentNavigation();
  readonly saved = this.navigation?.trigger === 'imperative' &&
    this.navigation.extras.state?.['projectSaved'] === true;
}
