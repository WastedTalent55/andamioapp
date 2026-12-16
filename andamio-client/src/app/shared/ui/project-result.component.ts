import { AfterViewInit, Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, CircleCheck } from 'lucide-angular';
import { CreateProjectResponse } from '../../core/services/project.service';

@Component({
  standalone: true,
  selector: 'app-project-result',
  imports: [RouterLink, LucideAngularModule],
  template: `
    <dialog #dialog aria-labelledby="project-result-title" (close)="dismissed.emit()">
      <lucide-icon [img]="check" [size]="40" aria-hidden="true"></lucide-icon>
      <h2 id="project-result-title">{{ result.outcome === 'updated' ? 'Proyecto actualizado' : 'Cotización ya aceptada' }}</h2>
      <p>{{ result.outcome === 'updated'
        ? 'Se vinculó la cotización aceptada al proyecto. Se conservaron los datos del proyecto.'
        : 'Esta versión ya estaba vinculada al proyecto. No se realizaron cambios.' }}</p>
      <footer>
        <button type="button" autofocus (click)="dialog.close()">Cerrar</button>
        <a [routerLink]="['/projects', result.projectId, 'execution']">Ver proyecto</a>
      </footer>
    </dialog>`,
  styles: [`
    dialog { margin:auto; max-width:min(26rem,92vw); padding:var(--spacing-md); text-align:center;
      border:1px solid var(--andamio-gris-oscuro); border-radius:var(--radius-card);
      background:var(--andamio-antracita); color:var(--andamio-tiza); }
    dialog::backdrop { background:rgb(15 23 42 / .75); }
    lucide-icon { color:var(--andamio-verde-obra); }
    h2 { font:700 1.3rem var(--font-display); margin:12px 0; }
    p { line-height:1.5; }
    footer { display:flex; flex-wrap:wrap; justify-content:center; gap:12px; margin-top:20px; }
    button,a { font:600 1rem var(--font-main); border:0; border-radius:var(--radius-interactive);
      cursor:pointer; padding:12px 16px; text-decoration:none; }
    button { background:var(--andamio-gris-oscuro); color:inherit; }
    a { background:var(--andamio-oro-activo); color:var(--andamio-fondo); }
  `]
})
export class ProjectResultComponent implements AfterViewInit {
  readonly check = CircleCheck;
  @Input({ required: true }) result!: CreateProjectResponse;
  @Output() dismissed = new EventEmitter<void>();
  @ViewChild('dialog') dialog!: ElementRef<HTMLDialogElement>;

  ngAfterViewInit() { this.dialog.nativeElement.showModal(); }
}
