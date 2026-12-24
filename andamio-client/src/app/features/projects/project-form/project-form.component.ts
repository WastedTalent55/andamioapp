import { ProjectResultComponent } from '../../../shared/ui/project-result.component';
import { CreateProjectResponse } from '../../../core/services/project.service';
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Location } from '@angular/common';
import { ProjectFormData } from '../../../core/models/project.model';
import { ProjectService } from '../../../core/services/project.service';
import { QuoteService } from '../../../core/services/quote.service';
import { Quote, QuoteItem } from '../../../core/models/quote.model';
import { LucideAngularModule, X, HardHat } from 'lucide-angular';

@Component({
  selector: 'app-project-form',
  standalone: true,
  imports: [ProjectResultComponent, CommonModule, ReactiveFormsModule, LucideAngularModule],
  templateUrl: './project-form.component.html',
  styleUrl: './project-form.component.css'
})
export class ProjectFormComponent implements OnInit {
  X = X;
  HardHat = HardHat;

  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);
  private projectService = inject(ProjectService);
  private quoteService = inject(QuoteService);

  projectId?: number;
  initial?: ProjectFormData;
  error = '';
  private origin = (this.location.getState() as {origin?: string} | null)?.origin;

  quoteId!: number;
  quoteData: (Quote & { items: QuoteItem[] }) | null = null;
  submitting = false;
  result?: CreateProjectResponse;

  projectForm: FormGroup = this.fb.group({
    project_name: ['', Validators.required],
    start_date: [''],
    estimated_end_date: [''],
    notes: ['']
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id !== null) {
      this.projectId = Number(id);
      if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(this.projectId)) {
        this.error = 'Identificador de proyecto inválido.';
        return;
      }
      this.projectService.getProjectById(this.projectId).subscribe({
        next: ({success, data}) => {
          if (!success || !data || data.id !== this.projectId) {
            this.error = 'Proyecto no disponible.';
            return;
          }
          const {project_name, start_date, estimated_end_date, notes} = data;
          this.initial = {project_name, start_date, estimated_end_date, notes};
          this.projectForm.setValue(this.initial);
          this.projectForm.addValidators(() => this.validationMessage ? {details: true} : null);
          this.projectForm.updateValueAndValidity();
        },
        error: () => this.error = 'No se pudo cargar el proyecto.'
      });
      return;
    }
    this.quoteId = Number(this.route.snapshot.paramMap.get('quoteId'));

    // Traemos la cotización solo para mostrar contexto (cliente, folio, monto)
    // en el formulario — no se manda nada de esto al backend, el backend ya
    // sabe todo lo que necesita a partir del quoteId.
    this.quoteService.getQuoteById(this.quoteId).subscribe({
      next: (res) => {
        if (res.data) {
          this.quoteData = res.data;

          // Nombre de proyecto sugerido, editable por el usuario
          this.projectForm.patchValue({
            project_name: `Proyecto ${res.data.customer_name ?? ''} — Folio ${res.data.quote_folio ?? ''}`.trim()
          });
        }
      }
    });
  }

  get validationMessage(): string {
    if (!this.initial) return '';
    const {project_name, notes, start_date, estimated_end_date} = this.projectForm.getRawValue();
    if (typeof project_name !== 'string' || !project_name.trim() || [...project_name].length > 255) {
      return 'Escribe un nombre de hasta 255 caracteres.';
    }
    if (notes !== null && (typeof notes !== 'string' || new TextEncoder().encode(notes).length > 65535)) {
      return 'Las notas deben ocupar como máximo 65 535 bytes.';
    }
    const start = start_date || null;
    const end = estimated_end_date || null;
    if (start === this.initial.start_date && end === this.initial.estimated_end_date) return '';
    for (const value of [start, end]) {
      if (value === null) continue;
      if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return 'Fecha inválida.';
      const [year, month, day] = value.split('-').map(Number);
      const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
      const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      if (!(day >= 1 && day <= days[month - 1])) return 'Fecha inválida.';
    }
    return start && end && start > end ? 'La entrega estimada no puede ser anterior al inicio.' : '';
  }

  closeForm() {
    if (this.projectId === undefined) this.location.back();
    else if (!this.submitting) this.returnToOrigin(false);
  }

  private returnToOrigin(saved: boolean) {
    const destination = this.origin === 'board' ? ['/board'] :
      this.origin === 'list' || !Number.isSafeInteger(this.projectId) || !this.projectId || this.projectId < 1
        ? ['/projects'] : ['/projects', this.projectId, 'execution'];
    this.router.navigate(destination, {replaceUrl: true, state: {projectSaved: saved}});
  }

  private saveChanges(id: number) {
    if (!this.initial) return;
    const changes: Partial<ProjectFormData> = {};
    const values = this.projectForm.getRawValue();
    for (const key of ['project_name', 'start_date', 'estimated_end_date', 'notes'] as const) {
      if (values[key] === this.initial[key]) continue;
      const value = values[key] === '' ? null : values[key];
      if (value !== this.initial[key]) changes[key] = value;
    }
    if (!Object.keys(changes).length) {
      this.returnToOrigin(false);
      return;
    }
    this.error = '';
    this.submitting = true;
    const failed = (message?: string) => {
      this.submitting = false;
      this.error = message || 'No se pudieron guardar los cambios.';
    };
    this.projectService.updateProject(id, changes).subscribe({
      next: res => res.success ? this.returnToOrigin(true) : failed(),
      error: err => failed(err.error?.message)
    });
  }

  onSubmit() {
    if (this.projectForm.invalid || this.submitting) return;

    if (this.projectId !== undefined) {
      this.saveChanges(this.projectId);
      return;
    }
    this.submitting = true;

    this.projectService.createFromQuote(this.quoteId, this.projectForm.value).subscribe({
      next: (res) => {
        this.submitting = false;

        if (!res.data?.projectId) {
          alert('No se recibió el identificador del proyecto.');
        } else if (res.data.outcome === 'created') {
          this.router.navigate(['/projects', res.data.projectId, 'execution']);
        } else {
          this.result = res.data;
        }
      },
      error: (err) => {
        this.submitting = false;
        alert(err.error?.message || 'No se pudo guardar el proyecto.');
      }
    });
  }
}