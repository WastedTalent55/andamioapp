import { Component, DestroyRef, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, firstValueFrom, forkJoin } from 'rxjs';
import { QuoteService } from '../../core/services/quote.service';
import { TenantService } from '../../core/services/tenant.service';
import { QuotePdf } from './quote-pdf';

interface SendQuote {
  quote_id?: number;
  quote_folio?: number | null;
  version_number: number;
  is_current?: number | boolean;
  status?: string;
  quote_status?: string;
  phone?: string;
  customer_name?: string;
}

@Component({
  standalone: true,
  selector: 'app-quote-send',
  template: `
    @if (draft) {
      <dialog #dialog aria-label="Confirmar envío de cotización" (cancel)="cancel($event)">
        <h2>¿Enviaste la cotización?</h2>
        @if (pdfState === 'requested') {
          <p role="status">Se solicitó la descarga del PDF. Revisa las descargas de tu navegador y adjúntalo manualmente en WhatsApp.</p>
        } @else if (pdfState === 'failed') {
          <p role="alert">No se pudo preparar el PDF o iniciar su descarga. El archivo se adjunta manualmente en WhatsApp.</p>
          <button type="button" class="retry" [disabled]="busy" (click)="downloadPdf()">
            {{ loading ? 'Preparando PDF…' : 'Reintentar descarga' }}
          </button>
        } @else if (pdfState === 'stale') {
          <p role="alert">La cotización cambió. Actualiza el tablero y revisa la versión vigente.</p>
        } @else {
          <p>El PDF se adjunta manualmente en WhatsApp.</p>
        }
        <p>Confirma solo si ya enviaste el mensaje y el archivo.</p>
        @if (error) { <p role="alert">{{ error }}</p> }
        <footer>
          <button type="button" autofocus [disabled]="saving" (click)="cancel($event)">Cancelar</button>
          <button type="button" class="confirm" [disabled]="busy || pdfState === 'stale'" (click)="confirm()">{{ saving ? 'Guardando…' : 'Confirmar envío' }}</button>
        </footer>
      </dialog>
    }`,
  styles: [`
    :host { display: contents; }
    dialog { margin:auto; box-sizing:border-box; width:min(26rem,92vw); max-height:90dvh;
      padding:var(--spacing-md); text-align:center; border:1px solid var(--andamio-gris-oscuro);
      border-radius:var(--radius-card); background:var(--andamio-antracita); color:var(--andamio-tiza); }
    dialog::backdrop { background:rgb(15 23 42 / .75); }
    h2 { font:700 1.3rem var(--font-display); margin:12px 0; }
    p { line-height:1.5; margin:12px 0; }
    footer { display:flex; flex-wrap:wrap; justify-content:center; gap:12px; margin-top:20px; }
    button { font:600 1rem var(--font-main); border:0; border-radius:var(--radius-interactive);
      padding:12px 16px; cursor:pointer; background:var(--andamio-gris-oscuro); color:inherit; }
    button:disabled { opacity:.6; cursor:wait; }
    .retry { background:transparent; color:var(--andamio-oro-activo); text-decoration:underline; font-size:.9rem; }
    .confirm { background:var(--andamio-oro-activo); color:var(--andamio-fondo); }
  `]
})
export class QuoteSendComponent implements OnChanges, OnDestroy {
  @Input({required: true}) quote!: SendQuote;
  @Input() company?: string;
  @Input() previewDownload?: () => Promise<void>;
  pdfState: 'idle' | 'requested' | 'failed' | 'stale' = 'idle';
  @Output() sent = new EventEmitter<number>();
  @ViewChild('dialog') dialog!: ElementRef<HTMLDialogElement>;
  private readonly quotes = inject(QuoteService);
  private readonly tenants = inject(TenantService);
  private readonly destroy = inject(DestroyRef);
  loading = false;
  saving = false;
  error = '';
  get busy() { return this.loading || this.saving; }
  get draft() {
    return Number(this.quote.is_current) === 1 && (this.quote.quote_status ?? this.quote.status) === 'borrador';
  }

  private destroyed = false;

  ngOnDestroy() {
    this.destroyed = true;
  }

  ngOnChanges() {
    if (this.dialog?.nativeElement.open) this.dialog.nativeElement.close();
  }

  openWhatsApp() {
    if (this.busy || this.dialog?.nativeElement.open || Number(this.quote.is_current) !== 1) return;
    const raw = String(this.quote.phone ?? '').trim();
    const digits = raw.replace(/\D/g, '');
    const phone = digits.length === 10 && !raw.startsWith('+') ? '52' + digits : digits;
    if (!/^\+?[\d ().-]+$/.test(raw) || !/^[1-9]\d{9,14}$/.test(phone) ||
        (phone.startsWith('52') && !/^52[2-9]\d{9}$/.test(phone))) {
      alert('Revisa el teléfono del cliente antes de abrir WhatsApp.');
      return;
    }
    const folio = this.quote.quote_folio ?? this.quote.quote_id;
    const company = this.company ? ' de ' + this.company : '';
    const message = `Hola ${this.quote.customer_name || ''}, te comparto la cotización #${folio} · v${this.quote.version_number}${company}.`;
    // Open during the click, before any asynchronous PDF reads.
    const chat = window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
    if (!chat) {
      alert('El navegador bloqueó WhatsApp. Permite las ventanas emergentes y vuelve a intentarlo.');
      return;
    }
    chat.opener = null;
    void this.downloadPdf();
  }

  ask() {
    if (!this.draft || this.busy || !this.dialog || this.dialog.nativeElement.open) return;
    this.pdfState = 'idle';
    this.error = '';
    this.dialog.nativeElement.showModal();
  }

  cancel(event: Event) {
    event.preventDefault();
    if (!this.saving) this.dialog.nativeElement.close();
  }

  async downloadPdf() {
    const source = this.quote;
    if (this.busy || !source.quote_id || Number(source.is_current) !== 1) return;
    const retry = !!this.dialog?.nativeElement.open;
    this.loading = true;
    this.error = '';
    try {
      if (this.previewDownload) {
        await this.previewDownload();
      } else {
        const {quote, tenant} = await firstValueFrom(forkJoin({
          quote: this.quotes.getQuoteById(source.quote_id),
          tenant: this.tenants.getMyTenantConfig()
        }).pipe(takeUntilDestroyed(this.destroy)));
        if (source !== this.quote || this.destroyed || (retry && !this.dialog.nativeElement.open)) return;
        const data = quote.data;
        if (!quote.success || !data || !tenant.success || !tenant.data?.[0]) throw new Error();
        if (data.quote_id !== source.quote_id || data.status !== 'borrador' ||
            Number(data.is_current) !== 1 || data.version_number !== source.version_number) {
          this.pdfState = 'stale';
          return;
        }
        const doc = new QuotePdf(data, tenant.data[0]).generatePDF();
        await doc.save(`Cotizacion_${data.quote_folio || data.quote_id}.pdf`, {returnPromise: true});
      }
      // jsPDF can report a request failure, but cannot confirm a file on disk.
      this.pdfState = 'requested';
    } catch {
      this.pdfState = 'failed';
    } finally {
      this.loading = false;
      if (!retry && !this.destroyed && source === this.quote) {
        if (this.draft) {
          if (!this.dialog.nativeElement.open) this.dialog.nativeElement.showModal();
        } else if (this.pdfState === 'failed') {
          alert('No se pudo iniciar la descarga. Vuelve a intentarlo con el botón PDF.');
        }
      }
    }
  }

  confirm() {
    const source = this.quote;
    const id = source.quote_id;
    if (!id || this.busy || this.pdfState === 'stale' || !this.draft || !this.dialog.nativeElement.open) return;
    this.saving = true;
    this.error = '';
    this.quotes.updateQuoteStatus(id, 'enviada', source.version_number).pipe(
      takeUntilDestroyed(this.destroy), finalize(() => this.saving = false)
    ).subscribe({
      next: response => {
        if (source !== this.quote) return;
        if (response?.success !== true) {
          this.error = 'No se pudo confirmar el envío.';
          return;
        }
        this.dialog.nativeElement.close();
        this.sent.emit(id);
      },
      error: err => this.error = err.status === 409
        ? 'La cotización cambió. Revisa la versión vigente.'
        : 'No se pudo confirmar el envío. Inténtalo de nuevo.'
    });
  }
}
