import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Quote, QuoteItem } from '../../core/models/quote.model';
import { calculateQuotePaymentSplit } from './quote-payment';

export type PrintableQuote = Quote & {items: QuoteItem[]};

export function quoteTotals(quote: PrintableQuote | null) {
  const items = quote?.items ?? [];
  const laborItems = items.filter(item => item.type === 'mano_de_obra');
  const materialItems = items.filter(item => item.type === 'material');
  const subtotal = (rows: QuoteItem[]) => rows.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const netTotal = Number(quote?.total_amount ?? 0);
  const evaluationDiscount = Number(quote?.evaluation_discount ?? 0);
  return {laborItems, materialItems, laborSubtotal: subtotal(laborItems),
    materialsSubtotal: subtotal(materialItems), netTotal, evaluationDiscount};
}

export class QuotePdf {
  private readonly totals: ReturnType<typeof quoteTotals>;

  constructor(private quoteData: PrintableQuote, private tenantConfig: any,
              private selectedColor = tenantConfig?.brand_color || '#FFB800') {
    this.totals = quoteTotals(quoteData);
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

  generatePDF() {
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
    const laborRows = this.totals.laborItems.map((item) => [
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
        { content: this.formatCurrency(this.totals.laborSubtotal), styles: { halign: 'right', fontStyle: 'bold' } }
      ]],
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] }
    });

    // TABLA DE MATERIALES
    const materialRows = this.totals.materialItems.map((item) => [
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
        { content: this.formatCurrency(this.totals.materialsSubtotal), styles: { halign: 'right', fontStyle: 'bold' } }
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
    const subtotal = this.totals.laborSubtotal + this.totals.materialsSubtotal;
    const total = this.totals.netTotal;
    const paymentSplit = calculateQuotePaymentSplit(total, this.quoteData.down_payment_percent ?? 50);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0);
    doc.text(`Subtotal: ${this.formatCurrency(subtotal)}`, 140, finalY);
    doc.text(`Evaluación: -${this.formatCurrency(this.totals.evaluationDiscount)}`, 140, finalY + 6);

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

}
