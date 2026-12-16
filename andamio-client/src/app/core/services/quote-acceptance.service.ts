import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY, defer, finalize, map } from 'rxjs';
import { ProjectService } from './project.service';

@Injectable({ providedIn: 'root' })
export class QuoteAcceptanceService {
  private projects = inject(ProjectService);
  private router = inject(Router);
  private pending = new Set<number>();

  accept(id: number) {
    return defer(() => {
      if (this.pending.has(id)) return EMPTY;
      this.pending.add(id);
      return this.projects.acceptQuote(id).pipe(
        map(response => {
          if (response.success && response.requiresProjectData === true) {
            void this.router.navigate(['/projects/new', id]);
            return null;
          }
          const data = response.data;
          if (!response.success || response.requiresProjectData !== false || !data?.projectId ||
              (data.outcome !== 'updated' && data.outcome !== 'unchanged')) {
            throw new Error('Respuesta de aceptación inválida');
          }
          return data;
        }),
        finalize(() => this.pending.delete(id))
      );
    });
  }
}
