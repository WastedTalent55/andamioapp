import { Component, inject, Input } from '@angular/core';
import { Router } from '@angular/router';
import { LucideAngularModule, Pencil } from 'lucide-angular';

@Component({
  selector: 'app-project-edit-action',
  standalone: true,
  imports: [LucideAngularModule],
  template: `
    <ng-content></ng-content>
    <button type="button" (click)="edit($event)" aria-label="Editar proyecto" title="Editar proyecto">
      <lucide-icon [img]="pencil" size="16"></lucide-icon>
    </button>
  `,
  styles: [`
    :host { display: flex; align-items: center; width: 100%; gap: 8px; }
    button {
      margin-left: auto;
      flex: 0 0 44px;
      height: 44px;
      display: grid;
      place-items: center;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 8px;
      color: var(--andamio-tiza);
      cursor: pointer;
    }
    button:hover, button:focus-visible { border-color: var(--andamio-verde-obra); }
  `]
})
export class ProjectEditActionComponent {
  @Input({required: true}) projectId!: number;
  @Input({required: true}) origin!: 'board' | 'list' | 'execution';
  readonly pencil = Pencil;
  private router = inject(Router);

  edit(event: Event) {
    event.stopPropagation();
    this.router.navigate(['/projects', this.projectId, 'edit'], {state: {origin: this.origin}});
  }
}
