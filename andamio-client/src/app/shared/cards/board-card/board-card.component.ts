import { QuoteAcceptanceService } from '../../../core/services/quote-acceptance.service';
import { finalize } from 'rxjs';
import { ProjectResultComponent } from '../../../shared/ui/project-result.component';
import { CreateProjectResponse } from '../../../core/services/project.service';
import { Component, Input, Output, EventEmitter, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Customer } from '../../../core/models/customer.model';
import { EvaluationService } from '../../../core/services/evaluation.service';
import { QuoteService } from '../../../core/services/quote.service';
import { LucideAngularModule, MapPin, Phone, Wallet, Calendar, FileText, CircleCheck, CircleX, Clock, Eye, Pencil, Trash2 } from 'lucide-angular';

@Component({
  selector: 'app-board-card',
  standalone: true,
  imports: [ProjectResultComponent, CommonModule, LucideAngularModule],
  templateUrl: './board-card.component.html',
  styleUrl: './board-card.component.css'
})
export class BoardCardComponent {
  MapPin = MapPin;
  Phone = Phone;
  Wallet = Wallet;
  Calendar = Calendar;
  FileText = FileText;
  CircleCheck = CircleCheck;
  Clock = Clock;
  Eye = Eye
  Pencil = Pencil;
  Trash2 = Trash2;
  CircleX = CircleX;

  @Input() data: any;
  @Input() customer!: Customer;
  
  // evaluations
  // quoting
  // customers

  @Input() type: string = 'evaluations';

  // 🆕 Avisa al padre (project-board) que algo se borró, para refrescar el tablero
  @Output() cardDeleted = new EventEmitter<void>();

  private router = inject(Router);
  private evaluationService = inject(EvaluationService);
  private quoteService = inject(QuoteService);

  private acceptance = inject(QuoteAcceptanceService);
  deleting = false;
  accepting = false;
  result?: CreateProjectResponse;

  refreshAfterAcceptance() {
    this.result = undefined;
    this.cardDeleted.emit();
  }

  openingQuote = false;

  get hasEvaluationNotes(): boolean {
    const notes = this.data?.requirements;
    return typeof notes === 'string' && notes.trim().length > 0;
  }

  get canCreateQuote(): boolean {
    const id = this.data?.eval_id;
    return this.type === 'evaluations' && this.hasEvaluationNotes &&
      Number.isSafeInteger(id) && id > 0 && !this.data.quote_id &&
      !this.deleting && !this.openingQuote;
  }

  async createQuote() {
    if (!this.canCreateQuote) return;
    this.openingQuote = true;
    try {
      await this.router.navigate(['/evaluations', this.data.eval_id, 'create-quote']);
    } catch {
      alert('No se pudo abrir el formulario de cotización.');
    } finally {
      this.openingQuote = false;
    }
  }

  openNotes() {
    const evalId = this.data.eval_id;

    if (evalId) {
      this.router.navigate(['/evaluations', evalId, 'details']);
    } else {
      console.error('No se encontró el ID de la evaluación para abrir las notas');
    }

  }

  editEvaluation(event: Event) {
    event.stopPropagation();
    if (this.data.eval_id) {
      this.router.navigate(['/evaluations', this.data.eval_id, 'edit']);
    }
  }

  deleteEvaluation(event: Event) {
    event.stopPropagation();

    if (!this.data.eval_id || this.deleting) return;

    const confirmDelete = confirm(
      `¿Eliminar la evaluación de ${this.data.customer_name}? Esta acción no se puede deshacer.`
    );

    if (!confirmDelete) return;

    this.deleting = true;

    this.evaluationService.deleteEvaluation(this.data.eval_id).subscribe({
      next: () => {
        this.deleting = false;
        this.cardDeleted.emit();
      },
      error: (err) => {
        this.deleting = false;

        if (err.status === 409) {
          alert(`⚠️ ${err.error?.message || 'Esta evaluación tiene una cotización asociada y no se puede eliminar.'}`);
          return;
        }

        console.error('Error eliminando evaluación:', err);
        alert('❌ No se pudo eliminar la evaluación.');
      }
    });
  }

  viewDetail() {
    const route = this.type === 'evaluations' 
      ? `/evaluations/edit/${this.data.eval_id}` 
      : `/quotes/preview/${this.data.quote_id}`;
    this.router.navigateByUrl(route);
  }

  viewPreview() {
    if (this.data.quote_id) {
      this.router.navigate(['/quotes/preview', this.data.quote_id]);
    }
}

  acceptQuote() {
    if (!this.data.quote_id || this.deleting || this.accepting) return;
    if (!confirm(`¿Confirmas que la cotización de ${this.data.customer_name} ha sido aceptada?`)) return;
    this.accepting = true;
    this.acceptance.accept(Number(this.data.quote_id)).pipe(
      finalize(() => this.accepting = false)
    ).subscribe({
      next: result => this.result = result ?? undefined,
      error: err => alert(err.error?.message || 'No se pudo aceptar la cotización.')
    });
  }

  // 🆕 Marca la cotización como rechazada — el board ya la excluye de todas
  // las columnas para ese status, así que solo hace falta refrescar
  rejectQuote(event: Event) {
    event.stopPropagation();

    if (!this.data.quote_id || this.deleting || this.accepting) return;

    const confirmReject = confirm(
      `¿Marcar como rechazada la cotización de ${this.data.customer_name}? Dejará de aparecer en el tablero.`
    );

    if (!confirmReject) return;

    this.deleting = true;

    this.quoteService.updateQuoteStatus(this.data.quote_id, 'rechazada').subscribe({
      next: () => {
        this.deleting = false;
        this.cardDeleted.emit();
      },
      error: (err) => {
        this.deleting = false;
        console.error('Error marcando cotización como rechazada:', err);
        alert('❌ No se pudo actualizar la cotización.');
      }
    });
  }

  deleteQuoteCard(event: Event) {
    event.stopPropagation();

    if (!this.data.quote_id || this.deleting) return;

    const confirmDelete = confirm(
      `¿Eliminar la cotización de ${this.data.customer_name}? Esta acción no se puede deshacer.`
    );

    if (!confirmDelete) return;

    this.deleting = true;

    this.quoteService.deleteQuote(this.data.quote_id).subscribe({
      next: () => {
        this.deleting = false;
        this.cardDeleted.emit();
      },
      error: (err) => {
        this.deleting = false;

        if (err.status === 409) {
          alert(`⚠️ ${err.error?.message || 'Esta cotización no se puede eliminar.'}`);
          return;
        }

        console.error('Error eliminando cotización:', err);
        alert('❌ No se pudo eliminar la cotización.');
      }
    });
  }
}