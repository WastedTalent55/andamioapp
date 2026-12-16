import { QuoteAcceptanceService } from '../../../core/services/quote-acceptance.service';
import { EMPTY, Subject, catchError, distinctUntilChanged, finalize, forkJoin, map, of, startWith, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { ProjectResultComponent } from '../../../shared/ui/project-result.component';
import { CreateProjectResponse } from '../../../core/services/project.service';
import { Component, OnInit, inject} from '@angular/core';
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
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { calculateQuotePaymentSplit } from '../quote-payment';

@Component({
  selector: 'app-quote-preview',
  standalone: true,
  imports: [ProjectResultComponent, CommonModule, FormsModule, RouterModule, StatusBadgeComponent, LucideAngularModule],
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
    const items = quote?.items ?? [];
    this.laborItems = items.filter(item => item.type === 'mano_de_obra');
    this.materialItems = items.filter(item => item.type === 'material');
    this.laborSubtotal = this.laborItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
    this.materialsSubtotal = this.materialItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
    this.evaluationDiscount = Number(quote?.evaluation_discount ?? 0);
    this.netTotal = Number(quote?.total_amount ?? 0);
    const percent = Number(quote?.down_payment_percent ?? 50);
    if (quote) quote.down_payment_percent = percent;
    const split = calculateQuotePaymentSplit(this.netTotal, percent);
    this.downPayment = split.deposit;
    this.balanceDue = split.balance;
  }

  // 🆕 Enviar al cliente: borrador -> enviada
  markAsSent() {
    this.changeStatus('enviada', '¿Marcar esta cotización como enviada al cliente?');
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

  downloadPDF() {
    if (!this.quoteData) return;
    const folio = this.quoteData.quote_folio || this.quoteData.quote_id;
    const suffix = this.isCurrent ? '' : '_v' + this.quoteData.version_number;
    this.generatePDF()?.save(`Cotizacion_${folio}${suffix}.pdf`);
  }

  // Convierte un color hex (#RRGGBB) a [r,g,b], formato que pide jsPDF/autoTable
  private hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const bigint = parseInt(clean, 16);
    return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
  }

  private formatCurrency(value: number): string {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value || 0);
  }

  private formatDate(value?: string): string {
    if (!value) return '';
    return new Date(value).toLocaleDateString('es-MX');
  }

  // 🆕 Movido y adaptado desde quote-form.component.ts: ahí no estaba conectado a
  // ningún botón y usaba datos de ejemplo (texto fijo, sin logo/color del tenant).
  // Aquí sí tenemos tenantConfig y los items ya cargados por la vista previa.
  private generatePDF() {
    if (!this.quoteData) return;

    const doc = new jsPDF();
    const brandColor = this.hexToRgb(this.selectedColor);
    const obsidiana: [number, number, number] = [15, 23, 42];

    const companyName = this.tenantConfig?.company_name || 'Andamio';
    const folio = this.quoteData.quote_folio || this.quoteData.quote_id;

    // ENCABEZADO: "Cotización" grande a la izquierda, fecha a la derecha
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(...obsidiana);
    doc.text('Cotización', 14, 22);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(this.formatDate(this.quoteData.created_at), 196, 20, { align: 'right' });

    // Línea de acento con el color de marca
    doc.setDrawColor(...brandColor);
    doc.setLineWidth(1.2);
    doc.line(14, 28, 196, 28);

    // DE (tenant) / PARA (cliente): dos cajas separadas, no mezcladas
    const fromLines = [
      this.tenantConfig?.owner_name,
      this.tenantConfig?.phone,
      this.tenantConfig?.email,
      this.tenantConfig?.address,
      this.tenantConfig?.social_media
    ].filter(Boolean) as string[];

    const toLines = [
      this.quoteData.full_address,
      this.quoteData.phone
    ].filter(Boolean) as string[];

    const partyBoxTop = 36;
    const partyLineHeight = 5;
    const minBoxHeightForLogo = this.tenantConfig?.logo ? 46 : 0;
    const partyBoxHeight = Math.max(16 + Math.max(fromLines.length, toLines.length) * partyLineHeight, minBoxHeightForLogo);
    const boxWidth = 87;
    const leftBoxX = 14;
    const rightBoxX = 14 + boxWidth + 8;

    doc.setFillColor(248, 250, 252);
    doc.rect(leftBoxX, partyBoxTop, boxWidth, partyBoxHeight, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.rect(rightBoxX, partyBoxTop, boxWidth, partyBoxHeight, 'S');

    // Logo del tenant, esquina superior derecha del recuadro DE
    // (el logo ya se guarda en base64, así que jsPDF lo puede leer sin cargas asíncronas;
    // nota: jsPDF no soporta recortar a círculo, así que aquí siempre se ve cuadrado/rectangular
    // aunque en el navegador hayas elegido "redondo" — es una limitación de la librería)
    if (this.tenantConfig?.logo) {
      try {
        const props = doc.getImageProperties(this.tenantConfig.logo);
        const maxW = 42;
        const maxH = 28;
        const ratio = Math.min(maxW / props.width, maxH / props.height);
        const logoW = props.width * ratio;
        const logoH = props.height * ratio;
        doc.addImage(
          this.tenantConfig.logo,
          props.fileType,
          leftBoxX + boxWidth - logoW - 6,
          partyBoxTop + 6,
          logoW,
          logoH
        );
      } catch {
        // Si el logo no está en un formato que jsPDF pueda leer, simplemente se omite
      }
    }

    // Contenido caja DE
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('DE', leftBoxX + 6, partyBoxTop + 8);

    doc.setFontSize(11);
    doc.setTextColor(...obsidiana);
    doc.text(companyName, leftBoxX + 6, partyBoxTop + 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    fromLines.forEach((line, i) => {
      doc.text(line, leftBoxX + 6, partyBoxTop + 21 + i * partyLineHeight);
    });

    // Contenido caja PARA
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('PARA', rightBoxX + 6, partyBoxTop + 8);

    doc.setFontSize(11);
    doc.setTextColor(...obsidiana);
    doc.text(this.quoteData.customer_name || '', rightBoxX + 6, partyBoxTop + 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    toLines.forEach((line, i) => {
      doc.text(line, rightBoxX + 6, partyBoxTop + 21 + i * partyLineHeight);
    });

    // Folio, discreto, esquina inferior derecha del recuadro PARA
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(String(folio), rightBoxX + boxWidth - 6, partyBoxTop + partyBoxHeight - 6, { align: 'right' });

    const tableStartY = partyBoxTop + partyBoxHeight + 14;

    // TABLA DE MANO DE OBRA
    const laborRows = this.laborItems.map((item) => [
      item.description,
      this.formatCurrency(item.unit_price),
      String(item.quantity),
      item.unit || 'SERVICIO',
      this.formatCurrency(item.unit_price * item.quantity)
    ]);

    autoTable(doc, {
      startY: tableStartY,
      head: [['MANO DE OBRA', 'PRECIO UNITARIO', 'CANTIDAD', 'UNIDAD', 'PRECIO TOTAL']],
      body: laborRows,
      headStyles: { fillColor: brandColor },
      foot: [[
        { content: 'SUMA TOTAL DE MANO DE OBRA', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: this.formatCurrency(this.laborSubtotal), styles: { halign: 'right', fontStyle: 'bold' } }
      ]],
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] }
    });

    // TABLA DE MATERIALES
    const materialRows = this.materialItems.map((item) => [
      item.description,
      this.formatCurrency(item.unit_price),
      String(item.quantity),
      item.unit || '',
      this.formatCurrency(item.unit_price * item.quantity)
    ]);

    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 10,
      head: [['MATERIALES', 'PRECIO UNITARIO', 'CANTIDAD', 'UNIDAD', 'PRECIO TOTAL']],
      body: materialRows,
      headStyles: { fillColor: obsidiana },
      foot: [[
        { content: 'SUMA TOTAL DE MATERIALES', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: this.formatCurrency(this.materialsSubtotal), styles: { halign: 'right', fontStyle: 'bold' } }
      ]],
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] }
    });

    // RESUMEN FINANCIERO (mismo cálculo que usa el HTML del preview)
    let finalY = (doc as any).lastAutoTable.finalY + 10;
    const closingHeight = this.tenantConfig?.bank_account ? 60 : 40;
    if (finalY + closingHeight > doc.internal.pageSize.getHeight() - 20) {
      doc.addPage();
      finalY = 20;
    }
    const subtotal = this.laborSubtotal + this.materialsSubtotal;
    const total = this.netTotal;
    const paymentSplit = calculateQuotePaymentSplit(total, this.quoteData.down_payment_percent ?? 50);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0);
    doc.text(`Subtotal: ${this.formatCurrency(subtotal)}`, 140, finalY);
    doc.text(`Evaluación: -${this.formatCurrency(this.evaluationDiscount)}`, 140, finalY + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...brandColor);
    doc.text(`Total: ${this.formatCurrency(total)}`, 140, finalY + 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0);
    doc.text(`Anticipo (${this.quoteData.down_payment_percent}%): ${this.formatCurrency(paymentSplit.deposit)}`, 140, finalY + 23);
    doc.text(`Saldo contra entrega: ${this.formatCurrency(paymentSplit.balance)}`, 140, finalY + 29);

    // TIEMPO DE ENTREGA
    doc.text(`Tiempo de entrega: ${this.quoteData.delivery_time} días`, 14, finalY);
    finalY += 40;

    // DATOS BANCARIOS
    if (this.tenantConfig?.bank_account) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`${this.tenantConfig.bank_name || 'Banco'}`, 14, finalY);
      doc.setFont('helvetica', 'normal');
      doc.text(`Cuenta: ${this.tenantConfig.bank_account}`, 14, finalY + 6);
      if (this.tenantConfig?.bank_clabe) {
        doc.text(`CLABE: ${this.tenantConfig.bank_clabe}`, 14, finalY + 12);
      }
      finalY += 20;
    }

    // AutoTable paginates long text, keeps the heading with its first line,
    // and accounts for the last page used by preceding tables/summary.
    const pageHeight = doc.internal.pageSize.getHeight();
    if (finalY > pageHeight - 24) {
      doc.addPage();
      finalY = 20;
    }
    for (const [title, text] of [
      ['Condiciones generales del estudio', this.tenantConfig?.terms_conditions],
      ['Condiciones particulares de esta cotización', this.quoteData.special_conditions]
    ]) {
      if (typeof text !== 'string' || !text.trim()) continue;
      autoTable(doc, {
        startY: finalY,
        margin: { top: 20, bottom: 20, left: 14, right: 14 },
        theme: 'plain',
        head: [[title]],
        body: [[text]],
        styles: { font: 'helvetica', fontSize: 9, cellPadding: 2, overflow: 'linebreak' },
        headStyles: { fontStyle: 'bold', textColor: [71, 85, 105] },
        showHead: 'everyPage'
      });
      finalY = (doc as any).lastAutoTable.finalY + 8;
    }
    if (finalY + 10 > pageHeight - 14) {
      doc.addPage();
      finalY = 20;
    }
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(8);
    doc.text('GRACIAS POR LA CONFIANZA', 105, finalY + 10, { align: 'center' });

    return doc;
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

  // WhatsApp "click-to-chat": abre la conversación con el cliente con un mensaje
  // precargado. No existe forma de adjuntar el PDF automáticamente sin la API de
  // WhatsApp Business (requiere cuenta de Meta Business verificada + servidor propio
  // que hostee el archivo) — eso queda para una fase posterior. Por ahora, descargamos
  // el PDF primero para que solo lo tengan que arrastrar al chat que se abre.
  sendWhatsApp() {
    if (!this.isCurrent || !this.quoteData) return;

    this.downloadPDF();

    const folio = this.quoteData.quote_folio || this.quoteData.quote_id;
    const companyName = this.tenantConfig?.company_name || 'Andamio';
    const message =
      `Hola ${this.quoteData.customer_name || ''}, te comparto la cotización ${folio} de ${companyName}. ` +
      `Te adjunto el PDF en este chat.`;

    const phone = this.buildWhatsAppNumber(this.quoteData.phone);
    if (!phone) {
      alert('Esta cotización no tiene un teléfono de cliente registrado.');
      return;
    }

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  }

  // Los teléfonos se guardan a 10 dígitos sin lada país (formato usual en México);
  // wa.me necesita el número completo, así que le anteponemos 52 en ese caso.
  private buildWhatsAppNumber(phone?: string): string {
    const digits = (phone || '').replace(/\D/g, '');
    if (!digits) return '';
    return digits.length === 10 ? `52${digits}` : digits;
  }
}
