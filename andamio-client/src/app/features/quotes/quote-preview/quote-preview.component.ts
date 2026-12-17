import { QuoteAcceptanceService } from '../../../core/services/quote-acceptance.service';
import { EMPTY, Subject, catchError, distinctUntilChanged, finalize, forkJoin, map, of, startWith, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { ProjectResultComponent } from '../../../shared/ui/project-result.component';
import { CreateProjectResponse } from '../../../core/services/project.service';
import { Component, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms'; 
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { TenantService } from '../../../core/services/tenant.service';
import { QuoteService } from '../../../core/services/quote.service';
import { DomSanitizer } from '@angular/platform-browser';
import { Location } from '@angular/common';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge/status-badge.component';
import { Quote, QuoteItem, QuoteVersionHistoryEntry } from '../../../core/models/quote.model';
import { LucideAngularModule, Send, CircleCheck, CircleX, Pencil, FileDown, X, MessageCircle } from 'lucide-angular';
import { QuotePdf, quoteTotals } from '../quote-pdf';
import { QuoteSendComponent } from '../quote-send.component';
import { calculateQuotePaymentSplit } from '../quote-payment';

@Component({
  selector: 'app-quote-preview',
  standalone: true,
  imports: [QuoteSendComponent, ProjectResultComponent, CommonModule, FormsModule, RouterModule, StatusBadgeComponent, LucideAngularModule],
  templateUrl: './quote-preview.component.html',
  styleUrls: ['./quote-preview.component.css']
})

export class QuotePreviewComponent implements OnInit {
  Send = Send;
  CircleCheck = CircleCheck;
  CircleX = CircleX;
  Pencil = Pencil;
  FileDown = FileDown;
  X = X;
  MessageCircle = MessageCircle;
  quoteId: string | null = null;
  selectedColor: string = '#FFB800'; 
  logoShape: 'square' | 'circle' = 'square';
  tenantConfig: any = null; // sin modelo de Tenant definido aún; fuera del alcance de este refactor
  quoteData: (Quote & { items: QuoteItem[] }) | null = null;
  
  // 🛠️ 1. NUEVAS VARIABLES DE CÁLCULO (OBLIGATORIAS PARA EL HTML)
  laborItems: QuoteItem[] = [];
  materialItems: QuoteItem[] = [];
  laborSubtotal: number = 0;
  materialsSubtotal: number = 0;
  evaluationDiscount: number = 300; // Valor del ejemplo de Charly [2]
  netTotal: number = 0;
  downPayment: number = 0;
  balanceDue: number = 0;

  // 🆕 Manejo de status y versionamiento
  versionHistory: QuoteVersionHistoryEntry[] = [];
  updatingStatus: boolean = false;

  constructor(
    private sanitizer: DomSanitizer,
    private route: ActivatedRoute,
    private router: Router,
    private tenantService: TenantService,
    private quoteService: QuoteService,
    private acceptance: QuoteAcceptanceService
  ) {}
  
    private location = inject(Location);

  // 🆕 Traduce el status a uno de los colores que ya soporta app-status-badge
  statusBadgeColor(status: string): 'blue' | 'green' | 'yellow' | 'gray' | 'red' {
    switch (status) {
      case 'aceptada': return 'green';
      case 'enviada': return 'blue';
      case 'rechazada': return 'red';
      default: return 'yellow'; // borrador
    }
  }

  get isCurrent(): boolean {
    return Number(this.quoteData?.is_current) === 1;
  }

  get currentVersion() {
    return this.versionHistory.find(version => Number(version.is_current) === 1);
  }

  viewVersion(version: QuoteVersionHistoryEntry) {
    if (this.updatingStatus || version.quote_id === this.quoteData?.quote_id) return;
    void this.router.navigate(['/quotes/preview', version.quote_id], { replaceUrl: true });
  }

  editQuote() {
    if (!this.isCurrent || !this.quoteData) return;

    if (this.quoteData.evaluation_id) {
      this.router.navigate(['/quotes/edit', this.quoteData.evaluation_id]);
    } else if (this.quoteData.quote_id) {
      // 🆕 Cotización directa (sin evaluación): se edita por su propio id
      this.router.navigate(['/quotes/edit-direct', this.quoteData.quote_id]);
    }
  }
  

  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh = new Subject<void>();

  ngOnInit() {
    this.tenantService.getMyTenantConfig().subscribe({
      next: (res: any) => {
        if (res.success && res.data && res.data.length > 0) {
          this.tenantConfig = res.data[0]; 
          this.selectedColor = this.tenantConfig.brand_color || '#FFB800';
          this.logoShape = this.tenantConfig.logo_shape === 'circle' ? 'circle' : 'square';
        }
      }
    });

    // A navigation between previews can reuse this component. Cancel obsolete reads.
    this.route.paramMap.pipe(
      map(params => params.get('id')),
      distinctUntilChanged(),
      switchMap(id => {
        this.quoteId = id;
        this.result = undefined;
        this.applyQuote(null);
        this.versionHistory = [];
        if (!id) return EMPTY;
        return this.refresh.pipe(
          startWith(undefined),
          switchMap(() => forkJoin({
            quote: this.quoteService.getQuoteById(Number(id)),
            history: this.quoteService.getQuoteHistory(Number(id)).pipe(
              map(res => res.success && res.data ? res.data : []),
              catchError(() => of([]))
            )
          }).pipe(catchError(() => {
            alert('No se pudo actualizar la vista previa de la cotización.');
            return EMPTY;
          })))
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(({ quote, history }) => {
      this.applyQuote(quote.success && quote.data ? quote.data : null);
      this.versionHistory = history;
    });
  }

  private applyQuote(quote: QuotePreviewComponent['quoteData']) {
    this.quoteData = quote;
    Object.assign(this, quoteTotals(quote));
    const percent = Number(quote?.down_payment_percent ?? 50);
    if (quote) quote.down_payment_percent = percent;
    const split = calculateQuotePaymentSplit(this.netTotal, percent);
    this.downPayment = split.deposit;
    this.balanceDue = split.balance;
  }

  @ViewChild(QuoteSendComponent) sender?: QuoteSendComponent;

  markAsSent() {
    if (this.isCurrent && !this.updatingStatus) this.sender?.ask();
  }

  sendWhatsApp() {
    if (this.isCurrent && !this.updatingStatus) this.sender?.openWhatsApp();
  }

  sent(id: number) {
    if (this.quoteData?.quote_id !== id) return;
    this.quoteData.status = 'enviada';
    this.refresh.next();
  }

  result?: CreateProjectResponse;

  markAsAccepted() {
    if (!this.isCurrent || !this.quoteId || this.updatingStatus) return;
    this.updatingStatus = true;
    const id = this.quoteId;
    this.acceptance.accept(Number(id)).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.updatingStatus = false)
    ).subscribe({
      next: result => {
        if (!result || id !== this.quoteId) return;
        this.result = result;
        if (this.quoteData) this.quoteData.status = 'aceptada';
        this.refresh.next();
      },
      error: err => alert(err.error?.message || 'No se pudo aceptar la cotización.')
    });
  }

  markAsRejected() {
    this.changeStatus('rechazada', '¿Marcar esta cotización como rechazada?');
  }

  private changeStatus(status: Quote['status'], confirmMessage: string) {
    if (!this.isCurrent || !this.quoteId || !confirm(confirmMessage)) return;

    this.updatingStatus = true;

    const id = this.quoteId;
    this.quoteService.updateQuoteStatus(Number(id), status).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.updatingStatus = false;
        if (id === this.quoteId && this.quoteData) {
          this.quoteData.status = status;
          this.refresh.next();
        }
      },
      error: () => {
        this.updatingStatus = false;
        alert('❌ No se pudo actualizar el estatus de la cotización.');
      }
    });
  }

  getSafeUrl(url: string) {
    return this.sanitizer.bypassSecurityTrustUrl(url);
  }

  closePreview() {
    this.location.back();
  }

  readonly downloadForSend = () => this.downloadPDF(true);

  async downloadPDF(forSend = false) {
    if (!this.quoteData) return;
    const folio = this.quoteData.quote_folio || this.quoteData.quote_id;
    const suffix = this.isCurrent ? '' : '_v' + this.quoteData.version_number;
    try {
      const doc = this.generatePDF();
      if (!doc) throw new Error();
      const filename = `Cotizacion_${folio}${suffix}.pdf`;
      if (forSend) await doc.save(filename, {returnPromise: true});
      else doc.save(filename);
    } catch (error) {
      if (forSend) throw error;
      alert('No se pudo iniciar la descarga del PDF. Vuelve a intentarlo.');
    }
  }

  private generatePDF() {
    if (!this.quoteData) return;
    return new QuotePdf(this.quoteData, this.tenantConfig, this.selectedColor).generatePDF();
  }

  setLogoShape(shape: 'square' | 'circle') {
    this.logoShape = shape;
  }

  // Guarda color de marca y forma del logo en el perfil del Tenant.
  // Importante: Tenant.update() en el backend actualiza TODAS las columnas con lo que
  // reciba en el body, así que mandamos el tenantConfig completo (ya cargado) con solo
  // estos dos campos cambiados — mandar únicamente {brand_color} borraría el resto
  // (nombre, banco, términos, etc.) porque llegarían como undefined.
  saveColorDefault() {
    if (!this.isCurrent || !this.tenantConfig) return;

    const payload = {
      ...this.tenantConfig,
      brand_color: this.selectedColor,
      logo_shape: this.logoShape
    };

    this.tenantService.saveTenantProfile(payload).subscribe({
      next: () => {
        this.tenantConfig = payload;
        alert('✅ Marca guardada como predeterminada.');
      },
      error: () => {
        alert('❌ No se pudo guardar la marca. Intenta de nuevo.');
      }
    });
  }
}
